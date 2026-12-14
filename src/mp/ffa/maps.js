// Free-for-all maps. The first map is the Prop Hunt film-studio arena (shared builder, no copied geometry).
import * as THREE from 'three';
import { buildPropHuntArena, registerArenaColliders, ARENA_HALF } from '../town/propHuntArena.js';

const STUDIO = { x: -138, y: 0.086, z: -104 };

/** Phone arena density only. Does not change the player's Graphics setting (that stays Auto). */
function arenaQuality() {
  try {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return ios || (navigator.deviceMemory || 8) <= 4 ? 'low' : 'auto';
  } catch (e) { return 'auto'; }
}

export const MAPS = {
  studio: {
    id: 'studio',
    name: 'Film Studio',
    half: ARENA_HALF,
    origin: STUDIO,
    build(scene) {
      const origin = new THREE.Vector3(STUDIO.x, STUDIO.y, STUDIO.z);
      const arena = buildPropHuntArena(scene, { origin, quality: arenaQuality() });
      return { id: 'studio', name: 'Film Studio', arena, origin, half: ARENA_HALF };
    },
    register(col, arena) { return registerArenaColliders(col, arena); },
  },
};

export function pickMap(id) { return MAPS[id] || MAPS.studio; }
