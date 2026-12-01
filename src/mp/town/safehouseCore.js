// AQG-89 Safehouse storage key + cloud merge (pure, no imports: used by the cloud save and the town).
export const SH_KEY = 'atq.town.safehouse.v1';
/** this device + cloud: the copy changed most recently wins as a whole (so a chest is never added twice). */
export function mergeSafehouse(a, b) {
  const ok = x => x && typeof x === 'object';
  if (!ok(a)) return ok(b) ? b : null; if (!ok(b)) return a;
  return (+a.at || 0) >= (+b.at || 0) ? a : b;
}
