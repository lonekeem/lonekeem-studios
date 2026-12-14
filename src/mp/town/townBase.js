// AQG-172 Co-op BASE BUILDING for the online Quiet Falls town (and solo free roam).
// Claim ONE house plot (the house + its yard), open the Build menu and put up wooden walls (upgrade to metal), gates that open
// for you / your co-builders / your clan, spike traps, a lookout and an auto turret that burns ammo (or $1 a shot of loaded cash).
// Placement: a green / red ghost snaps to a 1 m grid in front of you; tap the ground to move it, Rotate, Place. Costs use town cash.
// Zombies smash pieces they reach (the zombie host decides damage, like every other zombie move); horde nights draw the dead to
// every base, and now and then a small raid hits a base. Damaged pieces can be repaired, destroyed ones fall apart.
// Multiplayer: each base belongs to its owner; layout changes are tiny room events (tbOp / tbH / tbS), new joiners ask once (tbQ).
// Persistence: the owner's layout is saved on this device and (signed in) in Supabase atq_mp.town_bases via public.my_town_base /
// public.save_my_town_base (supabase/migrations/20261213_town_bases.sql). Guests keep the device copy only.
// Phone budget: shared geometries + materials, InstancedMesh per piece type, 40 pieces per base, no lights, everything disposed on exit.
// Hooks for other systems (horde nights, events): getBaseTargets() and damageBasePiece(id, amount) below, and api.TB in town.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { resolveQuality } from '../../game/quality.js';
import { sb } from '../online.js';

export const BASE_CAP = 40;
export const PIECES = {
  wall: { name: 'Wooden wall', cost: 40, hp: 300, w: 2, d: .25, solid: true, icon: '🪵' },
  metal: { name: 'Metal wall', cost: 80, hp: 800, w: 2, d: .25, solid: true, icon: '🔩', up: true },
  gate: { name: 'Gate', cost: 70, hp: 350, w: 2, d: .25, solid: true, icon: '🚪', max: 4 },
  spikes: { name: 'Spike trap', cost: 50, hp: 200, w: 1.6, d: 1.6, solid: false, icon: '📌' },
  lookout: { name: 'Lookout', cost: 120, hp: 450, w: 2, d: 2, solid: true, icon: '🗼', max: 1 },
  turret: { name: 'Auto turret', cost: 200, hp: 400, w: 1, d: 1, solid: true, icon: '🔫', max: 2 },
};
export const MENU = ['wall', 'gate', 'spikes', 'lookout', 'turret'];
const LS_KEY = 'atq.town.base.v1';
const YARD = 7; // metres of yard around the house
const TURRET_R = 13, TURRET_DMG = 34, TURRET_GAP = .55, AMMO_PACK = 30;
const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const hasSession = () => { try { for (let i = 0; i < localStorage.length; i++) { if (/^sb-.*-auth-token$/.test(localStorage.key(i) || '')) return true; } } catch (e) { /* private */ } return false; };
const rd = () => { try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { return null; } };
const wr = (v) => { try { if (v) localStorage.setItem(LS_KEY, JSON.stringify(v)); else localStorage.removeItem(LS_KEY); } catch (e) { /* private */ } };
/** pure: footprint rect of a piece {k,x,z,r} */
export function footprint(p, pad = 0) { const S = PIECES[p.k] || PIECES.wall; const along = (p.r | 0) % 2 === 0; const hw = (along ? S.w : S.d) / 2 + pad, hd = (along ? S.d : S.w) / 2 + pad; return { x0: p.x - hw, x1: p.x + hw, z0: p.z - hd, z1: p.z + hd }; }
const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
/** pure: clean a layout from the network / storage (never trust it) */
export function cleanLayout(L) {
  const out = { v: 1, hid: null, name: '', allies: [], p: [], at: 0 }; if (!L || typeof L !== 'object') return out;
  out.hid = typeof L.hid === 'string' && L.hid.length < 64 ? L.hid : null; out.name = String(L.name || '').slice(0, 24); out.at = +L.at || 0;
  out.allies = Array.isArray(L.allies) ? L.allies.filter(a => typeof a === 'string' && a.length < 64).slice(0, 8) : [];
  const ids = new Set(); for (const q of Array.isArray(L.p) ? L.p : []) { if (out.p.length >= BASE_CAP) break; if (!q || !PIECES[q.k] || ids.has(q.id) || !(typeof q.id === 'string' && q.id.length < 16)) continue; const x = +q.x, z = +q.z; if (!isFinite(x) || !isFinite(z)) continue; ids.add(q.id);
    out.p.push({ id: q.id, k: q.k, x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2, r: (q.r | 0) & 3, hp: Math.max(1, Math.min(PIECES[q.k].hp, +q.hp || PIECES[q.k].hp)), a: q.k === 'turret' ? Math.max(0, Math.min(999, q.a | 0)) : undefined }); }
  return out;
}
let ACTIVE = null;
/** Horde-night / event hook: every base piece zombies can go for: [{ id, owner, kind, x, z, hp, max }] */
export function getBaseTargets() { return ACTIVE ? ACTIVE.getBaseTargets() : []; }
/** Horde-night / event hook: damage a base piece (id from getBaseTargets). Only the zombie host's call counts; returns hp left (or -1). */
export function damageBasePiece(id, amount) { return ACTIVE ? ACTIVE.damageBasePiece(id, amount) : -1; }

// ---------- shared assets (built once per town visit, disposed on exit) ----------
function canvasTex(draw, w = 128, h = 128) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; return t; }
function makeAssets() {
  const woodT = canvasTex((g, w, h) => { g.fillStyle = '#8a6440'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const y = i * h / 4; g.fillStyle = ['#94704a', '#7f5b3a', '#8d6845', '#77553a'][i]; g.fillRect(0, y + 2, w, h / 4 - 4); g.strokeStyle = 'rgba(40,25,10,.35)'; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(0, y + 6 + k * 4 + Math.sin(k) * 2); g.bezierCurveTo(w * .3, y + 4 + k * 4, w * .6, y + 9 + k * 4, w, y + 6 + k * 4); g.stroke(); } g.fillStyle = '#2d241c'; g.fillRect(10, y + h / 8 - 2, 4, 4); g.fillRect(w - 14, y + h / 8 - 2, 4, 4); } g.fillStyle = 'rgba(20,12,4,.6)'; for (let i = 0; i <= 4; i++) g.fillRect(0, i * h / 4 - 2, w, 3); });
  const metalT = canvasTex((g, w, h) => { const gr = g.createLinearGradient(0, 0, 16, 0); gr.addColorStop(0, '#8d949a'); gr.addColorStop(.5, '#c3c8cc'); gr.addColorStop(1, '#7a8187'); g.fillStyle = gr; for (let x = 0; x < w; x += 16) { g.save(); g.translate(x, 0); g.fillRect(0, 0, 16, h); g.restore(); } g.fillStyle = 'rgba(140,70,30,.35)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 0, 7); g.fill(); } g.fillStyle = '#4b5055'; for (let x = 4; x < w; x += 32) { g.fillRect(x, 6, 3, 3); g.fillRect(x, h - 9, 3, 3); } });
  const M = {
    wood: new THREE.MeshStandardMaterial({ map: woodT, roughness: .9, metalness: 0 }),
    metal: new THREE.MeshStandardMaterial({ map: metalT, roughness: .55, metalness: .65 }),
    dark: new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: .6, metalness: .5 }),
    steel: new THREE.MeshStandardMaterial({ color: '#b9bec2', roughness: .35, metalness: .85 }),
    flash: new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: .95, depthWrite: false }),
    ghostOk: new THREE.MeshBasicMaterial({ color: '#3ce05a', transparent: true, opacity: .42, depthWrite: false }),
    ghostBad: new THREE.MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: .42, depthWrite: false }),
    plot: new THREE.LineBasicMaterial({ color: '#ffd23c', transparent: true, opacity: .8 }),
  };
  const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
  const wallG = (() => { const g = box(2, 2.2, .22, 0, 1.1, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 2); return mergeGeometries([g, box(.12, 2.35, .3, -.94, 1.17, 0), box(.12, 2.35, .3, .94, 1.17, 0)]); })();
  const G = {
    wall: wallG,
    gateFrame: mergeGeometries([box(.14, 2.4, .3, -.95, 1.2, 0), box(.14, 2.4, .3, .95, 1.2, 0), box(2.04, .14, .3, 0, 2.38, 0)]),
    gateLeaf: (() => { const L = []; for (let i = 0; i < 6; i++) L.push(box(.26, 2.0, .08, .17 + i * .29, 1.05, 0)); L.push(box(1.74, .16, .1, .87, .45, .03), box(1.74, .16, .1, .87, 1.6, .03)); const g = mergeGeometries(L); return g; })(),
    spikes: (() => { const L = [box(1.6, .08, 1.6, 0, .04, 0)]; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const c = new THREE.ConeGeometry(.07, .42, 5); c.translate(-.6 + i * .4, .29, -.6 + j * .4); L.push(c.toNonIndexed ? c.index ? c.toNonIndexed() : c : c); } return mergeGeometries(L.map(g => g.index ? g.toNonIndexed() : g)); })(),
    lookout: (() => { const L = []; for (const sx of [-.85, .85]) for (const sz of [-.85, .85]) L.push(box(.16, 3, .16, sx, 1.5, sz)); L.push(box(2.1, .14, 2.1, 0, 3.02, 0)); for (const s of [-1, 1]) { L.push(box(2.1, .5, .08, 0, 3.35, s * 1.02), box(.08, .5, 2.1, s * 1.02, 3.35, 0)); } for (let i = 0; i < 6; i++) L.push(box(.5, .06, .06, 0, .4 + i * .45, -.95)); L.push(box(.06, 2.8, .06, -.25, 1.4, -.97), box(.06, 2.8, .06, .25, 1.4, -.97)); L.push(new THREE.ConeGeometry(1.6, .8, 4).rotateY(Math.PI / 4).translate(0, 4.3, 0).toNonIndexed()); for (const sx of [-.95, .95]) for (const sz of [-.95, .95]) L.push(box(.08, .9, .08, sx, 3.85, sz)); return mergeGeometries(L.map(g => g.index ? g.toNonIndexed() : g)); })(),
    turretBase: mergeGeometries([box(.8, .12, .8, 0, .06, 0), new THREE.CylinderGeometry(.12, .16, .7, 8).translate(0, .45, 0)].map(g => g.index ? g.toNonIndexed() : g)),
    turretHead: mergeGeometries([box(.42, .3, .5, 0, 0, 0), new THREE.CylinderGeometry(.045, .045, .55, 8).rotateX(Math.PI / 2).translate(-.08, .03, .45), new THREE.CylinderGeometry(.045, .045, .55, 8).rotateX(Math.PI / 2).translate(.08, .03, .45), box(.5, .16, .12, 0, -.05, -.28)].map(g => g.index ? g.toNonIndexed() : g)),
    flash: new THREE.SphereGeometry(.12, 6, 4),
    ghost: { wall: box(2, 2.2, .26, 0, 1.1, 0), gate: box(2, 2.4, .3, 0, 1.2, 0), spikes: box(1.6, .45, 1.6, 0, .22, 0), lookout: box(2.1, 4.5, 2.1, 0, 2.25, 0), turret: box(.8, 1, .8, 0, .5, 0) },
  };
  G.ghost.metal = G.ghost.wall;
  const dispose = () => { for (const k in M) { const m = M[k]; if (m.map) m.map.dispose(); m.dispose(); } for (const k in G) { const g = G[k]; if (g && g.dispose) g.dispose(); else if (g) for (const q of new Set(Object.values(g))) q.dispose(); } };
  return { M, G, dispose };
}

export function attachTownBase(o) {
  const { scene, W, col, me, bag, toast, aud, net, root, canvas, cam, insideB, remotes, heightAt, save, isHost, getZ, getHd, getClan, myName, alive } = o;
  const A = makeAssets(); const { M, G } = A;
  const Q0 = (resolveQuality().Q) || {}; const shadows = !!Q0.shadows; const lowQ = Q0.name === 'low';
  const grp = new THREE.Group(); grp.name = 'townBase'; scene.add(grp);
  const IMCAP = 220; const ims = {};
  const mkIM = (k, geo, mat, cap = IMCAP) => { const im = new THREE.InstancedMesh(geo, mat, cap); im.count = 0; im.castShadow = shadows && !lowQ; im.receiveShadow = shadows; im.frustumCulled = false; im.name = 'tb_' + k; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); grp.add(im); ims[k] = im; return im; };
  mkIM('wall', G.wall, M.wood); mkIM('metal', G.wall, M.metal); mkIM('spikes', G.spikes, M.steel, 120); mkIM('lookout', G.lookout, M.wood, 16); mkIM('gateFrame', G.gateFrame, M.dark, 40); mkIM('turretBase', G.turretBase, M.dark, 24);
  const myKey = () => (net && net.me && net.me.uid) || ('p:' + ((net && net.id) || 'solo'));
  const keyOfRemote = (r) => (r && r.uid) || ('p:' + (r && r.id));
  const bases = new Map(); // ownerKey -> { L (layout), name, live: Map(pid -> rt) }
  const colFree = new Map(); // bounds string -> [collider] (Colliders has no remove: reuse)
  const getCol = (f) => { const k = [f.x0, f.x1, f.z0, f.z1].map(v => v.toFixed(2)).join(','); const L = colFree.get(k); if (L && L.length) { const c = L.pop(); c.active = true; return c; } const c = col.add(f.x0, f.x1, f.z0, f.z1, 'basepiece', false); c.active = true; c._tbk = k; return c; };
  const freeCol = (c) => { if (!c) return; c.active = false; let L = colFree.get(c._tbk); if (!L) colFree.set(c._tbk, L = []); L.push(c); };
  const sfx = (name, x, z, vol = .8) => { try { return aud && aud.play && aud.play(name, { vol, pos: { x, y: 1.2, z } }); } catch (e) { return false; } };
  const wood = (x, z, v = .8) => { if (!sfx('plank' + ((Math.random() * 5) | 0), x, z, v)) sfx('chop', x, z, v * .8); };
  const metal = (x, z, v = .8) => { if (!sfx('metal' + ((Math.random() * 4) | 0), x, z, v)) sfx('chop', x, z, v * .7); };
  const ground = (x, z) => { try { return heightAt ? heightAt(x, z) || 0 : 0; } catch (e) { return 0; } };
  const cash = () => bag.count('cash');
  const pay = (n, why) => { n = Math.round(n); if (n <= 0) return true; if (cash() < n) { toast('Not enough cash: ' + why + ' costs $' + n + ' (you have $' + cash() + ')', 2.2); return false; } bag.remove('cash', n); try { save && save(); } catch (e) { /* wallet */ } try { aud.play && aud.play('coins', { vol: .45, flat: true }); } catch (e) { /* sfx */ } return true; };
  const houses = () => (W.buildings || []).filter(b => b && b.kind === 'house' && b.cfg && b.cfg.id && b.rect);
  const houseBy = (id) => houses().find(b => b.cfg.id === id) || null;
  const plotOf = (B) => { const h = B && B.L.hid && houseBy(B.L.hid); if (!h) return null; const R = h.rect; return { h, x0: R.x0 - YARD, x1: R.x1 + YARD, z0: R.z0 - YARD, z1: R.z1 + YARD, cx: (R.x0 + R.x1) / 2, cz: (R.z0 + R.z1) / 2 }; };
  const inPlot = (P, x, z, m = 0) => P && x > P.x0 + m && x < P.x1 - m && z > P.z0 + m && z < P.z1 - m;
  const nameOf = (k) => { if (k === myKey()) return 'Your'; for (const r of remotes.values()) if (keyOfRemote(r) === k) return (r.name || 'Survivor') + "'s"; const B = bases.get(k); return ((B && B.L.name) || 'Survivor') + "'s"; };
  const clanTag = (c) => (c && (c.tag || c)) || null;
  const isFriendOf = (B, who) => { if (!B) return false; if (who.key === B.owner || B.L.allies.includes(who.key)) return true; const oc = clanTag(B.clan); return !!(oc && who.clan && clanTag(who.clan) === oc); };
  const meWho = () => ({ key: myKey(), clan: (getClan && getClan()) || null });
  const canBuild = (B) => !!B && (B.owner === myKey() || B.L.allies.includes(myKey()));
  let seq = 0; const newId = () => (Date.now() % 1e7).toString(36) + (seq++ % 1296).toString(36) + ((Math.random() * 36) | 0).toString(36);

  // ---------- visuals ----------
  const MAT4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), YAX = new THREE.Vector3(0, 1, 0), COL = new THREE.Color();
  let dirty = true; const gates = [], turrets = []; // per-piece meshes (few): leaf / head share geometry + material
  function rebuildInstances() {
    dirty = false; const cnt = { wall: 0, metal: 0, spikes: 0, lookout: 0, gateFrame: 0, turretBase: 0 };
    const put = (k, p, y = 0) => { const im = ims[k]; const i = cnt[k]; if (i >= im.instanceMatrix.count) return; cnt[k]++; Q.setFromAxisAngle(YAX, (p.r | 0) * Math.PI / 2); V.set(p.x, y, p.z); MAT4.compose(V, Q, S1); im.setMatrixAt(i, MAT4); const S = PIECES[p.k]; const f = Math.max(0, Math.min(1, p.hp / S.hp)); COL.setRGB(.45 + .55 * f, .35 + .65 * f, .32 + .68 * f); im.setColorAt(i, COL); };
    for (const B of bases.values()) { if (!B.shown) continue; for (const p of B.L.p) { const y = ground(p.x, p.z); if (p.k === 'wall') put('wall', p, y); else if (p.k === 'metal') put('metal', p, y); else if (p.k === 'spikes') put('spikes', p, y); else if (p.k === 'lookout') put('lookout', p, y); else if (p.k === 'gate') put('gateFrame', p, y); else if (p.k === 'turret') put('turretBase', p, y); } }
    for (const k in ims) { const im = ims[k]; im.count = cnt[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
  function syncLive(B) { // colliders + gate / turret meshes follow the layout
    const want = new Set(B.shown ? B.L.p.map(p => p.id) : []);
    for (const [id, rt] of B.live) if (!want.has(id)) { freeCol(rt.c); if (rt.mesh) { grp.remove(rt.mesh); const i = rt.mesh.userData.list.indexOf(rt); if (i >= 0) rt.mesh.userData.list.splice(i, 1); } B.live.delete(id); }
    if (!B.shown) return;
    for (const p of B.L.p) { let rt = B.live.get(p.id); const S = PIECES[p.k];
      if (rt && rt.k !== p.k) { freeCol(rt.c); rt.c = null; if (rt.mesh) { grp.remove(rt.mesh); const i = rt.mesh.userData.list.indexOf(rt); if (i >= 0) rt.mesh.userData.list.splice(i, 1); rt.mesh = null; } rt.k = p.k; }
      if (!rt) { rt = { k: p.k, c: null, mesh: null, open: 0, t: 0, fl: 0 }; B.live.set(p.id, rt); }
      if (S.solid && !rt.c) rt.c = getCol(footprint(p, 0));
      if (p.k === 'gate' && !rt.mesh) { const pv = new THREE.Group(); const leaf = new THREE.Mesh(G.gateLeaf, M.wood); leaf.castShadow = shadows && !lowQ; leaf.position.x = -.87; pv.add(leaf); pv.position.set(p.x + (p.r % 2 ? 0 : 0), ground(p.x, p.z), p.z); pv.rotation.y = (p.r | 0) * Math.PI / 2; const hinge = new THREE.Group(); grp.add(pv); rt.mesh = pv; rt.leaf = leaf; pv.userData.list = gates; gates.push(rt); rt.p = p; rt.B = B; void hinge; }
      if (p.k === 'turret' && !rt.mesh) { const head = new THREE.Mesh(G.turretHead, M.dark); head.position.set(p.x, ground(p.x, p.z) + .95, p.z); const fl = new THREE.Mesh(G.flash, M.flash); fl.position.set(0, .03, .78); fl.visible = false; head.add(fl); grp.add(head); rt.mesh = head; rt.fx = fl; head.userData.list = turrets; turrets.push(rt); rt.p = p; rt.B = B; }
      if (rt.mesh) rt.p = p; }
  }
  const refresh = (B) => { syncLive(B); dirty = true; };
  // plot outline (one line loop per shown base, shared material)
  function plotLine(B) { if (B.line) { grp.remove(B.line); B.line.geometry.dispose(); B.line = null; } const P = plotOf(B); if (!P || !B.shown || B.owner !== myKey() && !canBuild(B)) return; const pts = []; const y = .06; const seg = (ax, az, bx, bz) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2)); for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + .5) / n; pts.push(new THREE.Vector3(ax + (bx - ax) * t0, ground(ax + (bx - ax) * t0, az + (bz - az) * t0) + y, az + (bz - az) * t0), new THREE.Vector3(ax + (bx - ax) * t1, ground(ax + (bx - ax) * t1, az + (bz - az) * t1) + y, az + (bz - az) * t1)); } }; seg(P.x0, P.z0, P.x1, P.z0); seg(P.x1, P.z0, P.x1, P.z1); seg(P.x1, P.z1, P.x0, P.z1); seg(P.x0, P.z1, P.x0, P.z0); B.line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), M.plot); B.line.visible = false; grp.add(B.line); }

  // ---------- base state ----------
  function baseOf(owner, make) { let B = bases.get(owner); if (!B && make) { B = { owner, L: cleanLayout(null), live: new Map(), shown: true, clan: null, line: null }; bases.set(owner, B); } return B || null; }
  const mine = () => baseOf(myKey(), false);
  function setLayout(owner, L, quiet) { const B = baseOf(owner, true); const old = B.L.hid; B.L = cleanLayout(L); if (owner === myKey()) { B.clan = (getClan && getClan()) || null; } refresh(B); if (old !== B.L.hid || !B.line) plotLine(B); if (!B.L.hid && !B.L.p.length && owner !== myKey()) { dropBase(owner); } return B; }
  function dropBase(owner) { const B = bases.get(owner); if (!B) return; B.shown = false; syncLive(B); if (B.line) { grp.remove(B.line); B.line.geometry.dispose(); B.line = null; } bases.delete(owner); dirty = true; }
  // persistence (owner only)
  let saveT = 0, cloudBusy = false;
  const markSave = () => { const B = mine(); if (!B) return; B.L.at = Date.now(); wr(B.L.hid || B.L.p.length ? B.L : null); saveT = 3.5; };
  async function rpc(name, args) { const pv = isLocal() && window.__atqTownBasePreview; if (pv) { (pv.log = pv.log || []).push([name, JSON.parse(JSON.stringify(args || {}))]); if (name === 'my_town_base') return pv.row || null; if (name === 'save_my_town_base') { pv.row = { house: args.p_house, layout: args.p_layout, updated_at: new Date().toISOString() }; return { ok: true }; } if (name === 'clear_my_town_base') { pv.row = null; return { ok: true }; } return null; } if (!hasSession()) return null; const c = await sb(); const { data, error } = await c.rpc(name, args || {}); if (error) throw new Error(error.message); return data; }
  async function cloudSave() { const B = mine(); if (cloudBusy) { saveT = 2; return; } cloudBusy = true; try { if (!B || (!B.L.hid && !B.L.p.length)) await rpc('clear_my_town_base', {}); else await rpc('save_my_town_base', { p_house: B.L.hid, p_layout: { v: 1, name: B.L.name, allies: B.L.allies, p: B.L.p, at: B.L.at } }); } catch (e) { console.warn('[townbase] save', e && e.message); } cloudBusy = false; }
  async function load() { let L = rd(); try { const row = await rpc('my_town_base', {}); if (row && row.layout) { const C = Object.assign({}, row.layout, { hid: row.house }); if (!L || (+C.at || 0) >= (+L.at || 0)) L = C; } } catch (e) { console.warn('[townbase] load', e && e.message); } if (disposed) return; if (L && (L.hid || (L.p && L.p.length))) { L.name = String((myName && myName()) || L.name || 'Survivor'); setLayout(myKey(), L, true); if (L.hid && !houseBy(L.hid)) { /* map changed */ } broadcast(); } }

  // ---------- network ----------
  const evt = (e) => { try { net && net.evt && net.evt(e); } catch (err) { /* net */ } };
  function broadcast() { const B = mine(); if (!B) { evt({ t: 'tbS', o: myKey(), L: null }); return; } evt({ t: 'tbS', o: myKey(), c: clanTag(B.clan), L: { v: 1, hid: B.L.hid, name: (myName && myName()) || B.L.name, allies: B.L.allies, p: B.L.p, at: B.L.at } }); }
  const hpQ = new Map(); let hpT = 0; // owner -> {id: hp}
  function queueHp(B, p) { let m = hpQ.get(B.owner); if (!m) hpQ.set(B.owner, m = {}); m[p.id] = Math.round(p.hp); }
  function applyOp(B, e, from) { if (!B) return false; const L = B.L;
    if (e.op === 'add' && e.p) { if (L.p.length >= BASE_CAP || L.p.some(q => q.id === e.p.id)) return false; const c = cleanLayout({ p: [e.p] }).p[0]; if (!c) return false; L.p.push(c); wood(c.x, c.z, .7); }
    else if (e.op === 'del') { const i = L.p.findIndex(q => q.id === e.id); if (i < 0) return false; const q = L.p[i]; L.p.splice(i, 1); (q.k === 'metal' ? metal : wood)(q.x, q.z, .8); }
    else if (e.op === 'up') { const q = L.p.find(q => q.id === e.id); if (!q || q.k !== 'wall') return false; q.k = 'metal'; q.hp = PIECES.metal.hp; metal(q.x, q.z, .8); }
    else if (e.op === 'fix') { const q = L.p.find(q => q.id === e.id); if (!q) return false; q.hp = PIECES[q.k].hp; (q.k === 'metal' ? metal : wood)(q.x, q.z, .6); }
    else if (e.op === 'ammo') { const q = L.p.find(q => q.id === e.id); if (!q || q.k !== 'turret') return false; q.a = Math.max(0, Math.min(999, e.a | 0)); }
    else if (e.op === 'ally') { if (typeof e.k !== 'string') return false; if (e.on) { if (!L.allies.includes(e.k) && L.allies.length < 8) L.allies.push(e.k); } else L.allies = L.allies.filter(a => a !== e.k); plotLine(B); }
    else return false;
    refresh(B); if (B.owner === myKey()) markSave(); return true; }
  function sendOp(B, e) { e.t = 'tbOp'; e.o = B.owner; const ok = applyOp(B, e); if (ok) evt(e); return ok; }
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || e.t.slice(0, 2) !== 'tb') return false; if (disposed) return true;
    if (e.t === 'tbS' && typeof e.o === 'string') { if (e.o === myKey()) return true; if (!e.L) { dropBase(e.o); return true; } const B = setLayout(e.o, e.L, true); B.clan = e.c || null; B.peer = from; plotLine(B); return true; }
    if (e.t === 'tbQ') { if (mine()) setTimeout(broadcast, 200 + Math.random() * 600); return true; }
    if (e.t === 'tbOp' && typeof e.o === 'string') { const B = baseOf(e.o, false); if (B) applyOp(B, e, from); return true; }
    if (e.t === 'tbH' && typeof e.o === 'string' && e.h && typeof e.h === 'object') { const B = baseOf(e.o, false); if (!B) return true; let any = false; for (const id in e.h) { const i = B.L.p.findIndex(q => q.id === id); if (i < 0) continue; const hp = +e.h[id]; const q = B.L.p[i]; if (hp <= 0) { B.L.p.splice(i, 1); breakFx(q); } else { if (hp < q.hp - 1) hitFx(q); q.hp = Math.min(PIECES[q.k].hp, hp); } any = true; } if (any) { refresh(B); if (B.owner === myKey()) markSave(); } return true; }
    if (e.t === 'tbF' && typeof e.o === 'string') { const B = baseOf(e.o, false); const rt = B && B.live.get(e.id); if (rt && rt.mesh) { rt.mesh.rotation.y = +e.ry || 0; rt.fl = .08; sfx('gun_smg', rt.p.x, rt.p.z, .45); if (typeof e.a === 'number') { rt.p.a = Math.max(0, e.a | 0); if (B.owner === myKey()) markSave(); } } return true; }
    if (e.t === 'tbR') { if (typeof e.o === 'string') { const B = baseOf(e.o, false); const P = B && plotOf(B); if (P && Math.hypot(me.x - P.cx, me.z - P.cz) < 60) toast('Zombies are raiding ' + nameOf(e.o) + ' base!', 2.6); } return true; }
    return true;
  }
  let qT = setTimeout(() => { if (net && net.peers && net.peers.size) evt({ t: 'tbQ' }); }, 2200);
  let lastPeers = 0;

  // ---------- damage ----------
  let breakToast = 0;
  function hitFx(q) { (q.k === 'metal' || q.k === 'turret' ? metal : wood)(q.x, q.z, .7); }
  function breakFx(q) { (q.k === 'metal' ? metal : wood)(q.x, q.z, 1); sfx('chop', q.x, q.z, .8); if (Math.hypot(me.x - q.x, me.z - q.z) < 30 && performance.now() - breakToast > 1500) { breakToast = performance.now(); toast(PIECES[q.k].name + ' destroyed!', 1.6); } }
  /** host only: hurt a piece, queue the sync; returns hp left */
  function hurtPiece(B, q, dmg) { if (!q || dmg <= 0) return q ? q.hp : -1; q.hp -= dmg; hitFx(q); if (q.hp <= 0) { q.hp = 0; queueHp(B, q); const i = B.L.p.indexOf(q); if (i >= 0) B.L.p.splice(i, 1); breakFx(q); refresh(B); if (B.owner === myKey()) markSave(); return 0; } queueHp(B, q); dirty = true; return q.hp; }
  function damageBasePiece(id, amount) { if (!isHost()) return -1; const s = String(id || ''); const cut = s.lastIndexOf('#'); if (cut < 0) return -1; const B = bases.get(s.slice(0, cut)); const q = B && B.L.p.find(p => p.id === s.slice(cut + 1)); if (!q) return -1; return hurtPiece(B, q, Math.max(0, +amount || 0)); }
  function getBaseTargets() { const out = []; for (const B of bases.values()) { if (!B.shown) continue; for (const p of B.L.p) out.push({ id: B.owner + '#' + p.id, owner: B.owner, kind: p.k, x: p.x, z: p.z, hp: p.hp, max: PIECES[p.k].hp }); } return out; }
  let zT = 0, noiseT = 0, raidT = 300 + Math.random() * 300;
  function zombies(dt) {
    const Z = getZ && getZ(); if (!Z || !Z.zombies || !isHost()) return; zT -= dt; if (zT > 0) return; const step = .25 - zT; zT = .25;
    const all = []; for (const B of bases.values()) if (B.shown) for (const p of B.L.p) all.push([B, p, footprint(p, .75)]); if (!all.length) return;
    for (const z of Z.zombies) { if (z.dead || z.air) continue; const q = z.root.position; let hit = null;
      for (const it of all) { const f = it[2]; if (q.x > f.x0 && q.x < f.x1 && q.z > f.z0 && q.z < f.z1) { hit = it; break; } }
      if (!hit) { z._tbT = null; continue; } const [B, p] = hit;
      if (p.k === 'spikes') { z._tbS = (z._tbS == null ? 0 : z._tbS) - step; if (z._tbS <= 0) { z._tbS = .8; try { Z.hurt(z, 22, { x: 0, z: 0 }, { trap: true }); } catch (e) { /* zombies */ } sfx('flesh' + ((Math.random() * 5) | 0), p.x, p.z, .6); hurtPiece(B, p, 6); } continue; }
      if (!(z.st === 'chase' || z.horde || z.nite || z.st === 'look')) continue;
      z._tbT = (z._tbT == null ? .5 + Math.random() * .5 : z._tbT) - step; if (z._tbT > 0) continue; z._tbT = z.brute || z.tank ? 1.6 : 1.1;
      try { if (z.play && !z.oneShot) { z.play('Punch_Jab', { once: true, force: true, speed: .95, cb: () => { z.curName = ''; } }); z.root.rotation.y = Math.atan2(p.x - q.x, p.z - q.z); } } catch (e) { /* anim */ }
      hurtPiece(B, p, z.brute || z.tank || z.mega ? 60 : 22); }
    // horde nights: the noise of every base draws the dead in; now and then a small raid on a base
    const HD = getHd && getHd(); const horde = !!(HD && HD.active && HD.active());
    noiseT -= step; if (noiseT <= 0) { noiseT = horde ? 7 : 25; for (const B of bases.values()) { const P = plotOf(B); if (P && B.L.p.length >= 3 && (horde || Math.random() < .25)) try { Z.noise(P.cx, P.cz, horde ? 55 : 30); } catch (e) { /* zombies */ } } }
    raidT -= step; if (raidT <= 0) { raidT = 420 + Math.random() * 300; const L = [...bases.values()].filter(B => B.L.p.length >= 4 && plotOf(B)); if (L.length && Z.spawnAt) { const B = L[(Math.random() * L.length) | 0], P = plotOf(B); let n = 0; for (let i = 0; i < 12 && n < 4; i++) { const a = Math.random() * Math.PI * 2, r = 24 + Math.random() * 8; try { if (Z.spawnAt(P.cx + Math.cos(a) * r, P.cz + Math.sin(a) * r, { chase: true })) n++; } catch (e) { /* spawn */ } } if (n) { try { Z.noise(P.cx, P.cz, 45); } catch (e) { /* noise */ } evt({ t: 'tbR', o: B.owner }); onEvt({ t: 'tbR', o: B.owner }); } } }
  }
  function turretsTick(dt) {
    const Z = getZ && getZ(); const host = isHost();
    for (const rt of turrets) { if (rt.fl > 0) { rt.fl -= dt; if (rt.fx) rt.fx.visible = rt.fl > 0; } else if (rt.fx && rt.fx.visible) rt.fx.visible = false; if (!host || !Z || !Z.zombies) continue; const p = rt.p; if (!p || !(p.a > 0)) continue;
      rt.t -= dt; if (rt.t > 0) continue; rt.t = TURRET_GAP; const lo = rt.B.L.p.some(q => q.k === 'lookout' && Math.hypot(q.x - p.x, q.z - p.z) < 10); const R = TURRET_R * (lo ? 1.35 : 1);
      let best = null, bd = R; for (const z of Z.zombies) { if (z.dead || z.air) continue; const q = z.root.position; const dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx) > R || Math.abs(dz) > R) continue; const d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = z; } }
      if (!best) continue; const q = best.root.position, ry = Math.atan2(q.x - p.x, q.z - p.z); rt.mesh.rotation.y = ry; rt.fl = .08; p.a--; const d = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      try { Z.hurt(best, TURRET_DMG, { x: (q.x - p.x) / d, z: (q.z - p.z) / d }, { turret: true }); } catch (e) { /* zombies */ } sfx('gun_smg', p.x, p.z, .45);
      evt({ t: 'tbF', o: rt.B.owner, id: p.id, ry: Math.round(ry * 100) / 100, a: p.a }); if (p.a === 0 && rt.B.owner === myKey()) toast('A base turret is out of ammo', 2); if (rt.B.owner === myKey()) markSave(); }
  }
  function gatesTick(dt) {
    const who = meWho(); for (const rt of gates) { const p = rt.p; if (!p) continue; let open = false; if (isFriendOf(rt.B, who) && Math.hypot(me.x - p.x, me.z - p.z) < 2.4 && !(me.dead > 0)) open = true;
      if (!open) for (const r of remotes.values()) { if (!r.av) continue; if (Math.hypot(r.x - p.x, r.z - p.z) < 2.2 && isFriendOf(rt.B, { key: keyOfRemote(r), clan: r.clan })) { open = true; break; } }
      const want = open ? 1 : 0; if (Math.abs(rt.open - want) > .001) { const was = rt.open; rt.open += Math.sign(want - rt.open) * Math.min(Math.abs(want - rt.open), dt * 2.6); if ((was === 0 && rt.open > 0) || (was === 1 && rt.open < 1)) sfx('creak', p.x, p.z, .5); rt.leaf.rotation.y = -rt.open * 1.75; }
      if (rt.c) rt.c.active = rt.open < .35; }
  }

  // ---------- build mode (menu + ghost) ----------
  const BM = { on: false, sel: false, k: 'wall', r: 0, tx: null, tz: null, ax: null, az: null, ok: false, why: '', ghost: null, el: null };
  function ghostMesh() { if (!BM.ghost) { BM.ghost = new THREE.Mesh(G.ghost.wall, M.ghostOk); BM.ghost.renderOrder = 8; BM.ghost.visible = false; grp.add(BM.ghost); } return BM.ghost; }
  function checkPlace(B, p) {
    const P = plotOf(B), S = PIECES[p.k]; if (!P) return 'Claim a house plot first';
    if (!inPlot(P, p.x, p.z, .4)) return 'Outside your plot (the yellow line)';
    const f = footprint(p, 0); const hr = P.h.rect; if (overlap(f, { x0: hr.x0 - .3, x1: hr.x1 + .3, z0: hr.z0 - .3, z1: hr.z1 + .3 })) return 'Too close to the house';
    if (B.L.p.length >= BASE_CAP) return 'Base is full (' + BASE_CAP + ' pieces)';
    if (S.max && B.L.p.filter(q => q.k === p.k).length >= S.max) return 'Max ' + S.max + ' ' + S.name.toLowerCase() + (S.max > 1 ? 's' : '');
    for (const B2 of bases.values()) for (const q of B2.L.p) if (overlap(f, footprint(q, -.04))) return 'Something is already there';
    if (S.solid) { const f2 = footprint(p, -.05); for (const c of col.near(p.x, p.z, 3)) { if (c.tag === 'basepiece') continue; if (overlap(f2, c)) return 'Blocked'; } if (overlap(footprint(p, .1), { x0: me.x - .35, x1: me.x + .35, z0: me.z - .35, z1: me.z + .35 })) return 'Step back'; }
    if (cash() < S.cost) return 'Need $' + S.cost;
    return '';
  }
  function ghostPos() { if (BM.tx != null && Math.hypot(BM.tx - me.x, BM.tz - me.z) < 9) return [BM.tx, BM.tz]; BM.tx = BM.tz = null; const ry = me.ry || 0; const d = PIECES[BM.k].d > 1 ? 2.6 : 2.2; return [Math.round(me.x + Math.sin(ry) * d), Math.round(me.z + Math.cos(ry) * d)]; }
  function autoSlot() {
    const B = mine(); if (!B || BM.tx != null) return; const [x0, z0] = ghostPos(); if (!checkPlace(B, { k: BM.k, x: x0, z: z0, r: BM.r })) return;
    const ry = me.ry || 0, fx = Math.sin(ry), fz = Math.cos(ry), sx = fz, sz = -fx; let best = null, bd = 1e9;
    for (const [f, t] of [[0, 1], [0, -1], [1, 1], [1, -1], [0, 2], [0, -2], [2, 0], [1, 2], [1, -2], [-1, 0], [2, 1], [2, -1], [0, 3], [0, -3]]) { const x = Math.round(x0 + fx * f * 1.5 + sx * t * 1.5), z = Math.round(z0 + fz * f * 1.5 + sz * t * 1.5); if (checkPlace(B, { k: BM.k, x, z, r: BM.r })) continue; const d = Math.hypot(x - x0, z - z0); if (d < bd) { bd = d; best = [x, z]; } }
    if (best) { BM.ax = best[0]; BM.az = best[1]; } }
  const faceOut = () => { const ry = me.ry || 0; return Math.abs(Math.sin(ry)) > Math.abs(Math.cos(ry)) ? 1 : 0; };
  function tickGhost() { const g = ghostMesh(); if (!BM.on || !BM.sel) { g.visible = false; return; } const B = mine(); let [x, z] = ghostPos(); if (BM.tx == null && BM.ax != null) { x = BM.ax; z = BM.az; } const p = { k: BM.k, x, z, r: BM.r }; BM.why = B ? checkPlace(B, p) : 'Claim a house plot first'; BM.ok = !BM.why; g.geometry = G.ghost[BM.k] || G.ghost.wall; g.material = BM.ok ? M.ghostOk : M.ghostBad; g.position.set(x, ground(x, z), z); g.rotation.y = BM.r * Math.PI / 2; g.visible = true; BM.p = p; updMenu(); }
  const css = (e, s) => { e.style.cssText = s; return e; };
  function buildMenu() {
    if (BM.el) return BM.el; const wrap = css(document.createElement('div'), 'position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 6px);transform:translateX(-50%);z-index:30;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;font:700 12px system-ui,sans-serif;color:#fff;max-width:98vw'); wrap.id = 'tbMenu';
    const rowS = 'display:flex;gap:6px;pointer-events:auto;align-items:stretch;flex-wrap:wrap;justify-content:center';
    const row1 = css(document.createElement('div'), rowS), row2 = css(document.createElement('div'), rowS); row2.id = 'tbRow2'; const conf = css(document.createElement('div'), rowS); conf.id = 'tbConfirm';
    const btn = (html, fn, id, extra = '') => { const b = css(document.createElement('button'), 'background:rgba(18,20,24,.86);color:#fff;border:3px solid rgba(255,255,255,.2);border-radius:12px;padding:5px 8px;font:inherit;min-width:58px;min-height:58px;line-height:1.15;touch-action:manipulation;' + extra); b.innerHTML = html; if (id) b.dataset.k = id; b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); b.addEventListener('pointerdown', ev => ev.stopPropagation()); return b; };
    for (const k of MENU) { const b = btn('<div style="font-size:24px;line-height:1">' + PIECES[k].icon + '</div><div>' + PIECES[k].name.replace('Wooden ', '').replace('Auto ', '') + '</div><div class="pr" style="color:#ffd23c">$' + PIECES[k].cost + '</div>', () => pick(k), k); row1.append(b); }
    row2.append(btn('<div style="font-size:22px;line-height:1">🏰</div>Quick Fortify<div class="pr" style="color:#ffd23c"></div>', () => quickFortify(), 'fortify'), btn('<div style="font-size:22px;line-height:1">🔧</div><span class="rl">Repair all</span>', () => repairAll(), 'repair'), btn('<div style="font-size:22px;line-height:1">🤝</div>Invite', () => invite(), 'invite'), btn('<div style="font-size:22px;line-height:1">✖</div>Done', () => setBuild(false), 'done'));
    conf.append(btn('<div style="font-size:30px;line-height:1">⟳</div>Rotate', () => { BM.r = (BM.r + 1) & 3; BM.ax = BM.az = null; tickGhost(); }, 'rotate', 'min-width:74px'),
      btn('✓', () => confirmPlace(), 'ok', 'min-width:84px;min-height:70px;font-size:40px;background:rgba(30,140,60,.92);border-color:#7cf09a'),
      btn('✕', () => cancelPick(), 'no', 'min-width:84px;min-height:70px;font-size:38px;background:rgba(160,40,36,.92);border-color:#ff8a80'));
    const info = css(document.createElement('div'), 'background:rgba(0,0,0,.6);border-radius:8px;padding:4px 10px;min-width:150px;text-align:center'); info.id = 'tbInfo';
    wrap.append(row1, conf, row2, info); root.append(wrap); BM.el = wrap; return wrap;
  }
  /** tap a piece icon: it appears in front of you, snapped and facing out; ✓ builds it, ✕ cancels */
  function pick(k) {
    const B = mine(); if (!B) return; const why = whyIcon(k); if (why) { toast(why, 1.6); return; }
    BM.k = k; BM.sel = true; BM.tx = BM.tz = null; BM.ax = BM.az = null; BM.r = (k === 'wall' || k === 'gate' || k === 'metal') ? faceOut() : 0;
    autoSlot(); tickGhost(); if (!BM.ok && BM.why) toast(BM.why + ' · move or tap the ground to pick a spot', 1.8);
  }
  function cancelPick() { BM.sel = false; BM.tx = BM.tz = BM.ax = BM.az = null; tickGhost(); }
  function confirmPlace() { if (!BM.sel) return; if (place()) { BM.sel = false; BM.ax = BM.az = null; tickGhost(); } }
  function whyIcon(k) { const B = mine(), S = PIECES[k]; if (!B || !B.L.hid) return 'Claim a house plot first'; if (B.L.p.length >= BASE_CAP) return 'Base is full (' + BASE_CAP + ' pieces)'; if (S.max && B.L.p.filter(q => q.k === k).length >= S.max) return 'Max ' + S.max + ' ' + S.name.toLowerCase() + (S.max > 1 ? 's' : ''); if (cash() < S.cost) return 'Need $' + (S.cost - cash()) + ' more'; return ''; }
  function updMenu() {
    if (!BM.el) return; const B = mine();
    for (const b of BM.el.querySelectorAll('button[data-k]')) { const k = b.dataset.k; b.style.borderColor = BM.sel && k === BM.k ? '#ffd23c' : 'rgba(255,255,255,.2)';
      if (PIECES[k]) { const why = whyIcon(k); b.style.opacity = why ? '.45' : '1'; b.style.filter = why ? 'grayscale(.8)' : ''; const pr = b.querySelector('.pr'); const t = why ? (/^Need/.test(why) ? why : 'Max') : '$' + PIECES[k].cost; if (pr.textContent !== t) pr.textContent = t; b.title = why; } }
    const conf = BM.el.querySelector('#tbConfirm'); if (conf) conf.style.display = BM.sel ? 'flex' : 'none';
    const fb = BM.el.querySelector('button[data-k="fortify"] .pr'); if (fb) { const F = fortifyPlan(); const t = F.list.length ? '$' + F.cost : 'Done'; if (fb.textContent !== t) fb.textContent = t; }
    const rb = BM.el.querySelector('button[data-k="repair"]'); if (rb) { const R = repairList(); rb.style.display = R.length ? '' : 'none'; const t = 'Repair all $' + R.reduce((a, q) => a + q.c, 0); const el2 = rb.querySelector('.rl'); if (el2.textContent !== t) el2.textContent = t; }
    const i = BM.el.querySelector('#tbInfo'); if (i) { const t = (!BM.sel ? '<span style="color:#ffe9a8">Tap a piece to build it</span>' : BM.ok ? '<span style="color:#5cf07a">Tap ✓ to build · ✕ to cancel</span>' : '<span style="color:#ff6a5e">' + BM.why + '</span>') + '<br>$' + cash() + ' · ' + ((B && B.L.p.length) || 0) + '/' + BASE_CAP + ' pieces'; if (i._t !== t) { i._t = t; i.innerHTML = t; } }
  }
  function setBuild(on) { BM.on = !!on && !!mine(); BM.sel = false; BM.tx = BM.tz = BM.ax = BM.az = null; if (BM.on) { buildMenu().style.display = 'flex'; hideTip(); } else if (BM.el) BM.el.style.display = 'none'; const B = mine(); if (B && B.line) B.line.visible = BM.on; tickGhost(); }

  // ---------- Quick Fortify: walls in front of every outside door + window, a gate at the front door ----------
  const openings = (h) => { const c = { x: (h.rect.x0 + h.rect.x1) / 2, z: (h.rect.z0 + h.rect.z1) / 2 }, L = [];
    const out = (x, z, nx, nz) => { const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * (x - c.x) + nz * (z - c.z) < 0) { nx = -nx; nz = -nz; } return [nx, nz]; };
    for (const D of h.doors || []) { if (Math.min(Math.abs(D.x - h.rect.x0), Math.abs(D.x - h.rect.x1), Math.abs(D.z - h.rect.z0), Math.abs(D.z - h.rect.z1)) > .4) continue; const [nx, nz] = out(D.x, D.z, Math.sin(D.ang || 0), Math.cos(D.ang || 0)); L.push({ x: D.x, z: D.z, nx, nz, door: true }); }
    (h.wins || []).forEach(w => { const [nx, nz] = out(w.x, w.z, w.nx, w.nz); L.push({ x: w.x, z: w.z, nx, nz, door: false }); });
    return L; };
  function fortifyPlan() {
    const B = mine(), P = plotOf(B); const list = []; if (!B || !P) return { list, cost: 0 };
    const ops = openings(P.h); let front = ops.findIndex(o => o.door); if (front < 0 && ops.length) front = 0;
    const fake = B.L.p.slice(); let n = B.L.p.length;
    ops.forEach((o, i) => { if (n >= BASE_CAP) return; const k = i === front ? 'gate' : 'wall'; let spot = null;
      for (const off of [1.4, 2.4, 1.0, 3.4]) { const x = Math.round(o.x + o.nx * off), z = Math.round(o.z + o.nz * off); const r = Math.abs(o.nx) > Math.abs(o.nz) ? 1 : 0; const p = { k, x, z, r };
        const f = footprint(p, 0); if (fake.some(q => overlap(f, footprint(q, -.04)))) { if (fake.some(q => Math.hypot(q.x - x, q.z - z) < 1.2)) { spot = 'have'; break; } continue; }
        const why = checkPlace(B, p); if (!why || /^Need/.test(why) || /Step back/.test(why)) { spot = p; break; } }
      if (spot && spot !== 'have') { list.push(spot); fake.push(spot); n++; } });
    return { list, cost: list.reduce((a, p) => a + PIECES[p.k].cost, 0) };
  }
  function quickFortify() {
    const B = mine(); if (!B) return 0; const F = fortifyPlan(); if (!F.list.length) { toast('Your house is already fortified', 1.6); return 0; }
    if (!pay(F.cost, 'Quick Fortify ($' + F.cost + ' for ' + F.list.length + ' pieces)')) return 0; let n = 0;
    for (const s2 of F.list) { const p = Object.assign({ id: newId(), hp: PIECES[s2.k].hp }, s2); sendOp(B, { op: 'add', p }); n++; }
    toast('Quick Fortify: ' + n + ' pieces built (-$' + F.cost + ')', 2); return n;
  }
  const fixCost = (p) => Math.max(5, Math.ceil((1 - p.hp / PIECES[p.k].hp) * PIECES[p.k].cost * .5));
  function repairList() { const out = []; for (const B of bases.values()) { if (!canBuild(B)) continue; for (const p of B.L.p) if (p.hp < PIECES[p.k].hp - 1) out.push({ B, p, c: fixCost(p) }); } return out; }
  function repairAll() { const R = repairList(); if (!R.length) { toast('Nothing to repair', 1.4); return 0; } const tot = R.reduce((a, q) => a + q.c, 0); if (!pay(tot, 'Repair all')) return 0; for (const q of R) sendOp(q.B, { op: 'fix', id: q.p.id }); toast('Repaired ' + R.length + ' piece' + (R.length > 1 ? 's' : '') + ' (-$' + tot + ')', 1.6); return R.length; }

  // ---------- first-time tip card (once) ----------
  const TIP_KEY = 'atq.town.base.tip.v1'; let tipEl = null;
  function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }
  function showTip() { let seen = false; try { seen = !!localStorage.getItem(TIP_KEY); } catch (e) { /* private */ } if (seen || tipEl) return; try { localStorage.setItem(TIP_KEY, '1'); } catch (e) { /* private */ }
    tipEl = css(document.createElement('div'), 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:32;background:rgba(16,18,22,.94);color:#fff;border:3px solid #ffd23c;border-radius:16px;padding:14px 18px;font:700 15px system-ui,sans-serif;line-height:1.6;min-width:240px;text-align:left'); tipEl.id = 'tbTip';
    tipEl.innerHTML = '<div style="text-align:center;font-size:18px;margin-bottom:6px">🏠 Build your base</div><div>1️⃣ Claim a house</div><div>2️⃣ Tap a piece icon to build it</div><div>3️⃣ Survive the zombies!</div>';
    const b = css(document.createElement('button'), 'display:block;margin:10px auto 0;min-width:120px;min-height:54px;font:800 18px system-ui,sans-serif;border-radius:12px;border:0;background:#3cc85a;color:#fff'); b.textContent = 'Got it!'; b.addEventListener('click', hideTip); tipEl.append(b); root.append(tipEl); }
  function place() { const B = mine(); tickGhost(); if (!B || !BM.ok) { toast(BM.why || 'Cannot build here', 1.6); return false; } const S = PIECES[BM.k]; if (!pay(S.cost, S.name)) return false; if (!BM.p) return false; const p = Object.assign({ id: newId(), hp: S.hp }, BM.p); if (p.k === 'turret') p.a = 0; sendOp(B, { op: 'add', p }); toast(S.name + ' built (-$' + S.cost + ')' + (p.k === 'turret' ? ' · load it with ammo' : ''), 1.6); BM.tx = BM.tz = null; return true; }
  function invite(who) { const B = mine(); if (!B) return; let best = who && who.av ? who : null, bd = 8; if (!best) for (const r of remotes.values()) { if (!r.av) continue; const d = Math.hypot(r.x - me.x, r.z - me.z); if (d < bd) { bd = d; best = r; } } if (!best) { toast('Stand next to a friend to invite them as a co-builder', 2.2); return; } const k = keyOfRemote(best); const on = !B.L.allies.includes(k); sendOp(B, { op: 'ally', k, on }); toast(on ? (best.name || 'Survivor') + ' can now build, repair and open your gates' : (best.name || 'Survivor') + ' removed from your base', 2.2); }
  // tap the ground to move the ghost (short tap only: drags still turn the camera)
  const RC = new THREE.Raycaster(), NDC = new THREE.Vector2(); let down = null;
  const pd = (e) => { if (BM.on) down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  const pu = (e) => { if (!BM.on || !down) return; const d = down; down = null; if (performance.now() - d.t > 300 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || !cam) return; const r = canvas.getBoundingClientRect(); NDC.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); RC.setFromCamera(NDC, cam); const o2 = RC.ray.origin, dv = RC.ray.direction; if (dv.y > -.02) return; const t = (ground(me.x, me.z) - o2.y) / dv.y; const x = o2.x + dv.x * t, z = o2.z + dv.z * t; if (Math.hypot(x - me.x, z - me.z) > 9) { toast('Tap closer to you', 1.2); return; } if (!BM.sel) return; BM.tx = Math.round(x); BM.tz = Math.round(z); BM.ax = BM.az = null; };
  if (canvas) { canvas.addEventListener('pointerdown', pd); canvas.addEventListener('pointerup', pu); }

  // ---------- hand-button actions ----------
  function claim(h) { if (mine() && mine().L.hid) { toast('You already have a base plot', 1.6); return false; } for (const B of bases.values()) if (B.L.hid === h.cfg.id) { toast('That plot belongs to ' + nameOf(B.owner) + ' base', 1.8); return false; } const B = baseOf(myKey(), true); B.L.hid = h.cfg.id; B.L.name = (myName && myName()) || 'Survivor'; B.clan = (getClan && getClan()) || null; B.shown = true; plotLine(B); markSave(); broadcast(); toast('Base plot claimed! Tap a piece icon to build', 2.4); setBuild(true); sfx('door_open', me.x, me.z, .5); return true; }
  function abandon() { const B = mine(); if (!B) return; dropBase(myKey()); setBuild(false); wr(null); saveT = .1; broadcast(); toast('Base abandoned', 1.6); }
  function nearPiece(px, pz, maxD = 1.8) { let best = null, bd = maxD; for (const B of bases.values()) for (const p of B.L.p) { const f = footprint(p, 0); const qx = Math.max(f.x0, Math.min(px, f.x1)), qz = Math.max(f.z0, Math.min(pz, f.z1)); const d = Math.hypot(px - qx, pz - qz); if (d < bd) { bd = d; best = [B, p, d]; } } return best; }
  function acts(px, pz) {
    const L = []; if (me.drv || me.ride || me.rest || me.dead > 0) return L; const my = mine();
    if (my && my.L.hid) { const P = plotOf(my); if (inPlot(P, px, pz) && !insideB(px, pz)) L.push({ label: BM.on ? 'Close Build menu' : '🔨 Build ($' + cash() + ')', d: 1.9, alt: 1, dur: 0, tb: 'menu', run: () => setBuild(!BM.on) }); }
    else { for (const h of houses()) { const R = h.rect; if (px < R.x0 - 3 || px > R.x1 + 3 || pz < R.z0 - 3 || pz > R.z1 + 3) continue; if (insideB(px, pz)) continue; const taken = [...bases.values()].find(B => B.L.hid === h.cfg.id); if (taken) { if (canBuild(taken)) L.push({ label: '🔨 Help build ' + nameOf(taken.owner) + ' base', d: 1.95, alt: 1, dur: 0, run: () => toast('Walk up to a piece to repair it, upgrade walls or load turrets', 2.2) }); continue; } L.push({ label: '🏠 Claim this house as your base (tap)', d: 1.95, alt: 1, dur: 0, tb: 'claim', run: () => claim(h) }); showTip(); break; } }
    if (my && my.L.hid) for (const r of remotes.values()) { if (!r.av) continue; const d = Math.hypot(r.x - px, r.z - pz); if (d > 3.2) continue; const k = keyOfRemote(r), on = !my.L.allies.includes(k); L.push({ label: on ? '🤝 Invite ' + (r.name || 'Survivor') + ' to build your base' : '🤝 Remove ' + (r.name || 'Survivor') + ' from your base', d: d + .4, alt: 1, dur: 0, tb: 'invite', run: () => invite(r) }); break; }
    const np = nearPiece(px, pz); if (np) { const [B, p, d] = np; const S = PIECES[p.k]; const friend = canBuild(B) || isFriendOf(B, meWho());
      if (p.hp < S.hp - 1) { const c = Math.max(5, Math.ceil((1 - p.hp / S.hp) * S.cost * .5)); L.push({ label: 'Repair ' + S.name.toLowerCase() + ' ' + Math.round(p.hp / S.hp * 100) + '% (+$' + c + ')', d: d - .2, dur: .9, tb: 'fix', run: () => { if (pay(c, 'Repair')) { sendOp(B, { op: 'fix', id: p.id }); toast(S.name + ' repaired', 1.4); } } }); }
      if (canBuild(B) && p.k === 'wall') L.push({ label: 'Upgrade to metal wall ($' + (PIECES.metal.cost) + ')', d: d + .05, alt: 1, dur: 1, tb: 'up', run: () => { if (pay(PIECES.metal.cost, 'Metal upgrade')) { sendOp(B, { op: 'up', id: p.id }); toast('Upgraded to a metal wall', 1.4); } } });
      if (friend && p.k === 'turret') { const am = bag.count('ammo_light'); const n = Math.min(AMMO_PACK, am); L.push({ label: 'Load turret ' + (p.a | 0) + ' rds (' + (n ? '+' + n + ' ammo' : '+' + AMMO_PACK + ' for $' + AMMO_PACK) + ')', d: d - .1, dur: .6, tb: 'ammo', run: () => { if ((p.a | 0) >= 300) { toast('Turret is full', 1.2); return; } if (n) { bag.remove('ammo_light', n); try { save && save(); } catch (e) { /* bag */ } sendOp(B, { op: 'ammo', id: p.id, a: (p.a | 0) + n }); } else if (pay(AMMO_PACK, 'Turret ammo')) sendOp(B, { op: 'ammo', id: p.id, a: (p.a | 0) + AMMO_PACK }); else return; toast('Turret loaded: ' + p.a + ' rounds', 1.4); } }); }
      if (canBuild(B) && BM.on) L.push({ label: 'Remove ' + S.name.toLowerCase() + ' (+$' + Math.round(S.cost * .5 * p.hp / S.hp) + ' back)', d: d + .3, alt: 1, dur: .7, tb: 'del', run: () => { const back = Math.round(S.cost * .5 * p.hp / S.hp); sendOp(B, { op: 'del', id: p.id }); if (back) { bag.give('cash', back); try { save && save(); } catch (e) { /* wallet */ } } toast(S.name + ' removed (+$' + back + ')', 1.4); } }); }
    return L;
  }

  // ---------- loop / lifecycle ----------
  let disposed = false, raf = 0, last = performance.now(), menuT = 0;
  function update(dt) {
    if (disposed) return; if (net && net.peers && net.peers.size !== lastPeers) { if (net.peers.size > lastPeers && mine()) setTimeout(broadcast, 400 + Math.random() * 600); lastPeers = net.peers.size; }
    for (const [k, B] of bases) { if (k === myKey()) continue; if (B.peer && net && net.peers && !net.peers.has(B.peer)) dropBase(k); }
    try { zombies(dt); } catch (e) { if (!update._z) { update._z = 1; console.warn('[townbase] zombies', e); } }
    turretsTick(dt); gatesTick(dt);
    if (BM.on && (menuT -= dt) <= 0) { menuT = .1; tickGhost(); }
    if (dirty) rebuildInstances();
    if ((hpT -= dt) <= 0) { hpT = .5; for (const [ow, h] of hpQ) evt({ t: 'tbH', o: ow, h }); hpQ.clear(); }
    if (saveT > 0 && (saveT -= dt) <= 0) cloudSave();
  }
  function loop() { if (disposed) return; if (alive && !alive()) { dispose(); return; } const now = performance.now(); const dt = Math.min(.1, (now - last) / 1000); last = now; try { update(dt); } catch (e) { if (!loop._w) { loop._w = 1; console.warn('[townbase]', e); } } raf = requestAnimationFrame(loop); }
  raf = requestAnimationFrame(loop);
  function mini(g, X, Z2) { for (const B of bases.values()) { const P = plotOf(B); if (!P) continue; g.strokeStyle = B.owner === myKey() ? '#ffd23c' : '#9ad0ff'; g.lineWidth = 1; g.strokeRect(X(P.x0), Z2(P.z0), X(P.x1) - X(P.x0), Z2(P.z1) - Z2(P.z0)); g.fillStyle = '#c8955a'; for (const p of B.L.p) g.fillRect(X(p.x) - 1, Z2(p.z) - 1, 2, 2); } }
  function dispose() { if (disposed) return; disposed = true; cancelAnimationFrame(raf); clearTimeout(qT); if (saveT > 0) cloudSave(); try { if (canvas) { canvas.removeEventListener('pointerdown', pd); canvas.removeEventListener('pointerup', pu); } } catch (e) { /* dom */ } try { BM.el && BM.el.remove(); hideTip(); } catch (e) { /* dom */ } for (const B of bases.values()) { for (const rt of B.live.values()) freeCol(rt.c); if (B.line) B.line.geometry.dispose(); } bases.clear(); gates.length = 0; turrets.length = 0; try { for (const k in ims) ims[k].dispose(); scene.remove(grp); grp.clear(); A.dispose(); } catch (e) { /* gl */ } if (ACTIVE === api) ACTIVE = null; }
  const api = { acts, update, onEvt, mini, dispose, getBaseTargets, damageBasePiece, claim, abandon, place, setBuild, invite, pick, confirmPlace, cancelPick, quickFortify, fortifyPlan, repairAll, repairList, showTip, build: BM, bases, mine, myKey, broadcast, footprint, checkPlace: p => { const B = mine(); return B ? checkPlace(B, p) : 'no base'; }, plotOf: () => plotOf(mine()), counts: () => { const o = {}; for (const k in ims) o[k] = ims[k].count; return o; }, sendOp: (op) => { const B = mine(); return B ? sendOp(B, op) : false; }, isFriend: (k) => isFriendOf(mine(), { key: k }), get disposed() { return disposed; } };
  ACTIVE = api; load();
  return api;
}
