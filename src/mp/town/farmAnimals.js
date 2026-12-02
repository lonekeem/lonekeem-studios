// AQG-98: cute farm animals for the Keem Family Farm. Smooth round cartoon bodies with big friendly eyes, built from
// spheres/capsules and merged per species; every species is ONE InstancedMesh (≈16 draw calls for ~70 animals).
// Each animal wanders inside its pen (idle / walk / graze), waddles, and reacts to "Pet" with a hop, a heart and a sound.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const paint = (g, c) => { const col = new THREE.Color(c); g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
const S = (r, x, y, z, c, sx = 1, sy = 1, sz = 1, seg = 8) => { seg = Math.min(seg, r * Math.max(sx, sy, sz) < .07 ? 5 : r * Math.max(sx, sy, sz) < .16 ? 7 : 10); const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg * 3 / 4 | 0)); g.scale(sx, sy, sz); g.translate(x, y, z); return paint(g, c); };
const Cy = (r0, r1, h, x, y, z, c, rx = 0, rz = 0, seg = 8) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); return paint(g, c); };
const Co = (r, h, x, y, z, c, rx = 0, rz = 0, seg = 8) => { const g = new THREE.ConeGeometry(r, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); return paint(g, c); };
// big friendly eyes looking forward (+z): white, dark pupil, sparkle
function eyes(P, x, y, z, r, sep, pupil = '#1b1410') { for (const s of [-1, 1]) { P.push(S(r, s * sep, y, z, '#ffffff', 1, 1.08, .8)); P.push(S(r * .62, s * sep, y - r * .05, z + r * .5, pupil, 1, 1.1, .6)); P.push(S(r * .22, s * sep + r * .22, y + r * .28, z + r * .82, '#ffffff', 1, 1, .5, 6)); } }
const blush = (P, x, y, z, sep, r) => { for (const s of [-1, 1]) P.push(S(r, s * sep, y, z, '#f4a0a8', 1, .6, .35, 8)); };

// generic quadruped: o = { body:[r, sx, sy, sz, y], bodyC, head:[r, y, z], headC, snout, ears, legs:[r, h, dx, dz], legC, hoofC, tail, extra(P) }
function quad(o, baby) {
  const P = []; const hk = baby ? 1.3 : 1; // babies: bigger heads and eyes
  const [br, bsx, bsy, bsz, by] = o.body; P.push(S(br, 0, by, 0, o.bodyC, bsx, bsy, bsz, 14));
  const [lr, lh, ldx, ldz] = o.legs; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { P.push(Cy(lr, lr * .9, lh, sx * ldx, lh / 2, sz * ldz, o.legC)); if (o.hoofC) P.push(Cy(lr * 1.02, lr * 1.05, lh * .16, sx * ldx, lh * .08, sz * ldz, o.hoofC)); }
  const [hr0, hy, hz] = o.head; const hr = hr0 * hk; P.push(S(hr, 0, hy, hz, o.headC, 1, .95, 1.02, 14));
  eyes(P, 0, hy + hr * .22, hz + hr * .78, hr * (baby ? .3 : .26), hr * .42, o.pupil);
  blush(P, 0, hy - hr * .12, hz + hr * .8, hr * .62, hr * .14);
  if (o.extra) o.extra(P, { hr, hy, hz, br, by, bsz, baby });
  return mergeGeometries(P);
}

const SPEC = {
  cow: (baby) => quad({ body: [.62, 1, .86, 1.42, 1.0], bodyC: '#f7f4ee', head: [.4, 1.38, 1.02], headC: '#f7f4ee', legs: [.12, .7, .34, .52], legC: '#f7f4ee', hoofC: '#3a3330',
    extra: (P, q) => { P.push(S(q.hr * .62, 0, q.hy - q.hr * .42, q.hz + q.hr * .62, '#f2b9c0', 1.25, .78, .82)); for (const s of [-1, 1]) { P.push(S(q.hr * .08, s * q.hr * .22, q.hy - q.hr * .38, q.hz + q.hr * 1.08, '#7a4a4a', 1, 1, .5, 6)); P.push(S(q.hr * .3, s * q.hr * 1.05, q.hy + q.hr * .3, q.hz - q.hr * .1, '#f7f4ee', 1.3, .55, .8)); P.push(S(q.hr * .18, s * q.hr * 1.12, q.hy + q.hr * .3, q.hz - q.hr * .02, '#f2b9c0', 1.2, .45, .6)); if (!q.baby) P.push(Co(q.hr * .12, q.hr * .38, s * q.hr * .55, q.hy + q.hr * .95, q.hz - q.hr * .1, '#f2e6c8', 0, -s * .5)); }
      for (const [x, y, z, r] of [[.42, 1.15, .3, .32], [-.38, 1.0, -.4, .38], [.1, 1.45, -.6, .3], [-.3, 1.32, .55, .24]]) P.push(S(r, x * 1.02, y, z, '#2b2624', .5, .9, 1));
      P.push(S(q.hr * .3, -q.hr * .2, q.hy + q.hr * .6, q.hz + q.hr * .3, '#2b2624', 1, .6, .8)); P.push(Cy(.03, .03, .55, 0, q.by + .05, -q.br * q.bsz - .05, '#f7f4ee', .35)); P.push(S(.07, 0, q.by - .25, -q.br * q.bsz - .17, '#2b2624'));
      if (!q.baby) P.push(S(.16, 0, .62, -.15, '#f2b9c0', 1.2, .7, 1)); } }, baby),
  horse: (baby) => quad({ body: [.6, .9, .86, 1.45, 1.25], bodyC: '#9a5a32', head: [.36, 2.05, 1.12], headC: '#9a5a32', legs: [.1, 1.0, .3, .55], legC: '#9a5a32', hoofC: '#2b2420',
    extra: (P, q) => { P.push(Cy(.22, .3, .8, 0, 1.6, .78, '#9a5a32', -.6)); P.push(S(q.hr * .62, 0, q.hy - q.hr * .45, q.hz + q.hr * .55, '#c49a74', 1.05, .85, 1.05)); for (const s of [-1, 1]) { P.push(Co(q.hr * .2, q.hr * .55, s * q.hr * .48, q.hy + q.hr * 1.0, q.hz - q.hr * .25, '#9a5a32', 0, -s * .2)); P.push(S(q.hr * .07, s * q.hr * .22, q.hy - q.hr * .5, q.hz + q.hr * 1.05, '#4a2a1a', 1, 1, .5, 6)); }
      for (let i = 0; i < 6; i++) P.push(S(.12, 0, 1.55 + i * .1, .55 + i * .07 - (i > 3 ? .02 : 0), '#3a2418', .7, 1.1, 1)); P.push(S(.12, 0, q.hy + q.hr * .9, q.hz + q.hr * .2, '#3a2418', .8, .7, 1.1)); P.push(Cy(.1, .04, .8, 0, 1.0, -q.br * q.bsz - .1, '#3a2418', .5)); P.push(S(q.hr * .26, 0, q.hy + q.hr * .35, q.hz + q.hr * .85, '#ffffff', .7, 1.1, .4)); } }, baby),
  goat: (baby) => quad({ body: [.42, .95, .86, 1.3, .78], bodyC: '#f2efe8', head: [.28, 1.18, .62], headC: '#f2efe8', legs: [.07, .55, .22, .34], legC: '#f2efe8', hoofC: '#4a4040',
    extra: (P, q) => { P.push(S(q.hr * .5, 0, q.hy - q.hr * .45, q.hz + q.hr * .55, '#f2d8cc', 1.1, .8, .9)); for (const s of [-1, 1]) { P.push(S(q.hr * .3, s * q.hr * 1.0, q.hy + q.hr * .1, q.hz - q.hr * .1, '#f2efe8', 1.4, .45, .7)); if (!q.baby) P.push(Co(q.hr * .12, q.hr * .7, s * q.hr * .35, q.hy + q.hr * 1.1, q.hz - q.hr * .3, '#b8a888', -.5)); } if (!q.baby) P.push(Co(q.hr * .14, q.hr * .5, 0, q.hy - q.hr * 1.05, q.hz + q.hr * .45, '#d8d0c0', Math.PI)); P.push(Co(.06, .18, 0, q.by + .25, -q.br * q.bsz, '#f2efe8', -.9)); P.push(S(.18, .1, q.by + .15, -.1, '#c9a27a', .6, .5, 1)); } }, baby),
  sheep: (baby) => quad({ body: [.52, 1, .9, 1.25, .78], bodyC: '#fbfaf6', head: [.26, 1.05, .7], headC: '#3a3330', legs: [.07, .5, .25, .34], legC: '#3a3330', pupil: '#000000',
    extra: (P, q) => { for (let i = 0; i < 16; i++) { const a = i * 2.4, b = (i % 4) / 4; P.push(S(.24 + (i % 3) * .03, Math.cos(a) * .4 * (1 - b * .3), q.by + .1 + Math.sin(a * 1.3) * .25 + b * .1, Math.sin(a) * .5, '#ffffff')); } P.push(S(q.hr * .7, 0, q.hy + q.hr * .75, q.hz - q.hr * .15, '#ffffff', 1.1, .7, 1)); for (const s of [-1, 1]) P.push(S(q.hr * .28, s * q.hr * 1.05, q.hy + q.hr * .05, q.hz - q.hr * .05, '#3a3330', 1.4, .45, .7)); } }, baby),
  pig: (baby) => quad({ body: [.5, 1, .85, 1.3, .62], bodyC: '#f6b8c4', head: [.34, .82, .62], headC: '#f6b8c4', legs: [.08, .32, .26, .34], legC: '#f6b8c4', hoofC: '#b8707c',
    extra: (P, q) => { P.push(Cy(q.hr * .38, q.hr * .42, q.hr * .3, 0, q.hy - q.hr * .2, q.hz + q.hr * .95, '#f39aab', Math.PI / 2)); for (const s of [-1, 1]) { P.push(S(q.hr * .08, s * q.hr * .15, q.hy - q.hr * .2, q.hz + q.hr * 1.12, '#b85a6c', 1, 1, .4, 6)); P.push(Co(q.hr * .26, q.hr * .45, s * q.hr * .6, q.hy + q.hr * .85, q.hz + q.hr * .05, '#f39aab', .5, -s * .3)); }
      const t = new THREE.TorusGeometry(.07, .025, 6, 10, Math.PI * 1.6); t.translate(0, q.by + .15, -q.br * q.bsz - .04); P.push(paint(t, '#f39aab')); } }, baby),
  dog: (baby) => quad({ body: [.3, .95, .9, 1.45, .55], bodyC: '#d9a25a', head: [.24, .92, .5], headC: '#d9a25a', legs: [.07, .4, .17, .3], legC: '#d9a25a',
    extra: (P, q) => { P.push(S(q.hr * .55, 0, q.hy - q.hr * .3, q.hz + q.hr * .65, '#f0d2a0', 1, .75, 1.05)); P.push(S(q.hr * .17, 0, q.hy - q.hr * .1, q.hz + q.hr * 1.18, '#2a2020', 1.1, .9, .8, 8)); P.push(S(q.hr * .2, 0, q.hy - q.hr * .55, q.hz + q.hr * .95, '#e86a7a', .9, .4, .9, 8)); for (const s of [-1, 1]) P.push(S(q.hr * .35, s * q.hr * .85, q.hy - q.hr * .15, q.hz - q.hr * .1, '#b8803a', .55, 1.2, .8)); P.push(Cy(.05, .035, .4, 0, q.by + .25, -q.br * q.bsz - .05, '#d9a25a', -.7)); P.push(Cy(.12, .12, .05, 0, q.hy - q.hr * .75, q.hz - .05, '#c0302a', 0, 0, 10)); } }, baby),
  cat: (baby) => quad({ body: [.2, .95, .9, 1.45, .32], bodyC: '#8a8a92', head: [.17, .58, .3], headC: '#8a8a92', legs: [.045, .22, .1, .18], legC: '#8a8a92', pupil: '#2a4a20',
    extra: (P, q) => { P.push(S(q.hr * .45, 0, q.hy - q.hr * .35, q.hz + q.hr * .7, '#f0f0f0', 1.2, .7, .8)); P.push(S(q.hr * .1, 0, q.hy - q.hr * .2, q.hz + q.hr * 1.0, '#f39aab', 1, .8, .6, 6)); for (const s of [-1, 1]) { P.push(Co(q.hr * .32, q.hr * .6, s * q.hr * .6, q.hy + q.hr * .85, q.hz - q.hr * .05, '#8a8a92')); P.push(Co(q.hr * .18, q.hr * .35, s * q.hr * .6, q.hy + q.hr * .82, q.hz + q.hr * .05, '#f39aab')); }
      for (let i = 0; i < 3; i++) P.push(S(.06, 0, q.by + .15 - i * .03, -.1 + i * .12, '#5a5a62', 1.5, .4, .4, 8)); P.push(Cy(.035, .03, .45, 0, q.by + .3, -q.br * q.bsz - .05, '#8a8a92', -.3)); } }, baby),
  chicken: (baby) => { const P = []; if (baby) { P.push(S(.1, 0, .12, 0, '#ffe066', 1, .95, 1.05)); P.push(S(.07, 0, .23, .04, '#ffe066')); eyes(P, 0, .25, .09, .022, .03); P.push(Co(.018, .04, 0, .225, .125, '#ff9a2a', Math.PI / 2)); for (const s of [-1, 1]) P.push(Cy(.008, .008, .06, s * .03, .03, 0, '#ff9a2a')); return mergeGeometries(P); }
    P.push(S(.2, 0, .32, 0, '#fbf7f0', 1, .9, 1.2)); P.push(S(.12, 0, .55, .12, '#fbf7f0')); eyes(P, 0, .58, .21, .035, .055); P.push(Co(.03, .08, 0, .54, .25, '#ffb020', Math.PI / 2)); P.push(S(.05, 0, .66, .12, '#e8382f', .5, 1, 1.4)); P.push(S(.03, 0, .48, .2, '#e8382f', .6, 1.2, .6)); for (const s of [-1, 1]) { P.push(Cy(.012, .012, .2, s * .07, .1, 0, '#ffb020')); P.push(S(.1, s * .17, .34, -.02, '#f0e8dc', .4, .8, 1.1)); } P.push(S(.1, 0, .42, -.22, '#f0e8dc', .6, 1, .7)); return mergeGeometries(P); },
  duck: (baby) => { const P = []; const k = baby ? .5 : 1; P.push(S(.2 * k, 0, .2 * k, 0, baby ? '#ffe066' : '#fbf7f0', 1, .8, 1.35)); P.push(S(.12 * k * (baby ? 1.2 : 1), 0, .42 * k, .17 * k, baby ? '#ffe066' : '#2f7a4a')); eyes(P, 0, .45 * k, .26 * k, .03 * k * (baby ? 1.3 : 1), .05 * k); P.push(S(.06 * k, 0, .4 * k, .3 * k, '#ff9a2a', 1, .4, 1.3)); if (!baby) P.push(Cy(.12, .12, .03, 0, .33, .15, '#ffffff', 0, 0, 10)); P.push(Co(.06 * k, .12 * k, 0, .26 * k, -.28 * k, baby ? '#ffe066' : '#fbf7f0', -1.9)); return mergeGeometries(P); },
};

const SOUND = {
  cow: (a) => voice(a, 'sawtooth', [118, 104, 92], 1.1, 520, .22),
  calf: (a) => voice(a, 'sawtooth', [210, 190, 175], .7, 900, .18),
  horse: (a) => voice(a, 'sawtooth', [520, 880, 620, 480], 1.0, 1600, .14, 14),
  goat: (a) => voice(a, 'sawtooth', [520, 500], .55, 1700, .16, 11),
  sheep: (a) => voice(a, 'sawtooth', [380, 360], .6, 1400, .17, 8),
  lamb: (a) => voice(a, 'sawtooth', [560, 540], .45, 1900, .15, 9),
  pig: (a) => { voice(a, 'square', [190, 140], .16, 600, .2); setTimeout(() => voice(a, 'square', [180, 130], .16, 600, .2), 210); },
  piglet: (a) => { voice(a, 'square', [420, 300], .1, 1200, .16); setTimeout(() => voice(a, 'square', [440, 320], .1, 1200, .16), 150); },
  chicken: (a) => { for (let i = 0; i < 3; i++) setTimeout(() => voice(a, 'triangle', [760, 540], .09, 2400, .2), i * 130); },
  chick: (a) => { for (let i = 0; i < 2; i++) setTimeout(() => voice(a, 'sine', [3100, 3700], .07, 6000, .12), i * 110); },
  duck: (a) => { for (let i = 0; i < 2; i++) setTimeout(() => voice(a, 'sawtooth', [520, 470], .12, 1100, .2, 0, 4), i * 170); },
  dog: (a) => { for (let i = 0; i < 2; i++) setTimeout(() => voice(a, 'square', [300, 220], .12, 900, .25), i * 190); },
  cat: (a) => voice(a, 'triangle', [520, 820, 600], .55, 2200, .16),
};
function voice(aud, type, freqs, dur, lp, vol, vib = 0, q = 1) {
  const ctx = aud && aud.ctx; if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = type; freqs.forEach((fr, i) => (i ? o.frequency.linearRampToValueAtTime(fr, t + dur * i / (freqs.length - 1)) : o.frequency.setValueAtTime(fr, t)));
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = freqs[0] * .05; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + .05); }
  f.type = q > 1 ? 'bandpass' : 'lowpass'; f.frequency.value = lp; f.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .04); g.gain.setValueAtTime(vol, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(f); f.connect(g); g.connect(aud.sfx || ctx.destination); o.start(t); o.stop(t + dur + .05);
}

const NAMES = { cow: 'cow', calf: 'calf', horse: 'horse', goat: 'goat', kid: 'baby goat', sheep: 'sheep', lamb: 'lamb', pig: 'pig', piglet: 'piglet', chicken: 'chicken', chick: 'chick', duck: 'duck', duckling: 'duckling', dog: 'farm dog', cat: 'barn cat' };
const GEO_OF = { cow: ['cow', 0], calf: ['cow', 1], horse: ['horse', 0], goat: ['goat', 0], kid: ['goat', 1], sheep: ['sheep', 0], lamb: ['sheep', 1], pig: ['pig', 0], piglet: ['pig', 1], chicken: ['chicken', 0], chick: ['chicken', 1], duck: ['duck', 0], duckling: ['duck', 1], dog: ['dog', 0], cat: ['cat', 0] };
const SCALE = { calf: .6, kid: .62, lamb: .6, piglet: .5, dog: 1, cat: 1 };
const SPEED = { cow: .5, calf: .7, horse: .8, goat: .7, kid: .9, sheep: .55, lamb: .8, pig: .5, piglet: .8, chicken: .6, chick: .5, duck: .45, duckling: .5, dog: 1.6, cat: .7 };
const SNDK = { calf: 'calf', kid: 'goat', lamb: 'lamb', piglet: 'piglet', chick: 'chick', duckling: 'chick' };
const NICK = { dog: 'Scout', cat: 'Maple', horse: ['Apple', 'Pepper', 'Moose'], cow: ['Daisy', 'Clover', 'Buttercup', 'Mabel'] };

/** pens: { id: { r:[x0,x1,z0,z1] | c:[x,z,rad] , y } }, herd: [[kind, pen, n]] */
export function createFarmAnimals({ scene, aud, heightAt, W, pens, herd, seed = 98 }) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const geos = {}; const ims = {}; const list = []; const group = new THREE.Group(); group.name = 'farm-animals'; scene.add(group);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
  const byKind = {}; for (const [k, pen, n] of herd) (byKind[k] || (byKind[k] = [])).push([pen, n]);
  let tris = 0;
  for (const k of Object.keys(byKind)) {
    const [gk, baby] = GEO_OF[k]; const key = gk + (baby ? 'B' : ''); const geo = geos[key] || (geos[key] = SPEC[gk](!!baby)); const n = byKind[k].reduce((a, b) => a + b[1], 0);
    const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; im.name = 'farm-' + k; group.add(im); ims[k] = im; tris += geo.attributes.position.count / 3 * n;
    let i = 0; for (const [pen, cnt] of byKind[k]) for (let j = 0; j < cnt; j++) { const P = pens[pen]; const p = randIn(P); const nk = NICK[k]; const a = { k, i: i++, im, pen: P, penId: pen, x: p[0], z: p[1], ry: rnd() * 6.28, tx: p[0], tz: p[1], st: 'idle', t: rnd() * 4, ph: rnd() * 6.28, hop: 0, sc: (SCALE[k] || 1) * (.92 + rnd() * .16), spd: SPEED[k] || .6, name: Array.isArray(nk) ? nk[j % nk.length] : nk || null, look: null }; list.push(a); }
  }
  function randIn(P) { if (P.c) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * P.c[2]; return [P.c[0] + Math.cos(a) * r, P.c[1] + Math.sin(a) * r]; } const r = P.r; return [r[0] + .8 + rnd() * (r[1] - r[0] - 1.6), r[2] + .8 + rnd() * (r[3] - r[2] - 1.6)]; }
  // hearts
  const heartTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#ff4f7a'; g.beginPath(); g.moveTo(32, 56); g.bezierCurveTo(4, 36, 6, 8, 32, 20); g.bezierCurveTo(58, 8, 60, 36, 32, 56); g.fill(); g.fillStyle = '#ffffffaa'; g.beginPath(); g.arc(22, 22, 6, 0, 7); g.fill(); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const hearts = [];
  function heart(x, y, z) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false })); sp.position.set(x, y, z); sp.scale.setScalar(.45); scene.add(sp); hearts.push({ sp, t: 0 }); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), sc = new THREE.Vector3();
  let time = 0, lodT = 0, visible = true;
  function groundY(a) { if (a.pen.water != null && a.pen.c && Math.hypot(a.x - a.pen.c[0], a.z - a.pen.c[1]) < a.pen.c[2] - .8) return a.pen.water; return heightAt(W, a.x, a.z); }
  function update(dt, px, pz, active) {
    time += dt;
    for (let i = hearts.length - 1; i >= 0; i--) { const h = hearts[i]; h.t += dt; h.sp.position.y += dt * .7; h.sp.material.opacity = Math.max(0, 1 - h.t / 1.4); h.sp.scale.setScalar(.45 + h.t * .2); if (h.t > 1.4) { scene.remove(h.sp); h.sp.material.dispose(); hearts.splice(i, 1); } }
    if (!active) { if (visible) { group.visible = false; visible = false; } return; }
    if (!visible) { group.visible = true; visible = true; }
    for (const a of list) {
      const far = Math.hypot(a.x - px, a.z - pz) > 90; if (far && ((lodT + a.i) % 4)) { continue; }
      a.t -= dt * (far ? 4 : 1);
      if (a.st === 'pet') { if (a.t <= 0) { a.st = 'idle'; a.t = 1 + rnd() * 2; } }
      else if (a.st === 'follow' && a.look) { const dx = a.look.x - a.x, dz = a.look.z - a.z, d = Math.hypot(dx, dz); a.tx = a.look.x; a.tz = a.look.z; if (d > 2.4) walk(a, dt * (far ? 4 : 1), dx / d, dz / d, d); if (a.t <= 0) { a.st = 'idle'; a.look = null; a.t = 2; } }
      else if (a.st === 'walk') { const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz); if (d < .25 || a.t <= 0) { a.st = rnd() < .45 ? 'graze' : 'idle'; a.t = 2 + rnd() * 5; } else walk(a, dt * (far ? 4 : 1), dx / d, dz / d, d); }
      else if (a.t <= 0) { if (rnd() < .6) { const p = randIn(a.pen); a.tx = p[0]; a.tz = p[1]; a.st = 'walk'; a.t = 12; } else { a.st = rnd() < .5 ? 'graze' : 'idle'; a.t = 2 + rnd() * 4; } }
      // pose
      const moving = a.st === 'walk' || (a.st === 'follow' && Math.hypot(a.tx - a.x, a.tz - a.z) > 2.4); const wob = moving ? Math.sin(time * 9 * (1 + a.spd * .3) + a.ph) : 0;
      if (a.hop > 0) a.hop = Math.max(0, a.hop - dt * 2.2);
      const hopY = Math.sin(Math.min(1, 1 - a.hop) * Math.PI) * (a.hop > 0 ? .35 * a.sc : 0);
      const bob = moving ? Math.abs(wob) * .05 * a.sc : Math.sin(time * 1.6 + a.ph) * .012 * a.sc;
      const pitch = a.st === 'graze' ? .16 : 0; const roll = wob * .06;
      e.set(pitch, a.ry, roll); q.setFromEuler(e); v.set(a.x, groundY(a) + bob + hopY, a.z); sc.set(a.sc, a.sc * (1 + (a.st === 'pet' ? Math.sin(time * 14) * .03 : 0)), a.sc); m4.compose(v, q, sc); a.im.setMatrixAt(a.i, m4);
    }
    lodT++;
    for (const k in ims) ims[k].instanceMatrix.needsUpdate = true;
  }
  function walk(a, dt, ux, uz, d) { const tgt = Math.atan2(ux, uz); let dr = tgt - a.ry; while (dr > Math.PI) dr -= 6.283; while (dr < -Math.PI) dr += 6.283; a.ry += Math.max(-dt * 2.5, Math.min(dt * 2.5, dr)); const st = Math.min(d, a.spd * dt * (Math.abs(dr) > 1 ? .3 : 1)); a.x += Math.sin(a.ry) * st; a.z += Math.cos(a.ry) * st; clampPen(a); }
  function clampPen(a) { const P = a.pen; if (P.c) { const dx = a.x - P.c[0], dz = a.z - P.c[1], d = Math.hypot(dx, dz), R = P.c[2] + (P.ring || 0); if (d > R) { a.x = P.c[0] + dx / d * R; a.z = P.c[1] + dz / d * R; } } else { const r = P.r; a.x = Math.max(r[0] + .5, Math.min(r[1] - .5, a.x)); a.z = Math.max(r[2] + .5, Math.min(r[3] - .5, a.z)); } }
  function nearest(x, z, r = 2.4) { let best = null, bd = r; for (const a of list) { const reach = r + a.sc * (a.k === 'cow' || a.k === 'horse' ? .9 : .2); const d = Math.hypot(a.x - x, a.z - z) - (reach - r); if (d < bd) { bd = d; best = a; } } return best ? { a: best, d: bd } : null; }
  function pet(a, px, pz) { a.st = 'pet'; a.t = 1.6; a.hop = 1; a.ry = Math.atan2(px - a.x, pz - a.z); heart(a.x, groundY(a) + (a.k === 'horse' ? 2.4 : a.k === 'cow' ? 1.9 : 1.0) * a.sc + .2, a.z); setTimeout(() => heart(a.x + .2, groundY(a) + 1.2 * a.sc + .4, a.z), 250); try { (SOUND[SNDK[a.k] || a.k] || SOUND.sheep)(aud); } catch (err) { /* audio */ } if (a.k === 'dog' || a.k === 'cat') { a.st = 'pet'; } }
  function follow(a, target, secs = 8) { a.st = 'follow'; a.look = target; a.t = secs; }
  const label = (a) => 'Pet ' + (a.name ? a.name + ' the ' + NAMES[a.k] : 'the ' + NAMES[a.k]);
  function dispose() { scene.remove(group); for (const k in geos) geos[k].dispose(); mat.dispose(); for (const h of hearts) scene.remove(h.sp); heartTex.dispose(); }
  return { list, update, nearest, pet, follow, label, dispose, heart, group, info: () => ({ animals: list.length, calls: Object.keys(ims).length, tris: Math.round(tris), kinds: Object.keys(ims) }), sound: (k) => { try { (SOUND[k] || SOUND.sheep)(aud); } catch (e) { /* audio */ } } };
}
