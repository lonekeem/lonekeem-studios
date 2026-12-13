// Weekend Survival Tournaments: tracking + server sync.
// Counts MY zombie kills in Online Multiplayer (Quiet Falls) and Survival while a weekend is live, and the longest run of kills
// without dying. Batches go to public.tn_submit (the server picks the weekend, caps and rate-limits); the board is public.tn_top.
// Trophy rewards (Cosmetics Shop items that cannot be bought) unlock locally at the weekend milestone or a Top 3 finish.
import { onlineAllowed } from '../ui/gate.js';
import { rollStats, addKill, addDeath, weekendAt, milestoneHit, MILESTONE, TOP_N, TROPHY_IDS } from './tournamentCore.js';

const LS = (() => { try { localStorage.setItem('__t', 1); localStorage.removeItem('__t'); return localStorage; } catch (e) { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; } })();
const KEY = 'atq.tn.v1', PKEY = 'atq.tn.pending', TKEY = 'atq.tn.trophy';
const BATCH = 10, MAX_BATCH = 80, FLUSH_MS = 30000;
const world = () => import('./world.js');
const online = () => import('./online.js');
const isLocal = () => { try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname); } catch (e) { return false; } };
const qs = k => { try { return new URLSearchParams(location.search).has(k); } catch (e) { return false; } };
// localhost previews never write to the real boards unless a test explicitly opts in (and then mocks the network)
const canSubmit = () => onlineAllowed() && (!isLocal() || qs('tnsubmit'));

const readJ = (k, d) => { try { const v = JSON.parse(LS.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
let st = rollStats(readJ(KEY, null));
let pend = readJ(PKEY, { kills: 0, t0: 0, mode: 'town', week: null });
let flushT = 0, sending = false, lastSync = null;
const subs = new Set();
const save = () => { try { LS.setItem(KEY, JSON.stringify(st)); LS.setItem(PKEY, JSON.stringify(pend)); } catch (e) { /* full */ } };
const emit = () => { for (const f of subs) { try { f(stats()); } catch (e) { /* ui */ } } };
export const onTnChange = f => { subs.add(f); return () => subs.delete(f); };
export function stats() { st = rollStats(st); return Object.assign({}, st, { live: weekendAt().live, milestone: MILESTONE, pending: pend.kills | 0, lastSync }); }

export function tnKill(mode, opts = {}) {
  const r = addKill(st, mode === 'surv' ? 'surv' : 'town'); st = r.st;
  if (!r.counted) { save(); return false; }
  if (pend.week !== st.week) pend = { kills: 0, t0: 0, mode: 'town', week: st.week };
  if (!pend.t0) pend.t0 = Date.now(); pend.kills += 1; pend.mode = mode === 'surv' ? 'surv' : 'town';
  save();
  if (milestoneHit(st)) unlockTrophies('milestone');
  if (pend.kills >= BATCH) flushTn('batch'); else if (!flushT) flushT = setTimeout(() => { flushT = 0; flushTn('timer'); }, FLUSH_MS);
  emit(); return true;
}
export function tnDeath() { st = addDeath(st); save(); emit(); }

export async function flushTn(why) {
  if (sending || (pend.kills | 0) <= 0) return null;
  if (flushT) { clearTimeout(flushT); flushT = 0; }
  if (pend.week !== weekendAt(Date.now() - 10 * 60e3).week && pend.week !== weekendAt().week) { pend = { kills: 0, t0: 0, mode: 'town', week: null }; save(); return null; } // too late for the server's 15 min grace
  if (!canSubmit()) return null;
  const n = Math.min(MAX_BATCH, pend.kills | 0); const secs = Math.max(1, Math.round((Date.now() - (pend.t0 || Date.now())) / 1000));
  sending = true;
  try {
    const W = await world(); const p = await W.profile(); const g = W.guest();
    if (!p.name && p.kind === 'guest') { g.name = 'Survivor' + String(Math.abs([...g.id].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)) % 10000).padStart(4, '0'); try { LS.setItem('atq.guest', JSON.stringify(g)); } catch (e) { /* ignore */ } p.name = g.name; }
    const c = await (await online()).sb();
    const { data, error } = await c.rpc('tn_submit', { p_guest: p.kind === 'guest' ? g.id : null, p_secret: p.kind === 'guest' ? g.secret : null, p_name: p.name, p_kills: n, p_streak: st.best | 0, p_secs: secs, p_mode: pend.mode || 'town' });
    if (error) throw new Error(error.message);
    pend.kills = Math.max(0, pend.kills - n); pend.t0 = pend.kills ? Date.now() : 0; save();
    lastSync = (typeof data === 'string' ? JSON.parse(data) : data) || null; emit();
    if (pend.kills >= BATCH) { sending = false; return flushTn('more'); }
    return lastSync;
  } catch (e) {
    console.warn('[tournament] submit failed (' + why + '):', e && e.message);
    if (/no weekend|rejected: (empty|pace|hourly)/.test((e && e.message) || '')) { pend = { kills: 0, t0: 0, mode: 'town', week: st.week }; save(); }
    return null;
  } finally { sending = false; }
}

/** Board for the live weekend (or the most recent one). sort: 'kills' | 'streak'. */
export async function topTn(sort = 'kills', week = null) {
  if (!onlineAllowed()) throw new Error('Leaderboards are turned off with this age setting.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline. Check your connection and try again.');
  const W = await world(); const p = await W.profile(); const c = await (await online()).sb();
  const me = (p.kind === 'guest' && p.id && /^[0-9a-f-]{36}$/i.test(p.id)) ? p.id : null;
  const { data, error } = await c.rpc('tn_top', { p_sort: sort === 'streak' ? 'streak' : 'kills', p_limit: 10, p_me: me, p_week: week });
  if (error) throw new Error(error.message);
  let d = data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { throw new Error('Bad leaderboard response'); } }
  if (Array.isArray(d)) d = d[0] || {};
  if (!d || typeof d !== 'object') throw new Error('Bad leaderboard response');
  if (!Array.isArray(d.rows)) d.rows = [];
  if (d.me && d.week && (d.me.rank | 0) >= 1 && (d.me.rank | 0) <= TOP_N && !d.live) unlockTrophies('top' + d.me.rank, d.week);
  return d;
}

// ---------- trophy rewards ----------
export const trophyState = () => readJ(TKEY, { un: null, why: '', week: '' });
export function unlockTrophies(why, week) {
  try {
    const sv = (window.__atq && window.__atq.save) || null; if (!sv) return false;
    const have = Array.isArray(sv.cosmetics) ? sv.cosmetics : [];
    const add = TROPHY_IDS.filter(id => !have.includes(id)); if (!add.length) return false;
    sv.cosmetics = [...new Set([...have, ...add])];
    import('../game/data.js').then(m => m.writeSave(LS, sv)).catch(e => console.warn('[tournament] save', e));
    LS.setItem(TKEY, JSON.stringify({ un: Date.now(), why, week: week || st.week || '' }));
    try { dispatchEvent(new CustomEvent('atq:tntrophy', { detail: { why, ids: add } })); } catch (e) { /* ui */ }
    emit(); return true;
  } catch (e) { console.warn('[tournament] unlock', e); return false; }
}
// a weekend that ended: check once whether I finished Top 3 there
async function checkLastWeekend() {
  const W = weekendAt(); const wk = W.live ? st.prevWeek : (st.week || W.last);
  if (!wk || W.live && !st.prevWeek) return;
  const done = readJ('atq.tn.checked', {}); if (done[wk]) return;
  try { await topTn('kills', wk); done[wk] = Date.now(); LS.setItem('atq.tn.checked', JSON.stringify(done)); } catch (e) { /* next launch */ }
}

/** Survival mode: credit my kills there (Story Mode does not count). */
export function tnHookGame(g) {
  if (!g || g.__tnTracked) return; g.__tnTracked = true;
  const kz = g.killZ.bind(g);
  g.killZ = function (z, dir, o = {}) {
    const credit = g.survival && z && !z.dead && (!(o || {}).ai || z.playerHit);
    const r = kz(z, dir, o);
    if (credit) { try { tnKill('surv'); } catch (e) { /* tournament */ } }
    return r;
  };
  const od = g.onDeath;
  g.onDeath = function (...a) { if (g.survival) { try { tnDeath(); } catch (e) { /* tournament */ } } return od && od.apply(this, a); };
}

let installed = false;
export function installTournament() {
  if (installed) return; installed = true;
  const onHide = () => flushTn('hide');
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); });
  addEventListener('pagehide', onHide);
  if (pend.kills) setTimeout(() => flushTn('boot'), 8000);
  setTimeout(() => { if (canSubmit() || isLocal()) checkLastWeekend(); }, 12000);
  if (typeof window !== 'undefined') window.__atqTn = Object.assign(window.__atqTn || {}, { stats, flush: flushTn, top: topTn, unlock: unlockTrophies, trophy: trophyState });
}
