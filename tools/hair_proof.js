// AQG-137 offline hair proof: renders chosen hairstyles on the real mp bases (mp_m1 / mp_f1) through the real dress() path.
import * as THREE from 'three';
import { loadBase, Avatar } from '../src/mp/avatar.js';
import { dress } from '../src/mp/dress.js';
import { animate } from '../src/mp/anim.js';
import * as K from '../src/mp/look.js';
import * as C from '../src/mp/catalog.js';
const status = document.getElementById('status'), view = document.getElementById('view'), sheet = document.getElementById('sheet');
const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.setPixelRatio(1);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a3038');
scene.add(new THREE.HemisphereLight('#e8f0ff', '#4a5248', 1.05));
const key = new THREE.DirectionalLight('#fff4e6', 2.05); key.position.set(1.4, 2.5, 3); scene.add(key);
const fill = new THREE.DirectionalLight('#c9e4ff', .7); fill.position.set(-2.2, 1.8, 1.6); scene.add(fill);
const rim = new THREE.DirectionalLight('#ffe6d2', 1.35); rim.position.set(-1.2, 2.2, -3.2); scene.add(rim);
const cam = new THREE.PerspectiveCamera(28, 1, .05, 40); const avs = {};
async function av(base) { if (avs[base]) return avs[base]; const a = new Avatar(await loadBase(base)); scene.add(a.root); a.root.visible = false; avs[base] = a; return a; }
let cur = null; const errs = [];
async function wear(id, base, c, skinT, extra = {}) { const L = K.normalize(Object.assign(K.defaultLook(base), extra)); L.hair = { id, c, c2: c, hl: .35 }; if (!extra.beard) { L.beard = Object.assign({}, L.beard, { id: 'none' }); L.stache = Object.assign({}, L.stache, { id: 'none' }); } if (skinT != null) L.skin = Object.assign({}, L.skin, { t: skinT });
  if (cur) cur.root.visible = false; const a = await av(base); dress(a, L); a.root.visible = true; animate(a, .85, 0); a.root.updateMatrixWorld(true); cur = a; return L; }
function frame(yaw, mode) { const v = new THREE.Vector3(); cur.bones.Head.getWorldPosition(v);
  let dist = 1.0, ly = v.y + .13, y = v.y + .17; if (mode === 'long') { dist = 1.6, ly = v.y - .02, y = v.y + .08; } if (mode === 'hair' || mode === 'close') { const h = cur.head2; const top = h.C.y + .235 * h.s, bot = h.C.y - (mode === 'hair' ? .42 : .2) * h.s; ly = (top + bot) / 2; dist = (top - bot) / 2 / Math.tan(14 * Math.PI / 180) * 1.04; y = ly + dist * .1; ly += 0; } if (mode === 'full') { dist = 3.4; ly = .95; y = 1.15; }
  cam.position.set(Math.sin(yaw) * dist, y, Math.cos(yaw) * dist); cam.lookAt(0, ly, 0); cam.updateProjectionMatrix(); }
// rows: [{id, base, c, skinT, name}], views: [[yaw, mode]]
async function renderSheet(rows, views, CW = 300, CH = 340) { const LB = 26; sheet.width = CW * views.length; sheet.height = rows.length * (CH + LB); const ctx = sheet.getContext('2d'); ctx.fillStyle = '#1c2228'; ctx.fillRect(0, 0, sheet.width, sheet.height);
  renderer.setSize(CW, CH, false); cam.aspect = CW / CH; cam.updateProjectionMatrix();
  for (let r = 0; r < rows.length; r++) { const R = rows[r]; try { const L = await wear(R.id, R.base, R.c, R.skinT, R.extra); if (L.hair.id !== R.id) errs.push('normalized away: ' + R.id);
      for (let v = 0; v < views.length; v++) { frame(views[v][0], views[v][1]); renderer.render(scene, cam); ctx.drawImage(view, v * CW, r * (CH + LB)); } } catch (e) { errs.push(R.id + ': ' + (e.stack || e)); }
    ctx.fillStyle = '#14181c'; ctx.fillRect(0, r * (CH + LB) + CH, sheet.width, LB); ctx.fillStyle = '#e8eee8'; ctx.font = '600 15px system-ui'; ctx.fillText(R.name || R.id, 8, r * (CH + LB) + CH + 18); }
  return sheet.toDataURL('image/png'); }
(async () => { await av('mp_m1'); await av('mp_f1'); window.__HP = { ready: true, renderSheet, errs, HAIR: C.HAIR, avs, av }; status.textContent = 'Ready'; })().catch(e => { status.textContent = 'Error ' + e; window.__HP = { ready: false, error: String(e.stack || e) }; });
