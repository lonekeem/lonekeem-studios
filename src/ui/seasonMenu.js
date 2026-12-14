// Main-menu seasonal look: a light particle layer (one small 2D canvas, capped count, ~30 fps, only while the title is on screen),
// a small event banner under the logo and a tiny festive accent. Never covers a button (pointer-events:none, behind the dock).
// Everything is created once, torn down by disposeSeasonMenu(). The event comes from src/game/seasons.js (date or ?season=NAME).
import { getActiveSeason, seasonBudget } from '../game/seasons.js';
import { resolveQuality } from '../game/quality.js';

let state = null;
const CSS = `
#seasonFx{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;opacity:.95}
#title .seasonBadge{flex:none;align-self:center;display:inline-flex;align-items:center;gap:7px;margin:0 auto 3px;padding:3px 12px;border-radius:999px;font:800 10.5px/1.2 system-ui,sans-serif;letter-spacing:.18em;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.7);background:var(--sb1,rgba(40,90,140,.55));border:1px solid var(--sb2,rgba(255,255,255,.55));box-shadow:0 0 12px var(--sb3,rgba(160,210,255,.45));pointer-events:none;white-space:nowrap;position:relative;z-index:2}
#title .seasonBadge i{font-style:normal;font-size:12px;letter-spacing:0}
#title .seasonBadge small{font:600 9px/1 system-ui,sans-serif;letter-spacing:.06em;opacity:.9;text-transform:none}
#title .seasonAcc{position:absolute;left:0;right:0;top:0;height:16px;display:flex;justify-content:space-around;align-items:flex-start;padding:0 6px;pointer-events:none;z-index:2;border-bottom:0}
#title .seasonAcc:before{content:'';position:absolute;left:0;right:0;top:0;height:7px;border-bottom:1.5px solid rgba(20,20,20,.65);border-radius:0 0 50% 50%/0 0 100% 100%}
#title .seasonAcc b{display:block;margin-top:5px;width:6px;height:9px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:var(--c);box-shadow:0 0 7px 2px var(--c);animation:seasTw 1.6s ease-in-out infinite}
#title .seasonAcc b:nth-child(2n){animation-delay:.4s}#title .seasonAcc b:nth-child(3n){animation-delay:.9s}
#title .seasonAcc span{margin-top:2px;font-size:11px;line-height:12px;color:var(--c);text-shadow:0 0 6px var(--c);animation:seasTw 2s ease-in-out infinite}
#title .seasonAcc span:nth-child(2n){animation-delay:.6s}
@keyframes seasTw{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.1)}}
@media (prefers-reduced-motion:reduce){#title .seasonAcc b,#title .seasonAcc span{animation:none}}
#seasonFog{position:absolute;left:0;right:0;bottom:0;height:42%;pointer-events:none;z-index:1;background:linear-gradient(0deg,rgba(150,120,190,.30),rgba(150,120,190,.10) 55%,transparent)}
`;
const BADGE = { winter: ['rgba(30,80,140,.60)', 'rgba(190,225,255,.7)', 'rgba(150,205,255,.5)'], valentine: ['rgba(170,30,80,.62)', 'rgba(255,190,215,.75)', 'rgba(255,120,170,.5)'], spring: ['rgba(110,70,150,.58)', 'rgba(255,210,230,.75)', 'rgba(255,170,210,.45)'], summer: ['rgba(190,110,10,.62)', 'rgba(255,230,140,.8)', 'rgba(255,200,60,.5)'], halloween: ['rgba(80,30,110,.66)', 'rgba(255,150,40,.85)', 'rgba(255,120,20,.5)'], fall: ['rgba(140,60,15,.64)', 'rgba(255,200,120,.8)', 'rgba(255,150,40,.45)'] };
const rnd = (a, b) => a + Math.random() * (b - a);

function mkParticle(S, W, H, first) {
  const fx = S.fx, p = { x: rnd(0, W), y: first ? rnd(0, H) : -12, r: 1, vx: 0, vy: 20, a: rnd(.5, 1), rot: rnd(0, 6.28), vr: rnd(-1.5, 1.5), c: S.pal[(Math.random() * S.pal.length) | 0], ph: rnd(0, 6.28) };
  if (fx === 'snow') { p.r = rnd(1.1, 3.2); p.vy = rnd(16, 40) * (p.r / 2.4); p.vx = rnd(-8, 8); p.c = '#ffffff'; }
  else if (fx === 'confetti') { p.r = rnd(2.5, 4.5); p.vy = rnd(30, 70); p.vx = rnd(-14, 14); }
  else if (fx === 'hearts') { p.r = rnd(4, 8); p.vy = -rnd(18, 40); p.y = first ? p.y : H + 12; p.vx = rnd(-6, 6); p.a = rnd(.45, .85); }
  else if (fx === 'petals') { p.r = rnd(2.5, 4.5); p.vy = rnd(14, 30); p.vx = rnd(10, 26); }
  else if (fx === 'sparkle') { p.r = rnd(2, 5); p.vy = rnd(-6, 6); p.vx = rnd(-6, 6); p.y = first ? p.y : rnd(0, H); }
  else if (fx === 'fireflies') { p.r = rnd(1.6, 3.4); p.vy = rnd(-9, 9); p.vx = rnd(-9, 9); p.y = rnd(H * .25, H); p.c = Math.random() < .8 ? '#ffe98a' : '#b6ff7a'; }
  else if (fx === 'bats') { p.r = rnd(7, 13); p.vx = rnd(30, 70) * (Math.random() < .5 ? 1 : -1); p.vy = rnd(-8, 8); p.y = rnd(10, H * .55); p.x = first ? p.x : (p.vx > 0 ? -20 : W + 20); p.c = '#0b0710'; p.a = .85; }
  else if (fx === 'leaves') { p.r = rnd(3.5, 6.5); p.vy = rnd(20, 44); p.vx = rnd(-12, 22); }
  return p;
}
function drawP(g, S, p, t) {
  const fx = S.fx; g.globalAlpha = p.a;
  if (fx === 'snow') { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.3); g.fill(); return; }
  if (fx === 'confetti') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.fillRect(-p.r, -p.r * .5, p.r * 2, p.r); g.restore(); return; }
  if (fx === 'hearts') { const s = p.r; g.save(); g.translate(p.x, p.y); g.rotate(Math.sin(p.rot) * .3); g.fillStyle = p.c; g.beginPath(); g.moveTo(0, s * .35); g.bezierCurveTo(-s, -s * .3, -s * .5, -s, 0, -s * .45); g.bezierCurveTo(s * .5, -s, s, -s * .3, 0, s * .35); g.fill(); g.restore(); return; }
  if (fx === 'petals') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.beginPath(); g.ellipse(0, 0, p.r, p.r * .55, 0, 0, 6.3); g.fill(); g.restore(); return; }
  if (fx === 'sparkle') { const k = .5 + .5 * Math.sin(t * 3 + p.ph), s = p.r * (.5 + k); g.fillStyle = p.c; g.globalAlpha = p.a * (.3 + .7 * k); g.beginPath(); g.moveTo(p.x, p.y - s); g.lineTo(p.x + s * .25, p.y - s * .25); g.lineTo(p.x + s, p.y); g.lineTo(p.x + s * .25, p.y + s * .25); g.lineTo(p.x, p.y + s); g.lineTo(p.x - s * .25, p.y + s * .25); g.lineTo(p.x - s, p.y); g.lineTo(p.x - s * .25, p.y - s * .25); g.fill(); return; }
  if (fx === 'fireflies') { const k = .5 + .5 * Math.sin(t * 2 + p.ph); g.fillStyle = p.c; g.globalAlpha = .25 + .75 * k; g.shadowColor = p.c; g.shadowBlur = 8; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.3); g.fill(); g.shadowBlur = 0; return; }
  if (fx === 'bats') { const w = Math.sin(t * 14 + p.ph) * .7, s = p.r, d = p.vx > 0 ? 1 : -1; g.fillStyle = p.c; g.beginPath(); g.moveTo(p.x, p.y + s * .15); g.quadraticCurveTo(p.x + d * s * .5, p.y - s * (.5 + w), p.x + d * s * 1.2, p.y - s * (.1 + w * .5)); g.quadraticCurveTo(p.x + d * s * .75, p.y + s * .1, p.x + d * s * .35, p.y + s * .1); g.lineTo(p.x, p.y + s * .35); g.lineTo(p.x - d * s * .35, p.y + s * .1); g.quadraticCurveTo(p.x - d * s * .75, p.y + s * .1, p.x - d * s * 1.2, p.y - s * (.1 + w * .5)); g.quadraticCurveTo(p.x - d * s * .5, p.y - s * (.5 + w), p.x, p.y + s * .15); g.fill(); return; }
  if (fx === 'leaves') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.beginPath(); g.moveTo(-p.r, 0); g.quadraticCurveTo(0, -p.r * .9, p.r, 0); g.quadraticCurveTo(0, p.r * .9, -p.r, 0); g.fill(); g.restore(); }
}

export function disposeSeasonMenu() {
  const s = state; if (!s) return; state = null;
  try { cancelAnimationFrame(s.raf); } catch (e) { /* none */ } try { s.mo && s.mo.disconnect(); } catch (e) { /* none */ }
  try { document.removeEventListener('visibilitychange', s.vis); removeEventListener('resize', s.resize); } catch (e) { /* none */ }
  for (const n of s.nodes) try { n.remove(); } catch (e) { /* gone */ }
  try { s.cv.width = s.cv.height = 1; } catch (e) { /* none */ }
  try { delete document.body.dataset.season; } catch (e) { /* none */ }
}

/** Build (or rebuild for today's event) the seasonal main-menu look. Safe to call again; does nothing when no event is on. */
export function initSeasonMenu(opts = {}) {
  disposeSeasonMenu();
  const S = opts.season || getActiveSeason(); const title = document.getElementById('title');
  if (!title || !S || !S.active) { try { delete document.body.dataset.season; } catch (e) { /* none */ } return null; }
  document.body.dataset.season = S.id;
  if (!document.getElementById('seasonMenuCss')) { const st = document.createElement('style'); st.id = 'seasonMenuCss'; st.textContent = CSS; document.head.append(st); }
  let Qn = 'high'; try { const R = resolveQuality(); Qn = R.Q; } catch (e) { /* default */ } const B = seasonBudget(Qn);
  const nodes = [], th = BADGE[S.theme] || BADGE.winter;
  // banner = a flex item between the menu dock and the footer (the dock just gets a little shorter, so it can never sit on a button); the accent is a thin garland along the very top edge
  const foot = title.querySelector('.foot');
  const badge = document.createElement('div'); badge.className = 'seasonBadge'; badge.style.setProperty('--sb1', th[0]); badge.style.setProperty('--sb2', th[1]); badge.style.setProperty('--sb3', th[2]);
  badge.innerHTML = '<i>' + S.icon + '</i>' + S.banner + '<small>' + S.sub + '</small>'; if (foot) title.insertBefore(badge, foot); else title.append(badge); nodes.push(badge);
  const acc = document.createElement('div'); acc.className = 'seasonAcc'; acc.setAttribute('aria-hidden', 'true');
  const glyph = { hearts: '\u2665', petals: '\u2740', sun: '\u2600', bats: '\u{1F987}', leaves: '\u{1F342}', stars: '\u2726', frost: '\u2744' }[S.accent];
  const nAcc = B.low ? 12 : 18; for (let i = 0; i < nAcc; i++) { const c = S.pal[i % S.pal.length]; const n = document.createElement(glyph ? 'span' : 'b'); n.style.setProperty('--c', c); if (glyph) n.textContent = glyph; acc.append(n); }
  title.append(acc); nodes.push(acc);
  const cv = document.createElement('canvas'); cv.id = 'seasonFx'; cv.setAttribute('aria-hidden', 'true'); const bg = title.querySelector('.tbg'); if (bg && bg.nextSibling) title.insertBefore(cv, bg.nextSibling); else title.prepend(cv); nodes.push(cv);
  if (S.fog) { const f = document.createElement('div'); f.id = 'seasonFog'; title.insertBefore(f, cv); nodes.push(f); }
  const g = cv.getContext('2d'); let W = 0, H = 0; const parts = [];
  const fit = () => { const w = title.clientWidth || innerWidth, h = title.clientHeight || innerHeight; const k = Math.min(1, 720 / Math.max(w, h)); W = cv.width = Math.max(2, Math.round(w * k)); H = cv.height = Math.max(2, Math.round(h * k)); };
  fit(); const N = S.fx === 'bats' ? Math.max(3, Math.round(B.menuFx / 7)) : B.menuFx; for (let i = 0; i < N; i++) parts.push(mkParticle(S, W, H, true));
  const reduce = !!(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const st = { cv, nodes, raf: 0, mo: null, vis: null, parts, S }; state = st; let last = 0, tPrev = performance.now();
  const on = () => !title.classList.contains('hidden') && !document.hidden && title.getClientRects().length > 0;
  const frame = (now) => {
    st.raf = requestAnimationFrame(frame); if (!on()) return; if (now - last < 33) return; last = now; const dt = Math.min(.1, (now - tPrev) / 1000); tPrev = now;
    g.clearRect(0, 0, W, H); const t = now / 1000;
    for (let i = 0; i < parts.length; i++) { const p = parts[i]; if (!reduce) { p.x += (p.vx + (S.fx === 'snow' || S.fx === 'leaves' || S.fx === 'petals' ? Math.sin(t * 1.3 + p.ph) * 9 : 0)) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (S.fx === 'hearts') p.rot += dt * 1.3; }
      if (p.y > H + 14 || p.y < -30 || p.x > W + 30 || p.x < -30) { if (S.fx === 'fireflies' || S.fx === 'sparkle') { p.x = rnd(0, W); p.y = rnd(H * .1, H); } else parts[i] = mkParticle(S, W, H, false); if (S.fx === 'snow' || S.fx === 'leaves' || S.fx === 'petals') parts[i].x = rnd(-10, W); continue; }
      drawP(g, S, p, t); }
    g.globalAlpha = 1;
  };
  st.vis = () => { tPrev = performance.now(); }; document.addEventListener('visibilitychange', st.vis);
  addEventListener('resize', fit, { passive: true }); st.resize = fit;
  st.raf = requestAnimationFrame(frame);
  return { season: S, dispose: disposeSeasonMenu };
}
