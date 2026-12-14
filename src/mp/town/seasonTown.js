// Seasonal town decorations + falling particles for the multiplayer town (and any scene). Lone Keem Studios.
//   const S = applySeasonToScene(scene, season, { quality, W, center })   ->   { dispose(), group, stats }
//     scene    THREE.Scene (or Group) to decorate
//     season   an event record from getActiveSeason() (src/game/seasons.js); nothing is built when season.active is false
//     quality  'auto' | 'low' | 'high' | resolveQuality().Q   (low = about a third of the particles / decorations)
//     W        the town world object (optional but needed for pole decorations / collision-aware placement): uses W.col.hit, W.lampPos, W.grass tints
//     center   {x,z} the hub to decorate around (default the town spawn)
// Memory rules: shared merged geometries + 3 shared materials, one InstancedMesh per model, ONE Points (<= 340 particles, animated in the vertex
// shader, so no per-frame JS), NO lights (bulbs are emissive MeshBasicMaterial), nothing is added or removed after the call. dispose() frees everything and
// restores the grass tint it changed. Safe to call dispose() twice.
import * as THREE from 'three';
import { seasonBudget } from '../../game/seasons.js';
import * as G from '../../game/seasonGeo.js';
import { CFG, ROAD_HALF, SPAWN } from './map.js';

const PARTICLE = {
  // kind id, size (px at 1 m), fall speed (m/s, negative = rises), sway, box (w,h) around the camera
  snow: { id: 0, size: 5.5, vy: 1.3, sway: .8 }, confetti: { id: 1, size: 7, vy: 1.6, sway: 1.2 }, hearts: { id: 2, size: 12, vy: -.7, sway: .6 }, petals: { id: 3, size: 8, vy: .9, sway: 1.6 },
  sparkle: { id: 4, size: 9, vy: -.05, sway: .3 }, fireflies: { id: 5, size: 8, vy: -.05, sway: .5 }, bats: { id: 6, size: 30, vy: 0, sway: 2.2 }, leaves: { id: 7, size: 11, vy: 1.1, sway: 1.8 },
};
const VERT = `
precision highp float;
uniform float uTime; uniform vec3 uCam; uniform float uScale; uniform float uSize; uniform float uVy; uniform float uSway; uniform vec3 uBox; uniform float uKind;
attribute vec4 aRnd; attribute vec3 aCol; varying vec3 vCol; varying float vA; varying float vSeed; varying float vRot;
void main(){
  vec3 b = position + vec3(sin(uTime*.3+aRnd.x*6.28)*uSway*.02, -uTime*uVy/uBox.y*(.7+aRnd.y*.6), cos(uTime*.27+aRnd.z*6.28)*uSway*.02);
  if (uKind > 5.5 && uKind < 6.5) { b = position + vec3(uTime*.012*(aRnd.y*2.-1.), sin(uTime*.4+aRnd.x*6.28)*.02, uTime*.01*(aRnd.z*2.-1.)); }
  vec3 f = fract(b) - .5;
  vec3 wp = uCam + f * uBox; if (uKind > 5.5 && uKind < 6.5) wp.y = uCam.y + 2.0 + f.y * 5.0 + sin(uTime*1.6+aRnd.w*9.0)*.4;
  if (uKind > 4.5 && uKind < 5.5) wp.y = uCam.y - 1.2 + (f.y + .5) * 4.0;
  vec4 mv = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mv;
  float d = max(.5, -mv.z); gl_PointSize = clamp(uSize * uScale * (.55 + aRnd.w*.9) / d, 1.0, 46.0);
  float edge = smoothstep(.5, .35, abs(f.x)) * smoothstep(.5, .35, abs(f.z)) * smoothstep(.5, .4, abs(f.y));
  vA = edge * smoothstep(1.2, 3.0, d) * (1.0 - smoothstep(24.0, 30.0, d)); vCol = aCol; vSeed = aRnd.w; vRot = aRnd.x*6.28 + uTime*(aRnd.y-.5)*3.0;
}`;
const FRAG = `
precision highp float; uniform float uKind; uniform float uTime; varying vec3 vCol; varying float vA; varying float vSeed; varying float vRot;
void main(){
  vec2 p = gl_PointCoord - .5; float a = 0.; vec3 c = vCol;
  float cs = cos(vRot), sn = sin(vRot); vec2 q = vec2(cs*p.x - sn*p.y, sn*p.x + cs*p.y);
  if (uKind < .5) { a = smoothstep(.5, .15, length(p)); }
  else if (uKind < 1.5) { a = step(abs(q.x), .42) * step(abs(q.y), .2); }
  else if (uKind < 2.5) { vec2 h = vec2(p.x*2.1, -p.y*2.1 + .25); float d = pow(h.x*h.x + h.y*h.y - .5, 3.) - h.x*h.x*h.y*h.y*h.y; a = 1. - smoothstep(-.02, .06, d*3.); }
  else if (uKind < 3.5 || uKind > 6.5) { float e = (q.x*q.x)/(.2) + (q.y*q.y)/(.05); a = 1. - smoothstep(.6, 1., e); if (uKind > 6.5) c *= .8 + .3*step(0., q.x); }
  else if (uKind < 4.5) { vec2 s = abs(p); float k = min(s.x, s.y)*6. + max(s.x, s.y)*.9; a = (1. - smoothstep(.1, .5, k*.7)) * (.5 + .5*sin(uTime*4. + vSeed*30.)); c = mix(c, vec3(1.), .5); }
  else if (uKind < 5.5) { a = smoothstep(.5, 0., length(p)) * (.2 + .8*(.5+.5*sin(uTime*2. + vSeed*40.))); }
  else { vec2 w = vec2(abs(q.x), q.y); float flap = sin(uTime*13. + vSeed*30.)*.12; float body = 1. - smoothstep(.04, .09, length(vec2(q.x*1.6, q.y))); float wing = (1. - smoothstep(.0, .06, w.y - (.12 - w.x*.5 + flap) )) * step(.06, w.x) * step(w.x, .46) * step(-.1 + w.x*.15, w.y + .02); a = max(body, wing*.95); c = vec3(.05,.03,.08); }
  if (a < .02) discard; gl_FragColor = vec4(c, a * vA * (uKind < .5 ? .9 : 1.));
}`;

function particles(S, B, parts, scaleRef) {
  const kind = PARTICLE[S.fx]; if (!kind) return null;
  const n = S.fx === 'bats' ? Math.round(B.townFx / 14) : S.fx === 'fireflies' || S.fx === 'sparkle' ? Math.round(B.townFx * .6) : B.townFx; const R = G.rng(77 + n);
  const pos = new Float32Array(n * 3), rnd = new Float32Array(n * 4), col = new Float32Array(n * 3); const c = new THREE.Color();
  for (let i = 0; i < n; i++) { pos[i * 3] = R(); pos[i * 3 + 1] = R(); pos[i * 3 + 2] = R(); for (let k = 0; k < 4; k++) rnd[i * 4 + k] = R(); c.set(S.fx === 'snow' ? '#ffffff' : S.pal[(R() * S.pal.length) | 0]); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4)); geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  const box = S.fx === 'bats' ? new THREE.Vector3(70, 14, 70) : new THREE.Vector3(34, 20, 34);
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uScale: { value: 300 }, uSize: { value: kind.size }, uVy: { value: kind.vy }, uSway: { value: kind.sway * 10 }, uBox: { value: box }, uKind: { value: kind.id } } });
  const pts = new THREE.Points(geo, mat); pts.name = 'season-fx'; pts.frustumCulled = false; pts.renderOrder = 9;
  const t0 = performance.now();
  pts.onBeforeRender = (renderer, _scene, camera) => { const u = mat.uniforms; u.uTime.value = (performance.now() - t0) / 1000; u.uCam.value.setFromMatrixPosition(camera.matrixWorld); const h = renderer.domElement ? renderer.domElement.height : 600; u.uScale.value = h * .5 / Math.tan((camera.fov || 58) * Math.PI / 360) * (renderer.getPixelRatio ? 1 : 1) / 60; };
  parts.geos.push(geo); parts.mats.push(mat); return pts;
}

/** fraction of the day the ground is tinted, per theme: [r, g, b] multipliers on the grass albedo */
const GROUND = { winter: [2.5, 2.7, 3.2], fall: [1.55, .95, .5], halloween: [.72, .62, .78], summer: [1.18, 1.1, .8], spring: [1.0, 1.22, .98], valentine: [1.08, .98, 1.0] };

export function applySeasonToScene(scene, season, opts = {}) {
  const none = { dispose() {}, group: null, stats: { draws: 0, instances: 0, triangles: 0, particles: 0 }, season: season || null };
  if (!scene || !season || !season.active) return none;
  const B = seasonBudget(opts.quality || 'high'), W = opts.W || null, col = W && W.col, hub = opts.center || { x: SPAWN.x, z: SPAWN.z };
  const group = new THREE.Group(); group.name = 'season-' + season.id; const parts = { geos: [], mats: [], restore: [] }; const meshes = [];
  const mSolid = new THREE.MeshLambertMaterial({ vertexColors: true }), mGlow = new THREE.MeshBasicMaterial({ vertexColors: true }), mBulb = new THREE.MeshBasicMaterial({ color: 0xffffff }); parts.mats.push(mSolid, mGlow, mBulb);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  const mat4 = (x, y, z, ry = 0, s = 1, sy = s) => _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, ry), _s.set(s, sy, s)).clone();
  const inst = (geo, mat, list, name, colors) => { if (!list.length) return null; addCols(geo, list, name); parts.geos.push(geo); const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = name; for (let i = 0; i < list.length; i++) { im.setMatrixAt(i, list[i]); if (colors) im.setColorAt(i, colors[i]); } im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; group.add(im); meshes.push(im); return im; };
  const R = G.rng(1225 + season.id.length * 31), theme = season.theme;
  const onRoad = (x, z, pad = 1) => CFG.ZR.some(zr => Math.abs(z - zr) < ROAD_HALF + pad) || CFG.XR.some(xr => Math.abs(x - xr) < ROAD_HALF + pad);
  const doors = (W && W.doors) || [];
  const keepOut = (x, z, r) => Math.hypot(x - SPAWN.x, z - SPAWN.z) < 3.5 + r || Math.hypot(x - hub.x, z - hub.z) < 3.0 + r || doors.some(d => Math.hypot(x - d.x, z - d.z) < 2.8 + r);
  const free = (x, z, r) => !onRoad(x, z, r + .6) && !keepOut(x, z, r) && !(col && col.hit(x, z, r + .3));
  // ---- solid decorations get a town collider (col.add, tag 'season'), switched off again in dispose. Flat floor bits (leaf piles, snow mounds, flower patches) and
  //      particles / string lights / pole-hung wreaths need none. Low things (<= 1.05 m) get h = top so players can jump / climb onto them, never walk through. ----
  const cols = [], NOCOL = new Set(['season-bulbs', 'season-pole-attach', 'season-leaves', 'season-mound', 'season-flowers']);
  const solid = name => !(NOCOL.has(name) || /-glow$|-face$/.test(name));
  const addCols = (geo, list, name) => {
    if (!col || !solid(name)) return; if (/pole-base/.test(name) && theme !== 'halloween' && theme !== 'valentine' && theme !== 'summer') return; // flat bits at the pole feet
    if (!geo.boundingBox) geo.computeBoundingBox(); const bb = geo.boundingBox;
    for (const m of list) { const el = m.elements, sx = Math.hypot(el[0], el[1], el[2]), sy = Math.hypot(el[4], el[5], el[6]), sz = Math.hypot(el[8], el[9], el[10]); const x = el[12], z = el[14];
      const rx = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)) * sx, rz = Math.max(Math.abs(bb.min.z), Math.abs(bb.max.z)) * sz, top = Math.max(.3, bb.max.y * sy);
      let hx = rx, hz = rz; if (Math.abs(el[2]) > 1e-4 || Math.abs(el[8]) > 1e-4) { const r2 = Math.max(rx, rz); hx = hz = r2; }
      hx = Math.max(.12, hx * .9); hz = Math.max(.12, hz * .9);
      if (keepOut(x, z, Math.max(hx, hz))) continue;
      cols.push(col.add(x - hx, x + hx, z - hz, z + hz, 'season', true, top <= 1.05 ? top : undefined)); } };
  const hubs = [{ x: hub.x + 20, z: hub.z, r: 24 }, { x: hub.x - 4, z: hub.z, r: 16 }, { x: 0, z: 55, r: 14 }, { x: 0, z: 0, r: 22 }];
  const spot = (r, tries = 40) => { for (let t = 0; t < tries; t++) { const rr0 = R(); const h = hubs[rr0 < .5 ? 0 : rr0 < .72 ? 1 : rr0 < .86 ? 2 : 3], a = R() * 6.283, d = Math.sqrt(R()) * h.r, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; if (free(x, z, r)) return [x, z]; } return null; };
  const scatter = (n, r, fn) => { const k = Math.max(1, Math.round(n * B.scatter)); const out = []; for (let i = 0; i < k; i++) { const s = spot(r); if (s) out.push(fn(s[0], s[1], i)); } return out; };
  const draws = [];

  // ---- lamp poles: bulbs spiralling up the pole + along the arm, one attachment, one base piece ----
  const lamps = (W && W.lampPos ? W.lampPos.slice() : []).map(l => { const ax = l[3], s = l[2], ox = ax === 'x' ? s : 0, oz = ax === 'z' ? s : 0; return { px: l[0] + ox * 1.75, pz: l[1] + oz * 1.75, hx: l[0], hz: l[1], ax, ox, oz }; });
  lamps.sort((a, b) => Math.hypot(a.px - hub.x, a.pz - hub.z) - Math.hypot(b.px - hub.x, b.pz - hub.z)); lamps.length = Math.min(lamps.length, B.lamps);
  const BULB = { winter: season.id === 'winter' ? ['#e8f3ff', '#bfe3ff'] : null }; const pal = BULB.winter || season.pal; const bulbM = [], bulbC = [], tmp = new THREE.Color(); let bi = 0;
  const addBulb = (x, y, z) => { bulbM.push(mat4(x, y, z, 0, 1)); bulbC.push(tmp.clone().set(pal[(bi++) % pal.length])); };
  for (const L of lamps) {
    for (let i = 0; i < 9; i++) { const a = i * 2.2, y = 1.0 + i * .55; addBulb(L.px + Math.cos(a) * .17, y, L.pz + Math.sin(a) * .17); }
    for (let i = 1; i <= 5; i++) { const k = i / 6, x = L.px + (L.hx - L.px) * k, z = L.pz + (L.hz - L.pz) * k; addBulb(x, 6.2 - Math.sin(k * Math.PI) * .22 + .05, z); }
  }
  inst(G.bulbGeo(.13), mBulb, bulbM, 'season-bulbs', bulbC);
  const attach = { winter: season.id === 'christmas' ? () => G.wreath() : null, fall: () => G.autumnWreath(), spring: () => G.wreath('#5da85a', '#ffb3d1'), valentine: () => G.heartGeo(.62, .12, '#ff4d79') }[theme];
  if (attach && lamps.length) { const g = attach(), list = []; for (const L of lamps) { const roadYaw = L.ax === 'z' ? Math.PI / 2 : 0; list.push(mat4(L.px - L.ox * .42, 3.5, L.pz - L.oz * .42, roadYaw, 1)); } inst(g, theme === 'valentine' ? mGlow : mSolid, list, 'season-pole-attach'); }
  const baseG = { winter: () => G.snowMound(.55), halloween: () => G.pumpkin('#e8731a', .5, 5), fall: () => G.leafPile(.8), spring: () => G.flowerPatch('#ffb3d1', .8), valentine: () => G.roseBush(.6), summer: () => G.sunflower(.8) }[theme];
  if (baseG && lamps.length) { const list = []; for (const L of lamps) list.push(mat4(L.px + (L.oz ? .55 : .1) * (R() < .5 ? 1 : -1), 0, L.pz + (L.ox ? .55 : .1) * (R() < .5 ? 1 : -1), R() * 6.28, 1)); inst(baseG(), mSolid, list, 'season-pole-base'); }

  // ---- scattered scenery around the spawn / park / town centre ----
  const solidSet = (geo, list, name) => inst(geo, mSolid, list, name);
  const items = {
    christmas() { const t = (n, h) => scatter(n, 1.6, (x, z) => mat4(x, 0, z, R() * 6.28, 1)); const big = spot(3.4, 200) || [hub.x + 8, hub.z - 6];
      const tg = G.xmasTree(3.6), gg = G.treeGlow(3.6); solidSet(tg, [mat4(big[0], 0, big[1], 0, 1)], 'season-tree-big'); inst(gg, mGlow, [mat4(big[0], 0, big[1], 0, 1)], 'season-tree-big-glow');
      const small = scatter(6, 1.3, (x, z) => mat4(x, 0, z, R() * 6.28, 1)); if (small.length) { solidSet(G.xmasTree(1.8), small, 'season-tree-s'); inst(G.treeGlow(1.8), mGlow, small, 'season-tree-s-glow'); }
      for (const [a, b] of [['#d32f2f', '#ffd54a'], ['#1f8a4c', '#d32f2f'], ['#2f6fe0', '#e8eef5']]) solidSet(G.giftBox(a, b, 1), scatter(6, .7, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .7)), 'season-gift');
      solidSet(G.snowman(1), scatter(7, 1, (x, z) => mat4(x, 0, z, R() * 6.28, .9 + R() * .4)), 'season-snowman'); solidSet(G.candyCane(1.5), scatter(14, .4, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-cane'); },
    newyear() { const big = spot(3.4, 200) || [hub.x + 8, hub.z - 6]; solidSet(G.xmasTree(3.6, true), [mat4(big[0], 0, big[1], 0, 1)], 'season-tree-big'); inst(G.treeGlow(3.6), mGlow, [mat4(big[0], 0, big[1], 0, 1)], 'season-tree-big-glow');
      for (const [a, b] of [['#ffd54a', '#ffffff'], ['#cfd8e3', '#ffd54a']]) solidSet(G.giftBox(a, b, 1), scatter(6, .7, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .7)), 'season-gift'); solidSet(G.snowMound(1), scatter(12, .8, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .8)), 'season-mound'); },
    winter() { solidSet(G.snowman(1), scatter(9, 1, (x, z) => mat4(x, 0, z, R() * 6.28, .9 + R() * .4)), 'season-snowman'); solidSet(G.snowMound(1), scatter(26, .8, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * 1.0)), 'season-mound'); },
    valentine() { const cs = ['#ff4d79', '#ff9ec0', '#d81b60', '#ffffff']; for (let i = 0; i < 3; i++) inst(G.heartBalloon(cs[i], 1.2), mSolid, scatter(5, .5, (x, z) => mat4(x, 0, z, R() * 6.28, .9 + R() * .4)), 'season-balloon');
      solidSet(G.roseBush(1), scatter(12, .9, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .5)), 'season-rose'); solidSet(G.giftBox('#ff7aa8', '#ffffff', 1), scatter(8, .7, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .5)), 'season-gift'); },
    easter() { const cp = [['#c9a7ff', '#ffe36e'], ['#ffb3d1', '#9be7a8'], ['#7fd3ff', '#fff3a0'], ['#ff9e7a', '#ffffff']]; for (const [a, b] of cp) solidSet(G.egg(a, b, 1.1), scatter(6, .4, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .9)), 'season-egg');
      for (const c of ['#ffb3d1', '#c9a7ff', '#ffffff']) solidSet(G.flowerPatch(c, 1.2), scatter(8, .7, (x, z) => mat4(x, 0, z, R() * 6.28, .9 + R() * .6)), 'season-flowers'); },
    july4() { solidSet(G.flagPole(), scatter(8, .5, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-flag'); solidSet(G.beachBall(.32), scatter(6, .4, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-ball'); solidSet(G.cooler(1), scatter(4, .6, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-cooler'); },
    summer() { solidSet(G.umbrella(1), scatter(6, 1.1, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-umbrella'); solidSet(G.beachBall(.32), scatter(6, .4, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-ball'); solidSet(G.sunflower(1), scatter(18, .4, (x, z) => mat4(x, 0, z, R() * 6.28, .9 + R() * .5)), 'season-sunflower'); solidSet(G.cooler(1), scatter(3, .6, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-cooler'); },
    halloween() { const pk = scatter(14, .6, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .9)); solidSet(G.pumpkin('#e8731a', .7, 3), pk, 'season-pumpkin');
      const jk = scatter(10, .6, (x, z) => mat4(x, 0, z, R() * 6.28, .9 + R() * .6)); solidSet(G.pumpkin('#f08a24', .7, 4), jk, 'season-jack'); inst(G.jackFace(.7), mGlow, jk, 'season-jack-face');
      solidSet(G.tombstone(.8, 1.05, 2), scatter(12, .6, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .5)), 'season-tomb'); solidSet(G.cauldron(1), scatter(3, .6, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-cauldron'); },
    thanksgiving() { for (const c of ['#e8731a', '#f2a22c', '#d9d2b8']) solidSet(G.pumpkin(c, .6, 5), scatter(5, .6, (x, z) => mat4(x, 0, z, R() * 6.28, .8 + R() * .8)), 'season-pumpkin'); solidSet(G.hayBale(1), scatter(8, 1, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-hay'); solidSet(G.cornStalk(1), scatter(14, .4, (x, z) => mat4(x, 0, z, R() * 6.28, .9 + R() * .4)), 'season-corn'); solidSet(G.leafPile(1.3), scatter(18, .8, (x, z) => mat4(x, 0, z, R() * 6.28, 1)), 'season-leaves'); },
  };
  try { (items[season.id] || (() => {}))(); } catch (e) { console.warn('[seasons] scenery', e && e.message); }
  scene.add(group);

  // ---- falling particles (one Points) ----
  try { const pts = particles(season, B, parts); if (pts) { group.add(pts); meshes.push(pts); } } catch (e) { console.warn('[seasons] particles', e && e.message); }

  // ---- snow / season ground tint: multiply the shared procedural-grass tint uniform (restored on dispose) + the grass blades ----
  try {
    const k = GROUND[theme]; if (k && W && W._grassMats) for (const m of Object.values(W._grassMats)) { const u = m.userData && m.userData.grass && m.userData.grass.uGTint; if (!u) continue; const was = u.value.clone(); u.value.setRGB(was.r * k[0], was.g * k[1], was.b * k[2]); parts.restore.push(() => u.value.copy(was)); }
    const bl = k && scene.getObjectByName('grass-blades'); if (bl && bl.material && bl.material.color) { const was = bl.material.color.clone(); bl.material.color.setRGB(was.r * k[0], was.g * k[1], was.b * k[2]); parts.restore.push(() => bl.material.color.copy(was)); }
  } catch (e) { console.warn('[seasons] tint', e && e.message); }

  let tris = 0, instN = 0; for (const m of meshes) { if (!m.isInstancedMesh) continue; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * m.count; instN += m.count; }
  const stats = { draws: meshes.length, instances: instN, triangles: Math.round(tris), particles: meshes.find(m => m.isPoints) ? meshes.find(m => m.isPoints).geometry.attributes.position.count : 0, poles: lamps.length };
  let dead = false;
  function dispose() {
    if (dead) return; dead = true; if (col) for (const c of cols) { try { col.set(c, false); } catch (e) { /* col */ } } cols.length = 0; for (const f of parts.restore) { try { f(); } catch (e) { /* gone */ } } parts.restore.length = 0;
    try { if (group.parent) group.parent.remove(group); } catch (e) { /* gl */ } for (const m of meshes) { try { m.dispose && m.dispose(); m.onBeforeRender = () => {}; } catch (e) { /* gl */ } }
    for (const g of parts.geos) { try { g.dispose(); } catch (e) { /* gl */ } } for (const m of parts.mats) { try { m.dispose(); } catch (e) { /* gl */ } } group.clear();
  }
  return { dispose, group, stats, season };
}
