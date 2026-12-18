// Quiet Falls pets. Your pet follows you on this phone. Other players' pets are rebuilt
// from the hello look (id + name only) and follow their avatar locally.
import { equippedPet, readLookPet, cleanName } from './save.js';
import { petById } from './catalog.js';
import { createPetActor } from './actor.js';
import { petWarnTick, petWarnClear } from './warn.js';
import { freePetModels } from './petModels.js'; // MESHY pets

function packZombies(list) {
  const out = [];
  if (!list) return out;
  for (let i = 0; i < list.length; i++) {
    const z = list[i];
    if (!z || z.dead || !z.root) continue;
    const q = z.root.position;
    out.push({ x: q.x, z: q.z, ref: z });
  }
  return out;
}

export function attachTownPets(ctx) {
  const scene = ctx.scene;
  let mine = null;
  const remotes = new Map();
  let mineName = '';

  function townLoot(who) {
    const drops = ctx.drops ? ctx.drops() : [];
    const out = [];
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (!d || d.freed || d.held || !(d.life > 1.2)) continue;
      if (d.kind !== 'ammo' && d.kind !== 'hp' && d.kind !== 'med') continue;
      out.push({
        x: d.x, z: d.z, y: d.y || 0,
        alive: () => !d.freed && d.life > 0,
        hold: () => { d.held = true; d.byPet = who; },
        release: () => { d.held = false; d.byPet = null; },
        home: () => { try { if (d.grp) d.grp.position.set(d.x, d.y || 0, d.z); } catch (e) { /* drop */ } },
        move: (x, y, z) => { try { if (d.grp) d.grp.position.set(x, y, z); } catch (e) { /* drop */ } },
        deliver: () => {
          d.held = false;
          let ok = false;
          try { ok = !!(ctx.claim && ctx.claim(d)); } catch (e) { ok = false; }
          if (!ok) try { if (d.grp && !d.freed) d.grp.position.set(d.x, d.y || 0, d.z); } catch (e) { /* drop */ }
        },
      });
    }
    return out;
  }

  function refreshMine() {
    const eq = equippedPet();
    if (!eq) { if (mine) { mine.dispose(); mine = null; } mineName = ''; return; }
    if (mine && mine.spec.id === eq.id) { mine.setName(eq.name); mineName = eq.name; return; }
    if (mine) mine.dispose();
    mineName = eq.name;
    mine = createPetActor(scene, eq.spec, eq.name, {
      audio: ctx.audio,
      toast: ctx.toast,
      solid: ctx.solid,
      owner: () => ctx.owner(),
      zombies: () => packZombies(ctx.zombies && ctx.zombies()),
      guardDog: () => !!(ctx.guardDog && ctx.guardDog()),
      loot: () => townLoot(mineName),
    });
  }

  function syncRemote(id) {
    let info = null;
    try { info = ctx.remote && ctx.remote(id); } catch (e) { info = null; }
    const spec = info && petById(info.petId);
    if (!spec) { dropRemote(id); return; }
    const name = cleanName(info.petName, spec.defName);
    const cur = remotes.get(id);
    if (cur && cur.spec.id === spec.id) { cur.setName(name); return; }
    if (cur) cur.dispose();
    remotes.set(id, createPetActor(scene, spec, name, {
      showName: true,
      audio: ctx.audio,
      solid: ctx.solid,
      owner: () => (ctx.ownerOf ? ctx.ownerOf(id) : null),
      zombies: () => [],
      guardDog: () => !!(ctx.guardDogOf && ctx.guardDogOf(id)),
      loot: () => [],
    }));
  }

  function dropRemote(id) {
    const a = remotes.get(id);
    if (!a) return;
    a.dispose();
    remotes.delete(id);
  }

  function update(dt) {
    petWarnTick(dt);
    if (mine) mine.update(dt);
    for (const a of remotes.values()) a.update(dt);
  }

  function dispose() {
    if (mine) mine.dispose();
    mine = null;
    for (const a of remotes.values()) a.dispose();
    remotes.clear();
    petWarnClear();
    try { freePetModels(); } catch (e) { /* MESHY pets */ }
  }

  refreshMine();
  return { update, dispose, refreshMine, syncRemote, dropRemote, read: readLookPet };
}
