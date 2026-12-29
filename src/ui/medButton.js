// AQG-154 Medkit quick button — its OWN slot, completely separate from the gun / melee loadout bar (#wbar).
// Lone Keem Studios — original code. A compact pill (first-aid cross + "+N" count) that sits top-left just under the health bar /
// rank chip (never in #touch, never in #wbar). Tap it (or press H) to pull the 3D med kit out of your bag, heal +50 and put your
// weapon straight back. Shared by Story, Survival and Online Quiet Falls (the adapter is set by weaponBar.js attach*).
import { MED_ICON } from './medkitUi.js';

const CSS = `#medBtn{position:absolute;left:max(10px,env(safe-area-inset-left));top:58px;z-index:8;display:none;align-items:center;gap:5px;height:28px;padding:0 9px 0 5px;margin:0;border-radius:14px;border:1px solid rgba(255,140,140,.55);background:rgba(34,10,12,.62);color:#fff;font:800 12px/1 system-ui,sans-serif;text-shadow:0 1px 2px #000;box-shadow:0 1px 4px #0007;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#medBtn.on{display:flex}
#medBtn .mbI{width:20px;height:20px;flex:0 0 20px;display:block;line-height:0}#medBtn .mbI svg{width:20px;height:20px;display:block}
#medBtn .mbC{color:#9be37a;letter-spacing:.02em}
#medBtn .mbK{font:700 9px/1 system-ui,sans-serif;opacity:.6;margin-left:1px}
#medBtn.act{border-color:#7fd49a;background:rgba(22,56,36,.7);box-shadow:0 0 0 1px rgba(127,212,154,.55),0 1px 4px #0007}
#medBtn.zero{opacity:.45;filter:grayscale(.5)}#medBtn.zero .mbC{color:#f3a0a0}
@media (hover:none),(pointer:coarse){#medBtn .mbK{display:none}}
body.driving #medBtn{display:none!important}`;

let adapter = null, el = null, sig = '', placeT = 0;

function ensure() {
  if (typeof document === 'undefined') return null;
  if (!document.getElementById('medBtnCss')) { const st = document.createElement('style'); st.id = 'medBtnCss'; st.textContent = CSS; document.head.appendChild(st); }
  if (!el || !el.isConnected) {
    el = document.getElementById('medBtn');
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.id = 'medBtn'; el.setAttribute('aria-label', 'Medkit');
      el.innerHTML = `<span class="mbI">${MED_ICON}</span><span class="mbC"></span><span class="mbK">H</span>`;
      (document.getElementById('hud') || document.body).appendChild(el);
    }
    const stop = ev => ev.stopPropagation();
    const fire = ev => { ev.preventDefault(); ev.stopPropagation(); try { adapter && adapter.use && adapter.use(); } catch (e) { console.warn('[medBtn]', e); } };
    el.addEventListener('pointerdown', stop);
    el.addEventListener('touchstart', ev => { el._tt = performance.now(); fire(ev); }, { passive: false });
    el.addEventListener('click', ev => { if (performance.now() - (el._tt || 0) < 700) { ev.preventDefault(); ev.stopPropagation(); return; } fire(ev); });
  }
  return el;
}

/** AQG-213: the medkit pill now sits on the right side, under the yellow hand (interact) button and above / above-right of the big HIT
 *  button, near the right edge (mirrored to the left side in the Left-handed layout). Placed from the live button positions so it
 *  follows the button size slider and every layout. Touch buttons are round, so clearance is checked against their circles.
 *  Desktop (no touch buttons) uses the same spot as a fraction of the screen. */
function safeInset(side) {
  try {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;' + side + ':0;width:env(safe-area-inset-' + side + ',0px);height:0';
    document.body.appendChild(probe); const v = probe.getBoundingClientRect().width; probe.remove();
    const cssVar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--atq-safe-' + side)) || 0;
    return Math.max(v || 0, cssVar);
  } catch (e) { return 0; }
}
const shown = e => { if (!e) return false; const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0; };
// distance from a circle to a rectangle (0 if they touch)
function circRectGap(cx, cy, rad, L, T, R, B) {
  const nx = Math.max(L, Math.min(cx, R)), ny = Math.max(T, Math.min(cy, B));
  return Math.hypot(cx - nx, cy - ny) - rad;
}
function place() {
  if (!el) return;
  const host = el.offsetParent || document.body;
  const hr = host.getBoundingClientRect();
  const W = hr.width || innerWidth, H = hr.height || innerHeight;
  const w = el.offsetWidth || 56, h = el.offsetHeight || 28;
  const touch = document.getElementById('touch');
  const use = document.getElementById('tUse'), atk = document.getElementById('tAtk');
  const touchOn = shown(touch) && shown(use) && shown(atk);
  const lefty = document.body.classList.contains('ctl-lefty') && !document.body.classList.contains('hudv2');
  const mR = Math.max(6, safeInset('right')), mL = Math.max(6, safeInset('left'));
  let left, top;
  if (touchOn) {
    const ur = use.getBoundingClientRect();
    const circles = [...document.querySelectorAll('#touch .rb, #btnGren, #btnScope, #stickBase')].filter(shown).map(e => { const r = e.getBoundingClientRect(); return [(r.left + r.right) / 2 - hr.left, (r.top + r.bottom) / 2 - hr.top, Math.min(r.width, r.height) / 2]; });
    const clear = (L, T) => L >= mL - 0.5 && L + w <= W - mR + 0.5 && T >= 4 && T + h <= H - 4 && circles.every(([cx, cy, rad]) => circRectGap(cx, cy, rad, L, T, L + w, T + h) >= 3);
    // anchor: outer edge of the hand button (the outermost right-side button), same side as the hand
    // the hand is the outermost button; if another button (e.g. JUMP) reaches further out, line up with that one instead
    let outerRight = ur.right - hr.left, outerLeft = ur.left - hr.left;
    for (const e of document.querySelectorAll('#touch .rb')) { if (!shown(e) || e.id === 'tAtk2') continue; const r = e.getBoundingClientRect(); outerRight = Math.max(outerRight, r.right - hr.left); outerLeft = Math.min(outerLeft, r.left - hr.left); }
    const hudv2 = document.body.classList.contains('hudv2');
    const anchorEl = hudv2 && shown(document.getElementById('tJump')) ? document.getElementById('tJump') : use;
    const ar0 = anchorEl.getBoundingClientRect();
    const baseL = lefty ? Math.max(mL, outerLeft) : Math.min(W - mR, outerRight) - (lefty ? 0 : w);
    const handBottom = ar0.bottom - hr.top;
    let best = null;
    // search downward from just under the hand, preferring the spot right under the hand and as far to the outer edge as possible
    for (let dy = 3; dy <= 90 && !best; dy += 1) {
      const T = handBottom + dy;
      for (let dx = 0; dx <= 60; dx += 1) {
        const L = lefty ? baseL - dx : baseL + dx;
        if (clear(L, T)) { best = [L, T]; break; }
      }
    }
    if (!best) {
      // nothing fully clear: take the spot with the most room around it
      let bestGap = -1e9;
      for (let dy = 3; dy <= 90; dy += 1) for (let dx = 0; dx <= 60; dx += 1) {
        const T = handBottom + dy, L = lefty ? baseL - dx : baseL + dx;
        if (L < mL - 0.5 || L + w > W - mR + 0.5 || T + h > H - 4) continue;
        const g = Math.min(...circles.map(([cx, cy, rad]) => circRectGap(cx, cy, rad, L, T, L + w, T + h)));
        if (g > bestGap + 0.01) { bestGap = g; best = [L, T]; }
      }
    }
    if (best) { left = best[0]; top = best[1]; } else { left = baseL; top = handBottom + 3; }
  } else {
    top = H * 0.56;
    left = lefty ? mL : W - mR - w;
  }
  top = Math.max(4, Math.min(H - h - 4, top));
  left = Math.max(2, Math.min(W - w - 2, left));
  el.style.top = Math.round(top) + 'px'; el.style.left = Math.round(left) + 'px'; el.style.right = 'auto';
}

// HUD overlap fix: the rank chip (#rkHud) can appear / move after the Medkit button was last placed (the button only re-syncs
// when the weapon bar refreshes), which left the Lv badge sitting on top of the Medkit. Follow the rank chip whenever it
// shows, hides, moves or resizes.
let rankObs = null, rankRO = null, rankWatched = null;
function replaceSoon() { try { if (el && el.classList.contains('on')) place(); } catch (e) { /* place */ } }
function watchRank(rk) {
  if (typeof MutationObserver === 'undefined') return;
  if (!rankObs) rankObs = new MutationObserver(replaceSoon);
  if (rk && rk !== rankWatched) {
    rankWatched = rk; rankObs.disconnect();
    rankObs.observe(rk, { attributes: true, attributeFilter: ['class', 'style'] });
    try { if (typeof ResizeObserver !== 'undefined') { if (!rankRO) rankRO = new ResizeObserver(replaceSoon); rankRO.disconnect(); rankRO.observe(rk); } } catch (e) { /* resize observer */ }
  }
}

function visible() {
  if (!adapter) return false;
  if (document.body.classList.contains('cine')) return false;
  const hud = document.getElementById('hud');
  if (!hud || hud.classList.contains('hidden')) return false;
  for (const id of ['pause', 'inv', 'shop', 'title', 'settings', 'custom', 'warning', 'loading', 'studio', 'chapters', 'ending', 'dead']) {
    const s = document.getElementById(id); if (s && !s.classList.contains('hidden') && s.classList.contains('screen')) return false;
  }
  if (adapter.blocked && adapter.blocked()) return false;
  return true;
}

export function syncMedButton(force) {
  const b = ensure(); if (!b) return;
  const show = visible();
  const n = show ? (adapter.count() | 0) : 0, act = show && (adapter.active ? !!adapter.active() : false);
  const s = (show ? 1 : 0) + ':' + n + ':' + (act ? 1 : 0);
  const now = performance.now();
  if (!force && s === sig && now - placeT < 600) return;
  if (s !== sig || force) { sig = s; b.classList.toggle('on', show); b.classList.toggle('zero', show && n <= 0); b.classList.toggle('act', act); b.querySelector('.mbC').textContent = '+' + n; b.setAttribute('aria-label', 'Medkit, ' + n + ' left'); }
  placeT = now; if (show) place();
}

/** a = { count(), active(), use(), blocked() } or null */
export function setMedButtonAdapter(a) { adapter = a || null; sig = ''; syncMedButton(true); if (!a && el) el.classList.remove('on'); }
