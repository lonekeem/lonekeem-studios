// v1.9.280: Call of Duty-style Scope / ADS for first person.
//  * a round scope button (crosshair icon) sits cleanly to the left of ROLL with zero overlap against JUMP, ✋, ROLL,
//    FIRE, reload, minimap, or weapon bar on both landscape and portrait phones.
//  * #scopeLens sits ABOVE #gl and the Quiet Falls #mpt canvas (z-index: 3) and BELOW #touch and #hud (z-index: 4, right after #gl) with pointer-events: none so all touch buttons
//    (FIRE, Scope, joystick, RUN, CRCH, ROLL, JUMP) remain 100% bright, crisp, and tappable while scoped in.
//  * sniper in first person while aiming = full zoomed scope: FOV 17 deg, slower look, scope-lens overlay,
//    the viewmodel hidden. Other guns = ADS pose + ~1.5x zoom.
// Shared by Story/Survival (game.js) and the town / multiplayer (mp/town/town.js).

export const SNIPER_SCOPE_FOV = 17;
export const ADS_ZOOM = 1.5;

let btn = null, overlay = null;

function ensure() {
  if (btn && btn.isConnected && overlay && overlay.isConnected) return;
  const host = document.getElementById('touch');
  if (!host) return;
  let st = document.getElementById('atqScopeCss');
  const css = `
#btnScope{position:absolute;display:none;pointer-events:auto;z-index:6;width:52px;height:52px;border-radius:50%;
  border:2px solid rgba(255,255,255,.85);background:rgba(0,0,0,.46);padding:0;touch-action:none;-webkit-tap-highlight-color:transparent}
#btnScope.show{display:block}
#btnScope.on{background:rgba(255,170,40,.52);border-color:#ffd27a;box-shadow:0 0 12px rgba(255,190,80,.8)}
#btnScope svg{width:64%;height:64%;display:block;margin:18% auto;pointer-events:none}
#scopeLens{position:absolute;inset:0;pointer-events:none;z-index:4;display:none;overflow:hidden} /* v1.9.281: above Quiet Falls #mpt (z 3), below #touch (5) / #hud (6) */
#scopeLens.on{display:block}
#scopeLens .lens{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:50%;
  box-shadow:0 0 0 6px #050505,0 0 0 9999px rgba(0,0,0,.96),inset 0 0 40px 10px rgba(0,0,0,.55)}
#scopeLens svg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}
#scopeLens.kick .lens{box-shadow:0 0 0 6px #050505,0 0 0 9999px #000,inset 0 0 60px 30px rgba(0,0,0,.9)}
`;
  if (!st) {
    st = document.createElement('style'); st.id = 'atqScopeCss'; st.textContent = css;
    document.head.appendChild(st);
  } else if (st.textContent !== css) {
    st.textContent = css;
  }
  btn = document.getElementById('btnScope');
  if (!btn) {
    btn = document.createElement('button'); btn.id = 'btnScope'; btn.type = 'button'; btn.setAttribute('aria-label', 'Scope');
    btn.innerHTML = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="none" stroke="#fff" stroke-width="2.4"/><circle cx="20" cy="20" r="8" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M20 1v9M20 30v9M1 20h9M30 20h9" stroke="#fff" stroke-width="2.4"/><circle cx="20" cy="20" r="1.8" fill="#ff3b30"/></svg>';
    host.appendChild(btn);
    const press = e => { e.preventDefault(); e.stopPropagation(); const I = window.__atqInput; if (!I) return; I.tAim = !I.tAim; const ab = document.getElementById('tAim'); if (ab) ab.classList.toggle('on', I.tAim); btn.classList.toggle('on', I.tAim); };
    btn.addEventListener('touchstart', e => { btn._tt = performance.now(); press(e); }, { passive: false });
    btn.addEventListener('mousedown', e => { if (performance.now() - (btn._tt || 0) > 700) press(e); });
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
    const stage = document.getElementById('stage') || document.body;
    const gl = document.getElementById('gl');
    // Insert right after #gl (before #hud and #touch) so touch buttons & HUD always sit above the scope overlay
    if (gl && gl.parentNode === stage) stage.insertBefore(overlay, gl.nextSibling);
    else stage.insertBefore(overlay, stage.firstChild);
  }
}

function rectsClear(x, y, s, obstacles, gap) {
  const x2 = x + s, y2 = y + s;
  for (const r of obstacles) {
    if (x < r.right + gap && x2 > r.left - gap && y < r.bottom + gap && y2 > r.top - gap) return false;
  }
  return true;
}

function place() {
  const host = document.getElementById('touch');
  if (!host || !btn) return;
  const h = host.getBoundingClientRect();
  if (!h.width || !h.height) return;
  const roll = document.getElementById('tRoll');
  const fire = document.getElementById('tAtk');
  const jump = document.getElementById('tJump');
  const anchor = (roll && roll.getBoundingClientRect().width > 0) ? roll : fire;
  if (!anchor) return;
  const ar = anchor.getBoundingClientRect();
  const s = btn.offsetWidth || 52;
  const gap = 14;
  // Collect visible obstacle rects in host-local coordinates
  const obs = [];
  for (const id of ['tJump', 'tUse', 'tRoll', 'tAtk', 'tReload', 'mini', 'wbar', 'stickBase']) {
    const el = document.getElementById(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden') {
      obs.push({ left: r.left - h.left, top: r.top - h.top, right: r.right - h.left, bottom: r.bottom - h.top });
    }
  }
  // Primary spot: cleanly to the left of ROLL, vertically centered with ROLL
  const rollL = ar.left - h.left, rollT = ar.top - h.top;
  const lefty = document.body.classList.contains('ctl-lefty');
  const candidates = lefty ? [
    // Left-handed layout: the mirrored cluster has FIRE to the left of ROLL, so put the scope to the RIGHT of ROLL
    { x: rollL + ar.width + gap, y: rollT + ar.height / 2 - s / 2 },
    { x: rollL + ar.width + gap, y: rollT - s * 0.55 },
    { x: rollL + ar.width / 2 - s / 2, y: rollT - s - gap },
  ] : [
    { x: rollL - s - gap, y: rollT + ar.height / 2 - s / 2 },
    // Fallback 1: slightly higher (above hotbar if narrow portrait)
    { x: rollL - s - gap, y: rollT - s * 0.55 },
    // Fallback 2: directly above ROLL, clear of JUMP & minimap
    { x: rollL + ar.width / 2 - s / 2, y: rollT - s - gap },
    // Fallback 3: left of JUMP
    ...(jump && jump.getBoundingClientRect().width > 0 ? (() => {
      const jr = jump.getBoundingClientRect();
      return [{ x: jr.left - h.left - s - gap, y: jr.top - h.top + jr.height / 2 - s / 2 }];
    })() : []),
  ];
  let chosen = candidates[0];
  for (const c of candidates) {
    const cx = Math.max(8, Math.min(h.width - s - 8, c.x));
    const cy = Math.max(8, Math.min(h.height - s - 8, c.y));
    if (rectsClear(cx, cy, s, obs, 10)) { chosen = { x: cx, y: cy }; break; }
  }
  btn.style.left = Math.round(Math.max(8, Math.min(h.width - s - 8, chosen.x))) + 'px';
  btn.style.top = Math.round(Math.max(8, Math.min(h.height - s - 8, chosen.y))) + 'px';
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
