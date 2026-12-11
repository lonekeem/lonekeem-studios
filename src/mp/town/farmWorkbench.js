// AQG-114: Weapon Workbench at Keem Family Farm (Safe Haven): a small open workshop lean-to just east of the barn (clear of the barn door,
// the silo, the lane and the guest-house stash), a smooth cartoon wooden bench with a vise, anvil and hanging tools, and the upgrade menu.
// Upgrades are bought with the shared cash (bag cash in town = save.cash) and stored in save.up[gun].{wx,wq,ws,wh} (see game/workbench.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { signTex } from './kit.js';
import { WEAPONS } from '../../game/data.js';
import { WB, WB_KEYS, wbCan, wbKeysFor, wbLevel, wbMax, wbPrice, wbNowNext, wbOwnedGuns, SIL_NOISE } from '../../game/workbench.js';

export const WORKBENCH = { x: 565.2, z: -465.4 }; // centre of the lean-to (front faces +z, the lane)
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function buildWorkbench({ root, gy, colB }) {
  const { x: cx, z: cz } = WORKBENCH; const y0 = gy(cx, cz);
  const P = []; const G = new THREE.Group(); G.name = 'weapon-workbench'; root.add(G);
  const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
  // local box: x0..x1, y0..y1 (above ground), z0..z1 (relative to the lean-to centre)
  const bx = (x0, x1, a, b, z0, z1, c, rx = 0, rz = 0, ry = 0) => { const g = new THREE.BoxGeometry(x1 - x0, b - a, z1 - z0); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(cx + (x0 + x1) / 2, y0 + (a + b) / 2, cz + (z0 + z1) / 2); P.push(paint(g, c)); };
  const cy = (x, a, b, z, r0, r1, c, seg = 10, rotX = 0, rotZ = 0) => { const g = new THREE.CylinderGeometry(r0, r1, b - a, seg); if (rotX) g.rotateX(rotX); if (rotZ) g.rotateZ(rotZ); g.translate(cx + x, y0 + (a + b) / 2, cz + z); P.push(paint(g, c)); };
  const W = 5.2, D = 4.2, hw = W / 2, hd = D / 2;
  // ground pad (packed dirt + boards) so it reads as a workshop floor
  bx(-hw - .1, hw + .1, .0, .06, -hd - .1, hd + .1, '#8a7452'); bx(-hw + .2, hw - .2, .06, .1, -hd + .2, hd - .1, '#a58a5c');
  for (let i = -2; i <= 2; i++) bx(i * .95 - .45, i * .95 + .45, .1, .12, -hd + .2, hd - .1, i % 2 ? '#b09468' : '#a58a5c');
  // posts + top beams + a sloped roof over the BACK part only (the front stays open so the camera never sits under a dark ceiling): back lower, front higher
  const fz = .75; // front post line (the roof ends here; the pad / bench front stays open to the lane)
  for (const sx of [-1, 1]) { cy(sx * (hw - .05), 0, 3.3, fz, .09, .1, '#6b4a2c', 8); cy(sx * (hw - .05), 0, 2.85, -hd + .05, .09, .1, '#6b4a2c', 8); }
  bx(-hw, hw, 3.17, 3.31, fz - .07, fz + .07, '#6b4a2c'); bx(-hw, hw, 2.75, 2.89, -hd - .02, -hd + .12, '#6b4a2c');
  { const z0 = -hd - .15, z1 = fz + .3, zl = z1 - z0, ang = Math.atan2(3.3 - 2.85, zl), L = Math.hypot(zl, .45), zc = (z0 + z1) / 2;
    for (const [dy, w, c] of [[0, W + .8, '#8a929c'], [-.07, W + .6, '#b59463']]) { const g = new THREE.BoxGeometry(w, .06, L); g.rotateX(-ang); g.translate(cx, y0 + 3.11 + dy, cz + zc); P.push(paint(g, c)); }
    for (let i = -2; i <= 2; i++) { const r = new THREE.BoxGeometry(.05, .05, L); r.rotateX(-ang); r.translate(cx + i * 1.0, y0 + 3.16, cz + zc); P.push(paint(r, '#6c747e')); } }
  // back wall: wooden planks + pegboard panel with tools
  bx(-hw, hw, .1, 2.8, -hd - .02, -hd + .05, '#9a7a52'); for (let i = -4; i <= 4; i++) bx(i * .58 - .01, i * .58 + .01, .1, 2.8, -hd + .05, -hd + .06, '#7a5c3a');
  bx(-1.9, 1.9, 1.35, 2.3, -hd + .05, -hd + .1, '#c9b48a'); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) bx(-1.7 + i * .42 - .012, -1.7 + i * .42 + .012, 1.45 + j * .22, 1.45 + j * .22 + .024, -hd + .1, -hd + .105, '#6b563a');
  // hanging tools on the pegboard: hammer, wrench, hand saw, pliers, screwdriver
  const tz = -hd + .11;
  bx(-1.55, -1.5, 1.7, 2.18, tz, tz + .03, '#7a5634'); bx(-1.7, -1.34, 2.14, 2.26, tz, tz + .05, '#6c7380'); // hammer
  bx(-.95, -.9, 1.62, 2.2, tz, tz + .03, '#8a929c'); bx(-1.0, -.85, 2.14, 2.26, tz, tz + .04, '#8a929c'); bx(-1.0, -.85, 1.56, 1.66, tz, tz + .04, '#8a929c'); // wrench
  bx(-.3, .3, 1.7, 2.0, tz, tz + .02, '#aab2bb', 0, 0, 0); bx(-.3, .3, 2.0, 2.1, tz, tz + .04, '#7a5634'); // hand saw
  bx(.55, .6, 1.7, 2.1, tz, tz + .03, '#c0392b'); bx(.52, .63, 1.62, 1.72, tz, tz + .04, '#d8d8d8'); // screwdriver
  bx(1.05, 1.1, 1.78, 2.15, tz, tz + .03, '#2f5fa8'); bx(1.3, 1.35, 1.78, 2.15, tz, tz + .03, '#2f5fa8'); bx(1.03, 1.37, 2.12, 2.2, tz, tz + .04, '#6c7380'); // pliers
  // the bench: thick top, front apron, legs, lower shelf, two drawers
  const bz0 = -1.55, bz1 = -.62, bxA = -1.75, bxB = 1.75;
  bx(bxA, bxB, .92, 1.06, bz0, bz1, '#b38a55'); bx(bxA, bxB, 1.06, 1.075, bz0 + .02, bz1 - .02, '#c29a63'); // planked top
  for (let i = 1; i < 6; i++) bx(bxA + i * (bxB - bxA) / 6 - .008, bxA + i * (bxB - bxA) / 6 + .008, 1.06, 1.08, bz0 + .02, bz1 - .02, '#8a6a42');
  bx(bxA + .05, bxB - .05, .78, .92, bz1 - .1, bz1 - .04, '#8a6a42');
  for (const sx of [-1, 1]) for (const z of [bz0 + .12, bz1 - .12]) bx(sx * (bxB - .14) - .07, sx * (bxB - .14) + .07, 0, .92, z - .07, z + .07, '#7a5634');
  bx(bxA + .1, bxB - .1, .28, .34, bz0 + .1, bz1 - .1, '#8a6a42');
  for (const sx of [-.9, .0, .9]) { bx(sx - .38, sx + .38, .54, .78, bz1 - .06, bz1 - .01, '#8a6034'); bx(sx - .06, sx + .06, .64, .68, bz1 - .01, bz1 + .03, '#d4b86a'); }
  // vise on the left end (jaws + screw + handle)
  bx(-1.65, -1.2, 1.06, 1.28, bz1 - .52, bz1 - .08, '#4c5662'); bx(-1.55, -1.3, 1.28, 1.36, bz1 - .5, bz1 - .1, '#3a424c'); bx(-1.62, -1.23, 1.06, 1.34, bz1 - .03, bz1 + .07, '#5a6674');
  cy(-1.42, 1.18, 1.2, bz1 + .22, .02, .02, '#c8ccd2', 8, Math.PI / 2); cy(-1.42, 1.19, 1.19, bz1 + .32, .035, .035, '#c8ccd2', 10); bx(-1.55, -1.29, 1.18, 1.2, bz1 + .27, bz1 + .3, '#c8ccd2');
  // tools + parts on top: a pistol being fitted, ammo box, oil can, rag, mag
  bx(-.6, -.32, 1.08, 1.12, bz1 - .52, bz1 - .3, '#2b2d31'); bx(-.74, -.5, 1.08, 1.17, bz1 - .52, bz1 - .4, '#25272b'); bx(-.5, -.42, 1.0 + .08, 1.08 + .1, bz1 - .5, bz1 - .38, '#2b2d31'); // pistol silhouette
  bx(.15, .75, 1.07, 1.22, bz1 - .5, bz1 - .18, '#5a6a3a'); bx(.15, .75, 1.22, 1.25, bz1 - .5, bz1 - .18, '#4a5830'); // ammo box
  cy(1.05, 1.07, 1.28, bz1 - .3, .07, .07, '#c8553a', 12); cy(1.05, 1.28, 1.34, bz1 - .3, .03, .05, '#d8d8d8', 8); bx(1.05, 1.28, 1.3, 1.33, bz1 - .3, bz1 - .28, '#d8d8d8'); // oil can + spout
  bx(.9, 1.15, 1.07, 1.1, bz1 - .1, bz1 + .0, '#c83c3c', 0, 0, .25); // red rag
  bx(-.15, .0, 1.07, 1.22, bz1 - .45, bz1 - .3, '#3b3d42'); // spare magazine
  // anvil on a stump to the right of the bench (cartoon, smooth)
  cy(1.95, 0, .5, -.5, .3, .34, '#7a5634', 10); bx(1.65, 2.25, .5, .62, -.68, -.32, '#3b4048'); bx(1.75, 2.15, .62, .76, -.62, -.38, '#4a5058'); bx(1.9, 2.0, .76, .84, -.6, -.4, '#4a5058'); cy(2.28, .6, .72, -.5, .05, .14, '#4a5058', 8, 0, Math.PI / 2);
  // shelf crate + jerrycan beside the left post
  bx(-2.35, -1.95, 0, .4, -.5, -.1, '#a8794a'); bx(-2.35, -1.95, .4, .44, -.5, -.1, '#8a6034'); cy(-2.12, .44, .75, -.3, .11, .11, '#b5483a', 10);
  // lantern hanging from the front beam (warm glow box)
  cy(0, 2.5, 3.15, fz - .1, .008, .008, '#2b2d31', 4); bx(-.1, .1, 2.23, 2.53, fz - .2, fz, '#2b2d31'); 
  const geo = mergeGeometries(P); const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, emissive: '#241a10', emissiveIntensity: .55 })); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.noGrass = 1; G.add(mesh);
  { const g = new THREE.Mesh(new THREE.BoxGeometry(.14, .22, .14), new THREE.MeshBasicMaterial({ color: '#ffd98a' })); g.position.set(cx, y0 + 2.38, cz + fz - .1); G.add(g); }
  // sign on the front beam
  { const s = new THREE.Mesh(new THREE.PlaneGeometry(2.5, .62), new THREE.MeshStandardMaterial({ map: signTex(['WEAPON WORKBENCH', 'Upgrades · Keem Family Farm'], '#5b3a1e', '#ffe9b8', 512, 128), roughness: .8 })); s.position.set(cx, y0 + 2.85, cz + fz + .09); G.add(s); }
  // colliders: the bench (+ ends), the anvil stump and the crate; the lean-to itself stays open to walk in
  colB(cx + bxA - .05, cx + bxB + .05, cz + bz0 - .05, cz + bz1 + .05, 'workbench'); colB(cx + 1.62, cx + 2.28, cz - .72, cz - .28, 'anvil'); colB(cx - 2.38, cx - 1.92, cz - .52, cz - .08, 'crate');
  return { x: cx, z: cz, y: y0, group: G, useX: cx, useZ: cz + bz1 + .55, reach: 2.2 };
}

// ---------- the menu ----------
const CSS = `#wbPanel{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:96;width:min(720px,calc(100% - 16px));max-height:calc(100% - 12px);display:none;flex-direction:column;background:linear-gradient(#2a1e12f7,#1b140ef7);border:1px solid #f0c27a99;border-radius:14px;padding:8px 10px 10px;color:#fff;font:600 13px system-ui;box-shadow:0 8px 30px #000a;overscroll-behavior:contain}
#wbPanel *{box-sizing:border-box}
#wbPanel .hd{display:flex;align-items:center;gap:8px;min-height:36px}
#wbPanel .hd b{color:#ffcf7a;letter-spacing:.08em;font-size:14px;white-space:nowrap}
#wbPanel .hd .cash{margin-left:auto;background:#00000055;border:1px solid #7bd88f88;color:#9cf0b0;border-radius:999px;padding:5px 12px;font-weight:800}
#wbPanel .hd button{min-width:64px;min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid #ffffff55;background:#ffffff22;color:#fff;font:700 13px system-ui}
#wbPanel .bd{display:flex;gap:10px;margin-top:6px;min-height:0;flex:1}
#wbPanel .guns{width:150px;flex:none;overflow:auto;display:flex;flex-direction:column;gap:5px;max-height:calc(100vh - 90px)}
#wbPanel .guns button{min-height:42px;text-align:left;padding:6px 9px;border-radius:10px;border:1px solid #ffffff2e;background:#ffffff12;color:#fff;font:700 12.5px system-ui;display:flex;justify-content:space-between;align-items:center;gap:6px}
#wbPanel .guns button.on{background:#e9a33a33;border-color:#ffcf7a;box-shadow:0 0 0 1px #ffcf7a66 inset}
#wbPanel .guns button i{font-style:normal;font-size:11px;color:#9cf0b0;white-space:nowrap}
#wbPanel .main{flex:1;min-width:0;display:flex;flex-direction:column;overflow:auto;max-height:calc(100vh - 90px)}
#wbPanel .gn{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:0 2px 5px}
#wbPanel .gn span{font-size:11.5px;opacity:.75;font-weight:600}
#wbPanel .cards{display:grid;grid-template-columns:1fr 1fr;gap:7px}
#wbPanel .card{background:#ffffff12;border:1px solid #ffffff2e;border-radius:12px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;min-width:0}
#wbPanel .card.max{border-color:#7bd88f99;background:#7bd88f18}
#wbPanel .card .t{display:flex;justify-content:space-between;align-items:center;gap:6px}
#wbPanel .card .t b{font-size:13px}
#wbPanel .pips{letter-spacing:2px;color:#ffcf7a;font-size:12px;white-space:nowrap}
#wbPanel .card .st{font-size:12px;opacity:.92}
#wbPanel .card .st u{text-decoration:none;color:#9cf0b0;font-weight:800}
#wbPanel .card .nt{font-size:11px;opacity:.6;min-height:13px}
#wbPanel .card button{min-height:38px;border-radius:10px;border:1px solid #7bd88f;background:linear-gradient(#3fdc7a,#1fb85a);color:#06240f;font:800 13px system-ui;margin-top:2px}
#wbPanel .card button:disabled{background:#ffffff14;border-color:#ffffff33;color:#ffffff88}
#wbPanel .msg{padding:14px 6px;opacity:.85;line-height:1.4}
@media (max-height:480px){#wbPanel{padding:6px 8px 8px;font-size:12px}#wbPanel .hd{min-height:32px}#wbPanel .hd button{min-height:40px}#wbPanel .guns{width:128px;max-height:calc(100vh - 70px)}#wbPanel .main{max-height:calc(100vh - 70px)}#wbPanel .guns button{min-height:40px;font-size:12px}#wbPanel .card{padding:5px 8px}#wbPanel .card .nt{display:none}#wbPanel .card button{min-height:40px}}
@media (max-width:560px) and (orientation:portrait){#wbPanel .bd{flex-direction:column}#wbPanel .guns{width:auto;flex-direction:row;overflow-x:auto;max-height:none}#wbPanel .guns button{min-width:120px}#wbPanel .cards{grid-template-columns:1fr}}`;

export function createWorkbenchUI({ bag, toast, save, sv }) {
  let panel = null, sel = null, open = false;
  const onKey = (e) => { if (open && (e.key === 'Escape' || e.key === 'Esc')) { e.preventDefault(); e.stopPropagation(); close(); } };
  const S = () => { try { return sv(); } catch (e) { return null; } };
  const carried = () => Object.keys(bag.items || {}).filter(id => WEAPONS[id] && WEAPONS[id].type === 'gun' && bag.count(id) > 0);
  function ensure() {
    if (panel) return;
    if (!document.getElementById('wbCss')) { const st = document.createElement('style'); st.id = 'wbCss'; st.textContent = CSS; document.head.appendChild(st); }
    panel = document.createElement('div'); panel.id = 'wbPanel';
    for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'click']) panel.addEventListener(ev, e => e.stopPropagation());
    panel.addEventListener('click', onClick); (document.getElementById('stage') && document.getElementById('stage').parentNode || document.body).appendChild(panel);
  }
  function onClick(ev) {
    const b = ev.target.closest('button[data-a]'); if (!b || b.disabled) return; const a = b.getAttribute('data-a');
    if (a === 'x') return close();
    if (a === 'g') { sel = b.getAttribute('data-id'); return render(); }
    if (a === 'b') return buy(b.getAttribute('data-id'), b.getAttribute('data-k'));
  }
  function buy(id, key) {
    const sv0 = S(); if (!sv0 || !WEAPONS[id] || !WB[key] || !wbCan(id, key)) return;
    const lvl = wbLevel(sv0, id, key); if (lvl >= wbMax(key)) return;
    const price = wbPrice(id, key, lvl); if (bag.count('cash') < price) { toast('Not enough cash'); return render(); }
    bag.remove('cash', price); sv0.up = sv0.up || {}; const u = sv0.up[id] = sv0.up[id] || {}; u[key] = lvl + 1;
    try { save(); } catch (e) { /* save */ }
    try { window.__atqWbRefresh && window.__atqWbRefresh(); } catch (e) { /* remount held gun */ }
    toast(`${WB[key].name} ${'I'.repeat(lvl + 1)} fitted to ${WEAPONS[id].name} · -$${price}`); render();
  }
  function render() {
    if (!panel) return; const sv0 = S(); const cash = bag.count('cash');
    const guns = sv0 ? wbOwnedGuns(sv0, carried()) : [];
    if (!sel || !guns.includes(sel)) { const cur = sv0 && sv0.cur; sel = guns.includes(cur) ? cur : guns[0] || null; }
    const head = `<div class="hd"><b>🔧 WEAPON WORKBENCH</b><span class="cash">$${cash}</span><button data-a="x">Close</button></div>`;
    if (!guns.length) { panel.innerHTML = head + '<div class="msg">You have no guns to upgrade yet. Find or buy a gun (9mm pistol, shotgun, rifle…) and bring it back here. Upgrades stay on the gun, in Story Mode too.</div>'; return; }
    const w = WEAPONS[sel]; const keys = wbKeysFor(sel);
    const gl = guns.map(id => { const n = WB_KEYS.reduce((s, k) => s + wbLevel(sv0, id, k), 0); return `<button data-a="g" data-id="${id}" class="${id === sel ? 'on' : ''}"><span>${esc(WEAPONS[id].name)}</span>${n ? `<i>★${n}</i>` : ''}</button>`; }).join('');
    const cards = keys.map(k => { const lvl = wbLevel(sv0, sel, k), mx = wbMax(k), full = lvl >= mx; const [now, next] = wbNowNext(sel, k, lvl); const price = full ? 0 : wbPrice(sel, k, lvl);
      const pips = Array.from({ length: mx }, (_, i) => (i < lvl ? '●' : '○')).join('');
      return `<div class="card ${full ? 'max' : ''}"><div class="t"><b>${WB[k].icon} ${WB[k].name}</b><span class="pips">${pips}</span></div><div class="st">${full ? `<u>${esc(now)}</u> · MAX` : `${esc(now)} → <u>${esc(next)}</u>`}</div><div class="nt">${k === 'ws' ? `Shot sound -70% · zombies hear ${SIL_NOISE} m, not 46 m` : (full ? 'Fully upgraded' : (lvl ? 'Tier ' + (lvl + 1) + ' of ' + mx : 'Tier 1 of ' + mx))}</div>${full ? '<button disabled>Fitted</button>' : `<button data-a="b" data-id="${sel}" data-k="${k}" ${cash < price ? 'disabled' : ''}>${cash < price ? 'Need $' + price : 'Buy · $' + price}</button>`}</div>`; }).join('');
    panel.innerHTML = head + `<div class="bd"><div class="guns">${gl}</div><div class="main"><div class="gn"><b>${esc(w.name)}</b><span>Mag ${w.mag} · ${w.dmg}${w.pellets ? '×' + w.pellets : ''} dmg · reload ${w.reload}s (base)</span></div><div class="cards">${cards}</div></div></div>`;
  }
  function openUI() { ensure(); open = true; panel.style.display = 'flex'; document.addEventListener('keydown', onKey, true); render(); }
  function close() { open = false; document.removeEventListener('keydown', onKey, true); if (panel) panel.style.display = 'none'; }
  return { open: openUI, close, isOpen: () => open, render, buy, dispose() { close(); try { panel && panel.remove(); } catch (e) { /* p */ } panel = null; } };
}
