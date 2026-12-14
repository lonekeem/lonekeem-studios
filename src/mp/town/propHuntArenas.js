// Paint & Prop Hunt: arena registry for map voting. Lone Keem Studios.
// Each arena: { id, name, thumb, build } — build(scene, { origin, quality }) returns the same shape as buildPropHuntArena
// (group, colliders, propSpots, hiderSpawns, hunterSpawn, openGate, closeGate, sampleColorAt, stats, dispose).
// Adding a stage is ONE line in PH_ARENAS below, e.g.
//   { id: 'toystore', name: 'Toy Store', thumb: 'linear-gradient(135deg,#ff6fae,#ffd23a)', icon: '🧸', build: buildToyStoreArena },
// Map voting only opens when 2 or more arenas are registered.
import { buildPropHuntArena } from './propHuntArena.js';

export const PH_ARENAS = [
  { id: 'studio', name: 'Film Studio', icon: '🎬', thumb: 'linear-gradient(135deg,#3a4a66,#c9a25a)', build: buildPropHuntArena },
];
export const arenaById = id => PH_ARENAS.find(a => a.id === id) || PH_ARENAS[0];
/** register a stage at runtime (tests / optional packs). Ignores duplicates. */
export function addPhArena(a) { if (!a || !a.id || typeof a.build !== 'function' || PH_ARENAS.some(q => q.id === a.id)) return false; PH_ARENAS.push(a); return true; }
