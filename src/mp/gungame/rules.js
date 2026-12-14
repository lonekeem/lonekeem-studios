// Gun Game rules (pure). Free-for-all ladder: one shared gun list, a kill advances you,
// a kill with the last weapon wins, a melee kill sets the victim back one gun.
// No rendering, no network, no save writes — the mode and the reward function call this.

export const LADDER = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'lever', 'auto12', 'sniper', 'saw', 'handcannon', 'minigun', 'machete'];

export const GG = {
  MAX: 8,
  MATCH_S: 600,
  RESPAWN_S: 2,
  PROT_S: 2,
  ARM_S: 3,
  BOT_HP: 100,
};

export const isGgRoom = room => /^(w-gg|w-test-gg|test-gg)/i.test(String(room || ''));

export const ladderLen = () => LADDER.length;
export function weaponAt(tier) {
  const i = Math.max(0, Math.min(LADDER.length - 1, tier | 0));
  return LADDER[i];
}
export const isLast = tier => (tier | 0) >= LADDER.length - 1;
export const tierLabel = tier => (Math.max(0, tier | 0) + 1) + '/' + LADDER.length;

/** One kill. `melee` is true when the killer's weapon is the knife (humiliation). */
export function onKill(killer, victim, melee) {
  const k = { tier: killer.tier | 0, kills: (killer.kills | 0) + 1, deaths: killer.deaths | 0, hums: killer.hums | 0 };
  const v = { tier: victim.tier | 0, kills: victim.kills | 0, deaths: (victim.deaths | 0) + 1, hums: victim.hums | 0 };
  const win = isLast(k.tier);
  let hum = false;
  if (melee) {
    const t0 = v.tier;
    v.tier = Math.max(0, t0 - 1);
    hum = v.tier < t0;
    if (hum) k.hums += 1;
  }
  if (!win) k.tier = Math.min(LADDER.length - 1, k.tier + 1);
  return { killer: k, victim: v, hum, win };
}

/** Time's up: highest tier, then kills, then fewer deaths. */
export function pickWinner(rows) {
  const list = (rows || []).filter(Boolean);
  if (!list.length) return null;
  return list.slice().sort((a, b) => (b.tier - a.tier) || ((b.kills | 0) - (a.kills | 0)) || ((a.deaths | 0) - (b.deaths | 0)) || String(a.name || '').localeCompare(String(b.name || '')))[0];
}

/** Most kills, then tier. The match winner breaks a full tie. */
export function mvpOf(rows, winnerId) {
  const list = (rows || []).filter(Boolean);
  if (!list.length) return null;
  return list.slice().sort((a, b) => ((b.kills | 0) - (a.kills | 0)) || (b.tier - a.tier) || (a.id === winnerId ? -1 : b.id === winnerId ? 1 : 0) || String(a.name || '').localeCompare(String(b.name || '')))[0];
}
