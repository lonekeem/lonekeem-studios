// PAD-1 (v1.9.240): controller layer shared by story, survival, the multiplayer town and Prop Hunt (they all poll game/input.js).
// Standard Gamepad API mapping, so a PS5 DualSense / PS4 DualShock / Xbox pad over Bluetooth or USB works on Android Chrome,
// desktop Chrome / Edge and iOS Safari. Extra input only: it never touches the on-screen #touch layout.
//
//   Left stick  move              Right stick  look (radial dead-zone + curve, slows while aiming)
//   R2  shoot / drive: gas        L2  aim / drive: brake        Left stick  steer in a vehicle
//   Cross  jump                   Circle  crouch                Square  interact (reload when nothing is near)
//   Triangle  switch weapon       R1  grenade                   L1  dodge roll
//   L3  sprint (latched)          R3  camera view               Options  pause        Share  camera view
//   D-pad  up use · down heal · left / right switch weapon      (menus: D-pad moves, Cross selects, Circle goes back, see ui/padnav.js)
//
// Rumble goes through gamepad.vibrationActuator only (never navigator.vibrate, the phone itself never buzzes) and is a Setting.

export const BTN = { CROSS: 0, CIRCLE: 1, SQUARE: 2, TRIANGLE: 3, L1: 4, R1: 5, L2: 6, R2: 7, SHARE: 8, OPTIONS: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, PS: 16, PAD: 17 };

const st = { prev: {}, padT: 0, hold: 0, lastUse: 0, lastRumble: 0, vib: true, fireT: 0, kind: 'none', id: '' };

export function activePad() {
  let pads = []; try { pads = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch (e) { pads = []; }
  const ok = pads.filter(q => q && q.connected && q.buttons && q.buttons.length >= 6);
  return ok.find(q => q.mapping === 'standard') || ok[0] || null;
}
// 'ps' (DualSense / DualShock / PlayStation), 'xbox', 'other'. Default to PlayStation glyphs when we cannot tell.
export function kindOf(p) { const id = String((p && p.id) || '').toLowerCase();
  if (/054c|sony|playstation|dualsense|dualshock|wireless controller/.test(id) && !/xbox|045e/.test(id)) return 'ps';
  if (/xbox|045e|xinput|microsoft/.test(id)) return 'xbox'; return p ? 'ps' : 'none'; }
export const padKind = () => { const p = activePad(); return p ? kindOf(p) : st.kind; };
export const padName = () => { const p = activePad(); return p ? String(p.id).replace(/\s*\(.*$/, '').slice(0, 40) : ''; };

// ---- glyphs shown in prompts while a pad is the last thing used ----
const PS = { jump: '✕', crouch: '○', use: '□', reload: '□', swap: '△', gren: 'R1', roll: 'L1', aim: 'L2', fire: 'R2', pause: 'Options', view: 'R3', heal: 'D-pad ▼', sprint: 'L3', A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', View: 'Share', Start: 'Options' };
const XB = { jump: 'Ⓐ', crouch: 'Ⓑ', use: 'Ⓧ', reload: 'Ⓧ', swap: 'Ⓨ', gren: 'RB', roll: 'LB', aim: 'LT', fire: 'RT', pause: 'Menu', view: 'R3', heal: 'D-pad ▼', sprint: 'L3', A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', View: 'View', Start: 'Menu' };
export const glyph = (k) => ((padKind() === 'xbox' ? XB : PS)[k]) || k;
export const useGlyph = () => glyph('use');
// Turn the keyboard / touch wording of an objective hint into controller wording.
export function hintFor(h) { const u = glyph('use'), j = glyph('jump');
  return String(h).replace(/\(WASD \/ left stick\)/g, '(left stick)').replace(/\bE \/ ✋/g, u).replace(/\bPress E\b/g, 'Press ' + u).replace(/\bTap ✋/g, 'Press ' + u).replace(/✋ hand button/g, u)
    .replace(/GAS\/BRAKE \+ ◀ ▶ \([^)]*\)/g, glyph('fire') + ' gas / ' + glyph('aim') + ' brake + left stick').replace(/\bWASD\b/g, 'left stick').replace(/\bSpace\b/g, j).replace(/\bTap JUMP\b/gi, 'Press ' + j); }
// Controls screen: the table is written with Xbox letters; show PlayStation names when a PlayStation pad (or none) is in use.
export function psify(html) { if (padKind() === 'xbox') return html;
  return String(html).replace(/(<kbd class="pg[^"]*">)(A|B|X|Y|LB|RB|LT|RT|View|Start)(<\/kbd>)/g, (m, a, t, c) => a + (PS[t] || t) + c); }

// ---- rumble ----
// Controller motors only (vibrationActuator / the pad's own haptic actuator).
// Never navigator.vibrate: that buzzes the phone, and Keem rejected phone buzz.
export function rumble(strong = .5, weak = .5, ms = 80) {
  try { const s = window.__atq && window.__atq.game && window.__atq.game.settings; if (s && s.padVib === false) return; } catch (e) { /* settings not ready */ }
  if (!st.vib) return; const t = performance.now(); if (t - st.lastUse > 20000 || t - st.lastRumble < 35) return; // only while the pad is what the player is using
  const p = activePad(); if (!p) return; st.lastRumble = t;
  try { const a = p.vibrationActuator; if (a && a.playEffect) { const r = a.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: Math.min(1, weak), strongMagnitude: Math.min(1, strong) }); r && r.catch && r.catch(() => { }); return; }
    const h = p.hapticActuators && p.hapticActuators[0]; if (h && h.pulse) { const r = h.pulse(Math.min(1, Math.max(strong, weak)), ms); r && r.catch && r.catch(() => { }); } } catch (e) { /* no rumble on this pad */ }
}
const KINDS = { hurt: [.9, .6, 220], fire: [.12, .35, 45], gren: [.35, .2, 90], hit: [.7, .5, 140], crash: [1, .8, 260], jump: [0, .2, 35], pick: [.1, .3, 50] };
export function rumbleKind(k, s = 1) { const v = KINDS[k]; if (v) rumble(v[0] * s, v[1] * s, v[2]); }
if (typeof window !== 'undefined') window.__padRumble = (k, s) => rumbleKind(k, s);

// ---- sticks ----
// radial dead-zone, rescaled so the stick starts at 0 right outside the zone, then a response curve (fine aim near the centre, fast at the edge)
export function radial(x, y, dead, pow = 1) { const m = Math.hypot(x, y); if (m <= dead) return { x: 0, y: 0, m: 0 }; const s = Math.min(1, (m - dead) / (1 - dead)), k = Math.pow(s, pow) / m; return { x: x * k, y: y * k, m: s }; }
export const LOOK_POW = 1.75;

export function padDrive() { // R2 gas, L2 brake, left stick steer (used by game/pctl.js stepVehicle). Stick-up is not gas.
  const p = activePad(); if (!p) return null; const v = i => (p.buttons[i] ? (p.buttons[i].value != null ? p.buttons[i].value : (p.buttons[i].pressed ? 1 : 0)) : 0);
  const s = radial(p.axes[0] || 0, p.axes[1] || 0, .12, 1.25);
  const gas = v(BTN.R2) > .05 ? v(BTN.R2) : 0, brk = v(BTN.L2) > .05 ? v(BTN.L2) : 0, steer = s.x;
  if (gas || brk || Math.abs(steer) > .08) st.lastUse = performance.now(); // a trigger or a steer is the player using the pad, even if gameplay poll has not run yet
  return { gas, brk, steer, use: performance.now() - st.lastUse < 4000 }; }

// ---- gameplay poll (called from Input.poll; replaces the old inline gamepad block) ----
export function padPoll(I, dt) {
  const p = activePad(); const set = I.g && I.g.settings || {}; st.vib = set.padVib !== false;
  if (!p) { st.kind = 'none'; return false; }
  st.kind = kindOf(p); st.id = p.id; const ax = p.axes || [];
  const B = (i, th = .5) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > th));
  const t = performance.now();
  if (B(0) || B(1) || B(2) || B(3) || B(7, .2) || B(6, .2) || Math.hypot(ax[0] || 0, ax[1] || 0) > .3 || Math.hypot(ax[2] || 0, ax[3] || 0) > .3) st.lastUse = t;
  // a menu / photo mode is up, or this is the first frame back from a hidden tab: re-arm without edges
  // so the Cross that pressed "Continue" doesn't also jump. A slow frame must NOT do this — on a heavy
  // first load the old 800ms gap ate every press (Cross never jumped, Square never reloaded).
  const hold = window.__padMenu || (document.body && document.body.classList.contains('photo'));
  const woke = !document.hidden && st.wasHidden; st.wasHidden = !!document.hidden;
  if (hold || woke) { for (let i = 0; i < p.buttons.length; i++) st.prev[i] = B(i, i === 6 || i === 7 ? .2 : .5); if (hold) return true; }
  const PD = Math.max(.08, I.padDead || .15), PS_ = set.padSens || 1, sens = set.sens || 1;
  // move: radial dead-zone, linear after it (a gentle push still walks)
  const m = radial(ax[0] || 0, ax[1] || 0, PD, 1); if (m.m > 0) I.move.set(m.x, m.y);
  // look: radial dead-zone + curve; a steady full push ramps up a little (turn around quickly); slower while aiming
  const lk = radial(ax[2] || 0, ax[3] || 0, Math.max(PD, .1), LOOK_POW);
  st.hold = lk.m > .92 ? Math.min(1, st.hold + dt * 1.6) : Math.max(0, st.hold - dt * 4);
  const ramp = 1 + .45 * st.hold, aimK = (I.aim || B(BTN.L2, .2)) ? .55 : 1;
  I.look.x += lk.x * dt * 2.6 * PS_ * sens * ramp * aimK; I.look.y += lk.y * dt * 2.0 * PS_ * sens * ramp * aimK * (I.ys ? I.ys() : 1);
  const edge = (i, th) => { const now = B(i, th); const e = now && !st.prev[i]; st.prev[i] = now; return e; };
  // Square: interact when something is in reach, otherwise reload (the town also uses it for its alternate action)
  if (edge(BTN.SQUARE)) { let near = false; try { near = I.g && I.g.nearUse ? !!I.g.nearUse() : !!I.padNear; } catch (e) { near = !!I.padNear; } I.edge[near ? 'use' : 'reload'] = true; try { I.g.skipLine && I.g.skipLine(); } catch (e) { /* no dialogue */ } }
  if (edge(BTN.CROSS)) { I.edge.jump = true; }
  if (edge(BTN.CIRCLE)) I.edge.crouch = true;
  if (edge(BTN.TRIANGLE)) I.edge.swap = true;
  if (edge(BTN.R1)) { I.edge.gren = true; rumbleKind('gren'); }
  if (edge(BTN.L1)) I.edge.roll = true;
  { const l = edge(BTN.LEFT), r = edge(BTN.RIGHT); if (l || r) I.edge.swap = true; }
  if (edge(BTN.UP)) I.edge.use = true;
  if (edge(BTN.DOWN)) I.edge.heal = true;
  if (edge(BTN.SHARE) || edge(BTN.R3)) I.edge.view = true;
  const l3 = edge(BTN.L3); if (l3) I.padRun = !I.padRun; if (Math.hypot(ax[0] || 0, ax[1] || 0) < .3) I.padRun = false;
  const r2 = B(BTN.R2, .25); if (edge(BTN.R2, .25)) { I.edge.atk = true; st.fireT = 0; } if (r2) { I.atk = true; st.fireT -= dt; if (st.fireT <= 0) { st.fireT = .16; rumbleKind('fire'); } } else st.fireT = 0;
  if (B(BTN.L2, .25)) I.aim = true; if (I.padRun) I.run = true;
  if (edge(BTN.OPTIONS)) { I.g.onPause && I.g.onPause(); }
  return false;
}
