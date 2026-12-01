// Premade voiced quick-chat wheel for multiplayer town. Reuses #mpt .chatui (no #touch changes).
// Gender is picked in Settings (qcVoice: male|female). Lines are lazy-loaded from sfx/qc/.
// Compact radial wheel (~8 slices per page) near Say: tap or hold Say, swipe to a line and
// release to say it (a tap on a slice also works). Swipe or the arrow flips the page.
// Reply uses the same compact wheel. Must not cover the joystick, RUN/CRCH, or locked #touch.

export const QC_LINES = [
  { id: 'behind', label: 'Behind you!', text: 'Behind you!' },
  { id: 'follow', label: 'Follow me', text: 'Follow me!' },
  { id: 'thanks', label: 'Thanks', text: 'Thanks.' },
  { id: 'help', label: 'Need help', text: 'I need help!' },
  { id: 'here', label: 'Over here', text: 'Over here!' },
  { id: 'reload', label: 'Reloading', text: 'Reloading!' },
  { id: 'clear', label: 'All clear', text: "It's clear." },
  { id: 'wait', label: 'Wait up', text: 'Wait up!' },
  { id: 'move', label: "Let's move", text: "Let's move!" },
  { id: 'sorry', label: 'Sorry', text: 'Sorry.' },
  { id: 'yes', label: 'Yes', text: 'Yeah.' },
  { id: 'no', label: 'No', text: 'No.' },
  { id: 'open', label: "It's open!", text: "It's open!", interact: 'door' },
  { id: 'look', label: 'Check this out', text: 'Check this out!', interact: 'loot' },
];

export const QC_REPLIES = {
  behind: ['thanks', 'here', 'yes'],
  follow: ['yes', 'wait', 'no'],
  thanks: ['yes', 'sorry'],
  help: ['here', 'move', 'wait'],
  here: ['yes', 'wait', 'move'],
  reload: ['wait', 'here', 'yes'],
  clear: ['yes', 'move', 'follow'],
  wait: ['yes', 'sorry', 'move'],
  move: ['yes', 'wait', 'follow'],
  sorry: ['yes', 'thanks'],
  yes: ['thanks', 'follow'],
  no: ['sorry', 'wait'],
  open: ['thanks', 'move', 'yes'],
  look: ['thanks', 'here', 'yes'],
};

const PAGE = 8;
const WHEEL = 168;
const REPLY = 128;
const LOCKED = ['#stick', '#tRun', '#tCrouch', '#tJump', '#tRoll', '#tReload', '#tAtk', '#tUse', '#tAim', '#lbtns', '#tGas', '#tBrake'];

const CSS = `#mpt .chatui .qcbar{display:flex;gap:4px;align-items:center}
#mpt .chatui .qcbtn{flex:none;min-width:44px;min-height:32px;padding:0 8px;border-radius:8px;border:1px solid #ffffff44;background:#1c2029cc;color:#dbe7df;font:700 12px system-ui;touch-action:none;z-index:11}
#mpt .chatui .qcbtn.on{border-color:#ffd34a;background:#ffd34a22;color:#ffe9a8}
.qcwheel{display:none;position:fixed;width:${WHEEL}px;height:${WHEEL}px;box-sizing:border-box;border-radius:50%;background:rgba(16,18,24,.62);border:1px solid rgba(255,211,74,.38);box-shadow:0 4px 16px #0006;z-index:12;pointer-events:auto;overflow:visible;touch-action:none}
.qcwheel.on{display:block}
.qcwheel.reply{width:${REPLY}px;height:${REPLY}px}
.qcwheel svg{width:100%;height:100%;display:block;pointer-events:none}
.qcwheel .qcslice{pointer-events:auto;fill:rgba(255,255,255,.08);stroke:rgba(255,255,255,.16);stroke-width:.6;cursor:pointer}
.qcwheel .qcslice.hi,.qcwheel .qcslice.sug{fill:rgba(255,211,74,.32);stroke:rgba(255,211,74,.85)}
.qcwheel .qchub{pointer-events:none;fill:rgba(14,16,22,.88)}
.qcwheel .qclab{position:absolute;left:0;top:0;width:52px;margin-left:-26px;margin-top:-14px;text-align:center;font:650 9px/1.12 system-ui;color:#f3f6f4;text-shadow:0 1px 2px #000c;pointer-events:none;user-select:none;white-space:normal}
.qcwheel.reply .qclab{width:52px;margin-left:-26px;font-size:9px}
.qcwheel .qcflip{position:absolute;left:50%;top:50%;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;border:1px solid #ffd34a66;background:#1c2029ee;color:#ffe9a8;font:700 14px/28px system-ui;padding:0;cursor:pointer;z-index:2}
.qcwheel .qcflip:active{background:#ffd34a33}
.qcwheel .qcpg{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);font:600 8px system-ui;color:#cfead6cc;pointer-events:none;letter-spacing:.04em}
.qcwheel .qctitle{position:absolute;left:50%;bottom:6px;top:auto;transform:translateX(-50%);font:650 8px system-ui;color:#cfead6cc;pointer-events:none;white-space:nowrap}
`;

export function qcVoiceOf() {
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
    return s.qcVoice === 'female' ? 'female' : 'male';
  } catch (e) { return 'male'; }
}

export function setQcVoice(v) {
  const voice = v === 'female' ? 'female' : 'male';
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
    s.qcVoice = voice;
    localStorage.setItem('atq3.settings', JSON.stringify(s));
  } catch (e) { /* ignore */ }
  return voice;
}

export function lineById(id) { return QC_LINES.find(l => l.id === id) || null; }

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
  // Prefer just below and slightly toward the center of the Say button, to the right of RUN/CRCH.
  let cx = b.left + b.width * 0.55;
  let cy = b.bottom + size * 0.58;
  const clampC = () => {
    cx = Math.max(size / 2 + pad, Math.min(vw - size / 2 - pad, cx));
    cy = Math.max(size / 2 + pad, Math.min(vh - size / 2 - pad, cy));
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
  // Nudge away from locked touch controls if we somehow overlap (never move the controls).
  const wr = () => ({ left: cx - size / 2, top: cy - size / 2, right: cx + size / 2, bottom: cy + size / 2 });
  const nudges = [[24, 0], [40, 0], [0, 24], [0, -24], [48, 16], [64, 0], [-24, 24], [24, -16], [80, 20]];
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

export function attachQuickChat(T, { net, me, aud, root, myName }) {
  const style = document.getElementById('qc-css') || Object.assign(document.createElement('style'), { id: 'qc-css' });
  style.textContent = CSS;
  if (!style.parentNode) document.head.append(style);

  const chat = root.querySelector('.chatui'); if (!chat) return { send() {}, dispose() {} };
  const form = chat.querySelector('.chatform');
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'qcbtn'; btn.textContent = 'Say'; btn.title = 'Voiced quick chat';
  const inp = form && form.querySelector('input');
  if (form) { form.style.display = 'flex'; form.style.gap = '4px'; if (inp) inp.style.flex = '1'; form.append(btn); }
  else chat.append(btn);

  const wheel = document.createElement('div');
  wheel.className = 'qcwheel';
  wheel.setAttribute('role', 'menu');
  wheel.setAttribute('aria-label', 'Quick chat');
  // Mount on body (fixed) so the compact wheel sits next to Say and is not stretched to the chat box width.
  document.body.append(wheel);

  let open = false, mode = 'say', page = 0, replyFrom = null, lastSend = 0, suggestId = '';
  let pages = 1, liveId = '', ptr = null;

  const linesOf = () => {
    if (mode === 'reply' && replyFrom) {
      const ids = QC_REPLIES[replyFrom.line] || ['yes', 'no', 'thanks'];
      return ids.map(lineById).filter(Boolean);
    }
    const start = page * PAGE;
    return QC_LINES.slice(start, start + PAGE);
  };

  const paintWheel = () => {
    const lines = linesOf();
    const n = Math.max(lines.length, 1);
    const r0 = 16, r1 = 49;
    const paths = lines.map((l, i) => {
      const cls = [(l.id === liveId ? 'hi' : ''), (l.id === suggestId ? 'sug' : '')].filter(Boolean).join(' ');
      return `<path class="qcslice${cls ? ' ' + cls : ''}" data-q="${esc(l.id)}" d="${slicePath(i, n, r0, r1)}"></path>`;
    }).join('');
    const labels = lines.map((l, i) => {
      const mid = startAng(n) + ((i + 0.5) / n) * Math.PI * 2;
      const lr = 33.5;
      const x = 50 + lr * Math.cos(mid);
      const y = 50 + lr * Math.sin(mid);
      return `<div class="qclab" style="left:${x}%;top:${y}%">${esc(l.label)}</div>`;
    }).join('');
    const more = mode === 'say' && QC_LINES.length > PAGE;
    pages = more ? Math.ceil(QC_LINES.length / PAGE) : 1;
    const title = mode === 'reply' && replyFrom ? `<div class="qctitle">Reply</div>` : '';
    const pg = mode === 'say' && more ? `<div class="qcpg">${page + 1}/${pages}</div>` : '';
    const flip = (mode === 'say' && more)
      ? `<button type="button" class="qcflip" aria-label="${page + 1 < pages ? 'Next lines' : 'Previous lines'}">${page + 1 < pages ? '›' : '‹'}</button>`
      : (mode === 'reply' ? `<button type="button" class="qcflip" aria-label="Close">✕</button>` : '');
    wheel.classList.toggle('reply', mode === 'reply');
    wheel.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${paths}<circle class="qchub" cx="50" cy="50" r="15.5"></circle></svg>${labels}${title}${flip}${pg}`;
  };

  const place = () => placeNear(wheel, btn, mode === 'reply' ? REPLY : WHEEL);

  const setOpen = (v, nextMode) => {
    if (nextMode) mode = nextMode;
    open = v;
    if (open) { paintWheel(); place(); }
    wheel.classList.toggle('on', open);
    btn.classList.toggle('on', open && mode === 'say');
  };

  const flipPage = (dir) => {
    if (mode !== 'say') return;
    const nPages = Math.max(1, Math.ceil(QC_LINES.length / PAGE));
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
    if (dist < inner || dist > outer) return { id: null, dist, dx: x, dy: y, inner: true, miss: dist > outer };
    const lines = linesOf();
    const n = Math.max(lines.length, 1);
    let ang = Math.atan2(y, x) - startAng(n);
    if (ang < 0) ang += Math.PI * 2;
    ang = ang % (Math.PI * 2);
    const i = Math.min(n - 1, Math.floor((ang / (Math.PI * 2)) * n));
    return { id: lines[i] && lines[i].id, dist, dx: x, dy: y };
  };

  const highlight = (id) => {
    if (liveId === id) return;
    liveId = id || '';
    wheel.querySelectorAll('.qcslice').forEach(p => p.classList.toggle('hi', p.getAttribute('data-q') === liveId));
  };

  const play = (voice, id, pos) => {
    if (!aud) return;
    const name = 'qc/' + voice + '_' + id;
    try {
      if (aud.play) {
        if (pos) aud.at && aud.at(pos);
        aud.play(name, { bus: aud.voiceBus || undefined, jit: 0, pos: pos || null, flat: !pos, ref: 4, maxD: 52, vol: 1 });
      }
    } catch (e) { /* missing file is fine; text still shows */ }
  };

  const send = (id, reason) => {
    const l = lineById(id); if (!l) return;
    const now = performance.now(); if (now - lastSend < 700) return; lastSend = now;
    const voice = qcVoiceOf();
    const name = (typeof myName === 'function' ? myName() : myName) || 'Survivor';
    play(voice, id, null);
    try { net.evt({ t: 'qc', v: voice, line: id, text: l.text, x: me.x, z: me.z, name, why: reason || '' }); } catch (e) { /* ignore */ }
    try { if (T.pushChat) T.pushChat(name, l.text, true); } catch (e) { /* ignore */ }
    setOpen(false);
    replyFrom = null;
    if (id === suggestId) suggestId = '';
    liveId = '';
  };

  const showReply = (fromName, lineId) => {
    replyFrom = { name: fromName, line: lineId, at: performance.now() };
    mode = 'reply';
    page = 0;
    setOpen(true, 'reply');
  };

  const onPtrDown = (ev, from) => {
    if (ev.button != null && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const t = ev.target;
    if (t && t.closest && t.closest('.qcflip')) return; // click handler flips
    if (!open) {
      mode = 'say';
      if (from === 'btn') { /* keep current page */ }
      setOpen(true, 'say');
    } else if (from === 'btn' && mode === 'reply') {
      mode = 'say';
      setOpen(true, 'say');
    }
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
    // Horizontal (or vertical-enough page) swipe flips the page.
    if (open && mode === 'say' && travel > 44 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      flipPage(dx < 0 ? 1 : -1);
      highlight('');
      return;
    }
    const h = hitSlice(ev.clientX, ev.clientY);
    if (h && h.id && (start.from === 'wheel' || travel > 10 || (h && !h.inner))) {
      send(h.id, mode === 'reply' ? 'reply' : '');
      return;
    }
    // Tap Say while the say-wheel is already open (no swipe) closes it.
    if (start.from === 'btn' && travel < 12 && dt < 400 && mode === 'say' && open && start.t /* opened before this down? */) {
      // If the wheel was already open when we pressed Say, close. We opened it in onPtrDown if it was closed,
      // so detect "was already open" by whether this down started with open-from-btn on an already-on wheel.
      // Use a flag: if travel is a tap and the pointer never left the button, toggle close only when we didn't just open.
      if (start.openedAlready) setOpen(false);
    }
  };

  // Track whether the wheel was already open before this pointerdown on Say.
  const btnDown = (ev) => {
    const already = open && mode === 'say';
    onPtrDown(ev, 'btn');
    if (ptr) ptr.openedAlready = already;
  };
  const btnUp = (ev) => {
    if (!ptr || ev.pointerId !== ptr.id) {
      // pointerup may fire after capture lost
    }
    onPtrUp(ev);
  };

  btn.addEventListener('pointerdown', btnDown);
  btn.addEventListener('pointermove', onPtrMove);
  btn.addEventListener('pointerup', btnUp);
  btn.addEventListener('pointercancel', ev => { if (ptr && ev.pointerId === ptr.id) ptr = null; });
  btn.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); });

  wheel.addEventListener('pointerdown', ev => onPtrDown(ev, 'wheel'));
  wheel.addEventListener('pointermove', onPtrMove);
  wheel.addEventListener('pointerup', onPtrUp);
  wheel.addEventListener('pointercancel', ev => { if (ptr && ev.pointerId === ptr.id) ptr = null; });
  wheel.addEventListener('click', ev => {
    const flip = ev.target.closest && ev.target.closest('.qcflip');
    if (flip) {
      ev.preventDefault(); ev.stopPropagation();
      if (mode === 'reply') setOpen(false);
      else flipPage(1);
      return;
    }
    // slice taps are handled on pointerup; ignore leftover click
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

  const suggest = (id) => {
    suggestId = id;
    const idx = QC_LINES.findIndex(l => l.id === id);
    if (idx >= 0) page = Math.floor(idx / PAGE);
    mode = 'say';
    setOpen(true, 'say');
    highlight(id);
  };

  const prev = net.onEvt;
  net.onEvt = (e, id) => {
    if (e && e.t === 'qc' && e.line) {
      if (id !== net.id) {
        play(e.v === 'female' ? 'female' : 'male', e.line, { x: e.x, y: 1.2, z: e.z });
        try { if (T.pushChat) T.pushChat(e.name || 'Survivor', e.text || (lineById(e.line) || {}).text || e.line, false); } catch (err) { /* ignore */ }
        const d = Math.hypot((e.x || 0) - me.x, (e.z || 0) - me.z);
        if (d < 28) showReply(e.name || 'Survivor', e.line);
      }
      return;
    }
    if (prev) return prev(e, id);
  };

  const onDoor = () => suggest('open');
  const onLoot = () => suggest('look');

  const warm = () => {
    const v = qcVoiceOf();
    QC_LINES.forEach(l => { try { aud && aud.load && aud.load('qc/' + v + '_' + l.id); } catch (e) { /* ignore */ } });
  };
  setTimeout(warm, 1800);

  const api = {
    send, suggest, onDoor, onLoot, showReply,
    openSay: () => { mode = 'say'; setOpen(true, 'say'); },
    openReply: (n, id) => showReply(n || 'Survivor', id || 'help'),
    close: () => setOpen(false),
    flip: (d) => flipPage(d),
    isOpen: () => open,
    modeOf: () => mode,
    pageOf: () => page,
    dispose() {
      setOpen(false);
      net.onEvt = prev;
      document.removeEventListener('pointerdown', onDocDown, true);
      removeEventListener('resize', onResize);
      try { wheel.remove(); } catch (e) { /* ignore */ }
      try { if (window.__qc === api) delete window.__qc; } catch (e) { /* ignore */ }
    },
    setVoice: setQcVoice, voiceOf: qcVoiceOf,
  };
  try { window.__qc = api; } catch (e) { /* ignore */ }
  return api;
}
