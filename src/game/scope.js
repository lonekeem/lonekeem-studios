// v1.9.279: Call of Duty-style Scope / ADS for first person.
//  * a round scope button (crosshair icon) sits just above the FIRE button on the right; it toggles the existing aim
//    state (input.tAim), so right-click / the classic aim button keep working exactly as before.
//  * sniper in first person while aiming = full zoomed scope: FOV 17 deg, slower look, scope-lens overlay,
//    the viewmodel hidden. Other guns = ADS pose + ~1.5x zoom.
// Shared by Story/Survival (game.js) and the town / multiplayer (mp/town/town.js).

export const SNIPER_SCOPE_FOV = 17;
export const ADS_ZOOM = 1.5;

let btn = null, overlay = null, cur = { show: false, on: false, sniper: false, kick: 0 };

function ensure() {
  if (btn && btn.isConnected) return;
  const host = document.getElementById('touch');
  if (!host) return;
  if (!document.getElementById('atqScopeCss')) {
    const st = document.createElement('style'); st.id = 'atqScopeCss';
    st.textContent = `
#btnScope{position:absolute;display:none;pointer-events:auto;z-index:6;width:52px;height:52px;border-radius:50%;
  border:2px solid rgba(255,255,255,.75);background:rgba(0,0,0,.38);padding:0;touch-action:none;-webkit-tap-highlight-color:transparent}
#btnScope.show{display:block}
#btnScope.on{background:rgba(255,170,40,.45);border-color:#ffd27a;box-shadow:0 0 10px rgba(255,190,80,.7)}
#btnScope svg{width:64%;height:64%;display:block;margin:18% auto;pointer-events:none}
#scopeLens{position:absolute;inset:0;pointer-events:none;z-index:5;display:none;overflow:hidden}
#scopeLens.on{display:block}
#scopeLens .lens{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:50%;
  box-shadow:0 0 0 6px #050505,0 0 0 9999px rgba(0,0,0,.96),inset 0 0 40px 10px rgba(0,0,0,.55)}
#scopeLens svg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}
#scopeLens.kick .lens{box-shadow:0 0 0 6px #050505,0 0 0 9999px #000,inset 0 0 60px 30px rgba(0,0,0,.9)}
`;
    document.head.appendChild(st);
  }
  btn = document.getElementById('btnScope');
  if (!btn) {
    btn = document.createElement('button'); btn.id = 'btnScope'; btn.type = 'button'; btn.setAttribute('aria-label', 'Scope');
    btn.innerHTML = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="none" stroke="#fff" stroke-width="2.4"/><circle cx="20" cy="20" r="8" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M20 1v9M20 30v9M1 20h9M30 20h9" stroke="#fff" stroke-width="2.4"/><circle cx="20" cy="20" r="1.8" fill="#ff3b30"/></svg>';
    host.appendChild(btn);
    const press = e => { e.preventDefault(); e.stopPropagation(); const I = window.__atqInput; if (!I) return; I.tAim = !I.tAim; const ab = document.getElementById('tAim'); if (ab) ab.classList.toggle('on', I.tAim); btn.classList.toggle('on', I.tAim); };
    btn.addEventListener('touchstart', press, { passive: false });
    btn.addEventListener('mousedown', e => { if (performance.now() - (btn._tt || 0) > 700) press(e); });
    btn.addEventListener('touchstart', () => { btn._tt = performance.now(); }, { passive: true });
  }
  overlay = document.getElementById('scopeLens');
  if (!overlay) {
    overlay = document.createElement('div'); overlay.id = 'scopeLens';
    const ticks = [];
    for (let i = 1; i <= 4; i++) { const d = i * 9; ticks.push(`<path d="M${100 - d} 97v6M${100 + d} 97v6M97 ${100 - d}h6M97 ${100 + d}h6" stroke="#000" stroke-width="1.1"/>`); }
    overlay.innerHTML = `<div class="lens"></div><svg viewBox="0 0 200 200" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
      <path d="M100 8v84M100 108v84M8 100h84M108 100h84" stroke="#000" stroke-width="0.9"/>
      <path d="M100 20v30M100 150v30M20 100h30M150 100h30" stroke="#000" stroke-width="3"/>
      ${ticks.join('')}<circle cx="100" cy="100" r="1.3" fill="#ff2a20"/></svg>`;
    (document.getElementById('stage') || document.body).appendChild(overlay);
  }
}

function place() {
  const fire = document.getElementById('tAtk'), host = document.getElementById('touch');
  if (!fire || !host || !btn) return;
  const f = fire.getBoundingClientRect(), h = host.getBoundingClientRect();
  if (!f.width) return;
  const s = btn.offsetWidth || 52;
  // centred over the FIRE button, just above it
  let left = f.left - h.left + f.width / 2 - s / 2;
  let top = f.top - h.top - s - 10;
  btn.style.left = Math.round(left) + 'px'; btn.style.top = Math.round(top) + 'px';
  btn.style.right = 'auto'; btn.style.bottom = 'auto';
}

/** Per-frame: show/hide the scope button and the sniper lens. */
export function updateScopeUI(o) {
  try {
    ensure();
    if (!btn) return;
    if (o.input) window.__atqInput = o.input;
    const show = !!o.show;
    btn.classList.toggle('show', show);
    btn.classList.toggle('on', show && !!o.aim);
    if (show) place();
    const lens = !!o.sniperScoped;
    if (overlay) {
      overlay.classList.toggle('on', lens);
      overlay.classList.toggle('kick', lens && (o.shotT || 0) > 0.3);
      if (lens) {
        const el = overlay.querySelector('.lens');
        const d = Math.round(Math.min(innerWidth, innerHeight) * 0.92);
        if (el && el._d !== d) { el._d = d; el.style.width = el.style.height = d + 'px'; const sv = overlay.querySelector('svg'); sv.setAttribute('width', d); sv.setAttribute('height', d); }
      }
    }
    const xh = document.getElementById('xhair'); if (xh) xh.style.visibility = lens ? 'hidden' : '';
    document.body.classList.toggle('atq-scoped', lens);
  } catch (e) { /* hud */ }
}

/** Look sensitivity multiplier while aiming in first person. */
export function scopeLookScale(fp, aim, id, zoom) {
  if (!fp || !aim) return 1;
  if (id === 'sniper') return 0.3;
  return 1 / ADS_ZOOM * 1.1;
}
