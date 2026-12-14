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
import { buildPropHuntArena, registerArenaColliders, ARENA_HALF } from './propHuntArena.js';
import { createPhSfx } from './propHuntSfx.js';
import { initPHProgress } from './propHuntProgress.js'; /* XP, levels, locker, daily challenges, MVP */

export const PH = { LOBBY_S: 8, HIDE_S: 60, HUNT_S: 180, RES_S: 12, HP: 100, HIT: 34, MISS: 6, SHOT_CD: .38, SCAN_CD: 18, SCAN_R: 12, SCAN_S: 1.8, TAUNT_CD: 12, TAUNT_PAY: 25, TAUNT_MAX: 6, DECOY_CD: 25, DECOY_TTL: 20,
  PAY_SURV: 300, PAY_WIN: 150, PAY_CATCH: 120, PAY_HWIN: 200, FILL_TO: 4, RANGE: 45, JAM: 1.5, PROP_REACH: 2.4 };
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
export const PROPS = {
  trash: { n: 'Trash Can', r: .36, h: .95 }, barrel: { n: 'Barrel', r: .4, h: 1.05 }, crate: { n: 'Crate', r: .52, h: .9 }, cone: { n: 'Traffic Cone', r: .28, h: .72 },
  mailbox: { n: 'Mailbox', r: .3, h: 1.25 }, bench: { n: 'Bench', r: .85, h: .85 }, hydrant: { n: 'Fire Hydrant', r: .24, h: .78 }, tires: { n: 'Tire Stack', r: .45, h: .75 },
};
const KINDS = Object.keys(PROPS);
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
  geo.splat = new THREE.CircleGeometry(.16, 10); geo.spark = new THREE.PlaneGeometry(.5, .5);
  // mannequin parts (unit-ish sizes, UVs packed into the 4 x 4 paint atlas)
  const cap = (r, l, cell) => remapUV(new THREE.CapsuleGeometry(r, l, 4, 10), cell);
  geo.mq = { head: remapUV(new THREE.SphereGeometry(.13, 14, 12), 0), neck: remapUV(new THREE.CylinderGeometry(.05, .06, .1, 8), 1), chest: remapUV(new THREE.CapsuleGeometry(.17, .26, 4, 12), 2), hips: remapUV(new THREE.CapsuleGeometry(.15, .08, 4, 12), 3),
    uArmL: cap(.055, .24, 4), uArmR: cap(.055, .24, 5), fArmL: cap(.048, .22, 6), fArmR: cap(.048, .22, 7), handL: remapUV(new THREE.SphereGeometry(.055, 8, 6), 8), handR: remapUV(new THREE.SphereGeometry(.055, 8, 6), 9),
    thighL: cap(.075, .32, 10), thighR: cap(.075, .32, 11), shinL: cap(.06, .32, 12), shinR: cap(.06, .32, 13), footL: remapUV(new THREE.BoxGeometry(.1, .07, .22), 14), footR: remapUV(new THREE.BoxGeometry(.1, .07, .22), 15) };
  mat.floor = M('#8d9096', { roughness: .92 }); mat.trim = M('#2b2b33'); mat.wood = M('#b07a43'); mat.woodD = M('#7a5230'); mat.green = M('#4c7a4f'); mat.metal = M('#8f979f', { metalness: .5, roughness: .4 });
  mat.red = M('#d32f2f'); mat.blue = M('#1e63c9'); mat.orange = M('#ff7a1a'); mat.white = M('#f4f4f2'); mat.tire = M('#222326', { roughness: .95 }); mat.yellow = M('#f2c230'); mat.lines = M('#e9e3c8', { roughness: .9 });
  mat.splat = ['#ff3d7f', '#36d6ff', '#ffd23a', '#7dff5a', '#b06bff', '#ff8a1e'].map(c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  const sc = document.createElement('canvas'); sc.width = sc.height = 64; { const x = sc.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,240,140,.7)'); g.addColorStop(1, 'rgba(255,220,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const sparkTex = new THREE.CanvasTexture(sc); tex.push(sparkTex); mat.spark = new THREE.MeshBasicMaterial({ map: sparkTex, transparent: true, depthWrite: false, depthTest: false, fog: false, color: '#ffe680' });
  mat.tracer = new THREE.LineBasicMaterial({ color: '#ff5fa8', transparent: true, opacity: .9 });
  mat.poster = [];
  G = { geo, mat, tex }; return G;
}
function freeShared() { if (!G) return; const { geo, mat, tex } = G; for (const [k, g] of Object.entries(geo)) { if (k === 'mq') for (const q of Object.values(g)) q.dispose(); else g.dispose(); } for (const m of Object.values(mat)) { if (Array.isArray(m)) m.forEach(q => q.dispose()); else m.dispose(); } for (const t of tex) t.dispose(); G = null; }
const mesh = (geo, mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; };
/** one prop of kind k (shared geometry + materials, a few meshes) */
function buildProp(k) {
  const { geo: g, mat: m } = G; const o = new THREE.Group(); o.name = 'ph-' + k;
  if (k === 'trash') { o.add(mesh(g.cyl, m.green, .34, .86, .34, 0, .43, 0), mesh(g.cyl, m.metal, .37, .08, .37, 0, .9, 0), mesh(g.box, m.metal, .14, .05, .05, 0, .96, 0)); }
  else if (k === 'barrel') { o.add(mesh(g.cyl, m.blue, .38, 1.02, .38, 0, .51, 0), mesh(g.cyl, m.metal, .395, .05, .395, 0, .3, 0), mesh(g.cyl, m.metal, .395, .05, .395, 0, .75, 0)); }
  else if (k === 'crate') { o.add(mesh(g.box, m.wood, .9, .86, .9, 0, .43, 0), mesh(g.box, m.woodD, .94, .1, .94, 0, .1, 0), mesh(g.box, m.woodD, .94, .1, .94, 0, .78, 0), mesh(g.box, m.woodD, .1, .7, .95, 0, .43, 0)); }
  else if (k === 'cone') { o.add(mesh(g.box, m.orange, .5, .05, .5, 0, .025, 0), mesh(g.cone, m.orange, .24, .7, .24, 0, .38, 0), mesh(g.cyl, m.white, .15, .08, .15, 0, .42, 0)); }
  else if (k === 'mailbox') { o.add(mesh(g.box, m.woodD, .1, .8, .1, 0, .4, 0), mesh(g.box, m.blue, .4, .38, .55, 0, .98, 0), mesh(g.cyl, m.blue, .2, .55, .2, 0, 1.17, 0).rotateX(Math.PI / 2), mesh(g.box, m.red, .03, .2, .05, .21, 1.1, -.15)); }
  else if (k === 'bench') { o.add(mesh(g.box, m.wood, 1.6, .07, .42, 0, .45, 0), mesh(g.box, m.wood, 1.6, .3, .06, 0, .72, -.2), mesh(g.box, m.metal, .08, .45, .4, -.68, .22, 0), mesh(g.box, m.metal, .08, .45, .4, .68, .22, 0)); }
  else if (k === 'hydrant') { o.add(mesh(g.cyl, m.red, .17, .62, .17, 0, .31, 0), mesh(g.sph, m.red, .17, .14, .17, 0, .62, 0), mesh(g.cyl, m.yellow, .07, .3, .07, 0, .42, 0).rotateZ(Math.PI / 2), mesh(g.cyl, m.red, .22, .06, .22, 0, .03, 0)); }
  else { for (let i = 0; i < 3; i++) o.add(mesh(g.tor, m.tire, 1.25, 1.25, 1.25, 0, .13 + i * .25, 0)); }
  o.traverse(q => { if (q.isMesh) { q.castShadow = false; q.receiveShadow = false; } }); return o;
}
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
`;

export function attachPropHunt(ctx) {
  const { scene, net, me, remotes, col, toast, aud } = ctx; const mount = ctx.root;
  const now = () => performance.now();
  const SFX = createPhSfx(() => aud && aud.ctx); const sfxAt = (name, x, z, v = 1) => { const d = x == null ? 0 : Math.hypot(x - me.x, z - me.z); SFX.play(name, v * (1 - Math.min(.9, d / 45))); };
  let on = false, built = false; let arena = null; const cols = []; const arenaMeshes = []; let spots = []; const sceneProps = []; let A = null;
  const R = { n: 0, ph: 'off', end: 0, tm: {}, out: {}, st: {}, win: null, bots: [] }; // round state (host-authoritative)
  const active = new Map(); // id -> { t: last heard, s: their disguise state }
  const st = { m: 'm', k: null, po: 0, rr: 0, lk: 0, hp: PH.HP }; // my disguise: m = 'm' mannequin | 'p' prop
  let MQ = null, myProp = null, decoy = null; const R3 = new Map(); // remote visuals: id -> { mq, prop, k, paint }
  let paintOpen = false, tool = 'paint', brush = 1, color = '#e53935', undo = [], orbit = { a: 0, e: .35, d: 2.6 }, paintDirty = 0, paintSent = '', lastPaintSend = 0;
  let cd = { shot: 0, scan: 0, taunt: 0, decoy: 0 }, tauntsThisRound = 0, paidRound = -1, myCatches = 0, lastMeSend = 0, lastRoundSend = 0, scanFx = [], splats = [], splatI = 0, tracer = null, tracerT = 0, feedEl = null;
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
    div('phTop', '<div class="t">00:00</div><div class="l"></div><div class="c"></div>'); div('phRole'); div('phBlind', '<b>YOU ARE A HUNTER</b><span>Hiders are hiding… no peeking!</span><span class="cnt" style="font:900 40px system-ui;margin-top:10px">60</span>');
    div('phBar'); div('phX'); feedEl = div('phFeed'); feedEl.style.display = 'flex'; div('phPad'); div('phTools'); div('phWheel'); div('phHint'); div('phRes');
    for (const k of ['phBar', 'phTools', 'phWheel', 'phRes']) { D[k].addEventListener('touchstart', stop, { passive: true }); D[k].addEventListener('pointerdown', stop); }
    buildTools(); bindPad();
  }
  const btn = (parent, ico, label, fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = '<b>' + ico + '</b>' + label; b.addEventListener('click', e => { e.stopPropagation(); fn(b); }); parent.append(b); return b; };
  let barKey = '';
  function renderBar() {
    const t = myTeam(), out = !!R.out[myId()], key = [R.ph, t, out, st.m, st.lk, paintOpen].join('|'); if (key === barKey) return; barKey = key; const B = D.phBar; B.innerHTML = '';
    if (paintOpen || out || R.ph === 'res' || R.ph === 'off' || R.ph === 'lobby') { B.style.display = 'none'; return; } B.style.display = 'flex';
    if (t === 'S') {
      if (st.m === 'm') { btn(B, '🎨', 'Paint', () => openPaint(true)).id = 'phBtnPaint'; btn(B, '🕺', 'Pose', () => nextPose()).id = 'phBtnPose'; btn(B, st.lk ? '🔓' : '🧊', st.lk ? 'Move' : 'Freeze', () => { st.lk = st.lk ? 0 : 1; sendMe(true); barKey = ''; }).id = 'phBtnLock'; }
      else { btn(B, '↻', 'Rotate', () => { st.rr = (st.rr + Math.PI / 4) % (Math.PI * 2); sendMe(true); }).id = 'phBtnRot'; btn(B, st.lk ? '🔓' : '🔒', st.lk ? 'Unlock' : 'Lock', () => { st.lk = st.lk ? 0 : 1; sendMe(true); barKey = ''; if (st.lk) toast('🔒 Locked in place as a ' + PROPS[st.k].n, 1.6); }).id = 'phBtnLock'; btn(B, '🧍', 'Mannequin', () => becomeMannequin()).id = 'phBtnMq'; }
      btn(B, '👥', 'Decoy', () => dropDecoy()).id = 'phBtnDecoy'; btn(B, '📣', 'Taunt', () => taunt()).id = 'phBtnTaunt';
    } else if (t === 'H' && R.ph === 'hunt') { btn(B, '📡', 'Scan', () => scan()).id = 'phBtnScan'; }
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
  function arenaQuality() { try { const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); return ios || Math.min(innerWidth, innerHeight) < 500 || (navigator.deviceMemory || 8) <= 4 ? 'low' : 'auto'; } catch (e) { return 'low'; } }
  function buildArena() {
    if (built) return; built = true; shared(); const { geo, mat } = G;
    A = buildPropHuntArena(scene, { origin: new THREE.Vector3(ARENA.x, ARENA.y, ARENA.z), quality: arenaQuality() }); arena = A.group; stats.arena = A.stats; stats.quality = arenaQuality();
    A.group.traverse(q => { if (q.isMesh && q.name !== 'ground') arenaMeshes.push(q); });
    clearTownInside(A.group);
    try { const hs = registerArenaColliders(col, A); for (const h of hs) if (h) cols.push(h); cols.gate = hs.gate; } catch (e) { console.warn('ph colliders', e); }
    // disguisable props = arena props of the kinds we can become (arena-local coords)
    spots = A.propSpots.filter(S => PROPS[S.kind]).map(S => ({ x: S.pos.x - ARENA.x, z: S.pos.z - ARENA.z, y: S.pos.y - ARENA.y, k: S.kind, ry: S.rotY })); for (const S of spots) sceneProps.push({ S });
    try { ctx.grassScan && ctx.grassScan(A.group); } catch (e) { /* grass */ }
    const tg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); tracer = new THREE.Line(tg, mat.tracer); tracer.frustumCulled = false; tracer.visible = false; scene.add(tracer);
    for (let i = 0; i < 28; i++) { const s = new THREE.Mesh(geo.splat, mat.splat[i % mat.splat.length]); s.visible = false; scene.add(s); splats.push(s); }
  }
  /** full-height arena walls (no h) for bot pathing + wall-hugging hiders */
  const walls = () => (A ? A.colliders.filter(c => !c.h && !c.gate && c.active !== false && (c.x1 - c.x0) < 20 && (c.z1 - c.z0) < 20 && Math.max(c.x1 - c.x0, c.z1 - c.z0) > 2.6) : []);
  const solidAt = (x, z, pad = .3) => !!A && A.colliders.some(c => c.active !== false && x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad);
  const gateOpen = v => { try { if (A) v ? A.openGate() : A.closeGate(); } catch (e) { /* gate */ } };
  function freeArena() {
    if (!built) return; built = false; restoreTown(); try { ctx.grassUnscan && ctx.grassUnscan(arena); } catch (e) { /* grass */ } for (const c of cols) try { col.set(c, false); } catch (e) { /* col */ } try { A && A.dispose(); } catch (e) { /* gl */ } A = null; spots = []; cols.length = 0; arenaMeshes.length = 0; sceneProps.length = 0;
    try { scene.remove(tracer); tracer.geometry.dispose(); } catch (e) { /* gl */ } tracer = null; for (const s of splats) try { scene.remove(s); } catch (e) { /* gl */ } splats.length = 0; for (const f of scanFx) try { scene.remove(f.m); } catch (e) { /* gl */ } scanFx.length = 0; arena = null;
  }
  // ---------- my disguise ----------
  function ensureMQ() { if (!MQ) { MQ = buildMannequin(true); scene.add(MQ.root); MQ.pose(POSES[st.po]); } return MQ; }
  function becomeMannequin() { st.m = 'm'; st.k = null; st.lk = 0; if (myProp) { scene.remove(myProp); myProp = null; } ensureMQ(); SFX.play('disguise_pop', .8); sendMe(true); barKey = ''; toast('🧍 You are a blank mannequin — strike a Pose and Paint yourself to match the wall', 2.6); }
  function becomeProp(k) { if (!PROPS[k]) return; st.m = 'p'; st.k = k; st.lk = 0; st.rr = me.ry || 0; if (myProp) scene.remove(myProp); myProp = buildProp(k); scene.add(myProp); PROG.skinProp(myProp); SFX.play('disguise_pop', .8); if (paintOpen) openPaint(false); sendMe(true); barKey = ''; toast('🪄 You are a ' + PROPS[k].n + ' — Rotate, then Lock in place', 2.4); try { aud.play && aud.play('cloth', { vol: .5 }); } catch (e) { /* sfx */ } }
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
  function camHook(cam) { if (!paintOpen || !MQ) return; const p = MQ.root.position; cam.position.set(p.x + Math.sin(orbit.a) * orbit.d * Math.cos(orbit.e), p.y + 1.05 + Math.sin(orbit.e) * orbit.d, p.z + Math.cos(orbit.a) * orbit.d * Math.cos(orbit.e)); cam.lookAt(p.x, p.y + .95, p.z); cam.updateMatrixWorld(); }
  // ---------- abilities ----------
  function taunt() { if (myTeam() !== 'S' || R.out[myId()] || R.ph !== 'hunt' && R.ph !== 'hide') return; if (cd.taunt > 0) { toast('Taunt ready in ' + Math.ceil(cd.taunt) + ' s', 1); return; } cd.taunt = PH.TAUNT_CD; const tk = 1 + Math.floor(Math.random() * 6); send({ t: 'phtaunt', x: +me.x.toFixed(1), z: +me.z.toFixed(1), k: tk }); sfxAt('taunt' + tk, me.x, me.z); PROG.onEvent('taunt', { id: myId() });
    if (R.ph === 'hunt' && tauntsThisRound < PH.TAUNT_MAX) { tauntsThisRound++; try { ctx.payCash(PH.TAUNT_PAY, 'Prop Hunt taunt'); } catch (e) { /* cash */ } stats.pays.push(PH.TAUNT_PAY); } feed('<i>TAUNT</i><b>' + esc(nameOf(myId())) + '</b> whistled 🎵'); }
  function dropDecoy() { if (myTeam() !== 'S' || R.out[myId()]) return; if (cd.decoy > 0) { toast('Decoy ready in ' + Math.ceil(cd.decoy) + ' s', 1); return; } cd.decoy = PH.DECOY_CD; const e = { t: 'phdecoy', x: +me.x.toFixed(2), z: +me.z.toFixed(2), ry: +(st.m === 'p' ? st.rr : me.ry || 0).toFixed(2), m: st.m, k: st.k, po: st.po }; send(e); placeDecoy(myId(), e); toast('👥 Decoy dropped — hunters who shoot it lose health', 1.8); }
  function placeDecoy(id, e) { const old = decoyOf.get(id); if (old) killDecoy(id); shared(); let o; if (e.m === 'p' && PROPS[e.k]) o = { root: buildProp(e.k), k: e.k }; else { const src = id === myId() ? MQ : (R3.get(id) || {}).mq; const dq = buildMannequin(false); dq.pose(POSES[e.po | 0] || POSES[0]); if (src) { dq.x.drawImage(src.cv, 0, 0); dq.tex.needsUpdate = true; } else { const V = R3.get(id); if (V && V.paint) decodePaint(dq.cv, V.paint) && (dq.tex.needsUpdate = true); } o = { root: dq.root, k: null, mq: dq }; } /* frozen snapshot: its own texture, never repainted, freed with the decoy */
    o.root.position.set(e.x, me.y || 0, e.z); o.root.rotation.y = e.ry || 0; o.until = now() + PH.DECOY_TTL * 1000; o.x = e.x; o.z = e.z; scene.add(o.root); decoyOf.set(id, o); }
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
    if (cd.shot > 0 || me.dead > 0) return true; cd.shot = PH.SHOT_CD; stats.shots++;
    const r = rr || ctx.aimRay(); const o = r.origin, d = r.direction; let best = null, bt = PH.RANGE;
    for (const T of hiderTargets()) { const t = rayCyl(o, d, T); if (t > 0 && t < bt) { bt = t; best = { T }; } }
    for (const [id, dc] of decoyOf) { if (id === myId()) continue; const T = { x: dc.x, z: dc.z, y: 0, r: dc.k ? PROPS[dc.k].r : .36, h: dc.k ? PROPS[dc.k].h : 1.8 }; const t = rayCyl(o, d, T); if (t > 0 && t < bt) { bt = t; best = { decoy: id }; } }
    const sh = arenaMeshes.length ? (ray.set(o, d), ray.far = PH.RANGE, ray.intersectObjects(arenaMeshes, false)[0]) : null; ray.far = Infinity; let floorHit = false; if (sh && sh.distance < bt) { bt = sh.distance; best = null; floorHit = sh.object.name === 'floor' || sh.object.name === 'ground'; }
    const end = o.clone().addScaledVector(d, bt); showShot(o, end, d, sh && !best ? sh : null); try { aud.shot && aud.shot('pistol', { sil: 1 }); } catch (e) { /* sfx */ }
    send({ t: 'phshot', o: [+o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2)], e: [+end.x.toFixed(2), +end.y.toFixed(2), +end.z.toFixed(2)] });
    if (best && best.T) { stats.hits++; hitHider(best.T.id, myId()); try { aud.gunHit && aud.gunHit(false, .2); } catch (e) { /* sfx */ } }
    else if (best && best.decoy) { wrongHit('a decoy'); const id = best.decoy; killDecoy(id); send({ t: 'phdkill', id }); }
    else if (sh && !floorHit && bt < PH.RANGE) { { const nm = String(sh.object.name || ''), kk = nm.startsWith('prop-') ? nm.slice(5) : ''; wrongHit(kk ? 'a real ' + (PROPS[kk] ? PROPS[kk].n.toLowerCase() : kk) : 'the scenery'); } }
    return true;
  }
  function wrongHit(what) { stats.wrong++; SFX.play('wrong_hit', .9); me.hp = Math.max(10, (me.hp || 100) - PH.MISS); cd.shot = Math.max(cd.shot, PH.JAM); toast('❌ Wrong target — you shot ' + what + ' (-' + PH.MISS + ' HP, blaster jammed ' + PH.JAM + ' s)', 1.4); }
  function showShot(o, end, d, surf) { if (!tracer) return; const a = tracer.geometry.attributes.position; a.setXYZ(0, o.x, o.y - .15, o.z); a.setXYZ(1, end.x, end.y, end.z); a.needsUpdate = true; tracer.visible = true; tracerT = .07; const s = surf ? splats[splatI++ % splats.length] : null; if (s) { s.visible = true; s.position.copy(end); let n = surf && surf.face ? surf.face.normal.clone().transformDirection(surf.object.matrixWorld) : d.clone().negate(); s.position.addScaledVector(n, .02); s.lookAt(end.clone().add(n)); const k = .8 + Math.random() * .8; s.scale.set(k, k, k); } }
  function hitHider(id, by) { const b = R.bots.find(q => q.id === id); if (b) { if (isHost()) botHurt(b, by); else send({ t: 'phhit', to: id, by }); return; } send({ t: 'phhit', to: id, by }); }
  function botHurt(b, by) { if (R.out[b.id]) return; b.hp -= PH.HIT; if (b.hp <= 0) declareOut(b.id, by); }
  function declareOut(id, by) { if (R.out[id]) return; R.out[id] = 1; R.st[by] = R.st[by] || { c: 0 }; R.st[by].c = (R.st[by].c || 0) + 1; const e = { t: 'phout', id, by }; send(e); gotOut(e); if (isHost()) { broadcastRound(); checkEnd(); } }
  function gotOut(e) { PROG.onEvent('out', { id: e.id, byMe: e.by === myId(), left: (R.end - now()) / 1000 }); R.out[e.id] = 1; R.st[e.by] = R.st[e.by] || { c: 0 }; if (!isHost()) R.st[e.by].c = Math.max(R.st[e.by].c || 0, 0); SFX.play('found', e.by === myId() || e.id === myId() ? 1 : .5); if (e.by === myId()) { myCatches++; toast('🎯 You caught ' + nameOf(e.id) + '!', 2); } if (e.id === myId()) { stats.caught++; toast('🎨 You were caught by ' + nameOf(e.by) + '! Spectating till the round ends', 3); if (paintOpen) openPaint(false); clearMyDisguise(); }
    feed('<i>CAUGHT</i><b>' + esc(nameOf(e.by)) + '</b> tagged <b>' + esc(nameOf(e.id)) + '</b>'); const tg = R3.get(e.id); if (tg) clearVis(tg); }
  function clearMyDisguise() { if (MQ) { MQ.dispose(); MQ = null; } if (myProp) { scene.remove(myProp); myProp = null; } undo.length = 0; st.m = 'm'; st.k = null; st.lk = 0; st.po = 0; paintSent = ''; barKey = ''; }
  // ---------- round flow (host) ----------
  const present = id => R.bots.some(b => b.id === id) || humans().includes(id);
  function participants() { return [...humans(), ...R.bots.map(b => b.id)]; }
  function makeBots() { const need = Math.max(0, Math.min(3, PH.FILL_TO - humans().length)); const names = ['Bot Ace', 'Bot Pixel', 'Bot Mango']; const cur = R.bots.slice(0, need); while (cur.length < need) cur.push({ id: 'bot' + (cur.length + 1), name: names[cur.length] }); R.bots = cur; }
  function assignTeams() { makeBots(); const hs = humans(), all = participants(); const nH = Math.max(1, Math.round(all.length / 4)); const tm = {}; const bs = R.bots.map(b => b.id), cyc = hs.length + (bs.length && hs.length < 2 ? 1 : 0), i = (Math.max(1, R.n) - 1) % cyc; const order = i < hs.length ? [...hs.slice(i), ...hs.slice(0, i), ...bs] : [...bs, ...hs]; /* humans take turns hunting; a solo player alternates with a bot hunter */ const hunters = order.slice(0, Math.min(nH, order.length)); for (const id of all) tm[id] = hunters.includes(id) ? 'H' : 'S'; R.tm = tm; }
  function setPhase(ph, secs) { R.ph = ph; R.end = now() + secs * 1000; if (ph === 'hide') { R.n++; assignTeams(); R.out = {}; R.st = {}; R.win = null; botsHide(); } if (ph === 'res') { const alive = Object.entries(R.tm).filter(([id, t]) => t === 'S' && !R.out[id] && present(id)).length; R.win = alive ? 'S' : 'H'; } broadcastRound(); applyRound(true); }
  function broadcastRound() { lastRoundSend = now(); send({ t: 'phr', n: R.n, ph: R.ph, left: Math.max(0, Math.round(R.end - now())), tm: R.tm, out: R.out, st: R.st, win: R.win, bots: R.bots.map(b => ({ id: b.id, name: b.name })) }); }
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
  function cageSpot(r) { const h = A ? A.hunterSpawn : new THREE.Vector3(ARENA.x, 0, ARENA.z); return [h.x - ARENA.x + (r() - .5) * 1.2, h.z - ARENA.z + (r() - .5) * 1.2]; }
  /** a spot hugging a full-height wall: arena-local x, z and the facing (back to the wall) */
  function wallSpot(r) { const W = walls(); for (let t = 0; t < 30 && W.length; t++) { const c = W[Math.floor(r() * W.length)]; const alongX = (c.x1 - c.x0) >= (c.z1 - c.z0); const s = r() < .5 ? 1 : -1; let x, z, ry;
      if (alongX) { x = c.x0 + 1.1 + r() * Math.max(0, c.x1 - c.x0 - 2.2); z = s > 0 ? c.z1 + .42 : c.z0 - .42; ry = s > 0 ? 0 : Math.PI; } else { z = c.z0 + 1.1 + r() * Math.max(0, c.z1 - c.z0 - 2.2); x = s > 0 ? c.x1 + .42 : c.x0 - .42; ry = s > 0 ? Math.PI / 2 : -Math.PI / 2; }
      if (!inA(x, z, -1.2) || solidAt(x, z, .15)) continue; if (A && Math.hypot(x - A.hunterSpawn.x, z - A.hunterSpawn.z) < 7) continue; return [x - ARENA.x, z - ARENA.z, ry]; }
    const h = A ? A.hiderSpawns[Math.floor(r() * A.hiderSpawns.length)] : { x: ARENA.x, z: ARENA.z }; return [h.x - ARENA.x, h.z - ARENA.z, 0]; }
  function botsHide() { const r = rng(hash('bots' + R.n + myId())); const free = spots.slice(); for (const b of R.bots) { b.hp = PH.HP; b.t = 0; b.shotT = 1 + r() * 2; const tm = R.tm[b.id];
      if (tm === 'H') { b.m = 'h'; [b.x, b.z] = cageSpot(r); b.ry = 0; b.wp = null; continue; }
      let placed = false; if (r() < .5 && free.length) { for (let t = 0; t < 8 && free.length && !placed; t++) { const S = free.splice(Math.floor(r() * free.length), 1)[0]; const a = r() * 6.28; const x = S.x + Math.cos(a) * 1.2, z = S.z + Math.sin(a) * 1.2; if ((S.y || 0) > .2 || solidAt(ARENA.x + x, ARENA.z + z, .25) || !inA(ARENA.x + x, ARENA.z + z, -1)) continue; b.m = 'p'; b.k = S.k; b.x = x; b.z = z; b.ry = S.ry; placed = true; } }
      if (!placed) { const [x, z, ry] = wallSpot(r); b.m = 'm'; b.po = 1 + Math.floor(r() * (POSES.length - 1)); b.x = x; b.z = z; b.ry = ry; b.camo = 1; } } }
  function botsTick(dt) { if (!isHost() || !(R.ph === 'hide' || R.ph === 'hunt')) return; for (const b of R.bots) { if (R.tm[b.id] !== 'H' || R.ph !== 'hunt') continue; // hunter bot: wander + take shots at hiders it walks near
      if (!b.wp || Math.hypot(b.wp[0] - b.x, b.wp[1] - b.z) < .8) { let w = null; for (let t = 0; t < 12 && !w; t++) { const c = [(Math.random() * 2 - 1) * (ARENA.hw - 2), (Math.random() * 2 - 1) * (ARENA.hd - 2)]; if (!solidAt(ARENA.x + c[0], ARENA.z + c[1], .4)) w = c; } b.wp = w || [0, 0]; } const dx = b.wp[0] - b.x, dz = b.wp[1] - b.z, L = Math.hypot(dx, dz) || 1; const nx = b.x + dx / L * 2.4 * dt, nz = b.z + dz / L * 2.4 * dt; const [wx, wz] = A2W(nx, nz); if (!col.hit(wx, wz, .3)) { b.x = nx; b.z = nz; } else b.wp = null; b.ry = Math.atan2(dx, dz);
      b.shotT -= dt; if (b.shotT <= 0) { b.shotT = 1.4 + Math.random() * 1.6; let tgt = null, td = 6; for (const [id, t] of Object.entries(R.tm)) { if (t !== 'S' || R.out[id]) continue; const p = posOf(id); if (!p) continue; const d2 = Math.hypot(p.x - (ARENA.x + b.x), p.z - (ARENA.z + b.z)); if (d2 < td) { td = d2; tgt = { id, p }; } }
        const o = [ARENA.x + b.x, 1.4, ARENA.z + b.z]; if (tgt && Math.random() < .4) { const e = { t: 'phshot', o, e: [tgt.p.x, 1, tgt.p.z] }; send(e); remoteShot(e); if (tgt.id.startsWith('bot')) { const vb = R.bots.find(q => q.id === tgt.id); if (vb) botHurt(vb, b.id); } else if (tgt.id === myId()) gotHit(b.id); else send({ t: 'phhit', to: tgt.id, by: b.id }); } else { const a = b.ry + (Math.random() - .5) * .6; const e = { t: 'phshot', o, e: [o[0] + Math.sin(a) * 8, .8, o[2] + Math.cos(a) * 8] }; send(e); remoteShot(e); } } }
    botSendT -= dt; if (botSendT <= 0) { botSendT = .4; send({ t: 'phbots', b: R.bots.map(b => ({ id: b.id, x: +b.x.toFixed(2), z: +b.z.toFixed(2), ry: +(b.ry || 0).toFixed(2), m: b.m, k: b.k, po: b.po })) }); } }
  function posOf(id) { if (id === myId()) return { x: me.x, z: me.z }; const b = R.bots.find(q => q.id === id); if (b) return { x: ARENA.x + b.x, z: ARENA.z + b.z }; const r = remotes.get(id); return r && r.av ? { x: r.av.root.position.x, z: r.av.root.position.z } : null; }
  function gotHit(by) { if (myTeam() !== 'S' || R.out[myId()] || R.ph !== 'hunt') return; st.hp -= PH.HIT; toast('💥 Paint hit! ' + Math.max(0, st.hp) + ' HP left — move!', 1.4); if (st.hp <= 0) declareOut(myId(), by); }
  // ---------- applying round state on every phone ----------
  let lastPh = '', lastN = -1;
  function applyRound(force) {
    const t = myTeam(), changed = R.ph !== lastPh || R.n !== lastN; if (!changed && !force) return; const prev = lastPh; lastPh = R.ph; lastN = R.n; barKey = '';
    if (R.ph === 'hide' && (prev !== 'hide' || force)) { // round start: reset, teleport, disguise
      PROG.onEvent('hide'); clearMyDisguise(); for (const id of [...decoyOf.keys()]) killDecoy(id); for (const V of R3.values()) { V.paint = null; clearVis(V); } st.hp = PH.HP; me.hp = 100; tauntsThisRound = 0; myCatches = 0; cd = { shot: 0, scan: 0, taunt: 0, decoy: 0 }; D.phRes.style.display = 'none';
      gateOpen(false); const r = rng(hash(myId() + R.n)); if (t === 'H') { const [x, z] = A2W(...cageSpot(r)); me.x = x; me.z = z; me.ry = 0; toast('🔫 Round ' + R.n + ': you are a HUNTER — wait for Hiding Time to end', 3); }
      else if (t === 'S') { const hs = A ? A.hiderSpawns : null, q = hs && hs.length ? hs[Math.floor(r() * hs.length)] : { x: ARENA.x, z: ARENA.z }; me.x = q.x + (r() - .5) * .8; me.z = q.z + (r() - .5) * .8; ensureMQ(); toast('🎨 Round ' + R.n + ': you are a HIDER — pose & paint to blend in, or tap a prop to become it!', 3.5); }
      try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ } sendMe(true);
    }
    if (R.ph === 'hunt' && prev !== 'hunt') { PROG.onEvent('hunt'); SFX.play('hunt_start', .9); gateOpen(true); }
    if (R.ph !== 'hunt' && prev === 'hunt') gateOpen(false);
    if (R.ph === 'hunt' && prev !== 'hunt' && t === 'H') { toast('👀 GO! Find the hiders — shooting real props costs health', 2.5); }
    if (R.ph === 'res' && prev !== 'res') showResults();
    if (R.ph !== 'res') D.phRes.style.display = 'none'; renderBar();
  }
  function showResults() {
    if (paintOpen) openPaint(false); const t = myTeam(); const survived = t === 'S' && !R.out[myId()]; let pay = 0; const parts = [];
    if (paidRound !== R.n && t !== 'W') { paidRound = R.n; if (survived) { pay += PH.PAY_SURV; parts.push('survived $' + PH.PAY_SURV); } if (t === 'S' && R.win === 'S') { pay += PH.PAY_WIN; parts.push('hiders win $' + PH.PAY_WIN); } const c = (R.st[myId()] && R.st[myId()].c) || myCatches; if (t === 'H' && c) { pay += c * PH.PAY_CATCH; parts.push(c + ' catch' + (c > 1 ? 'es' : '') + ' $' + c * PH.PAY_CATCH); } if (t === 'H' && R.win === 'H') { pay += PH.PAY_HWIN; parts.push('hunters win $' + PH.PAY_HWIN); }
      if (tauntsThisRound) parts.push(tauntsThisRound + ' taunt' + (tauntsThisRound > 1 ? 's' : '') + ' $' + tauntsThisRound * PH.TAUNT_PAY + ' (paid)'); if (pay) { try { ctx.payCash(pay, 'Prop Hunt round ' + R.n); } catch (e) { /* cash */ } stats.pays.push(pay); } }
    let RW = null; if (t !== 'W' && progRound !== R.n) { progRound = R.n; RW = PROG.rewardsForRound({ team: t, survived, win: R.win === t, catches: (R.st[myId()] && R.st[myId()].c) || myCatches, taunts: tauntsThisRound, asProp: st.m === 'p' }); if (RW.cash) { try { ctx.payCash(RW.cash, 'Prop Hunt bonus'); } catch (e) { /* cash */ } stats.pays.push(RW.cash); } } /* progression */
    const rows = participants().filter(id => R.tm[id]).map(id => { const tm = R.tm[id], c = (R.st[id] && R.st[id].c) || 0; return '<tr class="' + (id === myId() ? 'me' : '') + '"><td>' + (tm === 'H' ? '🔫 Hunter' : '🎨 Hider') + '</td><td><b>' + esc(nameOf(id)) + '</b>' + (id.startsWith('bot') ? ' <small>(bot)</small>' : '') + '</td><td>' + (tm === 'S' ? (R.out[id] ? '❌ Caught' : '✅ Survived') : c + ' catch' + (c === 1 ? '' : 'es')) + '</td></tr>'; }).join('');
    D.phRes.innerHTML = '<div class="card"><h2>🎨 Paint &amp; Prop Hunt · Round ' + R.n + '</h2><div class="win">' + (R.win === 'S' ? '🎨 HIDERS WIN — the hunters ran out of time!' : '🔫 HUNTERS WIN — every hider was caught!') + '</div><table>' + rows + '</table><div class="cash">' + (pay ? '+$' + pay.toLocaleString('en-US') + ' cash' : 'No cash this round') + '</div><div class="nx">' + esc(parts.join(' · ')) + '</div>' + PROG.resultsHtml(participants().filter(id => R.tm[id]).map(id => ({ id, name: nameOf(id), team: R.tm[id], out: !!R.out[id], catches: (R.st[id] && R.st[id].c) || 0 })), RW) + '<div class="nx" id="phNext">Teams swap · next round soon</div><div class="row">' + (isFriendRoom() ? '<button type="button" id="phBackQF">Back to Quiet Falls</button>' : '') + '<button type="button" id="phLocker">🎖 Locker</button><button type="button" id="phExit">Exit to Menu</button></div></div>';
    if (t !== 'W') SFX.play(R.win === t ? 'round_win' : 'round_lose', .9);
    D.phRes.style.display = 'flex'; PROG.afterResults(D.phRes); const ex = D.phRes.querySelector('#phExit'); if (ex) ex.onclick = e => { e.stopPropagation(); try { ctx.exitTown(); } catch (err) { /* exit */ } }; const bq = D.phRes.querySelector('#phBackQF'); if (bq) bq.onclick = e => { e.stopPropagation(); send({ t: 'phoff' }); stopMode(); };
    try { setTimeout(() => { try { aud.play && aud.play('coins', { vol: .6, flat: true }); } catch (e) { /* sfx */ } }, 900); } catch (e) { /* sfx */ }
  }
  // ---------- network ----------
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('ph')) return false; stats.recv++;
    if (e.t === 'phon') { if (!on && !left) startMode(false); return true; } if (left) return true; /* I left Prop Hunt: ignore its traffic until I rejoin */
    if (e.t === 'phoff') { active.delete(from); const V = R3.get(from); if (V) { clearVis(V); R3.delete(from); } if (on && isHost()) { delete R.tm[from]; broadcastRound(); checkEnd(); } return true; }
    if (!on) { if (e.t === 'phr' || e.t === 'phme') startMode(false); else return true; }
    const A = active.get(from) || { t: 0, s: {} }; A.t = now(); active.set(from, A);
    if (e.t === 'phme') { A.s = e.s || {}; }
    else if (e.t === 'phr') { if (isHost() && from !== myId() && humans().length > 1 && myId() < from) { broadcastRound(); return true; } /* two hosts for a moment: the lower id wins */
      const wasPh = R.ph, wasN = R.n; R.n = e.n | 0; R.ph = e.ph; R.end = now() + (+e.left || 0); R.tm = e.tm || {}; R.out = e.out || {}; R.st = e.st || {}; R.win = e.win || null; const keep = new Map(R.bots.map(b => [b.id, b])); R.bots = (e.bots || []).map(b => Object.assign(keep.get(b.id) || { x: 0, z: 0, m: 'h' }, b)); if (R.out[myId()] && (MQ || myProp)) clearMyDisguise(); applyRound(wasPh !== R.ph || wasN !== R.n); }
    else if (e.t === 'phpaint') { const V = vis(from); stats.paintRecv++; V.paint = e.d; if (V.mq) decodePaint(V.mq.cv, e.d) && (V.mq.tex.needsUpdate = true); }
    else if (e.t === 'phhit') { if (e.to === myId()) gotHit(e.by); else if (isHost()) { const b = R.bots.find(q => q.id === e.to); if (b) botHurt(b, e.by); } }
    else if (e.t === 'phout') { if (!R.out[e.id]) { if (isHost()) { R.st[e.by] = R.st[e.by] || { c: 0 }; R.st[e.by].c = (R.st[e.by].c || 0) + 1; } gotOut(e); if (isHost()) { broadcastRound(); checkEnd(); } } }
    else if (e.t === 'phshot') remoteShot(e);
    else if (e.t === 'phtaunt') { PROG.onEvent('taunt', { id: from }); sfxAt('taunt' + Math.max(1, Math.min(6, e.k | 0 || 1)), +e.x || 0, +e.z || 0); feed('<i>TAUNT</i>🎵 <b>' + esc(nameOf(from)) + '</b> whistled somewhere…'); }
    else if (e.t === 'phdecoy') placeDecoy(from, e);
    else if (e.t === 'phdkill') killDecoy(e.id);
    else if (e.t === 'phbots') { for (const q of e.b || []) { const b = R.bots.find(x => x.id === q.id); if (b) Object.assign(b, q); } }
    return true;
  }
  function remoteShot(e) { if (!tracer || !Array.isArray(e.o) || !Array.isArray(e.e)) return; const o = new THREE.Vector3(...e.o), en = new THREE.Vector3(...e.e); showShot(o, en, en.clone().sub(o).normalize(), null); try { aud.at && aud.at(en).click && 0; } catch (err) { /* sfx */ } }
  // ---------- remote visuals ----------
  function vis(id) { let V = R3.get(id); if (!V) { V = { mq: null, prop: null, k: null, paint: null, po: -1 }; R3.set(id, V); } return V; }
  function clearVis(V) { V.hunterPainted = 0; V.needCamo = 0; if (V.mq) { V.mq.dispose(); V.mq = null; } if (V.prop) { scene.remove(V.prop); V.prop = null; V.k = null; } V.po = -1; }
  function showAs(V, s, x, y, z, ry, isBot) {
    shared(); if (s.m === 'p' && PROPS[s.k]) { if (V.mq) { V.mq.dispose(); V.mq = null; } if (!V.prop || V.k !== s.k) { if (V.prop) scene.remove(V.prop); V.prop = buildProp(s.k); V.k = s.k; scene.add(V.prop); if (!isBot) sfxAt('disguise_pop', x, z, .7); } V.prop.position.set(x, y, z); V.prop.rotation.y = s.rr != null ? s.rr : ry; V.prop.visible = true; return; }
    if (V.prop) { scene.remove(V.prop); V.prop = null; V.k = null; } if (!V.mq) { V.mq = buildMannequin(false); scene.add(V.mq.root); V.po = -1; if (V.paint) { decodePaint(V.mq.cv, V.paint); V.mq.tex.needsUpdate = true; } else if (isBot) botPaint(V, s); }
    if (V.po !== (s.po | 0)) { V.po = s.po | 0; V.mq.pose(POSES[V.po] || POSES[0]); } V.mq.root.position.set(x, y, z); V.mq.root.rotation.y = ry; V.mq.root.visible = true;
  }
  /** bot camo: each part takes the colour of the wall behind it (seen from the arena centre), or hunter orange */
  function botPaint(V, s) { const x = V.mq.x; if (s.m === 'h') { x.fillStyle = '#ff7a1a'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#222'; x.fillRect(0, 64, 128, 64); V.mq.tex.needsUpdate = true; return; } V.needCamo = 1; }
  function botCamo(V) { if (!V.mq || !V.needCamo || !arenaMeshes.length) return; V.needCamo = 0; camoPaint(V.mq, null); }
  // ---------- per frame (called right before render) ----------
  let botT = 0, lastTick = 0;
  function update(dt) {
    if (!on) return; for (const k of Object.keys(cd)) cd[k] = Math.max(0, cd[k] - dt);
    if (isHost()) hostTick(); botsTick(dt); botT += dt;
    for (const [id, a] of active) if (id !== myId() && (!net.peers || !net.peers.has(id)) && now() - a.t > 8000) { active.delete(id); const V = R3.get(id); if (V) { clearVis(V); R3.delete(id); } }
    const t = myTeam(), left = Math.max(0, (R.end - now()) / 1000), out = !!R.out[myId()];
    // keep everyone inside the arena
    const minX = ARENA.x - ARENA.hw + .5, maxX = ARENA.x + ARENA.hw - .5, minZ = ARENA.z - ARENA.hd + .5, maxZ = ARENA.z + ARENA.hd - .5; if (me.x < minX || me.x > maxX || me.z < minZ || me.z > maxZ) { me.x = Math.max(minX, Math.min(maxX, me.x)); me.z = Math.max(minZ, Math.min(maxZ, me.z)); }
    // HUD
    const T = D.phTop; T.style.display = 'block'; const label = R.ph === 'hide' ? 'Hiding Time' : R.ph === 'hunt' ? 'Hunt!' : R.ph === 'res' ? 'Round over' : 'Get ready…'; const hl = Object.entries(R.tm).filter(([id, q]) => q === 'S' && !R.out[id]).length;
    T.children[0].textContent = fmt(left); T.children[1].textContent = label + ' · ' + (R.ph === 'lobby' || R.ph === 'off' ? 'Players ' + humans().length + ' (bots fill to ' + PH.FILL_TO + ')' : 'Hiders left ' + hl); T.children[2].style.display = 'none';
    const RO = D.phRole; RO.style.display = 'block'; RO.className = t; RO.textContent = out ? '👻 Caught · spectating' : t === 'H' ? '🔫 Hunter · Paint Blaster' : t === 'S' ? '🎨 Hider · ' + Math.max(0, st.hp) + ' HP' : '⏳ Next round';
    if (R.ph === 'hide' && left <= 10 && left > 0) { const sec = Math.ceil(left); if (sec !== lastTick) { lastTick = sec; SFX.play('hide_tick', .6); } } const blind = t === 'H' && R.ph === 'hide'; D.phBlind.style.display = blind ? 'flex' : 'none'; if (blind) D.phBlind.querySelector('.cnt').textContent = String(Math.ceil(left));
    D.phX.style.display = (t === 'H' && R.ph === 'hunt') ? 'block' : 'none';
    const rn = document.getElementById('phNext'); if (rn && R.ph === 'res') rn.textContent = 'Teams swap · next round in ' + Math.ceil(left) + ' s';
    renderBar(); for (const b of D.phBar.children) { const id = b.id; const c = id === 'phBtnScan' ? cd.scan : id === 'phBtnTaunt' ? cd.taunt : id === 'phBtnDecoy' ? cd.decoy : 0; b.classList.toggle('cd', c > 0); }
    // my body: own character as hunter / waiting; mannequin or prop as a hider; hidden once caught
    const hider = t === 'S' && !out && (R.ph === 'hide' || R.ph === 'hunt');
    if (me.av && me.av.root) { if (hider || out) me.av.root.visible = false; }
    try { ctx.setTagVisible('me', !(hider || out)); } catch (e) { /* tag */ }
    const ry0 = me.ry || 0, gy = me.av && me.av.root ? me.av.root.position.y : 0;
    if (hider && st.m === 'm') { const M = ensureMQ(); M.root.visible = true; M.root.position.set(me.x, gy + .06, me.z); M.root.rotation.y = ry0; if (!st.lk && (me.sp || 0) > .05) M.root.position.y += Math.abs(Math.sin(now() / 120)) * .05; } else if (MQ) MQ.root.visible = false;
    if (hider && st.m === 'p' && myProp) { myProp.visible = true; myProp.position.set(me.x, gy + .09, me.z); myProp.rotation.y = st.rr; } else if (myProp) myProp.visible = false;
    PROG.tick(dt, me.x, gy, me.z, color, hider && !st.lk && (me.sp || 0) > .05); /* paint trail */
    if (paintDirty && now() - paintDirty > 700) sendPaint(false);
    sendMe(false);
    // remote players: own character for hunters, their disguise for hiders
    for (const [id, r] of remotes) { if (!r.av || !r.av.root) continue; const a = active.get(id); const s = (a && a.s) || {}; const tm = R.tm[id]; const rOut = !!R.out[id]; const V = R3.get(id);
      if (tm === 'S' && !rOut && (R.ph === 'hide' || R.ph === 'hunt')) { r.av.root.visible = false; try { ctx.setTagVisible(id, t !== 'H'); } catch (e) { /* tag */ } const p = r.av.root.position; showAs(vis(id), s, p.x, p.y, p.z, r.av.root.rotation.y, false); }
      else { if (V) clearVis(V); if (rOut && (R.ph === 'hide' || R.ph === 'hunt')) { r.av.root.visible = false; try { ctx.setTagVisible(id, false); } catch (e) { /* tag */ } } } }
    // bots
    for (const b of R.bots) { const tm = R.tm[b.id]; const V = vis(b.id); const showB = tm && !R.out[b.id] && (R.ph === 'hide' || R.ph === 'hunt') && !(tm === 'H' && R.ph === 'hide' && false);
      if (!showB) { clearVis(V); continue; } const s = { m: tm === 'H' ? 'h' : b.m, k: b.k, po: tm === 'H' ? 8 * ((Math.floor(botT * 3) % 2)) : b.po, rr: b.ry }; if (s.m === 'h') s.m = 'm';
      if (tm === 'H' && V.mq && !V.hunterPainted) { V.hunterPainted = 1; botPaint(V, { m: 'h' }); } showAs(V, tm === 'H' ? { m: 'm', po: s.po } : s, ARENA.x + b.x, .09, ARENA.z + b.z, b.ry || 0, true); if (tm === 'H' && V.mq && !V.hunterPainted) { V.hunterPainted = 1; botPaint(V, { m: 'h' }); } if (tm !== 'H') botCamo(V); }
    // decoys expire, scan sparkles fade, tracer
    for (const [id, o] of decoyOf) if (now() > o.until) killDecoy(id);
    for (let i = scanFx.length - 1; i >= 0; i--) { const f = scanFx[i]; f.t -= dt; f.m.quaternion.copy(ctx.cam().quaternion); f.m.material.opacity = Math.max(0, Math.min(1, f.t)); if (f.t <= 0) { scene.remove(f.m); scanFx.splice(i, 1); } }
    if (tracer && tracer.visible) { tracerT -= dt; if (tracerT <= 0) tracer.visible = false; }
    // no zombies in the arena
    if ((botT % 1) < dt) try { const Z = ctx.getZ && ctx.getZ(); if (Z && Z.zombies) for (const z of Z.zombies) { if (z.dead) continue; const p = z.root.position; if (Math.hypot(p.x - ARENA.x, p.z - ARENA.z) < 70) { z.root.visible = false; Z.hurt(z, 99999, new THREE.Vector3(1, 0, 0), {}); } } } catch (e) { /* zombies */ }
  }
  /** hunters frozen while blind, locked props / frozen mannequins stay put, paint mode holds you still */
  function freezeMove() { if (!on) return false; const t = myTeam(); if (t === 'H' && R.ph === 'hide') return true; if (R.ph === 'res') return true; if (t === 'S' && !R.out[myId()] && (st.lk || paintOpen)) return true; return false; }
  /** yellow-hand actions: become a nearby prop */
  function acts(px, pz) { const L = []; if (!on || myTeam() !== 'S' || R.out[myId()] || !(R.ph === 'hide' || R.ph === 'hunt')) return L; for (const { S } of sceneProps) { const [x, z] = A2W(S.x, S.z); const d = Math.hypot(x - px, z - pz); if (d < PH.PROP_REACH && !(st.m === 'p' && st.k === S.k)) L.push({ label: 'Become ' + PROPS[S.k].n, d: d - .5, run: () => becomeProp(S.k) }); } L.sort((a, b) => a.d - b.d); return L.slice(0, 1); }
  // ---------- start / stop ----------
  let objVis = null, left = false;
  function startMode(announce) { if (on) return; on = true; SFX.preload(); buildArena(); if (!D.phTop) buildDom(); PROG.hud(true); document.body.classList.add('mpph'); const o = document.getElementById('obj'); if (o) { objVis = o.style.visibility; o.style.visibility = 'hidden'; }
    { const hs = A && A.hiderSpawns, q = hs && hs.length ? hs[Math.floor(Math.random() * hs.length)] : { x: ARENA.x, z: ARENA.z }; me.x = q.x; me.z = q.z; } try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ } active.set(myId(), { t: now(), s: {} }); if (announce) send({ t: 'phon' }); sendMe(true); toast('🎨 Paint & Prop Hunt! Round starts in a few seconds', 3); }
  function stopMode() { if (!on) return; on = false; PROG.hud(false); PROG.closeProfile(); clearMyDisguise(); for (const id of [...decoyOf.keys()]) killDecoy(id); for (const V of R3.values()) clearVis(V); R3.clear(); botVis.clear(); for (const k of Object.keys(D)) { try { D[k].remove(); } catch (e) { /* dom */ } delete D[k]; } paintOpen = false; barKey = '';
    document.body.classList.remove('mpph'); const o = document.getElementById('obj'); if (o) o.style.visibility = objVis || ''; freeArena(); freeShared(); Object.assign(R, { n: 0, ph: 'off', end: 0, tm: {}, out: {}, st: {}, win: null, bots: [] }); active.clear(); lastPh = ''; lastN = -1;
    if (me.av && me.av.root) me.av.root.visible = true; try { ctx.setTagVisible('me', true); } catch (e) { /* tag */ } for (const [id, r] of remotes) { if (r.av && r.av.root) r.av.root.visible = true; try { ctx.setTagVisible(id, true); } catch (e) { /* tag */ } }
    try { ctx.onStop && ctx.onStop(); } catch (e) { /* back to town */ } }
  function dispose() { stopMode(); PROG.dispose(); try { document.getElementById('ph-css') && document.getElementById('ph-css').remove(); } catch (e) { /* css */ } }
  if (ctx.autoStart) setTimeout(() => startMode(true), 50);
  return { PH, ARENA, prog: PROG, POSES, PROPS, stats, R, st, onEvt, onFire, update, camHook, freezeMove, acts, dispose, start: () => { left = false; startMode(true); }, stop: () => { send({ t: 'phoff' }); left = true; stopMode(); }, active: () => on, isHost,
    test: { setPhase: (ph, s) => { if (isHost()) setPhase(ph, s == null ? ({ lobby: PH.LOBBY_S, hide: PH.HIDE_S, hunt: PH.HUNT_S, res: PH.RES_S })[ph] : s); }, becomeProp, becomeMannequin, nextPose, setPose: i => { st.po = i % POSES.length; ensureMQ().pose(POSES[st.po]); sendMe(true); }, openPaint, autoCamo, fillAll, eyedrop, dab: (cx, cy, r) => { const h = MQ && pickAt(cx, cy, MQ.parts); if (h) dab(h, r || BRUSH[brush]); return !!h; }, setColor: c => { color = c; renderTools(); }, setTool: t2 => { tool = t2; renderTools(); }, myMQ: () => MQ, vis: id => R3.get(id), team: () => myTeam(), orbit, sendPaint, hitHider, scan, taunt, dropDecoy, lock: () => { st.lk = 1; sendMe(true); barKey = ''; }, wrong: () => wrongHit('the scenery'), cd, fireAt: (x, y, z) => { const c = ctx.cam(); const o = c.getWorldPosition(new THREE.Vector3()); const d = new THREE.Vector3(x, y, z).sub(o).normalize(); cd.shot = 0; return onFire({ origin: o, direction: d }); }, targets: () => hiderTargets(),
      arena: () => A ? { stats: A.stats, quality: stats.quality, gateActive: A.gateCollider ? A.gateCollider.active !== false : null, gateCol: cols.gate ? cols.gate.active : null, spots: spots.length, hunter: [A.hunterSpawn.x, A.hunterSpawn.z], hiders: A.hiderSpawns.map(v => [+v.x.toFixed(2), +v.z.toFixed(2)]), origin: [ARENA.x, ARENA.z] } : null,
      wallSpot: seed => { const [x, z, ry] = wallSpot(rng(seed >>> 0)); return [ARENA.x + x, ARENA.z + z, ry]; }, solidAt: (x, z, p) => solidAt(x, z, p), col: (x, z) => !!col.hit(x, z, .3) } };
}
