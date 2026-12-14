// Paint & Prop Hunt progression (Lone Keem Studios, original code): XP + levels 1-50, realistic paint jobs / trails / prop finishes,
// daily challenges, win streak + first-win bonus, end-of-match MVP + XP bar. Saved locally only (own key + .bak, same JSON-in-localStorage
// pattern as profile.js / tournament.js). No server writes.
// Phone budget: no lights; trail = fixed pool of 18 small meshes (shared geometry, created once per visit, freed in dispose());
// prop finishes = one shared material per finish (cached, freed in dispose()); pattern previews are 40 px canvases in the DOM only.
import * as THREE from 'three';

const KEY = 'atq.ph.prog.v1';
const LS = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const rd = k => { try { return JSON.parse((LS && LS.getItem(k)) || 'null'); } catch (e) { return null; } };
const wr = (k, v) => { try { const j = JSON.stringify(v); LS.setItem(k, j); LS.setItem(k + '.bak', j); } catch (e) { /* full / private */ } };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- levels ----------
export const MAX_LVL = 50;
/** XP needed to go from level L to L+1: fast early (80, 110, 140 ...), capped growth later */
export const xpNeed = L => Math.round(80 + (L - 1) * 30 + Math.max(0, L - 15) * 20);
export function levelOf(xp) { let L = 1, x = Math.max(0, xp | 0); while (L < MAX_LVL && x >= xpNeed(L)) { x -= xpNeed(L); L++; } return { lvl: L, into: x, need: L >= MAX_LVL ? 0 : xpNeed(L) }; }

// ---------- unlockables (realistic finishes) ----------
// mt: material tweak for the mannequin (metalness / roughness) so metal finishes catch the light
export const PATTERNS = [
  { id: 'none', n: 'Bare Primer', lvl: 1, d: 'Plain white primer — paint it yourself' },
  { id: 'woodland', n: 'Woodland Camo', lvl: 1, d: 'Classic four-colour forest camouflage' },
  { id: 'desert', n: 'Desert Camo', lvl: 3, d: 'Three-tone sand with rock flecks' },
  { id: 'urban', n: 'Urban Camo', lvl: 5, d: 'Concrete greys for walls and streets' },
  { id: 'digital', n: 'Digital Camo', lvl: 8, d: 'Pixel-cluster combat pattern' },
  { id: 'tiger', n: 'Tiger Stripe', lvl: 11, d: 'Brushed jungle stripes' },
  { id: 'snow', n: 'Snow Camo', lvl: 14, d: 'Arctic white with grey breakup' },
  { id: 'brick', n: 'Brick Wall', lvl: 17, d: 'Painted brick with mortar lines', cash: 900 },
  { id: 'spray', n: 'Spray Fade', lvl: 20, d: 'Two-tone aerosol fade with overspray', cash: 1200 },
  { id: 'steel', n: 'Brushed Steel', lvl: 24, d: 'Satin metal with brushed grain', mt: { metalness: .4, roughness: .4 }, cash: 1600 },
  { id: 'carbon', n: 'Carbon Fiber', lvl: 28, d: 'Woven twill with clear coat', mt: { metalness: .1, roughness: .3 }, cash: 2200 },
  { id: 'rust', n: 'Rust Patina', lvl: 32, d: 'Weathered iron, pitted and flaking', mt: { metalness: .35, roughness: .92 } },
  { id: 'gold', n: 'Gold Leaf', lvl: 40, d: 'Polished metallic gold with sheen', mt: { metalness: .45, roughness: .3 } },
  { id: 'chrome', n: 'Mirror Chrome', lvl: 48, d: 'Show-car chrome finish', mt: { metalness: .5, roughness: .15 } },
];
export const TRAILS = [
  { id: 'none', n: 'No Trail', lvl: 1, d: 'Leave nothing behind' },
  { id: 'drips', n: 'Wet Paint Drips', lvl: 4, d: 'Glossy drops land on the floor and dry' },
  { id: 'mist', n: 'Spray Mist', lvl: 9, d: 'A soft aerosol haze as you move' },
  { id: 'splatter', n: 'Paint Splatter', lvl: 16, d: 'Flicked spatter like a loaded brush', cash: 1400 },
  { id: 'chalk', n: 'Chalk Dust', lvl: 26, d: 'Fine powder puffs from your steps', cash: 1800 },
];
export const SKINS = [
  { id: 'stock', n: 'Factory Stock', lvl: 1, d: 'The prop as it comes' },
  { id: 'olive', n: 'Olive Drab', lvl: 6, d: 'Military painted metal', m: { color: '#4b5320', metalness: .3, roughness: .62 } },
  { id: 'matte', n: 'Matte Black', lvl: 10, d: 'Flat black powder coat', m: { color: '#1c1d1f', metalness: .2, roughness: .9 } },
  { id: 'rusted', n: 'Rusted', lvl: 13, d: 'Corroded and weathered', m: { color: '#ffffff', metalness: .3, roughness: .95, tex: 'rust' } },
  { id: 'worn', n: 'Worn Paint', lvl: 19, d: 'Chipped red paint over bare metal', m: { color: '#ffffff', metalness: .45, roughness: .7, tex: 'worn' }, cash: 1000 },
  { id: 'chrome', n: 'Chrome', lvl: 30, d: 'Polished mirror chrome', m: { color: '#e6e9ee', metalness: .5, roughness: .15 }, cash: 2500 },
  { id: 'gold', n: 'Gold Plated', lvl: 42, d: 'Heavy gold plating', m: { color: '#e0b546', metalness: .5, roughness: .28 } },
];
const CAT = { pattern: PATTERNS, trail: TRAILS, propSkin: SKINS };
const findItem = (cat, id) => (CAT[cat] || []).find(q => q.id === id);

// ---------- procedural paint jobs (128 px canvas, 4 x 4 atlas of 32 px cells, patterns drawn at body scale) ----------
function blob(x, r, cx, cy, rad, col) { x.fillStyle = col; x.beginPath(); const n = 11, ph = r() * 6.28, a1 = .25 + r() * .2, a2 = .12 + r() * .12; for (let i = 0; i <= n; i++) { const a = i / n * 6.283; const rr = rad * (1 + a1 * Math.sin(a * 2 + ph) + a2 * Math.sin(a * 5 + ph * 2)); const px = cx + Math.cos(a) * rr * 1.35, py = cy + Math.sin(a) * rr * .8; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); x.fill(); }
function grain(x, r, amt, W) { const im = x.getImageData(0, 0, W, W), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - .5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(im, 0, 0); }
function camo(x, r, W, base, cols, size, count) { x.fillStyle = base; x.fillRect(0, 0, W, W); for (const c of cols) for (let i = 0; i < count; i++) blob(x, r, r() * W, r() * W, size * (.55 + r() * .7), c); }
export function drawPattern(x, id, W = 128, seed = 7) {
  const r = rng(hash(id) ^ seed), s = W / 128;
  if (id === 'woodland') { camo(x, r, W, '#7b7550', ['#4d5a2f', '#6a4a2c', '#2a2a22'], 6 * s, 26); grain(x, r, 14, W); }
  else if (id === 'desert') { camo(x, r, W, '#cdb68c', ['#a98e63', '#8a6f4b'], 8 * s, 18); for (let i = 0; i < 120; i++) { x.fillStyle = r() < .5 ? '#3d3127' : '#efe6d2'; x.fillRect(r() * W, r() * W, 1.2 * s, 1.2 * s); } grain(x, r, 12, W); }
  else if (id === 'urban') { camo(x, r, W, '#9a9c9e', ['#6c6f72', '#3b3e41', '#c6c8ca'], 6 * s, 22); grain(x, r, 16, W); }
  else if (id === 'digital') { const P = Math.max(1, Math.round(2 * s)); const cols = ['#7d7a55', '#55623a', '#6b5136', '#2b2b25']; const g = 4 * P; for (let y = 0; y < W; y += P) for (let xx = 0; xx < W; xx += P) { const cx = Math.floor(xx / g), cy = Math.floor(y / g); const v = (Math.sin(cx * 1.7 + cy * .9) + Math.sin(cx * .53 - cy * 1.31 + 2) + r() * 1.4) ; x.fillStyle = cols[Math.max(0, Math.min(3, Math.floor((v + 2) / 1.35)))]; x.fillRect(xx, y, P, P); } }
  else if (id === 'tiger') { x.fillStyle = '#7a7c4e'; x.fillRect(0, 0, W, W); x.lineCap = 'round'; for (let i = 0; i < 70; i++) { x.strokeStyle = r() < .6 ? '#23251c' : '#4f5a2c'; x.lineWidth = (1 + r() * 2.4) * s; const y0 = r() * W, x0 = r() * W, L = (6 + r() * 14) * s; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(x0 + L / 2, y0 + (r() - .5) * 3 * s, x0 + L, y0 + (r() - .5) * 2 * s); x.stroke(); } grain(x, r, 12, W); }
  else if (id === 'snow') { camo(x, r, W, '#eef0f1', ['#b9bec3', '#8b9197'], 5 * s, 16); grain(x, r, 8, W); }
  else if (id === 'brick') { x.fillStyle = '#bfb8ad'; x.fillRect(0, 0, W, W); const bh = 4 * s, bw = 9 * s; for (let y = 0, row = 0; y < W; y += bh, row++) for (let xx = -(row % 2) * bw / 2; xx < W; xx += bw) { const t = r(); x.fillStyle = 'rgb(' + (140 + t * 40 | 0) + ',' + (58 + t * 18 | 0) + ',' + (42 + t * 12 | 0) + ')'; x.fillRect(xx + .5 * s, y + .5 * s, bw - 1 * s, bh - 1 * s); } grain(x, r, 18, W); }
  else if (id === 'spray') { for (let c = 0; c < 16; c++) { const cx = (c % 4) * 32 * s, cy = Math.floor(c / 4) * 32 * s; const g = x.createLinearGradient(cx, cy, cx, cy + 32 * s); g.addColorStop(0, '#16324f'); g.addColorStop(.45, '#16324f'); g.addColorStop(.75, '#4f8fbf'); g.addColorStop(1, '#bcd7ea'); x.fillStyle = g; x.fillRect(cx, cy, 32 * s, 32 * s); } for (let i = 0; i < 900; i++) { x.fillStyle = r() < .5 ? 'rgba(10,30,50,.35)' : 'rgba(220,235,245,.3)'; x.fillRect(r() * W, r() * W, .8 * s, .8 * s); } }
  else if (id === 'steel') { const g = x.createLinearGradient(0, 0, W, W); g.addColorStop(0, '#b9bec4'); g.addColorStop(.5, '#e2e5e8'); g.addColorStop(1, '#a3a9b0'); x.fillStyle = g; x.fillRect(0, 0, W, W); for (let i = 0; i < 260; i++) { x.strokeStyle = 'rgba(' + (r() < .5 ? '255,255,255' : '60,66,72') + ',' + (.08 + r() * .14) + ')'; x.lineWidth = .5 * s; const y = r() * W; x.beginPath(); x.moveTo(r() * W * .3, y); x.lineTo(W * (.7 + r() * .3), y + (r() - .5) * .6); x.stroke(); } }
  else if (id === 'carbon') { const P = Math.max(1, 2 * s); for (let y = 0; y < W; y += P) for (let xx = 0; xx < W; xx += P) { const a = ((xx / P + y / P) >> 1) % 2 === 0; const g = x.createLinearGradient(xx, y, a ? xx + P : xx, a ? y : y + P); g.addColorStop(0, '#1d1f23'); g.addColorStop(.5, a ? '#6a6f78' : '#4a4e55'); g.addColorStop(1, '#1d1f23'); x.fillStyle = g; x.fillRect(xx, y, P, P); } }
  else if (id === 'rust') { camo(x, r, W, '#7b4a2b', ['#9c5a2a', '#5b3420', '#b8743a', '#4a4440'], 4 * s, 26); for (let i = 0; i < 160; i++) { x.fillStyle = 'rgba(30,18,10,' + (.3 + r() * .4) + ')'; x.beginPath(); x.arc(r() * W, r() * W, (.4 + r() * 1) * s, 0, 6.28); x.fill(); } grain(x, r, 26, W); }
  else if (id === 'gold') { const g = x.createLinearGradient(0, 0, W * .3, W); g.addColorStop(0, '#8a6516'); g.addColorStop(.3, '#f3d27a'); g.addColorStop(.55, '#c99a2e'); g.addColorStop(.8, '#ffe9a8'); g.addColorStop(1, '#9c741f'); x.fillStyle = g; x.fillRect(0, 0, W, W); for (let i = 0; i < 160; i++) { x.strokeStyle = 'rgba(255,240,190,' + (.05 + r() * .12) + ')'; x.lineWidth = .5 * s; const y = r() * W; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y + (r() - .5)); x.stroke(); } }
  else if (id === 'chrome') { for (let c = 0; c < 16; c++) { const cx = (c % 4) * 32 * s, cy = Math.floor(c / 4) * 32 * s; const g = x.createLinearGradient(cx, cy, cx, cy + 32 * s); g.addColorStop(0, '#f7f9fb'); g.addColorStop(.42, '#9aa3ad'); g.addColorStop(.5, '#3d434a'); g.addColorStop(.62, '#c9d0d7'); g.addColorStop(1, '#ffffff'); x.fillStyle = g; x.fillRect(cx, cy, 32 * s, 32 * s); } }
  else { x.fillStyle = '#f2f1ee'; x.fillRect(0, 0, W, W); }
}
let texCache = {}; // small 64 px textures for prop finishes (shared, freed in dispose)
function finishTex(kind) { if (texCache[kind]) return texCache[kind]; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); const r = rng(hash(kind));
  if (kind === 'rust') drawPattern(x, 'rust', 64, 3); else { x.fillStyle = '#8f949a'; x.fillRect(0, 0, 64, 64); camo(x, r, 64, '#9b2a22', ['#8f949a', '#7b2019'], 4, 10); grain(x, r, 18, 64); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return (texCache[kind] = t); }

// ---------- daily challenges ----------
export const CHALLENGES = [
  { id: 'survive3', n: 'Survive 3 rounds as a hider', goal: 3, cash: 400, xp: 120 },
  { id: 'catch5', n: 'Catch 5 hiders', goal: 5, cash: 450, xp: 130 },
  { id: 'taunt4', n: 'Taunt 4 times and survive', goal: 4, cash: 350, xp: 110 },
  { id: 'camoWin', n: 'Win as a hider after using Auto-Camo', goal: 1, cash: 300, xp: 100 },
  { id: 'late', n: 'Tag a hider in the last 30 seconds', goal: 1, cash: 350, xp: 110 },
  { id: 'play5', n: 'Play 5 rounds', goal: 5, cash: 300, xp: 100 },
  { id: 'prop2', n: 'Survive 2 rounds disguised as a prop', goal: 2, cash: 350, xp: 110 },
  { id: 'hwin2', n: 'Win 2 rounds as a hunter', goal: 2, cash: 400, xp: 120 },
  { id: 'pattern', n: 'Survive a round wearing a paint job', goal: 1, cash: 250, xp: 90 },
];
export const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export function dailyFor(day) { const r = rng(hash('phdaily' + day)); const pool = CHALLENGES.map(c => c.id); const out = []; while (out.length < 3) { const i = Math.floor(r() * pool.length); out.push(pool.splice(i, 1)[0]); } return out; }

// ---------- save ----------
const fresh = () => ({ v: 1, xp: 0, owned: [], equipped: { pattern: 'woodland', trail: 'none', propSkin: 'stock' }, seen: [], daily: null, streak: 0, bestStreak: 0, firstWin: '', tot: { rounds: 0, wins: 0, catches: 0, survives: 0, taunts: 0 } });
export function loadProg() { let s = rd(KEY) || rd(KEY + '.bak'); if (!s || typeof s !== 'object') s = fresh(); const f = fresh();
  s = Object.assign(f, s); s.xp = Math.max(0, +s.xp || 0); s.owned = Array.isArray(s.owned) ? s.owned.filter(x => typeof x === 'string') : []; s.seen = Array.isArray(s.seen) ? s.seen : [];
  s.equipped = Object.assign(fresh().equipped, s.equipped || {}); for (const c of Object.keys(CAT)) if (!findItem(c, s.equipped[c])) s.equipped[c] = fresh().equipped[c];
  s.tot = Object.assign(fresh().tot, s.tot || {}); s.streak |= 0; s.bestStreak |= 0; return s; }
const itemKey = (cat, id) => cat + ':' + id;

const CSS = `
#phLvl{position:absolute;left:210px;top:8px;z-index:31;display:none;align-items:center;gap:6px;padding:3px 9px 3px 4px;border-radius:9px;background:#0d0f13cc;border:1px solid #ffffff2a;color:#e9edf2;font:700 11px system-ui,sans-serif;cursor:pointer}
#phLvl .b{min-width:22px;height:22px;border-radius:6px;background:linear-gradient(#3b4250,#252a33);border:1px solid #c9a14a;color:#f1d58a;font:900 12px/22px system-ui;text-align:center}
#phLvl .x{width:56px;height:4px;border-radius:2px;background:#ffffff22;overflow:hidden}#phLvl .x i{display:block;height:100%;background:linear-gradient(90deg,#c9a14a,#f1d58a)}
#phLvl .dot,.phpG .dot{width:7px;height:7px;border-radius:50%;background:#ff4757;display:inline-block}
#phLvUp{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%) scale(.8);z-index:420;opacity:0;transition:all .35s cubic-bezier(.2,1.4,.4,1);pointer-events:none;text-align:center;font-family:system-ui;color:#fff;background:linear-gradient(#1b1f27f0,#101318f0);border:1px solid #c9a14a;border-radius:16px;padding:14px 26px;box-shadow:0 10px 40px #000a}
#phLvUp.on{opacity:1;transform:translate(-50%,-50%) scale(1)}#phLvUp .k{font:800 11px system-ui;letter-spacing:3px;color:#c9a14a}#phLvUp .n{font:900 46px/1.05 system-ui;color:#f1d58a;text-shadow:0 2px 12px #c9a14a66}#phLvUp .u{font:600 12px system-ui;opacity:.9;margin-top:4px}
#phProf{position:fixed;inset:0;z-index:410;display:flex;align-items:center;justify-content:center;background:#05070acc;font-family:system-ui;color:#e9edf2}
#phProf .card{width:min(800px,96vw);height:min(370px,94vh);background:linear-gradient(#171a20,#101216);border:1px solid #ffffff22;border-radius:14px;display:flex;flex-direction:column;overflow:hidden}
#phProf .hd{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid #ffffff14}#phProf .hd .t{font:900 15px system-ui;flex:1}#phProf .hd .lv{font:700 11px system-ui;opacity:.85}
#phProf .tabs{display:flex;gap:4px}#phProf .tabs button,#phProf .cl{padding:5px 10px;border-radius:8px;border:1px solid #ffffff26;background:#22262e;color:#e9edf2;font:700 11px system-ui}#phProf .tabs button.on{background:#c9a14a;color:#111;border-color:#c9a14a}
#phProf .bd{flex:1;overflow:auto;padding:8px 12px}#phProf h4{margin:6px 0 4px;font:800 11px system-ui;letter-spacing:1.5px;color:#9aa4b2;text-transform:uppercase}
.phpG{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:6px}
.phpG .it{position:relative;background:#1d2128;border:1px solid #ffffff1c;border-radius:10px;padding:5px;display:flex;gap:6px;align-items:center;font:700 10px system-ui;cursor:pointer}
.phpG .it canvas,.phpG .it .sw{width:34px;height:34px;border-radius:7px;flex:none;background:#2a2f37}.phpG .it.eq{border-color:#c9a14a;box-shadow:0 0 0 1px #c9a14a inset}.phpG .it.lk{opacity:.55}
.phpG .it small{display:block;font:600 9px system-ui;opacity:.75}.phpG .it .dot{position:absolute;right:5px;top:5px}
.phpCh{display:flex;align-items:center;gap:8px;background:#1d2128;border:1px solid #ffffff1c;border-radius:10px;padding:7px 9px;margin-bottom:5px;font:700 11px system-ui}
.phpCh .g{flex:1}.phpCh .pb{height:5px;border-radius:3px;background:#ffffff1c;margin-top:4px;overflow:hidden}.phpCh .pb i{display:block;height:100%;background:#4caf50}.phpCh .rw{font:700 10px system-ui;color:#9fd6a2;white-space:nowrap}
.phpCh button{padding:5px 10px;border-radius:8px;border:0;background:#4caf50;color:#08130a;font:900 11px system-ui}.phpCh button[disabled]{background:#33383f;color:#8b939d}
.phpSt{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.phpSt div{background:#1d2128;border-radius:10px;padding:7px;font:600 10px system-ui;opacity:.95}.phpSt b{display:block;font:900 17px system-ui;color:#f1d58a}
.phMvp{margin-top:8px;border-top:1px solid #ffffff1a;padding-top:6px}.phMvp .aw{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.phMvp .aw div{background:#ffffff0d;border-radius:9px;padding:5px 6px;font:600 10px system-ui;text-align:center}.phMvp .aw b{display:block;font:800 12px system-ui;color:#f1d58a;margin-top:2px}
.phMvp .xp{margin:7px 0 2px;font:800 11px system-ui;display:flex;justify-content:space-between}.phMvp .xb{height:7px;border-radius:4px;background:#ffffff1c;overflow:hidden}.phMvp .xb i{display:block;height:100%;width:0;background:linear-gradient(90deg,#c9a14a,#f1d58a);transition:width 1.4s cubic-bezier(.2,.8,.2,1)}
.phMvp .ln{font:600 10px system-ui;opacity:.85;margin-top:3px}.phMvp .chs{font:600 10px system-ui;margin-top:4px;color:#9fd6a2}
`;

/**
 * initPHProgress(ctx): ctx = { root (HUD mount), scene, toast, payCash(n, why), spendCash?(n) -> bool, cash?() -> number }
 * returns { onEvent, rewardsForRound, resultsHtml, afterResults, openProfile, closeProfile, getEquipped, applyPattern, skinProp, tick, hud, state, dispose }
 */
export function initPHProgress(ctx = {}) {
  let S = loadProg(); const save = () => wr(KEY, S);
  if (!document.getElementById('php-css')) { const s = document.createElement('style'); s.id = 'php-css'; s.textContent = CSS; document.head.append(s); }
  const mount = ctx.root || document.body; const els = [];
  const mk = (id, tag = 'div') => { const e = document.createElement(tag); e.id = id; mount.append(e); els.push(e); return e; };
  const toast = (m, t) => { try { ctx.toast && ctx.toast(m, t); } catch (e) { /* toast */ } };
  const L = () => levelOf(S.xp).lvl;
  const isUnlocked = (cat, it) => it.lvl <= L() || S.owned.includes(itemKey(cat, it.id));
  const isNew = (cat, it) => isUnlocked(cat, it) && it.lvl > 1 && !S.seen.includes(itemKey(cat, it.id));
  const anyNew = () => Object.keys(CAT).some(c => CAT[c].some(it => isNew(c, it)));
  const daily = () => { const day = dayKey(); if (!S.daily || S.daily.day !== day) { S.daily = { day, ids: dailyFor(day), prog: {}, claimed: {} }; save(); } return S.daily; };
  const bump = (id, n = 1) => { const d = daily(); if (!d.ids.includes(id) || d.claimed[id]) return false; const c = CHALLENGES.find(q => q.id === id); const before = d.prog[id] | 0; d.prog[id] = Math.min(c.goal, before + n); return d.prog[id] !== before; };
  // ---- HUD badge ----
  const badge = mk('phLvl'); badge.addEventListener('pointerdown', e => e.stopPropagation()); badge.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); badge.addEventListener('click', e => { e.stopPropagation(); openProfile(); });
  function hud(show = true) { const lv = levelOf(S.xp); badge.style.display = show ? 'flex' : 'none'; badge.innerHTML = '<span class="b">' + lv.lvl + '</span><span>Lv ' + lv.lvl + '<span class="x"><i style="width:' + (lv.need ? Math.round(lv.into / lv.need * 100) : 100) + '%"></i></span></span>' + (anyNew() || claimable() ? '<span class="dot"></span>' : ''); }
  const claimable = () => { const d = daily(); return d.ids.some(id => !d.claimed[id] && (d.prog[id] | 0) >= CHALLENGES.find(q => q.id === id).goal); };
  // ---- level up popup ----
  const pop = mk('phLvUp'); let popT = 0;
  function levelUpPopup(lvl, unlocked) { pop.innerHTML = '<div class="k">LEVEL UP</div><div class="n">' + lvl + '</div><div class="u">' + (unlocked.length ? 'Unlocked: ' + unlocked.map(esc).join(', ') : 'Keep going — new finishes ahead') + '</div>'; pop.classList.add('on'); clearTimeout(popT); popT = setTimeout(() => pop.classList.remove('on'), 4200); try { ctx.sfx && ctx.sfx('level'); } catch (e) { /* sfx */ } }
  const unlocksAt = lvl => Object.keys(CAT).flatMap(c => CAT[c].filter(it => it.lvl === lvl).map(it => it.n));
  function addXp(n) { const before = L(); S.xp += Math.max(0, Math.round(n)); const after = L(); const ups = []; for (let l = before + 1; l <= after; l++) ups.push(l); return ups; }
  // ---- per-round tracking (fed by propHunt events) ----
  let rd0 = null; const resetRound = () => { rd0 = { huntAt: 0, outAt: {}, taunts: {}, late: 0, autoCamo: false, patternUsed: false }; }; resetRound();
  function onEvent(name, d = {}) { try {
    if (name === 'hide') resetRound();
    else if (name === 'hunt') rd0.huntAt = performance.now();
    else if (name === 'out') { rd0.outAt[d.id] = performance.now(); if (d.byMe && d.left != null && d.left <= 30) rd0.late++; }
    else if (name === 'taunt') rd0.taunts[d.id] = (rd0.taunts[d.id] | 0) + 1;
    else if (name === 'autoCamo') rd0.autoCamo = true;
    else if (name === 'pattern') rd0.patternUsed = true;
  } catch (e) { /* stats */ } }
  /** my round result -> { xp, cash, lines[], ups[], chal[] }; saves; caller pays cash */
  function rewardsForRound(st = {}) { const lines = []; let xp = 0, cash = 0; const chal = []; const H = st.team === 'H', win = !!st.win;
    xp += 40; lines.push('Round played +40 XP');
    if (!H && st.survived) { xp += 60; lines.push('Survived +60 XP'); }
    if (win) { xp += 50; lines.push('Team win +50 XP'); }
    const c = st.catches | 0; if (c) { xp += c * 35; lines.push(c + ' catch' + (c > 1 ? 'es' : '') + ' +' + c * 35 + ' XP'); }
    const tn = st.taunts | 0; if (tn && st.survived) { xp += tn * 6; lines.push(tn + ' taunts survived +' + tn * 6 + ' XP'); }
    if (win) { S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak); if (S.streak >= 2) { const b = Math.min(250, 50 * (S.streak - 1)), bx = Math.round(xp * .1 * Math.min(5, S.streak - 1)); cash += b; xp += bx; lines.push('🔥 ' + S.streak + '-win streak +$' + b + ' +' + bx + ' XP'); } } else S.streak = 0;
    const day = dayKey(); if (win && S.firstWin !== day) { S.firstWin = day; xp += 100; cash += 200; lines.push('⭐ First win of the day +$200 +100 XP'); }
    S.tot.rounds++; if (win) S.tot.wins++; S.tot.catches += c; if (!H && st.survived) S.tot.survives++; S.tot.taunts += tn;
    const late = Math.max(st.late | 0, rd0.late | 0), camoUsed = !!(st.autoCamo || rd0.autoCamo), patUsed = !!(st.pattern || rd0.patternUsed);
    const P = (id, n) => { if (n > 0 && bump(id, n)) chal.push(id); };
    P('play5', 1); if (!H && st.survived) { P('survive3', 1); if (st.asProp) P('prop2', 1); if (patUsed) P('pattern', 1); if (tn) P('taunt4', tn); }
    P('catch5', c); if (!H && win && camoUsed) P('camoWin', 1); if (late) P('late', late); if (H && win) P('hwin2', 1);
    const ups = addXp(xp); save(); hud(true);
    const chTxt = chal.map(id => { const q = CHALLENGES.find(z => z.id === id), d = daily(); return q.n + ' ' + (d.prog[id] | 0) + '/' + q.goal; });
    last = { xp, cash, lines, ups, chal: chTxt, xpBefore: S.xp - xp }; return last; }
  let last = null;
  /** MVP + XP bar block for the results card. players: [{ id, name, team:'H'|'S', out, catches }] */
  function resultsHtml(players = [], rw = last) { const t0 = rd0.huntAt || performance.now(); const surv = id => rd0.outAt[id] ? Math.max(0, (rd0.outAt[id] - t0) / 1000) : 1e9;
    const hiders = players.filter(p => p.team === 'S'), hunters = players.filter(p => p.team === 'H');
    const best = hiders.slice().sort((a, b) => surv(b.id) - surv(a.id))[0], top = hunters.slice().sort((a, b) => (b.catches | 0) - (a.catches | 0))[0];
    const sneak = hiders.slice().sort((a, b) => ((rd0.taunts[b.id] | 0) + (b.out ? 0 : 1)) - ((rd0.taunts[a.id] | 0) + (a.out ? 0 : 1)))[0];
    const sv = p => { const s = surv(p.id); return s > 1e8 ? 'survived' : Math.round(s) + ' s'; };
    let h = '<div class="phMvp"><div class="aw"><div>🏅 Best Hider<b>' + (best ? esc(best.name) : '—') + '</b>' + (best ? sv(best) : '') + '</div><div>🎯 Top Hunter<b>' + (top ? esc(top.name) : '—') + '</b>' + (top ? (top.catches | 0) + ' catches' : '') + '</div><div>🤫 Sneakiest<b>' + (sneak ? esc(sneak.name) : '—') + '</b>' + (sneak ? (rd0.taunts[sneak.id] | 0) + ' taunts' : '') + '</div></div>';
    if (rw) { const a = levelOf(rw.xpBefore), b = levelOf(S.xp); const from = a.need ? a.into / a.need * 100 : 100, to = b.lvl > a.lvl ? 100 : (b.need ? b.into / b.need * 100 : 100);
      h += '<div class="xp"><span>Level ' + a.lvl + (b.lvl > a.lvl ? ' → ' + b.lvl : '') + '</span><span>+' + rw.xp + ' XP' + (rw.cash ? ' · +$' + rw.cash + ' bonus' : '') + '</span></div><div class="xb"><i data-from="' + from.toFixed(1) + '" data-to="' + to.toFixed(1) + '" style="width:' + from.toFixed(1) + '%"></i></div><div class="ln">' + rw.lines.map(esc).join(' · ') + '</div>' + (rw.chal.length ? '<div class="chs">✔ Daily progress: ' + rw.chal.map(esc).join(' · ') + '</div>' : ''); }
    return h + '</div>'; }
  /** call after the results card is in the DOM: animates the XP bar, shows level-up popups, binds a Locker button */
  function afterResults(card) { try { const i = card && card.querySelector('.phMvp .xb i'); if (i) requestAnimationFrame(() => requestAnimationFrame(() => { i.style.width = i.dataset.to + '%'; }));
    const lb = card && card.querySelector('#phLocker'); if (lb) lb.onclick = e => { e.stopPropagation(); openProfile(); };
    if (last && last.ups.length) { const u = last.ups; setTimeout(() => levelUpPopup(u[u.length - 1], u.flatMap(unlocksAt)), 1500); } } catch (e) { /* ui */ } }
  // ---- locker / daily / stats ----
  let prof = null, tab = 'locker';
  function closeProfile() { if (prof) { prof.remove(); prof = null; } hud(badge.style.display !== 'none'); }
  function openProfile(t) { if (t) tab = t; if (!prof) { prof = document.createElement('div'); prof.id = 'phProf'; document.body.append(prof); for (const ev of ['pointerdown', 'touchstart']) prof.addEventListener(ev, e => e.stopPropagation(), { passive: true }); prof.addEventListener('click', e => { e.stopPropagation(); if (e.target === prof) closeProfile(); }); } renderProfile(); }
  function cashNow() { try { if (ctx.cash) return ctx.cash() | 0; } catch (e) { /* cash */ } const sv = window.__atq && window.__atq.save; return (sv && sv.cash) | 0; }
  function spend(n) { try { if (ctx.spendCash) return !!ctx.spendCash(n); } catch (e) { return false; } const sv = window.__atq && window.__atq.save; if (!sv || (sv.cash | 0) < n) return false; sv.cash -= n; try { LS.setItem('atq3_save', JSON.stringify(sv)); } catch (e) { /* save */ } return true; }
  function renderProfile() { if (!prof) return; const lv = levelOf(S.xp); const d = daily();
    let body = '';
    if (tab === 'locker') for (const [cat, title] of [['pattern', 'Paint Jobs'], ['trail', 'Trails'], ['propSkin', 'Prop Finishes']]) { body += '<h4>' + title + '</h4><div class="phpG">' + CAT[cat].map(it => { const un = isUnlocked(cat, it), eq = S.equipped[cat] === it.id;
        const sub = eq ? 'Equipped' : un ? 'Tap to equip' : it.cash ? 'Lv ' + it.lvl + ' or $' + it.cash.toLocaleString('en-US') : 'Unlocks at Lv ' + it.lvl;
        const sw = cat === 'pattern' ? '<canvas width="40" height="40" data-p="' + it.id + '"></canvas>' : cat === 'propSkin' ? '<span class="sw" style="background:' + (it.m ? (it.m.tex === 'rust' ? 'linear-gradient(135deg,#7b4a2b,#b8743a,#4a4440)' : it.m.tex === 'worn' ? 'linear-gradient(135deg,#9b2a22 55%,#8f949a 56%)' : 'linear-gradient(135deg,' + it.m.color + ',#ffffff55 50%,' + it.m.color + ')') : 'linear-gradient(135deg,#1e63c9,#8f979f)') + '"></span>' : '<span class="sw" style="background:' + ({ none: '#2a2f37', drips: 'radial-gradient(circle at 40% 40%,#7aa7d6,#1b3d66)', mist: 'radial-gradient(circle,#ffffffaa,#ffffff00 70%),#2a2f37', splatter: 'radial-gradient(circle at 30% 30%,#c0392b 18%,#0000 20%),radial-gradient(circle at 70% 60%,#c0392b 12%,#0000 14%),#2a2f37', chalk: 'radial-gradient(circle,#e8e4da,#2a2f37 70%)' })[it.id] + '"></span>';
        return '<div class="it ' + (eq ? 'eq ' : '') + (un ? '' : 'lk') + '" data-cat="' + cat + '" data-id="' + it.id + '">' + sw + '<span>' + esc(it.n) + '<small>' + esc(sub) + '</small></span>' + (isNew(cat, it) ? '<span class="dot"></span>' : '') + '</div>'; }).join('') + '</div>'; }
    else if (tab === 'daily') { body += '<h4>Daily Challenges · reset at midnight</h4>' + d.ids.map(id => { const c = CHALLENGES.find(q => q.id === id), p = d.prog[id] | 0, done = p >= c.goal, cl = !!d.claimed[id];
        return '<div class="phpCh"><div class="g">' + esc(c.n) + '<div class="pb"><i style="width:' + Math.round(p / c.goal * 100) + '%"></i></div></div><span class="rw">' + p + '/' + c.goal + ' · $' + c.cash + ' · ' + c.xp + ' XP</span><button type="button" data-claim="' + id + '"' + (done && !cl ? '' : ' disabled') + '>' + (cl ? 'Claimed' : 'Claim') + '</button></div>'; }).join('') + '<h4>Bonuses</h4><div class="phpCh"><div class="g">🔥 Win streak: ' + S.streak + ' (best ' + S.bestStreak + ') — every win in a row adds cash and XP</div></div><div class="phpCh"><div class="g">⭐ First win of the day: ' + (S.firstWin === dayKey() ? 'collected today' : '+$200 and +100 XP waiting') + '</div></div>'; }
    else { const T = S.tot; body += '<h4>Career</h4><div class="phpSt"><div><b>' + lv.lvl + '</b>Level</div><div><b>' + S.xp.toLocaleString('en-US') + '</b>Total XP</div><div><b>' + T.rounds + '</b>Rounds</div><div><b>' + T.wins + '</b>Wins</div><div><b>' + T.catches + '</b>Catches</div><div><b>' + T.survives + '</b>Survived</div><div><b>' + T.taunts + '</b>Taunts</div><div><b>' + S.bestStreak + '</b>Best streak</div><div><b>$' + cashNow().toLocaleString('en-US') + '</b>Cash</div></div>'; }
    prof.innerHTML = '<div class="card"><div class="hd"><span class="t">Prop Hunt Profile</span><span class="lv">Level ' + lv.lvl + (lv.need ? ' · ' + lv.into + '/' + lv.need + ' XP' : ' · MAX') + '</span><div class="tabs">' + [['locker', 'Locker'], ['daily', 'Daily' + (claimable() ? ' •' : '')], ['stats', 'Stats']].map(([k, n]) => '<button type="button" data-tab="' + k + '" class="' + (tab === k ? 'on' : '') + '">' + n + '</button>').join('') + '</div><button type="button" class="cl" id="phProfClose">Close</button></div><div class="bd">' + body + '</div></div>';
    for (const c of prof.querySelectorAll('canvas[data-p]')) drawPattern(c.getContext('2d'), c.dataset.p, 40);
    prof.querySelector('#phProfClose').onclick = e => { e.stopPropagation(); closeProfile(); };
    for (const b of prof.querySelectorAll('[data-tab]')) b.onclick = e => { e.stopPropagation(); tab = b.dataset.tab; renderProfile(); };
    for (const b of prof.querySelectorAll('[data-claim]')) b.onclick = e => { e.stopPropagation(); claim(b.dataset.claim); };
    for (const b of prof.querySelectorAll('.it[data-cat]')) b.onclick = e => { e.stopPropagation(); pick(b.dataset.cat, b.dataset.id); };
    if (tab === 'locker') { let ch = false; for (const c of Object.keys(CAT)) for (const it of CAT[c]) if (isNew(c, it)) { S.seen.push(itemKey(c, it.id)); ch = true; } if (ch) save(); } }
  function pick(cat, id) { const it = findItem(cat, id); if (!it) return; if (!isUnlocked(cat, it)) { if (!it.cash) { toast('🔒 ' + it.n + ' unlocks at level ' + it.lvl, 1.8); return; } if (!spend(it.cash)) { toast('Not enough cash — ' + it.n + ' costs $' + it.cash.toLocaleString('en-US'), 2); return; } S.owned.push(itemKey(cat, id)); S.seen.push(itemKey(cat, id)); toast('🛒 Bought ' + it.n, 1.8); }
    S.equipped[cat] = id; save(); try { ctx.onEquip && ctx.onEquip(cat, id); } catch (e) { /* equip */ } renderProfile(); }
  function claim(id) { const d = daily(), c = CHALLENGES.find(q => q.id === id); if (!c || d.claimed[id] || (d.prog[id] | 0) < c.goal) return; d.claimed[id] = 1; const ups = addXp(c.xp); save(); try { ctx.payCash && ctx.payCash(c.cash, 'Daily challenge'); } catch (e) { /* cash */ } toast('✅ ' + c.n + ' · +$' + c.cash + ' +' + c.xp + ' XP', 2.2); if (ups.length) levelUpPopup(ups[ups.length - 1], ups.flatMap(unlocksAt)); renderProfile(); hud(badge.style.display !== 'none'); }
  // ---- applying cosmetics ----
  const getEquipped = () => Object.assign({}, S.equipped);
  /** paint the equipped (or given) paint job over the whole mannequin canvas; tunes the mannequin's own material for metal finishes */
  function applyPattern(canvas, mat, id) { id = id || S.equipped.pattern; const x = canvas.getContext('2d'); drawPattern(x, id, canvas.width, (Math.random() * 1e9) | 0); const it = findItem('pattern', id) || {}; if (mat) { mat.metalness = it.mt ? it.mt.metalness : 0; mat.roughness = it.mt ? it.mt.roughness : .62; mat.needsUpdate = true; } if (id !== 'none') rd0.patternUsed = true; return id; }
  const skinMats = {}; const orig = new WeakMap();
  /** give my prop disguise the equipped finish (shared material per finish); 'stock' restores the originals */
  function skinProp(group, id) { id = id || S.equipped.propSkin; if (!group) return; const it = findItem('propSkin', id); let m = null;
    if (it && it.m) { m = skinMats[id]; if (!m) { const o = { color: it.m.color, metalness: it.m.metalness, roughness: it.m.roughness }; if (it.m.tex) o.map = finishTex(it.m.tex); m = skinMats[id] = new THREE.MeshStandardMaterial(o); } }
    group.traverse(q => { if (!q.isMesh) return; if (!orig.has(q)) orig.set(q, q.material); q.material = m || orig.get(q); }); }
  // ---- trail (fixed pool, created on first use) ----
  let pool = null, poolI = 0, trailAcc = 0, lastP = null; const scene = ctx.scene;
  function makePool() { const geo = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2); const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); const g = x.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); const soft = new THREE.CanvasTexture(cv);
    const items = []; for (let i = 0; i < 18; i++) { const mt = new THREE.MeshStandardMaterial({ color: '#335', roughness: .2, metalness: 0, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); const m = new THREE.Mesh(geo, mt); m.visible = false; m.frustumCulled = false; scene.add(m); items.push({ m, t: 0, life: 1, kind: '', s: 1, vy: 0 }); } pool = { geo, soft, items }; }
  /** call each frame while I'm a moving hider: x, y (ground), z, colour of my paint */
  let posT = 0; function dock() { const ro = document.getElementById('phRole'); if (!ro || badge.style.display === 'none') return; const r = ro.getBoundingClientRect(), m = mount.getBoundingClientRect(); if (r.width) { badge.style.left = Math.round(r.right - m.left + 6) + 'px'; badge.style.top = Math.round(r.top - m.top) + 'px'; } }
  function tick(dt, x, y, z, color = '#2f5d8a', moving = false) { posT -= dt; if (posT <= 0) { posT = .5; dock(); } if (pool) for (const p of pool.items) { if (!p.m.visible) continue; p.t += dt; const k = p.t / p.life; if (k >= 1) { p.m.visible = false; continue; }
      if (p.kind === 'mist' || p.kind === 'chalk') { const s = p.s * (1 + k * 1.6); p.m.scale.set(s, s, s); p.m.position.y += dt * (p.kind === 'mist' ? .5 : .2); p.m.material.opacity = (1 - k) * (p.kind === 'mist' ? .35 : .45); } else p.m.material.opacity = k < .7 ? .92 : (1 - k) / .3 * .92; }
    const tr = S.equipped.trail; if (tr === 'none' || !scene || !moving) { lastP = null; return; } if (lastP && Math.hypot(x - lastP[0], z - lastP[1]) < .01) return; lastP = [x, z]; trailAcc += dt; const every = tr === 'mist' ? .09 : tr === 'chalk' ? .14 : tr === 'drips' ? .22 : .16; if (trailAcc < every) return; trailAcc = 0; if (!pool) makePool();
    const p = pool.items[poolI++ % pool.items.length]; const m = p.m, mt = m.material; p.kind = tr; p.t = 0; m.visible = true; const j = () => (Math.random() - .5) * .5;
    if (tr === 'drips') { p.life = 6; p.s = .05 + Math.random() * .05; mt.map = null; mt.color.set(color); mt.roughness = .15; m.position.set(x + j(), y + .012, z + j()); }
    else if (tr === 'splatter') { p.life = 5; p.s = .04 + Math.random() * .1; mt.map = null; mt.color.set(color); mt.roughness = .3; m.position.set(x + j() * 2, y + .012, z + j() * 2); }
    else { p.life = tr === 'mist' ? 1.4 : 1.1; p.s = tr === 'mist' ? .22 : .16; mt.map = pool.soft; mt.color.set(tr === 'mist' ? color : '#e8e4da'); mt.roughness = 1; m.position.set(x + j(), y + .3 + Math.random() * .4, z + j()); }
    mt.needsUpdate = true; m.scale.set(p.s, p.s, p.s); if (tr === 'mist' || tr === 'chalk') m.rotation.set(Math.PI / 2, 0, 0); else m.rotation.set(0, Math.random() * 6.28, 0); }
  function dispose() { closeProfile(); clearTimeout(popT); for (const e of els) try { e.remove(); } catch (er) { /* dom */ }
    if (pool) { for (const p of pool.items) { scene.remove(p.m); p.m.material.dispose(); } pool.geo.dispose(); pool.soft.dispose(); pool = null; }
    for (const k of Object.keys(skinMats)) { skinMats[k].dispose(); delete skinMats[k]; } for (const k of Object.keys(texCache)) texCache[k].dispose(); texCache = {}; }
  daily(); hud(false);
  return { onEvent, rewardsForRound, resultsHtml, afterResults, openProfile, closeProfile, getEquipped, applyPattern, skinProp, tick, hud, levelUpPopup, dispose, get state() { return S; },
    test: { addXp: n => { const u = addXp(n); save(); hud(true); return u; }, setXp: n => { S.xp = n; save(); hud(true); }, reset: () => { S = fresh(); save(); hud(true); }, bump: (id, n) => { const r = bump(id, n); save(); return r; }, daily, levelOf, pick, claim } };
}
