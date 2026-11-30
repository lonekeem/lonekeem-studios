// Survival access + character pick (AQG-68).
// Locked until Story Chapter 5 is finished. Anyone who already has Survival progress keeps access.
const SURV_BEST = 'atq3.survBest';
const SURV_PLAYED = 'atq3.survPlayed';
const SURV_CHAR = 'atq3.survChar';

export const SURVIVAL_UNLOCK_CH = 5;

const readLS = (LS, k) => { try { return (LS || localStorage).getItem(k); } catch (e) { return null; } };
const writeLS = (LS, k, v) => { try { (LS || localStorage).setItem(k, String(v)); } catch (e) { /* ignore */ } };

export function hasSurvivalProgress(LS) {
  if (+(readLS(LS, SURV_BEST) || 0) > 0) return true;
  if (readLS(LS, SURV_PLAYED) === '1') return true;
  return false;
}

// Finishing chapter 5 unlocks chapter 6 (save.maxCh becomes 6). Mid-chapter-5 is not enough.
export function chapterFiveDone(s) {
  if (!s) return false;
  if ((s.maxCh || 1) >= 6) return true;
  return false;
}

export function survivalOpen(s, LS) {
  if (hasSurvivalProgress(LS)) return { ok: true, via: 'progress' };
  if (chapterFiveDone(s)) return { ok: true, via: 'story' };
  return { ok: false, via: 'lock', msg: 'Finish Chapter 5 to unlock' };
}

export function markSurvivalPlayed(LS) { writeLS(LS, SURV_PLAYED, '1'); }

export function loadSurvChar(LS) { return readLS(LS, SURV_CHAR) || 'keem'; }
export function saveSurvChar(id, LS) { writeLS(LS, SURV_CHAR, id || 'keem'); }

const SURV_CK = 'atq3.survCk';
export function readSurvCk(LS) {
  try {
    const o = JSON.parse(readLS(LS, SURV_CK) || 'null');
    if (o && typeof o === 'object' && (o.wave | 0) >= 1) return o;
  } catch (e) { /* ignore */ }
  return null;
}
export function writeSurvCk(ck, LS) { try { writeLS(LS, SURV_CK, JSON.stringify(ck)); } catch (e) { /* ignore */ } }
export function clearSurvCk(LS) { try { (LS || localStorage).removeItem(SURV_CK); } catch (e) { /* ignore */ } }
