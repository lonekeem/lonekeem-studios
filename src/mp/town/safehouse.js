// AQG-89 Safehouse: claim ONE house in Quiet Falls (Riverside, Maine), board up its windows and doors, keep a storage chest,
// and sleep through the night in its bed. Saved locally (SH_KEY) and in the cloud profile save (merged like Weekly Challenges).
// Multiplayer: your safehouse id + board state ride along in the 2 s net hello (no extra traffic). Everyone sees everyone's
// boards. A house owned by another player in the lobby shows "Taken"; if you own the same house too (claimed separately),
// you share it: both can use it, boards are the best of both, repairs apply for both, and each keeps their OWN chest.
// Zombie break-ins (an unboarded window of an occupied safehouse) are decided by the zombie host, like every other zombie move.
import * as THREE from 'three';
import { ITEMS } from './loot.js';
import { addSeat } from './rest.js';

import { SH_KEY, mergeSafehouse } from './safehouseCore.js';
export { SH_KEY, mergeSafehouse };
const LEGACY = 'atq.town.safe';
const COST = { win: { wood: 2, cash: 25 }, door: { wood: 3, cash: 40 }, fixWin: { wood: 1, cash: 10 }, fixDoor: { wood: 1, cash: 15 } };
const NO_STORE = new Set(['cash', 'fists']);
const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
const fresh = (id = null) => ({ v: 1, id, boards: {}, doors: {}, chest: {}, at: 0 });
/** Read this device's safehouse (migrates the old v1.9.66 "safe house" id). */
export function readSafehouse() {
  let d = rd(SH_KEY);
  if (!d || typeof d !== 'object') { d = fresh(); const old = rd(LEGACY); if (typeof old === 'string' && old) d.id = old; }
  d.boards = d.boards || {}; d.doors = d.doors || {}; d.chest = d.chest || {};
  return d;
}
export function writeSafehouse(d) { d.at = Date.now(); wr(SH_KEY, d); if (d.id) wr(LEGACY, d.id); else { try { localStorage.removeItem(LEGACY); } catch (e) { /* ignore */ } } }

export function attachSafehouse(o) {
  const { scene, W, col, me, bag, toast, aud, net, DN, insideB, remotes, save, isHost, myName, getRest, healFull, getZ } = o;
  let d = readSafehouse();
  const houses = () => W.buildings.filter(b => b.kind === 'house' && b.cfg && b.cfg.id);
  const byId = id => W.buildings.find(b => b.cfg && b.cfg.id === id && b.kind === 'house') || null;
  if (d.id && !byId(d.id)) { d = fresh(); }
  const doorsOf = (bd) => (W.doors || []).filter(D => D.bid === bd.cfg.id && Math.min(Math.abs(D.x - bd.rect.x0), Math.abs(D.x - bd.rect.x1), Math.abs(D.z - bd.rect.z0), Math.abs(D.z - bd.rect.z1)) < .4); // outside doorways only (not bedroom doors)
  const center = bd => ({ x: (bd.rect.x0 + bd.rect.x1) / 2, z: (bd.rect.z0 + bd.rect.z1) / 2 });
  const inRect = (bd, x, z, m = 0) => x > bd.rect.x0 + m && x < bd.rect.x1 - m && z > bd.rect.z0 + m && z < bd.rect.z1 - m;

  // ---------- who owns what in this lobby ----------
  const peerSafes = () => { const out = []; if (!net || !net.peers) return out; for (const [id, p] of net.peers) { const s = p && p.safe; if (s && s.id) out.push({ pid: id, name: p.name || 'Survivor', s }); } try { const ex = window.__atqShPreviewPeers; if (Array.isArray(ex)) out.push(...ex); } catch (e) { /* proof hook */ } return out; };
  const ownersOf = (hid) => { const L = []; if (d.id === hid) L.push({ me: true, name: myName(), s: pack() }); for (const q of peerSafes()) if (q.s.id === hid) L.push(q); return L; };
  const ownedByAnyone = (hid) => ownersOf(hid).length > 0;
  const takenBy = (hid) => { if (d.id === hid) return null; const q = peerSafes().find(q => q.s.id === hid); return q ? q.name : null; };
  // union board state: best hp per window, a door is barred if any owner barred it (bar toggles are mirrored between co-owners)
  function unionOf(hid) {
    const U = { b: {}, d: {} };
    for (const ow of ownersOf(hid)) { const s = ow.s; for (const k in (s.b || {})) U.b[k] = Math.max(U.b[k] || 0, s.b[k]); for (const k in (s.d || {})) { const v = s.d[k]; const cur = U.d[k] || [0, 0]; U.d[k] = [Math.max(cur[0], v[0] || 0), cur[1] || (v[1] ? 1 : 0)]; } }
    return U;
  }
  function pack() { const b = {}, dd = {}; for (const k in d.boards) b[k] = Math.round(d.boards[k]); for (const k in d.doors) dd[k] = [Math.round(d.doors[k].hp || 0), d.doors[k].barred ? 1 : 0]; return { id: d.id, b, d: dd }; }
  const publish = () => { if (net && net.me) net.me.safe = d.id ? pack() : null; };
  let saveT = 0; const persist = (now) => { publish(); if (now) { writeSafehouse(d); saveT = 0; } else saveT = 1.5; };
  publish();
  const coOwned = () => !!(d.id && peerSafes().some(q => q.s.id === d.id));
  const mirror = (e) => { if (coOwned()) try { net.evt(Object.assign({ t: 'shs', h: d.id }, e)); } catch (x) { /* net */ } };

  // ---------- meshes ----------
  const plankM = new THREE.MeshStandardMaterial({ color: '#9a7046', roughness: .92 });
  const plankDark = new THREE.MeshStandardMaterial({ color: '#7d5a37', roughness: .95 });
  const nailM = new THREE.MeshStandardMaterial({ color: '#4a4a4a', roughness: .5, metalness: .6 });
  const plankG = new THREE.BoxGeometry(1, .2, .055);
  const nailG = new THREE.BoxGeometry(.035, .035, .03);
  const vis = new Map(); // hid -> { g, sig, cols: [] }
  function boardWin(g, w, hp) {
    const gw = new THREE.Group(); const ext = .12; gw.position.set(w.x + w.nx * (w.T / 2 + ext), 0, w.z + w.nz * (w.T / 2 + ext)); gw.rotation.y = Math.atan2(w.nx, w.nz); g.add(gw);
    const L = w.w + .32, h = w.y1 - w.y0; const rows = hp > 55 ? [[.18, .07], [.5, -.05], [.82, .09]] : [[.22, .1], [.74, -.12]];
    rows.forEach(([f, r], i) => { const m = new THREE.Mesh(plankG, i % 2 ? plankDark : plankM); m.scale.set(L, 1, 1); m.position.set(0, w.y0 + h * f, i * .012); m.rotation.z = r; m.castShadow = true; gw.add(m);
      for (const sx of [-1, 1]) { const n = new THREE.Mesh(nailG, nailM); n.position.set(sx * (L / 2 - .09) * Math.cos(r), w.y0 + h * f + sx * (L / 2 - .09) * Math.sin(r), .035 + i * .012); gw.add(n); } });
    if (hp > 55) { const m = new THREE.Mesh(plankG, plankM); m.scale.set(Math.hypot(w.w, h) * .95, 1, 1); m.position.set(0, w.y0 + h / 2, .05); m.rotation.z = Math.atan2(h, w.w) * (w.k.length % 2 ? 1 : -1); gw.add(m); }
  }
  function boardDoor(g, D, hp) {
    const gd = new THREE.Group(); gd.position.set(D.x, 0, D.z); gd.rotation.y = D.ang || 0; g.add(gd); const L = (D.ww || 1.05) + .34;
    for (const [y, r] of (hp > 50 ? [[.35, .08], [.85, -.06], [1.35, .07], [1.85, -.05]] : [[.5, .1], [1.5, -.08]])) for (const zz of [.17, -.17]) { const m = new THREE.Mesh(plankG, zz > 0 ? plankM : plankDark); m.scale.set(L, 1.15, 1.4); m.position.set(0, y, zz); m.rotation.z = r; m.castShadow = true; gd.add(m); }
  }
  function doorCollider(D) { const ax = Math.abs(Math.cos(D.ang || 0)) > .5; const hw = ((D.ww || 1.05) + .3) / 2; const r = ax ? [D.x - hw, D.x + hw, D.z - .22, D.z + .22] : [D.x - .22, D.x + .22, D.z - hw, D.z + hw]; const c = col.add(r[0], r[1], r[2], r[3], 'shdoor', false); c.active = true; return c; }
  function signMesh(names) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
    g.fillStyle = '#2f5d3a'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#e8dcc0'; g.lineWidth = 12; g.strokeRect(10, 10, 492, 236);
    g.fillStyle = '#e8dcc0'; g.beginPath(); g.moveTo(40, 120); g.lineTo(100, 60); g.lineTo(160, 120); g.lineTo(146, 120); g.lineTo(146, 186); g.lineTo(54, 186); g.lineTo(54, 120); g.closePath(); g.fill();
    g.fillStyle = '#2f5d3a'; g.fillRect(88, 140, 24, 46);
    g.fillStyle = '#e8dcc0'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = 'bold 76px system-ui,sans-serif'; g.fillText('SAFE', 186, 92);
    let n = names.join(' & '); if (n.length > 14) n = n.slice(0, 13) + '…'; let fs = 44; g.font = `700 ${fs}px system-ui,sans-serif`; while (fs > 22 && g.measureText(n).width > 304) { fs -= 2; g.font = `700 ${fs}px system-ui,sans-serif`; }
    g.fillStyle = '#ffd34d'; g.fillText(n, 186, 172);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const face = new THREE.MeshStandardMaterial({ map: t, roughness: .8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35 }); // readable at night too
    // v1.9.172: a plaque mounted on the wall right above the front door (it used to float 1.6 m out and 1.3 m to the side, on no post — the post line was commented out by accident — and read as the neighbour's sign)
    const grp = new THREE.Group(); const board = new THREE.Mesh(new THREE.BoxGeometry(1.2, .6, .05), [plankM, plankM, plankM, plankM, face, face]); grp.add(board); return grp;
  }
  function rebuild(hid) {
    let V = vis.get(hid); const owners = ownersOf(hid); const U = owners.length ? unionOf(hid) : null;
    const sig = owners.length ? JSON.stringify([U, owners.map(o => o.name)]) : '';
    if (V && V.sig === sig) return; if (V) { scene.remove(V.g); for (const c of V.cols) c.active = false; vis.delete(hid); }
    if (!owners.length) return; const bd = byId(hid); if (!bd) return;
    const g = new THREE.Group(); g.name = 'safehouse:' + hid; const cols = [];
    for (const w of bd.wins || []) { const hp = U.b[w.k] || 0; if (hp > 0) boardWin(g, w, hp); }
    for (const D of doorsOf(bd)) { const v = U.d[D.id]; if (v && v[1] && v[0] > 0) { boardDoor(g, D, v[0]); cols.push(doorCollider(D)); } }
    // sign by the front door, facing the street
    const fd = doorsOf(bd).find(D => /:front$/.test(D.id)) || doorsOf(bd)[0]; if (fd) { const c = center(bd); const th = fd.ang || 0; let nx = Math.sin(th), nz = Math.cos(th); if (nx * (fd.x - c.x) + nz * (fd.z - c.z) < 0) { nx = -nx; nz = -nz; } /* wall's outward normal */
      const s = signMesh(owners.map(o => o.name)); s.scale.setScalar(.85); s.position.set(fd.x + nx * .17, 2.5, fd.z + nz * .17); s.rotation.y = Math.atan2(nx, nz); g.add(s); }
    scene.add(g); vis.set(hid, { g, sig, cols });
  }
  // chest + bed inside MY safehouse (a co-owner gets their own chest mesh at the same spot: each opens their own)
  let chest = null, bedSeat = null, bedMesh = null;
  const chestM = new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: .8 }), bandM = new THREE.MeshStandardMaterial({ color: '#3b3b3e', roughness: .45, metalness: .7 }), latchM = new THREE.MeshStandardMaterial({ color: '#d4a93a', roughness: .35, metalness: .8 });
  function makeChest() { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(.95, .5, .55), chestM); body.position.y = .27; g.add(body); const lid = new THREE.Group(); lid.position.set(0, .52, -.275); g.add(lid); const top = new THREE.Mesh(new THREE.BoxGeometry(.97, .14, .57), chestM); top.position.set(0, .07, .285); lid.add(top);
    for (const x of [-.32, .32]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.07, .53, .57), bandM); b.position.set(x, .27, 0); g.add(b); const b2 = new THREE.Mesh(new THREE.BoxGeometry(.07, .15, .59), bandM); b2.position.set(x, .07, .285); lid.add(b2); }
    const latch = new THREE.Mesh(new THREE.BoxGeometry(.12, .14, .04), latchM); latch.position.set(0, .45, .29); g.add(latch); g.userData.lid = lid; g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; }
  function freeIn(bd, prefer) { const c = center(bd); const tries = prefer ? [prefer] : []; for (let k = 0; k < 40; k++) { const a = k * 2.39, r = .4 + k * .09; tries.push([c.x + Math.cos(a) * r, c.z + Math.sin(a) * r]); } for (const [x, z] of tries) if (inRect(bd, x, z, .9) && !col.hit(x, z, .62)) return [x, z]; return [c.x, c.z]; }
  function placeInterior() {
    if (chest) { scene.remove(chest.g); chest.col.active = false; chest = null; }
    if (bedMesh) { scene.remove(bedMesh); bedMesh = null; }
    bedSeat = null; if (!d.id) return; const bd = byId(d.id); if (!bd) return;
    // bed: the house's own bed if it has one, else a simple one by the back wall
    bedSeat = (W.seats || []).find(s => s.kind === 'bed' && String(s.id).startsWith(bd.cfg.id + ':')) || (W.seats || []).find(s => s.kind === 'bed' && s.shOf === bd.cfg.id) || null;
    if (!bedSeat) { const [bx, bz] = freeIn(bd, null); const g = new THREE.Group(); const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, .32, 2.0), plankDark); frame.position.y = .16; g.add(frame); const mat = new THREE.Mesh(new THREE.BoxGeometry(1.0, .16, 1.9), new THREE.MeshStandardMaterial({ color: '#e9e4d6', roughness: .9 })); mat.position.y = .4; g.add(mat); const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.04, .06, 1.2), new THREE.MeshStandardMaterial({ color: '#3f6b8a', roughness: .9 })); blanket.position.set(0, .5, .32); g.add(blanket); const pil = new THREE.Mesh(new THREE.BoxGeometry(.7, .12, .32), new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: .9 })); pil.position.set(0, .52, -.72); g.add(pil); g.position.set(bx, 0, bz); scene.add(g); bedMesh = g;
      bedSeat = addSeat(W, { id: bd.cfg.id + ':shbed', shOf: bd.cfg.id, kind: 'bed', x: bx, z: bz, ry: 0, sleepRy: Math.PI, pillow: { x: bx, z: bz - .72 }, slots: 1, lieY: .5, reach: 1.7, b: bd.cfg.id }); }
    const [cx, cz] = freeIn(bd, null); const g = makeChest(); g.position.set(cx, 0, cz); { const c = center(bd); g.rotation.y = Math.atan2(c.x - cx, c.z - cz) || 0; } scene.add(g);
    const cc = col.add(cx - .45, cx + .45, cz - .45, cz + .45, 'shchest', true); cc.active = true; chest = { g, x: cx, z: cz, col: cc, open: 0 };
  }

  // ---------- costs ----------
  function pay(c, what) { if (bag.count('wood') >= c.wood) { bag.remove('wood', c.wood); save(); return `${c.wood} wood`; } if (bag.count('cash') >= c.cash) { bag.remove('cash', c.cash); save(); return '$' + c.cash; } toast(`${what} needs ${c.wood} wood planks or $${c.cash}`, 2.4); return null; }
  const costTxt = c => bag.count('wood') >= c.wood ? `${c.wood} wood` : `$${c.cash}`;
  const sfx = (n, x, z) => { try { aud.play && aud.play(n, { vol: .7, pos: { x, y: 1, z } }); } catch (e) { /* sfx */ } };

  // ---------- claim ----------
  function claim(bd) {
    const had = d.id; const keepChest = d.chest || {};
    d = fresh(bd.cfg.id); d.chest = keepChest; persist(true); placeInterior(); if (had) rebuild(had); rebuild(d.id);
    try { o.onClaim && o.onClaim(d.id); } catch (e) { /* activities */ }
    toast(had ? 'Moved your safehouse here. Your chest came with you.' : 'Safehouse claimed! Board up the windows, then store your gear in the chest.', 3.2);
    sfx('coins', center(bd).x, center(bd).z);
  }
  // ---------- interaction prompts (yellow hand) ----------
  function acts(px, pz) {
    const L = []; if (me.drv || me.ride || me.rest) return L;
    const here = insideB(px, pz); const hb = here && here.kind === 'house' ? byId(here.cfg && here.cfg.id) : null;
    // claim at the front door (outside) or anywhere inside a house
    let cand = hb; if (!cand) for (const D of W.doors || []) { if (Math.hypot(D.x - px, D.z - pz) > 2.4) continue; const b = byId(D.bid); if (b) { cand = b; break; } }
    if (cand && cand.cfg.id !== d.id) { const who = takenBy(cand.cfg.id); if (who) L.push({ label: `Taken · ${who}'s safehouse`, d: .06, run: () => toast(`This is ${who}'s safehouse. Pick another house.`, 2.4) }); else L.push({ label: d.id ? 'Move my safehouse here' : 'Claim as my safehouse', d: d.id ? 2.8 : .05, alt: d.id ? 1 : 0, dur: d.id ? 1.2 : .8, run: () => claim(cand) }); }
    const hid = d.id; const bd = hid && byId(hid); if (!bd) return L;
    const near = Math.hypot(center(bd).x - px, center(bd).z - pz) < Math.max(bd.rect.x1 - bd.rect.x0, bd.rect.z1 - bd.rect.z0) / 2 + 4; if (!near) return L;
    const U = unionOf(hid);
    for (const w of bd.wins || []) { const dd = Math.min(Math.hypot(w.x + w.nx * .6 - px, w.z + w.nz * .6 - pz), Math.hypot(w.x - w.nx * .6 - px, w.z - w.nz * .6 - pz)); if (dd > 1.6) continue; const hp = U.b[w.k] || 0;
      if (hp <= 0) L.push({ label: `Board up window (${costTxt(COST.win)})`, d: dd + .1, dur: 1.4, run: () => { const p = pay(COST.win, 'Boarding a window'); if (!p) return; d.boards[w.k] = 100; persist(true); mirror({ k: w.k, hp: 100 }); rebuild(hid); sfx('chop', w.x, w.z); toast('Window boarded up (' + p + ')', 1.6); } });
      else if (hp < 99) L.push({ label: `Repair window boards ${Math.round(hp)}% (${costTxt(COST.fixWin)})`, d: dd + .1, dur: 1.1, run: () => { const p = pay(COST.fixWin, 'Repairing boards'); if (!p) return; d.boards[w.k] = 100; persist(true); mirror({ k: w.k, hp: 100 }); rebuild(hid); sfx('chop', w.x, w.z); toast('Boards repaired', 1.4); } }); }
    for (const D of doorsOf(bd)) { const dd = Math.hypot(D.x - px, D.z - pz); if (dd > 2.0) continue; const v = U.d[D.id]; const mine = d.doors[D.id] || (d.doors[D.id] = { hp: 0, barred: false });
      if (!v || v[0] <= 0) { if (Math.hypot(D.x - me.x, D.z - me.z) > .5) L.push({ label: `Board up doorway (${costTxt(COST.door)})`, d: dd + .2, dur: 1.6, run: () => { if (Math.hypot(D.x - me.x, D.z - me.z) < .5) { toast('Step out of the doorway first'); return; } const p = pay(COST.door, 'Boarding the doorway'); if (!p) return; mine.hp = 100; mine.barred = true; persist(true); mirror({ door: D.id, hp: 100, bar: 1 }); rebuild(hid); sfx('chop', D.x, D.z); toast('Doorway boarded. Tap again to unbar it when you leave.', 2.6); } }); }
      else { if (v[1]) L.push({ label: 'Unbar door', d: dd + .2, dur: .5, run: () => { mine.hp = Math.max(mine.hp, v[0]); mine.barred = false; persist(true); mirror({ door: D.id, bar: 0 }); rebuild(hid); } });
        else L.push({ label: 'Bar door', d: dd + .2, dur: .5, run: () => { if (Math.hypot(D.x - me.x, D.z - me.z) < .5) { toast('Step out of the doorway first'); return; } mine.hp = Math.max(mine.hp, v[0]); mine.barred = true; persist(true); mirror({ door: D.id, bar: 1 }); rebuild(hid); } });
        if (v[0] < 99) L.push({ label: `Repair door boards ${Math.round(v[0])}% (${costTxt(COST.fixDoor)})`, d: dd + .3, alt: 1, dur: 1.1, run: () => { const p = pay(COST.fixDoor, 'Repairing boards'); if (!p) return; mine.hp = 100; persist(true); mirror({ door: D.id, hp: 100 }); rebuild(hid); toast('Door boards repaired', 1.4); } }); } }
    if (chest) { const dd = Math.hypot(chest.x - px, chest.z - pz); if (dd < 1.7) L.push({ label: 'Open storage chest', d: dd, run: () => openChest() }); }
    return L;
  }

  // ---------- storage chest UI ----------
  let panel = null;
  const css = document.createElement('style'); css.textContent = `#shChest{position:fixed;inset:0;z-index:96;display:none;align-items:center;justify-content:center;background:rgba(3,8,5,.72);padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));font:13px system-ui;color:#eef}
#shChest.on{display:flex}#shChest .shp{width:min(700px,96vw);max-height:100%;display:flex;flex-direction:column;background:rgba(14,24,18,.97);border:1px solid #3d6b49;border-radius:12px;padding:8px 12px}
#shChest .shh{display:flex;align-items:center;gap:10px;margin-bottom:6px}#shChest h3{margin:0;font-size:15px;letter-spacing:.06em;color:#9be3a8;flex:1}#shChest .shx{background:#2b3d31;color:#fff;border:1px solid #4d7a5a;border-radius:8px;padding:6px 14px;font:600 13px system-ui}
#shChest .shc{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:0;flex:1}#shChest .shcol{display:flex;flex-direction:column;min-height:0;background:rgba(0,0,0,.25);border-radius:9px;padding:6px}
#shChest .shcol h4{margin:0 0 4px;font-size:11px;letter-spacing:.12em;opacity:.8}#shChest .shl{overflow-y:auto;-webkit-overflow-scrolling:touch;min-height:0;flex:1;max-height:58vh}
#shChest .shr{display:flex;align-items:center;gap:6px;padding:4px 4px;border-bottom:1px solid #ffffff12}#shChest .shr span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#shChest .shr button{background:#355c40;color:#fff;border:0;border-radius:7px;padding:5px 9px;font:600 12px system-ui;min-width:44px}#shChest .shr button.all{background:#27412e}#shChest .she{opacity:.6;padding:8px 4px;font-size:12px}`;
  document.head.appendChild(css);
  const isWeapon = id => !!(ITEMS[id] && (ITEMS[id].gun || ITEMS[id].melee));
  function moveToChest(id, n) { n = Math.min(n, bag.count(id)); if (n <= 0) return; if (isWeapon(id) && bag.pref === id) { bag.pref = 'fists'; try { o.onUnequip && o.onUnequip(); } catch (e) { /* bar */ } } bag.remove(id, n); d.chest[id] = (d.chest[id] || 0) + n; persist(true); save(); try { o.onBag && o.onBag(); } catch (e) { /* bar */ } }
  function takeFromChest(id, n) { n = Math.min(n, d.chest[id] || 0); if (n <= 0) return; let got = 0; if (isWeapon(id)) got = bag.give(id, n); else got = bag.add(id, n); if (!got) { toast('Your bag is full', 1.6); return; } d.chest[id] -= got; if (d.chest[id] <= 0) delete d.chest[id]; persist(true); save(); try { o.onBag && o.onBag(); } catch (e) { /* bar */ } if (got < n) toast('Your bag is full', 1.6); }
  function row(id, n, side) { const it = ITEMS[id] || { n: id, ic: '•' }; const r = document.createElement('div'); r.className = 'shr'; const s = document.createElement('span'); s.textContent = `${it.ic || '•'} ${it.n} ×${n}`; r.append(s);
    const b1 = document.createElement('button'); b1.textContent = side === 'bag' ? 'Store' : 'Take'; b1.onclick = (e) => { e.stopPropagation(); side === 'bag' ? moveToChest(id, 1) : takeFromChest(id, 1); render(); }; r.append(b1);
    if (n > 1) { const b2 = document.createElement('button'); b2.className = 'all'; b2.textContent = 'All'; b2.onclick = (e) => { e.stopPropagation(); side === 'bag' ? moveToChest(id, n) : takeFromChest(id, n); render(); }; r.append(b2); } return r; }
  function render() { if (!panel) return; const L1 = panel.querySelector('.bagL'), L2 = panel.querySelector('.chL'); L1.innerHTML = ''; L2.innerHTML = '';
    const ord = (a, b) => (ITEMS[a] && ITEMS[a].cat || '').localeCompare(ITEMS[b] && ITEMS[b].cat || '') || a.localeCompare(b);
    const bi = Object.keys(bag.items).filter(k => !NO_STORE.has(k) && bag.count(k) > 0).sort(ord); for (const k of bi) L1.append(row(k, bag.count(k), 'bag')); if (!bi.length) { const e = document.createElement('div'); e.className = 'she'; e.textContent = 'Nothing to store.'; L1.append(e); }
    const ci = Object.keys(d.chest).filter(k => d.chest[k] > 0).sort(ord); for (const k of ci) L2.append(row(k, d.chest[k], 'chest')); if (!ci.length) { const e = document.createElement('div'); e.className = 'she'; e.textContent = 'Empty. Store guns, ammo, meds, venison, wood… It stays here between visits and is saved to your account.'; L2.append(e); }
    panel.querySelector('.shw').textContent = `Bag ${bag.weight.toFixed(0)}/${bag.cap}kg`; }
  function openChest() { if (!panel) { panel = document.createElement('div'); panel.id = 'shChest'; panel.innerHTML = '<div class="shp"><div class="shh"><h3>🏠 SAFEHOUSE CHEST</h3><span class="shw"></span><button class="shx" type="button">Close</button></div><div class="shc"><div class="shcol"><h4>YOUR BAG</h4><div class="shl bagL"></div></div><div class="shcol"><h4>CHEST (only you can open it)</h4><div class="shl chL"></div></div></div></div>'; panel.querySelector('.shx').onclick = (e) => { e.stopPropagation(); closeChest(); }; panel.addEventListener('pointerdown', e => e.stopPropagation()); panel.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); document.body.appendChild(panel); }
    panel.classList.add('on'); if (chest) chest.open = 1; render(); sfx('door', chest ? chest.x : me.x, chest ? chest.z : me.z); }
  function closeChest() { if (panel) panel.classList.remove('on'); if (chest) chest.open = 0; }
  const chestOpen = () => !!(panel && panel.classList.contains('on'));
  // weapons you stored stay in the chest: the story/Survival save still owns them, so the town loadout must not hand out a second copy
  function dedupeWeapons() { for (const id of Object.keys(d.chest)) if (isWeapon(id) && bag.count(id) > 0) { bag.remove(id, bag.count(id)); if (bag.pref === id) bag.pref = 'fists'; } }

  // ---------- multiplayer: co-owner mirroring + break-in notices ----------
  function onEvt(e) {
    if (!e) return false;
    if (e.t === 'shs') { if (!d.id || e.h !== d.id) return true; if (e.k) d.boards[e.k] = Math.max(d.boards[e.k] || 0, +e.hp || 0); if (e.door) { const m = d.doors[e.door] || (d.doors[e.door] = { hp: 0, barred: false }); if (e.hp != null) m.hp = Math.max(m.hp, +e.hp || 0); if (e.bar != null) { m.barred = !!e.bar; if (m.barred && m.hp <= 0) m.hp = 100; } } persist(true); rebuild(d.id); return true; }
    if (e.t === 'shbr') { if (d.id && e.h === d.id) toast('A zombie climbed in through a window!', 2.4); return true; }
    return false;
  }

  // ---------- zombies: siege, board damage, break-ins ----------
  let occ = []; // occupied owned houses: [{ bd, U }]
  function occupied() { const out = []; const ids = new Set(); if (d.id) ids.add(d.id); for (const q of peerSafes()) ids.add(q.s.id); const pts = [[me.x, me.z]]; if (remotes) for (const r of remotes.values()) if (r.av) pts.push([r.x, r.z]); for (const id of ids) { const bd = byId(id); if (!bd) continue; if (pts.some(p => inRect(bd, p[0], p[1], .15))) out.push({ bd, U: unionOf(id) }); } return out; }
  /** Called by zombies.js for chasing zombies: walk to a doorway or window of the safehouse the target is hiding in. */
  function siege(z, near, x, zz) {
    if (!occ.length || !near) return null;
    for (const h of occ) { const bd = h.bd; if (!inRect(bd, near.x, near.z, .15) || inRect(bd, x, zz, -.2)) continue; if (Math.hypot(center(bd).x - x, center(bd).z - zz) > 30) continue;
      let open = null, od = 1e9, best = null, bdist = 1e9;
      for (const D of doorsOf(bd)) { const closed = D.installed && D.state !== 'open' && D.state !== 'broken'; if (closed) continue; const v = h.U.d[D.id]; const dd = Math.hypot(D.x - x, D.z - zz); const barred = v && v[1] && v[0] > 0;
        if (!barred) { if (dd < od) { od = dd; open = [D.x, D.z]; } } else if (dd < bdist) { const c = center(bd), ox = D.x - c.x, oz = D.z - c.z, L = Math.hypot(ox, oz) || 1; best = [D.x + ox / L * .6, D.z + oz / L * .6, 1]; bdist = dd; } }
      if (open) return null; // an open doorway: the normal chase (nav field) walks them in through it
      for (const w of bd.wins || []) { const tx = w.x + w.nx * .7, tz = w.z + w.nz * .7; const dd = Math.hypot(tx - x, tz - zz); if (dd < bdist) { bdist = dd; best = [tx, tz, 1]; } }
      return best; }
    return null;
  }
  let tickT = 0, sleepAt = 0, sleepT = 0, sleptMsg = 0, fadeEl = null;
  function update(dt) {
    if (saveT > 0 && (saveT -= dt) <= 0) writeSafehouse(d);
    if ((tickT += dt) >= .25) { const T = tickT; tickT = 0; occ = occupied();
      const Z = getZ && getZ(); const zs = (Z && Z.zombies) || [];
      // damage MY boards (each owner keeps their own copy; a co-owner's game does the same for theirs)
      const bd = d.id && byId(d.id);
      if (bd && zs.length) { let changed = false;
        for (const w of bd.wins || []) { const hp = d.boards[w.k] || 0; if (hp <= 0) continue; let n = 0; for (const q of zs) { if (q.dead) continue; const p = q.root.position; if (Math.hypot(p.x - (w.x + w.nx * .6), p.z - (w.z + w.nz * .6)) < 1.25) n += q.tank ? 3 : 1; } if (n) { d.boards[w.k] = Math.max(0, hp - n * 2.2 * T); changed = true; if (d.boards[w.k] <= 0) { toast('Your safehouse window boards broke!', 2.4); sfx('chop', w.x, w.z); } } }
        for (const D of doorsOf(bd)) { const m = d.doors[D.id]; if (!m || !m.barred || m.hp <= 0) continue; let n = 0; for (const q of zs) { if (q.dead) continue; const p = q.root.position; if (Math.hypot(p.x - D.x, p.z - D.z) < 1.5) n += q.tank ? 3 : 1; } if (n) { m.hp = Math.max(0, m.hp - n * 1.8 * T); changed = true; if (m.hp <= 0) { m.barred = false; toast('The dead broke through your door boards!', 2.4); sfx('chop', D.x, D.z); } } }
        if (changed) { persist(false); rebuild(d.id); } }
      for (const id of new Set([d.id, ...peerSafes().map(q => q.s.id)].filter(Boolean))) rebuild(id);
      for (const [hid] of vis) if (!ownedByAnyone(hid)) rebuild(hid);
      // break-ins: decided by the zombie host (or you alone)
      if (Z && (Z.authority || !(net && net.peers && net.peers.size)) && occ.length) for (const h of occ) for (const w of h.bd.wins || []) { if ((h.U.b[w.k] || 0) > 0) continue; for (const q of zs) { if (q.dead || q.st !== 'chase') continue; const p = q.root.position; if (Math.hypot(p.x - (w.x + w.nx * .7), p.z - (w.z + w.nz * .7)) < 1.3) { q._shBr = (q._shBr || 0) + T; if (q._shBr > 2.4) { q._shBr = 0; p.x = w.x - w.nx * .9; p.z = w.z - w.nz * .9; try { net && net.evt({ t: 'shbr', h: h.bd.cfg.id }); } catch (e) { /* net */ } if (h.bd.cfg.id === d.id) toast('A zombie climbed in through a window!', 2.4); } } else if (q._shBr) q._shBr = Math.max(0, q._shBr - T); } } }
    if (chest && chest.g.userData.lid) { const L = chest.g.userData.lid; const tgt = chest.open ? -1.1 : 0; L.rotation.x += (tgt - L.rotation.x) * Math.min(1, dt * 8); }
    // sleep through the night in your safehouse bed
    const R = getRest && getRest(); const p = DN.phase(); const night = p > .72 || p < .23;
    if (R && R.kind === 'bed' && d.id && insideB(me.x, me.z) && (insideB(me.x, me.z).cfg || {}).id === d.id) {
      { const nw = performance.now(); if (sleepT >= 0) sleepT += Math.min(.5, Math.max(dt, ((nw - (sleepAt || nw)) / 1000))); sleepAt = nw; } // wall-clock so slow phones still fall asleep
      if (sleepT > 2.5 && night) { const host = isHost(); if (DN.hordeLock && DN.hordeLock()) { if (!sleptMsg) { sleptMsg = 1; toast('You can\'t sleep through a horde night. Hold the house until the last wave is down.', 3.2); } } else if (host) { sleepT = -999; sleepSkip(); } else if (!sleptMsg) { sleptMsg = 1; toast('Only the lobby host can sleep through the night. Resting here heals you.', 3); } }
    } else { if (sleepT >= 0) sleepT = 0; sleptMsg = 0; sleepAt = 0; }
  }
  function sleepSkip() {
    if (!fadeEl) { fadeEl = document.createElement('div'); fadeEl.style.cssText = 'position:fixed;inset:0;z-index:94;background:#000;opacity:0;pointer-events:none;transition:opacity .9s;display:flex;align-items:center;justify-content:center;color:#cfe;font:600 16px system-ui'; document.body.appendChild(fadeEl); }
    fadeEl.textContent = 'Zzz…'; requestAnimationFrame(() => { fadeEl.style.opacity = '1'; });
    setTimeout(() => { try { DN.setPhase(.26); } catch (e) { /* clock */ } try { healFull && healFull(); } catch (e) { /* hp */ } fadeEl.style.opacity = '0'; toast('You slept through the night. Good morning!', 2.8); setTimeout(() => { sleepT = 0; }, 3000); }, 1300);
  }
  // ---------- map ----------
  function homes() { const out = []; const seen = new Set(); if (d.id) { const bd = byId(d.id); if (bd) { const c = center(bd); out.push({ x: c.x, z: c.z, name: 'My safehouse', mine: true, id: d.id }); seen.add(d.id); } } for (const q of peerSafes()) { if (seen.has(q.s.id)) continue; const bd = byId(q.s.id); if (!bd) continue; seen.add(q.s.id); const c = center(bd); out.push({ x: c.x, z: c.z, name: q.name + "'s safehouse", mine: false, id: q.s.id }); } return out; }
  function drawHouse(g, x, y, s, fill) { g.save(); g.translate(x, y); g.fillStyle = fill; g.strokeStyle = '#0b1a10'; g.lineWidth = Math.max(1, s * .18); g.beginPath(); g.moveTo(0, -s); g.lineTo(s, -s * .1); g.lineTo(s * .72, -s * .1); g.lineTo(s * .72, s * .8); g.lineTo(-s * .72, s * .8); g.lineTo(-s * .72, -s * .1); g.lineTo(-s, -s * .1); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#0b1a10'; g.fillRect(-s * .18, s * .25, s * .36, s * .55); g.restore(); }
  function mini(g, X, Z2, MS2) {
    // Only your own claimed house (a shared house you also own counts). Never edge-pin
    // it just because you own it — that kept a green house on the minimap at all times
    // and, because the minimap is heading-up, the icon often looked upside down.
    // Off-map it appears only as a small upright edge marker while GPS is routing to it.
    // X/Z2 are in the already-translated heading-up frame, so the clipped
    // minimap centre is (0,0), not (canvas.width/2, canvas.width/2). Using the
    // canvas midpoint here was why a claimed house was always edge-pinned.
    const R = g.canvas.width / 2 - 8;
    const wp = (o.getWp && o.getWp()) || null;
    for (const h of homes()) {
      if (!h.mine) continue;
      let px = X(h.x), pz = Z2(h.z);
      const dd = Math.hypot(px, pz);
      const routing = !!(wp && Math.hypot((wp.x || 0) - h.x, (wp.z || 0) - h.z) < 16);
      if (dd > R) { if (!routing) continue; px = px / dd * R; pz = pz / dd * R; }
      g.save(); g.translate(px, pz);
      try { const t = g.getTransform(); g.rotate(-Math.atan2(t.b, t.a)); } catch (e) { /* transform */ }
      drawHouse(g, 0, 0, (dd > R ? 5 : 6.5), '#59e07a');
      g.restore();
    }
  }

  // ---------- init ----------
  placeInterior(); if (d.id) rebuild(d.id); dedupeWeapons();
  function dispose() { closeChest(); try { panel && panel.remove(); css.remove(); fadeEl && fadeEl.remove(); } catch (e) { /* dom */ } for (const [, V] of vis) { scene.remove(V.g); for (const c of V.cols) c.active = false; } vis.clear(); if (chest) scene.remove(chest.g); if (bedMesh) scene.remove(bedMesh); writeSafehouse(d); }
  return { acts, update, mini, homes, drawHouse, siege, onEvt, dispose, openChest, closeChest, chestOpen, claim: (id) => { const bd = byId(id); if (bd) claim(bd); }, myId: () => d.id, ownedByAnyone, takenBy, state: () => d, houses, isSafeDoor: (D) => !!(D && ownedByAnyone(D.bid)), dedupeWeapons, sleepSkip, chestPos: () => chest && { x: chest.x, z: chest.z }, bed: () => bedSeat, byId, persist: () => persist(true), rebuild };
}
