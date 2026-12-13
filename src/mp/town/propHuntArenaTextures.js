// Procedural CanvasTextures for the Prop Hunt arena ("Quiet Falls Film Studio"). Lone Keem Studios, original art, no external images.
// Every texture is drawn in a 512-unit design space and scaled to the real canvas size (256 or 512 px), so 'low' quality is the same picture
// at a quarter of the memory. All textures set userData.keepCpu = true: the eyedropper (propHuntArena.sampleColorAt) reads pixels back from the
// CPU-side canvas, and src/game/texMem.js dropCpuTextures() must not stub those canvases.
import * as THREE from 'three';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[(r() * a.length) | 0];
const FONT = '"Arial Black", Impact, "Helvetica Neue", system-ui, sans-serif';
const font = (x, px, w = '900') => { x.font = w + ' ' + px + 'px ' + FONT; };
function speckle(x, r, n, cols, w = 512, h = 512, s = 2) { for (let i = 0; i < n; i++) { x.fillStyle = pick(r, cols); x.fillRect(r() * w, r() * h, s, s); } }
function stripes(x, X, Y, W, H, c1, c2, period, slant = 1) { x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = c1; x.fillRect(X, Y, W, H); x.fillStyle = c2; for (let i = -H; i < W + H; i += period * 2) { x.beginPath(); x.moveTo(X + i, Y + H); x.lineTo(X + i + period, Y + H); x.lineTo(X + i + period + H * slant, Y); x.lineTo(X + i + H * slant, Y); x.closePath(); x.fill(); } x.restore(); }
function text(x, s, X, Y, px, fill, stroke, lw = 0) { font(x, px); x.textAlign = 'center'; x.textBaseline = 'middle'; if (stroke) { x.lineWidth = lw || px / 7; x.strokeStyle = stroke; x.lineJoin = 'round'; x.strokeText(s, X, Y); } x.fillStyle = fill; x.fillText(s, X, Y); }
function poly(x, pts, fill, stroke, lw = 4) { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.lineWidth = lw; x.strokeStyle = stroke; x.stroke(); } }
const ngon = (cx, cy, rad, n, rot = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(rot + i / n * Math.PI * 2) * rad, cy + Math.sin(rot + i / n * Math.PI * 2) * rad]);

// ---------- the drawings (512 x 512 design space; banner is 512 x 128) ----------
function drawPosters(x, r) {
  x.fillStyle = '#d8d0bc'; x.fillRect(0, 0, 512, 512); speckle(x, r, 500, ['#c4baa2', '#e8e2d2', '#b8ae96'], 512, 512, 3);
  const PAL = [['#ff3d71', '#ffd23f', '#2b1055'], ['#00c2ff', '#fff275', '#0b3d91'], ['#7bff6a', '#ff6a00', '#1b1b3a'], ['#ff9ff3', '#54a0ff', '#222f3e'], ['#ffffff', '#e84118', '#192a56'], ['#f9ca24', '#6ab04c', '#130f40'], ['#18dcff', '#ff3838', '#ffffff'], ['#ffb8b8', '#32ff7e', '#3d3d3d']];
  const TT = [['THE LAST', 'DRIVE-IN'], ['QUIET', 'FALLS'], ['MONSTER', 'MOVIE'], ['NIGHT OF', 'THE DEAD'], ['LONE KEEM', 'STUDIOS'], ['COMING', 'SOON'], ['BIG', 'SALE'], ['HIDE &', 'SEEK'], ['LIVE', 'BAND'], ['ZOMBIE', 'PROM'], ['FREE', 'POPCORN'], ['WANTED', 'GOON']];
  const one = (X, Y, W, H, i) => { const p = PAL[(r() * PAL.length) | 0], t = TT[(r() * TT.length) | 0]; x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 6; x.fillStyle = p[2]; x.fillRect(X, Y, W, H); x.restore();
    const g = x.createLinearGradient(X, Y, X, Y + H); g.addColorStop(0, p[2]); g.addColorStop(1, p[0]); x.fillStyle = g; x.fillRect(X, Y, W, H);
    const k = (r() * 4) | 0; x.fillStyle = p[1]; if (k === 0) { x.beginPath(); x.arc(X + W / 2, Y + H * .38, W * .3, 0, 7); x.fill(); } else if (k === 1) { poly(x, [[X, Y + H * .62], [X + W * .35, Y + H * .3], [X + W * .6, Y + H * .55], [X + W * .8, Y + H * .4], [X + W, Y + H * .65], [X + W, Y + H * .75], [X, Y + H * .75]], p[1]); } else if (k === 2) { for (let b = 0; b < 5; b++) { const bh = H * (.2 + r() * .3); x.fillRect(X + b * W / 5 + 2, Y + H * .7 - bh, W / 5 - 4, bh); } } else { x.beginPath(); x.arc(X + W / 2, Y + H * .4, W * .28, 0, 7); x.fill(); x.fillStyle = p[2]; x.beginPath(); x.arc(X + W * .4, Y + H * .36, W * .05, 0, 7); x.arc(X + W * .6, Y + H * .36, W * .05, 0, 7); x.fill(); }
    const fs = Math.max(11, W * .15); text(x, t[0], X + W / 2, Y + H * .8, fs, p[0] === '#ffffff' ? '#fff' : '#fff', '#000', 3); text(x, t[1], X + W / 2, Y + H * .8 + fs * 1.05, fs, p[1], '#000', 3); };
  for (let rr = 0; rr < 2; rr++) for (let c = 0; c < 4; c++) one(c * 128 + 6 + r() * 6, rr * 256 + 6 + r() * 8, 112, 236, c + rr * 4);
  for (let i = 0; i < 6; i++) one(r() * 400, r() * 380, 76, 108, 8 + i);
}
function drawHazard(x, r) {
  stripes(x, 0, 0, 512, 56, '#ffd000', '#111', 28, 1); stripes(x, 0, 456, 512, 56, '#e4161c', '#fff', 28, -1);
  x.fillStyle = '#ff6a00'; x.fillRect(0, 56, 170, 150); poly(x, [[85, 72], [152, 188], [18, 188]], '#111'); poly(x, [[85, 90], [136, 178], [34, 178]], '#ffd000'); text(x, '!', 85, 148, 62, '#111');
  stripes(x, 170, 56, 172, 150, '#e4161c', '#fff', 22, 1); x.fillStyle = '#1e63d6'; x.fillRect(342, 56, 170, 150); x.fillStyle = '#fff'; x.beginPath(); x.arc(427, 131, 56, 0, 7); x.fill(); x.fillStyle = '#1e63d6'; x.beginPath(); x.arc(427, 131, 46, 0, 7); x.fill(); text(x, 'HARD', 427, 118, 22, '#fff'); text(x, 'HATS', 427, 144, 22, '#fff');
  x.fillStyle = '#141414'; x.fillRect(0, 206, 512, 130); text(x, 'DANGER', 256, 252, 74, '#ffd000'); text(x, 'KEEP OUT - SET IN USE', 256, 308, 30, '#fff');
  x.fillStyle = '#1fa34a'; x.fillRect(0, 336, 300, 120); text(x, 'EXIT', 120, 396, 54, '#fff'); poly(x, [[210, 376], [262, 376], [262, 358], [292, 396], [262, 434], [262, 416], [210, 416]], '#fff');
  x.fillStyle = '#ffd000'; x.fillRect(300, 336, 212, 120); x.fillStyle = '#111'; x.fillRect(312, 348, 188, 96); text(x, 'QUIET', 406, 378, 34, '#ffd000'); text(x, 'ON SET', 406, 416, 34, '#e4161c');
}
function drawSigns(x, r) {
  const BG = ['#5a6a78', '#7c8a96', '#445462', '#8a949c']; for (let i = 0; i < 16; i++) { x.fillStyle = BG[(i + ((i / 4) | 0)) % 4]; x.fillRect((i % 4) * 128, ((i / 4) | 0) * 128, 128, 128); }
  const D = [
    (cx, cy) => { poly(x, ngon(cx, cy, 54, 8, Math.PI / 8), '#d71920', '#fff', 5); text(x, 'STOP', cx, cy, 28, '#fff'); },
    (cx, cy) => { poly(x, [[cx - 54, cy - 40], [cx + 54, cy - 40], [cx, cy + 52]], '#fff', '#d71920', 9); text(x, 'YIELD', cx, cy - 16, 17, '#d71920'); },
    (cx, cy) => { x.fillStyle = '#fff'; x.fillRect(cx - 38, cy - 50, 76, 100); x.strokeStyle = '#111'; x.lineWidth = 4; x.strokeRect(cx - 38, cy - 50, 76, 100); text(x, 'SPEED', cx, cy - 32, 15, '#111'); text(x, 'LIMIT', cx, cy - 16, 15, '#111'); text(x, '25', cx, cy + 20, 40, '#111'); },
    (cx, cy) => { x.fillStyle = '#d71920'; x.beginPath(); x.arc(cx, cy, 52, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillRect(cx - 38, cy - 9, 76, 18); },
    (cx, cy) => { x.fillStyle = '#1565c0'; x.fillRect(cx - 48, cy - 48, 96, 96); text(x, 'P', cx, cy + 2, 74, '#fff'); },
    (cx, cy) => { x.fillStyle = '#1b8a3a'; x.fillRect(cx - 56, cy - 36, 112, 72); x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(cx - 52, cy - 32, 104, 64); text(x, 'EXIT', cx - 8, cy - 8, 26, '#fff'); poly(x, [[cx - 40, cy + 14], [cx + 20, cy + 14], [cx + 20, cy + 6], [cx + 38, cy + 20], [cx + 20, cy + 34], [cx + 20, cy + 26], [cx - 40, cy + 26]], '#fff'); },
    (cx, cy) => { poly(x, [[cx, cy - 56], [cx + 56, cy], [cx, cy + 56], [cx - 56, cy]], '#ffcc00', '#111', 4); text(x, 'DETOUR', cx, cy, 15, '#111'); },
    (cx, cy) => { poly(x, [[cx - 44, cy - 52], [cx + 44, cy - 52], [cx + 44, cy + 8], [cx, cy + 54], [cx - 44, cy + 8]], '#b4ff1a', '#111', 4); text(x, 'SCHOOL', cx, cy - 12, 15, '#111'); text(x, 'ZONE', cx, cy + 8, 15, '#111'); },
    (cx, cy) => { x.fillStyle = '#1e63d6'; x.beginPath(); x.arc(cx, cy, 52, 0, 7); x.fill(); poly(x, [[cx - 30, cy - 12], [cx + 4, cy - 12], [cx + 4, cy - 30], [cx + 36, cy], [cx + 4, cy + 30], [cx + 4, cy + 12], [cx - 30, cy + 12]], '#fff'); },
    (cx, cy) => { poly(x, [[cx, cy - 56], [cx + 56, cy], [cx, cy + 56], [cx - 56, cy]], '#ff7a00', '#111', 4); text(x, 'ROAD', cx, cy - 8, 17, '#111'); text(x, 'CLOSED', cx, cy + 10, 15, '#111'); },
    (cx, cy) => { x.fillStyle = '#ffdd00'; x.beginPath(); x.arc(cx, cy, 52, 0, 7); x.fill(); x.strokeStyle = '#111'; x.lineWidth = 7; x.beginPath(); x.moveTo(cx - 30, cy - 30); x.lineTo(cx + 30, cy + 30); x.moveTo(cx + 30, cy - 30); x.lineTo(cx - 30, cy + 30); x.stroke(); text(x, 'RR', cx, cy + 2, 18, '#111'); },
    (cx, cy) => { x.fillStyle = '#0d47a1'; x.fillRect(cx - 46, cy - 46, 92, 92); text(x, 'H', cx, cy + 2, 70, '#fff'); },
    (cx, cy) => { poly(x, [[cx, cy - 56], [cx + 56, cy], [cx, cy + 56], [cx - 56, cy]], '#ffe600', '#111', 4); x.strokeStyle = '#111'; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy - 22, 7, 0, 7); x.moveTo(cx, cy - 15); x.lineTo(cx + 4, cy + 12); x.lineTo(cx - 8, cy + 30); x.moveTo(cx + 4, cy + 12); x.lineTo(cx + 16, cy + 30); x.moveTo(cx - 6, cy - 6); x.lineTo(cx + 22, cy - 12); x.stroke(); text(x, 'ZOMBIE XING', cx, cy + 44, 10, '#111'); },
    (cx, cy) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, 52, 0, 7); x.fill(); x.strokeStyle = '#d71920'; x.lineWidth = 8; x.beginPath(); x.arc(cx, cy, 46, 0, 7); x.moveTo(cx - 32, cy + 32); x.lineTo(cx + 32, cy - 32); x.stroke(); text(x, 'P', cx, cy + 2, 56, '#1565c0'); },
    (cx, cy) => { x.fillStyle = '#1b8a3a'; x.fillRect(cx - 56, cy - 30, 112, 60); text(x, 'QUIET', cx, cy - 8, 24, '#fff'); text(x, 'FALLS', cx, cy + 16, 24, '#ffe600'); },
    (cx, cy) => { x.fillStyle = '#fff'; x.fillRect(cx - 54, cy - 30, 108, 60); x.fillStyle = '#d71920'; x.fillRect(cx - 54, cy - 30, 108, 14); text(x, 'DO NOT', cx, cy, 20, '#d71920'); text(x, 'ENTER', cx, cy + 20, 20, '#d71920'); },
  ];
  for (let i = 0; i < 16; i++) D[i]((i % 4) * 128 + 64, ((i / 4) | 0) * 128 + 64);
}
function drawGraffiti(x, r) {
  x.fillStyle = '#8f8c9a'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 12; i++) { x.fillStyle = pick(r, ['#9c99a8', '#827f8c', '#a6a3b0']); x.fillRect((i % 4) * 128, ((i / 4) | 0) * 170, 128, 170); }
  const BL = ['#ff2d95', '#18dcff', '#ffd400', '#7bff00', '#ff6a00', '#a64dff']; for (let i = 0; i < 5; i++) { x.fillStyle = BL[i]; x.globalAlpha = .9; x.beginPath(); const X = r() * 400, Y = r() * 400, W = 90 + r() * 120, H = 90 + r() * 110; x.roundRect ? x.roundRect(X, Y, W, H, 20) : x.rect(X, Y, W, H); x.fill(); } x.globalAlpha = 1;
  const WORDS = ['QUIET', 'RUN', 'LKS', 'FALLS', 'HIDE!', 'BOO', 'GOON', 'KEEM', 'RAWR', 'ZED']; const fills = ['#ffd400', '#ff2d95', '#18dcff', '#7bff00', '#ffffff', '#ff6a00'];
  for (let i = 0; i < 8; i++) { const w = WORDS[i % WORDS.length], px = 60 + r() * 50, X = 60 + r() * 390, Y = 40 + (i / 8) * 440 + r() * 30; x.save(); x.translate(X, Y); x.rotate((r() - .5) * .5); font(x, px); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = px / 4; x.strokeStyle = '#111'; x.strokeText(w, 0, 0); x.fillStyle = fills[i % 6]; x.fillText(w, 0, 0); x.lineWidth = px / 14; x.strokeStyle = 'rgba(255,255,255,.7)'; x.strokeText(w, -px * .03, -px * .04);
    x.fillStyle = fills[i % 6]; for (let d = 0; d < 4; d++) { const dx = (r() - .5) * px * 2, dl = 14 + r() * 34; x.fillRect(dx, px * .3, 4, dl); x.beginPath(); x.arc(dx + 2, px * .3 + dl, 3.5, 0, 7); x.fill(); } x.restore(); }
  for (let i = 0; i < 7; i++) { const cx = r() * 512, cy = r() * 512; poly(x, ngon(cx, cy, 18 + r() * 14, 10, r()).map((p, k) => k % 2 ? [cx + (p[0] - cx) * .45, cy + (p[1] - cy) * .45] : p), pick(r, fills), '#111', 3); }
  for (let i = 0; i < 260; i++) { x.fillStyle = pick(r, BL); x.globalAlpha = .5; x.beginPath(); x.arc(r() * 512, r() * 512, 1 + r() * 2.5, 0, 7); x.fill(); } x.globalAlpha = 1;
}
function drawBrick(x, r) {
  x.fillStyle = '#b8b0a2'; x.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 36; row++) for (let c = -1; c < 17; c++) { const X = c * 32 + (row % 2 ? 16 : 0), Y = row * 14.2; x.fillStyle = 'hsl(' + (4 + r() * 12) + ',' + (42 + r() * 18) + '%,' + (30 + r() * 18) + '%)'; x.fillRect(X + 1, Y + 1, 30, 12.2); }
  speckle(x, r, 700, ['rgba(0,0,0,.18)', 'rgba(255,255,255,.12)'], 512, 512, 2);
  x.fillStyle = 'rgba(244,244,236,.86)'; x.fillRect(30, 50, 200, 210); x.fillStyle = '#1e88e5'; x.fillRect(30, 50, 200, 26); x.fillStyle = '#ffd400'; text(x, 'No.7', 130, 168, 80, '#ffd400', '#111', 6);
  x.fillStyle = '#12a8a0'; x.beginPath(); x.moveTo(290, 330); x.lineTo(290, 200); x.arc(370, 200, 80, Math.PI, 0); x.lineTo(450, 330); x.closePath(); x.fill(); x.fillStyle = '#ff7a1a'; x.fillRect(278, 322, 184, 14); text(x, 'FALLS', 370, 262, 46, '#fff', '#0a5550', 4);
  x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(40, 340, 170, 130); text(x, 'DINER', 125, 380, 44, '#d71920'); text(x, 'OPEN 24H', 125, 430, 28, '#111');
}
function drawGreen(x, r) {
  const g = x.createRadialGradient(256, 230, 40, 256, 256, 380); g.addColorStop(0, '#2fe064'); g.addColorStop(1, '#128f34'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = 3; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 512); x.stroke(); }
  x.strokeStyle = 'rgba(0,70,20,.35)'; x.lineWidth = 2; for (let i = 0; i < 18; i++) { const X = r() * 512; x.beginPath(); x.moveTo(X, 0); x.quadraticCurveTo(X + (r() - .5) * 60, 256, X + (r() - .5) * 40, 512); x.stroke(); }
  x.strokeStyle = '#0a6f26'; x.lineWidth = 5; for (let gx = 64; gx < 512; gx += 128) for (let gy = 64; gy < 420; gy += 128) { x.beginPath(); x.moveTo(gx - 12, gy - 12); x.lineTo(gx + 12, gy + 12); x.moveTo(gx + 12, gy - 12); x.lineTo(gx - 12, gy + 12); x.stroke(); }
  x.fillStyle = '#1e5bff'; x.fillRect(0, 214, 512, 14); x.fillStyle = '#ffd400'; x.fillRect(0, 380, 512, 10);
  const c = x.createLinearGradient(0, 420, 0, 512); c.addColorStop(0, 'rgba(0,0,0,0)'); c.addColorStop(1, 'rgba(0,40,10,.6)'); x.fillStyle = c; x.fillRect(0, 420, 512, 92);
  text(x, 'CHROMA KEY', 256, 300, 44, 'rgba(10,100,40,.55)');
}
function drawMural(x, r) {
  const sky = x.createLinearGradient(0, 0, 0, 380); sky.addColorStop(0, '#5bbcff'); sky.addColorStop(1, '#ffe9a8'); x.fillStyle = sky; x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#ffb400'; x.beginPath(); x.arc(400, 110, 56, 0, 7); x.fill(); x.strokeStyle = '#ffd34a'; x.lineWidth = 8; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.beginPath(); x.moveTo(400 + Math.cos(a) * 70, 110 + Math.sin(a) * 70); x.lineTo(400 + Math.cos(a) * 96, 110 + Math.sin(a) * 96); x.stroke(); }
  ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 12; x.beginPath(); x.arc(150, 330, 190 - i * 12, Math.PI, 0); x.stroke(); });
  x.fillStyle = '#fff'; [[90, 90, 40], [130, 80, 50], [180, 94, 38], [330, 190, 34], [365, 180, 44]].forEach(([cx, cy, rad]) => { x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill(); });
  const hill = (c, y0, amp, ph) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, 512); for (let X = 0; X <= 512; X += 8) x.lineTo(X, y0 + Math.sin(X / 70 + ph) * amp); x.lineTo(512, 512); x.closePath(); x.fill(); };
  hill('#3fb27f', 330, 26, 0); hill('#2e9e5b', 380, 24, 2); hill('#1f7f45', 430, 20, 4);
  [[330, 320, '#e53935'], [400, 340, '#fdd835'], [455, 322, '#1e88e5']].forEach(([X, Y, c]) => { x.fillStyle = c; x.fillRect(X, Y, 40, 34); poly(x, [[X - 5, Y], [X + 20, Y - 24], [X + 45, Y]], '#8d3a1c'); x.fillStyle = '#fff'; x.fillRect(X + 14, Y + 14, 12, 20); });
  x.fillStyle = '#6d4c2d'; x.fillRect(70, 360, 22, 70); x.fillStyle = '#2e7d32'; x.beginPath(); x.arc(81, 340, 52, 0, 7); x.fill(); x.fillStyle = '#e53935'; for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(60 + r() * 44, 322 + r() * 40, 5, 0, 7); x.fill(); }
  for (let i = 0; i < 60; i++) { x.fillStyle = pick(r, ['#ff4081', '#ffeb3b', '#ffffff', '#ff9800', '#e040fb']); x.beginPath(); x.arc(r() * 512, 440 + r() * 70, 4 + r() * 3, 0, 7); x.fill(); }
  x.fillStyle = '#d71920'; x.fillRect(40, 450, 432, 46); x.fillStyle = '#ffd400'; x.fillRect(40, 450, 432, 6); text(x, 'WELCOME TO QUIET FALLS', 256, 476, 30, '#fff', '#5a0a0e', 4);
}
function drawPop(x, r) {
  x.fillStyle = '#fff1d0'; x.fillRect(0, 0, 512, 512); stripes(x, 0, 0, 512, 90, '#ff4fa3', '#ffe14a', 24, 0); stripes(x, 0, 422, 512, 90, '#2ad3c8', '#7a4bff', 24, 0);
  const C = ['#ff4fa3', '#2ad3c8', '#ffe14a', '#7a4bff', '#ff7a1a', '#2e7bff', '#37d36b', '#111111'];
  for (let i = 0; i < 46; i++) { const k = i % 5, X = 20 + r() * 472, Y = 100 + r() * 310, s = 18 + r() * 40, c = pick(r, C); x.fillStyle = c; x.strokeStyle = c; x.lineWidth = 7;
    if (k === 0) { x.beginPath(); x.arc(X, Y, s * .6, 0, 7); x.fill(); } else if (k === 1) poly(x, [[X, Y - s * .6], [X + s * .6, Y + s * .5], [X - s * .6, Y + s * .5]], c); else if (k === 2) { x.beginPath(); x.moveTo(X - s, Y); for (let q = 0; q < 4; q++) x.quadraticCurveTo(X - s + q * s / 2 + s / 4, Y + (q % 2 ? 14 : -14), X - s + (q + 1) * s / 2, Y); x.stroke(); } else if (k === 3) { x.fillRect(X - s / 2, Y - s / 2, s, s); x.fillStyle = '#fff1d0'; x.fillRect(X - s / 4, Y - s / 4, s / 2, s / 2); } else { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { x.beginPath(); x.arc(X + a * 9, Y + b * 9, 2.6, 0, 7); x.fill(); } } }
}
function drawContainer(x, r) {
  const SEC = [['#1f5fa8', '#174a86'], ['#e0731a', '#b85a10'], ['#b3261e', '#8c1b15']]; SEC.forEach((s, i) => { const X0 = i * 171; x.fillStyle = s[0]; x.fillRect(X0, 0, 172, 512); x.fillStyle = s[1]; for (let X = X0; X < X0 + 172; X += 16) x.fillRect(X, 0, 8, 512); x.fillStyle = 'rgba(255,255,255,.1)'; for (let X = X0 + 8; X < X0 + 172; X += 16) x.fillRect(X, 0, 3, 512); });
  x.fillStyle = '#d9d9d9'; for (let i = 0; i < 3; i++) { x.fillRect(i * 171 + 20, 20, 5, 470); x.fillRect(i * 171 + 140, 20, 5, 470); } text(x, 'LKS 4412-7', 86, 60, 30, '#fff'); text(x, 'HAUL-CO', 257, 60, 30, '#fff'); text(x, 'CRATE+CO', 428, 60, 28, '#fff');
  x.fillStyle = 'rgba(80,30,10,.35)'; for (let i = 0; i < 14; i++) x.fillRect(r() * 500, 100 + r() * 400, 4 + r() * 8, 30 + r() * 90);
}
function drawCurtain(x, r) {
  x.fillStyle = '#8e1b2d'; x.fillRect(0, 0, 512, 512); for (let X = 0; X < 512; X += 32) { const g = x.createLinearGradient(X, 0, X + 32, 0); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(.5, 'rgba(255,120,120,.28)'); g.addColorStop(1, 'rgba(0,0,0,.45)'); x.fillStyle = g; x.fillRect(X, 0, 32, 470); }
  x.fillStyle = '#e0b43a'; x.fillRect(0, 410, 512, 30); x.fillStyle = '#a97f10'; for (let X = 0; X < 512; X += 20) x.fillRect(X, 410, 3, 30); for (let X = 4; X < 512; X += 12) { x.fillStyle = '#f0c850'; x.fillRect(X, 440, 5, 60); }
  for (let i = 0; i < 4; i++) { x.fillStyle = '#ffd34a'; x.beginPath(); x.arc(64 + i * 128, 60, 12, 0, 7); x.fill(); }
}
function drawFloor(x, r) {
  x.fillStyle = '#7f8188'; x.fillRect(0, 0, 512, 512); speckle(x, r, 2600, ['#6f7178', '#8f9198', '#757780'], 512, 512, 3);
  x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2; x.strokeRect(0, 0, 512, 512); x.beginPath(); x.moveTo(256, 0); x.lineTo(256, 512); x.moveTo(0, 256); x.lineTo(512, 256); x.stroke();
  x.strokeStyle = '#ffd000'; x.lineWidth = 12; x.strokeRect(20, 20, 472, 472);
  x.strokeStyle = '#e53935'; x.lineWidth = 12; x.beginPath(); x.arc(256, 256, 96, 0, 7); x.stroke(); x.strokeStyle = '#1e88e5'; x.lineWidth = 10; x.beginPath(); x.moveTo(190, 190); x.lineTo(322, 322); x.moveTo(322, 190); x.lineTo(190, 322); x.stroke();
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { x.fillStyle = (i + j) % 2 ? '#222' : '#f2f2f2'; x.fillRect(36 + i * 22, 36 + j * 22, 22, 22); }
  x.fillStyle = '#2fd36b'; x.fillRect(360, 60, 100, 14); x.fillRect(360, 86, 100, 14); text(x, 'A1', 410, 150, 56, '#ffd000', '#111', 4); text(x, 'MARK', 130, 450, 50, '#fff', '#222', 4);
}
function drawBanner(x, r) {
  x.fillStyle = '#17172b'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#ffcf3a'; x.lineWidth = 6; x.strokeRect(6, 6, 500, 116); x.strokeStyle = '#ff4f9a'; x.lineWidth = 2; x.strokeRect(14, 14, 484, 100);
  text(x, 'QUIET FALLS FILM STUDIO', 256, 54, 31, '#ffcf3a', '#000', 5); text(x, 'LONE KEEM STUDIOS  -  NOW SHOOTING', 256, 98, 20, '#ffffff');
  [[40, 64], [472, 64]].forEach(([cx, cy]) => poly(x, ngon(cx, cy, 20, 10, -Math.PI / 2).map((p, k) => k % 2 ? [cx + (p[0] - cx) * .45, cy + (p[1] - cy) * .45] : p), '#ff4f9a', '#fff', 2));
}
const DRAW = { posters: drawPosters, hazard: drawHazard, signs: drawSigns, graffiti: drawGraffiti, brick: drawBrick, green: drawGreen, mural: drawMural, pop: drawPop, container: drawContainer, curtain: drawCurtain, floor: drawFloor, banner: drawBanner };
/** px per texture at quality 'high': hero wall art at 512, the rest 256. 'low' = everything 256 (a quarter of the memory). */
const HERO = new Set(['posters', 'hazard', 'signs', 'graffiti', 'mural', 'floor', 'banner']);

/** -> { tex: { posters, hazard, signs, graffiti, brick, green, mural, pop, container, curtain, floor, banner }, dispose() } */
export function makeArenaTextures(quality = 'high') {
  const tex = {}; let seed = 90210;
  for (const name of Object.keys(DRAW)) {
    const S = (quality === 'low' || !HERO.has(name)) ? 256 : 512, H = name === 'banner' ? S / 4 : S; const cv = document.createElement('canvas'); cv.width = S; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true }); x.scale(S / 512, S / 512);
    DRAW[name](x, rng(seed += 7919));
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.userData.keepCpu = true; t.userData.arena = name; if (name === 'floor') { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); }
    tex[name] = t;
  }
  return { tex, dispose() { for (const t of Object.values(tex)) { try { const im = t.image; t.dispose(); if (im && im.width) { im.width = 1; im.height = 1; } } catch (e) { /* gl */ } } } };
}
