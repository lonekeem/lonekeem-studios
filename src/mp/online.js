import { googleAllowed } from '../ui/gate.js';
// Online layer for multiplayer: Supabase Realtime (broadcast) as the Net transport + Google sign-in + role lookup.
// Everything here is optional: if the project is unreachable or the network is off, the town falls back to solo (BroadcastChannel, same-browser tabs only).
// The URL and publishable key are PUBLIC by design (they ship in every browser build); security is enforced by RLS (supabase/migrations/20261118_mp_phase1.sql).
export const SB_URL = 'https://wwdwbnhswynjcxeerdgz.supabase.co';
export const SB_KEY = 'sb_publishable_Lr8VClcrLGY57mypsUP09A_Y5YRhOag';
let clientP = null;
const rtLS = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
function rtOpts() {
  const o = { params: { eventsPerSecond: 40 }, heartbeatIntervalMs: 25000 };
  const canWorker = typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && !!URL.createObjectURL;
  if (canWorker && rtLS('atq.rtworker') !== '0') o.worker = true;
  // localhost-only transport log for the two-client tests (window.__rtLog)
  if (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && rtLS('atq.rtlog')) { window.__rtLog = []; o.logger = (kind, msg) => { if (kind === 'receive' || kind === 'push') return; window.__rtLog.push(Math.round(performance.now() / 100) / 10 + ' ' + kind + ' ' + String(msg).slice(0, 140)); if (window.__rtLog.length > 200) window.__rtLog.shift(); }; }
  return o;
}
export function sb() {
  if (!clientP) clientP = import('@supabase/supabase-js').then(({ createClient }) => createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    // v1.9.187: heartbeats tick in a small Web Worker, so a laggy / hot phone (slow main thread, throttled timers) no longer misses them and gets its socket torn down
    realtime: rtOpts(),
  }));
  return clientP;
}
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);

export class SupabaseTransport {
  constructor(client, room) { this.client = client; this.room = room; this.ok = false; this.onstatus = null; this.onmessage = null; this.reason = ''; this.lostAt = 0; this.tries = 0; this.closed = false; this._wd = null; this.hb = { n: 0, last: 0, max: 0, timeouts: 0 };
    try { client.realtime.onHeartbeat((st, lat) => { const h = this.hb; if (st === 'ok' && lat != null) { h.n++; h.last = lat; h.max = Math.max(h.max, lat); } else if (st === 'timeout') { h.timeouts++; this.reason = 'heartbeat timeout'; } }); } catch (e) { /* older client */ } }
  _make() {
    const ch = this.client.channel('atq-mp-' + this.room, { config: { broadcast: { self: false, ack: false } } });
    ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (ch === this.ch) this.onmessage && this.onmessage(payload); });
    // server-side close / error notices (rate limits, auth, shutdown) carry the reason we show the player
    ch.on('system', {}, p => { try { if (p && (p.status === 'error' || p.extension === 'system' && p.status !== 'ok')) this.reason = String(p.message || p.status || 'server error').slice(0, 120); } catch (e) { /* ignore */ } });
    this.ch = ch; return ch;
  }
  _set(ok, st, err) {
    if (err && err.message) this.reason = String(err.message).slice(0, 120); else if (!ok && st && st !== 'SUBSCRIBED') this.reason = this.reason || st;
    const was = this.ok; this.ok = ok;
    if (ok) { this.lostAt = 0; this.tries = 0; this.reason = ''; } else if (was || !this.lostAt) this.lostAt = this.lostAt || Date.now();
    this.onstatus && this.onstatus(ok, st, this.reason);
  }
  /** Resolves true when the realtime channel is joined, false/throws on failure. */
  connect(timeout = 8000) {
    const ch = this._make();
    const p = withTimeout(new Promise((res, rej) => ch.subscribe((st, err) => {
      if (ch !== this.ch) return; const ok = st === 'SUBSCRIBED'; this._set(ok, st, err);
      if (ok) res(true); else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') rej(new Error(st));
    })), timeout, 'realtime');
    p.then(() => this._watch(), () => {});
    return p;
  }
  // v1.9.187 auto-reconnect: the realtime client only re-joins on some failures (a server close or a dead socket can leave the channel shut for good).
  // A watchdog rebuilds the channel on the same room with back-off until it is joined again; the town shows a banner meanwhile and never exits.
  _watch() {
    if (this._wd || this.closed) return;
    this._wd = setInterval(() => {
      if (this.closed) return;
      const st = this.ch && this.ch.state;
      if (this.ok && st === 'joined') return;
      if (this.ok && st && st !== 'joined') this._set(false, String(st).toUpperCase());
      const down = this.lostAt ? Date.now() - this.lostAt : 0; const wait = Math.min(15000, 3000 * Math.pow(1.6, this.tries));
      if (down < wait || this._busy) return;
      this.rejoin('watchdog').catch(() => {});
    }, 1000);
  }
  async rejoin(why) {
    if (this.closed || this._busy) return false; this._busy = true; this.tries++;
    try {
      try { const rt = this.client.realtime; if (rt && rt.isConnected && !rt.isConnected()) rt.connect(); } catch (e) { /* ignore */ }
      const old = this.ch; try { old && await this.client.removeChannel(old); } catch (e) { /* ignore */ }
      if (this.closed) return false;
      await this.connect(8000).catch(e => { this.reason = this.reason || (e && e.message) || 'timed out'; });
      return this.ok;
    } finally { this._busy = false; }
  }
  /** Bytes still waiting in the websocket (a backed-up phone connection). */
  backlog() {
    try { const rt = this.client.realtime; const c = rt.conn || (rt.socketAdapter && rt.socketAdapter.socket && rt.socketAdapter.socket.conn); return (c && c.bufferedAmount) || 0; } catch (e) { return 0; }
  }
  send(m) { if (this.ok) this.ch.send({ type: 'broadcast', event: 'm', payload: m }); }
  close() { this.closed = true; clearInterval(this._wd); this._wd = null; try { this.ch && this.client.removeChannel(this.ch); } catch (e) { /* ignore */ } }
}

/** Try to join the online room. Returns { transport, client } or null (solo fallback). */
export async function goOnline(room = 'town') {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    const client = await withTimeout(sb(), 8000, 'sdk'); const tp = new SupabaseTransport(client, room); await tp.connect(); return { transport: tp, client };
  } catch (e) { console.warn('[mp] online unavailable, solo mode:', e.message); return null; }
}

// ---- accounts ----
const FAKE = () => (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) ? window.__MP_FAKE_AUTH : null; // dev/test hook (localhost only)
export async function getUser() { const f = FAKE(); if (f) return (!f.pending && f.email) ? { id: f.id || 'fake-user', email: f.email, user_metadata: { name: f.name, full_name: f.name, avatar_url: f.avatar || null } } : null; try { const c = await sb(); const { data } = await c.auth.getSession(); return data.session ? data.session.user : null; } catch (e) { return null; } }
// Google sign-in. Web: normal redirect back to this page. Android app: Google refuses sign-in inside an embedded WebView, so the
// sign-in page opens in the phone's browser and comes back through the app link com.lonekeemstudios.app://auth-callback?code=...
// (AndroidManifest intent-filter, launchMode singleTask), handled by installNativeAuth() below. resume: 'mp' (town creator) or 'online' (world lobby).
export const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };
export const NATIVE_REDIRECT = 'com.lonekeemstudios.app://auth-callback';
export async function signInGoogle(resume = 'mp') {
  if (!googleAllowed()) throw new Error('Google sign-in is turned off with this age setting.');
  const c = await sb(); try { if (resume === 'online') localStorage.setItem('atq.online.resume', String(Date.now())); else sessionStorage.setItem('atq.mp.resume', '1'); } catch (e) { /* ignore */ }
  if (isNative()) {
    const { data, error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: NATIVE_REDIRECT, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } }); if (error) throw error;
    location.href = data.url; return; // Capacitor hands non-app URLs to the system browser
  }
  const redirectTo = location.href.split('#')[0].split('?')[0];
  const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } }); if (error) throw error;
}
let nativeAuthOn = false;
/** Android only: finish a Google sign-in when the browser hands the code back to the app. onDone(user|null) runs after the session is stored. */
export async function installNativeAuth(onDone) {
  if (!isNative() || nativeAuthOn) return; nativeAuthOn = true;
  const { App } = await import('@capacitor/app');
  const finish = async url => {
    if (!url || !url.startsWith(NATIVE_REDIRECT)) return; let code = null, err = null;
    try { const u = new URL(url.replace(NATIVE_REDIRECT, 'https://cb.local/')); code = u.searchParams.get('code'); err = u.searchParams.get('error_description') || u.searchParams.get('error'); } catch (e) { /* ignore */ }
    try { if (code) { const c = await sb(); const { data, error } = await c.auth.exchangeCodeForSession(code); if (error) throw error; onDone && onDone(data.user || null); } else onDone && onDone(null, err); } catch (e) { console.warn('[auth] code exchange failed', e); onDone && onDone(null, e.message || String(e)); }
  };
  App.addListener('appUrlOpen', ({ url }) => finish(url));
  try { const l = await App.getLaunchUrl(); if (l && l.url) finish(l.url); } catch (e) { /* ignore */ }
}
export async function signOut() {
  const f = FAKE();
  if (f) {
    window.__MP_FAKE_AUTH = {};
    try { window.dispatchEvent(new CustomEvent('atq-auth', { detail: { event: 'SIGNED_OUT' } })); } catch (e) { /* ignore */ }
    return;
  }
  const c = await sb(); await c.auth.signOut();
}
const isLocalHost = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
/** Auth changes (restored session, sign-in, sign-out). Localhost also listens for a window 'atq-auth' event so proofs can simulate a late sign-in. Returns unsubscribe. */
export function onAuthChange(cb) {
  let unsub = null, cancelled = false;
  sb().then(c => {
    if (cancelled) return;
    const { data } = c.auth.onAuthStateChange((event, session) => { try { cb(event, session || null); } catch (e) { /* ignore */ } });
    unsub = () => { try { data.subscription.unsubscribe(); } catch (e) { /* ignore */ } };
  }).catch(() => {});
  const local = ev => { try { cb((ev && ev.detail && ev.detail.event) || 'SIGNED_IN', ev && ev.detail && ev.detail.session); } catch (e) { /* ignore */ } };
  if (typeof window !== 'undefined' && isLocalHost()) window.addEventListener('atq-auth', local);
  return () => {
    cancelled = true;
    try { unsub && unsub(); } catch (e) { /* ignore */ }
    if (typeof window !== 'undefined') window.removeEventListener('atq-auth', local);
  };
}
/** Wait briefly for a persisted session to hydrate. Resolves quickly on INITIAL_SESSION if the user is signed out. */
async function waitForSession(c, ms = 1800) {
  const first = await getUser();
  if (first) return first;
  return await new Promise(resolve => {
    let done = false, unsub = null;
    const finish = u => { if (done) return; done = true; clearTimeout(t); try { unsub && unsub(); } catch (e) { /* ignore */ } resolve(u || null); };
    const t = setTimeout(async () => { finish(await getUser().catch(() => null)); }, ms);
    try {
      const { data } = c.auth.onAuthStateChange((event, session) => {
        if (session && session.user) finish(session.user);
        else if (event === 'INITIAL_SESSION') finish(session && session.user || null);
      });
      unsub = () => { try { data.subscription.unsubscribe(); } catch (e) { /* ignore */ } };
    } catch (e) { /* timeout path */ }
  });
}
/** 'admin' | 'moderator' | 'player' | null (signed out / unreachable). Reads the caller's own row via the server RPC. */
export async function getRole() {
  const f = FAKE();
  if (f) return (!f.pending && f.email) ? (f.role || 'player') : null;
  try {
    const c = await sb();
    const u = await waitForSession(c);
    if (!u) return null;
    let lastErr = null;
    for (let i = 0; i < 3; i++) {
      const { data, error } = await c.schema('public').rpc('mp_my_role');
      if (!error) return data;
      lastErr = error;
      await new Promise(r => setTimeout(r, 200 * (i + 1)));
    }
    if (lastErr) console.warn('[mp] mp_my_role failed', lastErr.message || lastErr);
    return null;
  } catch (e) { return null; }
}
/** Is the Google provider switched on in the Supabase dashboard? (button stays hidden until Keem finishes the OAuth setup) */
export async function googleEnabled() { try { const r = await withTimeout(fetch(SB_URL + '/auth/v1/settings', { headers: { apikey: SB_KEY } }), 4000, 'settings'); const j = await r.json(); return !!(j.external && j.external.google); } catch (e) { return false; } }
