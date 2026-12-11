// Full-screen Quiet Falls map: tap the minimap to open, tap a place or gas station to set a route.
// v1.9.163 (AQG-83): only roads that really exist (roads.js), the map is never mirrored (it matches what you see), it
// follows you live while you drive, pinch / drag / + - zoom, and a car-GPS route like Kemy World's map: a cyan route
// along the roads, a glowing ribbon + chevrons on the road ahead, a turn-by-turn pill, auto-reroute and an arrival
// chime. Distances in feet / miles.
import { BOUNDS, MAINLAND } from './map.js';
import { PLACES, ISLAND_LANDS, onIslandLand, onMainland, onBridge } from './islands.js';
import { GAS_STATIONS } from './gas.js';
import { heightAt } from './ring3.js';
import { allRoads, buildRoadGraph, routeOnRoads, maneuvers, cumOf, RIVER_BRIDGE } from './roads.js';
import { fmtDist } from '../../game/units.js';
import * as THREE from 'three';
import { clampHudMarker } from '../../game/layout.js';
import { drawStoryIcon } from '../coop/storyCore.js';

function injectCss() {
  if (document.getElementById('wm-css')) return;
  const s = document.createElement('style'); s.id = 'wm-css';
  s.textContent = `#worldmap{position:fixed;inset:0;z-index:200;display:none;flex-direction:column;background:#0b1210f5;color:#e8efe4;font:13px/1.3 system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden}
#worldmap.on{display:flex}
#worldmap .wmbar{display:flex;align-items:center;gap:6px;padding:6px 10px 5px;padding-left:max(10px,env(safe-area-inset-left));padding-right:max(10px,env(safe-area-inset-right));flex:0 0 auto}
#worldmap .wmbar h2{margin:0;font-size:15px;flex:1;text-shadow:0 1px 3px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#worldmap .wmbar button{font:600 13px system-ui;color:#fff;background:#1c2029e6;border:1px solid #ffffff44;border-radius:10px;padding:7px 11px;min-height:38px;touch-action:manipulation;white-space:nowrap}
#worldmap .wmbar button.clear{background:#5a1414e6}
#worldmap .wmc{flex:1;min-height:0;position:relative}
#worldmap canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
#worldmap .wmzoom{position:absolute;right:max(10px,env(safe-area-inset-right));top:10px;display:flex;flex-direction:column;gap:6px}
#worldmap .wmzoom button{width:40px;height:40px;border-radius:50%;border:1px solid #ffffff55;background:#1c2029e6;color:#fff;font:700 20px system-ui;padding:0;touch-action:manipulation}
#worldmap .wmzoom button.me{font-size:15px}
#worldmap .wmleg{display:flex;flex-wrap:wrap;gap:8px 14px;padding:4px 12px 6px;padding-bottom:max(6px,env(safe-area-inset-bottom));font-size:11px;opacity:.92;pointer-events:none;flex:0 0 auto}
#worldmap .wmleg i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:-1px}
#worldmap .wmtip{position:absolute;left:50%;bottom:max(36px,env(safe-area-inset-bottom));transform:translateX(-50%);background:#000c;border:1px solid #fff4;border-radius:10px;padding:5px 12px;font-size:12px;pointer-events:none;max-width:80vw;text-align:center}
#wmchip{position:absolute;left:50%;top:52px;transform:translateX(-50%);z-index:9;display:none;align-items:center;gap:6px;max-width:min(78vw,330px);background:rgba(15,23,42,.88);color:#fff;border-radius:999px;padding:4px 5px 4px 4px;font:700 12px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);pointer-events:none;white-space:nowrap}
#wmchip.on{display:flex}#wmchip i{font-style:normal;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:#22d3ee;color:#0f172a;font-size:15px;flex:none;transition:transform .2s}
#wmchip i.turn{background:#ff9a3c}
#wmchip span{overflow:hidden;text-overflow:ellipsis}
#wmchip small{color:#a5f3fc;font-weight:700}
#wmchip button{pointer-events:auto;border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:50%;width:24px;height:24px;padding:0;font-size:11px;flex:none;touch-action:manipulation}
/* HUD overlap fix: the centred GPS pill (max 330px wide) reaches left over the Say / Dance buttons when the screen is narrower than ~1020px. There it moves up into the 26px gap between the Quiet Falls status bar (ends ~46px) and the Chat / Say / Dance row (starts 72px), made slimmer to fit. */
@media (max-width:1010px){#wmchip{top:48px;padding:1px 5px 1px 2px;font-size:11px}#wmchip i{width:18px;height:18px;font-size:12px}#wmchip button{width:18px;height:18px;font-size:10px}}
body.mptown #mini, body:has(#mpt) #mini{cursor:pointer}
body.wmap #hud, body.wmap #touch, body.wmap #mini, body.wmap #hudr2, body.wmap #xhair, body.wmap #rld, body.wmap #hot{visibility:hidden!important}
`;
  document.head.appendChild(s);
}

function allPlaces() {
  const seen = new Set();
  const out = [];
  for (const p of PLACES) { seen.add(p.id); out.push(p); }
  for (const g of GAS_STATIONS) {
    if (out.some(p => p.name === g.name || Math.hypot(p.x - g.x, p.z - g.z) < 12)) {
      const hit = out.find(p => p.name === g.name || Math.hypot(p.x - g.x, p.z - g.z) < 12);
      if (hit) { hit.gas = true; hit.x = g.x; hit.z = g.z; }
      continue;
    }
    out.push({ id: 'gas-' + g.id, name: g.name, x: g.x, z: g.z, group: 'gas', gas: true });
  }
  return out;
}

function nearestPlace(x, z, max = 90) {
  let best = null, bd = max;
  for (const p of allPlaces()) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function landAt(x, z) { return onMainland(x, z, 2) || onIslandLand(x, z, 2) || onBridge(x, z, 2); }

const TAU = Math.PI * 2;
const isBridgeAt = (x, z) => onBridge(x, z, 1) || (x > RIVER_BRIDGE.x0 - 2 && x < RIVER_BRIDGE.x1 + 2 && z > RIVER_BRIDGE.z0 - 1 && z < RIVER_BRIDGE.z1 + 1);

function chime() {
  try { const A = new (window.AudioContext || window.webkitAudioContext)(); const t = A.currentTime; [523, 659, 784, 1047].forEach((f, i) => { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = f; o.connect(g); g.connect(A.destination); g.gain.setValueAtTime(0.0001, t + i * 0.12); g.gain.exponentialRampToValueAtTime(0.1, t + i * 0.12 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.4); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.45); }); setTimeout(() => { try { A.close(); } catch (e) { /* */ } }, 1500); } catch (e) { /* audio optional */ }
}

export function attachWorldMap({ getW, getMe, getRemotes, getCam, getScene, getHomes, drawHouse, getStory, toast = () => {} } = {}) {
  injectCss();
  let open = false, wp = null, graph = null, graphKey = -1, roads = null, tipT = 0, drawAcc = 0;
  const V = { x: 0, z: 0, s: 1, follow: true };
  const root = document.createElement('div'); root.id = 'worldmap';
  root.innerHTML = `<div class="wmbar"><h2>🗺️ Quiet Falls</h2><button type="button" class="home" hidden>🏠 Safehouse</button><button type="button" class="clear" hidden>Stop GPS</button><button type="button" class="close">Close</button></div><div class="wmc"><canvas></canvas><div class="wmzoom"><button type="button" class="zi" aria-label="Zoom in">＋</button><button type="button" class="zo" aria-label="Zoom out">－</button><button type="button" class="me" aria-label="Center on me">📍</button><button type="button" class="all" aria-label="Whole map">🌍</button></div><div class="wmtip" hidden></div></div><div class="wmleg"><span><i style="background:#3b82f6"></i>You</span><span><i style="background:#6ac7ff"></i>Players</span><span><i style="background:#5c626b;border-radius:1px"></i>Roads</span><span><i style="background:#22d3ee;border-radius:1px"></i>GPS route</span><span><i style="background:#2e8b57"></i>Gas</span><span><i style="background:#59e07a;border-radius:2px"></i>Safehouse</span><span><i style="background:#2f8cff"></i>Story mission (✓ = done)</span><span><i style="background:#d8c15a"></i>Places</span><span>Tap a place to start GPS</span></div>`;
  document.body.appendChild(root);
  const cv = root.querySelector('canvas');
  const clearBtn = root.querySelector('.clear'); const homeBtn = root.querySelector('.home');
  const myHome = () => { try { return ((getHomes && getHomes()) || []).find(h => h.mine) || null; } catch (e) { return null; } };
  const tipEl = root.querySelector('.wmtip');
  let chip = document.getElementById('wmchip');
  if (!chip) { chip = document.createElement('div'); chip.id = 'wmchip'; (document.getElementById('hud') || document.body).appendChild(chip); }
  chip.innerHTML = '<i>⬆</i><span></span><button type="button" aria-label="Stop GPS">✕</button>';
  const chipI = chip.querySelector('i'), chipS = chip.querySelector('span');
  chip.querySelector('button').addEventListener('pointerdown', ev => { ev.stopPropagation(); ev.preventDefault(); setWp(null); toast('GPS stopped'); });

  const ensureRoads = () => {
    const W = getW && getW();
    const n = W && W.wildRoads ? W.wildRoads.length : 0;
    if (!graph || n !== graphKey) { roads = allRoads(W); graph = buildRoadGraph(roads); graphKey = n; }
    return graph;
  };

  // ---------- 3D guide: glowing ribbon on the road, chevrons ahead, a beacon at the destination ----------
  const G3 = { scene: null, rib: null, chev: null, beacon: null };
  const ribM = new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: .5, depthWrite: false, fog: false });
  const groundY = (x, z) => { const W = getW && getW(); return Math.max(W ? heightAt(W, x, z) : 0, isBridgeAt(x, z) ? .24 : 0); };
  function ensure3D() {
    const scene = getScene && getScene(); if (!scene) return false;
    if (G3.scene === scene) return true;
    G3.scene = scene;
    const CHN = 22; const sh = new THREE.Shape(); sh.moveTo(0, 1.3); sh.lineTo(1.5, -0.2); sh.lineTo(1.5, -1.1); sh.lineTo(0, 0.4); sh.lineTo(-1.5, -1.1); sh.lineTo(-1.5, -0.2); sh.closePath();
    const cg = new THREE.ShapeGeometry(sh); cg.rotateX(-Math.PI / 2); cg.scale(.9, 1, -.9);
    const chev = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .92, depthWrite: false, side: THREE.DoubleSide, fog: false }), CHN);
    chev.frustumCulled = false; chev.renderOrder = 4; chev.count = 0; for (let i = 0; i < CHN; i++) chev.setColorAt(i, new THREE.Color('#22d3ee')); chev.userData.n = CHN; scene.add(chev); G3.chev = chev;
    const bc = new THREE.Group();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, 34, 14, 1, true), new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide, fog: false })); col.position.y = 17;
    const pin = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 10), new THREE.MeshBasicMaterial({ color: '#f43f5e', fog: false })); pin.position.y = 4.2;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 3, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide, fog: false })); ring.position.y = .2;
    bc.add(col, pin, ring); bc.visible = false; scene.add(bc); G3.beacon = bc;
    return true;
  }
  function clear3D() {
    if (G3.rib) { try { G3.rib.parent && G3.rib.parent.remove(G3.rib); G3.rib.geometry.dispose(); } catch (e) { /* */ } G3.rib = null; }
    if (G3.chev) G3.chev.count = 0;
    if (G3.beacon) G3.beacon.visible = false;
  }
  function ribbon(pts) {
    if (!ensure3D()) return;
    if (G3.rib) { G3.scene.remove(G3.rib); G3.rib.geometry.dispose(); G3.rib = null; }
    const seq = [];
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3)); for (let k = 0; k < n; k++) seq.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }); }
    seq.push(pts[pts.length - 1]);
    if (seq.length < 2) return;
    const pos = new Float32Array(seq.length * 6);
    for (let i = 0; i < seq.length; i++) { const p = seq[i], q = seq[Math.min(seq.length - 1, i + 1)], o = seq[Math.max(0, i - 1)]; let dx = q.x - o.x, dz = q.z - o.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const y = groundY(p.x, p.z) + .16; pos.set([p.x - dz * .8, y, p.z + dx * .8, p.x + dz * .8, y, p.z - dx * .8], i * 6); }
    const idx = []; for (let i = 0; i < seq.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, ribM); m.renderOrder = 3; m.frustumCulled = false; G3.scene.add(m); G3.rib = m;
  }
  const cM = new THREE.Matrix4(), cQ = new THREE.Quaternion(), cE = new THREE.Euler(), cS = new THREE.Vector3(), cP = new THREE.Vector3(), cC = new THREE.Color();
  function at(d) { const Q = wp.pts, C = wp.cum; let i = 1; while (i < Q.length - 1 && C[i] < d) i++; const a = Q[i - 1], b = Q[i], L = C[i] - C[i - 1] || 1, t = Math.max(0, Math.min(1, (d - C[i - 1]) / L)); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) }; }
  function chevrons() {
    const ch = G3.chev; if (!ch) return; if (!wp || wp.along == null) { ch.count = 0; return; }
    const now = performance.now() / 1000, SP = 8, N = ch.userData.n; let n = 0; const first = Math.ceil((wp.along + 6) / SP) * SP;
    for (let d = first; d < Math.min(wp.len - 3, wp.along + 6 + N * SP) && n < N; d += SP) {
      const p = at(d); const turn = wp.man.some(m => Math.abs(m.at - d) < 20); const k = turn ? 1.2 + .25 * Math.sin(now * 7 - d * .2) : 1 + .08 * Math.sin(now * 4 - d * .25);
      cE.set(0, p.yaw, 0); cQ.setFromEuler(cE); cP.set(p.x, groundY(p.x, p.z) + .22, p.z); cS.set(k, 1, k); cM.compose(cP, cQ, cS); ch.setMatrixAt(n, cM); ch.setColorAt(n, cC.set(turn ? '#ff9a3c' : '#22d3ee')); n++;
    }
    ch.count = n; ch.instanceMatrix.needsUpdate = true; if (ch.instanceColor) ch.instanceColor.needsUpdate = true;
  }

  const setWp = (next, quiet) => {
    if (!next) { wp = null; clearBtn.hidden = true; clear3D(); chip.classList.remove('on'); return; }
    const me = getMe && getMe();
    const from = me ? { x: me.x, z: me.z } : { x: next.x, z: next.z };
    const R = routeOnRoads(ensureRoads(), from, { x: next.x, z: next.z });
    wp = { x: next.x, z: next.z, name: next.name || 'Waypoint', gas: !!next.gas, pts: R.pts, path: R.pts.map(p => [p.x, p.z]), len: R.len, dist: R.len, cum: cumOf(R.pts), man: maneuvers(R.pts), along: 0, remain: R.len, off: 0, lastRe: performance.now(), onRoad: R.onRoad };
    clearBtn.hidden = false;
    ribbon(R.pts);
    if (ensure3D() && G3.beacon) { G3.beacon.position.set(next.x, groundY(next.x, next.z), next.z); G3.beacon.visible = true; }
    if (!quiet) { /* first hint right away */ updateNav(0, true); }
  };

  // ---------- full map view ----------
  const dprOf = () => Math.min(2, window.devicePixelRatio || 1);
  const sFit = () => { const W = cv.width, H = cv.height, pad = 24 * dprOf(); return Math.min((W - pad * 2) / (BOUNDS.x * 2), (H - pad * 2) / (BOUNDS.z * 2)); };
  const clampS = (s) => Math.max(sFit() * .9, Math.min(s, 6 * dprOf()));
  // never mirrored: +x to the right, +z DOWN (the same handedness as the 3D view and the minimap)
  const X = x => cv.width / 2 + (x - V.x) * V.s, Z = z => cv.height / 2 + (z - V.z) * V.s;
  const toWorld = (px, py) => ({ x: V.x + (px - cv.width / 2) / V.s, z: V.z + (py - cv.height / 2) / V.s });
  const wr = (g, x0, z0, x1, z1, minPx = 1) => { const xa = X(x0), xb = X(x1), za = Z(z0), zb = Z(z1); let w = Math.abs(xb - xa), h = Math.abs(zb - za), l = Math.min(xa, xb), t = Math.min(za, zb); if (w < minPx) { l -= (minPx - w) / 2; w = minPx; } if (h < minPx) { t -= (minPx - h) / 2; h = minPx; } g.fillRect(l, t, w, h); };
  const headingOf = (me) => { const car = me && (me.drv || (me.ride && me.ride.car)); return car ? car.ry : ((me && me.ry) || 0); };

  function sizeCanvas() { const r = cv.getBoundingClientRect(); const d = dprOf(); const w = Math.max(64, Math.floor(r.width * d)), h = Math.max(64, Math.floor(r.height * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }

  function draw() {
    const W = getW && getW(); const me = getMe && getMe(); if (!me) return; homeBtn.hidden = !myHome();
    sizeCanvas(); ensureRoads();
    const dpr = dprOf();
    if (V.follow) { V.x = me.x; V.z = me.z; }
    V.s = clampS(V.s);
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#123a4a'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#1d5a72'; wr(g, -BOUNDS.x, -BOUNDS.z, BOUNDS.x, BOUNDS.z);
    g.fillStyle = '#5b7d47'; wr(g, -MAINLAND.x, -MAINLAND.z, MAINLAND.x, MAINLAND.z);
    for (const l of ISLAND_LANDS) wr(g, l.x0, l.z0, l.x1, l.z1);
    if (W && W.zones) { g.globalAlpha = .3; for (const zn of W.zones) { if (zn.id === 'river') continue; g.fillStyle = zn.fill || '#6fa85a'; wr(g, zn.x0, zn.z0, zn.x1, zn.z1); } g.globalAlpha = 1; }
    if (W && W.waters) { g.fillStyle = '#1d5a72'; for (const w of W.waters) wr(g, w.x0, w.z0, w.x1, w.z1); }
    g.fillStyle = '#3a7a90'; wr(g, 280 - 16, -300, 280 + 16, 12); wr(g, 280 - 16, 36, 280 + 16, 300);
    if (W && W.hills) { g.fillStyle = '#4a5c44'; g.globalAlpha = .55; for (const h of W.hills) { g.beginPath(); g.arc(X(h.x), Z(h.z), Math.max(2, h.r * V.s * .8), 0, TAU); g.fill(); } g.globalAlpha = 1; }
    // roads: dark casing, then the asphalt / dirt fill. Only roads the world builds.
    const minPx = Math.max(1.6, 2 * dpr);
    g.fillStyle = '#1a1d21'; for (const r of roads) { const e = 1.2 / V.s; wr(g, r.x0 - e, r.z0 - e, r.x1 + e, r.z1 + e, minPx + 2); }
    for (const r of roads) { g.fillStyle = r.bridge ? '#9aa0a6' : r.dirt ? '#8a7656' : '#5c626b'; wr(g, r.x0, r.z0, r.x1, r.z1, minPx); }
    if (V.s > .9 && W && W.buildings) { g.fillStyle = '#c9b48f'; for (const b of W.buildings) if (!b.tower) wr(g, b.rect.x0, b.rect.z0, b.rect.x1, b.rect.z1, 1); }
    // GPS route (Kemy style: dark casing + cyan line), remaining part only
    if (wp && wp.pts && wp.pts.length > 1) {
      const pts = remainingPts();
      g.lineJoin = 'round'; g.lineCap = 'round';
      for (const [col, w] of [['#0b3a46', 8 * dpr], ['#22d3ee', 4.6 * dpr]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z)))); g.stroke(); }
      drawPin(g, X(wp.x), Z(wp.z), dpr);
    }
    // places + gas icons, labels with collision nudges
    const labels = [];
    const fs = Math.max(8, Math.round(9.5 * dpr)); g.font = `600 ${fs}px system-ui`;
    for (const p of allPlaces()) {
      const px = X(p.x), pz = Z(p.z); if (px < -40 || pz < -40 || px > cv.width + 40 || pz > cv.height + 40) continue;
      if (p.gas) { g.fillStyle = '#1f6f45'; g.beginPath(); g.arc(px, pz, Math.max(4, 5 * dpr), 0, TAU); g.fill(); g.strokeStyle = '#fff6d6'; g.lineWidth = 1.2 * dpr; g.stroke(); }
      else if (p.delivery) { const k = 7 * dpr; g.save(); g.translate(px, pz); g.fillStyle = '#d9822b'; g.fillRect(-k, -k * .8, k * 2, k * 1.6); g.strokeStyle = '#3a2210'; g.lineWidth = 1.4 * dpr; g.strokeRect(-k, -k * .8, k * 2, k * 1.6); g.beginPath(); g.moveTo(-k, 0); g.lineTo(k, 0); g.moveTo(0, -k * .8); g.lineTo(0, k * .8); g.stroke(); g.strokeStyle = '#ffd9a0'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(0, 0, k * 1.55, 0, TAU); g.stroke(); g.restore(); } /* AQG-98 farm delivery drop-off */
      else if (p.supply) { const k = 8 * dpr, pu = .5 + .5 * Math.sin(performance.now() / 180); g.save(); g.translate(px, pz); g.globalAlpha = .3 + .35 * pu; g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(0, 0, k * (1.5 + .5 * pu), 0, TAU); g.fill(); g.globalAlpha = 1; g.fillStyle = '#e8862a'; g.fillRect(-k, -k * .8, k * 2, k * 1.6); g.strokeStyle = '#3a2210'; g.lineWidth = 1.5 * dpr; g.strokeRect(-k, -k * .8, k * 2, k * 1.6); g.strokeStyle = '#ffe9a8'; g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(-k * .35, -k * .8); g.lineTo(-k * .35, k * .8); g.moveTo(k * .35, -k * .8); g.lineTo(k * .35, k * .8); g.stroke(); g.restore(); } /* AQG-115 supply drop: pulsing crate */
      else if (p.block) { const k = 5.5 * dpr; g.save(); g.translate(px, pz); g.strokeStyle = '#ff3b30'; g.lineWidth = 2.4 * dpr; g.beginPath(); g.arc(0, 0, k, 0, TAU); g.moveTo(-k * .6, -k * .6); g.lineTo(k * .6, k * .6); g.moveTo(k * .6, -k * .6); g.lineTo(-k * .6, k * .6); g.stroke(); g.restore(); } /* AQG-98 bandit roadblock */
      else if (p.haven || p.guest) { const k = (p.haven ? 8 : 5.5) * dpr; g.save(); g.translate(px, pz); g.fillStyle = p.haven ? '#c0392b' : '#4a7aa8'; g.beginPath(); g.moveTo(-k, k * .15); g.lineTo(0, -k * .9); g.lineTo(k, k * .15); g.closePath(); g.fill(); g.fillRect(-k * .78, k * .1, k * 1.56, k * .9); g.fillStyle = '#fff'; g.fillRect(-k * .22, k * .42, k * .44, k * .58); g.strokeStyle = '#1a120a'; g.lineWidth = dpr; g.strokeRect(-k * .78, k * .1, k * 1.56, k * .9); if (p.haven) { g.strokeStyle = '#59e07a'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(0, 0, k * 1.55, 0, TAU); g.stroke(); } g.restore(); } /* AQG-98 Keem Family Farm (Safe Haven) + its Guest House */
      else { g.fillStyle = '#d8c15a'; g.beginPath(); g.arc(px, pz, Math.max(3, 3.6 * dpr), 0, TAU); g.fill(); g.strokeStyle = '#3a2a20'; g.lineWidth = dpr; g.stroke(); }
      labels.push({ name: p.name, px, pz, kind: p.gas ? 'gas' : 'place', fill: p.haven ? '#b9f5c6' : p.supply ? '#ffd76a' : p.delivery ? '#ffd9a0' : p.block ? '#ff9a90' : '#f4f1e8', w: g.measureText(p.name).width, h: fs + 2 });
    }
    const remotes = (getRemotes && getRemotes()) || [];
    for (const r of remotes) {
      if (!r || r.x == null) continue; const px = X(r.x), pz = Z(r.z);
      g.fillStyle = '#6ac7ff'; g.beginPath(); g.arc(px, pz, Math.max(4, 5 * dpr), 0, TAU); g.fill(); g.strokeStyle = '#042'; g.lineWidth = dpr; g.stroke();
      if (r.name) labels.push({ name: r.name, px, pz, kind: 'peer', fill: '#cfe8ff', w: g.measureText(r.name).width, h: fs + 2 });
    }
    // AQG-89 safehouses: green house = yours (tap for GPS), blue = other players' in this lobby
    try { for (const h of ((getHomes && getHomes()) || [])) { const hx = X(h.x), hz = Z(h.z); if (drawHouse) drawHouse(g, hx, hz, (h.mine ? 9 : 7) * dpr, h.mine ? '#59e07a' : '#8fb4d8'); labels.push({ name: h.name, px: hx, pz: hz, kind: 'place', fill: h.mine ? '#b9f5c6' : '#cfe0f2', w: g.measureText(h.name).width, h: fs + 2 }); } } catch (e) { /* homes */ }
    // AQG-97 story survivors: blue speech-bubble marker (grey = busy, green check = done). Tap one for a GPS route.
    try { for (const m of ((getStory && getStory()) || [])) { const sx = X(m.x), sz = Z(m.z); if (sx < -40 || sz < -40 || sx > cv.width + 40 || sz > cv.height + 40) continue; drawStoryIcon(g, sx, sz, 8.5 * dpr, m.busy ? 'busy' : 'open', m.done); const nm = m.giver + (m.done ? ' ✓' : ''); labels.push({ name: nm, px: sx, pz: sz, kind: 'place', fill: m.busy ? '#c4ccd8' : '#a9d3ff', w: g.measureText(nm).width, h: fs + 2 }); } } catch (e) { /* story */ }
    placeLabels(g, labels, dpr);
    // you: Kemy-style blue arrow exactly at your character / car, pointing where you face
    const px = X(me.x), pz = Z(me.z), hd = headingOf(me);
    g.fillStyle = 'rgba(59,130,246,.22)'; g.beginPath(); g.arc(px, pz, (13 + 3 * Math.sin(performance.now() / 260)) * dpr, 0, TAU); g.fill();
    g.save(); g.translate(px, pz); g.rotate(Math.PI - hd);
    g.fillStyle = '#2563eb'; g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr;
    g.beginPath(); g.moveTo(0, -11 * dpr); g.lineTo(8 * dpr, 8 * dpr); g.lineTo(0, 4 * dpr); g.lineTo(-8 * dpr, 8 * dpr); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  function drawPin(g, x, y, dpr, k = 1) {
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = '#f43f5e'; g.strokeStyle = '#fff'; g.lineWidth = 1.6 * dpr;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-7 * dpr, -9 * dpr, -6 * dpr, -17 * dpr, 0, -17 * dpr); g.bezierCurveTo(6 * dpr, -17 * dpr, 7 * dpr, -9 * dpr, 0, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -11.5 * dpr, 2.4 * dpr, 0, TAU); g.fill();
    g.restore();
  }

  function placeLabels(g, labels, dpr) {
    const pad = 4 * dpr, padL = pad, padR = cv.width - pad, padT = pad, padB = cv.height - pad;
    const overlaps = (a, b) => Math.abs(a.tx - b.tx) < (a.w + b.w) / 2 + 4 && Math.abs(a.ty - b.ty) < (a.h + b.h) / 2 + 3;
    const inPad = (c) => c.tx - c.w / 2 > padL && c.tx + c.w / 2 < padR && c.ty - c.h / 2 > padT && c.ty + c.h / 2 < padB;
    const dirsFor = (kind) => kind === 'gas' ? [[1, -1], [1, 1], [1, 0], [0, 1], [-1, 1], [-1, -1], [0, -1], [-1, 0]] : kind === 'peer' ? [[-1, -1], [1, -1], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1]] : [[0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1], [1, 0], [-1, 0]];
    const placed = [];
    labels.sort((a, b) => (a.kind === 'peer') - (b.kind === 'peer') || (a.kind === 'gas') - (b.kind === 'gas'));
    for (const lb of labels) {
      let best = null;
      for (let r = 1; r <= 8 && !best; r++) for (const [dx, dy] of dirsFor(lb.kind)) { const c = { tx: lb.px + dx * 10 * dpr * r, ty: lb.pz + dy * 11 * dpr * r, w: lb.w, h: lb.h }; if (inPad(c) && !placed.some(p => overlaps(c, p))) { best = c; break; } }
      if (!best) { lb.skip = true; continue; }
      lb.tx = best.tx; lb.ty = best.ty; placed.push(lb);
      if (Math.hypot(lb.tx - lb.px, lb.ty - lb.pz) > 8 * dpr) { g.strokeStyle = '#fff5'; g.lineWidth = dpr; g.beginPath(); g.moveTo(lb.px, lb.pz); g.lineTo(lb.tx, lb.ty); g.stroke(); }
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const lb of labels) { if (lb.skip) continue; g.fillStyle = lb.fill; g.strokeStyle = '#000c'; g.lineWidth = 3 * dpr; g.strokeText(lb.name, lb.tx, lb.ty); g.fillText(lb.name, lb.tx, lb.ty); }
  }

  function remainingPts() {
    if (!wp) return [];
    const me = getMe && getMe(); const a = wp.along || 0;
    if (!me || a <= 0) return wp.pts;
    const C = wp.cum; let i = 1; while (i < wp.pts.length - 1 && C[i] <= a) i++;
    const p = at(a);
    return [{ x: p.x, z: p.z }, ...wp.pts.slice(i)];
  }

  function showTip(t) { tipEl.hidden = false; tipEl.textContent = t; tipT = 2.4; }

  function openMap() {
    open = true; root.classList.add('on');
    try { document.body.classList.add('wmap'); } catch (e) { /* */ }
    sizeCanvas();
    const me = getMe && getMe();
    V.follow = true; V.s = clampS(Math.min(cv.width, cv.height) / 640); if (me) { V.x = me.x; V.z = me.z; }
    draw();
  }
  function closeMap() { open = false; root.classList.remove('on'); try { document.body.classList.remove('wmap'); } catch (e) { /* */ } }

  root.querySelector('.close').addEventListener('click', ev => { ev.stopPropagation(); closeMap(); });
  clearBtn.addEventListener('click', ev => { ev.stopPropagation(); setWp(null); draw(); toast('GPS stopped'); });
  homeBtn.addEventListener('click', ev => { ev.stopPropagation(); const h = myHome(); if (!h) return; setWp({ x: h.x, z: h.z, name: 'My safehouse' }); draw(); if (wp) showTip('🏠 My safehouse · ' + fmtDist(wp.len)); toast('GPS to your safehouse'); });
  root.querySelector('.wmbar').addEventListener('pointerdown', ev => ev.stopPropagation());
  const zoomBy = (k, cx, cy) => { const before = cx != null ? toWorld(cx, cy) : null; V.s = clampS(V.s * k); if (before) { const after = toWorld(cx, cy); V.x += before.x - after.x; V.z += before.z - after.z; V.follow = false; } draw(); };
  const zb = root.querySelector('.wmzoom');
  zb.addEventListener('pointerdown', ev => ev.stopPropagation());
  zb.querySelector('.zi').addEventListener('click', ev => { ev.stopPropagation(); zoomBy(1.6); });
  zb.querySelector('.zo').addEventListener('click', ev => { ev.stopPropagation(); zoomBy(1 / 1.6); });
  zb.querySelector('.me').addEventListener('click', ev => { ev.stopPropagation(); V.follow = true; if (V.s < sFit() * 3) V.s = clampS(Math.min(cv.width, cv.height) / 640); draw(); });
  zb.querySelector('.all').addEventListener('click', ev => { ev.stopPropagation(); V.follow = false; V.x = 0; V.z = 0; V.s = sFit(); draw(); });

  const pick = (cx, cy) => {
    const p = toWorld(cx, cy);
    const dpr = dprOf();
    let place = null, bd = 26 * dpr;
    for (const q of allPlaces()) { const d = Math.hypot(X(q.x) - cx, Z(q.z) - cy); if (d < bd) { bd = d; place = q; } }
    try { for (const h of ((getHomes && getHomes()) || [])) { if (!h.mine) continue; const d = Math.hypot(X(h.x) - cx, Z(h.z) - cy); if (d < bd + 6 * dpr) { bd = d; place = { id: 'safehouse', name: h.name, x: h.x, z: h.z }; } } } catch (e) { /* homes */ }
    try { for (const m of ((getStory && getStory()) || [])) { const d = Math.hypot(X(m.x) - cx, Z(m.z) - cy); if (d < bd + 8 * dpr) { bd = d; place = { id: 'story-' + m.id, name: m.giver + ' · ' + m.name, x: m.x, z: m.z, story: m }; } } } catch (e) { /* story */ }
    if (place && place.story) { setWp(place); draw(); showTip('Talk to ' + place.name + (place.story.done ? ' ✓' : '') + (place.story.busy ? ' · busy right now' : '') + ' · ' + fmtDist(wp.len)); toast('GPS to ' + place.name); return; }
    if (place) { setWp(place); draw(); showTip((place.gas ? 'Gas · ' : '') + place.name + ' · ' + fmtDist(wp.len)); toast((place.gas ? 'GPS to gas: ' : 'GPS to ') + place.name); return; }
    if (!landAt(p.x, p.z)) { showTip('That is water — pick a spot on land'); return; }
    setWp({ x: p.x, z: p.z, name: 'Dropped pin' }); draw(); showTip('Dropped pin · ' + fmtDist(wp.len)); toast('GPS route set');
  };
  // pointers: tap = pick, drag = pan, two fingers = pinch zoom
  const ptrs = new Map(); let moved = 0, pinch0 = 0, s0 = 1;
  const local = (ev) => { const r = cv.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * cv.width, ((ev.clientY - r.top) / r.height) * cv.height]; };
  cv.addEventListener('pointerdown', ev => { ev.stopPropagation(); ev.preventDefault(); try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* */ } ptrs.set(ev.pointerId, local(ev)); if (ptrs.size === 1) moved = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; s0 = V.s; moved = 99; } }, { passive: false });
  cv.addEventListener('pointermove', ev => {
    if (!ptrs.has(ev.pointerId)) return; ev.preventDefault();
    const prev = ptrs.get(ev.pointerId), cur = local(ev); ptrs.set(ev.pointerId, cur);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; const before = toWorld(cx, cy); V.s = clampS(s0 * d / pinch0); const after = toWorld(cx, cy); V.x += before.x - after.x; V.z += before.z - after.z; V.follow = false; draw(); return; }
    const dx = cur[0] - prev[0], dy = cur[1] - prev[1]; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 10 * dprOf()) { V.follow = false; V.x -= dx / V.s; V.z -= dy / V.s; draw(); }
  }, { passive: false });
  const up = ev => { if (!ptrs.has(ev.pointerId)) return; const p = ptrs.get(ev.pointerId); ptrs.delete(ev.pointerId); if (ptrs.size === 0 && moved <= 10 * dprOf()) pick(p[0], p[1]); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', ev => ptrs.delete(ev.pointerId));
  cv.addEventListener('wheel', ev => { ev.preventDefault(); const [cx, cy] = local(ev); zoomBy(ev.deltaY < 0 ? 1.25 : 1 / 1.25, cx, cy); }, { passive: false });

  const onKey = ev => { if (!open) return; if (ev.key === 'Escape' || ev.key === 'Backspace') { ev.preventDefault(); closeMap(); } };
  addEventListener('keydown', onKey);

  // Tap the town minimap to open. Do not change the story #mini default.
  const mini = document.getElementById('mini');
  const onMini = ev => { if (!document.body.classList.contains('mptown') && !document.getElementById('mpt')) return; ev.stopPropagation(); ev.preventDefault(); if (open) closeMap(); else openMap(); };
  if (mini) { mini.addEventListener('pointerdown', onMini, { passive: false }); mini.style.pointerEvents = 'auto'; mini.style.cursor = 'pointer'; }

  /** minimap overlay (rotated minimap frame): the remaining GPS route + destination pin */
  function drawMiniOverlay(g, MX, MZ) {
    if (!wp || !wp.pts) return;
    const pts = remainingPts();
    if (pts.length > 1) {
      g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
      for (const [col, w] of [['#0b3a46', 6], ['#22d3ee', 3.4]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(MX(p.x), MZ(p.z)) : g.moveTo(MX(p.x), MZ(p.z)))); g.stroke(); }
      g.restore();
    }
    g.fillStyle = '#f43f5e'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(MX(wp.x), MZ(wp.z), 4.5, 0, TAU); g.fill(); g.stroke();
  }

  // ---------- live navigation (every frame) ----------
  let navT = 0;
  function updateNav(dt, force) {
    const me = getMe && getMe(); if (!wp || !me) return;
    navT += dt; if (!force && navT < .1) return; navT = 0;
    const Q = wp.pts; let best = 1e15, bi = 0, bt = 0;
    for (let i = 0; i < Q.length - 1; i++) { const a = Q[i], b = Q[i + 1]; const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((me.x - a.x) * dx + (me.z - a.z) * dz) / L2)); const d = Math.hypot(me.x - a.x - dx * t, me.z - a.z - dz * t); if (d < best) { best = d; bi = i; bt = t; } }
    const along = wp.cum[bi] + bt * ((wp.cum[bi + 1] || wp.cum[bi]) - wp.cum[bi]);
    const toGoal = Math.hypot(wp.x - me.x, wp.z - me.z);
    const left = Math.max(0, wp.len - along); wp.along = along; wp.remain = Math.max(left, Math.min(toGoal, left + best));
    if (toGoal < 10 || (left < 6 && best < 14)) { const name = wp.name; setWp(null); chime(); toast('🎉 You arrived at ' + name, 2.6); return; }
    const driving = !!(me.drv || me.ride);
    if (best > (driving ? 18 : 12)) wp.off += .1; else wp.off = 0;
    if (wp.off > 1.2 && performance.now() - wp.lastRe > 2500) { const keep = { x: wp.x, z: wp.z, name: wp.name, gas: wp.gas }; setWp(keep, true); if (wp) { wp.lastRe = performance.now(); toast('🧭 Rerouting…', 1.2); } return; }
    // turn-by-turn pill
    const next = wp.man.find(m => m.at > along + 2);
    let txt, icon = '⬆', rot = 0, turn = false;
    if (next && next.at - along < 300) { const d = next.at - along; icon = next.dir === 'left' ? '⬅' : '➡'; turn = true; txt = `Turn ${next.dir} ${d < 20 ? 'now' : 'in ' + fmtDist(d)}`; }
    else {
      const look = Q[Math.min(Q.length - 1, bi + 1)]; let a = Math.atan2(look.x - me.x, look.z - me.z) - headingOf(me); a = Math.atan2(Math.sin(a), Math.cos(a));
      rot = -a * 180 / Math.PI; txt = next ? 'Continue ' + fmtDist(next.at - along) : (best > 14 ? 'Head to the route' : 'Go ' + fmtDist(left));
    }
    chipI.textContent = icon; chipI.classList.toggle('turn', turn); chipI.style.transform = `rotate(${rot.toFixed(0)}deg)`;
    chipS.innerHTML = `${(wp.gas ? '⛽ ' : '') + escapeHtml(wp.name)} · ${txt} <small>· ${fmtDist(wp.remain)}</small>`;
    window.__atqNav = { hint: txt, left: Math.round(wp.remain), off: Math.round(best), pts: Q.length, man: wp.man.length, onRoad: wp.onRoad };
  }
  const escapeHtml = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function tickWp(dt = 1 / 60) {
    const me = getMe && getMe();
    if (wp && me) { updateNav(dt); chevrons(); if (G3.beacon && G3.beacon.visible) G3.beacon.rotation.y += dt; ribM.opacity = .42 + Math.sin(performance.now() / 260) * .1; }
    chip.classList.toggle('on', !!(wp && me && !open));
    const wpE = document.getElementById('wp');
    if (wpE) {
      const cam = getCam && getCam();
      if (wp && me && cam && !open) {
        wpE.style.display = '';
        try {
          const vec = new THREE.Vector3(wp.x, groundY(wp.x, wp.z) + 1.2, wp.z);
          // project in camera space so a far-away target (past the camera's far plane) still shows ahead, not flipped to the bottom
          vec.applyMatrix4(cam.matrixWorldInverse); const behind = vec.z > -.1;
          const L = vec.length(); if (L > 60) vec.multiplyScalar(60 / L);
          if (behind) vec.z = Math.min(vec.z, -.1) - .5;
          vec.applyMatrix4(cam.projectionMatrix);
          let x = (vec.x * .5 + .5) * innerWidth, y = (-vec.y * .5 + .5) * innerHeight;
          if (behind) { y = innerHeight - 40; }
          [x, y] = clampHudMarker(x, y, 32, 28, 10);
          wpE.style.left = x + 'px'; wpE.style.top = y + 'px';
          const dEl = wpE.querySelector('.d'); if (dEl) dEl.textContent = fmtDist(wp.remain);
          const aEl = wpE.querySelector('.arr'); if (aEl) aEl.textContent = behind ? '▼' : (wp.remain < 3 ? '◆' : '▲');
        } catch (e) { wpE.style.display = 'none'; }
      } else { wpE.style.display = 'none'; }
    }
    if (tipT > 0) { tipT -= dt; if (tipT <= 0) tipEl.hidden = true; }
    if (open) { drawAcc += dt; if (drawAcc >= 1 / 30) { drawAcc = 0; draw(); } }
  }

  function destroy() {
    closeMap(); setWp(null);
    try { if (G3.chev) { G3.chev.parent && G3.chev.parent.remove(G3.chev); G3.chev.geometry.dispose(); } if (G3.beacon && G3.beacon.parent) G3.beacon.parent.remove(G3.beacon); } catch (e) { /* */ }
    removeEventListener('keydown', onKey);
    if (mini) mini.removeEventListener('pointerdown', onMini);
    root.remove();
    if (chip && chip.parentNode) chip.remove();
  }

  return {
    open: openMap, close: closeMap, toggle: () => { if (open) closeMap(); else openMap(); },
    isOpen: () => open, getWaypoint: () => wp, setWaypoint: (p) => setWp(p), clearWaypoint: () => setWp(null),
    drawMiniOverlay, tick: tickWp, destroy, places: allPlaces, stations: () => GAS_STATIONS.slice(),
    roads: () => { ensureRoads(); return roads; }, graph: () => ensureRoads(), view: (x, z, s) => { V.follow = x == null; if (x != null) { V.x = x; V.z = z; } if (s != null) V.s = s; if (open) draw(); },
  };
}
