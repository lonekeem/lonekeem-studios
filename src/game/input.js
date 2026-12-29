import * as THREE from 'three';
import { padPoll } from './gamepad.js'; // PAD-HOOK
const $ = (s) => document.querySelector(s);
const atqPtr = (x, y) => (window.__atqPtr ? window.__atqPtr(x, y) : { x, y });
const atqDlt = (dx, dy) => (window.__atqDlt ? window.__atqDlt(dx, dy) : { x: dx, y: dy });
// Keyboard + mouse, touch (virtual joystick, camera drag, on-screen buttons) and gamepad.
export class Input {
  constructor(g) { this.g = g; this.keys = {}; this.move = new THREE.Vector2(); this.look = new THREE.Vector2(); this.edge = {}; this.prev = {}; this.atk = false; this.aim = false; this.run = false; this.touchRun = false; this.btn = {};
    const sens = () => (this.g.settings.sens || 1); this.ys = () => (this.g.settings.invertY ? -1 : 1); this.tapFire = 0; this.holdFire = false; this.autoAtk = false; this.lastLook = 0;
    addEventListener('keydown', e => { if (e.repeat || e.__atqHandled) return; this.keys[e.code] = true; if (e.code === 'Escape' || e.code === 'KeyP') this.escEdge = true; /* v1.9.90: a quick tap between two slow frames still pauses */ const map = { KeyE: 'use', KeyF: 'use', Space: 'jump', ControlLeft: 'roll', KeyQ: 'swap', KeyR: 'reload', KeyG: 'gren', KeyH: 'heal', KeyC: 'crouch', KeyV: 'view', Enter: 'skip', KeyJ: 'atk' }; if (e.code === 'KeyQ' && document.getElementById('wbar') && document.getElementById('wbar').classList.contains('on')) { /* weapon bar uses Q to open/close */ } else { const m = map[e.code]; if (m) this.edge[m] = true; } if (e.code === 'Enter' && this.g && this.g.skipLine) this.g.skipLine(); });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    const stageEl = $('#stage'); let drag = null;
    stageEl.addEventListener('mousedown', e => { if (!e.target || e.target.id !== 'gl') return; if (this.g.paused) return; const cv = e.target; if (matchMedia('(pointer:fine)').matches && !document.pointerLockElement && cv.requestPointerLock) { try { cv.requestPointerLock(); } catch (x) {} }
      if (e.button === 0) { this.mAtk = true; this.edge.atk = true; } if (e.button === 2) this.mAim = true; drag = atqPtr(e.clientX, e.clientY); });
    addEventListener('mouseup', e => { if (e.button === 0) this.mAtk = false; if (e.button === 2) this.mAim = false; drag = null; });
    stageEl.addEventListener('contextmenu', e => { if (e.target && e.target.id === 'gl') e.preventDefault(); });
    addEventListener('mousemove', e => { if (this.g.paused) return; const pl = document.pointerLockElement; if (pl && pl.id === 'gl') { const d = atqDlt(e.movementX, e.movementY); this.look.x += d.x * .0024 * sens(); this.look.y += d.y * .0024 * sens() * this.ys(); } else if (drag) { const p = atqPtr(e.clientX, e.clientY); this.look.x += (p.x - drag.x) * .005 * sens(); this.look.y += (p.y - drag.y) * .005 * sens() * this.ys(); drag = p; } });
    // touch: stick
    const zone = $('#stickZone'), base = $('#stickBase'), knob = $('#stickKnob'); this.stickId = null; this.stick = new THREE.Vector2();
    zone.addEventListener('touchstart', e => { if (!this.g.settings.hudv2) { /* v1.9.7 classic stick: centred on the base when touched inside it, otherwise where you touch */ const t = e.changedTouches[0]; this.stickId = t.identifier; this.stkS = 1; base.style.transform = ''; const r = base.getBoundingClientRect(), c = atqPtr(r.left + r.width / 2, r.top + r.height / 2), tp = atqPtr(t.clientX, t.clientY); this.sc = Math.hypot(tp.x - c.x, tp.y - c.y) < r.width / 2 ? { x: c.x, y: c.y } : { x: tp.x, y: tp.y }; this.stickMove(t); e.preventDefault(); return; } if (this.stickId != null) return; const t = e.changedTouches[0]; const fixed = this.g.settings.stick === 'fixed'; const sc = parseFloat(getComputedStyle(base).getPropertyValue('--ss')) || 1; this.stkS = sc;
      base.style.transform = ''; const r = base.getBoundingClientRect(), h = atqPtr(r.left + r.width / 2, r.top + r.height / 2), tp = atqPtr(t.clientX, t.clientY); const half = 60;
      if (fixed) { if (Math.hypot(tp.x - h.x, tp.y - h.y) > half * sc * 1.9) return; this.stickId = t.identifier; this.sc = { x: h.x, y: h.y }; base.style.transform = `scale(${sc})`; }
      else { const zr = zone.getBoundingClientRect(), z0 = atqPtr(zr.left, zr.top), z1 = atqPtr(zr.right, zr.bottom), m = half * sc + 6; const minx = Math.min(z0.x, z1.x) + m, maxx = Math.max(z0.x, z1.x) - m, miny = Math.min(z0.y, z1.y) + m, maxy = Math.max(z0.y, z1.y) - m; const cx = Math.min(maxx, Math.max(minx, tp.x)), cy = Math.min(maxy, Math.max(miny, tp.y)); this.stickId = t.identifier; this.sc = { x: cx, y: cy }; base.style.transform = `translate(${cx - h.x}px,${cy - h.y}px) scale(${sc})`; }
      base.classList.remove('idle'); this.stickMove(t); e.preventDefault(); }, { passive: false });
    zone.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === this.stickId) this.stickMove(t); e.preventDefault(); }, { passive: false });
    const end = e => { for (const t of e.changedTouches) { if (t.identifier === this.stickId) { this.stickId = null; this.stick.set(0, 0); knob.style.transform = ''; base.style.transform = ''; if (this.g.settings.hudv2) base.classList.add('idle'); } if (t.identifier === this.lookId) { this.lookId = null; this.ringOff(); this.holdFire = false; const L = this.lt; if (L && this.g.settings.ctl === 'simple' && !L.moved && performance.now() - L.t0 < 280) { this.edge.atk = true; this.tapFire = .45; } this.lt = null; } } };
    zone.addEventListener('touchend', end); zone.addEventListener('touchcancel', end);
    // touch: camera drag anywhere else on the canvas/stage
    const st = $('#stage');
    st.addEventListener('touchstart', e => { /* v1.9.11: drop a stale look/stick finger (its touchend can be lost if the element under it was removed) so the camera never gets stuck dead */ const live = id => id != null && [...e.touches].some(q => q.identifier === id); if (this.lookId != null && !live(this.lookId)) { this.lookId = null; this.ringOff(); this.lt = null; this.holdFire = false; } if (this.stickId != null && !live(this.stickId)) { this.stickId = null; this.stick.set(0, 0); knob.style.transform = ''; }
      for (const t of e.changedTouches) { if (t.target.closest('button') || t.target.closest('#wbar') || t.target.closest('#stickZone')) continue; /* v1.9.11: the dialogue box no longer swallows look drags (a plain tap on it still skips the line) */ if (this.lookId == null) { this.lookId = t.identifier; this.lp = atqPtr(t.clientX, t.clientY); this.lt = { t0: performance.now(), x0: this.lp.x, y0: this.lp.y, moved: false }; this.ringOn(this.lp.x, this.lp.y); } } }, { passive: true });
    st.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === this.lookId) { const p = atqPtr(t.clientX, t.clientY); this.look.x += (p.x - this.lp.x) * .0065 * sens(); this.look.y += (p.y - this.lp.y) * .0065 * sens() * this.ys(); if (this.lt && Math.hypot(p.x - this.lt.x0, p.y - this.lt.y0) > 16) this.lt.moved = true; this.lp = p; if (this.lt) this.ringMove(p.x - this.lt.x0, p.y - this.lt.y0); } }, { passive: true });
    st.addEventListener('touchend', end); st.addEventListener('touchcancel', end); addEventListener('touchend', end, true); addEventListener('touchcancel', end, true); // v1.9.11: also catch the end of a drag that began on an element that was removed/moved
    // buttons
    const hold = (id, k) => { const b = $(id); if (!b) return; const on = e => { e.preventDefault(); e.stopPropagation(); /* Fire mode: Tap to shoot fires once per tap (edge only), Hold to fire keeps firing while held (default) */ const tap = k === 'atk' && !!(this.g && this.g.settings && this.g.settings.fireMode === 'tap'); this.btn[k] = !tap; this.edge[k] = true; b.classList.add('on'); }; const off = e => { this.btn[k] = false; b.classList.remove('on'); };
      b.addEventListener('touchstart', on, { passive: false }); b.addEventListener('touchend', off); b.addEventListener('touchcancel', off); b.addEventListener('mousedown', e => { on(e); }); b.addEventListener('mouseup', off); b.addEventListener('mouseleave', off); };
    const toggle = (id, k, cb) => { const b = $(id); if (!b) return; const f = e => { e.preventDefault(); e.stopPropagation(); cb ? cb(b) : (this.edge[k] = true); }; b.addEventListener('touchstart', f, { passive: false }); b.addEventListener('click', e => { if (e.pointerType !== 'touch' && e.detail !== 0) f(e); }); };
    hold('#tAtk', 'atk'); hold('#tAtk2', 'atk'); toggle('#tRoll', 'roll'); toggle('#tJump', 'jump'); toggle('#tUse', 'use'); toggle('#tReload', 'reload');
    toggle('#tRun', 'run', b => { this.touchRun = !this.touchRun; b.classList.toggle('on', this.touchRun); }); toggle('#tCrouch', 'crouch', b => { this.edge.crouch = true; setTimeout(() => b.classList.toggle('on', !!(this.g.state && this.g.state.crouch)), 30); });
    { const ab = $('#tAim'); let t0 = 0, was = false; if (ab) { const dn = e => { if (!this.g.settings.hudv2) return; e.preventDefault(); e.stopPropagation(); was = this.tAim; this.tAim = true; t0 = e.timeStamp || performance.now(); ab.classList.add('on'); }; const up = e => { if (!this.g.settings.hudv2 || !t0) return; const held = (e.timeStamp || performance.now()) - t0; t0 = 0; if (held < 350) { this.tAim = !was; } else { this.tAim = false; } ab.classList.toggle('on', this.tAim); }; ab.addEventListener('touchstart', e => { this._tt = performance.now(); dn(e); }, { passive: false }); ab.addEventListener('touchend', e => { this._tt = performance.now(); up(e); }); ab.addEventListener('touchcancel', e => up(e)); ab.addEventListener('mousedown', e => { if (performance.now() - (this._tt || 0) > 800) dn(e); }); addEventListener('mouseup', e => { if (performance.now() - (this._tt || 0) > 800) up(e); }); } } // tap = toggle aim, hold = aim while held
    toggle('#tAim', 'aim', b => { if (this.g.settings.hudv2) return; this.tAim = !this.tAim; b.classList.toggle('on', this.tAim); }); // v1.9.7 classic: tap toggles aim
    toggle('#tSwap', 'swap'); toggle('#tGren', 'gren');
    document.querySelectorAll('#touch .rb, #hudr .rb').forEach(b => { const d = () => { b.classList.add('down'); }, u = () => b.classList.remove('down'); b.addEventListener('touchstart', d, { passive: true }); b.addEventListener('touchend', u); b.addEventListener('touchcancel', u); b.addEventListener('mousedown', d); b.addEventListener('mouseup', u); b.addEventListener('mouseleave', u); });
    toggle('#btnGren', 'gren'); toggle('#pfp', 'heal'); /* v1.9.90: tap your portrait to use a med kit (touch had no heal) */ toggle('#btnSwap', 'swap'); toggle('#btnView', 'view');
    $('#dlg').addEventListener('click', () => this.g && this.g.skipLine && this.g.skipLine());
  }
  setGame(g) {
    this.g = g;
    this.keys = {}; this.btn = {}; this.edge = {}; this.prev = {};
    this.move.set(0, 0); this.look.set(0, 0); this.stick.set(0, 0);
    this.stickId = null; this.lookId = null; this.lt = null;
    this.mAtk = false; this.mAim = false; this.tAim = false; this.touchRun = false; this.touchRunAuto = false;
    this.tapFire = 0; this.holdFire = false; this.escEdge = false;
    try { this.ringOff(); const k = $('#stickKnob'), b = $('#stickBase'); if (k) k.style.transform = ''; if (b) b.style.transform = ''; } catch (e) {}
    return this;
  }
  ringOn(x, y) { const r = document.getElementById('lookRing'); if (!r) return; r.style.left = x + 'px'; r.style.top = y + 'px'; r.firstChild.style.transform = ''; r.classList.add('on'); }
  ringMove(dx, dy) { const r = document.getElementById('lookRing'); if (!r) return; const l = Math.hypot(dx, dy), k = l > 36 ? 36 / l : 1; r.firstChild.style.transform = `translate(${dx * k}px,${dy * k}px)`; }
  ringOff() { const r = document.getElementById('lookRing'); r && r.classList.remove('on'); }
  stickMove(t) { const p = atqPtr(t.clientX, t.clientY), kS = this.stkS || 1, dx = (p.x - this.sc.x) / kS, dy = (p.y - this.sc.y) / kS, R = 55; const l = Math.hypot(dx, dy), k = l > R ? R / l : 1; this.stick.set(dx * k / R, dy * k / R); $('#stickKnob').style.transform = `translate(${dx * k}px,${dy * k}px)`; this.touchRunAuto = l > R * 1.25; }
  get padDead() { return this.g.settings.padDead || .15; }
  pressed(k) { const v = this.edge[k]; this.edge[k] = false; return v; }
  poll(dt) { const K = this.keys; let x = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), y = (K.KeyS ? 1 : 0) - (K.KeyW ? 1 : 0); if (K.ArrowRight) x = 1; if (K.ArrowLeft) x = -1; if (K.ArrowUp) y = -1; if (K.ArrowDown) y = 1;
    this.move.set(x, y); if (this.move.lengthSq() > 1) this.move.normalize(); if (this.stick.lengthSq() > .0025) this.move.copy(this.stick);
    this.run = !!(K.ShiftLeft || K.ShiftRight) || this.touchRun; if (this.tapFire > 0) this.tapFire -= dt; if (this.lt && !this.lt.moved && this.g.settings.ctl === 'simple' && performance.now() - this.lt.t0 > 280) this.holdFire = true; this.atk = !!(this.mAtk || this.btn.atk || K.KeyJ || this.holdFire); this.aim = !!(this.mAim || this.tAim);
    if (K.Escape || K.KeyP || this.escEdge) { K.Escape = K.KeyP = false; this.escEdge = false; this.g.onPause && this.g.onPause(); }
    padPoll(this, dt); /* PAD-HOOK (v1.9.240): controller mapping, curves and rumble live in game/gamepad.js (PlayStation / Xbox) */ }
}

let _sharedInput = null;
export function getSharedInput(g) { if (!_sharedInput) _sharedInput = new Input(g); else _sharedInput.setGame(g); return _sharedInput; }
