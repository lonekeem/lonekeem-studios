// AQG-META Free Season Pass (Lone Keem Studios): 30 tiers per season, reset automatically when the season changes.
// One entry point for every mode: addPassXP(amount, source). Rewards: cash (shared wallet), season colors + patterns, titles, badges.
// Storage: localStorage atq.spass.v1, rides the Google cloud save as payload.spass (mp/cloud.js + mp/savemerge.js, merged with mergeSP so a
// cloud pull can never wipe XP, claims or owned items). A tier is marked claimed BEFORE anything is paid, and every claim re-reads storage first.
import { defaultSave, loadSave, writeSave } from '../data.js';
import { grantTitle } from '../../ui/weekly.js';
import { activeSeason } from './seasonAdapter.js';
import { SPASS_KEY, TIERS, MAX_XP, CLAIM_ALL_CASH_CAP, XP_SOURCES, tierOf, progress, rewardsFor, rewardText, cleanSP, freshSP, rollover, addXP, readyTiers, mergeSP, grantItems, matchPassXP } from './passCore.js';

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const listeners = new Set();
let clockFn = () => Date.now();
/** Test hook: a fake clock (localhost only, see index.js). */
export function setClock(fn) { clockFn = typeof fn === 'function' ? fn : () => Date.now(); }
export const now = () => clockFn();
export function onPassChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = (why, extra) => { for (const f of listeners) { try { f(why, extra); } catch (e) { /* ui */ } } };

function readLs() { try { return JSON.parse(LSo().getItem(SPASS_KEY) || 'null'); } catch (e) { return null; } }
function writeLs(p) { p.at = now(); try { LSo().setItem(SPASS_KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } }
export const currentSeason = () => activeSeason(new Date(now()));

/** Load the pass, rolling it into the active season first (auto reset). */
export function loadPass() {
  const raw = readLs(); const season = currentSeason();
  const r = rollover(raw ? cleanSP(raw) : freshSP(season), season);
  if (r.rolled || r.renamed || !raw || !raw.season) {
    writeLs(r.state);
    if (r.rolled) { for (const t of r.titles || []) { try { grantTitle(t); } catch (e) { /* titles */ } } emit('rollover', { season, carried: r.carried }); }
  }
  return r.state;
}

const MODE_ALIAS = { quietfalls: 'town', qf: 'town', falls: 'town', prop: 'prophunt', hunt: 'prophunt', daily: 'login', dailylogin: 'login', trophy: 'achievement', trophies: 'achievement', achievements: 'achievement', wave: 'survival' };
function modeNow(source) {
  const raw = String(source || '').toLowerCase().replace(/[^a-z]/g, '');
  if (XP_SOURCES[raw]) return raw;
  if (MODE_ALIAS[raw]) return MODE_ALIAS[raw];
  try { if (document.body.classList.contains('mptown')) return 'town'; } catch (e) { /* dom */ }
  try { const g = window.__atq && window.__atq.game; if (g && g.survival) return 'survival'; } catch (e) { /* game */ }
  return 'story';
}

/**
 * Give Season Pass XP from any mode. source: 'story' | 'survival' | 'town' | 'prophunt' | 'login' | 'achievement' (any other string is
 * mapped by where the player is). Returns the XP actually added (0 when the pass is maxed for this season).
 */
export function addPassXP(amount, source) {
  const n = Math.floor(+amount || 0); if (!(n > 0)) return 0;
  const p = loadPass(); if (p.xp >= MAX_XP) return 0;
  const r = addXP(p, n, modeNow(source)); if (!r.gained) return 0;
  writeLs(r.state);
  if (r.t1 > r.t0) emit('tier', { tier: r.t1, from: r.t0, reward: rewardsFor(r.state.theme)[r.t1] });
  emit('xp', { gained: r.gained, source: modeNow(source), xp: r.state.xp });
  try { window.dispatchEvent(new CustomEvent('atq:seasonxp', { detail: { n: r.gained, source: modeNow(source), xp: r.state.xp, tier: r.t1 } })); } catch (e) { /* ignore */ }
  if (r.t1 > r.t0) { try { window.dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'spassTier', n: 0, max: r.t1 } })); } catch (e) { /* ach */ } }
  return r.gained;
}

/**
 * AQG-META hook for match rewards. Every mode keeps ONE grantMatchRewards({ mode, won, kills, mvp }).
 * From that function, call addPassXP(amount, mode) — mode is 'story' | 'survival' | 'town' | 'prophunt' | 'login' | 'achievement'.
 * This helper does the same thing: it turns kills, a win and MVP into XP, then calls addPassXP(amount, mode).
 *
 *   export function grantMatchRewards({ mode, won, kills, mvp }) {
 *     // cash, MVP bonus and mode cosmetics go here
 *     addPassXP(matchPassXP({ won, kills, mvp }), mode);
 *     // or: onGrantMatchRewards({ mode, won, kills, mvp });
 *   }
 */
export function onGrantMatchRewards(info = {}) {
  const x = info || {};
  return addPassXP(matchPassXP(x), x.mode);
}

// ---------- wallet (the ONE shared wallet: town bag inside Quiet Falls, else the save) ----------
function townApi() { try { const T = window.__mpTown; return T && document.body.classList.contains('mptown') && T.bag ? T : null; } catch (e) { return null; } }
export function walletCash() { const T = townApi(); if (T) return T.bag.count('cash') | 0; const s = loadSave(LSo()) || (window.__atq && window.__atq.save) || defaultSave(); return s.cash | 0; }
function payCash(n) {
  if (!(n > 0)) return walletCash();
  const T = townApi();
  if (T) { T.bag.add('cash', n); try { T.syncBagToSave && T.syncBagToSave(); } catch (e) { /* sync */ } return T.bag.count('cash') | 0; }
  const s = loadSave(LSo()) || (window.__atq && window.__atq.save) || defaultSave();
  s.cash = (s.cash | 0) + n; writeSave(LSo(), s);
  for (const d of [window.__atq && window.__atq.save, window.__atq && window.__atq.game && window.__atq.game.save]) { try { if (d && d !== s) d.cash = s.cash; } catch (e) { /* live save */ } }
  try { const sc = document.getElementById('shopCash'); if (sc) sc.innerHTML = 'Cash: $' + s.cash + '  ·  Level ' + (s.level || 1); const pc = document.getElementById('profCash'); if (pc) pc.textContent = '$' + s.cash; } catch (e) { /* ignore */ }
  return s.cash;
}

/** Claim reached tiers (marks them claimed first, then pays). Cash is capped per call; tiers past the cap stay claimable. */
function payTiers(want) {
  const p = loadPass(); const R = rewardsFor(p.theme); const t = tierOf(p.xp);
  const ok = []; let cash = 0;
  for (const n of want) {
    if (!(n >= 1 && n <= t) || p.claimed.includes(n) || ok.includes(n)) continue;
    const c = (R[n] && R[n].cash) | 0; if (ok.length && cash + c > CLAIM_ALL_CASH_CAP) break; ok.push(n); cash += c;
  }
  if (!ok.length) return null;
  p.claimed = [...new Set([...p.claimed, ...ok])].sort((a, b) => a - b);
  const titles = []; for (const n of ok) { grantItems(p, R[n]); if (R[n].title) titles.push(R[n].title); }
  writeLs(p); // marked claimed (and items owned) before paying
  const wallet = payCash(cash);
  for (const id of titles) { try { grantTitle(id, true); } catch (e) { /* titles */ } }
  const out = { tiers: ok, cash, wallet, titles, rewards: ok.map(n => R[n]) };
  emit('claim', out); return out;
}
export const claimTier = n => payTiers([n]);
export const claimAllTiers = () => payTiers(readyTiers(loadPass()));

/** Equip a season color / pattern / badge for the profile banner ('' to clear). */
export function equipCosmetic(kind, id) {
  const p = loadPass(); const list = kind === 'color' ? p.owned.colors : kind === 'pattern' ? p.owned.patterns : kind === 'badge' ? p.owned.badges : null;
  if (!list || (id && !list.includes(id))) return false;
  p.eq[kind] = id || ''; p.eqAt = Date.now(); writeLs(p); emit('equip', { kind, id }); return true;
}
/** For the cosmetics shop / character worker: everything the pass has unlocked + what is equipped. */
export function getSeasonCosmetics() { const p = loadPass(); return { colors: p.owned.colors.slice(), patterns: p.owned.patterns.slice(), badges: p.owned.badges.slice(), equipped: Object.assign({}, p.eq) }; }
export function passSummary() {
  const p = loadPass(); const s = currentSeason(); const pr = progress(p.xp);
  return { season: s, theme: p.theme, xp: p.xp, tier: pr.tier, pct: pr.pct, into: pr.into, need: pr.need, max: pr.max, ready: readyTiers(p), claimed: p.claimed.slice(), src: Object.assign({}, p.src), daysLeft: Math.max(0, Math.ceil((s.end - now()) / 86400000)), tiers: TIERS };
}
/** Cloud pull: merge, never wipe. */
export function applyCloudSpass(remote) { const m = mergeSP(readLs(), remote); if (m) { try { LSo().setItem(SPASS_KEY, JSON.stringify(m)); } catch (e) { /* ls */ } emit('cloud'); } return m; }
export { rewardText, rewardsFor, progress, TIERS, MAX_XP, readyTiers, matchPassXP };
