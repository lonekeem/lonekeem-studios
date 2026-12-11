// AQG-119: one small check-in per app launch so Keem's admin "Players & Testers" list shows everyone who has the game.
// Sent: the random install id the guest leaderboard already uses, in-game name, platform, app version and build channel.
// Not sent: email, location, IP-derived data, contacts. The server stores at most one write per launch / account change.
import { onlineAllowed } from '../ui/gate.js';

const LS = (() => { try { return localStorage; } catch (e) { return null; } })();
const get = k => { try { return LS && LS.getItem(k); } catch (e) { return null; } };
const set = (k, v) => { try { LS && LS.setItem(k, v); } catch (e) { /* private mode */ } };
const del = k => { try { LS && LS.removeItem(k); } catch (e) { /* ignore */ } };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15); return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

// Same record and format as world.js guest(), so a guest's leaderboard entry and install line up in the roster.
function install() {
  let g = null; try { g = JSON.parse(get('atq.guest') || 'null'); } catch (e) { g = null; }
  if (!g || !g.id || !g.secret) { g = { id: uuid(), secret: uuid().replace(/-/g, '') + uuid().replace(/-/g, ''), name: (g && g.name) || '' }; set('atq.guest', JSON.stringify(g)); }
  return g;
}

export function platformOf() {
  try { const cap = window.Capacitor; const p = cap && cap.getPlatform && cap.getPlatform(); if (p === 'android' || p === 'ios') return p; } catch (e) { /* ignore */ }
  return 'web';
}

// ?tester=1 on any link marks this copy as a tester (sticky); ?tester=0 clears it.
export function testerLink() {
  try {
    const v = new URLSearchParams(location.search).get('tester');
    if (v === '1' || v === 'true') set('atq.tester', '1');
    else if (v === '0' || v === 'false') del('atq.tester');
  } catch (e) { /* ignore */ }
  return get('atq.tester') === '1';
}

async function channelOf(plat) {
  if (isLocal()) return 'dev';
  if (plat === 'web') return 'web';
  try {
    const { App } = await import('@capacitor/app');
    const info = await App.getInfo();
    const v = String((info && (info.version || info.build)) || '');
    return /debug/i.test(v) ? 'debug' : 'release';
  } catch (e) { return 'debug'; }
}

function localName() {
  try { const p = JSON.parse(get('atq.profile.v1') || 'null'); if (p && p.name) return String(p.name).slice(0, 20); } catch (e) { /* ignore */ }
  try { const g = JSON.parse(get('atq.guest') || 'null'); if (g && g.name) return String(g.name).slice(0, 20); } catch (e) { /* ignore */ }
  return '';
}

/** Build the check-in payload (exported for tests). */
export async function pingArgs() {
  const g = install(), plat = platformOf(), chan = await channelOf(plat);
  const tester = chan === 'debug' || chan === 'dev' || testerLink();
  return {
    p_device: g.id, p_secret: g.secret, p_platform: plat,
    p_version: String(window.ATQ_VER || '').slice(0, 24) || null,
    p_channel: chan, p_tester: tester,
    p_name: onlineAllowed() ? localName() || null : null,   // kids under 13 are counted without a name
  };
}

let lastKey = '', busy = false, hooked = false;
export async function pingInstall(reason = 'launch') {
  // local dev / headless tests never write to the real table (set atq.ping.local=1 to test on purpose)
  if (isLocal() && get('atq.ping.local') !== '1') return { skipped: 'local' };
  if (busy) return { skipped: 'busy' };
  busy = true;
  try {
    const { sb, getUser, onAuthChange } = await import('./online.js');
    const u = await getUser().catch(() => null);
    const key = (u && u.id) || 'guest';
    if (key === lastKey) return { skipped: 'same' };
    const c = await sb();
    const { data, error } = await c.schema('public').rpc('atq_app_ping', await pingArgs());
    if (error) throw new Error(error.message);
    lastKey = key;
    if (!hooked) { hooked = true; onAuthChange(ev => { if (ev === 'SIGNED_IN') setTimeout(() => pingInstall('signin'), 1500); }); }
    return data;
  } catch (e) { console.warn('[atq] check-in skipped (' + reason + '):', e && e.message); return { error: true }; }
  finally { busy = false; }
}

/** Once per launch, after the game has settled so it never slows the first screen. */
export function scheduleInstallPing(ms = 7000) {
  testerLink();
  setTimeout(() => {
    const go = () => pingInstall('launch');
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 5000 }); else go();
  }, ms);
}
