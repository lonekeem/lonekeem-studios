// Radial Dance / Emote wheel. Mirrors the compact Say wheel (pages, swipe, placement)
// and lives in #mpt .chatui, never touching the locked #touch layout.

import { EMOTE_CATS, EMOTE_ITEMS, emotePages, itemById, startEmote, stopEmote } from './emotes.js';

const PAGE = 8;
const WHEEL = 168;
const TITLE_H = 20; // page pill hangs under the wheel (same as the Say wheel)
const LOCKED = ['#stick', '#tRun', '#tCrouch', '#tJump', '#tRoll', '#tReload', '#tAtk', '#tUse', '#tAim', '#lbtns', '#tGas', '#tBrake'];

const CSS = `#mpt .chatui .chatform{display:flex;gap:4px;align-items:center}
#mpt .chatui .chatform input{flex:1;min-width:0;width:auto}
#mpt .chatui .qcbtn.dance{min-width:52px}
.emwheel{display:none;position:fixed;width:${WHEEL}px;height:${WHEEL}px;box-sizing:border-box;border-radius:50%;background:rgba(16,18,24,.62);border:1px solid rgba(255,211,74,.38);box-shadow:0 4px 16px #0006;z-index:12;pointer-events:auto;overflow:visible;touch-action:none}
.emwheel.on{display:block}
.emwheel svg{width:100%;height:100%;display:block;pointer-events:none}
.emwheel .qcslice{pointer-events:auto;fill:rgba(255,255,255,.08);stroke:rgba(255,255,255,.16);stroke-width:.6;cursor:pointer}
.emwheel .qcslice.hi{fill:rgba(255,211,74,.32);stroke:rgba(255,211,74,.85)}
.emwheel .qcslice.on{fill:rgba(127,212,154,.34);stroke:rgba(127,212,154,.9)}
.emwheel .qchub{pointer-events:none;fill:rgba(14,16,22,.88)}
.emwheel .qclab{position:absolute;left:0;top:0;width:52px;margin-left:-26px;margin-top:-14px;text-align:center;font:650 9px/1.12 system-ui;color:#f3f6f4;text-shadow:0 1px 2px #000c;pointer-events:none;user-select:none;white-space:normal}
.emwheel .qcflip{position:absolute;left:50%;top:50%;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;border:1px solid #ffd34a66;background:#1c2029ee;color:#ffe9a8;font:700 14px/28px system-ui;padding:0;cursor:pointer;z-index:2}
.emwheel .qcflip:active{background:#ffd34a33}
.emwheel .qctitle{position:absolute;left:50%;top:100%;bottom:auto;transform:translateX(-50%);margin-top:4px;padding:2px 7px;border-radius:7px;background:rgba(14,16,22,.78);font:650 8px system-ui;color:#cfead6ee;pointer-events:none;white-space:nowrap;text-shadow:0 1px 2px #000c}
`;

function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function startAng(n) { return -Math.PI / 2 - Math.PI / Math.max(n, 1); }
function slicePath(i, n, r0, r1) {
  const off = startAng(n);
  const a0 = off + (i / n) * Math.PI * 2;
  const a1 = off + ((i + 1) / n) * Math.PI * 2;
  const p = (r, a) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1);
  const [ix0, iy0] = p(r0, a0), [ix1, iy1] = p(r0, a1);
  const large = (a1 - a0) > Math.PI ? 1 : 0;
  return `M ${ix0.toFixed(2)} ${iy0.toFixed(2)} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r1} ${r1} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} L ${ix1.toFixed(2)} ${iy1.toFixed(2)} A ${r0} ${r0} 0 ${large} 0 ${ix0.toFixed(2)} ${iy0.toFixed(2)} Z`;
}
function rectsOverlap(a, b, pad) {
  const p = pad || 0;
  return a.left < b.right + p && a.right > b.left - p && a.top < b.bottom + p && a.bottom > b.top - p;
}
function placeNear(el, anchor, size) {
  const b = anchor.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const pad = 6;
  let cx = b.left + b.width * 0.55;
  let cy = b.bottom + size * 0.58;
  const clampC = () => {
    cx = Math.max(size / 2 + pad, Math.min(vw - size / 2 - pad, cx));
    cy = Math.max(size / 2 + pad, Math.min(vh - size / 2 - pad - TITLE_H, cy)); // leave room for the page pill under the wheel
  };
  clampC();
  const apply = () => {
    el.style.position = 'fixed';
    el.style.left = (cx - size / 2) + 'px';
    el.style.top = (cy - size / 2) + 'px';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.style.zIndex = '12';
  };
  apply();
  const wr = () => ({ left: cx - size / 2, top: cy - size / 2, right: cx + size / 2, bottom: cy + size / 2 + TITLE_H });
  const nudges = [[24, 0], [40, 0], [0, 24], [0, -24], [48, 16], [64, 0], [-24, 24], [24, -16], [80, 20], [-40, 20]];
  const hitsLocked = () => LOCKED.some(sel => {
    const n = document.querySelector(sel);
    if (!n) return false;
    const r = n.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(n);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false;
    return rectsOverlap(wr(), r, 2);
  });
  if (hitsLocked()) {
    for (const [dx, dy] of nudges) {
      cx = b.left + b.width * 0.55 + dx;
      cy = b.bottom + size * 0.58 + dy;
      clampC();
      apply();
      if (!hitsLocked()) break;
    }
  }
}

function startDanceMusic(aud) {
  if (!aud) return;
  try {
    const go = () => {
      if (!aud._tbuf) return;
      if (!aud._tbuf.dance && aud._tbuf.menu) aud._tbuf.dance = aud._tbuf.menu;
      else if (!aud._tbuf.dance && aud._tbuf.loading) aud._tbuf.dance = aud._tbuf.loading;
      if (aud._tbuf.dance && aud._startTrack) aud._startTrack('dance', { loop: true, fade: 0.45, gain: 0.22 });
    };
    if (aud.loadTracks) aud.loadTracks().then(go).catch(() => {});
    else go();
  } catch (e) { /* optional music */ }
}
function stopDanceMusic(aud) {
  try { if (aud && aud._stopTrack) aud._stopTrack('dance', 0.4); } catch (e) { /* ignore */ }
}

export function attachDanceWheel(T, { net, me, aud, root }) {
  const style = document.getElementById('em-css') || Object.assign(document.createElement('style'), { id: 'em-css' });
  style.textContent = CSS;
  if (!style.parentNode) document.head.append(style);

  const chat = root && root.querySelector('.chatui'); if (!chat) return { play() {}, dispose() {} };
  const form = chat.querySelector('.chatform');
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'qcbtn dance'; btn.textContent = 'Dance'; btn.title = 'Dances and emotes';
  if (form) form.append(btn); else chat.append(btn);

  const wheel = document.createElement('div');
  wheel.className = 'qcwheel emwheel';
  wheel.setAttribute('role', 'menu');
  wheel.setAttribute('aria-label', 'Dances and emotes');
  document.body.append(wheel);

  let open = false, page = 0, liveId = '', ptr = null;

  const pages = () => emotePages();
  const linesOf = () => {
    const ps = pages();
    const pg = ps[Math.max(0, Math.min(page, ps.length - 1))] || ps[0];
    return (pg && pg.lines) || [];
  };
  const pageMeta = () => {
    const ps = pages();
    return ps[Math.max(0, Math.min(page, ps.length - 1))] || ps[0] || { label: '', part: 0, parts: 1 };
  };

  const paintWheel = () => {
    const lines = linesOf();
    const n = Math.max(lines.length, 1);
    const r0 = 16, r1 = 49;
    const cur = me && me.emote;
    const paths = lines.map((l, i) => {
      const cls = [(l.id === liveId ? 'hi' : ''), (l.id === cur ? 'on' : '')].filter(Boolean).join(' ');
      return `<path class="qcslice${cls ? ' ' + cls : ''}" data-q="${esc(l.id)}" d="${slicePath(i, n, r0, r1)}"></path>`;
    }).join('');
    const labels = lines.map((l, i) => {
      const mid = startAng(n) + ((i + 0.5) / n) * Math.PI * 2;
      const lr = 33.5;
      const x = 50 + lr * Math.cos(mid);
      const y = 50 + lr * Math.sin(mid);
      return `<div class="qclab" style="left:${x}%;top:${y}%">${esc(l.label)}</div>`;
    }).join('');
    const ps = pages();
    const more = ps.length > 1;
    const meta = pageMeta();
    const title = `<div class="qctitle">${esc(meta.label || '')}${meta.parts > 1 ? ' ' + (meta.part + 1) + '/' + meta.parts : ''}</div>`;
    const flip = more ? `<button type="button" class="qcflip" aria-label="${page + 1 < ps.length ? 'Next' : 'Previous'}">${page + 1 < ps.length ? '›' : '‹'}</button>` : '';
    wheel.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${paths}<circle class="qchub" cx="50" cy="50" r="15.5"></circle></svg>${labels}${title}${flip}`;
  };

  const place = () => placeNear(wheel, btn, WHEEL);
  const setOpen = (v) => {
    open = v;
    if (open) {
      try { if (window.__qc && window.__qc.close) window.__qc.close(); } catch (e) { /* say */ }
      paintWheel(); place();
    }
    wheel.classList.toggle('on', open);
    btn.classList.toggle('on', open);
  };
  const flipPage = (dir) => {
    const nPages = Math.max(1, pages().length);
    if (dir == null) page = (page + 1) % nPages;
    else if (dir < 0) page = (page + nPages - 1) % nPages;
    else page = (page + 1) % nPages;
    liveId = '';
    paintWheel();
    place();
  };

  const hitSlice = (clientX, clientY) => {
    if (!open) return null;
    const r = wheel.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const x = clientX - cx, y = clientY - cy;
    const dist = Math.hypot(x, y);
    const rad = r.width / 2;
    const inner = rad * 0.30;
    const outer = rad * 1.02;
    if (dist < inner || dist > outer) return { id: null, dist, inner: true, miss: dist > outer };
    const lines = linesOf();
    const n = Math.max(lines.length, 1);
    let ang = Math.atan2(y, x) - startAng(n);
    if (ang < 0) ang += Math.PI * 2;
    ang = ang % (Math.PI * 2);
    const i = Math.min(n - 1, Math.floor((ang / (Math.PI * 2)) * n));
    return { id: lines[i] && lines[i].id, dist };
  };
  const highlight = (id) => {
    if (liveId === id) return;
    liveId = id || '';
    wheel.querySelectorAll('.qcslice').forEach(p => p.classList.toggle('hi', p.getAttribute('data-q') === liveId));
  };

  const charOf = () => (me && me.av && me.av.motion) || null;

  const play = (id) => {
    const item = itemById(id); if (!item) return false;
    if (me.drv || me.ride || me.rest || (me.dead && me.dead > 0)) return false;
    if (me.emote === id) { stop(); setOpen(false); return true; }
    const P = charOf();
    const ok = startEmote(P, id, {
      onStart: () => { me.emote = id; startDanceMusic(aud); if (open) paintWheel(); },
      onStop: () => { if (me.emote === id) me.emote = 0; stopDanceMusic(aud); if (open) paintWheel(); },
    });
    if (ok) { me.emote = id; startDanceMusic(aud); }
    setOpen(false);
    return ok;
  };

  const stop = (reason) => {
    const P = charOf();
    const id = me && me.emote;
    stopEmote(P, reason || 'stop');
    if (me) me.emote = 0;
    stopDanceMusic(aud);
    if (open) paintWheel();
    return !!id;
  };

  const onPtrDown = (ev, from) => {
    if (ev.button != null && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const t = ev.target;
    if (t && t.closest && t.closest('.qcflip')) return;
    if (!open) setOpen(true);
    const start = { x: ev.clientX, y: ev.clientY, t: performance.now(), from, id: ev.pointerId };
    const first = hitSlice(ev.clientX, ev.clientY);
    if (first && first.id) highlight(first.id);
    ptr = start;
    try { (from === 'btn' ? btn : wheel).setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
  };
  const onPtrMove = (ev) => {
    if (!ptr || ev.pointerId !== ptr.id) return;
    const h = hitSlice(ev.clientX, ev.clientY);
    if (h && h.id) highlight(h.id);
    else if (h && h.miss) highlight('');
  };
  const onPtrUp = (ev) => {
    if (!ptr || ev.pointerId !== ptr.id) return;
    const start = ptr; ptr = null;
    const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
    const travel = Math.hypot(dx, dy);
    const dt = performance.now() - start.t;
    if (open && travel > 44 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      flipPage(dx < 0 ? 1 : -1);
      highlight('');
      return;
    }
    const h = hitSlice(ev.clientX, ev.clientY);
    if (h && h.id && (start.from === 'wheel' || travel > 10 || (h && !h.inner))) {
      play(h.id);
      return;
    }
    if (start.from === 'btn' && travel < 12 && dt < 400 && start.openedAlready) setOpen(false);
  };
  const btnDown = (ev) => {
    const already = open;
    onPtrDown(ev, 'btn');
    if (ptr) ptr.openedAlready = already;
  };

  btn.addEventListener('pointerdown', btnDown);
  btn.addEventListener('pointermove', onPtrMove);
  btn.addEventListener('pointerup', onPtrUp);
  btn.addEventListener('pointercancel', ev => { if (ptr && ev.pointerId === ptr.id) ptr = null; });
  btn.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); });
  wheel.addEventListener('pointerdown', ev => onPtrDown(ev, 'wheel'));
  wheel.addEventListener('pointermove', onPtrMove);
  wheel.addEventListener('pointerup', onPtrUp);
  wheel.addEventListener('pointercancel', ev => { if (ptr && ev.pointerId === ptr.id) ptr = null; });
  wheel.addEventListener('click', ev => {
    const flip = ev.target.closest && ev.target.closest('.qcflip');
    if (flip) { ev.preventDefault(); ev.stopPropagation(); flipPage(1); return; }
    ev.preventDefault(); ev.stopPropagation();
  });

  const onDocDown = (ev) => {
    if (!open) return;
    const t = ev.target;
    if (t === btn || (btn.contains && btn.contains(t))) return;
    if (t === wheel || (wheel.contains && wheel.contains(t))) return;
    setOpen(false);
  };
  document.addEventListener('pointerdown', onDocDown, true);
  const onResize = () => { if (open) place(); };
  addEventListener('resize', onResize);

  const api = {
    play, stop,
    open: () => setOpen(true),
    close: () => setOpen(false),
    flip: (d) => flipPage(d),
    isOpen: () => open,
    pageOf: () => page,
    setPage: (i) => { page = Math.max(0, i | 0); if (open) { paintWheel(); place(); } },
    items: () => EMOTE_ITEMS.slice(),
    pages: () => emotePages(),
    cats: () => EMOTE_CATS.slice(),
    current: () => (me && me.emote) || 0,
    dispose() {
      setOpen(false);
      stop('dispose');
      document.removeEventListener('pointerdown', onDocDown, true);
      removeEventListener('resize', onResize);
      try { wheel.remove(); } catch (e) { /* ignore */ }
      try { btn.remove(); } catch (e) { /* ignore */ }
      try { if (window.__dance === api) delete window.__dance; } catch (e) { /* ignore */ }
    },
  };
  try { window.__dance = api; } catch (e) { /* ignore */ }
  return api;
}

export { startEmote, stopEmote, itemById, emotePages, EMOTE_ITEMS };
