// Town chill pack: FISHING (cast -> wait for the bite -> one-tap timing bar), COOKING (grill / campfires -> meals that heal,
// buff or sell) and the Bait & Tackle stand. Local to each player; a rare catch is announced to the room with one small event.
// Phone budget: every mesh here shares a handful of geometries + materials, no lights at all (glow is emissive), all built once.
import * as THREE from 'three';
import { FISH_BY, RARITY, rollFish, MEALS, MEAL_BY, BUFFS, planRecipe, NEED_TXT, sellPrice, isFish, slotItems } from './townChillItems.js';
import { div, btn, esc, synth, tipOnce } from './townChillUi.js';

// Cedar River west bank (river x 264..296, water y .04) just north of Cedar Bridge, and the Keem Family Farm pond dock (farm.js POND 648,-528 r 9).
export const SPOTS = [
  { id: 'cedar', name: 'Cedar River', water: 'river', x: 261.4, z: 54, wx: 271.5, wz: 54.5 },
  { id: 'pond', name: 'the farm pond', water: 'pond', x: 638.6, z: -528, wx: 644.5, wz: -527.4 },
];
export const GRILL = { x: 255.2, z: 59.2 };
export const STAND = { x: 254.8, z: 48.6 };
const SELLS = [STAND, { x: 638.6, z: -528, farm: 1 }];
const BITE_WIN = 2.4; // forgiving: a whole 2.4 s to tap after the bite

export function attachFishing(o) {
  const { scene, me, bag, toast, aud, root } = o;
  const gy = (x, z) => { try { return Math.max(0, o.heightAt(x, z) || 0); } catch (e) { return 0; } };
  const low = () => { try { return !!(o.lowQ && o.lowQ()); } catch (e) { return false; } };
  // ---------- shared geometry / materials ----------
  const G = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(.5, .5, 1, low() ? 6 : 10), bob: new THREE.SphereGeometry(.09, 10, 8), half: new THREE.CylinderGeometry(.42, .42, 1, 14, 1, true, 0, Math.PI), plane: new THREE.PlaneGeometry(1, 1) };
  const M = { wood: new THREE.MeshStandardMaterial({ color: '#7a5636', roughness: .92 }), dark: new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: .95 }), metal: new THREE.MeshStandardMaterial({ color: '#2b2e31', roughness: .55, metalness: .6, side: THREE.DoubleSide }),
    coal: new THREE.MeshStandardMaterial({ color: '#2a1408', emissive: '#ff6a1a', emissiveIntensity: 1.4, roughness: 1 }), roof: new THREE.MeshStandardMaterial({ color: '#2f6f8f', roughness: .8 }), bob: new THREE.MeshStandardMaterial({ color: '#e0302a', roughness: .5 }), rod: new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: .5 }) };
  const signTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#16384a'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#e8d9a8'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 116); g.fillStyle = '#ffe6a0'; g.font = '900 54px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('BAIT & TACKLE', 256, 62); g.font = '700 30px system-ui,sans-serif'; g.fillStyle = '#cfe9f5'; g.fillText('We buy fish · Grill out back', 256, 104); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t; })();
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
  const grp = new THREE.Group(); grp.name = 'tcFishing'; scene.add(grp);
  const add = (geo, mat, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.castShadow = !low(); m.receiveShadow = true; grp.add(m); return m; };
  // ---------- Cedar River dock + Bait & Tackle stand + grill ----------
  { const b = gy(259, 54), top = Math.max(.42, b + .32); for (let i = 0; i < 9; i++) add(G.box, M.wood, 259.4 + i * 1.0, top, 54, .92, .1, 2.4); add(G.box, M.dark, 263.4, top - .07, 52.85, 9, .14, .14); add(G.box, M.dark, 263.4, top - .07, 55.15, 9, .14, .14);
    for (const px of [259.2, 263.4, 267.6]) for (const pz of [52.85, 55.15]) add(G.cyl, M.dark, px, top / 2 - .25, pz, .18, top + .7, .18);
    add(G.cyl, M.dark, 267.6, top + .5, 52.85, .14, 1, .14); add(G.cyl, M.dark, 267.6, top + .5, 55.15, .14, 1, .14); }
  { const b = gy(STAND.x, STAND.z); add(G.box, M.wood, STAND.x, b + .55, STAND.z, 1.1, 1.1, 3.2); add(G.box, M.dark, STAND.x + .05, b + 1.12, STAND.z, 1.25, .08, 3.4);
    for (const dz of [-1.5, 1.5]) for (const dx of [-.45, .45]) add(G.cyl, M.dark, STAND.x + dx, b + 1.4, STAND.z + dz, .1, 2.8, .1);
    add(G.box, M.roof, STAND.x, b + 2.85, STAND.z, 1.7, .1, 3.8, 0, 0, -.18); const s = add(G.plane, signMat, STAND.x + .62, b + 2.25, STAND.z, 3.2, .8, 1, Math.PI / 2); s.castShadow = false;
    for (let i = 0; i < 3; i++) add(G.box, i === 1 ? M.roof : M.metal, STAND.x - .05, b + 1.25, STAND.z - .9 + i * .9, .6, .22, .55); }
  const coals = []; { const b = gy(GRILL.x, GRILL.z); add(G.half, M.metal, GRILL.x, b + .95, GRILL.z, 1, 1.3, 1, 0, 0, Math.PI / 2).rotation.set(0, 0, Math.PI / 2); add(G.box, M.metal, GRILL.x, b + .96, GRILL.z, .82, .03, 1.28);
    for (const dx of [-.3, .3]) for (const dz of [-.5, .5]) add(G.cyl, M.metal, GRILL.x + dx, b + .45, GRILL.z + dz, .06, .9, .06);
    for (let i = 0; i < 5; i++) coals.push(add(G.box, M.coal, GRILL.x - .22 + (i % 3) * .2, b + .84, GRILL.z - .4 + i * .2, .16, .08, .14)); }
  // ---------- rod, line, bobber (one of each, reused) ----------
  const rod = add(G.cyl, M.rod, 0, 0, 0, .035, 2.3, .035); rod.visible = false; rod.castShadow = false;
  const bob = add(G.bob, M.bob, 0, 0, 0, 1, 1, 1); bob.visible = false; bob.castShadow = false;
  const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); const lineMat = new THREE.LineBasicMaterial({ color: '#e8eef2', transparent: true, opacity: .8 });
  const line = new THREE.Line(lineGeo, lineMat); line.frustumCulled = false; line.visible = false; grp.add(line);
  // ---------- buffs ----------
  const buffs = {}; const buffEl = div('tcBuffs'); root.append(buffEl);
  const now = () => performance.now() / 1000;
  const giveBuff = k => { const B = BUFFS[k]; if (!B) return; buffs[k] = now() + B.s; };
  const hasBuff = k => (buffs[k] || 0) > now();
  function drawBuffs() { const t = now(); let h = ''; for (const k in buffs) { const left = buffs[k] - t; if (left <= 0) { delete buffs[k]; continue; } h += '<i data-buff="' + k + '">' + BUFFS[k].ic + ' ' + BUFFS[k].label + ' ' + Math.ceil(left) + 's</i>'; } if (buffEl._h !== h) { buffEl._h = h; buffEl.innerHTML = h; } }
  // ---------- fishing minigame ----------
  const F = { st: 'idle', spot: null, t: 0, wait: 0, fish: null, zone0: 0, mk: 0, dir: 1, msgT: 0, caught: 0 };
  const card = div('tcFish'); card.style.display = 'none'; card.innerHTML = '<button class="stop" data-tc="fstop">✕</button><div class="msg"></div><div class="bar"><div class="zone"></div><div class="mk"></div></div><button class="big" data-tc="ftap">CAST</button>'; root.append(card);
  const $m = card.querySelector('.msg'), $bar = card.querySelector('.bar'), $zone = card.querySelector('.zone'), $mk = card.querySelector('.mk'), $big = card.querySelector('.big');
  card.querySelector('.stop').addEventListener('click', e => { e.stopPropagation(); stopFishing(); });
  $big.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tap(); });
  const onKey = e => { if (F.st === 'idle' || e.repeat) return; if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyF') { e.preventDefault(); e.stopImmediatePropagation(); e.__atqHandled = true; tap(); } else if (e.code === 'Escape') { e.stopImmediatePropagation(); stopFishing(); } };
  addEventListener('keydown', onKey, true);
  const setUi = (msg, big, cls) => { $m.innerHTML = msg; $big.textContent = big; $big.className = 'big' + (cls ? ' ' + cls : ''); };
  function startFishing(spot) { if (F.st !== 'idle') return; closePanel(); F.spot = spot; F.st = 'ready'; card.style.display = ''; $bar.style.display = 'none'; me.ry = Math.atan2(spot.wx - me.x, spot.wz - me.z); setUi('Tap CAST to throw your line' + (hasBuff('lucky') ? ' · 🍀 Lucky' : ''), 'CAST'); rod.visible = true; tipOnce(root, 'fish', '🎣 Fishing is easy', 'Tap <b style="display:inline;font-size:16px">CAST</b>. Wait. When the fish bites, tap <b style="display:inline;font-size:16px">CATCH!</b><br>Sell fish at the Bait &amp; Tackle stand or cook them at the grill.'); }
  function stopFishing(silent) { if (F.st === 'idle') return; F.st = 'idle'; card.style.display = 'none'; rod.visible = bob.visible = line.visible = false; if (!silent) toast('Put the rod away', 1.2); }
  function cast() { F.st = 'cast'; F.t = 0; F.wait = 2 + Math.random() * 4.5; F.fish = null; $bar.style.visibility = 'hidden'; setUi('Casting…', 'WAIT'); synth(aud, 'reel'); bob.visible = line.visible = true; }
  function tap() {
    if (F.st === 'ready' || F.st === 'done') return cast();
    if (F.st === 'cast' || F.st === 'wait') return; // taps while waiting are ignored (no penalty)
    if (F.st === 'bite') { F.st = 'done'; bob.visible = line.visible = false; land(rollFish(F.spot.water, hasBuff('lucky'))); return; }
    if (F.st === 'bite_old') { F.st = 'reel'; F.fish = rollFish(F.spot.water, hasBuff('lucky')); const R = RARITY[F.fish.r]; F.zone0 = .12 + Math.random() * (.76 - R.zone); F.mk = 0; F.dir = 1; $bar.style.visibility = ''; $zone.style.left = (F.zone0 * 100).toFixed(1) + '%'; $zone.style.width = (R.zone * 100).toFixed(1) + '%'; setUi('Something ' + (R.zone < .2 ? '<b style="color:' + R.col + '">big</b>' : '') + ' is on the line! Tap in the green', 'REEL!', 'bite'); synth(aud, 'reel'); return; }
    if (F.st === 'reel') { const R = RARITY[F.fish.r]; const ok = F.mk >= F.zone0 && F.mk <= F.zone0 + R.zone; F.st = 'done'; bob.visible = line.visible = false; $bar.style.visibility = 'hidden'; if (ok) land(F.fish); else { synth(aud, 'miss'); setUi('The line snapped. It got away!', 'CAST AGAIN'); } }
  }
  function land(f) { const R = RARITY[f.r]; const got = bag.add(f.id, 1); synth(aud, 'win'); try { aud.play && aud.play('coins', { vol: .35, flat: true }); } catch (e) { /* sfx */ }
    if (!got) { setUi('Caught a ' + esc(f.n) + ' but your bag is full, so you let it go', 'CAST AGAIN'); return; }
    F.caught++; try { o.save && o.save(); } catch (e) { /* save */ }
    setUi(f.ic + ' Caught a <b style="color:' + R.col + '">' + esc(f.n) + '</b> · ' + R.label + ' · sells $' + f.sell, 'CAST AGAIN'); toast(f.ic + ' ' + f.n + ' (' + R.label + ')', 2);
    if (f.r === 'rare' || f.r === 'legendary') { try { o.net && o.net.evt({ t: 'tcfish', f: f.id, n: String(o.myName ? o.myName() : 'Someone').slice(0, 24) }); } catch (e) { /* net */ } try { o.feed && o.feed('🎣 You caught a <b>' + esc(f.n) + '</b>!', true); } catch (e) { /* feed */ } } }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function tickFishing(dt) {
    if (F.st === 'idle') return; const sp = F.spot;
    if (me.drv || me.dead > 0 || Math.hypot(me.x - sp.x, me.z - sp.z) > 2.8) { stopFishing(true); toast('Stopped fishing', 1); return; }
    // rod in the right hand, tip out over the water
    const fx = Math.sin(me.ry), fz = Math.cos(me.ry), rx = Math.cos(me.ry), rz = -Math.sin(me.ry), by = (me.y || 0) + gy(me.x, me.z);
    const bend = F.st === 'reel' ? .9 : F.st === 'bite' ? .75 : .55; _a.set(me.x + fx * .35 - rx * .25, by + 1.05, me.z + fz * .35 - rz * .25); _b.set(_a.x + fx * 2.1 * Math.sin(bend), _a.y + 2.1 * Math.cos(bend), _a.z + fz * 2.1 * Math.sin(bend));
    rod.position.copy(_a).lerp(_b, .5); rod.lookAt(_b); rod.rotateX(Math.PI / 2);
    const wy = .1; let bx = sp.wx, bz = sp.wz, byy = wy;
    if (F.st === 'cast') { F.t += dt; const k = Math.min(1, F.t / .65); bx = _b.x + (sp.wx - _b.x) * k; bz = _b.z + (sp.wz - _b.z) * k; byy = _b.y + (wy - _b.y) * k + Math.sin(k * Math.PI) * 1.6; if (k >= 1) { F.st = 'wait'; F.t = 0; synth(aud, 'splash'); setUi('Wait for a bite…', 'WAIT'); } }
    else if (F.st === 'wait') { F.t += dt; byy = wy + Math.sin(F.t * 2.4) * .025; if (F.t >= F.wait) { F.st = 'bite'; F.t = 0; synth(aud, 'bite'); setUi('<b style="color:#ff7a6a">A fish bit! Tap CATCH!</b>', 'CATCH!', 'bite'); } }
    else if (F.st === 'bite') { F.t += dt; byy = wy - .12 + Math.sin(F.t * 30) * .05; if (F.t > BITE_WIN) { F.st = 'done'; synth(aud, 'miss'); setUi('It got away. Try again!', 'CAST AGAIN'); bob.visible = line.visible = false; } }
    else if (F.st === 'reel') { const R = RARITY[F.fish.r]; F.mk += F.dir * R.speed * dt; if (F.mk > 1) { F.mk = 2 - F.mk; F.dir = -1; } if (F.mk < 0) { F.mk = -F.mk; F.dir = 1; } $mk.style.left = (F.mk * 100).toFixed(1) + '%'; byy = wy - .08 + Math.sin(performance.now() / 60) * .04; bx += Math.sin(performance.now() / 300) * .4; }
    if (bob.visible) { bob.position.set(bx, byy, bz); const p = lineGeo.attributes.position.array; p[0] = _b.x; p[1] = _b.y; p[2] = _b.z; p[3] = bx; p[4] = byy + .05; p[5] = bz; lineGeo.attributes.position.needsUpdate = true; lineGeo.computeBoundingSphere(); }
  }
  // ---------- panels: cooking + selling ----------
  let panel = null, panelAt = null;
  function closePanel() { if (panel) { panel.remove(); panel = null; panelAt = null; } }
  function openPanel(title, at) { closePanel(); panel = div('tcPanel'); panel.addEventListener('pointerdown', e => e.stopPropagation()); const h = document.createElement('h3'); h.innerHTML = esc(title); h.append(btn('✕', 'x', closePanel, 'close')); panel.append(h); root.append(panel); panelAt = at; return panel; }
  const cook = { meal: null, t: 0, at: null, plan: null };
  function openCook(at) { const P = openPanel('🍳 Tap a meal to cook it', at); tipOnce(root, 'cook', '🍳 Cooking is easy', 'Tap a green meal to cook it. Eat it from your bag to heal, or sell it for cash.'); for (const m of MEALS) { const plan = planRecipe(bag, m); const row = div('tcRow'); const g = div('g', '<b>' + m.ic + ' ' + esc(m.n) + '</b> · sells $' + m.sell + '<small>' + esc(m.desc) + '</small><small>' + m.need.map(([k, n]) => { const have = slotItems(bag, k).reduce((a, id) => a + bag.count(id), 0); return (have >= n ? '✅ ' : '❌ ') + n + ' ' + NEED_TXT[k]; }).join(' · ') + '</small>'); row.append(g, btn(cook.meal ? 'Busy' : plan ? 'Cook' : 'Need more', plan && !cook.meal ? '' : 'dim', () => startCook(m, at), 'cook-' + m.id)); P.append(row); } if (!FISHY()) P.append(div('', '<small style="color:#9fb0bb">Catch fish at Cedar River or the farm pond first. Canned food and water come from searching houses or Mom at the farm.</small>')); }
  const FISHY = () => slotItems(bag, 'fish').length > 0;
  function startCook(m, at) { if (cook.meal) return; const plan = planRecipe(bag, m); if (!plan) { toast('Missing ingredients'); return; } for (const id in plan) bag.remove(id, plan[id]); cook.meal = m; cook.t = 0; cook.at = at; closePanel(); synth(aud, 'sizzle', { d: m.cook }); toast('Cooking ' + m.n + '…', m.cook); }
  function tickCook(dt) { if (!cook.meal) return; for (const c of coals) c.scale.y = .08 + Math.random() * .03; cook.t += dt; if (cook.t < cook.meal.cook) return; const m = cook.meal; cook.meal = null; const got = bag.add(m.id, 1) || bag.give(m.id, 1); synth(aud, 'win'); toast(m.ic + ' ' + m.n + ' is ready! Eat it from your bag or sell it', 2.6); try { o.save && o.save(); } catch (e) { /* save */ } return got; }
  function sellable() { return Object.keys(bag.items).filter(id => sellPrice(id) > 0 && bag.count(id) > 0); }
  function pay(n, why) { n = Math.round(n); if (n <= 0) return; bag.give('cash', n); try { o.save && o.save(); } catch (e) { /* wallet */ } try { aud.play && aud.play('coins', { vol: .6, flat: true }); } catch (e) { /* sfx */ } toast('+$' + n + ' · ' + why, 2.4); }
  function sell(id, n) { n = Math.min(n, bag.count(id)); if (n <= 0) return; const p = sellPrice(id) * n; bag.remove(id, n); pay(p, 'sold ' + n + ' ' + (FISH_BY[id] || MEAL_BY[id]).n); }
  function openSell(at) { const P = openPanel('💰 Bait & Tackle · we buy fish', at); const ids = sellable(); if (!ids.length) { P.append(div('tcRow', '<span class="g">Nothing to sell yet. Bring fish or cooked meals.</span>')); return; }
    const fishIds = ids.filter(isFish); if (fishIds.length) { const tot = fishIds.reduce((a, id) => a + sellPrice(id) * bag.count(id), 0); const r = div('tcRow', '<span class="g"><b>Sell every fish</b><small>' + fishIds.reduce((a, id) => a + bag.count(id), 0) + ' fish</small></span>'); r.append(btn('Sell all $' + tot, 'alt', () => { for (const id of fishIds) sell(id, bag.count(id)); openSell(at); }, 'sellall')); P.append(r); }
    for (const id of ids) { const I = FISH_BY[id] || MEAL_BY[id], c = bag.count(id), pr = sellPrice(id); const rar = FISH_BY[id] ? ' · <span style="color:' + RARITY[FISH_BY[id].r].col + '">' + RARITY[FISH_BY[id].r].label + '</span>' : ''; const r = div('tcRow', '<span class="g"><b>' + I.ic + ' ' + esc(I.n) + ' ×' + c + '</b><small>$' + pr + ' each' + rar + '</small></span>'); r.append(btn('Sell 1', '', () => { sell(id, 1); openSell(at); }, 'sell-' + id)); if (c > 1) r.append(btn('All $' + pr * c, 'alt', () => { sell(id, c); openSell(at); })); P.append(r); } }
  // ---------- hooks ----------
  const fireList = () => { try { return (o.fires && o.fires()) || []; } catch (e) { return []; } };
  function acts(px, pz) { const L = []; if (me.drv || me.ride || F.st !== 'idle') return L;
    for (const s of SPOTS) { const d = Math.hypot(s.x - px, s.z - pz); if (d < 2.6) L.push({ label: '🎣 Fish at ' + s.name, d, tc: 'fish', run: () => startFishing(s) }); }
    { const d = Math.hypot(GRILL.x - px, GRILL.z - pz); if (d < 2.6) L.push({ label: cook.meal ? '🍳 Cooking…' : '🍳 Cook a meal at the grill', d, tc: 'cook', run: () => { if (!cook.meal) openCook(GRILL); } }); }
    for (const f of fireList()) { if (!f || !f.placed || f.bad) continue; const d = Math.hypot(f.x - px, f.z - pz); if (d < 3) { L.push({ label: '🍳 Cook a fish meal', d: d + .4, alt: 1, tc: 'cook', run: () => { if (!cook.meal) openCook({ x: f.x, z: f.z }); } }); break; } }
    for (const s of SELLS) { const d = Math.hypot(s.x - px, s.z - pz); if (d < 2.8 && (!s.farm || sellable().length)) L.push({ label: '💰 Sell fish & meals', d: d + .2, alt: s.farm ? 1 : 0, tc: 'sell', run: () => openSell(s) }); }
    return L; }
  function update(dt) { tickFishing(dt); tickCook(dt); if (panel && panelAt && Math.hypot(me.x - panelAt.x, me.z - panelAt.z) > 5) closePanel(); if (hasBuff('regen') && me.dead <= 0 && me.hp > 0 && me.hp < 100) me.hp = Math.min(100, me.hp + 2 * dt); drawBuffs();
    if (coals.length && !cook.meal) { const k = 1.1 + Math.sin(performance.now() / 180) * .25; M.coal.emissiveIntensity = k; } }
  function onEat(id) { const m = MEAL_BY[id]; if (!m) return; for (const b of m.buffs) giveBuff(b); if (m.buffs.length) toast(m.ic + ' ' + m.buffs.map(b => BUFFS[b].ic + ' ' + BUFFS[b].label).join(' + '), 2.2); }
  function onEvt(e) { if (!e || e.t !== 'tcfish') return false; const f = FISH_BY[e.f]; if (f) { try { o.feed && o.feed('🎣 <b>' + esc(e.n || 'Someone') + '</b> caught a <b>' + esc(f.n) + '</b>!', false); } catch (er) { /* feed */ } } return true; }
  function mini(g, X, Z2) { g.font = '12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const s of SPOTS) g.fillText('🎣', X(s.x), Z2(s.z)); g.fillText('🍳', X(GRILL.x), Z2(GRILL.z)); }
  function dispose() { stopFishing(true); closePanel(); removeEventListener('keydown', onKey, true); card.remove(); buffEl.remove(); scene.remove(grp); for (const k in G) G[k].dispose(); for (const k in M) M[k].dispose(); signTex.dispose(); signMat.dispose(); lineGeo.dispose(); lineMat.dispose(); }
  return { acts, update, onEat, onEvt, mini, dispose, dmgMul: () => (hasBuff('tough') ? .75 : 1), giveBuff, hasBuff, buffs, F, cook, tap, startFishing, stopFishing, openCook, openSell, closePanel, panel: () => panel, SPOTS, GRILL, STAND };
}
