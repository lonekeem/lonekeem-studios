// Story (and Survival) companion. The equipped pet follows Keem. The shepherd barks and fetches.
import { equippedPet } from './save.js';
import { createPetActor } from './actor.js';
import { petWarnTick, petWarnClear } from './warn.js';
import { freePetModels } from './petModels.js'; // MESHY pets

const SMALL = { cash: 1, ammo: 1, hp: 1, med: 1, grenade: 1 };

function labelOf(kind) {
  if (kind === 'cash') return 'cash';
  if (kind === 'ammo') return 'ammo';
  if (kind === 'med') return 'a med kit';
  if (kind === 'hp') return 'health';
  if (kind === 'grenade') return 'a grenade';
  return 'loot';
}

function storyLoot(g, who) {
  const out = [];
  const list = g.pickups || [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    const l = p && p.l;
    const mesh = p && p.mesh;
    if (!l || !mesh || l.story || l.manual || l.petHeld || !SMALL[l.kind]) continue;
    const home = { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z };
    out.push({
      x: home.x, y: home.y, z: home.z, ref: p,
      alive: () => g.pickups.includes(p) && p.mesh,
      hold: () => { l.petHeld = 1; },
      release: () => { if (l) l.petHeld = 0; },
      home: () => { try { if (mesh.parent) mesh.position.set(home.x, home.y, home.z); } catch (e) { /* mesh */ } },
      move: (x, y, z) => { try { mesh.position.set(x, y, z); } catch (e) { /* mesh */ } },
      deliver: () => {
        if (!g.pickups.includes(p)) return;
        const whoNow = (equippedPet() && equippedPet().name) || who;
        try { g.toast && g.toast(whoNow + ' fetched ' + labelOf(l.kind), 1.6); } catch (e) { /* toast */ }
        try { g.takePickup(p); } catch (e) { /* pickup */ }
      },
    });
  }
  return out;
}

function storyZombies(g) {
  const out = [];
  const list = g.zombies || [];
  for (let i = 0; i < list.length; i++) {
    const z = list[i];
    if (!z || z.dead || z.hp <= 0 || !z.root) continue;
    const q = z.root.position;
    out.push({ x: q.x, z: q.z, ref: z });
  }
  return out;
}

export function petStoryReset(g) {
  const a = g && g._pet;
  if (!a) return;
  try { a.dispose(); } catch (e) { /* pet */ }
  g._pet = null;
  petWarnClear();
  try { freePetModels(); } catch (e) { /* MESHY pets */ }
}

export function petStoryUpdate(g, dt) {
  petWarnTick(dt);
  if (!g || !g.player || !g.player.root || !g.scene) { if (g && g._pet) petStoryReset(g); return; }
  const eq = equippedPet();
  const want = eq && eq.id;
  if (g._pet && (!want || g._pet.spec.id !== want)) petStoryReset(g);
  if (!want) return;
  if (!g._pet) {
    const who = eq.name;
    g._pet = createPetActor(g.scene, eq.spec, who, {
      audio: g.audio,
      toast: (m, s) => { try { g.toast && g.toast(m, s); } catch (e) { /* toast */ } },
      solid: (x, z) => { try { return g.solidAt(x, z, 0.2, 0.55); } catch (e) { return false; } },
      owner: () => {
        const P = g.player && g.player.root;
        if (!P) return null;
        const hide = !!(g.cut || g.pro || g.dying || g.dead || (g.truck && g.truck.driving));
        return { x: P.position.x, y: P.position.y, z: P.position.z, ry: P.rotation.y, hide };
      },
      zombies: () => storyZombies(g),
      guardDog: () => !!g._dog,
      loot: () => storyLoot(g, who),
    });
    g._pet.setName(who);
  } else if (eq.name && g._petName !== eq.name) {
    g._petName = eq.name;
    g._pet.setName(eq.name);
  }
  g._pet.update(dt);
}
