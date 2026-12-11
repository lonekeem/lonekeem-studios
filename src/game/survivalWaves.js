// AQG-144: Survival wave math in one pure place (no DOM / THREE) so it can be unit-tested at any wave.
// Survival is endless: there is NO top wave. Every number below keeps growing (or settles at a safe ceiling for
// things that would break the game if they kept growing, like walk speed) and nothing indexes a fixed-size table.
const num = w => { w = Math.floor(+w || 0); return w > 0 && isFinite(w) ? w : 0; };
/** zombies to clear in wave w (night waves bring 30% more) */
export const waveCount = (w, night = false) => Math.round((5 + num(w) * 3) * (night ? 1.3 : 1));
/** cash for clearing wave w */
export const waveClearBonus = w => 20 + num(w) * 15;
/** armed raider HP in wave w (raiders join from wave 5) */
export const raiderHp = w => 90 + num(w) * 6;
/** chance a spawn in wave w is an armed raider */
export const raiderChance = w => (num(w) >= 5 ? 0.12 : 0);
/** zombie move-speed multiplier: +0.5% per wave after wave 10, settles at +20% from wave 50 on (faster than that breaks the walk/run animation) */
export const waveSpeedMul = w => 1 + Math.min(0.2, Math.max(0, num(w) - 10) * 0.005);
/** night zombies are 25% tougher */
export const NIGHT_HP_MUL = 1.25;
