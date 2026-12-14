// Guns the free-for-all loadout may offer. Stats come from the story weapon table.
import { WEAPONS } from '../../game/data.js';

export const DEFAULT_GUN = 'rifle';
export const LOADOUT_GUNS = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'lever', 'sniper', 'auto12'];

export function gunInfo(id) {
  const w = WEAPONS[id];
  if (!w || w.type !== 'gun') return null;
  return { id, name: w.name, dmg: w.dmg, mag: w.mag || 1, reload: w.reload || 1.5, auto: !!w.auto };
}

export function loadoutList() { return LOADOUT_GUNS.map(gunInfo).filter(Boolean); }
