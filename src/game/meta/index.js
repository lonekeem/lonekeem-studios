// AQG-META entry (Lone Keem Studios): free Season Pass, Daily Login hooks and 31 extra Achievements. One init call from main.js.
// Public API for other modes (also on window.__atqMeta so lazy-loaded code can call it without importing):
//   addPassXP(amount, source)         source: 'story' | 'survival' | 'town' | 'prophunt' | 'login' | 'achievement'
//   unlockAchievement(id) / progressAchievement(id, n)
//   or just dispatch window events: 'atq:stat' {type, n|max}, 'atq:prophunt' {team, win, survived, catches}, 'atq:race' {win}, 'atq:chapter' {ch}
import { addPassXP, loadPass, passSummary, claimTier, claimAllTiers, getSeasonCosmetics, equipCosmetic, setClock, currentSeason } from './seasonPass.js';
import { unlockAchievement, progressAchievement, installAchHooks, backfillMeta, achievementList } from './achApi.js';
import { installMetaUi, openPassScreen, closePassScreen, openProfile, closeProfile, tierToast } from './metaUi.js';
import { SPASS_KEY, mergeSP, rewardsFor } from './passCore.js';
import { localSeason, activeSeason, hasSeasonsModule } from './seasonAdapter.js';

export { addPassXP, unlockAchievement, progressAchievement, openPassScreen, openProfile, getSeasonCosmetics, passSummary };

export function initMeta() {
  if (window.__atqMeta) return;
  window.__atqMeta = { addPassXP, unlockAchievement, progressAchievement, openPass: openPassScreen, openProfile, passSummary, getSeasonCosmetics };
  try { loadPass(); } catch (e) { console.warn('season pass load', e); } // rolls into the current season on first open of a new season
  installAchHooks();
  try { installMetaUi(); } catch (e) { console.warn('meta ui off', e); }
  setTimeout(() => { try { backfillMeta(); } catch (e) { /* backfill */ } }, 3000);
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqMetaTest = { setClock, loadPass, passSummary, claimTier, claimAllTiers, equipCosmetic, currentSeason, localSeason, activeSeason, hasSeasonsModule, SPASS_KEY, mergeSP, rewardsFor, achievementList, closePass: closePassScreen, closeProfile, tierToast, backfillMeta };
  }
}
