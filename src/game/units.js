// v1.9.163 (AQG-83): US units everywhere the player reads a speed or distance (Keem uses mph, not km).
// World units are metres; these helpers only change what is shown.
export const M_TO_FT = 3.28084, M_PER_MI = 1609.344, MPS_TO_MPH = 2.23694;
/** 37 -> "120 ft", 900 -> "0.6 mi", 4200 -> "2.6 mi". Feet under ~0.1 mi, rounded to 10 ft (5 ft when close). */
export function fmtDist(m) {
  m = Math.max(0, +m || 0);
  const ft = m * M_TO_FT;
  if (ft < 30) return Math.max(0, Math.round(ft)) + ' ft';
  if (ft < 600) return Math.round(ft / (ft < 100 ? 5 : 10)) * (ft < 100 ? 5 : 10) + ' ft';
  const mi = m / M_PER_MI;
  return (mi < 10 ? mi.toFixed(1) : Math.round(mi).toString()) + ' mi';
}
/** miles with fixed decimals, for progress text ("0.42 / 1.2 mi") */
export function miles(m, d = 1) { return (Math.max(0, +m || 0) / M_PER_MI).toFixed(d); }
/** metres per second -> whole mph */
export function mph(mps) { return Math.round(Math.abs(+mps || 0) * MPS_TO_MPH); }
