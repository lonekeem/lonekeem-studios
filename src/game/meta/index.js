// AQG-META entry (Lone Keem Studios): free Season Pass (30 tiers), Daily Login hooks and 43 trophies (12 original + 31 extra). One init call from main.js.
// Public API for other modes (also on window.__atqMeta so lazy-loaded code can call it without importing):
//   addPassXP(amount, mode)           mode: 'story' | 'survival' | 'town' | 'prophunt' | 'login' | 'achievement'
//   unlockAchievement(id) / progressAchievement(id, n)
//   or just dispatch window events: 'atq:stat' {type, n|max}, 'atq:prophunt' {team, win, survived, catches}, 'atq:race' {win}, 'atq:chapter' {ch}
//
// Match rewards: each mode keeps ONE grantMatchRewards({ mode, won, kills, mvp }) for cash, the MVP/winner bonus and that mode's cosmetics.
// From that function, call addPassXP(amount, mode) so the Season Pass moves. onGrantMatchRewards({ mode, won, kills, mvp }) does it
// (10 XP per kill, +200 for a win, +150 for MVP). Example:
//   export function grantMatchRewards({ mode, won, kills, mvp }) {
//     addPassXP(matchPassXP({ won, kills, mvp }), mode);
//   }
import { addPassXP, onGrantMatchRewards, loadPass, passSummary, claimTier, claimAllTiers, getSeasonCosmetics, equipCosmetic, setClock, currentSeason } from './seasonPass.js';
import { unlockAchievement, progressAchievement, installAchHooks, backfillMeta, achievementList } from './achApi.js';
import { installMetaUi, openPassScreen, closePassScreen, openProfile, closeProfile, tierToast } from './metaUi.js';
import { SPASS_KEY, mergeSP, rewardsFor, matchPassXP } from './passCore.js';
import { localSeason, activeSeason, hasSeasonsModule } from './seasonAdapter.js';

export { addPassXP, onGrantMatchRewards, matchPassXP, unlockAchievement, progressAchievement, openPassScreen, openProfile, getSeasonCosmetics, passSummary };

/** Test clock: Season Pass rollover and Daily Login streak both follow it (localhost only). */
function setTestClock(fn) {
  const clock = typeof fn === 'function' ? fn : () => Date.now();
  setClock(clock);
  try { window.__atqMetaClock = clock; } catch (e) { /* clock */ }
  try { loadPass(); } catch (e) { /* rollover */ }
  try { if (window.__atqLogin && window.__atqLogin.render) window.__atqLogin.render(); } catch (e) { /* login */ }
}

export function initMeta() {
  if (window.__atqMeta) return;
  window.__atqMeta = { addPassXP, onGrantMatchRewards, matchPassXP, unlockAchievement, progressAchievement, openPass: openPassScreen, openProfile, passSummary, getSeasonCosmetics };
  try { loadPass(); } catch (e) { console.warn('season pass load', e); } // rolls into the current season on first open of a new season
  installAchHooks();
  try { installMetaUi(); } catch (e) { console.warn('meta ui off', e); }
  setTimeout(() => { try { backfillMeta(); } catch (e) { /* backfill */ } }, 3000);
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqMetaTest = { setClock: setTestClock, loadPass, passSummary, claimTier, claimAllTiers, equipCosmetic, currentSeason, localSeason, activeSeason, hasSeasonsModule, SPASS_KEY, mergeSP, rewardsFor, matchPassXP, onGrantMatchRewards, achievementList, closePass: closePassScreen, closeProfile, tierToast, backfillMeta };
  }
}
