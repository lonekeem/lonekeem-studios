// PAD-1 (v1.9.240): controller control of Photo mode (game/photoMode.js calls photoPadStep once per rendered frame while it is open).
//   Left stick move · Right stick orbit · R2 zoom in · L2 zoom out · D-pad up / down camera height
//   L1 / R1 (or D-pad left / right) previous / next filter · Cross take the photo · Square hide / show HUD
//   Triangle reset camera · R3 vignette · Circle or Options done
import { activePad, BTN, radial, glyph, kindOf } from './gamepad.js';

const prev = {};
export function photoPadStep(g, S, A) {
  const p = activePad(); const now = performance.now(); const dt = Math.min(.1, S.padT ? (now - S.padT) / 1000 : .016); S.padT = now;
  S.mv.f = S.mv.r = S.mv.u = 0;
  if (!p) return;
  const val = i => (p.buttons[i] ? (p.buttons[i].value != null && p.buttons[i].value > 0 ? p.buttons[i].value : (p.buttons[i].pressed ? 1 : 0)) : 0);
  const B = (i, th = .5) => val(i) > th;
  // the first moments after opening: swallow the button that opened photo mode (no edges) and show the pad legend
  if (!S.padArm) { S.padArm = now + 400; const h = document.querySelector('#photo .phHint'); if (h) { h.textContent = 'Left stick move · Right stick orbit · ' + glyph('fire') + ' / ' + glyph('aim') + ' zoom · ' + glyph('jump') + ' photo · ' + glyph('crouch') + ' done'; h.classList.remove('fade'); clearTimeout(S.hintT); S.hintT = setTimeout(() => h.classList.add('fade'), 6000); } }
  const armed = now > S.padArm;
  const edge = (i, th) => { const n = B(i, th); const e = n && !prev[i]; prev[i] = n; return e && armed; };
  // sticks
  const l = radial(p.axes[0] || 0, p.axes[1] || 0, .15, 1.3), r = radial(p.axes[2] || 0, p.axes[3] || 0, .12, 1.6);
  S.mv.r = l.x * .8; S.mv.f = -l.y * .8; S.mv.u = ((B(BTN.UP) ? 1 : 0) - (B(BTN.DOWN) ? 1 : 0)) * .6;
  if (r.m > 0) A.orbit(g, r.x * dt * 360, r.y * dt * 300);
  const z = val(BTN.R2) - val(BTN.L2); if (Math.abs(z) > .08) A.zoom(g, Math.exp(-z * dt * 1.6));
  if (edge(BTN.CROSS)) A.snap(g);
  if (edge(BTN.CIRCLE) || edge(BTN.OPTIONS)) { A.close(g); return; }
  if (edge(BTN.SQUARE)) A.hud(g);
  if (edge(BTN.TRIANGLE)) A.reset(g);
  if (edge(BTN.R3)) A.vig(g);
  const a = edge(BTN.R1), b = edge(BTN.RIGHT); if (a || b) A.filter(g, 1);
  const c = edge(BTN.L1), d = edge(BTN.LEFT); if (c || d) A.filter(g, -1);
  void kindOf;
}
