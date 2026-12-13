// Locked Vaults & Secret Loot Rooms in online free roam (Quiet Falls). Lone Keem Studios — original code, original cartoon models (no logos).
// Three high-value rooms at real landmarks: the Bank Vault on Main Street (round steel door + spin wheel), the Police Armory beside the
// police station (reinforced steel grate) and the Hospital Supply Room beside Quiet Falls General (red-cross security door).
// · Crack one open with a Vault Keycard (instant) or pry it with a Crowbar (hold the interact button 2.5 s, noisy: draws the dead).
//   With neither, the prompt says "Locked — needs Keycard or Crowbar".
// · Host-authoritative like supply drops (lowest player id): one 'vlreq' -> one 'vlopen' broadcast, so every phone in the room swings the
//   same door open. Late joiners get one 'vlsync'. Re-lock + restock is a local timer from the open moment (COOLDOWN_S), so no extra traffic.
// · Inside: cash stacks, a rare gun case, med kits and grenades. Everybody in the room can grab ONE share per opening (rolled from the
//   opening seed + their player id: same roll on every phone, nothing but the open event is ever sent).
// · Keycards: ~3.5 % of the zombies YOU kill drop one, supply crates and duffel bags can hold one, and one glows near each vault
//   (each player's own pickup, back 4 minutes after you take it).
// Phone budget: every mesh uses module-level shared geometries / materials (built once per town visit, all freed on exit), no lights
// (emissive + basic materials only), groups hidden beyond 150 m, no per-frame allocations.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ITEMS } from './loot.js';

export const VL = { REACH: 2.7, PRY_S: 2.5, KEY_S: .4, GRAB_S: .7, LOOT_REACH: 3.2, COOLDOWN_S: 240, CLAIM_TIMEOUT: 3000, CARD_CHANCE: .035, CARD_TTL: 75, CARD_MAX: 3, CARD_RESPAWN_S: 240, CARD_TAKE: 1.1, FAR: 150 };
/** Room footprint (local): width RW along local x, depth RD along local z, the door on the local +z face. ry turns local +z to the world facing. */
const RW = 5, RD = 4, RH = 3.7, DW = 2.0, DH = 2.45, TH = .3, OPEN_S = 1.8, CLOSE_S = 1.3;
export const VAULTS = [
  { id: 'bank', kind: 'bank', name: 'Bank Vault', near: 'Main Street', sign: 'BANK VAULT', x: 12.5, z: 123, ry: 0, card: [5.5, 129.6], guns: ['handcannon', 'sniper', 'auto12', 'saw', 'launcher', 'lever'], med: 2, gren: 2, cash: [1000, 1500] },
  { id: 'police', kind: 'police', name: 'Police Armory', near: 'the Police Station', sign: 'POLICE ARMORY', x: 128.5, z: 35, ry: Math.PI, card: [121, 30.2], guns: ['saw', 'auto12', 'rifle', 'sniper', 'launcher', 'handcannon'], med: 2, gren: 4, cash: [800, 1300] },
  { id: 'hosp', kind: 'hosp', name: 'Hospital Supply Room', near: 'Quiet Falls General', sign: 'SUPPLY ROOM', x: -117, z: -42, ry: Math.PI / 2, card: [-112.5, -49], guns: ['crossbow', 'lever', 'handcannon', 'sniper', 'auto12', 'saw'], med: 5, gren: 1, cash: [800, 1200] },
];
const WEAPON_AMMO = { sniper: ['ammo_rifle', 40], saw: ['ammo_rifle', 150], auto12: ['ammo_shell', 40], handcannon: ['ammo_light', 60], lever: ['ammo_rifle', 60], launcher: ['ammo_gl', 10], crossbow: ['ammo_bolt', 24], rifle: ['ammo_rifle', 100], smg: ['ammo_light', 120] };
const KIND_COL = { bank: { wall: '#9a9ea4', trim: '#d9b44a', door: '#b9bec4', sign: '#2a2410', signFg: '#ffd76a', icon: '#ffcf4a' }, police: { wall: '#5d6878', trim: '#2a5bff', door: '#7d858e', sign: '#1c2a44', signFg: '#cfe0ff', icon: '#4a8bff' }, hosp: { wall: '#e8e7e1', trim: '#c4271f', door: '#f4f4f0', sign: '#ffffff', signFg: '#c4271f', icon: '#ff4a40' } };

function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffled(pool, r) { const p = pool.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; }
/** What vault V holds for one player (seed = the opening seed + player id). Same input -> same loot on every phone.
 *  Big cash stack, the first gun of the vault's pool you do not own (+ generous ammo), med kits, bandages, grenades, extra ammo, sometimes a spare keycard. */
export function rollVaultLoot(V, seed, owned) {
  const r = rng(hash('vl:' + V.id + ':' + seed)); const own = new Set((owned || []).filter(Boolean)); const [c0, c1] = V.cash || [800, 1500];
  const out = { cash: c0 + Math.floor(r() * ((c1 - c0) / 10 + 1)) * 10, items: [], weapon: null, dupGun: false };
  const g = shuffled(V.guns, r).find(x => !own.has(x) && ITEMS[x]);
  if (g) { out.weapon = g; out.items.push([g, 1], WEAPON_AMMO[g] || [ITEMS[g].ammo || 'ammo_rifle', 40]); }
  else { out.dupGun = true; out.cash += 250; out.items.push(['ammo_rifle', 80], ['ammo_light', 60], ['ammo_shell', 24]); }
  out.items.push(['medkit', V.med || 2], ['bandage', 3], ['grenade', V.gren || 2]);
  out.items.push(['ammo_rifle', 30 + Math.floor(r() * 31)], ['ammo_light', 30 + Math.floor(r() * 31)]);
  if (r() < .3) out.items.push(['keycard', 1]);
  return out;
}
export function vaultLootText(L) {
  const parts = ['$' + L.cash.toLocaleString('en-US')]; const m = new Map(); for (const [id, n] of L.items) m.set(id, (m.get(id) || 0) + n);
  if (L.weapon) parts.push('🔫 ' + ITEMS[L.weapon].n); if (L.dupGun) parts.push('bonus ammo (you own every vault gun)');
  const ammo = [...m].filter(([id]) => ITEMS[id] && ITEMS[id].cat === 'ammo'); if (ammo.length) parts.push(ammo.map(([id, n]) => n + ' ' + ITEMS[id].n.toLowerCase() + (n > 1 ? 's' : '')).join(', '));
  const mk = m.get('medkit') || 0, bd = m.get('bandage') || 0, gr = m.get('grenade') || 0; const h = []; if (mk) h.push(mk + ' med kit' + (mk > 1 ? 's' : '')); if (bd) h.push(bd + ' bandage' + (bd > 1 ? 's' : '')); if (h.length) parts.push('❤️ ' + h.join(', ')); if (gr) parts.push('💣 ' + gr + ' grenade' + (gr > 1 ? 's' : ''));
  if (m.get('keycard')) parts.push('💳 spare keycard');
  return parts.join(' · ');
}
const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

// ---------- shared geometry + materials (one set per town visit) ----------
let G = null;
function shared() {
  if (G) return G;
  const geo = {}, mat = {}; const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .7, metalness: .1 }, o));
  geo.box = new THREE.BoxGeometry(1, 1, 1);
  geo.disc = new THREE.CylinderGeometry(1.08, 1.08, .32, 28).rotateX(Math.PI / 2); geo.ring = new THREE.TorusGeometry(1.12, .08, 8, 28); geo.wheel = new THREE.TorusGeometry(.38, .045, 6, 20); geo.hub = new THREE.CylinderGeometry(.11, .11, .18, 10).rotateX(Math.PI / 2);
  geo.bolt = new THREE.CylinderGeometry(.06, .06, .12, 6).rotateX(Math.PI / 2); geo.bar = new THREE.CylinderGeometry(.045, .045, DH - .1, 6);
  geo.cash = new RoundedBoxGeometry(.32, .12, .16, 2, .02); geo.case = new RoundedBoxGeometry(1.05, .16, .38, 2, .04); geo.gun = new THREE.BoxGeometry(.8, .07, .1); geo.med = new RoundedBoxGeometry(.38, .26, .22, 2, .04); geo.gren = new THREE.SphereGeometry(.085, 10, 8); geo.gold = new RoundedBoxGeometry(.26, .1, .13, 2, .02);
  geo.card = new RoundedBoxGeometry(.34, .025, .22, 2, .01); geo.glow = new THREE.PlaneGeometry(1, 1); geo.pad = new THREE.RingGeometry(.35, .5, 28).rotateX(-Math.PI / 2);
  const gc = document.createElement('canvas'); gc.width = gc.height = 64; { const x = gc.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const glowTex = new THREE.CanvasTexture(gc);
  for (const [k, C] of Object.entries(KIND_COL)) { mat[k + 'Wall'] = M(C.wall, { roughness: .85 }); mat[k + 'Trim'] = M(C.trim, { metalness: .4, roughness: .45 }); mat[k + 'Door'] = M(C.door, { metalness: .65, roughness: .35 }); }
  mat.floor = M('#4b4f55', { roughness: .9 }); mat.inner = M('#34383d', { roughness: .9 }); mat.steel = M('#c9ced4', { metalness: .8, roughness: .28 }); mat.dark = M('#23272c', { metalness: .4, roughness: .5 });
  mat.red = M('#d3271f', { emissive: '#5a0806', roughness: .5 }); mat.shelf = M('#6b6f74', { metalness: .5, roughness: .5 });
  mat.cash = M('#5cc46a', { emissive: '#2c6a34', roughness: .6 }); mat.band = M('#f1e6b8', { emissive: '#4a4228' }); mat.caseM = M('#2b2f36', { metalness: .3, roughness: .5, emissive: '#0b0d10' }); mat.gunM = M('#15171a', { metalness: .6, roughness: .35, emissive: '#2a1c06' });
  mat.medM = M('#f4f4f2', { emissive: '#3a3a38' }); mat.gold = M('#ffc93a', { emissive: '#6a4a08', metalness: .85, roughness: .25 }); mat.grenM = M('#4d6b2e', { emissive: '#18240c', roughness: .55 });
  mat.lockOn = new THREE.MeshBasicMaterial({ color: '#ff3b30' }); mat.lockOff = new THREE.MeshBasicMaterial({ color: '#37e06a' });
  mat.card = new THREE.MeshBasicMaterial({ color: '#4fe3ff' }); mat.cardGlow = new THREE.MeshBasicMaterial({ map: glowTex, color: '#59e6ff', transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide, fog: false });
  mat.pad = new THREE.MeshBasicMaterial({ color: '#59e6ff', transparent: true, opacity: .55, depthWrite: false }); mat.lootGlow = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffd76a', transparent: true, opacity: .55, depthWrite: false, fog: false });
  G = { geo, mat, glowTex }; return G;
}
function freeShared() { if (!G) return; for (const g of Object.values(G.geo)) g.dispose(); for (const m of Object.values(G.mat)) m.dispose(); G.glowTex.dispose(); G = null; }

const box = (parent, mat, x0, x1, y0, y1, z0, z1) => { const m = new THREE.Mesh(G.geo.box, mat); m.scale.set(x1 - x0, y1 - y0, z1 - z0); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); parent.add(m); return m; };
function labelTex(V, live) { const cv = document.createElement('canvas'); cv.width = 384; cv.height = 96; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; if (live) t.userData.keepCpu = 1; /* redrawn while playing: never CPU-dropped by texMem */ return { cv, t, text: '' }; }
function drawLabel(L, line1, line2, col) { const key = line1 + '|' + line2 + '|' + col; if (L.text === key) return; L.text = key; const x = L.cv.getContext('2d'); x.clearRect(0, 0, 384, 96); x.fillStyle = 'rgba(14,18,24,.82)'; const r = 22; x.beginPath(); x.moveTo(r, 4); x.arcTo(380, 4, 380, 92, r); x.arcTo(380, 92, 4, 92, r); x.arcTo(4, 92, 4, 4, r); x.arcTo(4, 4, 380, 4, r); x.fill();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.font = '800 32px system-ui,sans-serif'; x.fillText(line1, 192, line2 ? 34 : 48, 360); if (line2) { x.fillStyle = '#e8edf2'; x.font = '600 22px system-ui,sans-serif'; x.fillText(line2, 192, 70, 360); } L.t.needsUpdate = true; }

/** One vault room. Local frame: door on +z, room centred on the origin. */
function buildVault(V) {
  const { geo, mat } = shared(); const C = KIND_COL[V.kind]; const g = new THREE.Group(); g.name = 'vault-' + V.id; const wall = mat[V.kind + 'Wall'], trim = mat[V.kind + 'Trim'];
  const hw = RW / 2, hd = RD / 2;
  box(g, mat.floor, -hw, hw, 0, .08, -hd, hd);
  box(g, wall, -hw, hw, 0, RH, -hd, -hd + TH); box(g, wall, -hw, -hw + TH, 0, RH, -hd, hd); box(g, wall, hw - TH, hw, 0, RH, -hd, hd); // back + sides
  box(g, wall, -hw, -DW / 2, 0, RH, hd - TH, hd); box(g, wall, DW / 2, hw, 0, RH, hd - TH, hd); box(g, wall, -DW / 2, DW / 2, DH, RH, hd - TH, hd); // front with the doorway
  box(g, mat.inner, -hw + TH, hw - TH, .08, RH - .05, -hd + TH, -hd + TH + .02); // darker inside of the back wall
  box(g, wall, -hw - .1, hw + .1, RH, RH + .25, -hd - .1, hd + .1); box(g, trim, -hw - .12, hw + .12, RH - .12, RH, -hd - .12, hd + .12); // roof slab + trim band
  box(g, trim, -DW / 2 - .18, -DW / 2, 0, DH + .1, hd, hd + .06); box(g, trim, DW / 2, DW / 2 + .18, 0, DH + .1, hd, hd + .06); box(g, trim, -DW / 2 - .18, DW / 2 + .18, DH, DH + .14, hd, hd + .06); // door frame
  const lamp = box(g, mat.lockOn, -.5, .5, DH + .2, DH + .32, hd + .02, hd + .1); // status strip: red locked / green open
  // keypad / card reader beside the door
  box(g, mat.dark, DW / 2 + .3, DW / 2 + .58, 1.15, 1.55, hd, hd + .07); const led = box(g, mat.lockOn, DW / 2 + .36, DW / 2 + .52, 1.45, 1.5, hd + .07, hd + .09);
  // sign over the door (canvas, own texture)
  const L = labelTex(V); const signMat = new THREE.MeshBasicMaterial({ map: L.t, transparent: true }); const sign = new THREE.Mesh(geo.glow, signMat); sign.scale.set(3.2, .8, 1); sign.position.set(0, RH - .5, hd + .04); g.add(sign);
  { const x = L.cv.getContext('2d'); x.fillStyle = C.sign; x.fillRect(0, 0, 384, 96); x.fillStyle = C.signFg; x.font = '900 46px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(V.sign, 192, 50, 360); L.t.needsUpdate = true; L.text = 'sign'; }
  // interior: steel shelf along the back wall + loot
  box(g, mat.shelf, -1.7, 1.7, .9, .98, -hd + TH, -hd + TH + .75); for (const sx of [-1.6, 1.6]) box(g, mat.shelf, sx - .05, sx + .05, 0, .9, -hd + TH + .05, -hd + TH + .7);
  box(g, mat.shelf, -1.7, 1.7, 1.75, 1.82, -hd + TH, -hd + TH + .5);
  const loot = new THREE.Group(); loot.visible = false; g.add(loot); const ly = .98, lz = -hd + TH + .38;
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(geo.cash, mat.cash); c.position.set(-1.3 + (i % 3) * .36, ly + .06 + Math.floor(i / 3) * .12, lz + .12); loot.add(c); const b = new THREE.Mesh(geo.box, mat.band); b.scale.set(.06, .125, .165); b.position.copy(c.position); loot.add(b); }
  for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(geo.cash, mat.cash); c.position.set(-1.2 + i * .34, 1.82 + .06, -hd + TH + .25); loot.add(c); }
  const cs = new THREE.Mesh(geo.case, mat.caseM); cs.position.set(.15, ly + .08, lz); loot.add(cs); const gun = new THREE.Mesh(geo.gun, mat.gunM); gun.position.set(.15, ly + .2, lz); loot.add(gun); const gun2 = new THREE.Mesh(geo.box, mat.gunM); gun2.scale.set(.12, .18, .08); gun2.position.set(.32, ly + .13, lz); loot.add(gun2);
  for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(geo.med, mat.medM); m.position.set(1.0 + i * .42, ly + .13, lz); loot.add(m); const cx = new THREE.Mesh(geo.box, mat.red); cx.scale.set(.2, .06, .225); cx.position.set(1.0 + i * .42, ly + .27, lz); loot.add(cx); const cy = cx.clone(); cy.scale.set(.06, .061, .225); loot.add(cy); }
  if (V.kind === 'bank') for (let i = 0; i < 5; i++) { const gb = new THREE.Mesh(geo.gold, mat.gold); gb.position.set(-.1 + (i % 3) * .3, 1.82 + .05 + Math.floor(i / 3) * .1, -hd + TH + .25); gb.rotation.y = .1 * (i % 2); loot.add(gb); }
  for (let i = 0; i < 3; i++) { const q = new THREE.Mesh(geo.gren, mat.grenM); q.position.set(.75 + i * .2, 1.82 + .085, -hd + TH + .25); loot.add(q); }
  const glow = new THREE.Mesh(geo.glow, mat.lootGlow); glow.scale.set(3.6, 1.4, 1); glow.position.set(0, 1.25, -hd + TH + .06); loot.add(glow);
  // the door (pivot group so each kind can swing / slide)
  const pivot = new THREE.Group(); g.add(pivot); const door = new THREE.Group(); pivot.add(door); let wheel = null;
  if (V.kind === 'bank') { // round steel vault door hinged on the left, spin wheel in the middle
    pivot.position.set(-DW / 2 - .05, 0, hd + .2); door.position.set(DW / 2 + .05, DH / 2 + .02, 0);
    const d = new THREE.Mesh(geo.disc, mat.bankDoor); d.scale.set(1, 1.12, 1); door.add(d); const rg = new THREE.Mesh(geo.ring, mat.steel); rg.scale.set(1, 1.12, 1); rg.position.z = .14; door.add(rg);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const b = new THREE.Mesh(geo.bolt, mat.steel); b.position.set(Math.cos(a) * .9, Math.sin(a) * .98, .18); door.add(b); }
    wheel = new THREE.Group(); wheel.position.z = .26; door.add(wheel); wheel.add(new THREE.Mesh(geo.wheel, mat.steel)); wheel.add(new THREE.Mesh(geo.hub, mat.bankTrim));
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(geo.box, mat.steel); s.scale.set(.82, .05, .05); s.rotation.z = i * Math.PI / 3; wheel.add(s); }
  } else if (V.kind === 'police') { // reinforced steel grate gate, hinged on the left
    pivot.position.set(-DW / 2, 0, hd + .1); door.position.x = DW / 2; box(door, mat.policeDoor, -DW / 2, DW / 2, DH - .12, DH - .02, -.05, .05); box(door, mat.policeDoor, -DW / 2, DW / 2, .02, .12, -.05, .05);
    for (const y of [.8, 1.6]) box(door, mat.policeDoor, -DW / 2, DW / 2, y - .04, y + .04, -.05, .05); for (const sx of [-1, 1]) box(door, mat.policeDoor, sx * DW / 2 - .06, sx * DW / 2 + .06, .02, DH - .02, -.06, .06);
    for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(geo.bar, mat.steel); b.position.set(-DW / 2 + .2 + i * (DW - .4) / 8, DH / 2, 0); door.add(b); }
    box(door, mat.policeTrim, -.35, .35, 1.12, 1.28, .06, .1); // blue lock plate
  } else { // hospital: white double security doors with a red cross across both halves, each half slides along the front wall
    pivot.position.set(0, 0, hd + .08); const right = new THREE.Group(); pivot.add(right);
    for (const [P, sx] of [[door, -1], [right, 1]]) { const x0 = sx < 0 ? -DW / 2 : 0, x1 = sx < 0 ? 0 : DW / 2;
      box(P, mat.hospDoor, x0 + (sx > 0 ? .01 : 0), x1 - (sx < 0 ? .01 : 0), .02, DH - .02, -.06, .06); box(P, mat.steel, x0, x1, DH - .2, DH - .12, .06, .08);
      box(P, mat.red, sx < 0 ? -.45 : 0, sx < 0 ? 0 : .45, 1.32, 1.56, .06, .08); box(P, mat.red, sx < 0 ? -.12 : 0, sx < 0 ? 0 : .12, 1.0, 1.88, .06, .08); }
    box(door, mat.dark, -.9, -.7, 1.0, 1.25, .06, .1); door.userData.right = right;
  }
  // floating status tag (own small canvas, redrawn at most once a second)
  const SL = labelTex(V, true); const stMat = new THREE.SpriteMaterial({ map: SL.t, transparent: true, depthWrite: false }); const st = new THREE.Sprite(stMat); st.scale.set(2.4, .6, 1); st.position.set(0, RH + .7, hd); st.renderOrder = 5; g.add(st);
  g.userData = { lamp, led, loot, pivot, door, wheel, L, signMat, glow, SL, stMat, st };
  return g;
}

/** ctx: { scene, net, me, col, bag, toast, aud, enabled(), myName(), owned(), syncBag(), payCash(n), heightAt(x,z), places, feed(html, mine), noise(x,z,r), refreshHud(), cam(), grassScan(g), grassUnscan(g) } */
export function attachVaults(ctx) {
  const { scene, net, me, col, bag } = ctx; const now = () => performance.now(); const stats = { opened: 0, grabbed: 0, relocked: 0, sent: 0, recv: 0, cards: 0, cardsTaken: 0 };
  const on = () => { try { return !!ctx.enabled(); } catch (e) { return false; } };
  const isHost = () => { for (const id of net.peers.keys()) if (String(id) < String(net.id)) return false; return true; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = e => { stats.sent++; try { net.evt(e); } catch (er) { /* net */ } };
  const toast = (t, s) => { try { ctx.toast(t, s); } catch (e) { /* toast */ } };
  const feed = (h, mine) => { try { ctx.feed && ctx.feed(h, mine); } catch (e) { /* feed */ } };
  const list = []; const byId = new Map(); const known = new Set(); let t = 0;
  // world-space point in front of the door (where you stand) and the room centre
  const toW = (V, lx, lz) => { const s = Math.sin(V.ry), c = Math.cos(V.ry); return [V.x + lx * c + lz * s, V.z - lx * s + lz * c]; };
  const aabb = (V, x0, x1, z0, z1) => { const a = toW(V, x0, z0), b = toW(V, x1, z1); return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]; };
  for (const V of VAULTS) {
    const g = buildVault(V); let y = 0; try { y = ctx.heightAt(V.x, V.z) || 0; } catch (e) { y = 0; } if (!Number.isFinite(y)) y = 0; g.position.set(V.x, y, V.z); g.rotation.y = V.ry; scene.add(g); g.updateMatrixWorld(true); try { ctx.grassScan && ctx.grassScan(g); } catch (e) { /* grass field: no blades on the vault floor */ }
    const hw = RW / 2, hd = RD / 2; const cols = [];
    const addC = (x0, x1, z0, z1, tag) => { try { const r = aabb(V, x0, x1, z0, z1); const c = col.add(r[0], r[1], r[2], r[3], tag, true); cols.push(c); return c; } catch (e) { return null; } };
    addC(-hw, hw, -hd, -hd + TH, 'wall'); addC(-hw, -hw + TH, -hd, hd, 'wall'); addC(hw - TH, hw, -hd, hd, 'wall'); addC(-hw, -DW / 2, hd - TH, hd, 'wall'); addC(DW / 2, hw, hd - TH, hd, 'wall');
    const doorC = addC(-DW / 2, DW / 2, hd - TH, hd + .1, 'vaultdoor');
    const front = toW(V, 0, hd + 1.1), inside = toW(V, 0, -.3);
    const S = { V, g, cols, doorC, front, inside, y, open: 0, animFrom: 0, animAt: 0, state: 'locked', seed: '', by: null, byName: '', until: 0, taken: false, pend: 0, loot: null, card: { x: V.card[0], z: V.card[1], g: null, back: 0 } };
    list.push(S); byId.set(V.id, S);
    try { const P = ctx.places; if (P && !P.some(p => p.id === 'vault-' + V.id)) P.push({ id: 'vault-' + V.id, name: (V.kind === 'bank' ? '🏦 ' : V.kind === 'police' ? '🛡️ ' : '➕ ') + V.name, x: front[0], z: front[1], group: 'mainland', vault: true }); } catch (e) { /* map */ }
  }
  // ---------- keycard pickups (local to this phone) ----------
  const cards = []; // { x, z, g, ttl (s, Infinity for landmark cards), S? }
  function cardMesh(x, z) { const { geo, mat } = shared(); const g = new THREE.Group(); g.name = 'vaultKeycard'; let y = 0; try { y = ctx.heightAt(x, z) || 0; } catch (e) { y = 0; } g.position.set(x, Number.isFinite(y) ? y : 0, z);
    const c = new THREE.Mesh(geo.card, mat.card); c.position.y = .55; c.rotation.x = .5; g.add(c); const gl = new THREE.Mesh(geo.glow, mat.cardGlow); gl.scale.setScalar(1.1); gl.position.y = .55; g.add(gl); const pad = new THREE.Mesh(geo.pad, mat.pad); pad.position.y = .04; g.add(pad);
    g.userData = { c, gl }; scene.add(g); return g; }
  function addCard(x, z, ttl, S) { if (!S) { const loose = cards.filter(k => !k.S); if (loose.length >= VL.CARD_MAX) dropCard(loose[0]); } const k = { x, z, g: cardMesh(x, z), ttl, S: S || null, t0: t }; cards.push(k); stats.cards++; if (S) S.card.g = k; return k; }
  function dropCard(k) { const i = cards.indexOf(k); if (i >= 0) cards.splice(i, 1); try { scene.remove(k.g); } catch (e) { /* gl */ } if (k.S) { k.S.card.g = null; } }
  function takeCard(k) { dropCard(k); if (k.S) k.S.card.back = t + VL.CARD_RESPAWN_S; bag.give('keycard', 1); stats.cardsTaken++; try { ctx.syncBag(); } catch (e) { /* bag */ } try { ctx.aud && ctx.aud.pickup && ctx.aud.pickup(); } catch (e) { /* aud */ }
    toast('💳 Vault Keycard picked up (' + bag.count('keycard') + ') · opens the Bank Vault, Police Armory or Hospital Supply Room', 3.5); }
  /** zombie I killed: small chance to drop a keycard where it fell */
  function onKill(z) { if (!on() || !z || !z.root) return; if (Math.random() >= VL.CARD_CHANCE) return; const p = z.root.position; addCard(p.x, p.z, VL.CARD_TTL); toast('💳 A zombie dropped a glowing Vault Keycard!', 2.2); }
  // ---------- open / re-lock ----------
  const has = { key: () => bag.count('keycard') > 0, pry: () => bag.count('crowbar') > 0 };
  function request(S, how) {
    if (!S || S.state !== 'locked' || S.pend || !on()) return; if (how === 'key' && !has.key()) return; if (how === 'pry' && !has.pry()) return; S.pend = now();
    if (isHost()) grant(S, net.id, ctx.myName(), how); else send({ t: 'vlreq', v: S.V.id, how });
  }
  function grant(S, by, name, how) { if (!S || S.state !== 'locked') return; const seed = (String(by || 'x').slice(0, 6)) + '-' + Date.now().toString(36); send({ t: 'vlopen', v: S.V.id, by, name: name || 'Someone', how, seed }); opened(S, by, name, how, seed, 0); }
  function opened(S, by, name, how, seed, el) {
    S.state = 'open'; S.seed = seed; S.by = by; S.byName = name || 'Someone'; S.until = now() + Math.max(5, VL.COOLDOWN_S - (el || 0)) * 1000; S.taken = false; S.pend = 0; S.loot = null; stats.opened++;
    S.animFrom = el > 0 ? 1 : S.open; S.animAt = now(); if (el > 0) S.open = 1; try { col.set(S.doorC, false); } catch (e) { /* col */ }
    const mine = by === net.id; const V = S.V;
    if (mine && how === 'key') { bag.remove('keycard', 1); try { ctx.syncBag(); } catch (e) { /* bag */ } }
    if (!el) { const d = Math.round(Math.hypot(me.x - S.front[0], me.z - S.front[1]));
      if (mine) toast((V.kind === 'bank' ? '🏦 ' : V.kind === 'police' ? '🛡️ ' : '➕ ') + V.name + ' cracked open! Grab the loot inside', 3.5); else toast('🔓 ' + esc(name) + ' cracked the ' + V.name + ' open' + (d > 20 ? ' (' + d + ' m away)' : '') + '! Get your share', 3.5);
      feed('<i>VAULT</i><b>' + esc(mine ? (ctx.myName() || 'You') : name) + '</b> ' + (how === 'pry' ? 'pried open' : 'unlocked') + ' the <b>' + esc(V.name) + '</b>', mine);
      try { ctx.aud && ctx.aud.pickup && ctx.aud.pickup(); } catch (e) { /* aud */ } }
  }
  function relock(S) { S.animFrom = S.open; S.animAt = now(); S.state = 'locked'; S.seed = ''; S.by = null; S.taken = false; S.loot = null; S.pend = 0; stats.relocked++;
    if (!(Math.hypot(me.x - S.front[0], me.z - S.front[1]) < 1.6)) try { col.set(S.doorC, true); } catch (e) { /* col */ }
    toast('🔒 The ' + S.V.name + ' re-locked & restocked · bring a Keycard or Crowbar to raid it again!', 4); feed('<i>VAULT</i><b>' + esc(S.V.name) + '</b> restocked', false); }
  const owned = () => { const o = []; try { for (const k of Object.keys(ITEMS)) if ((ITEMS[k].gun || ITEMS[k].melee) && bag.count(k) > 0) o.push(k); } catch (e) { /* bag */ } try { o.push(...(ctx.owned() || [])); } catch (e) { /* owned */ } return o; };
  const lootFor = S => S.loot || (S.loot = rollVaultLoot(S.V, S.seed + ':' + net.id, owned()));
  function grab(S) {
    if (!S || S.state !== 'open' || S.taken) return; const L = lootFor(S); S.taken = true; stats.grabbed++;
    try { ctx.payCash(L.cash); } catch (e) { /* cash */ }
    for (const [id, n] of L.items) { const I = ITEMS[id]; if (!I || !(n > 0)) continue; if ((I.gun || I.melee) && bag.count(id) > 0) { if (I.ammo && ITEMS[I.ammo]) bag.give(I.ammo, 30); continue; } bag.give(id, n); }
    try { ctx.syncBag(); } catch (e) { /* bag */ } try { ctx.refreshHud && ctx.refreshHud(); } catch (e) { /* hud */ } try { ctx.aud && ctx.aud.pickup && ctx.aud.pickup(); } catch (e) { /* aud */ }
    try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'vaults', n: 1 } })); } catch (e) { /* stats */ }
    toast('💰 ' + S.V.name + ' loot: ' + vaultLootText(L), 6.5); feed('<i>VAULT</i><b>' + esc(ctx.myName() || 'You') + '</b> looted <b>$' + L.cash.toLocaleString('en-US') + '</b> from the ' + esc(S.V.name), true);
  }
  // ---------- network ----------
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('vl')) return false; stats.recv++; if (!on()) return true;
    const S = byId.get(e.v);
    if (e.t === 'vlreq') { if (isHost() && S) { const p = net.peers.get(from); grant(S, from, (p && p.name) || 'Someone', e.how === 'pry' ? 'pry' : 'key'); } }
    else if (e.t === 'vlopen') { if (S && S.state === 'locked') opened(S, e.by, e.name, e.how, String(e.seed || ''), 0); else if (S && S.pend) S.pend = 0; }
    else if (e.t === 'vlsync') { if (e.to && e.to !== net.id) return true; for (const o of e.list || []) { const Q = byId.get(o.v); if (Q && Q.state === 'locked') opened(Q, o.by, o.name, 'sync', String(o.seed || ''), Math.max(.1, +o.el || 0)); } }
    return true;
  }
  // ---------- per frame ----------
  function update(dt) {
    t += dt; const n = now(); const run = on();
    // late joiners: the host hands a new player every open vault once
    for (const id of net.peers.keys()) if (!known.has(id)) { known.add(id); if (run && isHost()) { const L = []; for (const S of list) if (S.state === 'open') L.push({ v: S.V.id, by: S.by, name: S.byName, seed: S.seed, el: Math.round(VL.COOLDOWN_S - (S.until - n) / 1000) }); if (L.length) send({ t: 'vlsync', to: id, list: L }); } }
    for (const id of [...known]) if (!net.peers.has(id)) known.delete(id);
    for (const S of list) {
      const U = S.g.userData; const far = Math.hypot(me.x - S.V.x, me.z - S.V.z) > VL.FAR; S.g.visible = run && !far;
      if (S.pend && n - S.pend > VL.CLAIM_TIMEOUT && S.state === 'locked') { S.pend = 0; toast('Could not reach the host. Try again', 1.4); }
      if (S.state === 'open' && n >= S.until) relock(S);
      if (S.state === 'locked' && S.doorC && !S.doorC.active && S.open < .05 && !(Math.hypot(me.x - S.front[0], me.z - S.front[1]) < 1.2 || Math.hypot(me.x - S.V.x, me.z - S.V.z) < 2.4)) try { col.set(S.doorC, true); } catch (e) { /* col */ }
      const want = S.state === 'open' ? 1 : 0; { const el = (n - (S.animAt || 0)) / 1000; S.open = want ? Math.min(1, S.animFrom + el / OPEN_S) : Math.max(0, S.animFrom - el / CLOSE_S); } // wall-clock, so slow phones still finish on time
      if (far) continue; const k = S.open, e = k * k * (3 - 2 * k);
      if (S.V.kind === 'bank') { U.pivot.rotation.y = -1.95 * e; if (U.wheel) U.wheel.rotation.z = (want ? Math.min(1, k * 3) : k) * Math.PI * 4; }
      else if (S.V.kind === 'police') U.pivot.rotation.y = -1.75 * e;
      else { U.door.position.x = -e * (DW / 2 - .02); U.door.userData.right.position.x = e * (DW / 2 - .02); }
      const isOpen = S.state === 'open'; U.lamp.material = isOpen ? G.mat.lockOff : G.mat.lockOn; U.led.material = U.lamp.material;
      { const dd = Math.hypot(me.x - S.V.x, me.z - S.V.z); U.st.visible = dd < 70; if (U.st.visible) { if (isOpen) drawLabel(U.SL, S.taken ? 'LOOTED' : 'OPEN · LOOT INSIDE', 'Re-locks in ' + fmt((S.until - n) / 1000), S.taken ? '#9fb0bf' : '#37e06a'); else drawLabel(U.SL, '🔒 ' + S.V.name.toUpperCase(), 'Keycard or Crowbar', KIND_COL[S.V.kind].icon); } }
      U.loot.visible = isOpen && !S.taken && k > .25; if (U.loot.visible) U.glow.material.opacity = .4 + .2 * Math.sin(t * 3);
    }
    // keycards: landmark cards respawn, loose cards expire, everything spins; walk over one to take it
    for (const S of list) if (run && !S.card.g && t >= S.card.back) addCard(S.card.x, S.card.z, Infinity, S);
    for (const k of [...cards]) { const age = t - k.t0; if (age > k.ttl) { dropCard(k); continue; } const U = k.g.userData; U.c.rotation.y = t * 2.2; U.c.position.y = .55 + Math.sin(t * 2.6 + k.x) * .08; U.gl.position.y = U.c.position.y; U.gl.quaternion.copy(camQ()); k.g.visible = run && (k.ttl - age > 4 || Math.floor(t * 6) % 2 === 0);
      if (run && me.dead <= 0 && !me.drv && !me.ride && Math.hypot(me.x - k.x, me.z - k.z) < VL.CARD_TAKE) takeCard(k); }
  }
  const _q = new THREE.Quaternion(); const camQ = () => { try { const c = ctx.cam && ctx.cam(); if (c) return c.getWorldQuaternion(_q); } catch (e) { /* cam */ } return _q; };
  /** interact entries near (px, pz) */
  function acts(px, pz) {
    const L = []; if (!on()) return L;
    for (const S of list) { const V = S.V;
      const dF = Math.hypot(S.front[0] - px, S.front[1] - pz), dI = Math.hypot(S.inside[0] - px, S.inside[1] - pz);
      if (S.state === 'locked') { if (dF > VL.REACH || S.pend) continue;
        if (has.key()) { L.push({ label: 'Unlock ' + V.name + ' with Keycard', d: dF - .5, dur: VL.KEY_S, run: () => request(S, 'key') }); if (has.pry()) L.push({ label: 'Pry open ' + V.name + ' (Crowbar)', d: dF - .4, alt: 1, dur: VL.PRY_S, run: () => { request(S, 'pry'); try { ctx.noise && ctx.noise(S.front[0], S.front[1], 34); } catch (e) { /* noise */ } } }); }
        else if (has.pry()) L.push({ label: 'Pry open ' + V.name + ' (Crowbar)', d: dF - .5, dur: VL.PRY_S, run: () => { request(S, 'pry'); try { ctx.noise && ctx.noise(S.front[0], S.front[1], 34); } catch (e) { /* noise */ } } });
        else L.push({ label: '🔒 ' + V.name + ' locked — needs Keycard or Crowbar', d: dF - .5, run: () => toast('🔒 Locked — needs a Vault Keycard or a Crowbar. Keycards drop from zombies & supply crates and glow near each vault; crowbars turn up in garages, sheds and car trunks.', 4.5) });
      } else if (S.state === 'open' && !S.taken && S.open > .5 && Math.min(dI, dF) < VL.LOOT_REACH) {
        L.push({ label: 'Grab ' + V.name + ' loot', d: Math.min(dI, dF) - .6, dur: VL.GRAB_S, run: () => grab(S) });
      }
    }
    for (const k of cards) { const d = Math.hypot(k.x - px, k.z - pz); if (d < 2) L.push({ label: 'Pick up Vault Keycard', d: d - .3, run: () => { if (cards.includes(k)) takeCard(k); } }); }
    return L;
  }
  /** minimap overlay (inside the rotated minimap frame): a distinct icon per vault, clamped to the rim when off the map; padlock while locked, green pulse when open */
  function mini(g, X, Z2, R) {
    if (!on()) return; const tt = performance.now() / 1000; const lim = (R || 44) - 7; let rot = 0; try { const tr = g.getTransform(); rot = -Math.atan2(tr.b, tr.a); } catch (e) { /* transform */ }
    for (const k of cards) { if (k.S) continue; const x = X(k.x), y = Z2(k.z); if (Math.hypot(x, y) > lim) continue; g.save(); g.translate(x, y); g.rotate(rot + Math.PI / 4); g.fillStyle = '#59e6ff'; g.fillRect(-2.6, -2.6, 5.2, 5.2); g.restore(); }
    for (const S of list) { let x = X(S.front[0]), y = Z2(S.front[1]); const d = Math.hypot(x, y), rim = d > lim; if (rim) { x *= lim / d; y *= lim / d; } const C = KIND_COL[S.V.kind]; const open = S.state === 'open';
      g.save(); g.translate(x, y); g.rotate(rot);
      if (open) { const k = .5 + .5 * Math.sin(tt * 5); g.globalAlpha = .3 + .35 * k; g.fillStyle = '#37e06a'; g.beginPath(); g.arc(0, 0, 9 + k * 4, 0, 7); g.fill(); g.globalAlpha = 1; }
      g.lineWidth = 1.4; g.strokeStyle = '#101418';
      if (S.V.kind === 'bank') { g.fillStyle = C.icon; g.beginPath(); g.arc(0, 0, 6.2, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#5a4210'; g.beginPath(); g.arc(0, 0, 3.4, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 1.2, Math.sin(a) * 1.2); g.lineTo(Math.cos(a) * 3.4, Math.sin(a) * 3.4); g.stroke(); } }
      else if (S.V.kind === 'police') { g.fillStyle = C.icon; g.beginPath(); g.moveTo(0, -6.5); g.lineTo(5.6, -4); g.lineTo(4.6, 2.5); g.lineTo(0, 6.5); g.lineTo(-4.6, 2.5); g.lineTo(-5.6, -4); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(-.9, -3.6, 1.8, 6); g.fillRect(-3, -1.5, 6, 1.8); }
      else { g.fillStyle = '#fff'; g.fillRect(-6, -6, 12, 12); g.strokeRect(-6, -6, 12, 12); g.fillStyle = C.icon; g.fillRect(-1.6, -4.5, 3.2, 9); g.fillRect(-4.5, -1.6, 9, 3.2); }
      if (!open) { g.fillStyle = '#ffd23a'; g.strokeStyle = '#101418'; g.lineWidth = 1; g.fillRect(3, 2.6, 5, 4); g.strokeRect(3, 2.6, 5, 4); g.beginPath(); g.arc(5.5, 2.6, 1.6, Math.PI, 0); g.stroke(); }
      if (rim) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -10, 1.6, 0, 7); g.fill(); } g.restore(); }
  }
  function dispose() {
    for (const k of [...cards]) dropCard(k); cards.length = 0;
    for (const S of list) { try { ctx.grassUnscan && ctx.grassUnscan(S.g); } catch (e) { /* grass */ } try { scene.remove(S.g); } catch (e) { /* gl */ } try { for (const c of S.cols) col.set(c, false); } catch (e) { /* col */ } try { const U = S.g.userData; U.signMat.dispose(); U.L.t.dispose(); U.stMat.dispose(); U.SL.t.dispose(); } catch (e) { /* gl */ } }
    try { const P = ctx.places; if (P) for (let i = P.length - 1; i >= 0; i--) if (P[i] && P[i].vault) P.splice(i, 1); } catch (e) { /* map */ }
    list.length = 0; byId.clear(); freeShared();
  }
  return { VL, VAULTS, list, cards, stats, update, acts, mini, onEvt, onKill, dispose, isHost, request, grab, addCard, rollVaultLoot,
    get: id => byId.get(id), forceRelock: id => { const S = byId.get(id); if (S && S.state === 'open') { S.until = now(); } } };
}
