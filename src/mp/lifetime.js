// All-modes lifetime kills: batch real player kills and post them through public.lb_life_submit.
// Survival boards stay on lb_submit. This only adds kills going forward (plus a one-time server backfill).
import { onlineAllowed } from '../ui/gate.js';

const LS = (() => { try { localStorage.setItem('__l', 1); localStorage.removeItem('__l'); return localStorage; } catch (e) { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; } })();
const KEY = 'atq.lbLifePending';
const BATCH = 10;
const MAX_BATCH = 80;
const FLUSH_MS = 45000;
const world = () => import('./world.js');

let pending = { kills: 0, hs: 0, t0: 0 };
let flushT = 0;
let hooked = false;
let sending = false;

function loadPending() {
  try {
    const p = JSON.parse(LS.getItem(KEY) || 'null');
    if (p && (p.kills | 0) > 0) {
      pending.kills += p.kills | 0;
      pending.hs += p.hs | 0;
      pending.t0 = pending.t0 || p.t0 || Date.now();
    }
  } catch (e) { /* ignore */ }
}
function savePending() {
  if (pending.kills > 0) LS.setItem(KEY, JSON.stringify(pending));
  else LS.removeItem(KEY);
}

export function noteKill(opts = {}) {
  if (!onlineAllowed()) return;
  const n = Math.max(1, opts.n | 0 || 1);
  if (!pending.t0) pending.t0 = Date.now();
  pending.kills += n;
  if (opts.hs) pending.hs += n;
  savePending();
  if (pending.kills >= BATCH) flushKills('batch');
  else schedule();
}

function schedule() {
  if (flushT) return;
  flushT = setTimeout(() => { flushT = 0; flushKills('timer'); }, FLUSH_MS);
}

export async function flushKills(why) {
  if (sending) return;
  if (!onlineAllowed()) return;
  if (pending.kills <= 0) { loadPending(); if (pending.kills <= 0) return; }
  if (flushT) { clearTimeout(flushT); flushT = 0; }
  const batch = { kills: Math.min(MAX_BATCH, pending.kills | 0), hs: Math.min(pending.hs | 0, pending.kills | 0), t0: pending.t0 || Date.now() };
  batch.hs = Math.min(batch.hs, batch.kills);
  const secs = Math.max(1, Math.round((Date.now() - batch.t0) / 1000));
  sending = true;
  try {
    const m = await world();
    await m.submitLife({ kills: batch.kills, hs: batch.hs, secs });
    pending.kills = Math.max(0, pending.kills - batch.kills);
    pending.hs = Math.max(0, pending.hs - batch.hs);
    pending.t0 = pending.kills ? Date.now() : 0;
    savePending();
    if (pending.kills >= BATCH) { sending = false; return flushKills('more'); }
  } catch (e) {
    console.warn('[lifetime] submit failed (' + why + '):', e && e.message);
    savePending();
  } finally { sending = false; }
}

export function hookGame(g) {
  if (!g || g.__lifeTracked) return; g.__lifeTracked = true;
  const kz = g.killZ.bind(g);
  g.killZ = function (z, dir, o = {}) {
    const credit = z && !z.dead && (!(o || {}).ai || z.playerHit);
    const hs = !!(credit && (o || {}).head);
    const r = kz(z, dir, o);
    if (credit) noteKill({ hs });
    return r;
  };
}

export function installLifetime() {
  if (hooked) return; hooked = true;
  loadPending();
  const onHide = () => flushKills('hide');
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); });
  addEventListener('pagehide', onHide);
  if (pending.kills) schedule();
}
