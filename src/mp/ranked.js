// RANKED — competitive seasons for online multiplayer (Call of Duty Mobile style, kept short).
//
// This is NOT the career level ladder (Rookie … Apex Legend in src/ui/rankCore.js). Ranked is a separate
// monthly ladder: Bronze, Silver, Gold, Platinum, Diamond, Master (3 divisions each: III, II, I) and Legend
// (no divisions). 100 rank points (RP) per division. Legend starts at 1,800 RP.
//
// Call this from grantMatchRewards (src/mp/matchRewards.js). Do not fork the math.
// Every online mode exposes grantMatchRewards({ mode, won, kills, mvp }) and that function
// calls reportRankedResult with the same object. `deaths` is optional (0 when omitted),
// so a mode can pass the grantMatchRewards argument straight through:
//
//   import { grantMatchRewards } from '../mp/matchRewards.js'; // src/mp/town/*
//   import { grantMatchRewards } from './matchRewards.js';     // src/mp/*
//   grantMatchRewards({ mode: 'tdm', won, kills, mvp });
//   // pays that mode's cash + career XP, then:
//   //   reportRankedResult({ mode, won, kills, mvp, deaths })
//
// Modes:
//   prophunt  — Paint & Prop Hunt. src/mp/town/propHunt.js exports grantMatchRewards and
//               calls it once per finished round (marker RANKED-HOOK).
//   infection — Infection. At the real match end, call grantMatchRewards({ mode: 'infection', won, kills, mvp }).
//   tdm       — Team Deathmatch. Same call with mode: 'tdm'.
//   gungame   — Gun Game. Same call with mode: 'gungame'. won = this player won.
//   ffa       — Free-for-all. Same call with mode: 'ffa'. won = this player won.
//
// reportRankedResult({ mode, won, kills, deaths, mvp })
//   won:    true if THIS player's team (or the player, in FFA / Gun Game) won
//   kills:  eliminations (Prop Hunt: hunter catches)
//   deaths: times eliminated (optional; Prop Hunt: 1 if the hider was caught)
//   mvp:    true if this player was the single match MVP
//   Returns null when mode is not ranked. Otherwise:
//     { ok, delta, shield, up, tierUp, down, before, after, bonus, rank }
//     bonus is { cash, xp, divisions } on a promotion (0s otherwise). The rank-up
//     animation plays, and payRankBonus in matchRewards.js adds that cash and career XP.
//
// getRank() -> points, peak, season, seasonEnd, label, tier, division, into, need, pct, next,
//              wins, losses, kills, mvp, rewards, claims, shield
// rankedBadgeHTML(full?) -> HTML pill. full=true prints "Gold II"; the HUD uses the short form.
// claimSeasonRewards() -> one tap claims every end-of-season cosmetic waiting in `claims`.
//
// Points (easy on purpose):
//   Win  +28 RP, plus a performance bonus: +2 per kill (first 8), +10 if MVP, −1 per death (first 6). Bonus never goes below 0.
//   Loss −12 RP, but the bonus gives half of itself back. A loss still costs at least 4 RP before protection.
//   Bronze: losses cost nothing. Silver: losses cost half, and you cannot drop back into Bronze.
//   You cannot go below 0 RP. Cap is 20,000.
//
// Seasons are calendar months in UTC (2026-12). When the month changes, RP drops by 300 (3 divisions),
// never below Bronze III. Each rank reached that season queues a badge and a frame. Diamond, Master
// and Legend also queue a weapon finish. Nothing is granted until the player taps Claim once
// (claimSeasonRewards). Saved on the device (localStorage atq.ranked.v1). Signed-in players also sync through
// public.ranked_report (the server recomputes the delta — the client cannot set RP).
// public.ranked_top reads the top 100. Migration: supabase/migrations/20261214_ranked.sql
// (not applied to production here).
//
// Story, Survival, and Quiet Falls free roam do not call this.

export const RANKED_MODES = Object.freeze(['prophunt', 'infection', 'tdm', 'gungame', 'ffa']);
export const RP_STEP = 100;
export const WIN_RP = 28;
export const LOSS_RP = 12;
export const LOSS_MIN = 4;
export const KILL_RP = 2;
export const KILL_CAP = 8;
export const MVP_RP = 10;
export const DEATH_CAP = 6;
export const POINTS_CAP = 20000;
export const SOFT_DIVISIONS = 3;
export const LEGEND_AT = 18 * RP_STEP; // 1800
export const RANKUP_CASH = 200;
export const RANKUP_CASH_TIER = 400;
export const RANKUP_XP = 40;
export const RANKUP_XP_TIER = 80;
export const STORE_KEY = 'atq.ranked.v1';
const FINISH_TIERS = new Set(['diamond', 'master', 'legend']);

export const TIERS = Object.freeze([
  { id: 'bronze', name: 'Bronze', c: '#e0a15a', d: '#6b3e12' },
  { id: 'silver', name: 'Silver', c: '#d5dbe3', d: '#5c6770' },
  { id: 'gold', name: 'Gold', c: '#f2c14e', d: '#8a6410' },
  { id: 'platinum', name: 'Platinum', c: '#7fd4c8', d: '#1d6b62' },
  { id: 'diamond', name: 'Diamond', c: '#7ec8ff', d: '#1a4f86' },
  { id: 'master', name: 'Master', c: '#c58bff', d: '#5a2a93' },
  { id: 'legend', name: 'Legend', c: '#ffd34d', d: '#8a6200' },
]);

/** Badge + frame for every tier. Diamond and above also get a weapon finish. Ids match src/ui/rewardsCatalog.js. */
export function tierRewards(tierId) {
  const t = TIERS.find(x => x.id === tierId) || TIERS[0];
  const items = [
    { kind: 'badge', id: 'badge_rk_' + t.id, name: t.name + ' Badge' },
    { kind: 'frame', id: 'frame_rk_' + t.id, name: t.name + ' Frame' },
  ];
  if (FINISH_TIERS.has(t.id)) items.push({ kind: 'finish', id: 'wf_rk_' + t.id, name: t.name + ' Finish' });
  return items;
}
export function allRewardItems() { return TIERS.flatMap(t => tierRewards(t.id)); }
/** Tiers from Bronze up through the tier `points` sits in. */
export function tiersReached(points) {
  const id = placement(points).tier.id;
  const i = TIERS.findIndex(t => t.id === id);
  return TIERS.slice(0, (i < 0 ? 0 : i) + 1);
}
/** Cash and career XP for climbing one or more divisions. Zeros when the label did not go up. */
export function rankUpBonus(before, after) {
  if (!before || !after || !(after.index > before.index) || !(after.points > before.points)) return { cash: 0, xp: 0, divisions: 0 };
  const divisions = after.index - before.index;
  const tierUp = after.tier.id !== before.tier.id;
  return { cash: divisions * RANKUP_CASH + (tierUp ? RANKUP_CASH_TIER : 0), xp: divisions * RANKUP_XP + (tierUp ? RANKUP_XP_TIER : 0), divisions };
}

const ROMAN = ['III', 'II', 'I'];
const clampInt = (n, lo, hi) => {
  n = Math.floor(+n || 0);
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
};
const clampPoints = n => clampInt(n, 0, POINTS_CAP);

export function seasonKey(ms = Date.now()) {
  const d = new Date(ms);
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
export function seasonEndMs(ms = Date.now()) {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}
export function formatSeasonEnd(ms = Date.now()) {
  const end = seasonEndMs(ms);
  try {
    return new Date(end).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }) + ' UTC';
  } catch (e) {
    return new Date(end).toISOString().slice(0, 10) + ' UTC';
  }
}

/** Division index. 0 = Bronze III … 17 = Master I, 18+ = Legend. */
export function divisionIndex(points) {
  return Math.floor(clampPoints(points) / RP_STEP);
}

export function placement(points) {
  points = clampPoints(points);
  const index = divisionIndex(points);
  const into = points % RP_STEP;
  if (index >= 18) {
    const tier = TIERS[6];
    return { points, index, tier, division: null, label: 'Legend', into: points - LEGEND_AT, need: 0, pct: 1, next: null, shield: '' };
  }
  const tier = TIERS[Math.floor(index / 3)];
  const division = ROMAN[index % 3];
  const nextIndex = index + 1;
  const next = nextIndex >= 18 ? 'Legend' : TIERS[Math.floor(nextIndex / 3)].name + ' ' + ROMAN[nextIndex % 3];
  const shield = index < 3 ? 'bronze' : index < 6 ? 'silver' : '';
  return { points, index, tier, division, label: tier.name + ' ' + division, into, need: RP_STEP, pct: into / RP_STEP, next, shield };
}

export function ladder() {
  const rows = [];
  for (let i = 0; i < 18; i++) {
    const tier = TIERS[Math.floor(i / 3)];
    rows.push({ index: i, tier, label: tier.name + ' ' + ROMAN[i % 3], min: i * RP_STEP, max: i * RP_STEP + 99 });
  }
  rows.push({ index: 18, tier: TIERS[6], label: 'Legend', min: LEGEND_AT, max: null });
  return rows;
}

/** Performance bonus. Never negative. Kill credit stops at 8, death tax at 6. */
export function perfBonus(kills, deaths, mvp) {
  const k = clampInt(kills, 0, 100000);
  const d = clampInt(deaths, 0, 100000);
  return Math.max(0, Math.min(KILL_CAP, k) * KILL_RP + (mvp ? MVP_RP : 0) - Math.min(DEATH_CAP, d));
}

/**
 * RP change for one match from `points`.
 * Returns { delta, points, shield, perf }.
 * Shield is 'bronze' | 'silver' | ''.
 */
export function pointDelta(points, input = {}) {
  points = clampPoints(points);
  const won = !!input.won;
  const perf = perfBonus(input.kills, input.deaths, input.mvp);
  let raw = won ? WIN_RP + perf : -Math.max(LOSS_MIN, LOSS_RP - Math.floor(perf / 2));
  const idx = divisionIndex(points);
  let shield = '';
  if (!won) {
    if (idx < 3) { raw = 0; shield = 'bronze'; }
    else if (idx < 6) {
      raw = -Math.ceil(Math.abs(raw) / 2);
      if (points + raw < 300) raw = 300 - points;
      if (raw > 0) raw = 0;
      shield = 'silver';
    }
  }
  const next = clampPoints(points + raw);
  return { delta: next - points, points: next, shield, perf };
}

export function softResetPoints(points) {
  return clampPoints(clampPoints(points) - SOFT_DIVISIONS * RP_STEP);
}

function knownItem(id) { return allRewardItems().find(c => c.id === id) || null; }

function blankState(ms) {
  return { v: 1, season: seasonKey(ms), points: 0, peak: 0, wins: 0, losses: 0, kills: 0, deaths: 0, mvp: 0, rewards: [], claims: [], pending: [], played: false };
}

function cleanReward(r) {
  if (!r || typeof r !== 'object') return null;
  const known = knownItem(String(r.id || '').slice(0, 40));
  if (!known) return null;
  const tier = TIERS.some(t => t.id === r.tier) ? r.tier : (known.id.split('_').pop());
  return { id: known.id, kind: known.kind, tier, name: known.name, season: String(r.season || '').slice(0, 7) };
}
function cleanClaim(c) {
  if (!c || typeof c !== 'object' || !TIERS.some(t => t.id === c.tier)) return null;
  const items = tierRewards(c.tier).filter(it => Array.isArray(c.items) && c.items.some(x => x && x.id === it.id));
  if (!items.length) return null;
  return { season: String(c.season || '').slice(0, 7), tier: c.tier, items };
}
/** Queue unclaimed badge / frame / finish rows for every tier up to oldPeak. Already owned ids are skipped. */
export function queueSeasonClaims(state, oldPeak, oldSeason) {
  const st = state;
  st.claims = Array.isArray(st.claims) ? st.claims : [];
  if (!st.played && !(oldPeak > 0)) return [];
  const added = [];
  const owned = new Set([...(st.rewards || []).map(r => r.id), ...st.claims.flatMap(c => c.items.map(i => i.id))]);
  for (const tier of tiersReached(oldPeak)) {
    const items = tierRewards(tier.id).filter(it => !owned.has(it.id));
    if (!items.length) continue;
    const claim = { season: String(oldSeason || '').slice(0, 7), tier: tier.id, items };
    st.claims.push(claim);
    items.forEach(it => owned.add(it.id));
    added.push(claim);
  }
  return added;
}

function cleanState(raw, ms) {
  const b = blankState(ms);
  if (!raw || typeof raw !== 'object') return b;
  const points = clampPoints(raw.points);
  b.season = /^\d{4}-\d{2}$/.test(raw.season) ? raw.season : b.season;
  b.points = points;
  b.peak = clampPoints(Math.max(points, +raw.peak || 0));
  b.wins = clampInt(raw.wins, 0, 1000000);
  b.losses = clampInt(raw.losses, 0, 1000000);
  b.kills = clampInt(raw.kills, 0, 10000000);
  b.deaths = clampInt(raw.deaths, 0, 10000000);
  b.mvp = clampInt(raw.mvp, 0, 1000000);
  b.played = !!(raw.played || b.wins || b.losses || b.peak > 0);
  b.rewards = Array.isArray(raw.rewards) ? raw.rewards.map(cleanReward).filter(Boolean).slice(0, 40) : [];
  b.claims = Array.isArray(raw.claims) ? raw.claims.map(cleanClaim).filter(Boolean).slice(0, 20) : [];
  b.pending = Array.isArray(raw.pending) ? raw.pending.filter(p => p && RANKED_MODES.includes(p.mode) && p.id).slice(0, 20) : [];
  return b;
}

/** Apply a month roll onto a state copy. Queues claimable cosmetics; does not grant them. */
export function rollSeason(state, ms = Date.now()) {
  const st = cleanState(state, ms);
  const nowKey = seasonKey(ms);
  if (st.season === nowKey) return { state: st, changed: false, claims: [], oldPeak: st.peak, oldSeason: st.season };
  const oldPeak = st.peak;
  const oldSeason = st.season;
  const claims = queueSeasonClaims(st, oldPeak, oldSeason);
  st.points = softResetPoints(st.points);
  st.peak = st.points;
  st.wins = 0; st.losses = 0; st.kills = 0; st.deaths = 0; st.mvp = 0;
  st.played = false;
  st.season = nowKey;
  return { state: st, changed: true, claims, oldPeak, oldSeason };
}

/**
 * Pure match apply. Does not touch storage.
 * input.mode must be a RANKED_MODES value or the match is ignored (season roll still happens).
 */
export function applyRanked(state, input = {}, ms = Date.now()) {
  const rolled = rollSeason(state, ms);
  const st = rolled.state;
  const before = placement(st.points);
  if (!input || !RANKED_MODES.includes(input.mode)) return { state: st, result: null, rolled };
  const won = !!input.won;
  const kills = clampInt(input.kills, 0, 40);
  const deaths = clampInt(input.deaths, 0, 40);
  const mvp = !!input.mvp;
  const d = pointDelta(st.points, { won, kills, deaths, mvp });
  st.points = d.points;
  if (st.points > st.peak) st.peak = st.points;
  if (won) st.wins += 1; else st.losses += 1;
  st.kills += kills; st.deaths += deaths; if (mvp) st.mvp += 1;
  st.played = true;
  const after = placement(st.points);
  const up = after.label !== before.label && st.points > before.points;
  const result = {
    ok: true, mode: input.mode, delta: d.delta, shield: d.shield, perf: d.perf,
    up, tierUp: up && after.tier.id !== before.tier.id, down: after.label !== before.label && st.points < before.points,
    before, after, bonus: rankUpBonus(before, after),
  };
  return { state: st, result, rolled };
}

// ---------- device store ----------
let mem = null;
let cache = null;
let nowFn = null;
const listeners = new Set();
const nowMs = () => (nowFn ? nowFn() : Date.now());

function storeGet(k) {
  if (mem) return mem.has(k) ? mem.get(k) : null;
  try { return localStorage.getItem(k); } catch (e) { return null; }
}
function storeSet(k, v) {
  if (mem) { mem.set(k, v); return; }
  try { localStorage.setItem(k, v); } catch (e) { /* private mode / full */ }
}

/** Test hook: keep rank off localStorage. Pass null to use the device again. */
export function _useMemoryStore(on) { mem = on ? new Map() : null; cache = null; }
/** Test hook: freeze time. Pass null for the real clock. */
export function _setRankedNow(fn) { nowFn = typeof fn === 'function' ? fn : null; cache = null; }

function readRaw() {
  if (cache) return cache;
  try { cache = cleanState(JSON.parse(storeGet(STORE_KEY) || 'null'), nowMs()); }
  catch (e) { cache = blankState(nowMs()); }
  return cache;
}
function writeRaw(st) {
  cache = cleanState(st, nowMs());
  try { storeSet(STORE_KEY, JSON.stringify(cache)); } catch (e) { /* ignore */ }
  return cache;
}

function view(st) {
  const p = placement(st.points);
  return {
    points: st.points, peak: st.peak, season: st.season, seasonEnd: formatSeasonEnd(nowMs()), seasonEndMs: seasonEndMs(nowMs()),
    label: p.label, tier: p.tier, division: p.division, index: p.index, into: p.into, need: p.need, pct: p.pct, next: p.next,
    wins: st.wins, losses: st.losses, kills: st.kills, deaths: st.deaths, mvp: st.mvp,
    rewards: st.rewards.slice(), claims: st.claims.map(c => ({ season: c.season, tier: c.tier, items: c.items.slice() })),
    shield: p.shield, played: st.played,
  };
}

let cloudOff = false;
let flushing = false;

function emit(detail) { for (const fn of listeners) { try { fn(detail); } catch (e) { /* listener */ } } }
export function onRanked(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function getRank() {
  const rolled = rollSeason(readRaw(), nowMs());
  if (rolled.changed) {
    writeRaw(rolled.state);
    if (rolled.claims && rolled.claims.length) showSeasonReward(rolled.claims);
  }
  return view(rolled.state);
}

/** One tap claims every queued season cosmetic (badge, frame, and Diamond+ weapon finish). */
export function claimSeasonRewards() {
  const st = readRaw();
  const waiting = st.claims || [];
  if (!waiting.length) return { ok: false, granted: [] };
  const granted = [];
  for (const c of waiting) {
    for (const it of c.items) {
      if (st.rewards.some(r => r.id === it.id)) continue;
      const row = { id: it.id, kind: it.kind, tier: c.tier, name: it.name, season: c.season };
      st.rewards.push(row);
      granted.push(row);
    }
  }
  st.claims = [];
  writeRaw(st);
  unlockCatalog(granted);
  const rank = view(readRaw());
  emit({ rank, result: null });
  return { ok: true, granted };
}
function unlockCatalog(granted) {
  if (!granted.length || typeof window === 'undefined') return;
  const equip = {};
  for (const it of granted) equip[it.kind] = it.id;
  import('../ui/rewards.js').then(m => {
    if (!m.grantReward) return;
    for (const it of granted) m.grantReward(it.id, false);
    for (const id of Object.values(equip)) if (id) m.grantReward(id, true);
  }).catch(() => {});
}

export function reportRankedResult(input = {}) {
  const applied = applyRanked(readRaw(), input, nowMs());
  if (applied.rolled.changed && applied.rolled.claims && applied.rolled.claims.length) showSeasonReward(applied.rolled.claims);
  if (!applied.result) {
    if (applied.rolled.changed) writeRaw(applied.state);
    return null;
  }
  const id = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  const st = applied.state;
  st.pending = (st.pending || []).concat([{
    id, mode: applied.result.mode, won: !!input.won,
    kills: clampInt(input.kills, 0, 40), deaths: clampInt(input.deaths, 0, 40), mvp: !!input.mvp,
  }]).slice(-20);
  writeRaw(st);
  const rank = view(st);
  const out = Object.assign({}, applied.result, { rank });
  if (out.up) {
    showRankUp(out);
    import('./matchRewards.js').then(m => m.payRankBonus(out.bonus)).catch(() => {});
  }
  emit({ rank, result: out });
  flushPending();
  return out;
}

// ---------- signed-in sync (server recomputes the delta; missing RPC just keeps the device copy) ----------
async function authUser() {
  if (typeof window === 'undefined') return null;
  try {
    const { getUser } = await import('./online.js');
    return await getUser();
  } catch (e) { return null; }
}
function rpcMissing(e) {
  const m = String((e && e.message) || e || '');
  return /does not exist|PGRST202|schema cache|404|function/i.test(m);
}
async function rpc(name, args) {
  const { sb } = await import('./online.js');
  const c = await sb();
  const { data, error } = await c.rpc(name, args || {});
  if (error) throw new Error(error.message || 'ranked rpc');
  let d = data;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { /* keep */ } }
  if (Array.isArray(d)) d = d[0] || null;
  return d;
}

function adoptServer(row) {
  if (!row || typeof row !== 'object') return;
  const st = readRaw();
  if (st.pending && st.pending.length) return;
  const season = String(row.season || '');
  if (!/^\d{4}-\d{2}$/.test(season) || season !== seasonKey(nowMs())) return;
  st.points = clampPoints(row.points);
  st.peak = clampPoints(Math.max(st.points, +row.peak || 0));
  st.wins = clampInt(row.wins, 0, 1000000);
  st.losses = clampInt(row.losses, 0, 1000000);
  st.kills = clampInt(row.kills, 0, 10000000);
  st.mvp = clampInt(row.mvp, 0, 1000000);
  st.season = season;
  if (row.reset && row.old_season) {
    st.played = !!(row.old_played || (+row.old_peak || 0) > 0 || st.played);
    const added = queueSeasonClaims(st, +row.old_peak || 0, row.old_season);
    if (added.length) showSeasonReward(added);
  }
  writeRaw(st);
  emit({ rank: view(st), result: null });
}

export async function flushPending() {
  if (cloudOff || flushing || typeof window === 'undefined') return;
  flushing = true;
  try {
    const user = await authUser();
    if (!user) return;
    let name = 'Survivor';
    try {
      const { getProfile } = await import('./profile.js');
      const p = getProfile();
      if (p && p.name) name = String(p.name).slice(0, 16);
    } catch (e) { /* guest name */ }
    let guard = 0;
    while (guard++ < 20) {
      const st = readRaw();
      const job = st.pending && st.pending[0];
      if (!job) break;
      let row = null;
      try {
        row = await rpc('ranked_report', {
          p_mode: job.mode, p_won: !!job.won, p_kills: job.kills | 0, p_deaths: job.deaths | 0, p_mvp: !!job.mvp,
          p_name: name, p_match: job.id,
        });
      } catch (e) {
        if (rpcMissing(e)) cloudOff = true;
        return;
      }
      const cur = readRaw();
      cur.pending = (cur.pending || []).filter(p => p.id !== job.id);
      writeRaw(cur);
      if (row && row.reset) adoptServer(row);
    }
    try {
      const me = await rpc('ranked_me');
      if (me) adoptServer(me);
    } catch (e) {
      if (rpcMissing(e)) cloudOff = true;
    }
  } finally { flushing = false; }
}

/** Public top 100 for the current UTC month. Throws if the board RPC is not installed yet. */
export async function rankedTop() {
  const d = await rpc('ranked_top');
  const rows = d && Array.isArray(d.rows) ? d.rows : [];
  return {
    season: (d && d.season) || seasonKey(nowMs()),
    rows: rows.slice(0, 100).map(r => {
      const pts = clampPoints(r.points);
      const p = placement(pts);
      return { rank: clampInt(r.rank, 1, 100), name: String(r.name || 'Survivor').slice(0, 16), points: pts, label: p.label, tier: p.tier, me: !!r.me };
    }),
  };
}

// ---------- badge ----------
const SHIELD = 'M12 1.8l8 3.2v6.2c0 5.2-3.4 8.6-8 10.6-4.6-2-8-5.4-8-10.6V5z';
function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export function rankedEmblemSVG(tier, size = 14) {
  const t = tier || TIERS[0];
  return `<svg class="rkpEm" viewBox="0 0 24 24" width="${size | 0}" height="${size | 0}" aria-hidden="true"><path d="${SHIELD}" fill="${t.c}" stroke="${t.d}" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
}

/** Rank pill. `full` prints "Gold II"; otherwise a short "G2" / "L" so the in-game row stays one line. */
function frameTier(rewards) {
  let equipped = '';
  try {
    const d = JSON.parse(storeGet('atq.rewards.v1') || 'null');
    equipped = (d && d.equipped && d.equipped.frame) || '';
  } catch (e) { equipped = ''; }
  const owned = new Set((rewards || []).map(r => r.id));
  const id = (equipped && owned.has(equipped) && equipped) || [...TIERS].reverse().map(t => 'frame_rk_' + t.id).find(fid => owned.has(fid)) || '';
  const tid = String(id).replace(/^frame_rk_/, '');
  return TIERS.find(t => t.id === tid) || null;
}
export function rankedBadgeHTML(full = false) {
  ensureCss();
  const r = getRank();
  const t = r.tier;
  const fr = frameTier(r.rewards);
  const short = r.division ? (t.name[0] + (r.division === 'III' ? '3' : r.division === 'II' ? '2' : '1')) : 'L';
  const text = full ? r.label : short;
  const style = `--rkp:${t.c};--rkpd:${t.d}` + (fr ? `;--rkpf:${fr.c}` : '');
  return `<span class="rkp rkp-${t.id}${full ? ' full' : ''}${fr ? ' framed' : ''}" style="${style}" title="${esc(r.label)} · ${r.points.toLocaleString('en-US')} RP">${rankedEmblemSVG(t, full ? 15 : 13)}<span class="rkpTx">${esc(text)}</span></span>`;
}

const CSS = `
.rkp{display:inline-flex;align-items:center;flex:none;gap:3px;vertical-align:middle;padding:1px 6px 1px 3px;margin:0 4px 0 0;border-radius:9px;background:rgba(0,0,0,.55);border:1px solid var(--rkp);color:var(--rkp);font:800 11px/1.25 system-ui,sans-serif;letter-spacing:.2px;white-space:nowrap;box-shadow:0 0 0 1px rgba(0,0,0,.35)}
.rkp .rkpEm{flex:none;filter:drop-shadow(0 1px 0 rgba(0,0,0,.55))}
.rkp.full{padding:1px 8px 1px 3px}
.rkp-legend{background:linear-gradient(180deg,rgba(70,50,0,.85),rgba(0,0,0,.72));box-shadow:0 0 0 1px rgba(0,0,0,.35),0 0 8px rgba(255,211,77,.45)}
.rkp.framed{box-shadow:0 0 0 1px #000,0 0 0 3px var(--rkpf,#fff)}
#rkHud .rkRow{display:flex;align-items:center;gap:3px;flex-wrap:nowrap;max-width:100%}
#rkHud .rkRow .rkB,#rkHud .rkRow .rkp{margin:0}
#rkpUp{position:fixed;left:50%;top:46%;z-index:9700;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:4px;padding:16px 28px 14px;border-radius:18px;background:radial-gradient(circle at 50% 0%,rgba(255,220,120,.35),rgba(8,10,14,.92) 55%);border:2px solid var(--rkp,#f2c14e);box-shadow:0 12px 40px rgba(0,0,0,.65),0 0 28px rgba(242,193,78,.45);color:#fff;font-family:system-ui,sans-serif;transform:translate(-50%,-40%) scale(.82);opacity:0;transition:transform .45s cubic-bezier(.2,1.4,.4,1),opacity .3s}
#rkpUp.on{transform:translate(-50%,-50%) scale(1);opacity:1}
#rkpUp .rkpBig{width:64px;height:64px;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 50% 40%,#2a2416,#0b0c10);box-shadow:inset 0 0 0 2px var(--rkp,#f2c14e)}
#rkpUp .rkpH{font:900 22px/1 system-ui,sans-serif;letter-spacing:1.6px}
#rkpUp .rkpS{font:800 16px/1.2 system-ui,sans-serif;color:var(--rkp,#f2c14e)}
#rkpUp .rkpD{font:800 13px/1 system-ui,sans-serif;color:#d5dbe3}
#rkpToast{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9600;pointer-events:none;padding:8px 14px;border-radius:12px;background:rgba(8,10,14,.92);border:1px solid var(--rkp,#f2c14e);color:#fff;font:700 13px/1.3 system-ui,sans-serif;opacity:0;transition:opacity .3s}
#rkpToast.on{opacity:1}
@media (prefers-reduced-motion:reduce){#rkpUp{transition:none}}
`;
function ensureCss() {
  if (typeof document === 'undefined' || document.getElementById('rkp-css')) return;
  const st = document.createElement('style'); st.id = 'rkp-css'; st.textContent = CSS; document.head.appendChild(st);
}

let upEl = null, upTm = 0;
export function showRankUp(info) {
  if (typeof document === 'undefined' || !document.body || !info || !info.after) return;
  ensureCss();
  const t = info.after.tier;
  if (!upEl) { upEl = document.createElement('div'); upEl.id = 'rkpUp'; upEl.setAttribute('role', 'status'); document.body.appendChild(upEl); }
  upEl.style.setProperty('--rkp', t.c);
  const head = info.tierUp ? 'PROMOTED' : 'RANK UP';
  const bits = [];
  if (info.delta > 0) bits.push('+' + info.delta + ' RP');
  if (info.bonus && info.bonus.cash) bits.push('+$' + info.bonus.cash);
  if (info.bonus && info.bonus.xp) bits.push('+' + info.bonus.xp + ' XP');
  upEl.innerHTML = `<div class="rkpBig">${rankedEmblemSVG(t, 40)}</div><div class="rkpH">${head}</div><div class="rkpS">${esc(info.after.label)}</div>${bits.length ? `<div class="rkpD">${esc(bits.join('  ·  '))}</div>` : ''}`;
  upEl.classList.remove('on'); void upEl.offsetWidth; upEl.classList.add('on');
  chirp();
  clearTimeout(upTm); upTm = setTimeout(() => { if (upEl) upEl.classList.remove('on'); }, 3200);
}

let toastEl = null, toastTm = 0;
function showSeasonReward(reward) {
  if (typeof document === 'undefined' || !document.body || !reward) return;
  ensureCss();
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.id = 'rkpToast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
  toastEl.style.setProperty('--rkp', '#f2c14e');
  toastEl.textContent = 'Season rewards are ready. Open Ranked and tap Claim.';
  toastEl.classList.add('on');
  clearTimeout(toastTm); toastTm = setTimeout(() => { if (toastEl) toastEl.classList.remove('on'); }, 4200);
}

function chirp() {
  try {
    const a = window.__atq && window.__atq.audio;
    if (a && a.ui) { a.ui('confirm'); return; }
  } catch (e) { /* synth below */ }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = chirp._c || (chirp._c = new Ctx());
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(523, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(784, ctx.currentTime + 0.18);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.32);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.34);
  } catch (e) { /* no audio */ }
}

if (typeof window !== 'undefined' && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.__atqRanked = Object.assign(window.__atqRanked || {}, {
    getRank, report: reportRankedResult, showRankUp, claim: claimSeasonRewards, placement, pointDelta, flushPending,
  });
}
