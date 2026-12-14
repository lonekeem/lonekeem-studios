// Paint & Prop Hunt (Online Multiplayer mode). Lone Keem Studios — original code, original cartoon art (no logos).
// A fenced film-studio arena at the east edge of Quiet Falls (no zombies while a round runs).
// · Hiders: become a blank white mannequin (8 poses, paint it to match the wall behind you: brush sizes, colour wheel, eyedropper,
//   undo, Auto-Camo) OR disguise as a real arena prop (trash can, barrel, crate, cone, mailbox, bench, hydrant, tyre stack), rotate + lock.
//   Taunt (pays a little cash) and Decoy (drops a fake copy) with cooldowns.
// · Hunters: play as their OWN My Character (same synced look as Quiet Falls), blindfolded + frozen during Hiding Time, then hunt with a
//   paint blaster: hitting a hider tags them, hitting a prop / wall / decoy costs the hunter a little health. Scan pulse sparkles hiders nearby.
// · Host-authoritative rounds (lowest active player id): lobby -> Hiding Time (60 s) -> Hunt (3 min) -> results + cash -> teams swap.
//   Bots fill the room to 4 so it is playable solo or with one friend.
// Phone budget: shared geometries / materials (built once per visit, freed on exit), no lights, one 128 px CanvasTexture per mannequin
// (keepCpu, redrawn live), paint sync = 32 x 32 RGB (~4 KB) only when it changes.
import * as THREE from 'three';
import { buildPropHuntArena, registerArenaColliders, ARENA_HALF, makePropGeo, makePropMaterial } from './propHuntArena.js';
import { createPhSfx } from './propHuntSfx.js';
import { grantMatchRewards } from './propHuntRewards.js'; // every end-of-round payout goes through here
import { resolveQuality } from '../../game/quality.js';
import { arenaById } from './propHuntArenas.js'; // stage registry (map vote): per-stage disguise kinds
import { makeKitDisguise, disguiseInfo } from './propHuntArenaKit.js';
import { makeStageProps } from './propHuntArenaKit2.js';
import { getSeasonalPropDefs, decorateArena } from './seasonProps.js'; // holiday events: extra hider props + arena decorations
import { getActiveSeason } from '../../game/seasons.js';
import { initPHProgress } from './propHuntProgress.js'; /* XP, levels, locker, daily challenges, MVP */
import { attachPhSocial } from './propHuntSocial.js'; // PH-SOCIAL: whistle timer, map vote, clips, private code chip, weekly board
import { createBotCrowd, personalSpace } from '../botChars.js';
import { reportRankedResult } from '../ranked.js'; // RANKED-HOOK: report only; the round payout stays in propHuntRewards grantMatchRewards (no double pay)

export const PH = { LOBBY_S: 8, HIDE_S: 60, HUNT_S: 180, RES_S: 12, HP: 100, HIT: 34, MISS: 2, MISS_FLOOR: 40, MAG: 12, RELOAD: 1.2, SHOT_CD: .38, SCAN_CD: 18, SCAN_R: 12, SCAN_S: 1.8, TAUNT_CD: 12, TAUNT_PAY: 25, TAUNT_MAX: 6, DECOY_CD: 25, DECOY_TTL: 20,
  PAY_SURV: 300, PAY_WIN: 150, PAY_CATCH: 120, PAY_HWIN: 200, FILL_TO: 4, RANGE: 45, JAM: 1.5, PROP_REACH: 2.4, DASH_CD: 10, DASH_S: .32, DASH_V: 9, DECOY_RUN: 2.6, PAY_CLUTCH: 100, BALL_V: 55, PANIC_S: 1.5, PANIC_CD: 6, PANIC_V: 3.2, CHANGE_CD: 8, REVEAL_S: 2.7 };
const SPLAT_C = ['#e3175a', '#1a9fe0', '#f2c200', '#3fae36', '#8a3ffc', '#ff6a00']; // paintball fill colours
// a 60 x 60 m lot on open ground in the south-west of town (town hidden underneath while a round runs)
const ORIGIN_X = -138, ORIGIN_Z = -104;
export const ARENA = { x: ORIGIN_X, z: ORIGIN_Z, hw: ARENA_HALF, hd: ARENA_HALF, y: .086 };
export const isPhRoom = room => /^(w-ph|test-ph|w-test-ph)/i.test(String(room || ''));
export const POSES = [
  { n: 'Stand', aL: [0, .12], aR: [0, -.12], eL: 0, eR: 0, lL: [0, 0], lR: [0, 0], kL: 0, kR: 0, sp: 0, hy: 0 },
  { n: 'Arms Up', aL: [0, 2.75], aR: [0, -2.75], eL: .2, eR: -.2, lL: [-1.25, .1], lR: [0, 0], kL: 1.5, kR: 0, sp: 0, hy: 0 },
  { n: 'T-Pose', aL: [0, 1.57], aR: [0, -1.57], eL: 0, eR: 0, lL: [0, 0], lR: [0, 0], kL: 0, kR: 0, sp: 0, hy: 0 },
  { n: 'Star', aL: [0, 2.3], aR: [0, -2.3], eL: 0, eR: 0, lL: [0, .38], lR: [0, -.38], kL: 0, kR: 0, sp: 0, hy: -.04 },
  { n: 'Crouch', aL: [-1.1, .25], aR: [-1.1, -.25], eL: -1.2, eR: -1.2, lL: [-1.5, .12], lR: [-1.5, -.12], kL: 2.3, kR: 2.3, sp: .45, hy: -.42 },
  { n: 'Superhero', aL: [0, .9], aR: [-.2, -2.95], eL: -1.9, eR: 0, lL: [0, .22], lR: [0, -.22], kL: 0, kR: 0, sp: -.08, hy: 0 },
  { n: 'Flamingo', aL: [0, 1.35], aR: [0, -1.35], eL: .3, eR: -.3, lL: [0, 0], lR: [.35, -.05], kL: 0, kR: 2.2, sp: 0, hy: 0 },
  { n: 'Wall Hug', aL: [.35, 1.1], aR: [.35, -1.1], eL: .5, eR: -.5, lL: [0, .1], lR: [0, -.1], kL: 0, kR: 0, sp: -.06, hy: 0 },
  { n: 'Running Man', aL: [-1.0, .15], aR: [.9, -.15], eL: -1.3, eR: -1.0, lL: [-.9, 0], lR: [.6, 0], kL: .9, kR: 1.2, sp: .12, hy: -.05 },
];
export const PROPS = { // disguisable everyday objects (hit shape r/h = the arena model's footprint)
  barrel: { n: 'Barrel', r: .43, h: .95 }, crate: { n: 'Crate', r: .5, h: 1.0 }, trash: { n: 'Trash Can', r: .37, h: .97 }, cone: { n: 'Traffic Cone', r: .25, h: .7 },
  chair: { n: 'Director Chair', r: .3, h: .92 }, plant: { n: 'Potted Plant', r: .3, h: 1.3 }, toolbox: { n: 'Toolbox', r: .3, h: .35 }, extinguisher: { n: 'Fire Extinguisher', r: .17, h: .7 },
  suitcase: { n: 'Suitcase', r: .25, h: .75 }, speaker: { n: 'Speaker', r: .28, h: 1.0 }, light: { n: 'Film Light', r: .45, h: 2.35 },
  mailbox: { n: 'Mailbox', r: .32, h: 1.4 }, bench: { n: 'Bench', r: .9, h: .95 }, hydrant: { n: 'Fire Hydrant', r: .25, h: .95 }, tires: { n: 'Tire Stack', r: .47, h: .66 },
};
const KINDS = Object.keys(PROPS);
/** how many paintballs an object takes: small things 3, medium 4, big 5-6 (a blank mannequin takes 3) */
export function hitsFor(m, k) { if (m !== 'p' || !PROPS[k]) return 3; const P = PROPS[k], z = P.h + 2 * P.r; return z < 1.4 ? 3 : z < 2.1 ? 4 : z < 2.9 ? 5 : 6; }
export const dmgFor = (m, k) => Math.ceil(PH.HP / hitsFor(m, k));
const PAL = ['#ffffff', '#111111', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#ec407a', '#6d4c41', '#9e9e9e', '#00acc1'];
const BRUSH = [2, 4, 7, 12];
function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fmt = s => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

// ---------- arena layout (deterministic) ----------
const PARTS = [ // name, cell index (4 x 4 atlas on a 128 px canvas)
  'head', 'neck', 'chest', 'hips', 'uArmL', 'uArmR', 'fArmL', 'fArmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];


// ---------- posters (eyedropper reads a 32 x 16 thumbnail kept per design; the big canvas can be dropped by texMem) ----------
// ---------- shared geometry + materials (one set per Prop Hunt visit) ----------
let G = null;
function remapUV(geo, cell) { const cx = cell % 4, cy = Math.floor(cell / 4); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, (cx * 32 + 1.5 + u * 29) / 128, 1 - (cy * 32 + 1.5 + (1 - v) * 29) / 128); } uv.needsUpdate = true; return geo; }
function shared() {
  if (G) return G; const geo = {}, mat = {}, tex = []; const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .75, metalness: .05 }, o));
  geo.box = new THREE.BoxGeometry(1, 1, 1); geo.floor = new THREE.PlaneGeometry(ARENA.hw * 2, ARENA.hd * 2).rotateX(-Math.PI / 2);
  geo.cyl = new THREE.CylinderGeometry(1, 1, 1, 16); geo.cone = new THREE.ConeGeometry(1, 1, 14); geo.tor = new THREE.TorusGeometry(.32, .13, 8, 16).rotateX(Math.PI / 2); geo.sph = new THREE.SphereGeometry(1, 12, 10);
  geo.splat = new THREE.PlaneGeometry(.36, .36); geo.conf = new THREE.PlaneGeometry(.17, .11); geo.ball = new THREE.SphereGeometry(.034, 10, 8); geo.drop = new THREE.SphereGeometry(.012, 5, 4); geo.edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)); geo.ring = new THREE.TorusGeometry(1, .06, 6, 20).rotateX(Math.PI / 2); geo.spark = new THREE.PlaneGeometry(.5, .5);
  // mannequin parts (unit-ish sizes, UVs packed into the 4 x 4 paint atlas)
  const cap = (r, l, cell) => remapUV(new THREE.CapsuleGeometry(r, l, 4, 10), cell);
  geo.mq = { head: remapUV(new THREE.SphereGeometry(.13, 14, 12), 0), neck: remapUV(new THREE.CylinderGeometry(.05, .06, .1, 8), 1), chest: remapUV(new THREE.CapsuleGeometry(.17, .26, 4, 12), 2), hips: remapUV(new THREE.CapsuleGeometry(.15, .08, 4, 12), 3),
    uArmL: cap(.055, .24, 4), uArmR: cap(.055, .24, 5), fArmL: cap(.048, .22, 6), fArmR: cap(.048, .22, 7), handL: remapUV(new THREE.SphereGeometry(.055, 8, 6), 8), handR: remapUV(new THREE.SphereGeometry(.055, 8, 6), 9),
    thighL: cap(.075, .32, 10), thighR: cap(.075, .32, 11), shinL: cap(.06, .32, 12), shinR: cap(.06, .32, 13), footL: remapUV(new THREE.BoxGeometry(.1, .07, .22), 14), footR: remapUV(new THREE.BoxGeometry(.1, .07, .22), 15) };
  mat.floor = M('#8d9096', { roughness: .92 }); mat.trim = M('#2b2b33'); mat.wood = M('#b07a43'); mat.woodD = M('#7a5230'); mat.green = M('#4c7a4f'); mat.metal = M('#8f979f', { metalness: .5, roughness: .4 });
  mat.red = M('#d32f2f'); mat.blue = M('#1e63c9'); mat.orange = M('#ff7a1a'); mat.white = M('#f4f4f2'); mat.tire = M('#222326', { roughness: .95 }); mat.yellow = M('#f2c230'); mat.lines = M('#e9e3c8', { roughness: .9 });
  const spc = document.createElement('canvas'); spc.width = spc.height = 128; { const x = spc.getContext('2d'); const r0 = rng(7177); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 14; i++) { const a = r0() * 6.283, d = r0() * 16; x.moveTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); x.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 10 + r0() * 14, 0, 7); } x.fill();
    for (let i = 0; i < 22; i++) { const a = r0() * 6.283, L = 26 + r0() * 30, w = 1.5 + r0() * 3.5; x.lineWidth = w; x.lineCap = 'round'; x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18); x.lineTo(64 + Math.cos(a) * L, 64 + Math.sin(a) * L); x.stroke(); x.beginPath(); x.arc(64 + Math.cos(a) * (L + 3 + r0() * 8), 64 + Math.sin(a) * (L + 3 + r0() * 8), .8 + r0() * 2.6, 0, 7); x.fill(); }
    for (let i = 0; i < 3; i++) { const dx = 50 + r0() * 28; x.lineWidth = 2 + r0() * 2.5; x.beginPath(); x.moveTo(dx, 72); x.lineTo(dx, 92 + r0() * 30); x.stroke(); } }
  const splatTex = new THREE.CanvasTexture(spc); tex.push(splatTex);
  mat.splat = SPLAT_C.map(c => new THREE.MeshStandardMaterial({ color: c, map: splatTex, transparent: true, alphaTest: .25, roughness: .28, metalness: 0, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  mat.ball = SPLAT_C.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .12, metalness: .05 }));
  mat.outline = new THREE.LineBasicMaterial({ color: '#8fe8ff', transparent: true, opacity: .85 });
  // paintball marker (matte polymer body, anodised barrel, smoked hopper, aluminium air tank)
  mat.bBody = M('#24262b', { roughness: .55, metalness: .35 }); mat.bGrip = M('#111214', { roughness: .95 }); mat.bBarrel = M('#3a4048', { roughness: .3, metalness: .85 }); mat.bHopper = M('#2c3a46', { roughness: .18, metalness: .1, transparent: true, opacity: .88 }); mat.bTank = M('#b8bec4', { roughness: .32, metalness: .9 });
  // real-world prop finishes
  mat.galv = M('#9aa2a8', { roughness: .45, metalness: .65 }); mat.galvD = M('#6d757b', { roughness: .55, metalness: .6 }); mat.drum = M('#1d4f9c', { roughness: .5, metalness: .05 }); mat.drumD = M('#173e7a', { roughness: .55 });
  mat.cone = M('#ff5212', { roughness: .55 }); mat.refl = M('#f1f1ee', { roughness: .18, metalness: .35 }); mat.rubber = M('#1b1c1e', { roughness: .95 }); mat.plank = M('#a8763f', { roughness: .85 }); mat.plankD = M('#6e4a26', { roughness: .9 });
  mat.hyd = M('#b3201b', { roughness: .45, metalness: .3 }); mat.brass = M('#b08d3a', { roughness: .35, metalness: .8 }); mat.usps = M('#1f3f86', { roughness: .4, metalness: .4 }); mat.iron = M('#2a2c2f', { roughness: .6, metalness: .55 }); mat.hub = M('#5d6166', { roughness: .4, metalness: .7 });
  const sc = document.createElement('canvas'); sc.width = sc.height = 64; { const x = sc.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,240,140,.7)'); g.addColorStop(1, 'rgba(255,220,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const sparkTex = new THREE.CanvasTexture(sc); tex.push(sparkTex); mat.spark = new THREE.MeshBasicMaterial({ map: sparkTex, transparent: true, depthWrite: false, depthTest: false, fog: false, color: '#ffe680' });
  mat.tracer = new THREE.LineBasicMaterial({ color: '#ff5fa8', transparent: true, opacity: .9 });
  mat.poster = [];
  G = { geo, mat, tex, pgeo: {}, ptint: {} }; return G;
}
function freeShared() { if (!G) return; const { geo, mat, tex } = G; for (const g of Object.values(G.pgeo)) g && g.dispose(); for (const m of Object.values(G.ptint)) m.dispose(); for (const [k, g] of Object.entries(geo)) { if (k === 'mq') for (const q of Object.values(g)) q.dispose(); else g.dispose(); } for (const m of Object.values(mat)) { if (Array.isArray(m)) m.forEach(q => q.dispose()); else m.dispose(); } for (const t of tex) t.dispose(); G = null; }
const mesh = (geo, mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; };
/** one prop of kind k (shared geometry + materials, a few meshes) */
const BASE_PROPS = Object.assign({}, PROPS); let DP = null; // DP = the current stage's disguise provider (kit stages); null = classic PROPS models
const KIND_NAMES = { ammobox: 'Ammo Box', jerrycan: 'Jerry Can', footlocker: 'Foot Locker', wetsign: 'Wet Floor Sign', ticketmachine: 'Ticket Machine', nightstand: 'Nightstand', patiotable: 'Patio Table', icemachine: 'Ice Machine', foodtable: 'Food Table', salesign: 'Sale Sign', vending: 'Vending Machine', tv: 'TV' };
const niceName = k => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());
/** switch the disguisable kinds to the stage's own objects (hit shape r/h from the stage model footprint). Shared geometry per kind, one material per tint. */
function setStageProps(ent, quality) {
  try { DP && DP.dispose(); } catch (e) { /* gl */ } DP = null; for (const k of Object.keys(PROPS)) if (!(k in BASE_PROPS)) delete PROPS[k]; Object.assign(PROPS, BASE_PROPS);
  if (!ent || !ent.kit) return; const tints = new Map(); const tinted = (base, tn) => { const key = base.uuid + tn; let m = tints.get(key); if (!m) { m = base.clone(); m.color = new THREE.Color(tn); tints.set(key, m); } return m; };
  if (ent.kit === 1) {
    for (const d of disguiseInfo(ent.kinds)) PROPS[d.kind] = { n: d.n || niceName(d.kind), r: d.r, h: d.h };
    const cache = {}; DP = { id: ent.id, parts(k) { if (!ent.kinds.includes(k)) return null; if (!cache[k]) { const d = makeKitDisguise(k, { quality }); if (!d) return null; cache[k] = { d, list: d.group.children.map((m, i) => ({ geo: m.geometry, mat: m.material, glow: i > 0 })) }; } return cache[k].list; }, tinted,
      dispose() { for (const c of Object.values(cache)) try { c.d.dispose(); } catch (e) { /* gl */ } for (const m of tints.values()) m.dispose(); tints.clear(); } };
  } else if (ent.kit === 2) {
    const sp = makeStageProps(ent.kinds, quality); for (const k of sp.kinds) { const f = sp.size(k); PROPS[k] = { n: KIND_NAMES[k] || niceName(k), r: +(Math.max(f[0], f[1]) / 2 * .8).toFixed(2), h: f[2] }; }
    const cache = {}; DP = { id: ent.id, parts(k) { if (!sp.kinds.includes(k)) return null; if (!cache[k]) { const L = [{ geo: sp.geometry(k), mat: sp.material(k), glow: false }]; const gg = sp.glowGeometry(k); if (gg) L.push({ geo: gg, mat: sp.glowMaterial, glow: true }); cache[k] = L; } return cache[k]; }, tinted,
      dispose() { for (const m of tints.values()) m.dispose(); tints.clear(); sp.dispose(); } };
  }
}
const SEAS = {}; // seasonal hider props of the current arena: kind -> { d (def), geo (shared), mats: Map(tint -> material) }
function seasonGeo(k) { const S = SEAS[k]; return S ? (S.geo || (S.geo = S.d.geo())) : null; }
function buildProp(k, tint) {
  if (SEAS[k]) { const o = new THREE.Group(); o.name = 'ph-' + k; const tn = tint || '#ffffff'; let m = SEAS[k].mats.get(tn); if (!m) { m = makePropMaterial(tn); SEAS[k].mats.set(tn, m); } const q = new THREE.Mesh(seasonGeo(k), m); q.castShadow = false; q.receiveShadow = false; o.add(q); return o; }
  if (DP) { const L = DP.parts(k); if (L) { const o = new THREE.Group(); o.name = 'ph-' + k; const tn = tint || '#ffffff'; for (const p of L) { const q = new THREE.Mesh(p.geo, p.glow ? p.mat : DP.tinted(p.mat, tn)); q.castShadow = false; q.receiveShadow = false; o.add(q); } return o; } }
  const o = new THREE.Group(); o.name = 'ph-' + k; if (!G.pgeo[k]) G.pgeo[k] = makePropGeo(k); const tn = tint || '#ffffff'; let m = G.ptint[k + tn]; if (!m) m = G.ptint[k + tn] = makePropMaterial(tn);
  if (G.pgeo[k]) { const q = new THREE.Mesh(G.pgeo[k], m); q.castShadow = false; q.receiveShadow = false; o.add(q); } return o;
}
/** tint of the arena's nearest prop of this kind (so a disguise matches the decor around it on every phone) */
function tintNear(k, x, z) { let b = null, bd = 1e9; for (const S of SPOTS) { if (S.k !== k) continue; const d = (S.wx - x) ** 2 + (S.wz - z) ** 2; if (d < bd) { bd = d; b = S.t; } } return b || '#ffffff'; }
let SPOTS = [];
/** blank white mannequin: posable pivots, one 128 px paint canvas (4 x 4 atlas, one cell per body part) */
function buildMannequin(paintable = true) {
  const { geo: g } = G; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#f2f1ee'; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.userData.keepCpu = true; /* redrawn while playing (texMem must never drop it) */ tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const mt = new THREE.MeshStandardMaterial({ map: tex, roughness: .62, metalness: 0 });
  const root = new THREE.Group(); root.name = 'ph-mannequin'; const hips = new THREE.Group(); hips.position.y = .98; root.add(hips); const parts = [];
  const add = (parent, name, x0, y0, z0) => { const m = new THREE.Mesh(g.mq[name], mt); m.position.set(x0, y0, z0); m.userData.part = name; m.castShadow = false; parent.add(m); parts.push(m); return m; };
  const piv = (parent, x0, y0, z0) => { const p = new THREE.Group(); p.position.set(x0, y0, z0); parent.add(p); return p; };
  add(hips, 'hips', 0, 0, 0); const spine = piv(hips, 0, .08, 0); add(spine, 'chest', 0, .24, 0); add(spine, 'neck', 0, .5, 0); add(spine, 'head', 0, .66, 0);
  const arm = (s) => { const sh = piv(spine, s * .23, .42, 0); add(sh, s > 0 ? 'uArmL' : 'uArmR', 0, -.17, 0); const el = piv(sh, 0, -.33, 0); add(el, s > 0 ? 'fArmL' : 'fArmR', 0, -.15, 0); add(el, s > 0 ? 'handL' : 'handR', 0, -.32, 0); return { sh, el }; };
  const leg = (s) => { const hp = piv(hips, s * .1, -.04, 0); add(hp, s > 0 ? 'thighL' : 'thighR', 0, -.23, 0); const kn = piv(hp, 0, -.46, 0); add(kn, s > 0 ? 'shinL' : 'shinR', 0, -.22, 0); add(kn, s > 0 ? 'footL' : 'footR', 0, -.47, .05); return { hp, kn }; };
  const A = { L: arm(1), R: arm(-1) }, Lg = { L: leg(1), R: leg(-1) };
  const pose = (P) => { A.L.sh.rotation.set(P.aL[0], 0, P.aL[1]); A.R.sh.rotation.set(P.aR[0], 0, P.aR[1]); A.L.el.rotation.set(P.eL, 0, 0); A.R.el.rotation.set(P.eR, 0, 0); Lg.L.hp.rotation.set(P.lL[0], 0, P.lL[1]); Lg.R.hp.rotation.set(P.lR[0], 0, P.lR[1]); Lg.L.kn.rotation.set(P.kL, 0, 0); Lg.R.kn.rotation.set(P.kR, 0, 0); spine.rotation.x = P.sp; hips.position.y = .98 + P.hy; };
  pose(POSES[0]);
  return { root, parts, cv, x, tex, mt, pose, paintable, dispose() { try { root.parent && root.parent.remove(root); } catch (e) { /* gl */ } tex.dispose(); mt.dispose(); try { cv.width = cv.height = 1; } catch (e) { /* gc */ } } };
}
const cellOf = name => PARTS.indexOf(name);
function encodePaint(cv) { const s = document.createElement('canvas'); s.width = s.height = 32; const x = s.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(cv, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let str = ''; for (let i = 0; i < d.length; i += 4) str += String.fromCharCode(d[i], d[i + 1], d[i + 2]); s.width = s.height = 1; return btoa(str); }
function decodePaint(cv, b64) { try { const str = atob(b64); if (str.length !== 32 * 32 * 3) return false; const s = document.createElement('canvas'); s.width = s.height = 32; const x = s.getContext('2d'); const im = x.createImageData(32, 32); for (let i = 0, j = 0; i < str.length; i += 3, j += 4) { im.data[j] = str.charCodeAt(i); im.data[j + 1] = str.charCodeAt(i + 1); im.data[j + 2] = str.charCodeAt(i + 2); im.data[j + 3] = 255; } x.putImageData(im, 0, 0); const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(s, 0, 0, 128, 128); s.width = s.height = 1; return true; } catch (e) { return false; } }

const CSS = `
#phTop{position:absolute;left:50%;top:4px;transform:translateX(-50%);z-index:31;text-align:center;pointer-events:none;font-family:system-ui,sans-serif;color:#fff;text-shadow:0 2px 4px #000a}
#phTop .t{font:900 30px/1 system-ui,sans-serif;letter-spacing:1px}#phTop .l{font:800 13px system-ui,sans-serif;opacity:.95;margin-top:2px}#phTop .c{display:inline-block;margin-top:3px;padding:2px 10px;border-radius:10px;background:#0008;font:700 12px system-ui}
#phRole{position:absolute;left:74px;top:8px;z-index:31;padding:4px 10px;border-radius:9px;font:900 13px system-ui;color:#fff;pointer-events:none;background:#c62828cc}#phRole.S{background:#1565c0cc}#phRole.W{background:#555c}
#phBar{position:absolute;left:calc(50% + 78px);bottom:12px;transform:translateX(-50%);z-index:32;display:flex;gap:6px}
#phBar button{width:50px;height:50px;border-radius:50%;border:2px solid #fff8;background:#16181ccc;color:#fff;font:700 9px/1.05 system-ui;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0;touch-action:manipulation}
#phBar button b{font-size:18px;line-height:1.1}#phBar button.cd{opacity:.45}#phBar button.on{background:#e91e63cc;border-color:#fff}
#phBlind{position:absolute;inset:0;z-index:30;background:#05060a;display:none;align-items:center;justify-content:center;flex-direction:column;color:#fff;font-family:system-ui;text-align:center}
#phBlind b{font:900 26px system-ui;color:#ff5f6d}#phBlind span{font:600 14px system-ui;opacity:.85;margin-top:6px}
#phX{position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;z-index:29;pointer-events:none;display:none}
#phX:before,#phX:after{content:'';position:absolute;background:#ff5fa8;box-shadow:0 0 2px #000}#phX:before{left:10px;top:0;width:2px;height:22px}#phX:after{top:10px;left:0;height:2px;width:22px}
#phFeed{position:absolute;right:10px;top:112px;z-index:31;display:flex;flex-direction:column;gap:3px;align-items:flex-end;pointer-events:none;max-width:260px}
#phFeed div{background:#000a;color:#fff;font:600 11px system-ui;padding:3px 8px;border-radius:8px}#phFeed i{font-style:normal;color:#ff5fa8;font-weight:900;margin-right:4px}
#phPad{position:fixed;inset:0;z-index:240;display:none;touch-action:none}
#phTools{position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:250;display:none;flex-wrap:wrap;justify-content:center;width:max-content;max-width:96vw;box-sizing:border-box;gap:6px;align-items:center;background:#111a;border-radius:16px;padding:6px 8px;border:1px solid #fff3}
#phTools button{min-width:42px;height:42px;border-radius:12px;border:2px solid #fff5;background:#22252bdd;color:#fff;font:700 10px system-ui;padding:0 6px;touch-action:manipulation}#phTools button.on{border-color:#ffd23a;background:#4a3d10}
#phTools .sz{display:inline-block;border-radius:50%;background:#fff}#phTools .sw{width:26px;height:26px;border-radius:50%;border:2px solid #fff;display:inline-block;vertical-align:middle}
#phWheel{position:fixed;left:50%;bottom:66px;transform:translateX(-50%);z-index:260;display:none;background:#111d;border-radius:14px;padding:8px;border:1px solid #fff3;gap:8px;align-items:center}
#phWheel .pal{display:grid;grid-template-columns:repeat(4,22px);gap:5px}#phWheel .pal span{width:22px;height:22px;border-radius:50%;border:2px solid #fff6}
#phHint{position:fixed;left:50%;top:132px;transform:translateX(-50%);z-index:250;background:#000b;color:#fff;font:700 12px system-ui;padding:4px 10px;border-radius:9px;display:none;pointer-events:none}
#phRes{position:fixed;inset:0;z-index:300;display:none;align-items:center;justify-content:center;background:#05060ab8;font-family:system-ui;color:#fff}
#phRes .card{background:linear-gradient(#20232b,#15171c);border:1px solid #fff3;border-radius:18px;padding:12px 16px;min-width:420px;max-width:92vw;max-height:88vh;overflow:auto}
#phRes h2{margin:0 0 4px;font:900 22px system-ui;text-align:center}#phRes .win{text-align:center;font:800 14px system-ui;margin-bottom:8px}
#phRes table{width:100%;border-collapse:collapse;font:600 12px system-ui}#phRes td{padding:3px 6px;border-bottom:1px solid #fff1}#phRes .me td{color:#ffd23a}
#phRes .cash{text-align:center;font:900 18px system-ui;color:#7dff8a;margin:8px 0 4px}#phRes .row{display:flex;gap:8px;justify-content:center;margin-top:8px}#phRes button{padding:8px 14px;border-radius:12px;border:2px solid #fff5;background:#2b2f37;color:#fff;font:800 12px system-ui}
#phRes .nx{text-align:center;font:600 12px system-ui;opacity:.85}
body.mpph #wbar{display:none!important}
body.mpph #ammoTxt,body.mpph .phHideTown,body.mpph .chatui .chatform,body.mpph .qcbtn,body.mpph #tSwap,body.mpph .actTut,body.mpph #townTutRing{display:none!important}
#phBar button{width:54px;height:54px;background:#121417d9;border:1.5px solid #ffffff40;font:700 9px/1.1 system-ui;letter-spacing:.2px;box-shadow:0 2px 8px #0006}
#phBar button b{font-size:20px}#phBar button.fire{width:70px;height:70px;background:#b3261ee6;border-color:#ffd7d4;font-size:11px}#phBar button.cd{opacity:.75;background:conic-gradient(#ffffff38 calc(var(--p,0)*1turn),#121417e6 0)}
#phFeed{left:74px;right:auto;top:38px;align-items:flex-start}
#phStrip{position:absolute;left:50%;top:90px;transform:translateX(-50%);z-index:31;pointer-events:none;display:flex;gap:5px;align-items:flex-start;padding:4px 8px 3px;border-radius:12px;background:#0c0d10b8;border:1px solid #ffffff1f;opacity:1;transition:opacity .6s}
#phStrip.out{opacity:0}#phStrip .h{align-self:center;font:800 9px/1.1 system-ui;letter-spacing:1.5px;color:#cfd4dc;max-width:54px;text-align:center;margin-right:2px}
#phStrip .it{display:flex;flex-direction:column;align-items:center;width:40px}#phStrip .it canvas{width:36px;height:36px;display:block}#phStrip .it span{font:700 8.5px system-ui;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40px}
#phBig{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);z-index:33;pointer-events:none;text-align:center;color:#fff;font-family:system-ui}
#phBig b{display:block;font:800 54px/1 system-ui;letter-spacing:10px;text-shadow:0 2px 18px #000c;animation:phIn .35s ease-out}#phBig span{display:block;margin-top:6px;font:600 12px system-ui;letter-spacing:3px;text-transform:uppercase;opacity:.85}
#phBig.warn b{color:#ffd9a0;font-size:34px;letter-spacing:8px}
@keyframes phIn{from{opacity:0;transform:scale(1.25)}to{opacity:1;transform:scale(1)}}
#phHM{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;z-index:29;pointer-events:none;opacity:0;transition:opacity .18s;background:linear-gradient(45deg,transparent 46%,#fff 46%,#fff 54%,transparent 54%) ,linear-gradient(-45deg,transparent 46%,#fff 46%,#fff 54%,transparent 54%);-webkit-mask:radial-gradient(circle,transparent 7px,#000 8px);mask:radial-gradient(circle,transparent 7px,#000 8px)}
#phHM.on{opacity:1;transition:none}#phHM.miss{background:linear-gradient(45deg,transparent 44%,#ff3b3b 44%,#ff3b3b 56%,transparent 56%),linear-gradient(-45deg,transparent 44%,#ff3b3b 44%,#ff3b3b 56%,transparent 56%)}
#phFlash{position:absolute;inset:0;z-index:28;pointer-events:none;background:radial-gradient(ellipse at center,transparent 45%,#ffffff55 100%);opacity:0;transition:opacity .22s ease-out}#phFlash.on{opacity:1;transition:none}
#phHM{width:46px;height:46px;margin:-23px 0 0 -23px;filter:drop-shadow(0 0 5px #000a) drop-shadow(0 0 10px #fff9)}#phHM.on{transform:scale(1.15)}#phHM.miss{filter:drop-shadow(0 0 5px #000a) drop-shadow(0 0 12px #f33)}
#phFloat,#phHpb{position:absolute;inset:0;z-index:31;pointer-events:none;overflow:hidden}
#phFloat span{position:absolute;opacity:0;font:900 26px system-ui;color:#fff;text-shadow:0 2px 0 #000,0 0 10px #000b;white-space:nowrap}
#phFloat span.on{animation:phRise .95s ease-out forwards}
#phFloat span.hit{color:#ffd23a;font-size:30px}#phFloat span.bad{color:#ff4a4a;font-size:28px;letter-spacing:2px}#phFloat span.hurt{color:#ff6a6a}
@keyframes phRise{0%{opacity:0;transform:translate(-50%,-50%) scale(.6)}15%{opacity:1;transform:translate(-50%,-62%) scale(1.25)}100%{opacity:0;transform:translate(-50%,-190%) scale(1)}}
#phHpb>div{position:absolute;width:56px;height:9px;margin:-5px 0 0 -28px;border-radius:5px;background:#000a;border:1.5px solid #fff;box-shadow:0 0 6px #000a;overflow:hidden;display:none}
#phHpb>div>i{display:block;height:100%;width:100%;background:#4cd964;transition:width .15s}
#phBig.caught b{color:#ff5a4a;font-size:60px;text-shadow:0 0 22px #ff3b2fcc,0 3px 0 #000}
#phSpec{position:absolute;left:50%;top:62px;transform:translateX(-50%);z-index:32;align-items:center;gap:8px;background:#0c0d10cc;border:1px solid #ffffff26;border-radius:14px;padding:3px;color:#fff;font-family:system-ui}
#phSpec button{width:48px;height:48px;border-radius:11px;border:0;background:#ffffff14;color:#fff;font-size:18px;touch-action:manipulation}#phSpec div{min-width:130px;text-align:center}#phSpec small{display:block;font:700 9px system-ui;letter-spacing:2.5px;opacity:.7}#phSpec b{font:800 14px system-ui}
#phTips{position:fixed;inset:0;z-index:290;align-items:center;justify-content:center;background:#05060a99;font-family:system-ui;color:#fff}
#phTips .card{background:#111318f2;border:1px solid #ffffff22;border-radius:16px;padding:14px 18px;max-width:440px}#phTips h3{margin:0 0 8px;font:800 15px system-ui;letter-spacing:2px}
#phTips ol{margin:0;padding-left:20px;font:500 13px/1.45 system-ui}#phTips button{margin-top:10px;width:100%;min-height:48px;border-radius:12px;border:0;background:#e8eaed;color:#111;font:800 14px system-ui}
#phRes .card{background:#101216f0;border:1px solid #ffffff1f;border-radius:16px;position:relative;overflow:hidden;padding:14px 18px}#phRes .acc{position:absolute;left:0;top:0;height:3px;width:100%;background:linear-gradient(90deg,#e3175a,#f2c200,#1a9fe0);animation:phAcc 2.4s linear infinite;background-size:200% 100%}
@keyframes phAcc{to{background-position:200% 0}}
#phRes h2{font:800 15px system-ui;letter-spacing:3px}#phRes h2 small{opacity:.6;font-weight:700;margin-left:6px}#phRes .tag{text-align:center;font:800 30px system-ui;letter-spacing:8px;margin:2px 0}#phRes .won .tag{color:#ffe08a}#phRes .lost .tag{color:#c9ced6}
#phRes .mvp{text-align:center;font:600 11px system-ui;letter-spacing:1.5px;opacity:.9;margin-bottom:4px}#phRes .win{font:600 12px system-ui;opacity:.85}
body.mpph.phHider #tAtk,body.mpph.phHider #tReload{display:none!important}
#phBar button{position:relative}#phBar button.cd::after{content:attr(data-s);position:absolute;top:2px;right:4px;font:900 11px system-ui;color:#ffd23a;text-shadow:0 1px 2px #000}
body.phcine #phTop,body.phcine #phRole,body.phcine #phBar,body.phcine #phX,body.phcine #phStrip,body.phcine #phFeed,body.phcine #phHM,body.phcine #phBig,body.phcine #phHpb,body.phcine #phFloat,body.phcine #phSpec,body.phcine #phCard,body.phcine #phHint{display:none!important}
body.phcine #touch,body.phcine #hud,body.phcine #mini,body.phcine #xhair,body.phcine #toast,body.phcine #phVote,body.phcine #phCue,body.phcine .phArrow,body.phcine #phCode,body.phcine #phClipBtn,body.phcine #phLvl,body.phcine #phLvUp,body.phcine #rkHud,body.phcine #netPill,body.phcine #rwToast,body.phcine #achToast,body.phcine #rld,body.phcine #hzBanner,body.phcine #nbBanner,body.phcine #wbBanner,body.phcine #ctBanner,body.phcine #tevBanner{visibility:hidden!important}
#phCine{position:fixed;inset:0;z-index:310;touch-action:manipulation;font-family:system-ui;color:#fff;cursor:pointer;-webkit-tap-highlight-color:transparent}
#phCine .bt,#phCine .bb{position:absolute;left:0;right:0;height:13vh;background:#000;transition:transform .5s ease-out}#phCine .bt{top:0;transform:translateY(-100%)}#phCine .bb{bottom:0;transform:translateY(100%)}#phCine.in .bt,#phCine.in .bb{transform:none}
#phCine .tt{position:absolute;left:0;right:0;top:4vh;text-align:center;font:800 13px system-ui;letter-spacing:4px;opacity:.9;pointer-events:none}
#phCine .nm{position:absolute;left:0;right:0;bottom:15vh;text-align:center;pointer-events:none;padding:0 10px}
#phCine .nm b{display:block;font:900 clamp(22px,6.5vw,44px)/1.1 system-ui;letter-spacing:2px;text-shadow:0 3px 0 #000,0 0 22px #000c;color:#ffe08a}#phCine .nm.pop b,#phCine .nm.pop span{animation:phIn .35s ease-out}
#phCine .nm span{display:block;margin-top:4px;font:800 clamp(14px,3.6vw,22px) system-ui;letter-spacing:3px;text-transform:uppercase;color:#fff;text-shadow:0 2px 0 #000}#phCine .nm small{display:block;font:700 11px system-ui;letter-spacing:3px;opacity:.75;margin-bottom:4px}
#phCine .sk{position:absolute;right:14px;bottom:3vh;font:800 12px system-ui;letter-spacing:2px;opacity:.85;pointer-events:none}
#phCard{position:absolute;left:50%;bottom:26%;transform:translateX(-50%);z-index:34;pointer-events:none;text-align:center;font-family:system-ui;color:#fff;padding:8px 24px;border-radius:14px;background:#000b;border:2px solid #ff5a4a;box-shadow:0 0 24px #ff3b2f66}
#phCard small{display:block;font:900 30px system-ui;letter-spacing:6px;color:#ff5a4a}#phCard b{display:block;font:900 22px system-ui}#phCard span{font:700 12px system-ui;letter-spacing:2px;text-transform:uppercase;opacity:.85}#phCard.on{animation:phIn .28s ease-out}
#phRes .nf{text-align:center;font:700 12px/1.5 system-ui;color:#ffe08a;margin:6px 0}
`;

export function attachPropHunt(ctx) {
  const { scene, net, me, remotes, col, toast, aud } = ctx; const mount = ctx.root;
  let arenaB = ctx.arena || {}; // optional { build(scene, opts) -> arena API like propHuntArena.js, colliders(col, A) } (second arena)
  const now = () => performance.now();
  const SFX = createPhSfx(() => aud && aud.ctx); const sfxAt = (name, x, z, v = 1) => { const d = x == null ? 0 : Math.hypot(x - me.x, z - me.z); SFX.play(name, v * (1 - Math.min(.9, d / 45))); };
  let on = false, built = false; let arena = null; const cols = []; const arenaMeshes = []; let spots = []; const sceneProps = []; let A = null;
  const R = { n: 0, ph: 'off', end: 0, tm: {}, out: {}, st: {}, win: null, bots: [] }; // round state (host-authoritative)
  const active = new Map(); // id -> { t: last heard, s: their disguise state }
  const st = { m: 'm', k: null, po: 0, rr: 0, lk: 0, hp: PH.HP }; // my disguise: m = 'm' mannequin | 'p' prop
  let MQ = null, myProp = null, decoy = null; const R3 = new Map(); // remote visuals: id -> { mq, prop, k, paint }
  let paintOpen = false, tool = 'paint', brush = 1, color = '#e53935', undo = [], orbit = { a: 0, e: .35, d: 2.6 }, paintDirty = 0, paintSent = '', lastPaintSend = 0;
  let cd = { shot: 0, scan: 0, taunt: 0, decoy: 0, dash: 0, change: 0, panic: 0 }, tauntsThisRound = 0, paidRound = -1, myCatches = 0, lastMeSend = 0, lastRoundSend = 0, scanFx = [], splats = [], splatI = 0, tracer = null, tracerT = 0, feedEl = null;
  const stats = { shots: 0, hits: 0, wrong: 0, recv: 0, paintSent: 0, paintRecv: 0, caught: 0, pays: [] };
  const myId = () => net.id;
  const isFriendRoom = () => /^code-\d{4}$/.test(String(ctx.room || ''));
  const nameOf = id => { if (id === myId()) return ctx.myName() || 'You'; const b = R.bots.find(q => q.id === id); if (b) return b.name; const r = remotes.get(id); if (r && r.name) return r.name; const p = net.peers && net.peers.get(id); return (p && p.name) || 'Player'; };
  const humans = () => [myId(), ...[...active.keys()].filter(id => id !== myId() && net.peers && net.peers.has(id))].sort();
  const isHost = () => humans()[0] === myId();
  const myTeam = () => R.tm[myId()] || 'W';
  const send = e => { try { net.evt(e); } catch (err) { /* net */ } };
  const A2W = (x, z) => [ARENA.x + x, ARENA.z + z];
  // ---------- DOM ----------
  if (!document.getElementById('ph-css')) { const s = document.createElement('style'); s.id = 'ph-css'; s.textContent = CSS; document.head.append(s); }
  const D = {}; const div = (id, html = '') => { const e = document.createElement('div'); e.id = id; e.innerHTML = html; e.style.display = 'none'; mount.append(e); D[id] = e; return e; };
  const stop = e => { e.stopPropagation(); };
  const PROG = initPHProgress({ root: mount, scene, toast, payCash: (n, w) => ctx.payCash(n, w), spendCash: ctx.spendCash, cash: ctx.cash }); let progRound = -1; /* progression (propHuntProgress.js) */
  function buildDom() {
    div('phStrip');
    div('phTop', '<div class="t">00:00</div><div class="l"></div><div class="c"></div>'); div('phRole'); div('phBlind', '<b>YOU ARE A HUNTER</b><span>Hiders are hiding… no peeking!</span><span class="cnt" style="font:900 40px system-ui;margin-top:10px">60</span>');
    div('phBar'); div('phX'); feedEl = div('phFeed'); feedEl.style.display = 'flex'; div('phPad'); div('phTools'); div('phWheel'); div('phHint'); div('phRes'); div('phBig', '<b></b><span></span>'); div('phHM'); div('phFlash'); div('phFloat').style.display = 'block'; div('phHpb').style.display = 'block'; div('phSpec', '<button type="button" id="phSpecL">&#9664;</button><div><small>SPECTATING</small><b></b></div><button type="button" id="phSpecR">&#9654;</button>'); div('phTips'); div('phCard', '<small>CAUGHT!</small><b></b><span></span>'); div('phCine', '<i class="bt"></i><i class="bb"></i><div class="tt">NOBODY FOUND THEM…</div><div class="nm"><small></small><b></b><span></span></div><div class="sk">TAP TO SKIP ▶</div>');
    D.phCine.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); endReveal(); }); D.phCine.addEventListener('touchstart', stop, { passive: true });
    D.phSpec.querySelector('#phSpecL').addEventListener('click', e => { e.stopPropagation(); specCycle(-1); }); D.phSpec.querySelector('#phSpecR').addEventListener('click', e => { e.stopPropagation(); specCycle(1); });
    for (const k of ['phBar', 'phTools', 'phWheel', 'phRes', 'phSpec', 'phTips']) { D[k].addEventListener('touchstart', stop, { passive: true }); D[k].addEventListener('pointerdown', stop); }
    buildTools(); bindPad();
  }
  const btn = (parent, ico, label, fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = '<b>' + ico + '</b>' + label; b.addEventListener('click', e => { e.stopPropagation(); fn(b); }); parent.append(b); return b; };
  let barKey = '';
  function renderBar() {
    const t = myTeam(), out = !!R.out[myId()], key = [R.ph, t, out, st.m, st.lk, paintOpen].join('|'); if (key === barKey) return; barKey = key; const B = D.phBar; B.innerHTML = '';
    if (paintOpen || out || R.ph === 'res' || R.ph === 'off' || R.ph === 'lobby') { B.style.display = 'none'; return; } B.style.display = 'flex';
    if (t === 'S' && R.ph === 'hide') {
      if (st.m === 'm') { btn(B, '🎨', 'Paint', () => openPaint(true)).id = 'phBtnPaint'; btn(B, '📦', 'Become Prop', () => becomeNearest()).id = 'phBtnBecome'; btn(B, '🕺', 'Pose', () => nextPose()).id = 'phBtnPose'; btn(B, '✨', 'Camo', () => { autoCamo(); }).id = 'phBtnCamo'; }
      else { btn(B, '↻', 'Rotate', () => { st.rr = (st.rr + Math.PI / 4) % (Math.PI * 2); sendMe(true); }).id = 'phBtnRot'; btn(B, st.lk ? '🔓' : '🔒', st.lk ? 'Unlock' : 'Lock', () => toggleLock()).id = 'phBtnLock'; btn(B, '📦', 'Next Prop', () => becomeNearest(true)).id = 'phBtnBecome'; btn(B, '🔄', 'Change', () => changeProp()).id = 'phBtnChange'; btn(B, '🧍', 'Mannequin', () => becomeMannequin()).id = 'phBtnMq'; }
    } else if (t === 'S' && R.ph === 'hunt') {
      btn(B, '💨', 'Dash', () => dash()).id = 'phBtnDash'; btn(B, '👥', 'Decoy', () => dropDecoy()).id = 'phBtnDecoy'; btn(B, '📣', 'Taunt', () => taunt()).id = 'phBtnTaunt'; btn(B, st.lk ? '🔓' : (st.m === 'p' ? '🔒' : '🧊'), st.lk ? 'Move' : (st.m === 'p' ? 'Lock' : 'Freeze'), () => toggleLock()).id = 'phBtnLock'; btn(B, '🔄', 'Change', () => changeProp()).id = 'phBtnChange';
    } else if (t === 'H' && R.ph === 'hunt') { btn(B, '📡', 'Scan', () => scan()).id = 'phBtnScan'; } /* FIRE and Reload are the standard #tAtk / #tReload buttons, same as FFA / TDM / Gun Game */
    else B.style.display = 'none';
  }
  function feed(html) { if (!feedEl) return; const d = document.createElement('div'); d.innerHTML = html; feedEl.prepend(d); while (feedEl.children.length > 5) feedEl.lastChild.remove(); setTimeout(() => { try { d.remove(); } catch (e) { /* gone */ } }, 7000); }
  // ---------- arena ----------
  /** town crops / fences / small props that stand where the arena is: hidden (and their colliders off) while Prop Hunt runs, put back on exit */
  const hiddenTown = [], offCols = [], hiddenInst = []; const _s = new THREE.Sphere(), _m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const inA = (x, z, pad = .6) => Math.abs(x - ARENA.x) < ARENA.hw + pad && Math.abs(z - ARENA.z) < ARENA.hd + pad;
  function clearTownInside(mine) {
    const skip = new Set([mine]); try { if (me.av && me.av.root) skip.add(me.av.root); for (const r of remotes.values()) if (r.av && r.av.root) skip.add(r.av.root); } catch (e) { /* avatars */ }
    scene.updateMatrixWorld(true);
    const walk = o => { if (skip.has(o) || o.isCamera || o.isLight) return; if ((o.isMesh || o.isInstancedMesh) && o.visible && o.geometry && !o.isSkinnedMesh) {
        const g = o.geometry; if (!g.boundingSphere) try { g.computeBoundingSphere(); } catch (e) { /* geo */ }
        if (o.isInstancedMesh) { let n = 0; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _m4); _p.setFromMatrixPosition(_m4).applyMatrix4(o.matrixWorld); if (_p.y < 7 && inA(_p.x, _p.z)) { hiddenInst.push([o, i, _m4.clone()]); o.setMatrixAt(i, ZERO); n++; } } if (n) o.instanceMatrix.needsUpdate = true; }
        else if (g.boundingSphere) { _s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (_s.radius < 24 && _s.center.y < 7 && inA(_s.center.x, _s.center.z)) { o.visible = false; hiddenTown.push(o); } } }
      for (const c of o.children) walk(c); };
    for (const c of scene.children) walk(c);
    try { for (const c of col.list) { if (!c.active || c.tag === 'ph') continue; const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2; if (inA(cx, cz, -.2) && (c.x1 - c.x0) < 30 && (c.z1 - c.z0) < 30) { col.set(c, false); offCols.push(c); } } } catch (e) { /* col */ }
    stats.townHidden = hiddenTown.length + hiddenInst.length; stats.colsOff = offCols.length;
  }
  function restoreTown() { stats.townRestored = hiddenTown.length + hiddenInst.length; stats.colsRestored = offCols.length; for (const o of hiddenTown) o.visible = true; const touched = new Set(); for (const [o, i, m] of hiddenInst) { o.setMatrixAt(i, m); touched.add(o); } for (const o of touched) o.instanceMatrix.needsUpdate = true; for (const c of offCols) try { col.set(c, true); } catch (e) { /* col */ } hiddenTown.length = 0; hiddenInst.length = 0; offCols.length = 0; }
  // v1.9.240: the arena follows the game's resolved Graphics tier (Auto -> High on any phone that can run High). Only a resolved Low tier, or a session-only low-memory cap (after a crash), gives the lighter arena.
  function arenaQuality() { try { const R = resolveQuality(); return (R.Q && R.Q.name === 'low') || R.lowMem ? 'low' : 'auto'; } catch (e) { return 'low'; } }
  function buildArena() {
    if (built) return; built = true; shared(); const { geo, mat } = G;
    A = (SOC && SOC.arenaBuild ? SOC.arenaBuild() : (arenaB.build || buildPropHuntArena))(scene, { origin: new THREE.Vector3(ARENA.x, ARENA.y, ARENA.z), quality: arenaQuality() }); arena = A.group; stats.arena = A.stats; stats.quality = arenaQuality();
    try { const ent = SOC && SOC.arenaId ? arenaById(SOC.arenaId()) : null; stats.stage = ent ? ent.id : 'studio'; setStageProps(ent, arenaQuality()); } catch (e) { console.warn('[ph] stage props', e); setStageProps(null); }
    if (A.bounds) { ARENA.hw = (A.bounds.max.x - A.bounds.min.x) / 2; ARENA.hd = (A.bounds.max.z - A.bounds.min.z) / 2; } else { ARENA.hw = ARENA.hd = ARENA_HALF; } // each stage's own size (Kit2 stages are 56 m)
    stripIcons.clear(); stripKey = '';
    try { addSeason(); } catch (e) { console.warn('[ph] season', e); } // holiday props + decorations, BEFORE the colliders are registered
    A.group.traverse(q => { if (q.isMesh && q.name !== 'ground') arenaMeshes.push(q); });
    clearTownInside(A.group);
    try { const hs = (arenaB.colliders || registerArenaColliders)(col, A); for (const h of hs) if (h) cols.push(h); cols.gate = hs.gate; } catch (e) { console.warn('ph colliders', e); }
    // disguisable props = arena props of the kinds we can become (arena-local coords)
    spots = A.propSpots.filter(S => PROPS[S.kind]).map(S => ({ x: S.pos.x - ARENA.x, z: S.pos.z - ARENA.z, y: S.pos.y - ARENA.y, k: S.kind, ry: S.rotY })); SPOTS = A.propSpots.filter(S => PROPS[S.kind]).map(S => ({ k: S.kind, wx: S.pos.x, wz: S.pos.z, t: S.tint })); for (const S of spots) sceneProps.push({ S });
    try { ctx.grassScan && ctx.grassScan(A.group); } catch (e) { /* grass */ }
    const tg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); tracer = new THREE.Line(tg, mat.tracer); tracer.frustumCulled = false; tracer.visible = false; scene.add(tracer);
    for (let i = 0; i < 28; i++) { const s = new THREE.Mesh(geo.splat, mat.splat[i % mat.splat.length]); s.visible = false; scene.add(s); splats.push(s); } buildFx();
  }
  /** full-height arena walls (no h) for bot pathing + wall-hugging hiders */
  const walls = () => (A ? A.colliders.filter(c => !c.h && !c.gate && c.active !== false && (c.x1 - c.x0) < 20 && (c.z1 - c.z0) < 20 && Math.max(c.x1 - c.x0, c.z1 - c.z0) > 2.6) : []);
  const solidAt = (x, z, pad = .3) => !!A && A.colliders.some(c => c.active !== false && x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad);
  const gateOpen = v => { try { if (A) v ? A.openGate() : A.closeGate(); } catch (e) { /* gate */ } };
  // ---------- holiday events (seasonProps.js): decorations via decorateArena + scattered seasonal objects hiders can become ----------
  let seasonDeco = null; const seasonMeshes = [];
  function addSeason() {
    const season = getActiveSeason(); if (!season || !season.active) return; const q = arenaQuality(); stats.season = season.id;
    seasonDeco = decorateArena(A, season, { quality: q === 'low' ? 'low' : 'high' });
    const defs = getSeasonalPropDefs(season); if (!defs.length) return; const rnd = (() => { let a = 777 + season.id.length; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
    const hw = ARENA.hw - 2, hd = ARENA.hd - 2, spawns = [...(A.hiderSpawns || [])], hs = A.hunterSpawn, m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    const free = (x, z, r) => { if (hs && Math.hypot(x - hs.x, z - hs.z) < 8) return false; for (const p of spawns) if (Math.hypot(x - p.x, z - p.z) < 2 + r) return false; for (const b of A.colliders) if (b.active !== false && x > b.x0 - r - .3 && x < b.x1 + r + .3 && z > b.z0 - r - .3 && z < b.z1 + r + .3) return false; return true; };
    for (const d of defs) {
      PROPS[d.kind] = { n: d.n, r: d.r, h: d.h }; SEAS[d.kind] = { d, geo: null, mats: new Map() };
      const n = Math.max(1, Math.round(d.count * (q === 'low' ? .65 : 1))), list = [];
      for (let t = 0; t < n * 40 && list.length < n; t++) { const x = ARENA.x + (rnd() * 2 - 1) * hw, z = ARENA.z + (rnd() * 2 - 1) * hd, r = Math.max(d.f[0], d.f[1]) / 2; if (!free(x, z, r)) continue;
        const ry = d.rect ? Math.round(rnd() * 4) * Math.PI / 2 : rnd() * 6.28, tint = d.tints[(rnd() * d.tints.length) | 0], w = Math.abs(Math.sin(ry)) > .5 ? d.f[1] : d.f[0], dd = Math.abs(Math.sin(ry)) > .5 ? d.f[0] : d.f[1];
        const col = { x0: x - w / 2, x1: x + w / 2, z0: z - dd / 2, z1: z + dd / 2, min: new THREE.Vector3(x - w / 2, ARENA.y, z - dd / 2), max: new THREE.Vector3(x + w / 2, ARENA.y + d.f[2], z + dd / 2), top: d.f[2], tag: 'season', active: true }; if (d.climb && d.f[2] <= 1.05) col.h = d.f[2];
        A.colliders.push(col); list.push({ x, z, ry, tint }); A.propSpots.push({ pos: new THREE.Vector3(x, ARENA.y, z), rotY: ry, kind: d.kind, size: [w, d.f[2], dd], tint }); }
      if (!list.length) continue; const mat = makePropMaterial('#ffffff'); const im = new THREE.InstancedMesh(seasonGeo(d.kind), mat, list.length); im.name = 'prop-' + d.kind;
      list.forEach((p, i) => { im.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, ARENA.y, p.z), qq.setFromAxisAngle(up, p.ry), one)); im.setColorAt(i, c.set(p.tint)); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); A.group.add(im); seasonMeshes.push(im);
    }
  }
  function freeSeason() {
    try { seasonDeco && seasonDeco.dispose(); } catch (e) { /* gl */ } seasonDeco = null;
    for (const im of seasonMeshes) { try { im.parent && im.parent.remove(im); im.material.dispose(); im.dispose(); } catch (e) { /* gl */ } } seasonMeshes.length = 0;
    for (const k of Object.keys(SEAS)) { const S = SEAS[k]; try { S.geo && S.geo.dispose(); for (const m of S.mats.values()) m.dispose(); } catch (e) { /* gl */ } delete SEAS[k]; delete PROPS[k]; }
  }
  function freeArena() {
    if (!built) return; built = false; restoreTown(); try { ctx.grassUnscan && ctx.grassUnscan(arena); } catch (e) { /* grass */ } for (const c of cols) try { col.set(c, false); } catch (e) { /* col */ } freeSeason(); try { A && A.dispose(); } catch (e) { /* gl */ } A = null; ARENA.hw = ARENA.hd = ARENA_HALF; spots = []; cols.length = 0; arenaMeshes.length = 0; sceneProps.length = 0;
    try { scene.remove(tracer); tracer.geometry.dispose(); } catch (e) { /* gl */ } tracer = null; freeFx(); for (const s of splats) try { scene.remove(s); } catch (e) { /* gl */ } splats.length = 0; for (const f of scanFx) try { scene.remove(f.m); } catch (e) { /* gl */ } scanFx.length = 0; arena = null;
  }
  // ---------- my disguise ----------
  function ensureMQ() { if (!MQ) { MQ = buildMannequin(true); scene.add(MQ.root); MQ.pose(POSES[st.po]); } return MQ; }
  function becomeMannequin() { st.m = 'm'; st.k = null; st.lk = 0; if (myProp) { scene.remove(myProp); myProp = null; } ensureMQ(); SFX.play('disguise_pop', .8); sendMe(true); barKey = ''; toast('🧍 You are a blank mannequin — strike a Pose and Paint yourself to match the wall', 2.6); }
  function becomeProp(k) { if (!PROPS[k]) return; st.m = 'p'; st.k = k; st.lk = 0; st.rr = me.ry || 0; if (myProp) scene.remove(myProp); myProp = buildProp(k, tintNear(k, me.x, me.z)); scene.add(myProp); try { PROG.skinProp(myProp); } catch (e) { /* skin */ } SFX.play('disguise_pop', .8); if (paintOpen) openPaint(false); sendMe(true); barKey = ''; toast('🪄 You are a ' + PROPS[k].n + ' — Rotate, then Lock in place', 2.4); try { aud.play && aud.play('cloth', { vol: .5 }); } catch (e) { /* sfx */ } }
  function nextPose() { st.po = (st.po + 1) % POSES.length; ensureMQ().pose(POSES[st.po]); sendMe(true); toast('🕺 ' + POSES[st.po].n, 1); }
  function sendMe(force) { const t = now(); if (!force && t - lastMeSend < 1500) return; lastMeSend = t; send({ t: 'phme', s: { m: st.m, k: st.k, po: st.po, rr: +(st.rr || 0).toFixed(2), lk: st.lk, out: R.out[myId()] ? 1 : 0 } }); }
  function sendPaint(force) { if (!MQ) return; const t = now(); if (!force && t - lastPaintSend < 900) return; const d = encodePaint(MQ.cv); if (!force && d === paintSent) { paintDirty = 0; return; } paintSent = d; lastPaintSend = t; paintDirty = 0; stats.paintSent++; send({ t: 'phpaint', d }); }
  // ---------- painting ----------
  const ray = new THREE.Raycaster(); const v2 = new THREE.Vector2(); const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  function pickAt(cx, cy, list) { const c = ctx.cam(); v2.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(v2, c); return ray.intersectObjects(list, false)[0] || null; }
  function pushUndo() { if (!MQ) return; undo.push(MQ.x.getImageData(0, 0, 128, 128)); if (undo.length > 6) undo.shift(); }
  function dab(hit, r) { if (!hit || !hit.uv || !MQ) return; const X = hit.uv.x * 128, Y = (1 - hit.uv.y) * 128; const cx = Math.floor(X / 32), cy = Math.floor(Y / 32); const x = MQ.x; x.save(); x.beginPath(); x.rect(cx * 32, cy * 32, 32, 32); x.clip(); x.fillStyle = color; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); x.restore(); MQ.tex.needsUpdate = true; paintDirty = now(); SFX.play('paint_stroke', .5); }
  function fillPart(name, c) { if (!MQ) return; const i = cellOf(name); if (i < 0) return; const x = MQ.x; x.fillStyle = c; x.fillRect((i % 4) * 32, Math.floor(i / 4) * 32, 32, 32); MQ.tex.needsUpdate = true; paintDirty = now(); }
  /** colour of whatever arena surface a ray hits (poster thumbnail at the hit uv, else the material colour) */
  function surfColor(hit) { if (!hit || !A) return null; try { return '#' + A.sampleColorAt(hit).getHexString(); } catch (e) { const m = hit.object.material; return m && m.color ? '#' + m.color.getHexString() : null; } }
  function eyedrop(cx, cy) { const h = pickAt(cx, cy, arenaMeshes); const c = surfColor(h); if (c) { color = c; renderTools(); hint('💧 Picked ' + c.toUpperCase() + ' — now paint yourself'); tool = 'paint'; renderTools(); } return c; }
  /** Camouflage paint: every mannequin vertex looks straight back at the wall / prop behind it (orthographic, so it lines up for anyone facing
   *  that wall), falling back to the view from the camera when nothing stands right behind. Each triangle of the paint atlas is then filled
   *  with the colours its corners saw, so every part is covered evenly and the poster / sign pattern carries across the body. */
  const _cv = new THREE.Vector3(), _cb = new THREE.Vector3(), _cc = new THREE.Color(), _co = new THREE.Vector3();
  function camoPaint(M, camPos) {
    if (!M || !arenaMeshes.length) return 0; M.root.updateMatrixWorld(true); const ry = M.root.rotation.y; _cb.set(-Math.sin(ry), 0, -Math.cos(ry));
    // is a wall / prop right behind the mannequin? (checked at three heights)
    let ortho = false; for (const hy of [.5, 1.1, 1.6]) { _co.copy(M.root.position); _co.y += hy; ray.set(_co, _cb); ray.far = 2.6; if (ray.intersectObjects(arenaMeshes, false)[0]) { ortho = true; break; } }
    const x = M.x; let parts = 0;
    for (const p of M.parts) { const g = p.geometry, pos = g.attributes.position, uv = g.attributes.uv, n = pos.count; const cols = new Float32Array(n * 3), okv = new Uint8Array(n); let sr = 0, sg = 0, sb = 0, sc = 0;
      for (let v = 0; v < n; v++) { _cv.fromBufferAttribute(pos, v).applyMatrix4(p.matrixWorld); let h = null;
        if (ortho) { ray.set(_co.copy(_cv).addScaledVector(_cb, -.35), _cb); ray.far = 3.2; h = ray.intersectObjects(arenaMeshes, false)[0] || null; }
        if (!h && camPos) { const dir = _co.copy(_cv).sub(camPos).normalize(); ray.set(_cv.clone().addScaledVector(dir, .05), dir); ray.far = 30; h = ray.intersectObjects(arenaMeshes, false)[0] || null; }
        if (!h || !A) continue; try { _cc.copy(A.sampleColorAt(h)).convertLinearToSRGB(); } catch (e) { continue; } cols[v * 3] = _cc.r * 255; cols[v * 3 + 1] = _cc.g * 255; cols[v * 3 + 2] = _cc.b * 255; okv[v] = 1; sr += cols[v * 3]; sg += cols[v * 3 + 1]; sb += cols[v * 3 + 2]; sc++; }
      ray.far = Infinity; if (!sc) continue; parts++;
      const ci = cellOf(p.userData.part), X0 = (ci % 4) * 32, Y0 = Math.floor(ci / 4) * 32; const avg = hex(sr / sc, sg / sc, sb / sc);
      x.save(); x.beginPath(); x.rect(X0, Y0, 32, 32); x.clip(); x.fillStyle = avg; x.fillRect(X0, Y0, 32, 32); x.lineWidth = 1.2; x.lineJoin = 'round';
      const idx = g.index; const tri = idx ? idx.count / 3 : n / 3;
      for (let t = 0; t < tri; t++) { const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        let r = 0, gg = 0, bb = 0, k = 0; for (const q of [a, b, c]) if (okv[q]) { r += cols[q * 3]; gg += cols[q * 3 + 1]; bb += cols[q * 3 + 2]; k++; } if (!k) continue;
        const ax = uv.getX(a) * 128, ay = (1 - uv.getY(a)) * 128, bx = uv.getX(b) * 128, by = (1 - uv.getY(b)) * 128, cx = uv.getX(c) * 128, cy = (1 - uv.getY(c)) * 128;
        if (Math.max(ax, bx, cx) - Math.min(ax, bx, cx) > 20 || Math.max(ay, by, cy) - Math.min(ay, by, cy) > 20) continue; // wrapped seam triangle
        const f = hex(r / k, gg / k, bb / k); x.fillStyle = f; x.strokeStyle = f; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.lineTo(cx, cy); x.closePath(); x.fill(); x.stroke(); }
      x.restore(); }
    M.tex.needsUpdate = true; return parts; }
  /** Auto-Camo button: paint every body part to match the wall / prop behind you */
  function autoCamo() { if (!MQ) return 0; PROG.onEvent('autoCamo'); pushUndo(); const t0 = now(); const n = camoPaint(MQ, ctx.cam().getWorldPosition(tmpV2)); stats.camoMs = Math.round(now() - t0);
    if (n) { paintDirty = now(); hint('✨ Auto-Camo matched all ' + n + ' body parts to what is behind you'); SFX.play('paint_stroke', .7); sendPaint(true); } else hint('Stand with your back to a wall or prop, then try Auto-Camo'); return n; }
  /** Fill: the whole body in the current colour (an even base coat) */
  function fillAll() { if (!MQ) return; pushUndo(); MQ.x.fillStyle = color; MQ.x.fillRect(0, 0, 128, 128); MQ.tex.needsUpdate = true; paintDirty = now(); SFX.play('paint_stroke', .6); hint('🪣 Whole body painted ' + color.toUpperCase()); }
  let hintT = 0; function hint(t) { D.phHint.textContent = t; D.phHint.style.display = 'block'; clearTimeout(hintT); hintT = setTimeout(() => { D.phHint.style.display = 'none'; }, 2200); }
  function buildTools() {
    const W = D.phWheel; W.innerHTML = '<canvas width="120" height="120" style="width:120px;height:120px;border-radius:50%"></canvas><div class="pal">' + PAL.map(c => '<span data-c="' + c + '" style="background:' + c + '"></span>').join('') + '</div>';
    const wc = W.querySelector('canvas'), wx = wc.getContext('2d'); for (let a = 0; a < 360; a++) { const g = wx.createRadialGradient(60, 60, 0, 60, 60, 60); g.addColorStop(0, '#fff'); g.addColorStop(1, 'hsl(' + a + ',100%,50%)'); wx.fillStyle = g; wx.beginPath(); wx.moveTo(60, 60); wx.arc(60, 60, 60, (a - 1) * Math.PI / 180, (a + 1) * Math.PI / 180); wx.fill(); }
    const pickW = e => { const r = wc.getBoundingClientRect(); const x = (e.clientX - r.left) * 120 / r.width, y = (e.clientY - r.top) * 120 / r.height; if (Math.hypot(x - 60, y - 60) > 60) return; const d = wx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data; color = hex(d[0], d[1], d[2]); tool = 'paint'; renderTools(); };
    wc.addEventListener('pointerdown', e => { e.stopPropagation(); pickW(e); }); wc.addEventListener('pointermove', e => { if (e.buttons) pickW(e); });
    W.querySelectorAll('.pal span').forEach(s => s.addEventListener('click', e => { e.stopPropagation(); color = s.dataset.c; tool = 'paint'; W.style.display = 'none'; renderTools(); }));
  }
  function renderTools() {
    const T = D.phTools; T.innerHTML = '';
    const b = (html, fn, on2, id) => { const q = document.createElement('button'); q.type = 'button'; q.innerHTML = html; if (on2) q.className = 'on'; if (id) q.id = id; q.addEventListener('click', e => { e.stopPropagation(); fn(); }); T.append(q); return q; };
    b('↶<br>Undo', () => { if (!undo.length || !MQ) return; MQ.x.putImageData(undo.pop(), 0, 0); MQ.tex.needsUpdate = true; paintDirty = now(); }, false, 'phUndo');
    BRUSH.forEach((r, i) => b('<span class="sz" style="width:' + (5 + r * 1.3) + 'px;height:' + (5 + r * 1.3) + 'px"></span>', () => { brush = i; tool = 'paint'; renderTools(); }, brush === i && tool === 'paint', 'phSz' + i));
    b('<span class="sw" style="background:' + color + '"></span>', () => { D.phWheel.style.display = D.phWheel.style.display === 'flex' ? 'none' : 'flex'; }, false, 'phColor');
    b('💧<br>Pick', () => { tool = tool === 'drop' ? 'paint' : 'drop'; renderTools(); if (tool === 'drop') hint('💧 Tap the wall to copy its colour'); }, tool === 'drop', 'phDrop');
    b('🎖<br>Paint Job', () => { if (!MQ) return; pushUndo(); PROG.applyPattern(MQ.cv, MQ.mt); MQ.tex.needsUpdate = true; paintDirty = now(); SFX.play('paint_stroke', .6); }, false, 'phPattern'); /* equipped paint job in one tap */
    b('🪣<br>Fill', () => fillAll(), false, 'phFill');
    b('✨<br>Camo', () => autoCamo(), false, 'phCamo');
    b('🕺<br>Pose', () => nextPose(), false, 'phPose2');
    b('🎖<br>Paint Job', () => { if (!MQ) return; pushUndo(); PROG.applyPattern(MQ.cv, MQ.mt); MQ.tex.needsUpdate = true; paintDirty = now(); SFX.play('paint_stroke', .6); }, false, 'phPattern');
    b('✕', () => openPaint(false), false, 'phClose');
  }
  function openPaint(v) {
    if (v && (myTeam() !== 'S' || R.out[myId()] || !(R.ph === 'hide' || R.ph === 'hunt'))) return; if (v && st.m !== 'm') becomeMannequin();
    paintOpen = !!v; D.phPad.style.display = v ? 'block' : 'none'; D.phTools.style.display = v ? 'flex' : 'none'; D.phWheel.style.display = 'none'; if (v) { ensureMQ(); orbit.a = (me.ry || 0); renderTools(); hint('Drag on yourself to paint · drag the background to turn'); } else sendPaint(true); barKey = ''; renderBar();
  }
  function bindPad() {
    const P = D.phPad; let mode = null, lx = 0, ly = 0;
    P.addEventListener('pointerdown', e => { e.preventDefault(); if (!MQ) return; D.phWheel.style.display = 'none'; lx = e.clientX; ly = e.clientY;
      if (tool === 'drop') { const h = pickAt(e.clientX, e.clientY, MQ.parts); if (!h) eyedrop(e.clientX, e.clientY); mode = null; return; }
      const h = pickAt(e.clientX, e.clientY, MQ.parts); if (h) { pushUndo(); mode = 'paint'; dab(h, BRUSH[brush]); } else mode = 'orbit'; try { P.setPointerCapture(e.pointerId); } catch (err) { /* capture */ } });
    P.addEventListener('pointermove', e => { if (!mode) return; if (mode === 'paint') { const h = pickAt(e.clientX, e.clientY, MQ.parts); if (h) dab(h, BRUSH[brush]); } else { orbit.a -= (e.clientX - lx) * .01; orbit.e = Math.max(-.2, Math.min(1.1, orbit.e + (e.clientY - ly) * .006)); } lx = e.clientX; ly = e.clientY; });
    const up = () => { mode = null; }; P.addEventListener('pointerup', up); P.addEventListener('pointercancel', up);
  }
  /** called right before the frame renders: paint camera orbits my mannequin */
  let testLk = null; function camHook(cam) { if (REV.on && revCam(cam)) return; if (testLk) { if (testLk.cp) cam.position.copy(testLk.cp); else cam.position.set(me.x, ARENA.y + 1.5, me.z); cam.lookAt(testLk); cam.updateMatrixWorld(); return; } if (testCam && myProp) { const p = myProp.position; cam.position.set(p.x + 1.6, p.y + 1.2, p.z + 1.9); cam.lookAt(p.x, p.y + .45, p.z); cam.updateMatrixWorld(); return; } if (!(paintOpen && MQ)) { if (!specCam(cam)) shakeCam(cam); return; } const p = MQ.root.position; cam.position.set(p.x + Math.sin(orbit.a) * orbit.d * Math.cos(orbit.e), p.y + 1.05 + Math.sin(orbit.e) * orbit.d, p.z + Math.cos(orbit.a) * orbit.d * Math.cos(orbit.e)); cam.lookAt(p.x, p.y + .95, p.z); cam.updateMatrixWorld(); }
  // ---------- abilities ----------
  function taunt() { if (myTeam() !== 'S' || R.out[myId()] || R.ph !== 'hunt' && R.ph !== 'hide') return; if (cd.taunt > 0) { toast('Taunt ready in ' + Math.ceil(cd.taunt) + ' s', 1); return; } cd.taunt = PH.TAUNT_CD; const tk = 1 + Math.floor(Math.random() * 6); send({ t: 'phtaunt', x: +me.x.toFixed(1), z: +me.z.toFixed(1), k: tk }); sfxAt('taunt' + tk, me.x, me.z); PROG.onEvent('taunt', { id: myId() });
    if (R.ph === 'hunt' && tauntsThisRound < PH.TAUNT_MAX) { tauntsThisRound++; try { ctx.payCash(PH.TAUNT_PAY, 'Prop Hunt taunt'); } catch (e) { /* cash */ } stats.pays.push(PH.TAUNT_PAY); } feed('<i>TAUNT</i><b>' + esc(nameOf(myId())) + '</b> whistled 🎵'); emit('taunt', { n: tauntsThisRound }); }
  function dropDecoy() { if (myTeam() !== 'S' || R.out[myId()]) return; if (cd.decoy > 0) { toast('Decoy ready in ' + Math.ceil(cd.decoy) + ' s', 1); return; } cd.decoy = PH.DECOY_CD; const e = { t: 'phdecoy', run: st.m === 'm' ? 1 : 0, x: +me.x.toFixed(2), z: +me.z.toFixed(2), ry: +(st.m === 'p' ? st.rr : me.ry || 0).toFixed(2), m: st.m, k: st.k, po: st.po }; send(e); placeDecoy(myId(), e); emit('decoy', {}); toast('👥 Decoy dropped — hunters who shoot it lose health', 1.8); }
  function placeDecoy(id, e) { const old = decoyOf.get(id); if (old) killDecoy(id); shared(); let o; if (e.m === 'p' && PROPS[e.k]) o = { root: buildProp(e.k, tintNear(e.k, e.x, e.z)), k: e.k }; else { const src = id === myId() ? MQ : (R3.get(id) || {}).mq; const dq = buildMannequin(false); dq.pose(POSES[e.po | 0] || POSES[0]); if (src) { dq.x.drawImage(src.cv, 0, 0); dq.tex.needsUpdate = true; } else { const V = R3.get(id); if (V && V.paint) decodePaint(dq.cv, V.paint) && (dq.tex.needsUpdate = true); } o = { root: dq.root, k: null, mq: dq }; } /* frozen snapshot: its own texture, never repainted, freed with the decoy */
    o.root.position.set(e.x, me.y || 0, e.z); o.root.rotation.y = e.ry || 0; o.until = now() + PH.DECOY_TTL * 1000; o.x = e.x; o.z = e.z; o.ry = e.ry || 0; o.po = e.po | 0; if (e.run && o.mq) { o.run = PH.DECOY_RUN; o.mq.pose(POSES[8]); } scene.add(o.root); decoyOf.set(id, o); }
  const decoyOf = new Map(); function killDecoy(id) { const o = decoyOf.get(id); if (!o) return; try { scene.remove(o.root); } catch (e) { /* gl */ } if (o.mq) o.mq.dispose(); decoyOf.delete(id); }
  function scan() { if (myTeam() !== 'H' || R.ph !== 'hunt') return; if (cd.scan > 0) { toast('Scan ready in ' + Math.ceil(cd.scan) + ' s', 1); return; } cd.scan = PH.SCAN_CD; let n = 0; for (const h of hiderTargets()) { if (Math.hypot(h.x - me.x, h.z - me.z) > PH.SCAN_R) continue; n++; sparkle(h.x, h.y + 1, h.z); } toast(n ? '📡 Scan: ' + n + ' hider' + (n > 1 ? 's' : '') + ' nearby!' : '📡 Scan: nothing within ' + PH.SCAN_R + ' m', 1.8); }
  function sparkle(x, y, z) { shared(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(G.geo.spark, G.mat.spark); m.position.set(x + (Math.random() - .5) * .6, y + (Math.random() - .5) * .8, z + (Math.random() - .5) * .6); m.renderOrder = 30; scene.add(m); scanFx.push({ m, t: PH.SCAN_S }); } }
  // ---------- targets + shooting ----------
  /** every live hider (humans + bots) with a simple hit shape */
  function hiderTargets() { const L = []; for (const [id, tm] of Object.entries(R.tm)) { if (tm !== 'S' || R.out[id] || id === myId()) continue; const b = R.bots.find(q => q.id === id); if (b) { L.push({ id, x: ARENA.x + b.x, z: ARENA.z + b.z, y: ARENA.y, r: b.m === 'p' ? PROPS[b.k].r : .36, h: b.m === 'p' ? PROPS[b.k].h : 1.8, bot: true }); continue; }
    const r = remotes.get(id); if (!r || !r.av) continue; const a = active.get(id); const s = (a && a.s) || {}; const p = r.av.root.position; L.push({ id, x: p.x, z: p.z, y: p.y, r: s.m === 'p' && PROPS[s.k] ? PROPS[s.k].r : .36, h: s.m === 'p' && PROPS[s.k] ? PROPS[s.k].h : 1.8 }); } return L; }
  /** ray vs vertical capsule (x, z, y..y+h, radius r): distance along the ray or -1 */
  function rayCyl(o, d, T) { const ox = o.x - T.x, oz = o.z - T.z; const a = d.x * d.x + d.z * d.z; if (a < 1e-6) return -1; const b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - T.r * T.r; const disc = b * b - 4 * a * c; if (disc < 0) return -1; const t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) return -1; const y = o.y + d.y * t; if (y < T.y - .05 || y > T.y + T.h + .1) return -1; return t; }
  function onFire(rr) {
    if (!on) return false; if (R.ph === 'off') return false; if (myTeam() !== 'H' || R.ph !== 'hunt' || R.out[myId()]) return true; // hiders / waiting players never attack
    if (cd.shot > 0 || me.dead > 0 || rlT > 0) return true; if (mag <= 0) { reload(); return true; } cd.shot = PH.SHOT_CD; stats.shots++; mag--; if (mag <= 0) setTimeout(reload, 200);
    const r = rr || ctx.aimRay(); const o = r.origin, d = rr ? r.direction : assist(r.origin, r.direction.clone()); let best = null, bt = PH.RANGE; kick = 1; shake = Math.max(shake, .5);
    for (const T of hiderTargets()) { const t = rayCyl(o, d, T); if (t > 0 && t < bt) { bt = t; best = { T }; } }
    for (const [id, dc] of decoyOf) { if (id === myId()) continue; const T = { x: dc.x, z: dc.z, y: 0, r: dc.k ? PROPS[dc.k].r : .36, h: dc.k ? PROPS[dc.k].h : 1.8 }; const t = rayCyl(o, d, T); if (t > 0 && t < bt) { bt = t; best = { decoy: id }; } }
    let sh = arenaMeshes.length ? (ray.set(o, d), ray.far = PH.RANGE, ray.intersectObjects(arenaMeshes, false)[0]) : null; if (!sh && d.y < -1e-4 && o.y > ARENA.y) { const tf = (ARENA.y - o.y) / d.y; if (tf > 0 && tf < bt) { sh = { distance: tf, point: o.clone().addScaledVector(d, tf), face: { normal: new THREE.Vector3(0, 1, 0) }, object: { name: 'floor', matrixWorld: new THREE.Matrix4() } }; } } /* floor plane fallback */
    ray.far = Infinity; let floorHit = false; if (sh && sh.distance < bt) { bt = sh.distance; best = null; floorHit = sh.object.name === 'floor' || sh.object.name === 'ground'; }
    const end = o.clone().addScaledVector(d, bt); showShot(o, end, d, sh && !best ? sh : null, myCi(), true, !!(best && best.T)); SFX.play('blast', .85);
    send({ t: 'phshot', c: myId(), o: [+o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2)], e: [+end.x.toFixed(2), +end.y.toFixed(2), +end.z.toFixed(2)] });
    if (best && best.T) { stats.hits++; hitFx(best.T.id, null, myId()); hitHider(best.T.id, myId()); bodySplat(best.T.id, o, d, myCi()); hitMark(); emit('shot', { hit: 1 }); }
    else if (best && best.decoy) { wrongHit('a decoy'); const id = best.decoy; killDecoy(id); send({ t: 'phdkill', id }); }
    else if (sh && !floorHit && bt < PH.RANGE) { { const nm = String(sh.object.name || ''), kk = nm.startsWith('prop-') ? nm.slice(5) : ''; wrongHit(kk ? 'a real ' + (PROPS[kk] ? PROPS[kk].n.toLowerCase() : kk) : 'the scenery'); } }
    return true;
  }
  // ---------- hit feedback: white flash + pulsing orange rim on a shot prop (synced to everyone), floating numbers, a small health bar. No lights: shared materials, pooled DOM ----------
  const HITS = new Map(), popped = new Set(); const HIT_GLOW = 6000, HIT_FLASH = 260; const hpBars = [], floats = []; let floatI = 0, bigHold = 0; const _pj = new THREE.Vector3(), _po = { x: 0, y: 0 }, _hs = new THREE.Vector3(), _hc = new THREE.Vector3();
  function projectTo(x, y, z) { const cam = ctx.cam(); if (!cam) return false; _pj.set(x, y, z).project(cam); if (_pj.z > 1 || _pj.z < -1) return false; _po.x = (_pj.x * .5 + .5) * (mount.clientWidth || innerWidth); _po.y = (-_pj.y * .5 + .5) * (mount.clientHeight || innerHeight); return true; }
  function floatEl(text, cls, x, y) { const C = D.phFloat; if (!C) return; if (floats.length && floats[0].parentNode !== C) floats.length = 0; while (floats.length < 8) { const q = document.createElement('span'); C.appendChild(q); floats.push(q); } const q = floats[floatI++ % floats.length]; q.className = ''; q.textContent = text; q.style.left = x + 'px'; q.style.top = y + 'px'; void q.offsetWidth; q.className = 'on ' + cls; }
  function floatAt(x, y, z, text, cls) { if (projectTo(x, y, z)) floatEl(text, cls, _po.x, _po.y); else floatCenter(text, cls); }
  function floatCenter(text, cls) { floatEl(text, cls, (mount.clientWidth || innerWidth) / 2, (mount.clientHeight || innerHeight) * .4); }
  function visOf(id) { const V = R3.get(id); const obj = V && (V.prop || (V.mq && V.mq.root)); return obj ? { obj, h: V.prop ? (PROPS[V.k] ? PROPS[V.k].h : 1) : 1.8 } : null; }
  /** one flash + rim mesh per visible part (same geometry, shared materials), built once per disguise and only toggled afterwards */
  function fxAttach(obj) {
    const rim = [], fl = [], src = []; obj.traverse(m => { if (m.isMesh && !m.isSkinnedMesh && !m.userData.phfx && m.material && !m.material.isMeshBasicMaterial) src.push(m); });
    for (const m of src) { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); g.boundingBox.getSize(_hs); g.boundingBox.getCenter(_hc);
      for (const [mat, d, list, ro] of [[G.mat.hitRim, .08, rim, 4], [G.mat.hitGlow, .015, rim, 5], [G.mat.hitFlash, .03, fl, 6]]) { if (!mat) continue; const q = new THREE.Mesh(g, mat); const sx = Math.min(1.7, 1 + 2 * d / Math.max(.05, _hs.x)), sy = Math.min(1.7, 1 + 2 * d / Math.max(.05, _hs.y)), sz = Math.min(1.7, 1 + 2 * d / Math.max(.05, _hs.z)); q.scale.set(sx, sy, sz); q.position.set(_hc.x * (1 - sx), _hc.y * (1 - sy), _hc.z * (1 - sz)); q.userData.phfx = 1; q.renderOrder = ro; q.visible = false; q.castShadow = false; q.receiveShadow = false; q.raycast = () => {}; m.add(q); list.push(q); } }
    const fx = { rim, fl, rv: false, fv: false }; obj.userData.phFx = fx; return fx; }
  /** a hider took a paintball (hp = what is left, null = I just shot it and don't know yet). Everyone calls this, so every hunter sees it. */
  function hitFx(id, hp, by) {
    if (id === myId() || !on) return; const t = now(); let H = HITS.get(id); if (!H) { H = { until: 0, flashUntil: 0, hp: null }; HITS.set(id, H); }
    const mine = by === myId(); H.until = t + HIT_GLOW; if (hp != null) H.hp = hp; else H.hp = Math.max(0, (H.hp == null ? PH.HP : H.hp) - dmgOf(id));
    if (hp == null || !mine) { H.flashUntil = t + HIT_FLASH; const v = visOf(id), p = v ? v.obj.position : posOf(id); if (p) { floatAt(p.x, (v ? p.y + v.h * .6 : ARENA.y + 1), p.z, '-' + dmgOf(id), 'hit'); if (!mine) sfxAt('hitmark', p.x, p.z, .9); } stats.hitFx = (stats.hitFx || 0) + 1; } }
  function announceHp(id, hp, by) { send({ t: 'phhp', id, hp, by }); hitFx(id, hp, by); }
  function hitFxTick() {
    const t = now(); const gm = G && G.mat; if (gm && gm.hitRim) { const pu = .5 + .5 * Math.sin(t / 95); gm.hitRim.opacity = .6 + .4 * pu; gm.hitRim.color.setRGB(1, .45 + .3 * pu, .05); gm.hitGlow.opacity = .16 + .3 * pu; }
    let bi = 0; for (const [id, H] of HITS) { const alive = t < H.until && !R.out[id], v = visOf(id);
      if (v) { const fx = v.obj.userData.phFx || (alive ? fxAttach(v.obj) : null); if (fx) { const fv = alive && t < H.flashUntil; if (alive !== fx.rv) { for (const q of fx.rim) q.visible = alive; fx.rv = alive; } if (fv !== fx.fv) { for (const q of fx.fl) q.visible = fv; fx.fv = fv; } }
        if (alive && H.hp != null && projectTo(v.obj.position.x, v.obj.position.y + v.h + .35, v.obj.position.z)) { const C = D.phHpb; if (C) { if (hpBars.length && hpBars[0].parentNode !== C) hpBars.length = 0; while (hpBars.length <= bi) { const b = document.createElement('div'); b.innerHTML = '<i></i>'; C.appendChild(b); hpBars.push(b); } const b = hpBars[bi++], f = Math.max(0, Math.min(1, H.hp / PH.HP)); b.style.display = 'block'; b.style.left = _po.x + 'px'; b.style.top = _po.y + 'px'; const ii = b.firstChild; ii.style.width = (f * 100) + '%'; ii.style.background = f > .6 ? '#4cd964' : f > .3 ? '#ffb020' : '#ff3b30'; } } }
      if (!alive) HITS.delete(id); }
    for (let i = bi; i < hpBars.length; i++) if (hpBars[i].style.display !== 'none') hpBars[i].style.display = 'none'; }
  function wrongHit(what) { stats.wrong++; SFX.play('wrong_hit', .45); me.hp = Math.max(PH.MISS_FLOOR, (me.hp || 100) - PH.MISS); missMark(); floatCenter((/decoy/.test(what) ? 'DECOY!' : 'WRONG!') + ' -' + PH.MISS, 'bad'); toast((/decoy/.test(what) ? 'Decoy!' : 'Scenery!') + ' -' + PH.MISS + ' HP', .9); } /* no jam: the pistol never stops firing; misses can't take HP below MISS_FLOOR */
  let mmT = 0; function missMark() { const e = D.phHM; if (!e) return; e.style.display = 'block'; e.classList.add('on', 'miss'); clearTimeout(mmT); mmT = setTimeout(() => e.classList.remove('on', 'miss'), PH.HM_MS || 140); }
  let mag = PH.MAG, rlT = 0; function reload() { if (rlT > 0 || mag >= PH.MAG || myTeam() !== 'H') return; rlT = PH.RELOAD; SFX.play('reload', .8); }
  /** a real paintball: flies from the muzzle on a gravity arc that lands on the aimed point, bursts into a splatter decal + droplets */
  function showShot(o, end, d, surf, ci = 0, mine = false, body = false) { if (!balls.length) return; let from = o; if (mine && myBlaster && myBlaster.visible) { myBlaster.updateMatrixWorld(true); from = myBlaster.localToWorld(_bm.set(0, .006, .19)); } const n = surf && surf.face ? surf.face.normal.clone().transformDirection(surf.object.matrixWorld) : d.clone().negate(); launchBall(from, end, n, !!surf || (!body && end.y <= ARENA.y + .35), body, ci); } /* floor hits always leave a splat */
  function hitHider(id, by) { const b = R.bots.find(q => q.id === id); if (b) { if (isHost()) botHurt(b, by); else send({ t: 'phhit', to: id, by }); return; } send({ t: 'phhit', to: id, by }); }
  function botHurt(b, by) { if (R.out[b.id]) return; b.hp -= dmgFor(b.m, b.k); if (b.hp <= 0) declareOut(b.id, by); else { announceHp(b.id, b.hp, by); botFlee(b, by); } }
  function declareOut(id, by) { if (R.out[id]) return; R.out[id] = 1; R.st[by] = R.st[by] || { c: 0 }; R.st[by].c = (R.st[by].c || 0) + 1; const e = { t: 'phout', id, by }; send(e); gotOut(e); if (isHost()) { broadcastRound(); checkEnd(); } }
  function gotOut(e) { PROG.onEvent('out', { id: e.id, byMe: e.by === myId(), left: (R.end - now()) / 1000 }); HITS.delete(e.id); const pk = R.n + ':' + e.id, first = !popped.has(pk); popped.add(pk); if (first && !startDeath(e.id, e.by)) popConfetti(e.id); R.out[e.id] = 1; if (e.by) { R.st[e.by] = R.st[e.by] || { c: 0 }; if (!isHost()) R.st[e.by].c = Math.max(R.st[e.by].c || 0, 0); } SFX.play('found', e.by === myId() || e.id === myId() ? 1 : .5); if (e.by === myId()) { myCatches++; toast('🎯 You caught ' + nameOf(e.id) + '!', 2); } if (e.id === myId()) { stats.caught++; toast('🎨 You were caught by ' + nameOf(e.by) + '! Spectating till the round ends', 3); if (paintOpen) openPaint(false); clearMyDisguise(); }
    { const byN = e.by ? nameOf(e.by) : 'A hunter'; feed('<i>CAUGHT</i><b>' + esc(byN) + '</b> caught <b>' + esc(nameOf(e.id)) + '</b>'); if (first) big('CAUGHT!', e.id === myId() ? byN + ' caught you' : byN + ' caught ' + nameOf(e.id), 1500, false, 'caught'); } const tg = R3.get(e.id); if (tg) setTimeout(() => { try { if (R.out[e.id]) clearVis(tg); } catch (er) { /* gone */ } }, 230); if (e.by === myId() || e.id === myId()) flash(); try { SOC.onOut(e); } catch (er) { /* PH-SOCIAL */ } emit('catch', { id: e.id, by: e.by, mine: e.by === myId(), caught: e.id === myId() }); }
  function clearMyDisguise() { if (MQ) { MQ.dispose(); MQ = null; } if (myProp) { scene.remove(myProp); myProp = null; } undo.length = 0; st.m = 'm'; st.k = null; st.lk = 0; st.po = 0; paintSent = ''; barKey = ''; }
  // ---------- round flow (host) ----------
  const present = id => R.bots.some(b => b.id === id) || humans().includes(id);
  function participants() { return [...humans(), ...R.bots.map(b => b.id)]; }
  function makeBots() { const need = Math.max(0, Math.min(3, PH.FILL_TO - humans().length)); const names = ['Bot Ace', 'Bot Pixel', 'Bot Mango']; const cur = R.bots.slice(0, need); while (cur.length < need) cur.push({ id: 'bot' + (cur.length + 1), name: names[cur.length] }); R.bots = cur; }
  function assignTeams() { makeBots(); const hs = humans(), all = participants(); const nH = Math.max(1, Math.round(all.length / 4)); const tm = {}; const bs = R.bots.map(b => b.id), cyc = hs.length + (bs.length && hs.length < 2 ? 1 : 0), i = (Math.max(1, R.n) - 1) % cyc; const order = i < hs.length ? [...hs.slice(i), ...hs.slice(0, i), ...bs] : [...bs, ...hs]; /* humans take turns hunting; a solo player alternates with a bot hunter */ const hunters = order.slice(0, Math.min(nH, order.length)); for (const id of all) tm[id] = hunters.includes(id) ? 'H' : 'S'; R.tm = tm; }
  function setPhase(ph, secs) { R.ph = ph; R.end = now() + secs * 1000; if (ph === 'hide') { R.n++; assignTeams(); R.out = {}; R.st = {}; R.win = null; botsHide(); } if (ph === 'res') { R.resN = R.n; const alive = Object.entries(R.tm).filter(([id, t]) => t === 'S' && !R.out[id] && present(id)).length; R.win = alive ? 'S' : 'H'; if (alive) R.end += (.6 + alive * PH.REVEAL_S) * 1000; /* the hider reveal plays first */ } broadcastRound(); applyRound(true); }
  function broadcastRound() { lastRoundSend = now(); send({ t: 'phr', n: R.n, rn: R.resN || R.n, ph: R.ph, left: Math.max(0, Math.round(R.end - now())), tm: R.tm, out: R.out, st: R.st, win: R.win, bots: R.bots.map(b => ({ id: b.id, name: b.name })) }); }
  function checkEnd() { if (R.ph !== 'hunt') return; const alive = Object.entries(R.tm).filter(([id, t]) => t === 'S' && !R.out[id] && present(id)).length; if (!alive) setPhase('res', PH.RES_S); }
  function hostTick() { const left = (R.end - now()) / 1000; if (R.ph === 'off' || R.ph === 'lobby') { if (R.ph === 'off') setPhase('lobby', PH.LOBBY_S); else if (left <= 0) setPhase('hide', PH.HIDE_S); }
    else if (R.ph === 'hide' && left <= 0) setPhase('hunt', PH.HUNT_S); else if (R.ph === 'hunt') { if (left <= 0) setPhase('res', PH.RES_S); else checkEnd(); } else if (R.ph === 'res' && left <= 0) setPhase('hide', PH.HIDE_S);
    rosterTick(); if (now() - lastRoundSend > 2500) broadcastRound(); }
  /** host: drop players who left, let late joiners take a bot hider's slot (or hide) during Hiding Time / the first 20 s of the Hunt */
  let rosterT = 0; function rosterTick() { if (now() - rosterT < 1000) return; rosterT = now(); if (R.ph !== 'hide' && R.ph !== 'hunt') return; let ch = false;
    for (const id of Object.keys(R.tm)) if (!present(id)) { delete R.tm[id]; ch = true; }
    const early = R.ph === 'hide' || (R.end - now()) > (PH.HUNT_S - 20) * 1000;
    if (early) for (const h of humans()) { if (R.tm[h]) continue; const b = R.bots.find(q => R.tm[q.id] === 'S' && !R.out[q.id]); if (b) { delete R.tm[b.id]; R.bots = R.bots.filter(q => q !== b); const V = R3.get(b.id); if (V) { clearVis(V); R3.delete(b.id); } } R.tm[h] = 'S'; ch = true; }
    if (ch) { broadcastRound(); checkEnd(); } }
  // ---------- bots (host simulates, everyone renders) ----------
  const botVis = new Map(); let botSendT = 0;
  /* realistic hunter bots: creator characters (men + women, random looks) holding the paintball pistol in their hands (botChars.js) */
  let crowd = null;
  function hunterFig(b) {
    if (!crowd) crowd = createBotCrowd({ scene, aud, salt: 3131, gun: 'pistol' });
    return crowd.get(b.id, { slot: Math.max(0, R.bots.indexOf(b)), gun: 'pistol', gunMake: () => { shared(); const o = buildBlaster(); if (o.parent) o.parent.remove(o); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1.15); o.visible = true; return o; } });
  }
  function cageSpot(r) { const h = A ? A.hunterSpawn : new THREE.Vector3(ARENA.x, 0, ARENA.z); return [h.x - ARENA.x + (r() - .5) * 1.2, h.z - ARENA.z + (r() - .5) * 1.2]; }
  /** a spot hugging a full-height wall: arena-local x, z and the facing (back to the wall) */
  function wallSpot(r) { const W = walls(); for (let t = 0; t < 30 && W.length; t++) { const c = W[Math.floor(r() * W.length)]; const alongX = (c.x1 - c.x0) >= (c.z1 - c.z0); const s = r() < .5 ? 1 : -1; let x, z, ry;
      if (alongX) { x = c.x0 + 1.1 + r() * Math.max(0, c.x1 - c.x0 - 2.2); z = s > 0 ? c.z1 + .42 : c.z0 - .42; ry = s > 0 ? 0 : Math.PI; } else { z = c.z0 + 1.1 + r() * Math.max(0, c.z1 - c.z0 - 2.2); x = s > 0 ? c.x1 + .42 : c.x0 - .42; ry = s > 0 ? Math.PI / 2 : -Math.PI / 2; }
      if (!inA(x, z, -1.2) || solidAt(x, z, .15)) continue; if (A && Math.hypot(x - A.hunterSpawn.x, z - A.hunterSpawn.z) < 7) continue; return [x - ARENA.x, z - ARENA.z, ry]; }
    const h = A ? A.hiderSpawns[Math.floor(r() * A.hiderSpawns.length)] : { x: ARENA.x, z: ARENA.z }; return [h.x - ARENA.x, h.z - ARENA.z, 0]; }
  function botsHide() { const r = rng(hash('bots' + R.n + myId())); const free = spots.slice(); for (const b of R.bots) { b.hp = PH.HP; b.t = 0; b.flee = 0; b.panic = 0; b.panicCd = 0; b.chgCd = 0; b.shotT = 1 + r() * 2; const tm = R.tm[b.id];
      if (tm === 'H') { b.m = 'h'; [b.x, b.z] = cageSpot(r); b.ry = 0; b.wp = null; continue; }
      let placed = false; if (r() < .8 && free.length) { for (let t = 0; t < 8 && free.length && !placed; t++) { const S = free.splice(Math.floor(r() * free.length), 1)[0]; const a = r() * 6.28; const x = S.x + Math.cos(a) * 1.2, z = S.z + Math.sin(a) * 1.2; if ((S.y || 0) > .2 || solidAt(ARENA.x + x, ARENA.z + z, .25) || !inA(ARENA.x + x, ARENA.z + z, -1)) continue; b.m = 'p'; b.k = S.k; b.x = x; b.z = z; b.ry = S.ry; placed = true; } }
      if (!placed) { const [x, z, ry] = wallSpot(r); b.m = 'm'; b.po = 1 + Math.floor(r() * (POSES.length - 1)); b.x = x; b.z = z; b.ry = ry; b.camo = 1; } } }
  function botsTick(dt) { if (!isHost() || !(R.ph === 'hide' || R.ph === 'hunt')) return; for (const b of R.bots) { if (R.tm[b.id] === 'S') { botFleeTick(b, dt); continue; } if (R.tm[b.id] !== 'H' || R.ph !== 'hunt') continue; // hunter bot: wander + take shots at hiders it walks near
      if (!b.wp || Math.hypot(b.wp[0] - b.x, b.wp[1] - b.z) < .8) { let w = null; for (let t = 0; t < 12 && !w; t++) { const c = [(Math.random() * 2 - 1) * (ARENA.hw - 2), (Math.random() * 2 - 1) * (ARENA.hd - 2)]; if (!solidAt(ARENA.x + c[0], ARENA.z + c[1], .4)) w = c; } b.wp = w || [0, 0]; } const dx = b.wp[0] - b.x, dz = b.wp[1] - b.z, L = Math.hypot(dx, dz) || 1; let nx = b.x + dx / L * 2.4 * dt, nz = b.z + dz / L * 2.4 * dt; { const ps = personalSpace(ARENA.x + b.x, ARENA.z + b.z, me.x, me.z, dt, 4, 3); if (ps) { nx += ps[0]; nz += ps[1]; } } /* hunters keep their distance from you */ const [wx, wz] = A2W(nx, nz); if (!col.hit(wx, wz, .3)) { b.x = nx; b.z = nz; } else b.wp = null; b.ry = Math.atan2(dx, dz);
      b.shotT -= dt; if (b.shotT <= 0) { b.shotT = 1.4 + Math.random() * 1.6; let tgt = null, td = 9; for (const [id, t] of Object.entries(R.tm)) { if (t !== 'S' || R.out[id]) continue; const p = posOf(id); if (!p) continue; const d2 = Math.hypot(p.x - (ARENA.x + b.x), p.z - (ARENA.z + b.z)); if (d2 < td) { td = d2; tgt = { id, p }; } }
        let o = [ARENA.x + b.x, 1.4, ARENA.z + b.z]; if (tgt) b.ry = Math.atan2(tgt.p.x - (ARENA.x + b.x), tgt.p.z - (ARENA.z + b.z)); { const mz = crowd && crowd.muzzle(b.id); if (mz) o = [+mz.x.toFixed(2), +mz.y.toFixed(2), +mz.z.toFixed(2)]; } if (tgt && Math.random() < .4) { const e = { t: 'phshot', o, e: [tgt.p.x, 1, tgt.p.z], by: b.id }; send(e); remoteShot(e); if (tgt.id.startsWith('bot')) { const vb = R.bots.find(q => q.id === tgt.id); if (vb) botHurt(vb, b.id); } else if (tgt.id === myId()) gotHit(b.id); else send({ t: 'phhit', to: tgt.id, by: b.id }); } else { const a = b.ry + (Math.random() - .5) * .6; const e = { t: 'phshot', o, e: [o[0] + Math.sin(a) * 8, .8, o[2] + Math.cos(a) * 8], by: b.id }; send(e); remoteShot(e); } } }
    botSendT -= dt; if (botSendT <= 0) { botSendT = R.bots.some(q => q.flee > 0) ? .12 : .4; send({ t: 'phbots', b: R.bots.map(b => ({ id: b.id, x: +b.x.toFixed(2), z: +b.z.toFixed(2), ry: +(b.ry || 0).toFixed(2), m: b.m, k: b.k, po: b.po })) }); } }
  function posOf(id) { if (id === myId()) return { x: me.x, z: me.z }; const b = R.bots.find(q => q.id === id); if (b) return { x: ARENA.x + b.x, z: ARENA.z + b.z }; const r = remotes.get(id); return r && r.av ? { x: r.av.root.position.x, z: r.av.root.position.z } : null; }
  function gotHit(by) { if (myTeam() !== 'S' || R.out[myId()] || R.ph !== 'hunt') return; const dm = dmgFor(st.m, st.k); st.hp -= dm; flash(); shake = Math.max(shake, 1.2); SFX.play('wrong_hit', .5); floatCenter('-' + dm, 'hurt'); toast('💥 Paint hit! ' + Math.max(0, st.hp) + ' HP left — move!', 1.4); if (st.hp <= 0) declareOut(myId(), by); else { send({ t: 'phhp', id: myId(), hp: st.hp, by }); panicStart(); } }
  // ---------- applying round state on every phone ----------
  let lastPh = '', lastN = -1;
  function applyRound(force) {
    const t = myTeam(), changed = R.ph !== lastPh || R.n !== lastN; if (!changed && !force) return; const prev = lastPh; lastPh = R.ph; lastN = R.n; barKey = '';
    if (R.ph === 'hide' && (prev !== 'hide' || force)) { clearConf(); // round start: reset, teleport, disguise
      PROG.onEvent('hide'); HITS.clear(); popped.clear(); clearMyDisguise(); for (const id of [...decoyOf.keys()]) killDecoy(id); for (const V of R3.values()) { V.paint = null; clearVis(V); } st.hp = PH.HP; me.hp = 100; tauntsThisRound = 0; myCatches = 0; cd = { shot: 0, scan: 0, taunt: 0, decoy: 0, dash: 0, change: 0, panic: 0 }; dashT = 0; panicT = 0; killDying(); endReveal(true); mag = PH.MAG; rlT = 0; spec.id = null; D.phRes.style.display = 'none'; maybeTips(t); emit('roundStart', { n: R.n, team: t });
      gateOpen(false); const r = rng(hash(myId() + R.n)); if (t === 'H') { const [x, z] = A2W(...cageSpot(r)); me.x = x; me.z = z; me.ry = 0; toast('🔫 Round ' + R.n + ': you are a HUNTER — wait for Hiding Time to end', 3); }
      else if (t === 'S') { const hs = A ? A.hiderSpawns : null, q = hs && hs.length ? hs[Math.floor(r() * hs.length)] : { x: ARENA.x, z: ARENA.z }; me.x = q.x + (r() - .5) * .8; me.z = q.z + (r() - .5) * .8; { const ks = nearKinds(40); if (ks.length) { becomeProp(ks[0]); } else ensureMQ(); } toast('📦 Round ' + R.n + ': you are a HIDER — you are an everyday object. Walk next to matching props, Rotate, Lock. (Mannequin is optional.)', 3.5); }
      try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ } sendMe(true);
    }
    if (R.ph === 'hunt' && prev !== 'hunt') { PROG.onEvent('hunt'); SFX.play('hunt_start', .9); setTimeout(() => SFX.play('whoosh', .8), 250); gateOpen(true); big('HUNT', t === 'H' ? 'Gate open · find them' : 'Hunters released', PH.BIG_MS || 1500); emit('huntStart', { n: R.n, team: t }); }
    if (R.ph !== 'hunt' && prev === 'hunt') gateOpen(false);
    if (R.ph === 'hunt' && prev !== 'hunt' && t === 'H') { toast('👀 GO! Find the hiders — shooting real props costs health', 2.5); }
    if (R.ph === 'res' && prev !== 'res') { startReveal(); showResults(); }
    if (R.ph !== 'res') { endReveal(true); D.phRes.style.display = 'none'; } renderBar();
  }
  function showResults() {
    if (paintOpen) openPaint(false); const t = myTeam(); const survived = t === 'S' && !R.out[myId()]; let pay = 0; const parts = [];
    if (paidRound !== R.n && t !== 'W') { paidRound = R.n; if (survived) { pay += PH.PAY_SURV; parts.push('survived $' + PH.PAY_SURV); } if (t === 'S' && R.win === 'S') { pay += PH.PAY_WIN; parts.push('hiders win $' + PH.PAY_WIN); } if (survived && R.win === 'S') { pay += PH.PAY_CLUTCH; parts.push('last-10s survive bonus $' + PH.PAY_CLUTCH); } const c = (R.st[myId()] && R.st[myId()].c) || myCatches; if (t === 'H' && c) { pay += c * PH.PAY_CATCH; parts.push(c + ' catch' + (c > 1 ? 'es' : '') + ' $' + c * PH.PAY_CATCH); } if (t === 'H' && R.win === 'H') { pay += PH.PAY_HWIN; parts.push('hunters win $' + PH.PAY_HWIN); }
      if (tauntsThisRound) parts.push(tauntsThisRound + ' taunt' + (tauntsThisRound > 1 ? 's' : '') + ' $' + tauntsThisRound * PH.TAUNT_PAY + ' (paid)'); }
    let RW = null, GR = null; if (t !== 'W' && progRound !== R.n) { progRound = R.n; paidRound = R.n; const isMvp = (() => { let b = null, bc = 0; for (const [id, q] of Object.entries(R.st)) if (R.tm[id] === 'H' && (q.c || 0) > bc) { bc = q.c; b = id; } if (b) return b; return Object.keys(R.tm).find(id => R.tm[id] === 'S' && !R.out[id]) || null; })() === myId(); /* ALL end-of-round payouts (round cash, progression bonus, MVP bonus, XP, locker cosmetics) go through grantMatchRewards once per round */
      try { dispatchEvent(new CustomEvent('atq:prophunt', { detail: { team: t, win: R.win === t, survived, catches: t === 'H' ? ((R.st[myId()] && R.st[myId()].c) || myCatches || 0) : 0 } })); } catch (e) { /* AQG-META */ }
      try { /* RANKED-HOOK: one ranked result per finished round (report only, no payout) */ const rk = reportRankedResult({ mode: 'prophunt', won: R.win === t, kills: t === 'H' ? (((R.st[myId()] && R.st[myId()].c) || myCatches || 0) | 0) : 0, deaths: (t === 'S' && R.out[myId()]) ? 1 : 0, mvp: isMvp }); if (rk && typeof rk.delta === 'number') parts.push((rk.delta >= 0 ? '+' : '') + rk.delta + ' RP'); } catch (e) { /* ranked */ }
      GR = grantMatchRewards({ mode: 'prophunt', won: R.win === t, kills: (R.st[myId()] && R.st[myId()].c) || myCatches, mvp: isMvp, baseCash: pay, prog: PROG, progInput: { team: t, survived, win: R.win === t, catches: (R.st[myId()] && R.st[myId()].c) || myCatches, taunts: tauntsThisRound, asProp: st.m === 'p' }, payCash: (n, w) => ctx.payCash(n, w) }); RW = GR.RW; if (GR.cash) stats.pays.push(GR.cash); if (isMvp) parts.push('MVP +$' + GR.mvpCash); stats.grant = GR; }
    const rows = participants().filter(id => R.tm[id]).map(id => { const tm = R.tm[id], c = (R.st[id] && R.st[id].c) || 0; return '<tr class="' + (id === myId() ? 'me' : '') + '"><td>' + (tm === 'H' ? '🔫 Hunter' : '🎨 Hider') + '</td><td><b>' + esc(nameOf(id)) + '</b>' + (id.startsWith('bot') ? ' <small>(bot)</small>' : '') + '</td><td>' + (tm === 'S' ? (R.out[id] ? '❌ Caught' : '✅ Survived') : c + ' catch' + (c === 1 ? '' : 'es')) + '</td></tr>'; }).join('');
    const mvp = (() => { let b = null, bc = 0; for (const [id, q] of Object.entries(R.st)) if (R.tm[id] === 'H' && (q.c || 0) > bc) { bc = q.c; b = id; } if (b) return nameOf(b) + ' · ' + bc + ' catch' + (bc > 1 ? 'es' : ''); const sv = Object.keys(R.tm).find(id => R.tm[id] === 'S' && !R.out[id]); return sv ? nameOf(sv) + ' · survived' : ''; })();
    const nfL = Object.entries(R.tm).filter(([id, q]) => q === 'S' && !R.out[id] && present(id)).map(([id]) => esc(id === myId() ? 'You' : nameOf(id)) + ' (as ' + (/^[aeiou]/i.test(objName(id)) ? 'an ' : 'a ') + esc(objName(id)) + ')'); const nfHtml = nfL.length ? '<div class="nf">Not found: ' + nfL.join(' · ') + '</div>' : '';
    const resRound = Math.max(1, R.resN || R.n); emit('roundEnd', { n: resRound, win: R.win, team: t, survived, catches: (R.st[myId()] && R.st[myId()].c) || myCatches, pay }); if (survived) emit('survive', { n: resRound, pay });
    D.phRes.innerHTML = '<div class="card ' + (R.win === t ? 'won' : 'lost') + '"><div class="acc"></div><h2>PAINT &amp; PROP HUNT <small>ROUND ' + resRound + '</small></h2><div class="tag">' + (t === 'W' ? 'SPECTATOR' : R.win === t ? 'VICTORY' : 'DEFEAT') + '</div>' + (mvp ? '<div class="mvp">MVP &nbsp;<b>' + esc(mvp) + '</b></div>' : '') + '<div class="win">' + (R.win === 'S' ? 'Hiders win · the hunters ran out of time' : 'Hunters win · every hider was caught') + '</div>' + nfHtml + '<table>' + rows + '</table><div class="cash">' + (pay ? '+$' + pay.toLocaleString('en-US') + ' cash' : 'No cash this round') + '</div><div class="nx">' + esc(parts.join(' · ')) + '</div>' + PROG.resultsHtml(participants().filter(id => R.tm[id]).map(id => ({ id, name: nameOf(id), team: R.tm[id], out: !!R.out[id], catches: (R.st[id] && R.st[id].c) || 0 })), RW) + '<div class="nx" id="phNext">Teams swap · next round soon</div><div class="row">' + (isFriendRoom() ? '<button type="button" id="phBackQF">Back to Quiet Falls</button>' : '') + '<button type="button" id="phLocker">🎖 Locker</button><button type="button" id="phExit">Exit to Menu</button></div></div>';
    if (t !== 'W') SFX.play(R.win === t ? 'round_win' : 'round_lose', .9);
    D.phRes.style.display = REV.on ? 'none' : 'flex'; PROG.afterResults(D.phRes); const ex = D.phRes.querySelector('#phExit'); if (ex) ex.onclick = e => { e.stopPropagation(); try { ctx.exitTown(); } catch (err) { /* exit */ } }; const bq = D.phRes.querySelector('#phBackQF'); if (bq) bq.onclick = e => { e.stopPropagation(); send({ t: 'phoff' }); stopMode(); };
    try { setTimeout(() => { try { aud.play && aud.play('coins', { vol: .6, flat: true }); } catch (e) { /* sfx */ } }, 900); } catch (e) { /* sfx */ }
    SOC.onResults({ team: t, survived, catches: (R.st[myId()] && R.st[myId()].c) || myCatches }); /* PH-SOCIAL */
  }
  // ---------- network ----------
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('ph')) return false; stats.recv++;
    if (e.t === 'phon') { if (!on && !left) startMode(false); return true; } if (left) return true; /* I left Prop Hunt: ignore its traffic until I rejoin */
    if (e.t === 'phoff') { active.delete(from); const V = R3.get(from); if (V) { clearVis(V); R3.delete(from); } if (on && isHost()) { delete R.tm[from]; broadcastRound(); checkEnd(); } return true; }
    if (!on) { if (e.t === 'phr' || e.t === 'phme') startMode(false); else return true; }
    const A = active.get(from) || { t: 0, s: {} }; A.t = now(); active.set(from, A);
    if (SOC.onEvt(e, from)) return true; /* PH-SOCIAL: phvote / phv / phvt / phmap */
    if (e.t === 'phme') { A.s = e.s || {}; }
    else if (e.t === 'phr') { if (isHost() && from !== myId() && humans().length > 1 && myId() < from) { broadcastRound(); return true; } /* two hosts for a moment: the lower id wins */
      const wasPh = R.ph, wasN = R.n, oldOut = R.out; R.n = e.n | 0; R.resN = e.rn | 0 || R.n; R.ph = e.ph; R.end = now() + (+e.left || 0); R.tm = e.tm || {}; R.out = e.out || {}; R.st = e.st || {}; R.win = e.win || null; const keep = new Map(R.bots.map(b => [b.id, b])); R.bots = (e.bots || []).map(b => Object.assign(keep.get(b.id) || { x: 0, z: 0, m: 'h' }, b)); if (R.out[myId()] && (MQ || myProp)) clearMyDisguise(); applyRound(wasPh !== R.ph || wasN !== R.n); if (wasPh === 'hunt' && R.ph === 'hunt' && wasN === R.n) for (const id of Object.keys(R.out)) if (R.out[id] && !oldOut[id] && !popped.has(R.n + ':' + id)) gotOut({ t: 'phout', id, by: '' }); }
    else if (e.t === 'phpaint') { const V = vis(from); stats.paintRecv++; V.paint = e.d; if (V.mq) decodePaint(V.mq.cv, e.d) && (V.mq.tex.needsUpdate = true); }
    else if (e.t === 'phhit') { if (e.to === myId()) gotHit(e.by); else if (isHost()) { const b = R.bots.find(q => q.id === e.to); if (b) botHurt(b, e.by); } }
    else if (e.t === 'phhp') { if (from !== myId() && e.id) hitFx(String(e.id), +e.hp, String(e.by || '')); }
    else if (e.t === 'phout') { if (!R.out[e.id]) { if (isHost()) { R.st[e.by] = R.st[e.by] || { c: 0 }; R.st[e.by].c = (R.st[e.by].c || 0) + 1; } gotOut(e); if (isHost()) { broadcastRound(); checkEnd(); } } }
    else if (e.t === 'phshot') remoteShot(e);
    else if (e.t === 'phtaunt') { PROG.onEvent('taunt', { id: from }); sfxAt('taunt' + Math.max(1, Math.min(6, e.k | 0 || 1)), +e.x || 0, +e.z || 0); feed('<i>TAUNT</i>🎵 <b>' + esc(nameOf(from)) + '</b> whistled somewhere…'); }
    else if (e.t === 'phdecoy') placeDecoy(from, e);
    else if (e.t === 'phdkill') killDecoy(e.id);
    else if (e.t === 'phbots') { for (const q of e.b || []) { const b = R.bots.find(x => x.id === q.id); if (!b) continue; if (isHost()) { Object.assign(b, q); continue; } const snap = !b.sm || Math.hypot(q.x - b.x, q.z - b.z) > 6; b.tx = q.x; b.tz = q.z; b.sm = 1; const { x, z, ...rest } = q; Object.assign(b, rest); if (snap) { b.x = q.x; b.z = q.z; } } }
    else if (e.t === 'phpoof') poofAt(+e.x || 0, +e.z || 0, false);
    return true;
  }
  function remoteShot(e) { if (!tracer || !Array.isArray(e.o) || !Array.isArray(e.e)) return; if (e.by && crowd && crowd.fig(e.by)) { try { crowd.shoot(e.by, null, null, null, { tracer: false, flash: false, sound: false }); } catch (err) { /* bot anim */ } } const o = new THREE.Vector3(...e.o), en = new THREE.Vector3(...e.e); const dd = en.clone().sub(o); const L = dd.length(); dd.normalize(); let sf = null; if (arenaMeshes.length) { ray.set(o, dd); ray.far = L + .4; sf = ray.intersectObjects(arenaMeshes, false)[0] || null; ray.far = Infinity; if (sf) en.copy(sf.point); } showShot(o, en, dd, sf, hash(String(e.c || 'x')) % SPLAT_C.length); sfxAt('blast', o.x, o.z, .5); try { aud.at && aud.at(en).click && 0; } catch (err) { /* sfx */ } }
  // ---------- remote visuals ----------
  function vis(id) { let V = R3.get(id); if (!V) { V = { mq: null, prop: null, k: null, paint: null, po: -1 }; R3.set(id, V); } return V; }
  function clearVis(V) { V.hunterPainted = 0; V.needCamo = 0; if (V.mq) { V.mq.dispose(); V.mq = null; } if (V.prop) { scene.remove(V.prop); V.prop = null; V.k = null; } V.po = -1; }
  function showAs(V, s, x, y, z, ry, isBot) {
    shared(); if (s.m === 'p' && PROPS[s.k]) { if (V.mq) { V.mq.dispose(); V.mq = null; } if (!V.prop || V.k !== s.k) { if (V.prop) scene.remove(V.prop); V.prop = buildProp(s.k, tintNear(s.k, x, z)); V.k = s.k; scene.add(V.prop); if (!isBot) sfxAt('disguise_pop', x, z, .7); } V.prop.position.set(x, isBot ? ARENA.y - .082 : y, z); V.prop.rotation.y = s.rr != null ? s.rr : ry; V.prop.visible = true; return; }
    if (V.prop) { scene.remove(V.prop); V.prop = null; V.k = null; } if (!V.mq) { V.mq = buildMannequin(false); scene.add(V.mq.root); V.po = -1; if (V.paint) { decodePaint(V.mq.cv, V.paint); V.mq.tex.needsUpdate = true; } else if (isBot) botPaint(V, s); }
    if (V.po !== (s.po | 0)) { V.po = s.po | 0; V.mq.pose(POSES[V.po] || POSES[0]); } V.mq.root.position.set(x, y, z); V.mq.root.rotation.y = ry; V.mq.root.visible = true;
  }
  /** bot camo: each part takes the colour of the wall behind it (seen from the arena centre), or hunter orange */
  function botPaint(V, s) { const x = V.mq.x; if (s.m === 'h') { x.fillStyle = '#ff7a1a'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#222'; x.fillRect(0, 64, 128, 64); V.mq.tex.needsUpdate = true; return; } V.needCamo = 1; }
  function botCamo(V) { if (!V.mq || !V.needCamo || !arenaMeshes.length) return; V.needCamo = 0; camoPaint(V.mq, null); }
  // ---------- per frame (called right before render) ----------
  let botT = 0, lastTick = 0;
  function update(dt) {
    if (!on) return; WC = wcDt(); for (const k of Object.keys(cd)) cd[k] = Math.max(0, cd[k] - dt);
    if (isHost()) hostTick(); botsTick(dt); botT += dt; if (crowd) { try { crowd.update(dt, me); } catch (e) { /* bots */ } }
    for (const [id, a] of active) if (id !== myId() && (!net.peers || !net.peers.has(id)) && now() - a.t > 8000) { active.delete(id); const V = R3.get(id); if (V) { clearVis(V); R3.delete(id); } }
    const t = myTeam(), left = Math.max(0, (R.end - now()) / 1000), out = !!R.out[myId()];
    // keep everyone inside the arena
    const minX = ARENA.x - ARENA.hw + .5, maxX = ARENA.x + ARENA.hw - .5, minZ = ARENA.z - ARENA.hd + .5, maxZ = ARENA.z + ARENA.hd - .5; if (me.x < minX || me.x > maxX || me.z < minZ || me.z > maxZ) { me.x = Math.max(minX, Math.min(maxX, me.x)); me.z = Math.max(minZ, Math.min(maxZ, me.z)); }
    // HUD
    const T = D.phTop; T.style.display = 'block'; const label = R.ph === 'hide' ? 'Hiding Time' : R.ph === 'hunt' ? 'Hunt!' : R.ph === 'res' ? 'Round over' : 'Get ready…'; const hl = Object.entries(R.tm).filter(([id, q]) => q === 'S' && !R.out[id]).length;
    T.children[0].textContent = fmt(left); T.children[1].textContent = label + ' · ' + (R.ph === 'lobby' || R.ph === 'off' ? 'Players ' + humans().length + ' (bots fill to ' + PH.FILL_TO + ')' : 'Hiders left ' + hl); T.children[2].style.display = 'none';
    const RO = D.phRole; RO.style.display = 'block'; RO.className = t; RO.textContent = out ? '👻 Caught · spectating' : t === 'H' ? '🔫 Paintball Pistol · ' + (rlT > 0 ? 'reloading…' : mag + '/' + PH.MAG) + ' | ∞' : t === 'S' ? '🎨 Hider · ' + Math.max(0, st.hp) + ' HP' : '⏳ Next round';
    if (R.ph === 'hide' && left <= 10 && left > 0) { const sec = Math.ceil(left); if (sec !== lastTick) { lastTick = sec; SFX.play('hide_tick', .6); } } const blind = t === 'H' && R.ph === 'hide'; D.phBlind.style.display = blind ? 'flex' : 'none'; if (blind) D.phBlind.querySelector('.cnt').textContent = String(Math.ceil(left));
    D.phX.style.display = (t === 'H' && R.ph === 'hunt') ? 'block' : 'none';
    const rn = document.getElementById('phNext'); if (rn && R.ph === 'res') rn.textContent = 'Teams swap · next round in ' + Math.ceil(left) + ' s';
    try { const hp = document.getElementById('hpTxt'); if (hp && /·/.test(hp.textContent)) { const cut = hp.textContent.split(/\s+·\s+/); hp.textContent = cut[0]; } } catch (e) { /* hud */ }
    stripTick();
    renderBar(); for (const b of D.phBar.children) { const id = b.id; const c = id === 'phBtnScan' ? cd.scan / PH.SCAN_CD : id === 'phBtnTaunt' ? cd.taunt / PH.TAUNT_CD : id === 'phBtnDecoy' ? cd.decoy / PH.DECOY_CD : id === 'phBtnDash' ? cd.dash / PH.DASH_CD : id === 'phBtnChange' ? cd.change / PH.CHANGE_CD : 0; b.classList.toggle('cd', c > 0); if (c > 0) { b.style.setProperty('--p', (1 - c).toFixed(3)); b.dataset.s = Math.ceil(c * ({ phBtnScan: PH.SCAN_CD, phBtnTaunt: PH.TAUNT_CD, phBtnDecoy: PH.DECOY_CD, phBtnDash: PH.DASH_CD, phBtnChange: PH.CHANGE_CD }[id] || 1)) + 's'; } }
    feelTick(dt, t, left, out, gy0());
    // my body: own character as hunter / waiting; mannequin or prop as a hider; hidden once caught
    const hider = t === 'S' && !out && (R.ph === 'hide' || R.ph === 'hunt' || REV.on); try { document.body.classList.toggle('phHider', t === 'S' && !out); } catch (e) { /* body */ }
    if (me.av && me.av.root) { if (hider || out) me.av.root.visible = false; }
    try { ctx.setTagVisible('me', !(hider || out)); } catch (e) { /* tag */ }
    const ry0 = me.ry || 0, gy = me.av && me.av.root ? me.av.root.position.y : 0;
    if (hider && st.m === 'm') { const M = ensureMQ(); M.root.visible = true; M.root.position.set(me.x, gy + .06, me.z); M.root.rotation.y = ry0; if (!st.lk && (me.sp || 0) > .05) M.root.position.y += Math.abs(Math.sin(now() / 120)) * .05; } else if (MQ) MQ.root.visible = false;
    if (hider && st.m === 'p' && myProp) { myProp.visible = true; myProp.position.set(me.x, gy + .004, me.z); myProp.rotation.y = st.rr; } else if (myProp) myProp.visible = false;
    try { PROG.tick(dt, me.x, gy, me.z, color, hider && !st.lk && (me.sp || 0) > .05); } catch (e) { /* trail */ }
    if (paintDirty && now() - paintDirty > 700) sendPaint(false);
    sendMe(false);
    // remote players: own character for hunters, their disguise for hiders
    for (const [id, r] of remotes) { if (!r.av || !r.av.root) continue; const a = active.get(id); const s = (a && a.s) || {}; const tm = R.tm[id]; const rOut = !!R.out[id]; const V = R3.get(id);
      if (tm === 'S' && !rOut && (R.ph === 'hide' || R.ph === 'hunt' || REV.on)) { r.av.root.visible = false; try { ctx.setTagVisible(id, t !== 'H'); } catch (e) { /* tag */ } const p = r.av.root.position; showAs(vis(id), s, p.x, p.y, p.z, r.av.root.rotation.y, false); }
      else { if (V) clearVis(V); if (rOut && (R.ph === 'hide' || R.ph === 'hunt')) { r.av.root.visible = false; try { ctx.setTagVisible(id, false); } catch (e) { /* tag */ } } } }
    // bots
    for (const b of R.bots) { const tm = R.tm[b.id]; const V = vis(b.id); if (!isHost() && b.tx != null) { const kk = Math.min(1, dt * 12); b.x += (b.tx - b.x) * kk; b.z += (b.tz - b.z) * kk; } const showB = tm && !R.out[b.id] && (R.ph === 'hide' || R.ph === 'hunt' || (REV.on && tm === 'S')) && !(tm === 'H' && R.ph === 'hide' && false);
      const HF = crowd && crowd.fig(b.id);
      if (showB && tm === 'H') { const F = hunterFig(b); if (F.P) { clearVis(V); F.root.visible = true; F.root.position.set(ARENA.x + b.x, .09, ARENA.z + b.z); F.root.rotation.y = b.ry || 0; continue; } F.root.visible = false; clearVis(V); continue; } else if (HF) HF.root.visible = false;
      if (!showB) { clearVis(V); continue; } const s = { m: tm === 'H' ? 'h' : b.m, k: b.k, po: tm === 'H' ? 8 * ((Math.floor(botT * 3) % 2)) : b.po, rr: b.ry }; if (s.m === 'h') s.m = 'm';
      if (tm === 'H' && V.mq && !V.hunterPainted) { V.hunterPainted = 1; botPaint(V, { m: 'h' }); } showAs(V, tm === 'H' ? { m: 'm', po: s.po } : s, ARENA.x + b.x, .09, ARENA.z + b.z, b.ry || 0, true); if (tm === 'H' && V.mq && !V.hunterPainted) { V.hunterPainted = 1; botPaint(V, { m: 'h' }); } if (tm !== 'H') botCamo(V); }
    SOC.update(dt); /* PH-SOCIAL */ revTick(WC);
    // decoys expire, scan sparkles fade, tracer
    for (const [id, o] of decoyOf) if (now() > o.until) killDecoy(id);
    for (let i = scanFx.length - 1; i >= 0; i--) { const f = scanFx[i]; f.t -= dt; f.m.quaternion.copy(ctx.cam().quaternion); if (f.puff) { f.m.position.x += f.vx * dt; f.m.position.z += f.vz * dt; f.m.position.y += f.vy * dt; f.m.scale.setScalar(Math.max(.01, (.7 + (.55 - f.t) * 2.2) * Math.min(1, f.t * 5))); } else f.m.material.opacity = Math.max(0, Math.min(1, f.t)); if (f.t <= 0) { scene.remove(f.m); scanFx.splice(i, 1); } }
    if (tracer && tracer.visible) { tracerT -= dt; if (tracerT <= 0) tracer.visible = false; }
    // no zombies in the arena
    if ((botT % 1) < dt) try { const Z = ctx.getZ && ctx.getZ(); if (Z && Z.zombies) for (const z of Z.zombies) { if (z.dead) continue; const p = z.root.position; if (Math.hypot(p.x - ARENA.x, p.z - ARENA.z) < 70) { z.root.visible = false; Z.hurt(z, 99999, new THREE.Vector3(1, 0, 0), {}); } } } catch (e) { /* zombies */ }
  }
  /** hunters frozen while blind, locked props / frozen mannequins stay put, paint mode holds you still */
  function freezeMove() { if (!on) return false; const t = myTeam(); if (t === 'H' && R.ph === 'hide') return true; if (R.ph === 'res') return true; if (t === 'S' && !R.out[myId()] && (st.lk || paintOpen) && dashT <= 0) return true; return false; }
  /** yellow-hand actions: become a nearby prop */
  function acts(px, pz) { const L = []; if (!on || myTeam() !== 'S' || R.out[myId()] || !(R.ph === 'hide' || R.ph === 'hunt')) return L; for (const { S } of sceneProps) { const [x, z] = A2W(S.x, S.z); const d = Math.hypot(x - px, z - pz); if (d < PH.PROP_REACH && !(st.m === 'p' && st.k === S.k)) L.push({ label: 'Become ' + PROPS[S.k].n, d: d - .5, run: () => becomeProp(S.k) }); } L.sort((a, b) => a.d - b.d); return L.slice(0, 1); }
  // ---------- feel layer: event hooks, paintball marker, paintballs + splatter, spectate, dash, banners, tips ----------
  const evL = new Set(); let testCam = false;
  function emit(name, data) { for (const f of evL) try { f(name, data || {}); } catch (e) { /* listener */ } try { ctx.onEvent && ctx.onEvent(name, data || {}); } catch (e) { /* listener */ } }
  const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
  let shake = 0, kick = 0, dashT = 0, dashPuff = 0, myBlaster = null, outline = null, propCand = null, bigUntil = 0, lastWarn = -1, tipsShown = false; const balls = [], drops = []; let ballI = 0, dropI = 0; const blasters = new Map(); const spec = { id: null, cp: new THREE.Vector3(), has: false };
  const _bm = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _fx = new THREE.Vector3(), _fx2 = new THREE.Vector3();
  const myCi = () => hash(String(myId() || 'me')) % SPLAT_C.length;
  const gy0 = () => (me.av && me.av.root ? me.av.root.position.y : 0);
  function buildFx() { const { geo, mat } = G; buildConf(); if (!mat.hitRim) { mat.hitRim = new THREE.MeshBasicMaterial({ color: 0xff8a1e, side: THREE.BackSide, transparent: true, opacity: .9, depthWrite: false, fog: false, toneMapped: false }); mat.hitGlow = new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); mat.hitFlash = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); } if (!mat.blood) mat.blood = mat.splat[0].clone(), mat.blood.color.set('#6e0a0a'); for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(geo.ball, mat.ball[0]); m.visible = false; m.frustumCulled = false; scene.add(m); balls.push({ m, t: 0, T: 0, o: new THREE.Vector3(), e: new THREE.Vector3(), n: new THREE.Vector3(), surf: false, body: false, ci: 0, live: false }); }
    for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(geo.drop, mat.ball[0]); m.visible = false; m.frustumCulled = false; scene.add(m); drops.push({ m, t: 0, v: new THREE.Vector3() }); }
    outline = new THREE.LineSegments(geo.edges, mat.outline); outline.visible = false; outline.frustumCulled = false; scene.add(outline); }
  function freeFx() { freeConf(); HITS.clear(); popped.clear(); if (G && G.mat.hitRim) { G.mat.hitRim.dispose(); G.mat.hitRim = null; G.mat.hitFlash.dispose(); G.mat.hitFlash = null; G.mat.hitGlow.dispose(); G.mat.hitGlow = null; } if (G && G.mat.blood) { G.mat.blood.dispose(); G.mat.blood = null; } for (const b of balls) scene.remove(b.m); for (const d of drops) scene.remove(d.m); balls.length = 0; drops.length = 0; if (outline) scene.remove(outline); outline = null; if (myBlaster) scene.remove(myBlaster); myBlaster = null; for (const b of blasters.values()) scene.remove(b); blasters.clear(); }
  /** believable paintball marker: receiver, barrel + adapter, grips, trigger guard, smoked hopper on a feed neck, aluminium air tank (shared geometry + materials) */
  /** realistic paintball PISTOL: slide/receiver, short threaded barrel, top rail + sights, textured grip with 12 g CO2 in it, trigger guard, side-feed magazine */
  function buildBlaster() { const { geo: g, mat: m } = G; const o = new THREE.Group(); o.name = 'ph-pistol'; o.rotation.order = 'YXZ'; const Rx = q => q.rotateX(Math.PI / 2);
    o.add(mesh(g.box, m.bBody, .034, .05, .2, 0, 0, .02), mesh(g.box, m.bBarrel, .02, .008, .16, 0, .029, .02), mesh(g.box, m.bGrip, .008, .014, .01, 0, .039, .1), mesh(g.box, m.bGrip, .012, .012, .01, 0, .039, -.07),
      Rx(mesh(g.cyl, m.bBarrel, .011, .07, .011, 0, .006, .15)), Rx(mesh(g.cyl, m.bGrip, .014, .02, .014, 0, .006, .12)),
      mesh(g.box, m.bGrip, .032, .11, .045, 0, -.07, -.055).rotateX(-.28), mesh(g.box, m.bTank, .022, .02, .03, 0, -.13, -.075).rotateX(-.28),
      mesh(g.box, m.bBody, .008, .006, .06, 0, -.044, .03), mesh(g.box, m.bBody, .008, .03, .006, 0, -.03, .06), mesh(g.box, m.bGrip, .004, .02, .006, 0, -.032, .02),
      mesh(g.box, m.bHopper, .02, .03, .07, .026, .005, .03));
    o.traverse(q => { if (q.isMesh) { q.castShadow = false; q.frustumCulled = false; } }); scene.add(o); return o; }
  function placeBlaster(B, x, y, z, ry, k, ly = 1.22) { const s = Math.sin(ry), c = Math.cos(ry); const lx = -.12, lz = .42 - k * .05; B.position.set(x + lx * c + lz * s, y + ly + k * .015, z - lx * s + lz * c); B.rotation.set(-k * .35, ry, 0); B.scale.setScalar(1.25); B.visible = true; }
  let blFrame = 0; function blastersTick(t, out) { blFrame++; const hunting = R.ph === 'hide' || R.ph === 'hunt';
    if (t === 'H' && hunting && !out && me.av && me.av.root && !paintOpen) { if (!myBlaster) myBlaster = buildBlaster(); const r = me.av.root; placeBlaster(myBlaster, r.position.x, r.position.y, r.position.z, r.rotation.y, kick); if (rlT > 0) { const u = 1 - rlT / PH.RELOAD; myBlaster.rotation.x = -Math.sin(u * Math.PI) * .9; myBlaster.rotation.z = Math.sin(u * Math.PI) * .5; } } else if (myBlaster) myBlaster.visible = false;
    const use = (id, x, y, z, ry, ly) => { let B = blasters.get(id); if (!B) { B = buildBlaster(); blasters.set(id, B); } placeBlaster(B, x, y, z, ry, 0, ly); B.userData.f = blFrame; };
    if (hunting) { for (const [id, r] of remotes) if (R.tm[id] === 'H' && r.av && r.av.root && r.av.root.visible) use(id, r.av.root.position.x, r.av.root.position.y, r.av.root.position.z, r.av.root.rotation.y); for (const b of R.bots) if (R.tm[b.id] === 'H' && !(crowd && crowd.fig(b.id) && crowd.fig(b.id).P)) use(b.id, ARENA.x + b.x, .09, ARENA.z + b.z, b.ry || 0, 1.12); }
    for (const [id, B] of blasters) if (B.userData.f !== blFrame) { if (R.tm[id] || remotes.has(id)) B.visible = false; else { scene.remove(B); blasters.delete(id); } } }
  function launchBall(from, end, n, surf, body, ci) { const b = balls[ballI++ % balls.length]; b.o.copy(from); b.e.copy(end); b.T = Math.max(.04, from.distanceTo(end) / PH.BALL_V); b.t = 0; b.live = true; b.surf = surf; b.body = body; b.ci = ci; b.n.copy(n); b.m.material = G.mat.ball[ci]; b.m.position.copy(from); b.m.visible = true; }
  function placeSplat(p, n, ci) { const s = splats[splatI++ % splats.length]; if (!s) return; s.material = G.mat.splat[ci]; s.visible = true; s.position.copy(p).addScaledVector(n, .012); s.lookAt(_fx.copy(s.position).add(n)); s.rotateZ(Math.random() * 6.283); const k = .75 + Math.random() * .6; s.scale.set(k, k, k); }
  function burst(p, n, ci, k) { for (let i = 0; i < k; i++) { const d = drops[dropI++ % drops.length]; if (!d) return; d.m.material = G.mat.ball[ci]; d.m.position.copy(p); d.v.copy(n).multiplyScalar(1.2 + Math.random() * 1.4); d.v.x += (Math.random() - .5) * 2.4; d.v.y += Math.random() * 1.6; d.v.z += (Math.random() - .5) * 2.4; d.t = .35 + Math.random() * .25; d.m.scale.setScalar(.7 + Math.random() * .9); d.m.visible = true; } }
  function fxTick(dt) { if (rlT > 0) { rlT -= dt; if (rlT <= 0) { rlT = 0; mag = PH.MAG; SFX.play('reload_done', .7); } } for (const b of balls) { if (!b.live) continue; b.t += dt; const u = Math.min(1, b.t / b.T); b.m.position.lerpVectors(b.o, b.e, u); if (u < 1) b.m.position.y += .5 * 9.8 * b.t * (b.T - b.t); else { b.live = false; b.m.visible = false; if (b.surf || (!b.body && b.e.y <= ARENA.y + .35)) placeSplat(b.e, b.surf ? b.n : _up, b.ci); burst(b.e, b.n, b.ci, b.body ? 9 : 5); sfxAt('splat', b.e.x, b.e.z, b.body ? .9 : .6); } }
    for (const d of drops) { if (!d.m.visible) continue; d.t -= dt; d.v.y -= 9.8 * dt; d.m.position.addScaledVector(d.v, dt); if (d.t <= 0 || d.m.position.y < ARENA.y) d.m.visible = false; }
    kick = Math.max(0, kick - dt * 9); shake = Math.max(0, shake - dt * 3.5); }
  /** paint splash on the tagged hider's body (their mannequin texture, local only) */
  function bodySplat(id, o, d, ci) { const V = R3.get(id); if (!V || !V.mq) return; ray.set(o, d); ray.far = PH.RANGE; const h = ray.intersectObjects(V.mq.parts, false)[0]; ray.far = Infinity; if (!h || !h.uv) return; const x = V.mq.x, X = h.uv.x * 128, Y = (1 - h.uv.y) * 128;
    x.save(); x.fillStyle = SPLAT_C[ci]; x.beginPath(); x.arc(X, Y, 4.5, 0, 7); for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283, r = 4 + Math.random() * 6; x.moveTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); x.arc(X + Math.cos(a) * r, Y + Math.sin(a) * r, .8 + Math.random() * 1.8, 0, 7); } x.fill(); x.fillRect(X - .8, Y, 1.6, 6 + Math.random() * 6); x.restore(); V.mq.tex.needsUpdate = true; }
  /** gentle crosshair magnetism on phones: toward ANY prop / mannequin shape in view (real props too), never toward hiders only */
  function assist(o, d) { if (!coarse || !A) return d; let best = null, ba = .045; const test = (x, y, z) => { _fx.set(x - o.x, y - o.y, z - o.z); const L = _fx.length(); if (L < 1 || L > PH.RANGE) return; const a = _fx.angleTo(d); if (a < ba) { ba = a; best = _fx2.copy(_fx).divideScalar(L); } };
    for (const { S } of sceneProps) { const [x, z] = A2W(S.x, S.z); test(x, ARENA.y + (PROPS[S.k] ? PROPS[S.k].h * .5 : .5), z); } for (const T of hiderTargets()) test(T.x, T.y + T.h * .5, T.z); for (const dc of decoyOf.values()) test(dc.x, .9, dc.z);
    return best ? d.lerp(best, .55).normalize() : d; }
  let hmT = 0; function hitMark() { const e = D.phHM; if (!e) return; e.style.display = 'block'; e.classList.add('on'); clearTimeout(hmT); hmT = setTimeout(() => e.classList.remove('on'), PH.HM_MS || 120); SFX.play('hitmark', .7); shake = Math.max(shake, .8); }
  let flT = 0; function flash() { const e = D.phFlash; if (!e) return; e.style.display = 'block'; e.classList.add('on'); clearTimeout(flT); flT = setTimeout(() => e.classList.remove('on'), 60); }
  function big(t, sub, ms = 1000, warn = false, cls = '') { const e = D.phBig; if (!e) return; if (e.children[0].textContent !== t) { e.children[0].textContent = t; e.children[0].style.animation = 'none'; void e.offsetWidth; e.children[0].style.animation = ''; } e.children[1].textContent = sub || ''; e.className = warn ? 'warn' : cls; e.style.display = 'block'; bigUntil = now() + ms; if (cls) bigHold = now() + ms; }
  function shakeCam(cam) { if (shake <= 0 && kick <= 0) return; const a = shake * .018; cam.position.x += (Math.random() - .5) * a; cam.position.y += (Math.random() - .5) * a; cam.rotateX(kick * .006); cam.updateMatrixWorld(); }
  // spectate
  const specList = () => participants().filter(id => id !== myId() && R.tm[id] && !R.out[id] && posOf(id));
  function specRy(id) { const b = R.bots.find(q => q.id === id); if (b) return b.ry || 0; const r = remotes.get(id); return r && r.av ? r.av.root.rotation.y : 0; }
  function renderSpec() { if (D.phSpec) D.phSpec.querySelector('b').textContent = spec.id ? nameOf(spec.id) + (R.tm[spec.id] === 'H' ? ' · Hunter' : ' · Hider') : 'Nobody left'; }
  function specCycle(dir) { const L = specList(); if (!L.length) { spec.id = null; renderSpec(); return; } let i = L.indexOf(spec.id); i = i < 0 ? 0 : (i + dir + L.length) % L.length; spec.id = L[i]; spec.has = false; renderSpec(); }
  function specCam(cam) { if (!(on && R.out[myId()] && (R.ph === 'hunt' || R.ph === 'hide'))) return false; const L = specList(); if (!L.includes(spec.id)) { spec.id = L[0] || null; spec.has = false; renderSpec(); } if (!spec.id) return false; const p = posOf(spec.id); const a = specRy(spec.id) + Math.PI;
    _fx.set(p.x + Math.sin(a) * 4.4, ARENA.y + 2.7, p.z + Math.cos(a) * 4.4); if (!spec.has) { spec.cp.copy(_fx); spec.has = true; } else spec.cp.lerp(_fx, .12); cam.position.copy(spec.cp); cam.lookAt(p.x, ARENA.y + 1.1, p.z); cam.updateMatrixWorld(); return true; }
  // hider tricks
  function dash() { if (myTeam() !== 'S' || R.out[myId()] || !(R.ph === 'hunt' || R.ph === 'hide')) return; if (cd.dash > 0) { toast('Dash ready in ' + Math.ceil(cd.dash) + ' s', 1); return; } if (paintOpen) openPaint(false); cd.dash = PH.DASH_CD; dashT = PH.DASH_S; if (st.lk) { st.lk = 0; sendMe(true); barKey = ''; } SFX.play('dash', .85); emit('dash', {}); }
  function toggleLock() { st.lk = st.lk ? 0 : 1; sendMe(true); barKey = ''; if (st.lk) toast(st.m === 'p' ? '🔒 Locked in place as a ' + PROPS[st.k].n : '🧊 Frozen — stay still', 1.4); }
  /** one tap: become the nearest real prop (or the one you look at); again cycles to the next kind nearby */
  function becomeNearest(next) { if (myTeam() !== 'S' || R.out[myId()]) return; const c = propCand || (next ? null : null); let k = c && c.k; if (next || !k) { const ks = nearKinds(); if (!ks.length) { toast('Walk up to a real prop (barrel, crate, cone…) to copy it', 1.8); return; } const i = st.k ? ks.indexOf(st.k) : -1; k = ks[(i + 1) % ks.length]; } becomeProp(k); try { if (!localStorage.getItem('atq_ph_prop_tip')) { localStorage.setItem('atq_ph_prop_tip', '1'); hint('Tip: stand next to real props of the same kind, Rotate to line up, then Lock'); } } catch (e) { /* storage */ } }
  function nearKinds(rad = 6) { const L = []; for (const { S } of sceneProps) { const [x, z] = A2W(S.x, S.z); const d = Math.hypot(x - me.x, z - me.z); if (d < rad) L.push([d, S.k]); } L.sort((a, b) => a[0] - b[0]); return [...new Set(L.map(q => q[1]))]; }
  function candTick(t, out) { propCand = null; if (!outline) return; if (t !== 'S' || out || !(R.ph === 'hide' || R.ph === 'hunt') || st.m === 'p' || paintOpen) { outline.visible = false; return; } let bd = 4; for (const { S } of sceneProps) { const [x, z] = A2W(S.x, S.z); const d = Math.hypot(x - me.x, z - me.z); if (d < bd) { bd = d; propCand = { k: S.k, x, z, y: ARENA.y + (S.y || 0), ry: S.ry }; } }
    if (!propCand) { outline.visible = false; return; } const P = PROPS[propCand.k]; outline.visible = true; outline.position.set(propCand.x, propCand.y, propCand.z); outline.rotation.y = propCand.ry || 0; outline.scale.set(P.r * 2.2, P.h * 1.05, P.r * 2.2); G.mat.outline.opacity = .55 + Math.sin(now() / 220) * .3; }
  const TIPS = { S: ['HIDER', 'Tap <b>Become Prop</b> near a real barrel, crate or cone, or <b>Paint</b> yourself to match a wall (✨ Camo does it for you).', 'Hit <b>Lock / Freeze</b> and stay still: moving gives you away.', 'When the hunt starts: <b>Dash</b> to escape, <b>Decoy</b> to fool hunters, <b>Taunt</b> for cash. Survive the last 10 s for a bonus.'],
    H: ['HUNTER', 'Wait in the cage while the hiders hide. The gate opens when the hunt starts.', 'Shoot anything that looks off. Real props and walls cost you 2 HP.', 'Use <b>Scan</b> to check for hiders nearby, then tag them with paint.'] };
  function maybeTips(t) { if (!TIPS[t] || !D.phTips) return; const k = 'atq_ph_tips_' + t; try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { return; } const T = TIPS[t]; D.phTips.innerHTML = '<div class="card"><h3>HOW TO PLAY · ' + T[0] + '</h3><ol><li>' + T[1] + '</li><li>' + T[2] + '</li><li>' + T[3] + '</li></ol><button type="button">Got it</button></div>'; D.phTips.style.display = 'flex'; const close = () => { D.phTips.style.display = 'none'; }; D.phTips.querySelector('button').onclick = e => { e.stopPropagation(); close(); }; setTimeout(close, 14000); }
  function feelTick(dt, t, left, out, gy) { fxTick(dt); { const vdt = slowT > 0 ? dt * .35 : dt; if (slowT > 0) slowT -= WC; confTick(vdt); dyingTick(WC); } hitFxTick();
    if (panicT > 0) { panicT -= dt; if (t === 'S' && !out && (me.sp || 0) > .3) { const ry = me.ry || 0, sp = PH.PANIC_V * dt; const nx = me.x + Math.sin(ry) * sp, nz = me.z + Math.cos(ry) * sp; if (!col.hit(nx, nz, .3) && inA(nx, nz, -1)) { me.x = nx; me.z = nz; } } } blastersTick(t, out); candTick(t, out);
    if (dashT > 0) { dashT -= dt; const ry = me.ry || 0, sp = PH.DASH_V * dt; const nx = me.x + Math.sin(ry) * sp, nz = me.z + Math.cos(ry) * sp; if (!col.hit(nx, nz, .3)) { me.x = nx; me.z = nz; } dashPuff -= dt; if (dashPuff <= 0) { dashPuff = .04; burst(_fx.set(me.x, gy + .15, me.z), _up, myCi(), 2); } }
    for (const o of decoyOf.values()) { if (!(o.run > 0)) continue; o.run -= dt; const sp = 3.4 * dt, nx = o.x + Math.sin(o.ry) * sp, nz = o.z + Math.cos(o.ry) * sp; if (!col.hit(nx, nz, .3) && inA(nx, nz, -1)) { o.x = nx; o.z = nz; } else o.ry += 1.6; o.root.position.set(o.x, (me.y || 0) + Math.abs(Math.sin(now() / 95)) * .06, o.z); o.root.rotation.y = o.ry; if (o.mq) o.mq.pose(POSES[(Math.floor(now() / 170) % 2) ? 8 : 0]); if (o.run <= 0 && o.mq) { o.mq.pose(POSES[o.po] || POSES[0]); o.root.position.y = me.y || 0; } }
    // banners: 3-2-1 before the hunt, last-10-seconds survive countdown
    if (R.ph === 'hide' && left <= 3 && left > 0) { const n = Math.ceil(left); big(String(n), t === 'H' ? 'Get ready' : 'Hunt begins', 400); if (n !== lastWarn) { lastWarn = n; SFX.play('count', .7); } }
    else if (R.ph === 'hunt' && left <= 10 && left > 0 && now() > bigHold) { const n = Math.ceil(left); const alive = t === 'S' && !out; big(alive ? 'SURVIVE' : n + 's', alive ? n + ' s · +$' + PH.PAY_CLUTCH + ' survive bonus' : 'Last seconds', 400, true); if (n !== lastWarn) { lastWarn = n; SFX.play('hide_tick', alive ? .7 : .4); } }
    if (D.phBig && D.phBig.style.display !== 'none' && now() > bigUntil) D.phBig.style.display = 'none';
    const sp = on && out && (R.ph === 'hunt' || R.ph === 'hide'); if (D.phSpec) { const was = D.phSpec.style.display === 'flex'; D.phSpec.style.display = sp ? 'flex' : 'none'; if (sp && !was) renderSpec(); } if (!sp) spec.id = null; }

  // ---------- object strip: example objects you can become on THIS map (icons drawn once per kind from the arena's own prop models) ----------
  const stripIcons = new Map(); let stripKey = ''; const SHORT = { cone: 'Cone', chair: 'Chair', plant: 'Plant', extinguisher: 'Extinguisher', tires: 'Tires' };
  function objIcon(k) { if (stripIcons.has(k)) return stripIcons.get(k); const W = 72; const cv = document.createElement('canvas'); cv.width = cv.height = W; const x = cv.getContext('2d');
    try { const dl = SEAS[k] ? [{ geo: seasonGeo(k) }] : DP && DP.parts(k); if (!dl && !G.pgeo[k]) G.pgeo[k] = makePropGeo(k); const g = dl ? dl[0].geo : G.pgeo[k]; if (g) { const pos = g.attributes.position, col = g.attributes.color, idx = g.index, n = idx ? idx.count : pos.count; const ix = i => idx ? idx.getX(i) : i;
      g.computeBoundingBox(); const bb = g.boundingBox, cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, cz = (bb.min.z + bb.max.z) / 2; const yaw = .6, pit = .38, sy = Math.sin(yaw), cyw = Math.cos(yaw), sp = Math.sin(pit), cp = Math.cos(pit);
      const pr = (i) => { const X = pos.getX(i) - cx, Y = pos.getY(i) - cy, Z = pos.getZ(i) - cz; const x1 = X * cyw + Z * sy, z1 = -X * sy + Z * cyw, y1 = Y * cp - z1 * sp, z2 = Y * sp + z1 * cp; return [x1, y1, z2]; };
      const T = []; let mn = [1e9, 1e9], mx = [-1e9, -1e9]; for (let t = 0; t + 2 < n; t += 3) { const a = ix(t), b = ix(t + 1), c = ix(t + 2); const A = pr(a), B = pr(b), C = pr(c); for (const P of [A, B, C]) { mn[0] = Math.min(mn[0], P[0]); mx[0] = Math.max(mx[0], P[0]); mn[1] = Math.min(mn[1], P[1]); mx[1] = Math.max(mx[1], P[1]); }
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
        let r = .8, gg = .8, bb2 = .8; if (col) { r = (col.getX(a) + col.getX(b) + col.getX(c)) / 3; gg = (col.getY(a) + col.getY(b) + col.getY(c)) / 3; bb2 = (col.getZ(a) + col.getZ(b) + col.getZ(c)) / 3; }
        const lit = .5 + .5 * Math.max(0, nx * -.35 + ny * .6 + Math.abs(nz) * .72); T.push({ A, B, C, d: (A[2] + B[2] + C[2]) / 3, f: [r * lit, gg * lit, bb2 * lit] }); }
      T.sort((p, q) => p.d - q.d); const sc = (W - 8) / Math.max(.01, mx[0] - mn[0], mx[1] - mn[1]); const ox = W / 2 - (mn[0] + mx[0]) / 2 * sc, oy = W / 2 + (mn[1] + mx[1]) / 2 * sc;
      for (const t of T) { const f = 'rgb(' + t.f.map(v => Math.round(Math.min(1, v) * 255)).join(',') + ')'; x.fillStyle = f; x.strokeStyle = f; x.lineWidth = .8; x.beginPath(); x.moveTo(ox + t.A[0] * sc, oy - t.A[1] * sc); x.lineTo(ox + t.B[0] * sc, oy - t.B[1] * sc); x.lineTo(ox + t.C[0] * sc, oy - t.C[1] * sc); x.closePath(); x.fill(); x.stroke(); } } } catch (e) { /* icon */ }
    const url = cv.toDataURL('image/png'); cv.width = cv.height = 1; stripIcons.set(k, url); return url; }
  function stripTick() { const e = D.phStrip; if (!e) return; const show = on && (R.ph === 'lobby' || R.ph === 'off' || R.ph === 'hide');
    if (show) { const key = [...new Set(SPOTS.map(S => S.k))].filter(k => PROPS[k]).slice(0, 10).join(','); if (key && key !== stripKey) { stripKey = key; e.innerHTML = '<div class="h">OBJECTS TO BECOME</div>' + key.split(',').map(k => '<div class="it"><img alt="" src="' + objIcon(k) + '" style="width:36px;height:36px"><span>' + esc(SHORT[k] || PROPS[k].n) + '</span></div>').join(''); }
      if (e.style.display !== 'flex') { e.style.display = 'flex'; e.classList.remove('out'); } }
    else if (e.style.display === 'flex' && !e.classList.contains('out')) { e.classList.add('out'); setTimeout(() => { if (e.classList.contains('out')) e.style.display = 'none'; }, 650); } }
  // ---------- caught props POP into confetti (or blood bits when this player's Gore setting is on): one pooled InstancedMesh, pieces fly, fall, land and stay as a mess until the round resets ----------
  const CN = 600, conf = { im: null, d: [], head: 0, pops: [], spl: [], si: 0 }; const _cm = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cp = new THREE.Vector3(), _cs = new THREE.Vector3(), _cz = new THREE.Matrix4().makeScale(0, 0, 0), _cc2 = new THREE.Color();
  const CONF_C = ['#e3175a', '#f2c200', '#1a9fe0', '#3fae36', '#8a3ffc', '#ff6a00', '#ffffff', '#00c2a8'], BLOOD_C = ['#6e0a0a', '#8b0f0f', '#4a0606', '#a31616', '#5c0808'];
  const goreOn = () => { try { const st = window.__atq && window.__atq.settings; if (st && typeof st.gore === 'boolean') return st.gore; const ls = JSON.parse(localStorage.getItem('atq3.settings') || '{}'); return ls.gore !== false; } catch (e) { return true; } };
  function buildConf() { const mat = new THREE.MeshStandardMaterial({ roughness: .55, metalness: 0, side: THREE.DoubleSide }); G.mat.conf = mat; conf.im = new THREE.InstancedMesh(G.geo.conf, mat, CN); conf.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); conf.im.frustumCulled = false; conf.im.name = 'ph-confetti';
    for (let i = 0; i < CN; i++) { conf.im.setMatrixAt(i, _cz); conf.im.setColorAt(i, _cc2.set('#fff')); conf.d.push({ st: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 }); } scene.add(conf.im);
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(G.geo.splat, G.mat.splat[0]); m.visible = false; scene.add(m); conf.spl.push(m); } }
  function freeConf() { if (conf.im) { scene.remove(conf.im); conf.im.dispose(); conf.im = null; } for (const m of conf.spl) scene.remove(m); conf.spl.length = 0; conf.d.length = 0; conf.pops.length = 0; conf.head = 0; }
  function clearConf() { if (!conf.im) return; for (let i = 0; i < CN; i++) { conf.d[i].st = 0; conf.im.setMatrixAt(i, _cz); } conf.im.instanceMatrix.needsUpdate = true; conf.head = 0; for (const m of conf.spl) m.visible = false; }
  function popConfetti(id, at, bigB) { if (!conf.im) return; const p = at || posOf(id); if (!p) return; const gore = goreOn(), pal = gore ? BLOOD_C : CONF_C; const y0 = ARENA.y;
    const V = R3.get(id); const obj = at ? null : id === myId() ? (myProp || (MQ && MQ.root)) : V && (V.prop || (V.mq && V.mq.root)); if (obj) conf.pops.push({ o: obj, t: 0, s: obj.scale.clone() });
    const n = Math.min(CN - 8, Math.round((gore ? 36 : 64) * (bigB ? 2.4 : 1))); for (let k = 0; k < n; k++) { const i = conf.head; conf.head = (conf.head + 1) % CN; const c = conf.d[i]; c.st = 1; c.t = 0; const a = Math.random() * 6.283, sp = .8 + Math.random() * 2.4; c.p.set(p.x, (at ? at.y : y0 + .4) + Math.random() * .8, p.z); const bs = bigB ? 1.8 : 1; c.v.set(Math.cos(a) * sp * bs, (bigB ? 1.2 : 2.4) + Math.random() * 2.6, Math.sin(a) * sp * bs); c.r.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28); c.w.set((Math.random() - .5) * 14, (Math.random() - .5) * 14, (Math.random() - .5) * 14);
      conf.im.setColorAt(i, _cc2.set(pal[(Math.random() * pal.length) | 0])); }
    if (conf.im.instanceColor) conf.im.instanceColor.needsUpdate = true;
    for (let k = 0; k < 3; k++) { const m = conf.spl[conf.si++ % conf.spl.length]; m.material = gore ? G.mat.blood : G.mat.splat[(Math.random() * G.mat.splat.length) | 0]; m.visible = true; const a = Math.random() * 6.283, dd = k ? .25 + Math.random() * .5 : 0; m.position.set(p.x + Math.cos(a) * dd, y0 + .012 + k * .002, p.z + Math.sin(a) * dd); m.rotation.set(-Math.PI / 2, 0, Math.random() * 6.28); const sc = (k ? .8 : 1.5) + Math.random() * .8; m.scale.set(sc, sc, sc); }
    SFX.play(gore ? 'splat' : 'popper', 1); emit('pop', { id, gore, big: !!bigB }); }
  function confTick(dt) { if (!conf.im) return; let ch = false; const fy = ARENA.y + .012;
    for (let i = 0; i < CN; i++) { const c = conf.d[i]; if (c.st !== 1) continue; ch = true; c.t += dt; c.v.y -= 7.5 * dt; c.v.multiplyScalar(1 - Math.min(.9, 1.2 * dt)); c.p.addScaledVector(c.v, dt); c.r.addScaledVector(c.w, dt);
      let sc = 1; if (c.p.y <= fy) { c.p.y = fy; c.st = 2; c.r.x = -Math.PI / 2; c.r.z = Math.random() * 6.28; }
      _cq.setFromEuler(_ce.set(c.r.x, c.r.y, c.r.z)); conf.im.setMatrixAt(i, _cm.compose(c.p, _cq, _cs.set(sc, sc, sc))); }
    if (ch) conf.im.instanceMatrix.needsUpdate = true;
    for (let i = conf.pops.length - 1; i >= 0; i--) { const q = conf.pops[i]; q.t += dt; const u = q.t / .22; if (u < .45) { const k = u / .45; q.o.scale.set(q.s.x * (1 + .25 * k), q.s.y * (1 - .35 * k), q.s.z * (1 + .25 * k)); } else if (u < 1) { const k = (u - .45) / .55; q.o.scale.set(q.s.x * (1.25 - .1 * k) * (1 + .3 * k), q.s.y * (.65 + .8 * k), q.s.z * (1.25 - .1 * k) * (1 + .3 * k)); } else { q.o.scale.copy(q.s); conf.pops.splice(i, 1); } } }
 // ---------- v1.9.266: dramatic catch, end-of-round hider reveal, Change object, panic dash ----------
  const dying = [], REV = { on: false, list: [], i: -1, t: 0, a0: 0, hh: 1, dt: .016, has: false, cp: new THREE.Vector3(), cl: new THREE.Vector3() }; let slowT = 0, cardUntil = 0, panicT = 0, WC = .016, wcLast = 0; /* WC = real seconds since the last frame (capped), so the cinematics keep to the clock even on a slow phone */ function wcDt() { const t = now(), d = wcLast ? Math.min(.25, (t - wcLast) / 1000) : 0; wcLast = t; return d; } const _rv = new THREE.Vector3(), _rv2 = new THREE.Vector3(), _rd = new THREE.Vector3(), _rd2 = new THREE.Vector3();
  function objOf(id) { if (id === myId()) return st.m === 'p' ? { m: 'p', k: st.k } : { m: 'm', k: null }; const b = R.bots.find(q => q.id === id); if (b) return { m: b.m === 'p' ? 'p' : 'm', k: b.k }; const a = active.get(id), s = (a && a.s) || {}; return { m: s.m === 'p' ? 'p' : 'm', k: s.k }; }
  const objName = id => { const o = objOf(id); return o.m === 'p' && PROPS[o.k] ? PROPS[o.k].n : 'Mannequin'; };
  const dmgOf = id => { const o = objOf(id); return dmgFor(o.m, o.k); };
  const propKinds = () => { const ks = [...new Set(sceneProps.map(q => q.S.k).filter(k => PROPS[k]))]; return ks.length ? ks : KINDS; };
  /** a puff of sparks, shared material, no lights */
  function poofAt(x, z, announce) { if (!on || !G) return; if (!G.mat.puff) { G.mat.puff = G.mat.spark.clone(); G.mat.puff.color.set('#ffffff'); } const y = ARENA.y + .7; for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(G.geo.spark, G.mat.puff); const a = i * .9 + Math.random() * .5; m.position.set(x + Math.cos(a) * .15, y + Math.random() * .5, z + Math.sin(a) * .15); m.renderOrder = 30; m.scale.setScalar(.7); scene.add(m); scanFx.push({ m, t: .55, puff: 1, vx: Math.cos(a) * 1.7, vz: Math.sin(a) * 1.7, vy: .7 + Math.random() * .6 }); } sfxAt('disguise_pop', x, z, .9); if (announce) send({ t: 'phpoof', x: +x.toFixed(2), z: +z.toFixed(2) }); }
  /** Change: turn into the nearest different object you are looking at (or any object from this map), any time, 8 s cooldown, health kept */
  function changeProp() {
    if (myTeam() !== 'S' || R.out[myId()] || !(R.ph === 'hide' || R.ph === 'hunt')) return; if (cd.change > 0) { toast('Change ready in ' + Math.ceil(cd.change) + ' s', 1); return; }
    const c = ctx.cam(); c.getWorldDirection(_rd); const fl = Math.hypot(_rd.x, _rd.z) || 1, fx = _rd.x / fl, fz = _rd.z / fl; let best = null, bs = -1e9;
    for (const { S } of sceneProps) { if (st.m === 'p' && S.k === st.k) continue; const [x, z] = A2W(S.x, S.z); const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz) || .01; if (d > 10) continue; const dot = (dx * fx + dz * fz) / d; if (dot < .3) continue; const sc = dot * 2 - d * .08; if (sc > bs) { bs = sc; best = S.k; } }
    let k = best; if (!k) { const ks = propKinds().filter(q => !(st.m === 'p' && q === st.k)); k = ks.length ? ks[Math.floor(Math.random() * ks.length)] : KINDS[0]; }
    cd.change = PH.CHANGE_CD; stats.changes = (stats.changes || 0) + 1; poofAt(me.x, me.z, true); becomeProp(k); emit('change', { k }); }
  /** hit and still standing: unlock at once and get a short speed boost */
  function panicStart() { if (st.lk) { st.lk = 0; sendMe(true); barKey = ''; } if (cd.panic <= 0) { cd.panic = PH.PANIC_CD; panicT = PH.PANIC_S; stats.panics = (stats.panics || 0) + 1; toast('💨 Panic dash — run!', 1.3); emit('panic', {}); } }
  /** host: a hit bot prop runs away from the shooter, weaving, with a short panic dash, and sometimes turns into another object */
  function botFlee(b, by) { const p = posOf(by); b.flee = 4.5 + Math.random() * 2; b.fx = p ? p.x : ARENA.x; b.fz = p ? p.z : ARENA.z; if (!(b.panicCd > 0)) { b.panic = PH.PANIC_S; b.panicCd = PH.PANIC_CD; } b.dodge = Math.random() * 6.28; b.chg = .7 + Math.random() * 1.1; b.hd = Math.atan2(ARENA.x + b.x - b.fx, ARENA.z + b.z - b.fz); }
  function botFleeTick(b, dt) {
    if (b.panicCd > 0) b.panicCd -= dt; if (b.chgCd > 0) b.chgCd -= dt; if (!(b.flee > 0) || R.out[b.id] || R.ph !== 'hunt') { if (b.flee > 0) b.flee = 0; return; }
    b.flee -= dt; if (b.panic > 0) b.panic -= dt; b.dodge += dt * 2.4; b.chg -= dt;
    const base = Math.atan2(ARENA.x + b.x - b.fx, ARENA.z + b.z - b.fz); const want = base + Math.sin(b.dodge) * .9; if (b.hd == null) b.hd = want; let df = want - b.hd; df = Math.atan2(Math.sin(df), Math.cos(df)); b.hd += df * Math.min(1, dt * 5);
    const sp = (3.4 + (b.panic > 0 ? PH.PANIC_V : 0)) * dt; const nx = b.x + Math.sin(b.hd) * sp, nz = b.z + Math.cos(b.hd) * sp; const [wx, wz] = A2W(nx, nz);
    if (!col.hit(wx, wz, .3) && inA(wx, wz, -1)) { b.x = nx; b.z = nz; } else { b.dodge += 1.6 + Math.random(); b.hd += (Math.random() < .5 ? 1 : -1) * (1.2 + Math.random()); }
    b.ry = b.hd; if (b.m === 'm') b.po = (Math.floor(botT * 4) % 2) ? 8 : 0;
    if (b.chg <= 0) { b.chg = 1.2 + Math.random() * 1.2; if (!(b.chgCd > 0) && Math.random() < .55) { const ks = propKinds().filter(q => !(b.m === 'p' && q === b.k)); if (ks.length) { b.k = ks[Math.floor(Math.random() * ks.length)]; b.m = 'p'; b.chgCd = PH.CHANGE_CD; poofAt(ARENA.x + b.x, ARENA.z + b.z, true); } } } }
  // dramatic catch: slow-mo beat, shake + white flash, spin up, big burst + boom (local visuals only; the catch itself is already decided)
  function startDeath(id, by) {
    if (!on || !G || !conf.im || id === myId()) return false; const V = R3.get(id); if (!V) return false; const isP = !!V.prop, obj = isP ? V.prop : (V.mq && V.mq.root); if (!obj || !obj.visible) return false;
    const what = isP && PROPS[V.k] ? PROPS[V.k].n : 'Mannequin'; const mq = isP ? null : V.mq; if (isP) { V.prop = null; V.k = null; } else V.mq = null; V.po = -1;
    let fx = null; try { fx = obj.userData.phFx || (G.mat.hitFlash ? fxAttach(obj) : null); if (fx) { for (const q of fx.rim) q.visible = false; fx.rv = false; } } catch (e) { fx = null; }
    dying.push({ id, by, obj, mq, fx, t: 0, x: obj.position.x, y: obj.position.y, z: obj.position.z, ry: obj.rotation.y, burst: false }); slowT = .45; sfxAt('whoosh', obj.position.x, obj.position.z, .7); stats.deaths = (stats.deaths || 0) + 1;
    const C = D.phCard; if (C) { C.children[1].textContent = nameOf(id); C.children[2].textContent = 'the ' + what + (by ? ' · caught by ' + nameOf(by) : ''); C.style.display = 'block'; C.classList.remove('on'); void C.offsetWidth; C.classList.add('on'); cardUntil = now() + (PH.CARD_MS || 1500); } return true; }
  function dyingTick(dt) {
    if (D.phCard && D.phCard.style.display !== 'none' && now() > cardUntil) D.phCard.style.display = 'none';
    for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i], o = d.obj; d.t += (d.t < .4 ? dt * .45 : dt) * (PH.DEATH_TS || 1); const t = d.t;
      if (t < .4) { const a = (t / .4 + .3) * .06; o.position.set(d.x + Math.sin(t * 95) * a, d.y, d.z + Math.cos(t * 80) * a * .6); o.rotation.y = d.ry + Math.sin(t * 70) * .14; if (d.fx) { const f = (Math.floor(t * 30) % 2) === 0; if (f !== d.fx.fv) { for (const q of d.fx.fl) q.visible = f; d.fx.fv = f; } } }
      else if (t < 1.0) { const u = (t - .4) / .6, e = u * u * (3 - 2 * u); o.position.set(d.x, d.y + e * 1.7, d.z); o.rotation.y = d.ry + u * u * 20; o.rotation.z = Math.sin(u * 8) * .25 * u; o.scale.setScalar(1 + .25 * u); if (d.fx && !d.fx.fv) { for (const q of d.fx.fl) q.visible = true; d.fx.fv = true; } }
      else if (!d.burst) { d.burst = true; const at = { x: d.x, y: d.y + 1.7, z: d.z }; popConfetti(d.id, at, true); sfxAt('boom', d.x, d.z, 1); if (d.by === myId()) shake = Math.max(shake, 2.4); else { const dd = Math.hypot(d.x - me.x, d.z - me.z); if (dd < 14) shake = Math.max(shake, .4 + 1.1 * (1 - dd / 14)); } try { scene.remove(o); if (d.mq) d.mq.dispose(); } catch (e) { /* gone */ } d.obj = null; dying.splice(i, 1); } } }
  function killDying() { for (const d of dying) { try { if (d.obj) scene.remove(d.obj); if (d.mq) d.mq.dispose(); } catch (e) { /* gone */ } } dying.length = 0; slowT = 0; if (D.phCard) D.phCard.style.display = 'none'; }
  // end-of-round reveal: every screen flies to each hider nobody found (same order for everybody), glow + name card, tap to skip
  const revObj = id => { if (id === myId()) { const o = st.m === 'p' ? myProp : (MQ && MQ.root); return o ? { obj: o, h: st.m === 'p' && PROPS[st.k] ? PROPS[st.k].h : 1.8 } : null; } return visOf(id); };
  function startReveal() {
    REV.list = []; REV.on = false; if (R.win !== 'S' || !D.phCine) return false;
    for (const [id, tm] of Object.entries(R.tm)) if (tm === 'S' && !R.out[id] && present(id) && posOf(id)) REV.list.push(id); REV.list.sort(); if (!REV.list.length) return false;
    REV.on = true; REV.t = 0; REV.i = -1; REV.has = false; document.body.classList.add('phcine'); D.phCine.style.display = 'block'; D.phCine.classList.remove('in'); void D.phCine.offsetWidth; D.phCine.classList.add('in'); if (D.phBig) D.phBig.style.display = 'none'; stats.reveals = (stats.reveals || 0) + 1; return true; }
  function revSet(i) {
    REV.i = i; const id = REV.list[i], p = posOf(id); if (!p) return; const N = D.phCine.querySelector('.nm'); N.children[0].textContent = (i + 1) + ' / ' + REV.list.length; N.children[1].textContent = (id === myId() ? 'You' : nameOf(id)) + ' ' + (id === myId() ? 'were' : 'was') + ' hiding here!'; N.children[2].textContent = 'as a ' + objName(id); N.classList.remove('pop'); void N.offsetWidth; N.classList.add('pop');
    const v = revObj(id); REV.hh = v ? v.h : 1; const ly = ARENA.y + Math.max(.4, REV.hh * .55); _rv.set(p.x, ly, p.z); let best = 0, bd = -1, bel = .22;
    for (const el of [.22, .7, 1.4]) for (let q = 0; q < 12; q++) { const a = q * Math.PI / 6 + .3; let free = 4.6; for (let w = 0; w < 3 && arenaMeshes.length; w++) { _rd.set(Math.sin(a + w * .22), el, Math.cos(a + w * .22)).normalize(); ray.set(_rv, _rd); ray.far = 4.6; const h = ray.intersectObjects(arenaMeshes, false)[0]; ray.far = Infinity; if (h) free = Math.min(free, h.distance); } if (free > bd + .05) { bd = free; best = a; bel = el; } } REV.a0 = best; REV.el = bel;
    if (G && G.geo.ring) { if (!G.mat.revRing) G.mat.revRing = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: .9, depthTest: false, depthWrite: false, fog: false, toneMapped: false }); if (!REV.ring) { REV.ring = new THREE.Mesh(G.geo.ring, G.mat.revRing); REV.ring.renderOrder = 40; REV.ring.frustumCulled = false; scene.add(REV.ring); } REV.ring.visible = true; REV.ring.position.set(p.x, ARENA.y + .04, p.z); REV.rr = Math.max(.7, ((PROPS[objOf(id).k] || {}).r || .4) * 1.9);
      if (!G.geo.revBeam) G.geo.revBeam = new THREE.CylinderGeometry(.32, .32, 5, 12, 1, true).translate(0, 2.5, 0); if (!G.mat.revBeam) G.mat.revBeam = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: .25, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false }); if (!REV.beam) { REV.beam = new THREE.Mesh(G.geo.revBeam, G.mat.revBeam); REV.beam.renderOrder = 39; REV.beam.frustumCulled = false; scene.add(REV.beam); } REV.beam.visible = true; REV.beam.position.set(p.x, ARENA.y, p.z); }
    poofAt(p.x, p.z, false); SFX.play('whoosh', .7); SFX.play('found', .8); }
  function revGlow(on2, only) { for (let j = 0; j < REV.list.length; j++) { const v = revObj(REV.list[j]); if (!v) continue; const want = on2 && j === only; const fx = v.obj.userData.phFx || (want && G && G.mat.hitRim ? fxAttach(v.obj) : null); if (!fx) continue; for (const q of fx.rim) q.visible = want; fx.rv = want; } }
  function revTick(dt) { if (!REV.on) return; REV.dt = dt; if (R.ph !== 'res') { endReveal(true); return; } REV.t += dt; const i = Math.floor(REV.t / PH.REVEAL_S); if (i >= REV.list.length) { endReveal(); return; } if (i !== REV.i) revSet(i); revGlow(true, i); if (REV.ring) REV.ring.scale.setScalar(REV.rr * (1 + .12 * Math.sin(now() / 140))); if (REV.beam && G && G.mat.revBeam) G.mat.revBeam.opacity = .2 + .12 * Math.sin(now() / 170); }
  function endReveal(quiet) { if (!REV.on) return; REV.on = false; revGlow(false, -1); if (REV.ring) { scene.remove(REV.ring); REV.ring = null; } if (REV.beam) { scene.remove(REV.beam); REV.beam = null; } REV.has = false; try { document.body.classList.remove('phcine'); } catch (e) { /* body */ } if (D.phCine) D.phCine.style.display = 'none'; if (!quiet && R.ph === 'res' && D.phRes && D.phRes.innerHTML) D.phRes.style.display = 'flex'; }
  function revCam(cam) {
    const id = REV.list[REV.i]; if (id == null) return false; const p = posOf(id); if (!p) return false; const u = Math.min(1, Math.max(0, (REV.t - REV.i * PH.REVEAL_S) / PH.REVEAL_S)), e = u * u * (3 - 2 * u); const hh = REV.hh || 1, ly = ARENA.y + Math.max(.4, hh * .55);
    const ang = REV.a0 + u * .5, dist = (2.6 + hh * .9) * (1.25 - .45 * e); _rv.set(p.x, ly, p.z); _rd.set(Math.sin(ang), (REV.el || .22) * (1 + .3 * (1 - e)), Math.cos(ang)).normalize(); let dd = dist;
    if (arenaMeshes.length) { ray.set(_rv, _rd); ray.far = dist; const h = ray.intersectObjects(arenaMeshes, false)[0]; ray.far = Infinity; if (h) dd = Math.max(1.2, h.distance - .4); }
    _rv2.copy(_rv).addScaledVector(_rd, dd); if (!REV.has) { REV.cp.copy(cam.position); cam.getWorldDirection(_rd2); REV.cl.copy(cam.position).addScaledVector(_rd2, 6); REV.has = true; }
    const k = 1 - Math.exp(-REV.dt * 5.5); REV.cp.lerp(_rv2, k); REV.cl.lerp(_rv, k); cam.position.copy(REV.cp); cam.lookAt(REV.cl); cam.updateMatrixWorld(); return true; }
  // ---------- start / stop ----------
  let objVis = null, left = false;
  function startMode(announce) { if (on) return; on = true; try { for (const b of document.querySelectorAll('#hudr2 > button')) if (/^(Jobs|Bag|Shop|Doors)$/.test((b.textContent || '').trim())) b.classList.add('phHideTown'); } catch (e) { /* hud */ } SFX.preload(); buildArena(); if (!D.phTop) buildDom(); PROG.hud(true); document.body.classList.add('mpph'); const o = document.getElementById('obj'); if (o) { objVis = o.style.visibility; o.style.visibility = 'hidden'; }
    { const hs = A && A.hiderSpawns, q = hs && hs.length ? hs[Math.floor(Math.random() * hs.length)] : { x: ARENA.x, z: ARENA.z }; me.x = q.x; me.z = q.z; } try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ } active.set(myId(), { t: now(), s: {} }); if (announce) send({ t: 'phon' }); sendMe(true); toast('🎨 Paint & Prop Hunt! Round starts in a few seconds', 3); }
  function stopMode() { if (!on) return; on = false; try { SOC.reset(); } catch (e) { /* PH-SOCIAL */ } PROG.hud(false); PROG.closeProfile(); try { document.querySelectorAll('.phHideTown').forEach(b => b.classList.remove('phHideTown')); } catch (e) { /* hud */ } endReveal(true); killDying(); try { document.body.classList.remove('phHider', 'phcine'); } catch (e) { /* body */ } clearMyDisguise(); for (const id of [...decoyOf.keys()]) killDecoy(id); for (const V of R3.values()) clearVis(V); R3.clear(); botVis.clear(); if (crowd) { try { crowd.dispose(); } catch (e) { /* bots */ } crowd = null; } for (const k of Object.keys(D)) { try { D[k].remove(); } catch (e) { /* dom */ } delete D[k]; } paintOpen = false; barKey = '';
    document.body.classList.remove('mpph'); const o = document.getElementById('obj'); if (o) o.style.visibility = objVis || ''; freeArena(); freeShared(); Object.assign(R, { n: 0, ph: 'off', end: 0, tm: {}, out: {}, st: {}, win: null, bots: [] }); active.clear(); lastPh = ''; lastN = -1;
    if (me.av && me.av.root) me.av.root.visible = true; try { ctx.setTagVisible('me', true); } catch (e) { /* tag */ } for (const [id, r] of remotes) { if (r.av && r.av.root) r.av.root.visible = true; try { ctx.setTagVisible(id, true); } catch (e) { /* tag */ } }
    try { ctx.onStop && ctx.onStop(); } catch (e) { /* back to town */ } }
  function dispose() { stopMode(); PROG.dispose(); try { setStageProps(null); } catch (e) { /* gl */ } try { document.getElementById('ph-css') && document.getElementById('ph-css').remove(); } catch (e) { /* css */ } stripIcons.clear(); stripKey = ''; }
  const SOC = attachPhSocial({ scene, me, room: ctx.room, toast, aud, send, R, PH, mount, SFX, cam: () => ctx.cam(), canvas: () => (mount && mount.querySelector('canvas')) || document.querySelector('#mpt canvas'), myId, myTeam, isHost, participants, posOf, active: () => on, feed, broadcastRound, rebuild: () => { if (built) { freeArena(); buildArena(); } } }); /* PH-SOCIAL */
  if (ctx.autoStart) setTimeout(() => startMode(true), 50);
  return { PH, ARENA, prog: PROG, POSES, PROPS, stats, R, st, onEvent: fn => { evL.add(fn); return () => evL.delete(fn); }, setArena: b => { if (built) return false; arenaB = b || {}; return true; }, onEvt, onFire, update, camHook, freezeMove, acts, dispose, start: () => { left = false; startMode(true); }, stop: () => { send({ t: 'phoff' }); left = true; stopMode(); }, active: () => on, isHost,
    reloadKey: () => { if (!on || myTeam() !== 'H') return false; reload(); return true; },
    test: { soc: () => SOC, rev: () => ({ on: REV.on, i: REV.i, list: [...REV.list], t: REV.t, cine: D.phCine ? D.phCine.style.display : '', res: D.phRes ? D.phRes.style.display : '' }), skipReveal: () => endReveal(), revDbg: () => { const id = REV.list[REV.i]; const v = id ? revObj(id) : null; const o = v && v.obj; const pp = o ? o.position : null; const ok = pp ? projectTo(pp.x, pp.y + .4, pp.z) : false; const c = ctx.cam(); return { id, has: !!o, vis: o && o.visible, par: !!(o && o.parent), pos: pp && [pp.x, pp.y, pp.z].map(q => +q.toFixed(2)), cam: [c.position.x, c.position.y, c.position.z].map(q => +q.toFixed(2)), scr: ok ? [Math.round(_po.x), Math.round(_po.y)] : null, k: o && o.userData && !!o.userData.phFx, rim: o && o.userData.phFx ? o.userData.phFx.rim.length + ':' + o.userData.phFx.rim.filter(q => q.visible).length : null }; }, lookAt: (x, y, z, cx, cy, cz) => { testLk = x == null ? null : new THREE.Vector3(x, y, z); if (testLk && cx != null) testLk.cp = new THREE.Vector3(cx, cy, cz); }, changeProp, panic: () => panicT, botTick: dt => botsTick(dt), dying: () => dying.length, flee: id => { const b = R.bots.find(q => q.id === id); return b ? { flee: b.flee, panic: b.panic, x: b.x, z: b.z, k: b.k, m: b.m, hp: b.hp } : null; }, dmgFor, hitsFor, botHurt, gotHit, hitFx, hits: () => [...HITS.entries()].map(([k, v]) => [k, v.hp]), popped: () => [...popped], floatsOn: () => floats.filter(q => q.className.indexOf('on') === 0).length, rimOn: id => { const v = visOf(id); const fx = v && v.obj.userData.phFx; return !!(fx && fx.rv && fx.rim.length); }, flashOn: id => { const v = visOf(id); const fx = v && v.obj.userData.phFx; return !!(fx && fx.fv); }, bars: () => hpBars.filter(b => b.style.display === 'block').length, bigText: () => D.phBig ? D.phBig.children[0].textContent : '', feedText: () => feedEl ? feedEl.textContent : '', setPhase: (ph, s) => { if (isHost()) setPhase(ph, s == null ? ({ lobby: PH.LOBBY_S, hide: PH.HIDE_S, hunt: PH.HUNT_S, res: PH.RES_S })[ph] : s); }, becomeProp, becomeMannequin, nextPose, setPose: i => { st.po = i % POSES.length; ensureMQ().pose(POSES[st.po]); sendMe(true); }, openPaint, autoCamo, fillAll, eyedrop, dab: (cx, cy, r) => { const h = MQ && pickAt(cx, cy, MQ.parts); if (h) dab(h, r || BRUSH[brush]); return !!h; }, setColor: c => { color = c; renderTools(); }, setTool: t2 => { tool = t2; renderTools(); }, myMQ: () => MQ, vis: id => R3.get(id), team: () => myTeam(), orbit, sendPaint, hitHider, scan, taunt, dropDecoy, lock: () => { st.lk = 1; sendMe(true); barKey = ''; }, wrong: () => wrongHit('the scenery'), cd, fireAt: (x, y, z) => { const c = ctx.cam(); const o = c.getWorldPosition(new THREE.Vector3()); const d = new THREE.Vector3(x, y, z).sub(o).normalize(); cd.shot = 0; return onFire({ origin: o, direction: d }); }, targets: () => hiderTargets(), closeCam: v => { testCam = !!v; }, conf: () => ({ flying: conf.d.filter(c => c.st === 1).length, settled: conf.d.filter(c => c.st === 2).length, splats: conf.spl.filter(m => m.visible).length, gore: goreOn() }), forceTeam: tm => { R.tm[myId()] = tm; applyRound(true); if (tm === 'S') { const ks = nearKinds(40); if (ks.length) becomeProp(ks[0]); } else clearMyDisguise(); barKey = ''; renderBar(); return myTeam(); }, reload, mag: () => ({ mag, rl: rlT }), outMe: () => declareOut(myId(), (R.bots.find(b => R.tm[b.id] === 'H') || {}).id || 'bot1'), dash, spec: () => ({ id: spec.id, name: spec.id ? nameOf(spec.id) : null }), specCycle, becomeNearest, propCand: () => propCand && propCand.k, blaster: () => !!(myBlaster && myBlaster.visible), big, balls: () => balls.filter(b => b.live).length, splats: () => splats.filter(q => q.visible).length, decoys: () => [...decoyOf.values()].map(o => ({ x: o.x, z: o.z, run: o.run || 0 })), tips: maybeTips,
      arena: () => A ? { stats: A.stats, quality: stats.quality, gateActive: A.gateCollider ? A.gateCollider.active !== false : null, gateCol: cols.gate ? cols.gate.active : null, spots: spots.length, hunter: [A.hunterSpawn.x, A.hunterSpawn.z], hiders: A.hiderSpawns.map(v => [+v.x.toFixed(2), +v.z.toFixed(2)]), origin: [ARENA.x, ARENA.z] } : null,
      wallSpot: seed => { const [x, z, ry] = wallSpot(rng(seed >>> 0)); return [ARENA.x + x, ARENA.z + z, ry]; }, solidAt: (x, z, p) => solidAt(x, z, p), col: (x, z) => !!col.hit(x, z, .3) } };
}
