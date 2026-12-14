// Procedural CanvasTextures for the Prop Hunt "Quiet Falls Toys" arena (abandoned big-box toy store after closing). Lone Keem Studios, original art, no external images.
// Realistic look: worn tile, scuffed painted walls, steel gondola shelves with product boxes + price tags, grime / dust / water stains.
// Every texture is drawn in a 512-unit design space and scaled to the real canvas size (256 or 512 px). All set userData.keepCpu = true
// (the eyedropper propHuntArena2.sampleColorAt reads pixels back from the CPU canvas; src/game/texMem.js dropCpuTextures must not stub them).
import * as THREE from 'three';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[(r() * a.length) | 0];
const SANS = '"Helvetica Neue", Arial, system-ui, sans-serif', HEAVY = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
const fnt = (x, px, heavy = true) => { x.font = (heavy ? '900 ' : 'bold ') + Math.max(5, px) + 'px ' + (heavy ? HEAVY : SANS); };
function text(x, s, X, Y, px, fill, stroke, lw, heavy = true) { fnt(x, px, heavy); x.textAlign = 'center'; x.textBaseline = 'middle'; if (stroke) { x.lineWidth = lw || px / 7; x.strokeStyle = stroke; x.lineJoin = 'round'; x.strokeText(s, X, Y); } x.fillStyle = fill; x.fillText(s, X, Y); }
function poly(x, pts, fill, stroke, lw = 3) { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.lineWidth = lw; x.strokeStyle = stroke; x.stroke(); } }
const hsl = (h, s, l, a = 1) => 'hsla(' + (h | 0) + ',' + (s | 0) + '%,' + (l | 0) + '%,' + a + ')';
/** soft round blotches (stains, dirt, light pools). cols = 'r,g,b' strings. wraps at the edges so repeating textures stay seamless. */
function blot(x, r, n, cols, rmin, rmax, a, W = 512, H = 512, sy = 1) { for (let i = 0; i < n; i++) { const X = r() * W, Y = r() * H, R = rmin + r() * (rmax - rmin), c = pick(r, cols);
  for (const ox of [0, -W, W]) for (const oy of [0, -H, H]) { if (X + ox < -R || X + ox > W + R || Y + oy < -R * sy || Y + oy > H + R * sy) continue; x.save(); x.translate(X + ox, Y + oy); x.scale(1, sy); const g = x.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, 'rgba(' + c + ',' + a + ')'); g.addColorStop(1, 'rgba(' + c + ',0)'); x.fillStyle = g; x.fillRect(-R, -R, 2 * R, 2 * R); x.restore(); } } }
function dust(x, r, n, W = 512, H = 512, a = .1, s = 1.6) { for (let i = 0; i < n; i++) { x.fillStyle = r() < .55 ? 'rgba(20,16,10,' + a + ')' : 'rgba(255,255,255,' + a * .9 + ')'; x.fillRect(r() * W, r() * H, s * (.5 + r()), s * (.5 + r())); } }
function drips(x, r, n, W, H, col, a, y0 = 0, y1 = null) { y1 = y1 == null ? H : y1; for (let i = 0; i < n; i++) { const X = r() * W, Y = y0 + r() * (y1 - y0), L = 20 + r() * 90, g = x.createLinearGradient(0, Y, 0, Y + L); g.addColorStop(0, 'rgba(' + col + ',0)'); g.addColorStop(.3, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); x.fillStyle = g; x.fillRect(X, Y, 1 + r() * 2.5, L); } }
function scuffs(x, r, n, W, H, a = .22, col = '40,32,26') { x.lineCap = 'round'; for (let i = 0; i < n; i++) { const X = r() * W, Y = r() * H, L = 8 + r() * 40, an = r() * 6.28; x.strokeStyle = 'rgba(' + col + ',' + (a * (.4 + r() * .6)) + ')'; x.lineWidth = .6 + r() * 2.2; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(an) * L * .5 + (r() - .5) * 8, Y + Math.sin(an) * L * .5 + (r() - .5) * 8, X + Math.cos(an) * L, Y + Math.sin(an) * L); x.stroke(); } }
function grime(x, r, k = 1, W = 512, H = 512) { blot(x, r, (8 * k) | 0, ['70,58,40', '45,40,36', '90,80,60'], 30, 120, .09 * k, W, H); dust(x, r, 600 * k, W, H, .07); scuffs(x, r, 14 * k, W, H, .14); }
function vignette(x, W, H, a = .3) { const g = x.createRadialGradient(W / 2, H / 2, W * .25, W / 2, H / 2, W * .75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,8,6,' + a + ')'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
function lit(x, X, Y, W, H, a = .22) { const g = x.createLinearGradient(X, Y, X, Y + H); g.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,' + a + ')'); x.fillStyle = g; x.fillRect(X, Y, W, H); }

// ---------- product boxes (shelf faces) ----------
function product(x, r, X, Y, W, H, theme) {
  const hue = r() * 360, sat = 38 + r() * 34, base = hsl(hue, sat, 42 + r() * 9);
  x.fillStyle = base; x.fillRect(X, Y, W, H);
  if (theme === 'dolls') { x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(X + 2, Y + 2, W - 4, H - 4); x.fillStyle = hsl(hue, sat, 52); x.fillRect(X + 3, Y + 3, W - 6, H * .16); const cx = X + W / 2; x.fillStyle = '#f1cfb4'; x.beginPath(); x.arc(cx, Y + H * .36, W * .17, 0, 7); x.fill(); x.fillStyle = hsl(r() < .5 ? 40 : 20 + r() * 20, 60, 28 + r() * 30); x.beginPath(); x.arc(cx, Y + H * .32, W * .2, Math.PI, 0); x.fill(); x.fillRect(cx - W * .2, Y + H * .32, W * .06, H * .22); x.fillRect(cx + W * .14, Y + H * .32, W * .06, H * .22); poly(x, [[cx - W * .08, Y + H * .5], [cx + W * .08, Y + H * .5], [cx + W * .3, Y + H * .92], [cx - W * .3, Y + H * .92]], hsl(hue + 150, 70, 55)); }
  else if (theme === 'games') { x.fillStyle = hsl(hue + 40, 70, 30); x.fillRect(X, Y, W, H * .22); text(x, ['GAME', 'PUZZLE', 'TRIVIA', 'CARDS', 'RACE'][(r() * 5) | 0], X + W / 2, Y + H * .11, Math.min(W * .26, H * .14), '#fff', null, 0); const k = (r() * 3) | 0; if (k === 0) { for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? '#f5f5f5' : '#222'; x.fillRect(X + W * .15 + a * W * .175, Y + H * .3 + b * W * .175, W * .175, W * .175); } } else if (k === 1) { x.fillStyle = hsl(hue + 100, 70, 60); x.beginPath(); x.arc(X + W / 2, Y + H * .55, W * .32, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(X + W / 2, Y + H * .55, W * .12, 0, 7); x.fill(); } else { poly(x, [[X + W * .15, Y + H * .85], [X + W * .5, Y + H * .3], [X + W * .85, Y + H * .85]], hsl(hue + 180, 65, 58)); } }
  else { x.fillStyle = hsl(hue + 30, sat, 30); x.fillRect(X, Y, W, H * .2); x.fillStyle = 'rgba(255,255,255,.88)'; x.fillRect(X + W * .12, Y + H * .05, W * .5, H * .1);
    x.fillStyle = 'rgba(15,20,30,.55)'; x.fillRect(X + W * .1, Y + H * .26, W * .8, H * .5); const k = (r() * 3) | 0;
    if (k === 0) { x.fillStyle = hsl(hue + 120, 70, 55); x.fillRect(X + W * .2, Y + H * .46, W * .6, H * .16); x.fillStyle = '#111'; x.beginPath(); x.arc(X + W * .32, Y + H * .64, W * .08, 0, 7); x.arc(X + W * .68, Y + H * .64, W * .08, 0, 7); x.fill(); x.fillStyle = hsl(hue + 120, 60, 70); x.fillRect(X + W * .38, Y + H * .38, W * .24, H * .1); }
    else if (k === 1) { for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) { x.fillStyle = pick(r, ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fff']); x.fillRect(X + W * .14 + a * W * .14, Y + H * .3 + b * H * .14, W * .12, H * .12); } }
    else { x.fillStyle = hsl(hue + 90, 55, 60); x.fillRect(X + W * .3, Y + H * .3, W * .4, H * .3); x.fillStyle = '#ddd'; x.beginPath(); x.arc(X + W / 2, Y + H * .27, W * .1, 0, 7); x.fill(); x.fillRect(X + W * .15, Y + H * .38, W * .12, H * .22); x.fillRect(X + W * .73, Y + H * .38, W * .12, H * .22); }
    x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(X + W * .1, Y + H * .82, W * .5, H * .035); x.fillRect(X + W * .1, Y + H * .88, W * .35, H * .03); x.fillStyle = '#ffd400'; x.beginPath(); x.arc(X + W * .82, Y + H * .86, W * .09, 0, 7); x.fill(); }
  lit(x, X, Y, W, H, .3); x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 1; x.strokeRect(X + .5, Y + .5, W - 1, H - 1);
}
function drawShelf(x, r, mode) {
  x.fillStyle = '#8b939a'; x.fillRect(0, 0, 512, 512); x.fillStyle = 'rgba(0,0,0,.16)'; for (let X = 0; X < 512; X += 56) x.fillRect(X, 70, 2, 412);
  const HD = { boxes: ['#d32f2f', 'BUILDING & VEHICLES'], dolls: ['#8e24aa', 'DOLLS & FASHION'], games: ['#1565c0', 'GAMES & PUZZLES'], empty: ['#e65100', 'CLEARANCE'] }[mode];
  const hg = x.createLinearGradient(0, 0, 0, 70); hg.addColorStop(0, HD[0]); hg.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = HD[0]; x.fillRect(0, 0, 512, 66); x.fillStyle = hg; x.fillRect(0, 0, 512, 66); text(x, HD[1], 256, 33, 30, '#fff', 'rgba(0,0,0,.5)', 3); x.fillStyle = '#4f565c'; x.fillRect(0, 66, 512, 5);
  x.fillStyle = '#2d3135'; x.fillRect(0, 482, 512, 30);
  const th = mode === 'boxes' ? 'boxes' : mode === 'empty' ? ['boxes', 'dolls', 'games'][(r() * 3) | 0] : mode;
  for (let l = 0; l < 5; l++) { const bot = 72 + 82 * (l + 1) - 14; let X = 4; const miss = mode === 'empty' ? .55 : .05;
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, bot - 76, 512, 76);
    while (X < 500) { const wide = th === 'boxes' ? 34 + r() * 30 : th === 'dolls' ? 26 + r() * 14 : 36 + r() * 24, h = th === 'dolls' ? 62 + r() * 8 : 48 + r() * 24; if (r() < miss) { X += wide * (.6 + r() * 1.5); continue; }
      if (mode === 'empty' && r() < .2) { x.save(); x.translate(X + wide / 2, bot); x.rotate((r() - .5) * 1.1); product(x, r, -wide / 2, -h * .8, wide, h * .8, th); x.restore(); } else product(x, r, X, bot - h, wide, h, th); X += wide + 1 + r() * 3; }
    x.fillStyle = '#c4cacf'; x.fillRect(0, bot, 512, 14); lit(x, 0, bot, 512, 14, .35); x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(0, bot + 14, 512, 2);
    for (let T = 6 + r() * 20; T < 500; T += 34 + r() * 26) { x.fillStyle = '#f7f7f2'; x.fillRect(T, bot + 2, 30, 11); x.fillStyle = mode === 'empty' || r() < .25 ? '#e53935' : '#ffe14a'; x.fillRect(T, bot + 2, 8, 11); text(x, '$' + (mode === 'empty' ? 2 + ((r() * 9) | 0) : 8 + ((r() * 40) | 0)) + '.' + pick(r, ['99', '97', '49', '00']), T + 19, bot + 8, 7, '#111', null, 0, false); } }
  blot(x, r, 22, ['255,255,255'], 20, 80, .06); blot(x, r, 14, ['40,32,24'], 20, 90, .1); dust(x, r, 1100, 512, 512, .09, 2); drips(x, r, 10, 512, 512, '60,50,40', .12, 70, 480); scuffs(x, r, 14, 512, 512, .12, '30,30,30');
  if (mode === 'empty') { blot(x, r, 20, ['210,205,195'], 14, 40, .22, 512, 512, .5); } vignette(x, 512, 512, .22);
}
function drawCartons(x, r) {
  x.fillStyle = '#b98f58'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 700; i++) { x.fillStyle = r() < .5 ? 'rgba(90,60,25,.12)' : 'rgba(240,210,160,.12)'; x.fillRect(r() * 512, r() * 512, 40 + r() * 80, 1.5); }
  x.fillStyle = 'rgba(214,190,140,.8)'; x.fillRect(0, 238, 512, 36); x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, 238, 512, 3); x.fillRect(0, 271, 512, 3);
  x.fillStyle = '#c62828'; x.fillRect(40, 60, 190, 64); text(x, 'QUIET FALLS', 135, 84, 26, '#fff'); text(x, 'TOYS CO.', 135, 108, 24, '#ffe14a');
  text(x, 'FRAGILE', 380, 90, 44, '#b71c1c'); text(x, 'THIS SIDE UP', 380, 140, 28, '#3e2a14', null, 0, false); poly(x, [[100, 190], [130, 150], [160, 190], [145, 190], [145, 225], [115, 225], [115, 190]], '#3e2a14');
  x.fillStyle = '#f4f4ef'; x.fillRect(300, 330, 170, 100); x.fillStyle = '#111'; for (let i = 0; i < 40; i++) x.fillRect(312 + i * 3.5, 342, 1 + (i % 3), 44); text(x, 'LOT 4471-09', 385, 405, 15, '#111', null, 0, false); text(x, '24 PCS', 90, 380, 40, '#3e2a14');
  grime(x, r, 1.2); scuffs(x, r, 20, 512, 512, .25, '70,50,20');
}
function drawDetail(x, r) { x.fillStyle = '#ececec'; x.fillRect(0, 0, 512, 512); blot(x, r, 40, ['255,255,255'], 30, 110, .25); blot(x, r, 46, ['90,85,80'], 30, 130, .11); dust(x, r, 5000, 512, 512, .09, 3); for (let i = 0; i < 220; i++) { x.fillStyle = r() < .5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.1)'; x.fillRect(r() * 512, r() * 512, 60 + r() * 100, 1.5); } drips(x, r, 40, 512, 512, '40,30,20', .14); }

// ---------- floor ----------
function drawFloor(x, r) {
  const N = 8, T = 64; for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const v = r(), l = 70 + (v * 7) + ((a + b) % 2 ? 2 : -2); x.fillStyle = hsl(38 + r() * 6, 16 + r() * 8, l); x.fillRect(a * T, b * T, T, T); x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1.2; x.strokeRect(a * T + 1.5, b * T + 1.5, T - 3, T - 3);
    for (let i = 0; i < 26; i++) { x.fillStyle = r() < .5 ? 'rgba(100,90,75,.35)' : 'rgba(255,252,240,.5)'; x.fillRect(a * T + r() * T, b * T + r() * T, 1 + r() * 3, 1 + r() * 2); } }
  x.fillStyle = 'rgba(40,35,30,.7)'; for (let i = 0; i <= N; i++) { x.fillRect(i * T - 1, 0, 2, 512); x.fillRect(0, i * T - 1, 512, 2); }
  blot(x, r, 20, ['60,50,36', '30,28,26'], 25, 90, .16); blot(x, r, 10, ['180,160,120'], 30, 80, .1); scuffs(x, r, 90, 512, 512, .3, '50,40,35'); dust(x, r, 1400, 512, 512, .09, 2);
  x.strokeStyle = 'rgba(30,25,20,.55)'; x.lineWidth = 1; for (let i = 0; i < 5; i++) { let X = r() * 512, Y = r() * 512; x.beginPath(); x.moveTo(X, Y); for (let k = 0; k < 7; k++) { X += (r() - .5) * 18; Y += (r() - .2) * 14; x.lineTo(X, Y); } x.stroke(); }
}
function drawFloorDecal(x, r) { // covers the whole 60 x 60 m floor (512 px => 11.7 cm / px): wear lanes, big stains, wall-edge grime, dropped stuff
  const P = v => (v + 30) / 60 * 512; x.clearRect(0, 0, 512, 512);
  const lane = (x0, z0, x1, z1, w, a) => { x.lineCap = 'round'; x.strokeStyle = 'rgba(55,45,35,' + a + ')'; x.lineWidth = w; x.beginPath(); x.moveTo(P(x0), P(z0)); x.lineTo(P(x1), P(z1)); x.stroke(); };
  for (const zz of [-20, -16, -12, -8.5]) { lane(-27, zz, -9, zz, 26, .1); lane(9, zz, 27, zz, 26, .1); } lane(0, -21, 0, 28, 34, .12); lane(-27, 12, 27, 12, 30, .09); lane(-7, 18, 7, 18, 20, .1);
  blot(x, r, 24, ['70,55,38', '40,34,30'], 10, 38, .22); blot(x, r, 10, ['160,150,120'], 10, 40, .14); blot(x, r, 6, ['30,22,16'], 8, 22, .3);
  for (const [a, b, c, d] of [[0, 0, 512, 0], [0, 512, 512, 512], [0, 0, 0, 512], [512, 0, 512, 512]]) { const g = x.createLinearGradient(a, b, a === 0 && c === 0 ? 40 : a === 512 && c === 512 ? 472 : a, b === 0 && d === 0 ? 40 : b === 512 && d === 512 ? 472 : b); g.addColorStop(0, 'rgba(25,20,15,.4)'); g.addColorStop(1, 'rgba(25,20,15,0)'); x.fillStyle = g; x.fillRect(Math.min(a, c), Math.min(b, d), Math.max(Math.abs(c - a), 40), Math.max(Math.abs(d - b), 40)); }
  for (let i = 0; i < 70; i++) { x.fillStyle = pick(r, ['rgba(220,60,60,.7)', 'rgba(60,120,220,.7)', 'rgba(240,210,60,.7)', 'rgba(255,255,255,.6)']); x.fillRect(r() * 512, r() * 512, 2, 2); } scuffs(x, r, 50, 512, 512, .25, '35,30,25');
}
// ---------- walls ----------
function drawWallPaint(x, r) {
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#a9c9d6'); g.addColorStop(1, '#9bbdcc'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); blot(x, r, 14, ['255,255,255'], 40, 110, .07); blot(x, r, 8, ['70,95,110'], 40, 120, .1);
  x.fillStyle = '#e4e1d6'; x.fillRect(0, 316, 512, 12); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 328, 512, 3);
  x.fillStyle = '#3d6a86'; x.fillRect(0, 331, 512, 181); x.fillStyle = 'rgba(0,0,0,.14)'; for (let X = 0; X < 512; X += 64) x.fillRect(X, 331, 2, 181); x.fillStyle = '#d7d4c8'; x.fillRect(0, 486, 512, 26); x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, 486, 512, 2);
  x.fillStyle = '#f2eee0'; x.fillRect(440, 150, 46, 330); for (let i = 0; i <= 11; i++) { x.fillStyle = '#444'; x.fillRect(440, 150 + i * 30, i % 2 ? 14 : 26, 1.5); if (!(i % 2)) text(x, String(i * 10 + 80), 470, 152 + i * 30, 9, '#333', null, 0, false); }
  for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(60 + i * 100 + r() * 30, 80 + r() * 140, 22, 22); }
  x.fillStyle = '#e8e4d8'; x.fillRect(200, 400, 22, 32); x.fillStyle = '#777'; x.fillRect(206, 408, 4, 6); x.fillRect(206, 418, 4, 6);
  blot(x, r, 4, ['120,95,50'], 40, 90, .22, 512, 512, .7); drips(x, r, 14, 512, 512, '90,70,40', .22, 0, 300); scuffs(x, r, 60, 512, 512, .3, '240,240,230'); scuffs(x, r, 60, 512, 330 + 180, .26, '20,30,40'); grime(x, r, 1.1); vignette(x, 512, 512, .18);
}
function drawWallToys(x, r) {
  x.fillStyle = '#b8473f'; x.fillRect(0, 0, 512, 512); lit(x, 0, 0, 512, 512, .12); x.fillStyle = '#f4efe2'; x.fillRect(30, 30, 452, 72); x.strokeStyle = '#7a1d19'; x.lineWidth = 5; x.strokeRect(30, 30, 452, 72); text(x, 'ACTION & ADVENTURE', 256, 66, 38, '#7a1d19');
  x.fillStyle = '#8f9aa0'; x.fillRect(0, 130, 512, 382); for (let a = 0; a < 32; a++) for (let b = 0; b < 24; b++) { x.fillStyle = 'rgba(30,35,40,.55)'; x.fillRect(a * 16 + 7, 134 + b * 16 + 7, 2.5, 2.5); }
  for (let row = 0; row < 5; row++) { let X = 8; while (X < 490) { const w = 34 + r() * 18, h = 56 + r() * 20, Y = 140 + row * 74; if (r() < .12) { X += w; continue; } x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(X + w / 2 - 1, Y - 6, 2, 8); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(X + 3, Y + 4, w, h); product(x, r, X, Y, w, h, row % 2 ? 'boxes' : 'dolls'); X += w + 5 + r() * 6; } x.fillStyle = '#ffe14a'; x.fillRect(0, 140 + row * 74 + 70, 512, 3); }
  blot(x, r, 14, ['35,28,22'], 30, 100, .13); dust(x, r, 900, 512, 512, .1, 2); drips(x, r, 12, 512, 512, '50,40,30', .14); grime(x, r, .8); vignette(x, 512, 512, .2);
}
function drawWallMural(x, r) {
  const sky = x.createLinearGradient(0, 0, 0, 340); sky.addColorStop(0, '#7fb6dc'); sky.addColorStop(1, '#e9e1b8'); x.fillStyle = sky; x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#f2c14a'; x.beginPath(); x.arc(410, 100, 50, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.88)'; for (const [cx, cy, rr] of [[90, 90, 36], [128, 78, 46], [172, 92, 34], [300, 150, 30], [330, 140, 40], [366, 154, 28]]) { x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); }
  ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 11; x.globalAlpha = .85; x.beginPath(); x.arc(160, 340, 180 - i * 11, Math.PI, 0); x.stroke(); }); x.globalAlpha = 1;
  const hill = (c, y0, amp, ph) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, 512); for (let X = 0; X <= 512; X += 8) x.lineTo(X, y0 + Math.sin(X / 70 + ph) * amp); x.lineTo(512, 512); x.closePath(); x.fill(); }; hill('#5a9e6a', 335, 24, 0); hill('#43875a', 385, 22, 2); hill('#2f6e45', 435, 18, 4);
  x.fillStyle = '#5b4028'; x.fillRect(66, 350, 20, 80); x.fillStyle = '#2f6e3a'; x.beginPath(); x.arc(76, 336, 48, 0, 7); x.fill(); x.fillStyle = '#c0392b'; for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(54 + r() * 44, 318 + r() * 38, 5, 0, 7); x.fill(); }
  [[320, 330, '#b5483d'], [388, 346, '#d9b14a'], [446, 332, '#4f7fb0']].forEach(([X, Y, c]) => { x.fillStyle = c; x.fillRect(X, Y, 42, 34); poly(x, [[X - 5, Y], [X + 21, Y - 24], [X + 47, Y]], '#6e2f1a'); x.fillStyle = '#f2ead5'; x.fillRect(X + 15, Y + 14, 12, 20); });
  x.fillStyle = '#8c2a22'; x.fillRect(32, 440, 448, 50); x.fillStyle = '#f2c14a'; x.fillRect(32, 440, 448, 6); text(x, 'WELCOME TO QUIET FALLS TOYS', 256, 468, 28, '#f6efe0', '#3d0f0c', 4);
  for (let i = 0; i < 500; i++) { x.fillStyle = r() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)'; x.fillRect(r() * 512, r() * 512, 3, 40 + r() * 60); } x.fillStyle = 'rgba(206,196,170,.2)'; x.fillRect(0, 0, 512, 512); drips(x, r, 16, 512, 512, '70,55,35', .2, 0, 300); grime(x, r, 1.2);
}
function drawWallPoster(x, r) {
  x.fillStyle = '#cdbfa8'; x.fillRect(0, 0, 512, 512); blot(x, r, 14, ['255,255,255'], 40, 100, .08); x.fillStyle = '#7e8b86'; x.fillRect(0, 380, 512, 132); lit(x, 0, 380, 512, 132, .1);
  const TT = [['MEGA', 'SALE', '#e53935', '#fff'], ['CLOSING', 'DOWN', '#111', '#ffd400'], ['TOY', 'FAIR', '#1565c0', '#fff'], ['BACK TO', 'SCHOOL', '#2e7d32', '#ffeb3b'], ['HOLIDAY', 'DEALS', '#c62828', '#fff'], ['70%', 'OFF', '#ff6f00', '#111'], ['LAYAWAY', 'NOW', '#6a1b9a', '#fff'], ['KIDS CLUB', 'JOIN', '#00838f', '#fff']];
  for (let i = 0; i < 8; i++) { const X = 14 + (i % 4) * 124 + r() * 6, Y = i < 4 ? 28 + r() * 10 : 210 + r() * 10, W = 108, H = 150 + r() * 20, t = TT[i];
    x.save(); x.translate(X + W / 2, Y + H / 2); x.rotate((r() - .5) * .05); x.translate(-W / 2, -H / 2); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(4, 5, W, H); x.fillStyle = t[2]; x.fillRect(0, 0, W, H);
    const g = x.createRadialGradient(W / 2, H * .42, 4, W / 2, H * .42, W * .7); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(W / 2, H * .36, W * .2, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.arc(W / 2 + 4, H * .36 + 6, W * .2, 0, 7); x.fill();
    text(x, t[0], W / 2, H * .66, 21, t[3], 'rgba(0,0,0,.4)', 3); text(x, t[1], W / 2, H * .82, 24, t[3], 'rgba(0,0,0,.4)', 3); x.fillStyle = 'rgba(226,214,180,.8)'; x.fillRect(W / 2 - 18, -6, 36, 12); if (r() < .4) { x.fillStyle = 'rgba(205,191,168,.95)'; poly(x, [[W, H], [W - 26, H], [W, H - 30]], null); x.fillRect(W - 24, H - 24, 24, 24); } lit(x, 0, 0, W, H, .18); x.restore(); }
  blot(x, r, 8, ['60,48,30'], 40, 110, .15); drips(x, r, 12, 512, 512, '70,55,40', .16, 0, 380); grime(x, r, 1);
}
function drawCinder(x, r) {
  x.fillStyle = '#6e7074'; x.fillRect(0, 0, 512, 512); for (let row = 0; row < 24; row++) for (let c = -1; c < 9; c++) { const X = c * 64 + (row % 2 ? 32 : 0), Y = row * 21.3; x.fillStyle = hsl(210, 4 + r() * 4, 52 + r() * 12); x.fillRect(X + 2, Y + 2, 60, 18); for (let k = 0; k < 14; k++) { x.fillStyle = r() < .5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.1)'; x.fillRect(X + r() * 60, Y + r() * 18, 2, 2); } }
  x.fillStyle = '#ffd400'; x.fillRect(0, 440, 512, 34); x.fillStyle = '#111'; for (let X = -40; X < 560; X += 56) { x.beginPath(); x.moveTo(X, 474); x.lineTo(X + 28, 474); x.lineTo(X + 56, 440); x.lineTo(X + 28, 440); x.fill(); }
  x.fillStyle = 'rgba(240,240,235,.85)'; x.fillRect(44, 48, 250, 92); text(x, 'STOCK ROOM', 169, 80, 40, '#222'); text(x, 'EMPLOYEES ONLY', 169, 118, 24, '#b71c1c', null, 0, false);
  x.fillStyle = '#c62828'; x.fillRect(360, 70, 70, 100); x.fillStyle = '#eee'; x.fillRect(372, 84, 46, 20); text(x, 'FIRE', 395, 130, 18, '#fff'); x.fillStyle = '#1b5e20'; x.fillRect(340, 220, 120, 56); text(x, 'EXIT', 400, 248, 30, '#fff'); text(x, 'AISLE 14', 150, 330, 52, 'rgba(250,250,250,.7)');
  grime(x, r, 1.6); drips(x, r, 20, 512, 512, '20,20,24', .18); vignette(x, 512, 512, .25);
}
function drawStorefront(x, r) {
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#0b1426'); g.addColorStop(.6, '#1d2c44'); g.addColorStop(1, '#0a0f18'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  const lg = x.createRadialGradient(400, 210, 0, 400, 210, 190); lg.addColorStop(0, 'rgba(255,200,110,.55)'); lg.addColorStop(1, 'rgba(255,200,110,0)'); x.fillStyle = lg; x.fillRect(200, 20, 312, 400); x.fillStyle = '#22262c'; x.fillRect(396, 150, 8, 280); x.fillStyle = '#ffd68a'; x.fillRect(380, 144, 40, 10);
  x.fillStyle = '#1c1c1e'; for (let X = 0; X < 512; X += 128) x.fillRect(X - 5, 0, 10, 512); x.fillRect(0, 0, 512, 22); x.fillRect(0, 440, 512, 72); x.fillStyle = 'rgba(160,170,180,.35)'; for (let X = 0; X < 512; X += 128) x.fillRect(X + 4, 22, 2, 418);
  x.strokeStyle = 'rgba(150,160,170,.38)'; x.lineWidth = 1.6; for (let X = 0; X <= 512; X += 14) { x.beginPath(); x.moveTo(X, 22); x.lineTo(X, 440); x.stroke(); } for (let Y = 22; Y <= 440; Y += 14) { x.beginPath(); x.moveTo(0, Y); x.lineTo(512, Y); x.stroke(); }
  text(x, 'QUIET FALLS TOYS', 256, 90, 40, 'rgba(235,205,120,.75)', 'rgba(0,0,0,.4)', 3); x.fillStyle = '#b71c1c'; x.fillRect(176, 270, 160, 60); x.fillStyle = '#f2f2f2'; x.fillRect(180, 274, 152, 52); text(x, 'SORRY', 256, 292, 22, '#b71c1c'); text(x, "WE'RE CLOSED", 256, 314, 17, '#222');
  blot(x, r, 10, ['120,140,170'], 40, 120, .08); for (let i = 0; i < 26; i++) { x.strokeStyle = 'rgba(255,255,255,.07)'; x.lineWidth = 2 + r() * 4; x.beginPath(); const X = r() * 512; x.moveTo(X, 22); x.lineTo(X - 60, 440); x.stroke(); } grime(x, r, 1.2); drips(x, r, 30, 512, 512, '15,18,24', .4, 22, 440);
}
function drawDollhouse(x, r) {
  x.fillStyle = '#3d2f26'; x.fillRect(0, 0, 512, 512); const WP = [['#e7b8c6', '#d99aae'], ['#a9cfe0', '#8bb7cb'], ['#e7d9a0', '#d4c47c'], ['#b9d9b0', '#9cc592']];
  for (let i = 0; i < 4; i++) { const X = (i % 2) * 250 + 8, Y = ((i / 2) | 0) * 236 + 20, W = 240, H = 224; x.fillStyle = WP[i][0]; x.fillRect(X, Y, W, H); x.fillStyle = WP[i][1]; for (let s = 0; s < W; s += 22) x.fillRect(X + s, Y, 9, H - 28); x.fillStyle = '#9a6b3e'; x.fillRect(X, Y + H - 28, W, 28);
    x.fillStyle = '#f3efe2'; x.fillRect(X + 150, Y + 36, 64, 72); x.fillStyle = '#9fc4e8'; x.fillRect(X + 155, Y + 41, 54, 62); x.fillStyle = '#f3efe2'; x.fillRect(X + 180, Y + 41, 4, 62); x.fillRect(X + 155, Y + 70, 54, 4);
    const f = ['#8d3b3b', '#3b6d8d', '#c8a24a', '#5b8d3b'][i]; x.fillStyle = f; x.fillRect(X + 24, Y + H - 90, 90, 62); x.fillRect(X + 20, Y + H - 110, 98, 26); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(X + 24, Y + H - 34, 90, 6); }
  x.fillStyle = '#6b4a2f'; x.fillRect(0, 0, 512, 14); x.fillRect(0, 238, 512, 10); x.fillRect(244, 0, 10, 512); grime(x, r, 1.3); vignette(x, 512, 512, .25);
}
function drawSigns(x, r) { // 2 columns x 4 rows of 256 x 128 hanging aisle signs
  const S = [['BOARD GAMES', '#1565c0', 12], ['ACTION FIGURES', '#c62828', 13], ['DOLLS', '#ad1457', 14], ['BUILDING SETS', '#ef6c00', 15], ['OUTDOORS', '#2e7d32', 16], ['PLUSH', '#6a1b9a', 17], ['CHECKOUT', '#263238', 1], ['CLEARANCE', '#d84315', 18]];
  S.forEach((s, i) => { const X = (i % 2) * 256, Y = ((i / 2) | 0) * 128; x.fillStyle = '#d9dcdf'; x.fillRect(X, Y, 256, 128); x.fillStyle = s[1]; x.fillRect(X + 6, Y + 8, 244, 100); lit(x, X + 6, Y + 8, 244, 100, .3); x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.arc(X + 40, Y + 58, 26, 0, 7); x.fill(); text(x, String(s[2]), X + 40, Y + 59, 28, s[1]); text(x, s[0], X + 154, Y + 58, s[0].length > 11 ? 23 : 30, '#fff'); x.fillStyle = '#4a4f55'; x.fillRect(X + 40, Y, 4, 8); x.fillRect(X + 212, Y, 4, 8); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(X, Y + 108, 256, 20); });
  grime(x, r, .7);
}
function drawCeiling(x, r) {
  const N = 8, T = 64; for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { x.fillStyle = hsl(48, 8 + r() * 6, 78 + r() * 9); x.fillRect(a * T, b * T, T, T); for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(70,64,50,' + (.25 + r() * .3) + ')'; x.fillRect(a * T + r() * T, b * T + r() * T, 1.4, 1.4); } if (r() < .22) blot(x, r, 1, ['120,90,40'], 16, 30, .4, 512, 512); }
  blot(x, r, 6, ['110,85,40'], 20, 60, .16); x.fillStyle = '#e8e8e4'; for (let i = 0; i <= N; i++) { x.fillRect(i * T - 2, 0, 4, 512); x.fillRect(0, i * T - 2, 512, 4); } x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i <= N; i++) { x.fillRect(i * T + 2, 0, 1.5, 512); x.fillRect(0, i * T + 2, 512, 1.5); } dust(x, r, 1200, 512, 512, .08);
}
function drawBanner(x, r) { // lit shop sign, 512 x 128
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#d32f2f'); g.addColorStop(1, '#8e1b1b'); x.fillStyle = g; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#ffe9a8'; x.lineWidth = 5; x.strokeRect(6, 6, 500, 116);
  text(x, 'QUIET FALLS', 256, 44, 44, '#fff3c4', '#4a0b0b', 6); text(x, 'T O Y S', 256, 92, 40, '#ffd34a', '#4a0b0b', 5); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 100, 512, 28); dust(x, r, 400, 512, 128, .12, 2);
}
const DRAW = {
  floor: [drawFloor, 512], floorDecal: [drawFloorDecal, 512], wallPaint: [drawWallPaint, 256], wallToys: [drawWallToys, 512], wallMural: [drawWallMural, 256], wallPoster: [drawWallPoster, 256], cinder: [drawCinder, 256], storefront: [drawStorefront, 512],
  shelfBoxes: [(x, r) => drawShelf(x, r, 'boxes'), 512], shelfDolls: [(x, r) => drawShelf(x, r, 'dolls'), 512], shelfGames: [(x, r) => drawShelf(x, r, 'games'), 512], shelfEmpty: [(x, r) => drawShelf(x, r, 'empty'), 512],
  dollhouse: [drawDollhouse, 256], signs: [drawSigns, 256], ceiling: [drawCeiling, 256], banner: [drawBanner, 512], cartons: [drawCartons, 256], detail: [drawDetail, 256],
};
/** -> { tex: { floor, floorDecal, wallPaint, wallToys, wallMural, wallPoster, cinder, storefront, shelfBoxes, shelfDolls, shelfGames, shelfEmpty, dollhouse, signs, ceiling, banner, cartons, detail }, bytes, dispose() } */
export function makeToyStoreTextures(quality = 'high') {
  const tex = {}; let seed = 31337, bytes = 0;
  for (const name of Object.keys(DRAW)) {
    const [fn, hi] = DRAW[name]; const S = quality === 'low' ? 256 : hi, H = name === 'banner' ? S / 4 : S; const cv = document.createElement('canvas'); cv.width = S; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true }); x.scale(S / 512, S / 512);
    fn(x, rng(seed += 7919)); bytes += S * H * 4;
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.userData.keepCpu = true; t.userData.arena = name;
    if (name === 'floor') { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); } if (name === 'ceiling') { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 12); } if (name === 'detail') { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    tex[name] = t;
  }
  return { tex, bytes, dispose() { for (const t of Object.values(tex)) { try { const im = t.image; t.dispose(); if (im && im.width) { im.width = 1; im.height = 1; } } catch (e) { /* gl */ } } } };
}
