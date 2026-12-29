// AQG-150: live Server Connection Status pill for the Online Quiet Falls (multiplayer) HUD.
// Inspired by the crisp "● Good" pill in Keem's Kemy app: compact rounded pill, dark navy fill, warm gold outline,
// glowing status dot + bold white label.  ● Good (green) · ● Low (amber) · ● Bad (red) · ● Offline (gray)
//
// Real measurement only (nothing is faked in play):
//  - navigator.onLine (+ 'online' / 'offline' events, applied at once)
//  - the room's Supabase Realtime transport state (SUBSCRIBED / CHANNEL_ERROR / TIMED_OUT / CLOSED, reconnecting) when the town is online
//  - a lightweight round-trip ping every ~9 s: GET <Supabase>/auth/v1/health (read-only, no rows, no lobby join) with a 6 s abort timeout
//  - the realtime heartbeat latency / heartbeat timeouts reported by the transport, and the websocket send backlog (packet stalls)
// Tap the pill -> small auto-dismissing popover ("Server: Good · 64 ms"). Everything is removed on town exit().
// window.__atqNetPill.setMockState(state, ms) exists ONLY so Playwright can screenshot all 4 states; it never touches the network.
import { SB_URL, SB_KEY } from './online.js';

const GOOD_MS = 150, LOW_MS = 320, PING_EVERY = 9000, PING_TIMEOUT = 6000, TICK = 1500;
const LABEL = { good: 'Good', low: 'Low', bad: 'Bad', offline: 'Offline' };
const CSS = `
#netPill{position:fixed;z-index:14;display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px 0 8px;box-sizing:border-box;border-radius:999px;
  background:linear-gradient(180deg,rgba(22,27,40,.94),rgba(10,13,20,.94));border:2px solid #e9b949;color:#fff;font:800 12px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  letter-spacing:.01em;white-space:nowrap;cursor:pointer;pointer-events:auto;box-shadow:0 1px 4px rgba(0,0,0,.55),0 0 0 1px rgba(0,0,0,.35);-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:manipulation}
#netPill .npd{width:9px;height:9px;border-radius:50%;flex:none;background:#94a3b8;box-shadow:0 0 6px 1px rgba(148,163,184,.75)}
#netPill[data-s="good"] .npd{background:#22e584;box-shadow:0 0 6px 1px rgba(34,229,132,.85)}
#netPill[data-s="low"] .npd{background:#facc15;box-shadow:0 0 6px 1px rgba(250,204,21,.85)}
#netPill[data-s="bad"] .npd{background:#ef4444;box-shadow:0 0 6px 1px rgba(239,68,68,.85)}
#netPill[data-s="offline"] .npd{background:#94a3b8;box-shadow:0 0 5px 1px rgba(148,163,184,.6)}
#netPill .npl{color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.6)}
#netPill:active{transform:scale(.96)}
#netPillTip{position:fixed;z-index:61;display:none;align-items:center;gap:6px;padding:5px 10px;border-radius:10px;background:rgba(12,15,22,.95);border:1px solid rgba(233,185,73,.75);
  color:#fff;font:700 11.5px/1.25 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;white-space:nowrap;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.6)}
#netPillTip.on{display:inline-flex}
#netPillTip .npd{width:8px;height:8px;border-radius:50%;flex:none;background:#94a3b8}
#netPillTip[data-s="good"] .npd{background:#22e584}#netPillTip[data-s="low"] .npd{background:#facc15}#netPillTip[data-s="bad"] .npd{background:#ef4444}
body.atq-pause #netPill,body.atq-pause #netPillTip,body.photo #netPill,body.photo #netPillTip,body.cine #netPill,body.cine #netPillTip{display:none!important}
@media (max-height:380px){#netPill{height:22px;font-size:11px;padding:0 9px 0 7px;gap:5px}#netPill .npd{width:8px;height:8px}}
`;

let cur = null;

/** Attach the pill to the running town. getTransport() returns the SupabaseTransport (or null in local / solo rooms). */
export function attachNetPill({ getTransport = () => null, local = false } = {}) {
  if (cur) { try { cur.dispose(); } catch (e) { /* old */ } }
  if (!document.getElementById('netpill-css')) { const s = document.createElement('style'); s.id = 'netpill-css'; s.textContent = CSS; document.head.appendChild(s); }
  const pill = document.createElement('button'); pill.id = 'netPill'; pill.type = 'button'; pill.dataset.s = 'good'; pill.setAttribute('aria-label', 'Server connection status');
  pill.innerHTML = '<i class="npd" aria-hidden="true"></i><span class="npl">Good</span>';
  const tip = document.createElement('div'); tip.id = 'netPillTip'; tip.setAttribute('role', 'status'); tip.innerHTML = '<i class="npd" aria-hidden="true"></i><span class="npt"></span>';
  document.body.append(pill, tip);

  const S = { warm: false, state: 'good', ms: null, why: '', samples: [], pingMs: null, pingFail: 0, pingAt: 0, inflight: null, mock: null, dead: false, hbSeen: 0, hbAt: 0, hbBad: 0 };
  const timers = [], listeners = [];
  const on = (t, f, o) => { addEventListener(t, f, o); listeners.push([t, f, o]); };
  const tp = () => { try { return getTransport() || null; } catch (e) { return null; } };

  async function ping() {
    if (S.dead || S.inflight) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { S.pingFail++; S.pingAt = Date.now(); return; }
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null; S.inflight = ac;
    const to = setTimeout(() => { try { ac && ac.abort(); } catch (e) { /* abort */ } }, PING_TIMEOUT);
    const t0 = performance.now();
    try {
      // any HTTP answer (even 401) proves the server is reachable; only the round-trip time matters
      await fetch(SB_URL + '/auth/v1/health?_p=' + Date.now(), { method: 'GET', cache: 'no-store', headers: { apikey: SB_KEY }, signal: ac ? ac.signal : undefined });
      const ms = performance.now() - t0; if (!S.warm) { S.warm = true; S.inflight = null; clearTimeout(to); setTimeout(ping, 250); return; }
      S.pingMs = ms; S.pingFail = 0; S.samples.push(ms); if (S.samples.length > 3) S.samples.shift();
    } catch (e) { S.pingFail++; S.pingMs = null; }
    finally { clearTimeout(to); S.inflight = null; S.pingAt = Date.now(); classify(); }
  }
  const median = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };

  function measure() {
    // returns { state, ms, why }
    if (S.mock) return { state: S.mock.state, ms: S.mock.ms, why: 'mock' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { state: 'offline', ms: null, why: 'browser offline' };
    const t = tp();
    if (t) {
      const st = t.ch && t.ch.state;
      if (t.closed) return { state: 'offline', ms: null, why: 'disconnected' };
      if (!t.ok || (st && st !== 'joined')) return { state: 'bad', ms: null, why: 'reconnecting' };
    }
    let ms = median(S.samples);
    if (t && t.hb) {
      if (t.hb.n !== S.hbSeen) { S.hbSeen = t.hb.n; S.hbAt = Date.now(); }
      if (t.hb.timeouts > S.hbBad) { S.hbBad = t.hb.timeouts; S.hbTimeoutAt = Date.now(); }
      if (t.hb.last > 0 && S.hbAt && Date.now() - S.hbAt < 60000) ms = ms == null ? t.hb.last : Math.max(ms, t.hb.last);
    }
    if (S.pingFail >= 2) return { state: t && t.ok ? 'bad' : 'offline', ms: null, why: 'server unreachable' };
    if (S.pingFail === 1 && ms == null) return { state: 'bad', ms: null, why: 'ping failed' };
    let backlog = 0; try { backlog = t && t.backlog ? t.backlog() : 0; } catch (e) { /* backlog */ }
    if (backlog > 32768) return { state: 'bad', ms, why: 'packet stall' };
    if (S.hbTimeoutAt && Date.now() - S.hbTimeoutAt < 30000) return { state: 'bad', ms, why: 'heartbeat timeout' };
    if (ms == null) return { state: S.pingFail ? 'bad' : 'good', ms: null, why: 'measuring' };
    if (ms > LOW_MS) return { state: 'bad', ms, why: 'high latency' };
    // small hysteresis so a ping hovering on a threshold does not flicker the pill
    const prev = S.state, g = prev === 'good' ? GOOD_MS + 25 : GOOD_MS, l = prev === 'bad' ? LOW_MS - 30 : LOW_MS;
    if (ms >= l || ms >= g) return { state: 'low', ms, why: 'moderate latency' };
    return { state: 'good', ms, why: 'ok' };
  }
  function classify() {
    if (S.dead) return;
    const m = measure(); S.state = m.state; S.ms = m.ms; S.why = m.why;
    if (pill.dataset.s !== m.state) pill.dataset.s = m.state;
    const lab = pill.querySelector('.npl'); if (lab.textContent !== LABEL[m.state]) lab.textContent = LABEL[m.state];
    pill.setAttribute('aria-label', 'Server connection: ' + LABEL[m.state] + (m.ms != null && m.state !== 'offline' ? ', ' + Math.round(m.ms) + ' ms' : ''));
    if (tip.classList.contains('on')) paintTip();
    place();
  }
  const detail = () => {
    const st = LABEL[S.state];
    if (S.state === 'offline') return 'Server: Offline — check connection';
    if (S.why === 'reconnecting') return 'Server: Bad · reconnecting…';
    if (S.ms == null) return 'Server: ' + st + (S.why === 'measuring' ? ' · measuring…' : '');
    return 'Server: ' + st + ' · ' + Math.round(S.ms) + ' ms';
  };
  function paintTip() { tip.dataset.s = S.state; tip.querySelector('.npt').textContent = detail(); }

  // ---- placement: just under the rank badge (#rkHud, top-left under the health bar); flips / nudges if anything is in the way ----
  // HUD overlap fix: the Medkit button (#medBtn, the health / heal button) also sits just under the rank badge, so the pill must
  // treat it as an obstacle (it used to land exactly on top of it and hide it). While the Medkit is there the pill goes to the
  // right of the rank badge / health bar column instead.
  const AVOID = ['#medBtn', '#rkHud', '#hpb', '#pfp', '#mini', '#hudTop', '#obj', '#vcBar', '#hudr', '#hudr2', '#wbHud', '#wbBanner', '#frChip', '#mpNetBanner', '#touch button', '#touch #stickBase', '#mpt .chatui', '#hpTxt', '#ammoTxt', '#wbar'];
  const vis = e => { if (!e) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return null; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 ? r : null; };
  const hit = (a, b, pad = 3) => !(a.right + pad <= b.left || b.right + pad <= a.left || a.bottom + pad <= b.top || b.bottom + pad <= a.top);
  let placedKey = '';
  function place() {
    if (S.dead) return;
    try {
      const P = window.__atqPtr || ((x, y) => ({ x, y }));
      const map = r => { const a = P(r.left, r.top), b = P(r.right, r.bottom); return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) }; };
      const lw = window.innerWidth, lh = window.innerHeight;
      const obs = []; for (const sel of AVOID) for (const e of document.querySelectorAll(sel)) { if (e === pill) continue; const r = vis(e); if (r) obs.push(map(r)); }
      const rk = vis(document.getElementById('rkHud')), hp = vis(document.getElementById('hpb'));
      const anchor = rk ? map(rk) : hp ? map(hp) : { left: 8, right: 40, top: 8, bottom: 16 };
      const w = pill.offsetWidth || 64, h = pill.offsetHeight || 24;
      const cands = [
        [anchor.right + 6, anchor.top - 2], // AQG-213: keep the status pill beside the rank badge, where it sat before the Medkit button moved
        [anchor.left, anchor.bottom + 5],
        [anchor.left, anchor.bottom + 5 + h + 5],
      ];
      // slide down past obstacles in the left column if both first choices are blocked
      for (let k = 2; k < 7; k++) cands.push([anchor.left, anchor.bottom + 5 + k * (h + 4)]);
      let pick = cands[0];
      for (const [x, y] of cands) { const r = { left: x, right: x + w, top: y, bottom: y + h }; if (x < 2 || y < 2 || r.right > lw - 2 || r.bottom > lh - 2) continue; if (!obs.some(o => hit(r, o))) { pick = [x, y]; break; } }
      const key = Math.round(pick[0]) + ',' + Math.round(pick[1]); if (key !== placedKey) { placedKey = key; pill.style.left = Math.round(pick[0]) + 'px'; pill.style.top = Math.round(pick[1]) + 'px'; }
      if (tip.classList.contains('on')) placeTip();
    } catch (e) { /* place */ }
  }
  function placeTip() {
    // try: right of the pill, right of the rank badge (top row), below the pill, above the pill; take the first spot clear of every HUD element
    const P = window.__atqPtr || ((x, y) => ({ x, y }));
    const map = r => { const a = P(r.left, r.top), b = P(r.right, r.bottom); return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) }; };
    const pr = map(pill.getBoundingClientRect()); const rke = document.getElementById('rkHud'); const rk = rke && vis(rke) ? map(rke.getBoundingClientRect()) : null;
    const w = tip.offsetWidth || 150, h = tip.offsetHeight || 26, lw = window.innerWidth, lh = window.innerHeight;
    const obs = []; for (const sel of AVOID) for (const e of document.querySelectorAll(sel)) { const r = vis(e); if (r) obs.push(map(r)); }
    const cy = (pr.top + pr.bottom) / 2 - h / 2;
    const cands = [[pr.right + 6, cy]]; if (rk) cands.push([rk.right + 6, (rk.top + rk.bottom) / 2 - h / 2]);
    // narrow phones: the gap between the rank badge and the objective banner is too small -> tuck it under the chat row, right of RUN / CRCH
    const che = document.querySelector('#mpt .chatui'); const chr = che && vis(che) ? map(che.getBoundingClientRect()) : null;
    const run = document.getElementById('tRun'); const rr = run && vis(run) ? map(run.getBoundingClientRect()) : null;
    if (chr) cands.push([(rr ? rr.right : pr.right) + 8, chr.bottom + 6], [pr.left, chr.bottom + 6]);
    cands.push([pr.left, pr.bottom + 6], [pr.left, pr.top - h - 6], [pr.right + 6, pr.bottom + 6]);
    let pick = null;
    for (const [x, y] of cands) { const r = { left: x, right: x + w, top: y, bottom: y + h }; if (x < 2 || y < 2 || r.right > lw - 2 || r.bottom > lh - 2) continue; if (!obs.some(o => hit(r, o))) { pick = [x, y]; break; } }
    if (!pick) pick = rk ? [rk.right + 6, rk.top] : [pr.right + 6, cy];
    tip.style.left = Math.round(pick[0]) + 'px'; tip.style.top = Math.round(pick[1]) + 'px';
  }
  let tipT = 0;
  const hideTip = () => { clearTimeout(tipT); tipT = 0; tip.classList.remove('on'); };
  const showTip = () => { classify(); paintTip(); tip.classList.add('on'); placeTip(); clearTimeout(tipT); tipT = setTimeout(hideTip, 2800); };
  const tap = e => { e.preventDefault(); e.stopPropagation(); if (tip.classList.contains('on')) hideTip(); else showTip(); };
  pill.addEventListener('click', tap);
  for (const ev of ['pointerdown', 'touchstart', 'mousedown']) pill.addEventListener(ev, e => e.stopPropagation(), { passive: true });

  on('online', () => { S.pingFail = 0; classify(); ping(); });
  on('offline', () => classify());
  on('resize', () => { placedKey = ''; place(); });
  on('orientationchange', () => { placedKey = ''; setTimeout(place, 300); });
  timers.push(setInterval(classify, TICK));
  timers.push(setInterval(ping, PING_EVERY));
  classify(); ping();

  const api = {
    state: () => ({ state: S.state, ms: S.ms == null ? null : Math.round(S.ms), why: S.why, detail: detail(), samples: S.samples.map(Math.round), pingFail: S.pingFail, local }),
    refresh: () => { classify(); return api.state(); },
    pingNow: () => ping(),
    rects: () => { const r = pill.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; },
    setMockState(state, ms) { if (!LABEL[state]) return false; S.mock = { state, ms: ms == null ? null : +ms }; classify(); return true; },
    clearMock() { S.mock = null; classify(); },
    showDetail: showTip,
    dispose() {
      if (S.dead) return; S.dead = true; hideTip();
      for (const t of timers) clearInterval(t); timers.length = 0;
      for (const [t, f, o] of listeners) removeEventListener(t, f, o); listeners.length = 0;
      try { S.inflight && S.inflight.abort(); } catch (e) { /* abort */ }
      pill.remove(); tip.remove();
      if (cur === api) cur = null; if (window.__atqNetPill === api) delete window.__atqNetPill;
    },
  };
  cur = api; window.__atqNetPill = api;
  return api;
}
