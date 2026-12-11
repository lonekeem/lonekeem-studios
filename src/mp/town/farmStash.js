// AQG-113 Farm Storage Chest — Keem Family Farm (Safe Haven). Lone Keem Studios. Original smooth cartoon chest (rounded wood, dark iron bands, brass latch; no logos).
// Stands against the front wall of the farmhouse living room. Walk up + hand button / E opens a split panel: Your Bag | Farm Stash.
// Stored gear lives in localStorage (farmStashCore.js) and rides along in the cloud save; it is NOT in the bag, so a PvP death (which only drops bag items) never drops it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ITEMS } from './loot.js';
import { FS_SLOTS, FS_WEIGHT, readFarmStash, writeFarmStash, slotsUsed, stashWeight, roomFor, canStore, isWeaponItem } from './farmStashCore.js';

const LX = -5.0, LZ = 4.43; // local farmhouse coords: living room, against the front (+z) wall

function makeChest() {
  const g = new THREE.Group(); g.name = 'farm-storage-chest';
  const wood = new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: .72 });
  const woodD = new THREE.MeshStandardMaterial({ color: '#6b4324', roughness: .78 });
  const iron = new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: .42, metalness: .65 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d9ad45', roughness: .32, metalness: .8 });
  const rb = (w, h, d, m, x, y, z, r = .035) => { const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) * .45)), m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };
  // feet, body, plank lines
  for (const x of [-.46, .46]) for (const z of [-.24, .24]) g.add(rb(.14, .07, .14, iron, x, .035, z, .02));
  g.add(rb(1.16, .56, .66, wood, 0, .35, 0, .05));
  for (const y of [.2, .35, .5]) g.add(rb(1.17, .012, .665, woodD, 0, y, 0, .004));
  // lid (rounded top), hinged at the back (-z)
  const lid = new THREE.Group(); lid.position.set(0, .63, -.33); g.add(lid);
  lid.add(rb(1.2, .16, .7, wood, 0, .08, .33, .07));
  lid.add(rb(1.21, .05, .71, woodD, 0, .015, .33, .02));
  // iron bands + corner caps
  for (const x of [-.38, .38]) { g.add(rb(.08, .57, .675, iron, x, .35, 0, .02)); lid.add(rb(.08, .17, .715, iron, x, .08, .33, .02)); }
  for (const x of [-.55, .55]) for (const z of [-.3, .3]) g.add(rb(.1, .1, .1, iron, x, .1, z, .025));
  // brass latch on the front (+z) + side handles
  g.add(rb(.13, .17, .035, brass, 0, .56, .335, .012)); lid.add(rb(.1, .07, .03, brass, 0, .03, .665, .01));
  for (const x of [-.6, .6]) g.add(rb(.035, .05, .2, iron, x, .42, 0, .015));
  g.userData.lid = lid; return g;
}

export function attachFarmStash(o) {
  const { house, me, bag, toast } = o;
  const cx = house.cx + LX, cz = house.cz + LZ, y = house.yG;
  const g = makeChest(); g.position.set(cx, y, cz); g.rotation.y = Math.PI; house.root.add(g); // front faces into the room (-z)
  // solid inside the farmhouse (interior movement uses the house wall list, not W.col)
  if (Array.isArray(house.walls)) house.walls.push({ r: [cx - .62, cx + .62, cz - .37, cz + .37], y0: y - .1, y1: y + .8 });
  let open = 0, panel = null, stash = readFarmStash();

  const css = document.createElement('style'); css.textContent = `#farmChest{position:fixed;inset:0;z-index:97;display:none;align-items:center;justify-content:center;background:rgba(6,5,3,.7);padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));font:13px system-ui;color:#fdf6e8}
#farmChest.on{display:flex}#farmChest .fcp{width:min(720px,96vw);max-height:100%;display:flex;flex-direction:column;background:rgba(34,24,14,.97);border:1px solid #b98a4a;border-radius:14px;padding:8px 12px;box-shadow:0 10px 30px #000a}
#farmChest .fch{display:flex;align-items:center;gap:10px;margin-bottom:4px}#farmChest h3{margin:0;font-size:15px;letter-spacing:.06em;color:#ffcf7a;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#farmChest .fcx{background:#5a3c1e;color:#fff;border:1px solid #b98a4a;border-radius:9px;padding:7px 14px;font:700 13px system-ui}
#farmChest .fcn{margin:0 0 6px;font-size:11.5px;opacity:.78}
#farmChest .fcc{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:0;flex:1}#farmChest .fcol{display:flex;flex-direction:column;min-height:0;background:rgba(0,0,0,.28);border-radius:10px;padding:6px}
#farmChest .fcol h4{margin:0 0 4px;font-size:11px;letter-spacing:.1em;opacity:.85;display:flex;justify-content:space-between;gap:6px}#farmChest .fcol h4 span{letter-spacing:0;opacity:.85;font-weight:600}
#farmChest .fcl{overflow-y:auto;-webkit-overflow-scrolling:touch;min-height:0;flex:1;max-height:60vh}
#farmChest .fcr{display:flex;align-items:center;gap:6px;padding:4px;border-bottom:1px solid #ffffff14}#farmChest .fcr span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#farmChest .fcr button{color:#1d1408;border:0;border-radius:8px;padding:7px 10px;font:800 12px system-ui;min-width:52px;min-height:32px}#farmChest .fcr button.put{background:#ffd24a}#farmChest .fcr button.get{background:#8fe39a}
#farmChest .fcr button.all{background:#ffffff22;color:#fff;min-width:40px}#farmChest .fce{opacity:.65;padding:8px 4px;font-size:12px}
@media (max-height:430px){#farmChest .fcp{padding:6px 10px}#farmChest h3{font-size:14px}#farmChest .fcn{font-size:11px;margin-bottom:4px}}`;
  document.head.appendChild(css);

  const save = () => { try { o.save && o.save(); } catch (e) { /* save */ } };
  function persist() { stash = writeFarmStash(stash); save(); try { o.onBag && o.onBag(); } catch (e) { /* bar */ } }
  function stashOne(id, n) {
    n = Math.min(n, bag.count(id)); if (n <= 0 || !canStore(id)) return;
    const room = roomFor(stash.items, id);
    if (room <= 0) { toast(!((stash.items[id] || 0) > 0) && slotsUsed(stash.items) >= FS_SLOTS ? 'The Farm Stash is full (' + FS_SLOTS + ' slots)' : 'The Farm Stash is too heavy', 1.8); return; }
    n = Math.min(n, room);
    if (isWeaponItem(id) && bag.pref === id) { bag.pref = 'fists'; try { o.onUnequip && o.onUnequip(); } catch (e) { /* bar */ } }
    bag.remove(id, n); stash.items[id] = (stash.items[id] || 0) + n; persist();
  }
  function takeOne(id, n) {
    n = Math.min(n, stash.items[id] || 0); if (n <= 0) return;
    const got = isWeaponItem(id) ? bag.give(id, n) : bag.add(id, n);
    if (!got) { toast('Your bag is full', 1.6); return; }
    stash.items[id] -= got; if (stash.items[id] <= 0) delete stash.items[id]; persist();
    if (got < n) toast('Your bag is full', 1.6);
  }
  function row(id, n, side) {
    const it = ITEMS[id] || { n: id, ic: '•' }; const r = document.createElement('div'); r.className = 'fcr';
    const s = document.createElement('span'); s.textContent = `${it.ic || '•'} ${it.n} ×${n}`; r.append(s);
    const b1 = document.createElement('button'); b1.type = 'button'; b1.className = side === 'bag' ? 'put' : 'get'; b1.textContent = side === 'bag' ? 'Stash' : 'Take'; b1.dataset.id = id; b1.dataset.side = side;
    b1.onclick = e => { e.stopPropagation(); side === 'bag' ? stashOne(id, 1) : takeOne(id, 1); render(); }; r.append(b1);
    if (n > 1) { const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'all'; b2.textContent = 'All'; b2.dataset.id = id; b2.dataset.side = side; b2.onclick = e => { e.stopPropagation(); side === 'bag' ? stashOne(id, n) : takeOne(id, n); render(); }; r.append(b2); }
    return r;
  }
  const ord = (a, b) => String(ITEMS[a] && ITEMS[a].cat || '').localeCompare(String(ITEMS[b] && ITEMS[b].cat || '')) || a.localeCompare(b);
  function render() {
    if (!panel) return; stash = readFarmStash();
    const L1 = panel.querySelector('.bagL'), L2 = panel.querySelector('.stL'); L1.innerHTML = ''; L2.innerHTML = '';
    const bi = Object.keys(bag.items || {}).filter(k => canStore(k) && bag.count(k) > 0).sort(ord); for (const k of bi) L1.append(row(k, bag.count(k), 'bag'));
    if (!bi.length) { const e = document.createElement('div'); e.className = 'fce'; e.textContent = 'Nothing to stash.'; L1.append(e); }
    const si = Object.keys(stash.items).filter(k => stash.items[k] > 0).sort(ord); for (const k of si) L2.append(row(k, stash.items[k], 'stash'));
    if (!si.length) { const e = document.createElement('div'); e.className = 'fce'; e.textContent = 'Empty. Stash extra guns, ammo, meds, food, water or grenades. They stay safe here, even if you get taken down.'; L2.append(e); }
    panel.querySelector('.bagH span').textContent = `${bag.weight.toFixed(1)}/${bag.cap} kg`;
    panel.querySelector('.stH span').textContent = `${slotsUsed(stash.items)}/${FS_SLOTS} slots · ${stashWeight(stash.items).toFixed(1)}/${FS_WEIGHT} kg`;
  }
  function openPanel() {
    if (!panel) {
      panel = document.createElement('div'); panel.id = 'farmChest';
      panel.innerHTML = '<div class="fcp" role="dialog" aria-label="Farm Storage Chest"><div class="fch"><h3>🧰 FARM STORAGE CHEST</h3><button class="fcx" type="button">Close</button></div><p class="fcn">Keem Family Farm (Safe Haven) · gear in the Farm Stash is never dropped in a loot box.</p><div class="fcc"><div class="fcol"><h4 class="bagH">YOUR BAG <span></span></h4><div class="fcl bagL"></div></div><div class="fcol"><h4 class="stH">FARM STASH <span></span></h4><div class="fcl stL"></div></div></div></div>';
      panel.querySelector('.fcx').onclick = e => { e.stopPropagation(); closePanel(); };
      panel.addEventListener('pointerdown', e => e.stopPropagation()); panel.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
      document.body.appendChild(panel);
    }
    panel.classList.add('on'); open = 1; render(); try { o.sfx && o.sfx(); } catch (e) { /* sound */ }
  }
  function closePanel() { if (panel) panel.classList.remove('on'); open = 0; }
  const isOpen = () => !!(panel && panel.classList.contains('on'));
  const onKey = e => { if (e.key === 'Escape' && isOpen()) { closePanel(); e.stopPropagation(); } };
  addEventListener('keydown', onKey, true);

  function acts(px, pz) {
    const ly = me.ly; if (ly == null || Math.abs(ly - y) > 1.2) return [];
    const d = Math.hypot(cx - px, cz - pz); if (d > 1.9) return [];
    return [{ label: 'Open Storage Chest', d: d - .35, run: () => openPanel() }];
  }
  function update(dt, visible) {
    g.visible = !!visible; if (isOpen() && (me.dead > 0 || Math.hypot(me.x - cx, me.z - cz) > 4)) closePanel();
    const L = g.userData.lid, tgt = open ? -1.15 : 0; L.rotation.x += (tgt - L.rotation.x) * Math.min(1, dt * 8);
  }
  // stored owned guns stay in the chest: the shared save still owns them, so the town loadout must not hand out a second copy (same rule as the safehouse chest)
  function dedupeWeapons() { stash = readFarmStash(); for (const id of Object.keys(stash.items)) if (isWeaponItem(id) && bag.count(id) > 0) { bag.remove(id, bag.count(id)); if (bag.pref === id) bag.pref = 'fists'; } }
  function dispose() { closePanel(); removeEventListener('keydown', onKey, true); try { panel && panel.remove(); css.remove(); } catch (e) { /* dom */ } try { house.root.remove(g); } catch (e) { /* mesh */ } }
  return { acts, update, dispose, openPanel, closePanel, isOpen, dedupeWeapons, pos: { x: cx, y, z: cz }, g, state: () => readFarmStash() };
}
