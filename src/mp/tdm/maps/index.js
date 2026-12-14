// Team Deathmatch map registry. Four original maps (no Call of Duty names, layouts or set dressing).
//
// These maps are registered for real in src/mp/town/tdmMaps.js (kitMap adapter + registerAllTdmMaps) and the host picks one per match in src/mp/town/tdm.js.
//
// Each entry's build(scene, { origin, quality }) returns the arena from createKit().finish():
//   { group, colliders, bounds, center, half, spawnsRed, spawnsBlue, spawnYawRed, spawnYawBlue,
//     zombieSpawns, minimap, interiors, updateRoofs, stats, dispose, meta }
// Red spawns face +Z (yaw 0, the south end). Blue spawns face −Z (yaw π, the north end).
// Match payouts: ONE grantMatchRewards, exported by src/mp/town/tdm.js (it also fires atq:match-rewards). Nothing in this folder pays.
import { buildGhostBlockArena, GHOST_BLOCK_META } from './ghostBlock.js';
import { buildMallArena, MALL_META } from './mall.js';
import { buildDockyardArena, DOCKYARD_META } from './dockyard.js';
import { buildStationArena, STATION_META } from './station.js';

export const TDM_MAPS = [
  { ...GHOST_BLOCK_META, build: buildGhostBlockArena },
  { ...MALL_META, build: buildMallArena },
  { ...DOCKYARD_META, build: buildDockyardArena },
  { ...STATION_META, build: buildStationArena },
];

export function tdmMap(id) { return TDM_MAPS.find(m => m.id === id) || null; }

/** Hand every map to the town registry. */
export function registerAllTdmMaps(registerTdmMap) {
  if (typeof registerTdmMap !== 'function') throw new Error('registerTdmMap is missing. See the comment at the top of src/mp/tdm/maps/index.js.');
  for (const m of TDM_MAPS) registerTdmMap({ id: m.id, name: m.name, emoji: m.emoji, blurb: m.blurb, tip: m.tip, build: m.build });
  return TDM_MAPS.length;
}
