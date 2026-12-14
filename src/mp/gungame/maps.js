// Gun Game map registry. The first map is the Prop Hunt film-studio arena.
// Add another object to MAPS to plug in a new layout later (build + register + spawns).
import * as THREE from 'three';
import { buildPropHuntArena, registerArenaColliders, ARENA_HALF } from '../town/propHuntArena.js';

export const MAPS = [
  {
    id: 'film-studio',
    name: 'Film Studio',
    half: ARENA_HALF,
    // Same open lot Prop Hunt uses, south-west of Quiet Falls. The town under it is hidden while the match runs.
    origin: { x: -138, y: 0.086, z: -104 },
    build(scene, quality) {
      const o = this.origin;
      return buildPropHuntArena(scene, { origin: new THREE.Vector3(o.x, o.y, o.z), quality });
    },
    register(col, arena) { return registerArenaColliders(col, arena); },
    spawns(arena) {
      const list = (arena && arena.hiderSpawns) || [];
      return list.map(v => ({ x: v.x, y: v.y, z: v.z }));
    },
  },
];

export function mapById(id) { return MAPS.find(m => m.id === id) || MAPS[0]; }
