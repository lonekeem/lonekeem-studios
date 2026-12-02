// Premade voiced quick-chat wheel for multiplayer town. Reuses #mpt .chatui (no #touch changes).
// Voice comes from the character (creator / Change look). Male/female remain default aliases.
// Play as Keem is locked to Jamal. Lines are lazy-loaded from sfx/qc/{voice}_{id}.mp3.
// Compact radial wheel (~8 slices per page) near Say, organized by category (Callouts, Team,
// Social, Replies). Tap or hold Say, swipe to a line and release to say it. Swipe or the
// arrow flips the page. Reply uses the same compact wheel. Must not cover locked #touch.

import { resolveVoice, setPlayerVoice, clipName, voiceOf, keemLocked } from '../voices.js';

export const QC_CATS = [
  { id: 'callouts', label: 'Callouts' },
  { id: 'team', label: 'Team' },
  { id: 'social', label: 'Social' },
  { id: 'replies', label: 'Replies' },
];

export const QC_LINES = [
  // Callouts
  { id: 'behind', cat: 'callouts', label: 'Behind you!', text: 'Behind you!' },
  { id: 'zleft', cat: 'callouts', label: 'Zombies left!', text: 'Zombies left!' },
  { id: 'ammo', cat: 'callouts', label: 'Need ammo', text: 'Need ammo!' },
  { id: 'cover', cat: 'callouts', label: 'Cover me', text: 'Cover me!' },
  { id: 'reload', cat: 'callouts', label: 'Reloading', text: 'Reloading!' },
  { id: 'horde', cat: 'callouts', label: 'Horde coming!', text: 'Horde coming!' },
  { id: 'quiet', cat: 'callouts', label: 'Stay quiet', text: 'Stay quiet!' },
  { id: 'here', cat: 'callouts', label: 'Over here!', text: 'Over here!' },
  { id: 'clear', cat: 'callouts', label: 'All clear', text: "It's clear." },
  { id: 'help', cat: 'callouts', label: 'Need help', text: 'I need help!' },
  { id: 'right', cat: 'callouts', label: 'On the right!', text: 'On the right!' },
  { id: 'left', cat: 'callouts', label: 'On the left!', text: 'On the left!' },
  // Team
  { id: 'follow', cat: 'team', label: 'Follow me', text: 'Follow me!' },
  { id: 'move', cat: 'team', label: "Let's move", text: "Let's move!" },
  { id: 'wait', cat: 'team', label: 'Wait up', text: 'Wait up!' },
  { id: 'car', cat: 'team', label: "Car's here", text: "Car's here, get in!" },
  { id: 'gas', cat: 'team', label: 'Gas station', text: "Let's go to the gas station!" },
  { id: 'waypoint', cat: 'team', label: 'Waypoint', text: 'Follow the waypoint!' },
  { id: 'house', cat: 'team', label: 'In the house', text: 'In the house!' },
  { id: 'heal', cat: 'team', label: 'Need a bandage', text: 'I need a bandage!' },
  { id: 'open', cat: 'team', label: "It's open!", text: "It's open!", interact: 'door' },
  { id: 'look', cat: 'team', label: 'Check this out', text: 'Check this out!', interact: 'loot' },
  { id: 'fuel', cat: 'team', label: 'We need gas', text: 'We need gas!' },
  { id: 'bridge', cat: 'team', label: 'The bridge', text: 'Meet me at the bridge!' },
  // Social
  { id: 'hi', cat: 'social', label: 'Hi!', text: 'Hi!' },
  { id: 'thanks', cat: 'social', label: 'Thanks', text: 'Thanks.' },
  { id: 'niceshot', cat: 'social', label: 'Nice shot!', text: 'Nice shot!' },
  { id: 'goodgame', cat: 'social', label: 'Good game', text: 'Good game!' },
  { id: 'cheer', cat: 'social', label: 'We got this', text: 'We got this!' },
  { id: 'joke1', cat: 'social', label: 'Anyone hungry?', text: 'Anyone else hungry? Just me?' },
  { id: 'joke2', cat: 'social', label: 'Not built for this', text: 'I was not built for running!' },
  { id: 'ready', cat: 'social', label: "I'm ready", text: 'Ready when you are!' },
  { id: 'wow', cat: 'social', label: 'That was close', text: 'Whoa, that was close!' },
  { id: 'bye', cat: 'social', label: 'See you later', text: 'See you later!' },
  { id: 'lol', cat: 'social', label: 'Kinda funny', text: 'That was kinda funny.' },
  { id: 'respect', cat: 'social', label: 'Respect', text: 'Respect.' },
  // Replies
  { id: 'yes', cat: 'replies', label: 'Yes', text: 'Yeah.' },
  { id: 'no', cat: 'replies', label: 'No', text: 'No.' },
  { id: 'sorry', cat: 'replies', label: 'Sorry', text: 'Sorry.' },
  { id: 'coming', cat: 'replies', label: 'On my way', text: "On my way!" },
  { id: 'gotit', cat: 'replies', label: 'Got it', text: 'Got it!' },
  { id: 'withyou', cat: 'replies', label: "I'm with you", text: "I'm with you!" },
  { id: 'lead', cat: 'replies', label: 'You lead', text: "You lead, I'll follow!" },
  { id: 'goahead', cat: 'replies', label: 'Go ahead', text: 'Go ahead!' },
  { id: 'nice', cat: 'replies', label: 'Nice!', text: 'Nice!' },
  { id: 'later', cat: 'replies', label: 'In a minute', text: 'In a minute!' },
  { id: 'stay', cat: 'replies', label: 'Stay close', text: 'Stay close!' },
  { id: 'allgood', cat: 'replies', label: 'All good', text: 'All good!' },
];

export const QC_REPLIES = {
  behind: ['thanks', 'here', 'yes'],
  zleft: ['gotit', 'coming', 'yes'],
  ammo: ['here', 'wait', 'gotit'],
  cover: ['gotit', 'coming', 'yes'],
  reload: ['wait', 'here', 'yes'],
  horde: ['gotit', 'coming', 'move'],
  quiet: ['gotit', 'yes', 'stay'],
  here: ['yes', 'coming', 'move'],
  clear: ['yes', 'move', 'follow'],
  help: ['coming', 'here', 'wait'],
  right: ['gotit', 'yes', 'coming'],
  left: ['gotit', 'yes', 'coming'],
  follow: ['yes', 'wait', 'lead'],
  move: ['yes', 'wait', 'follow'],
  wait: ['yes', 'sorry', 'coming'],
  car: ['yes', 'coming', 'no'],
  gas: ['yes', 'coming', 'wait'],
  waypoint: ['yes', 'gotit', 'coming'],
  house: ['yes', 'coming', 'wait'],
  heal: ['coming', 'here', 'gotit'],
  open: ['thanks', 'move', 'yes'],
  look: ['thanks', 'here', 'yes'],
  fuel: ['gotit', 'yes', 'coming'],
  bridge: ['yes', 'coming', 'wait'],
  hi: ['hi', 'yes', 'thanks'],
  thanks: ['yes', 'allgood'],
  niceshot: ['thanks', 'nice', 'yes'],
  goodgame: ['goodgame', 'thanks', 'yes'],
  cheer: ['yes', 'cheer', 'gotit'],
  joke1: ['lol', 'yes', 'no'],
  joke2: ['lol', 'yes', 'sorry'],
  ready: ['yes', 'coming', 'wait'],
  wow: ['yes', 'wow', 'allgood'],
  bye: ['bye', 'yes', 'thanks'],
  lol: ['lol', 'yes', 'thanks'],
  respect: ['thanks', 'respect', 'yes'],
  yes: ['thanks', 'follow'],
  no: ['sorry', 'wait'],
  sorry: ['yes', 'allgood', 'thanks'],
  coming: ['thanks', 'wait', 'yes'],
  gotit: ['thanks', 'yes'],
  withyou: ['thanks', 'lead', 'yes'],
  lead: ['yes', 'gotit', 'follow'],
  goahead: ['yes', 'gotit', 'thanks'],
  nice: ['thanks', 'yes'],
  later: ['yes', 'wait', 'gotit'],
  stay: ['yes', 'gotit', 'follow'],
  allgood: ['thanks', 'yes'],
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
.qcwheel .qctitle{position:absolute;left:50%;top:100%;bottom:auto;transform:translateX(-50%);margin-top:4px;padding:2px 7px;border-radius:7px;background:rgba(14,16,22,.78);font:650 8px system-ui;color:#cfead6ee;pointer-events:none;white-space:nowrap;text-shadow:0 1px 2px #000c}
.qcwheel .qccat{position:absolute;left:50%;top:6px;transform:translateX(-50%);font:700 8px system-ui;color:#ffe9a8;pointer-events:none;white-space:nowrap;letter-spacing:.04em}
`;

export function qcVoiceOf(look) {
  return resolveVoice(look);
}

export function setQcVoice(v, look) {
  return setPlayerVoice(v, look);
}

export function qcPages() {
  const pages = [];
  for (const cat of QC_CATS) {
    const lines = QC_LINES.filter(l => l.cat === cat.id);
    for (let i = 0; i < lines.length; i += PAGE) pages.push({ cat: cat.id, label: cat.label, lines: lines.slice(i, i + PAGE), part: Math.floor(i / PAGE), parts: Math.ceil(lines.length / PAGE) });
  }
  return pages;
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

const AVOID = LOCKED.concat([
  '#mpt .chatui', '#mpt .stick', '#mpt .btns', '#mpt .infbar', '#mpt .mini', '#mpt .top', '#mpt .bars',
  '#mini', '#hpTxt', '#ammoTxt', '#wbar', '#hudr2', '#hudTop', '#obj', '#stickBase', '#tHorn', '.emwheel',
]);
const TITLE_H = 20;

function visRect(sel) {
  const n = document.querySelector(sel);
  if (!n) return null;
  const r = n.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const cs = getComputedStyle(n);
  if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return null;
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

function avoidRects() {
  const out = [];
  const seen = new Set();
  for (const sel of AVOID) {
    const r = visRect(sel);
    if (!r) continue;
    const k = [r.left, r.top, r.right, r.bottom].map(v => v.toFixed(1)).join(',');
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

function placeNear(el, anchor, size) {
  const b = anchor.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const pad = 8;
  const boxH = size + TITLE_H;
  const obstacles = avoidRects();
  const ar = anchor.getBoundingClientRect();
  if (ar.width >= 2 && ar.height >= 2) obstacles.push({ left: ar.left, top: ar.top, right: ar.right, bottom: ar.bottom });
  const boxAt = (cx, cy) => ({
    left: cx - size / 2,
    top: cy - size / 2,
    right: cx + size / 2,
    bottom: cy - size / 2 + boxH,
  });
  const onScreen = (box) => box.left >= pad && box.top >= pad && box.right <= vw - pad && box.bottom <= vh - pad;
  const clear = (box) => onScreen(box) && !obstacles.some(r => rectsOverlap(box, r, 4));
  const apply = (cx, cy) => {
    el.style.position = 'fixed';
    el.style.left = (cx - size / 2) + 'px';
    el.style.top = (cy - size / 2) + 'px';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.style.zIndex = '12';
  };
  const chat = visRect('#mpt .chatui');
  const cr = chat || b;
  const rightEdge = Math.max(b.right, cr.right);
  // Prefer just under Say when that stays clear (empty chat). If chat has grown,
  // sit to the right of the chat box and the Say button so the wheel never covers
  // chat, health, the joystick, the weapon bar, or any button.
  const preferred = [
    { cx: b.left + b.width * 0.55, cy: b.bottom + pad + size / 2 },
    { cx: rightEdge + pad + size / 2, cy: b.bottom + pad + size / 2 },
    { cx: rightEdge + pad + size / 2, cy: Math.max(pad + size / 2, Math.min(vh - pad - boxH + size / 2, b.top + size / 2)) },
    { cx: b.left + b.width * 0.55, cy: b.top - pad - boxH + size / 2 },
    { cx: cr.left - pad - size / 2, cy: b.bottom + pad + size / 2 },
  ];
  const wantX = b.left + b.width * 0.55;
  const wantY = b.bottom + pad + size / 2;
  let best = null, bestD = Infinity;
  const consider = (cx, cy) => {
    cx = Math.max(size / 2 + pad, Math.min(vw - size / 2 - pad, cx));
    cy = Math.max(size / 2 + pad, Math.min(vh - pad - boxH + size / 2, cy));
    if (!clear(boxAt(cx, cy))) return;
    const d = (cx - wantX) * (cx - wantX) + (cy - wantY) * (cy - wantY);
    if (d < bestD) { bestD = d; best = { cx, cy }; }
  };
  for (const p of preferred) consider(p.cx, p.cy);
  for (let cy = pad + size / 2; cy <= vh - pad - boxH + size / 2; cy += 10) {
    for (let cx = pad + size / 2; cx <= vw - size / 2 - pad; cx += 10) consider(cx, cy);
  }
  if (best) { apply(best.cx, best.cy); return; }
  // Last resort: pick the on-screen spot with the least overlap area.
  let least = null, bestHit = Infinity;
  const samples = preferred.concat([
    { cx: vw / 2, cy: vh / 2 },
    { cx: rightEdge + pad + size / 2, cy: (vh - boxH) / 2 + size / 2 },
  ]);
  for (const p of samples) {
    let cx = Math.max(size / 2 + pad, Math.min(vw - size / 2 - pad, p.cx));
    let cy = Math.max(size / 2 + pad, Math.min(vh - pad - boxH + size / 2, p.cy));
    const box = boxAt(cx, cy);
    let hit = 0;
    if (!onScreen(box)) hit += 10000;
    for (const r of obstacles) {
      if (!rectsOverlap(box, r, 0)) continue;
      const w = Math.min(box.right, r.right) - Math.max(box.left, r.left);
      const h = Math.min(box.bottom, r.bottom) - Math.max(box.top, r.top);
      hit += Math.max(0, w) * Math.max(0, h);
    }
    if (hit < bestHit) { bestHit = hit; least = { cx, cy }; }
  }
  if (least) apply(least.cx, least.cy);
  else apply(wantX, wantY);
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
  let liveId = '', ptr = null;

  const pages = () => qcPages();
  const linesOf = () => {
    if (mode === 'reply' && replyFrom) {
      const ids = QC_REPLIES[replyFrom.line] || ['yes', 'no', 'thanks'];
      return ids.map(lineById).filter(Boolean);
    }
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
    const ps = pages();
    const more = mode === 'say' && ps.length > 1;
    const meta = pageMeta();
    const title = mode === 'reply' && replyFrom ? `<div class="qctitle">Reply</div>` : (mode === 'say' ? `<div class="qctitle">${esc(meta.label || '')}${meta.parts > 1 ? ' ' + (meta.part + 1) + '/' + meta.parts : ''}</div>` : '');
    const cat = '';
    const pg = '';
    const flip = (mode === 'say' && more)
      ? `<button type="button" class="qcflip" aria-label="${page + 1 < ps.length ? 'Next lines' : 'Previous lines'}">${page + 1 < ps.length ? '›' : '‹'}</button>`
      : (mode === 'reply' ? `<button type="button" class="qcflip" aria-label="Close">✕</button>` : '');
    wheel.classList.toggle('reply', mode === 'reply');
    wheel.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${paths}<circle class="qchub" cx="50" cy="50" r="15.5"></circle></svg>${labels}${cat}${title}${flip}${pg}`;
  };

  const place = () => placeNear(wheel, btn, mode === 'reply' ? REPLY : WHEEL);

  const setOpen = (v, nextMode) => {
    if (nextMode) mode = nextMode;
    open = v;
    if (open) {
      try { if (window.__dance && window.__dance.close) window.__dance.close(); } catch (e) { /* dance */ }
      paintWheel(); place();
    }
    wheel.classList.toggle('on', open);
    btn.classList.toggle('on', open && mode === 'say');
  };

  const flipPage = (dir) => {
    if (mode !== 'say') return;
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

  // v1.9.187: other players' lines were silent. aud.play() returns null when the clip is not decoded yet (only YOUR voice is pre-warmed), and the old
  // code then just started a load and never played it. Now a missing clip is loaded and played as soon as it arrives (if still fresh), and the
  // other player's whole voice set is warmed the first time we hear them.
  const warmed = new Set();
  const warmVoice = v => { if (!v || warmed.has(v) || !aud || !aud.load) return; warmed.add(v); QC_LINES.forEach(l => { try { aud.load(clipName(v, l.id)); } catch (e) { /* ignore */ } }); };
  const play = (voice, id, pos) => {
    if (!aud) return;
    const name = clipName(voice, id);
    const opts = { bus: aud.voiceBus || undefined, jit: 0, pos: pos || null, flat: !pos, ref: 5, maxD: 60, vol: 1 };
    try { aud.unlock && aud.unlock(); } catch (e) { /* ignore */ }
    try {
      if (!aud.play) return;
      if (pos) aud.at && aud.at(pos);
      const s = aud.play(name, opts);
      if ((!s || (s.dummy && !(aud.bufs && aud.bufs[name]))) && aud.load) {
        const t0 = performance.now();
        Promise.resolve(aud.load(name)).then(b => { if (b && performance.now() - t0 < 4000) { try { if (pos) aud.at && aud.at(pos); const s2 = aud.play(name, opts); if (window.__qcLog) window.__qcLog.push({ name, deferred: true, ok: !!(s2 && !s2.dummy) }); } catch (e) { /* ignore */ } } }).catch(() => {});
      }
      if (window.__qcLog) window.__qcLog.push({ name, pos: !!pos, ok: !!(s && !s.dummy), t: Math.round(performance.now()) });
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
  const mo = new MutationObserver(() => { if (open) place(); });
  try { mo.observe(chat, { childList: true, subtree: true, characterData: true, attributes: true }); } catch (e) { /* ignore */ }

  const suggest = (id) => {
    suggestId = id;
    const ps = pages();
    const idx = ps.findIndex(pg => pg.lines.some(l => l.id === id));
    if (idx >= 0) page = idx;
    mode = 'say';
    setOpen(true, 'say');
    highlight(id);
  };

  const prev = net.onEvt;
  net.onEvt = (e, id) => {
    if (e && e.t === 'qc' && e.line) {
      if (id !== net.id) {
        warmVoice(e.v || 'miles');
        let px = e.x, pz = e.z; try { const R = T.remotes && T.remotes.get && T.remotes.get(id); if (R && Number.isFinite(R.x) && (R.x || R.z)) { px = R.x; pz = R.z; } } catch (err) { /* ignore */ }
        play(e.v || 'miles', e.line, { x: px, y: 1.5, z: pz });
        try { if (T.showBubble) T.showBubble(id, e.text || (lineById(e.line) || {}).text || ''); } catch (err) { /* bubble */ }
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
    QC_LINES.forEach(l => { try { aud && aud.load && aud.load(clipName(v, l.id)); } catch (e) { /* ignore */ } });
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
      try { mo.disconnect(); } catch (e) { /* ignore */ }
      try { wheel.remove(); } catch (e) { /* ignore */ }
      try { if (window.__qc === api) delete window.__qc; } catch (e) { /* ignore */ }
    },
    setVoice: setQcVoice, voiceOf: qcVoiceOf,
  };
  try { window.__qc = api; } catch (e) { /* ignore */ }
  return api;
}
