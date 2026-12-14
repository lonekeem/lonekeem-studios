// Paint & Prop Hunt: arena registry for map voting. Lone Keem Studios.
// Each arena: { id, name, icon, thumb, build, kit?, kinds? } — build(scene, { origin, quality }) returns the same shape as buildPropHuntArena
// (group, colliders, propSpots, hiderSpawns, hunterSpawn, openGate, closeGate, sampleColorAt, bounds, stats, dispose).
// kit: 1 = propHuntArenaKit.js stage (kinds = disguise kind list), 2 = propHuntArenaKit2.js stage (kinds = its KINDS object).
// No kit = the stage's propSpots use the classic PROPS kinds (studio, toy store).
// Map voting only opens when 2 or more arenas are registered.
import { buildPropHuntArena } from './propHuntArena.js';
import { buildToyStoreArena } from './propHuntArena2.js';
import { buildDinerArena, STAGE_INFO as S3 } from './propHuntArena3.js';
import { buildHouseArena, STAGE_INFO as S4 } from './propHuntArena4.js';
import { buildGasStationArena, STAGE_INFO as S5 } from './propHuntArena5.js';
import { buildSchoolArena, STAGE_INFO as S6 } from './propHuntArena6.js';
import { buildMilitaryBaseArena, KINDS as K7 } from './propHuntArena7.js';
import { buildSubwayStationArena, KINDS as K8 } from './propHuntArena8.js';
import { buildRoadsideMotelArena, KINDS as K9 } from './propHuntArena9.js';
import { buildShoppingMallArena, KINDS as K10 } from './propHuntArena10.js';

const k1 = S => S.disguises.map(d => d.kind);
export const PH_ARENAS = [
  { id: 'studio', name: 'Film Studio', icon: '🎬', thumb: 'linear-gradient(135deg,#3a4a66,#c9a25a)', build: buildPropHuntArena },
  { id: 'toystore', name: 'Toy Store', icon: '🧸', thumb: 'linear-gradient(135deg,#ff6fae,#ffd23a)', build: buildToyStoreArena },
  { id: 'diner', name: 'Route 9 Diner', icon: '🍔', thumb: 'linear-gradient(135deg,#8ec7b0,#ff4f9a)', build: buildDinerArena, kit: 1, kinds: k1(S3) },
  { id: 'house', name: 'Old Miller House', icon: '🏚️', thumb: 'linear-gradient(135deg,#6a4c3e,#c9b79a)', build: buildHouseArena, kit: 1, kinds: k1(S4) },
  { id: 'gas', name: 'Quik Fuel Gas Station', icon: '⛽', thumb: 'linear-gradient(135deg,#c22a2a,#ffd36a)', build: buildGasStationArena, kit: 1, kinds: k1(S5) },
  { id: 'school', name: 'Quiet Falls High', icon: '🏫', thumb: 'linear-gradient(135deg,#2f5a8a,#e8c14a)', build: buildSchoolArena, kit: 1, kinds: k1(S6) },
  { id: 'military', name: 'Fort Ashgrove', icon: '🪖', thumb: 'linear-gradient(135deg,#4b5320,#a38e60)', build: buildMilitaryBaseArena, kit: 2, kinds: K7 },
  { id: 'subway', name: 'Dead Line Station', icon: '🚇', thumb: 'linear-gradient(135deg,#2a2f3a,#d6c36a)', build: buildSubwayStationArena, kit: 2, kinds: K8 },
  { id: 'motel', name: 'Lone Pine Motel', icon: '🏨', thumb: 'linear-gradient(135deg,#1c2a4a,#ff5a8a)', build: buildRoadsideMotelArena, kit: 2, kinds: K9 },
  { id: 'mall', name: 'Ashgrove Galleria', icon: '🛍️', thumb: 'linear-gradient(135deg,#cfc7b6,#5a2430)', build: buildShoppingMallArena, kit: 2, kinds: K10 },
];
export const arenaById = id => PH_ARENAS.find(a => a.id === id) || PH_ARENAS[0];
/** register a stage at runtime (tests / optional packs). Ignores duplicates. */
export function addPhArena(a) { if (!a || !a.id || typeof a.build !== 'function' || PH_ARENAS.some(q => q.id === a.id)) return false; PH_ARENAS.push(a); return true; }
