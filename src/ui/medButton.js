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

/** keep the pill right under the health bar and the rank chip (they can be a different height on every phone) */
function place() {
  if (!el) return;
  const pfp = document.getElementById('pfp'); if (!pfp || el.parentNode !== pfp.parentNode) return;
  let top = pfp.offsetTop + pfp.offsetHeight + 5;
  const rk = document.getElementById('rkHud'); if (rk && rk.classList.contains('on') && rk.offsetHeight) { const rt = parseFloat(rk.style.top); top = Math.max(top, (Number.isFinite(rt) ? rt : top) + rk.offsetHeight + 5); }
  el.style.top = Math.round(top) + 'px'; el.style.left = Math.round(pfp.offsetLeft) + 'px'; // same left edge as the health bar / rank chip (safe-area aware)
  watchRank(rk);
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
