// AQG-121 Private Messages + Edit Profile Photo: UI (title-screen Messages button with unread badge, Messages modal, photo editor).
// Data layer: ./dm.js. Never touches #touch / #btnLobby / the title menu layout (the button floats in the title top-left corner).
import * as DM from './dm.js';
import { onlineAllowed, googleAllowed } from '../ui/gate.js';
const netWhy = e => { const m = (e && e.message) || String(e || ''); return /Failed to fetch|NetworkError|Load failed|ERR_INTERNET|ERR_NETWORK/i.test(m) ? 'You are offline. Check your connection and try again.' : (m || 'Something went wrong. Try again.'); }; // v1.9.209 QA: no raw 'TypeError: Failed to fetch'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hue = n => [...String(n || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) * 47 % 360;
export const avatarHTML = (name, url, cls = 'dmav') => url ? `<img class="${cls}" src="${esc(url)}" alt="" referrerpolicy="no-referrer">` : `<span class="${cls} dmini" style="background:hsl(${hue(name)} 35% 32%)">${esc((String(name || '?').trim()[0] || '?').toUpperCase())}</span>`;
const when = iso => {
  const t = new Date(iso); if (isNaN(t)) return ''; const d = Date.now() - t.getTime();
  if (d < 60e3) return 'now'; if (d < 3600e3) return Math.floor(d / 60e3) + 'm'; if (d < 86400e3) return t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d < 6 * 86400e3) return t.toLocaleDateString([], { weekday: 'short' }); return t.toLocaleDateString([], { month: 'short', day: 'numeric' });
};
const stamp = iso => { const t = new Date(iso); return isNaN(t) ? '' : (Date.now() - t.getTime() < 86400e3 ? '' : t.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' · ') + t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
const world = () => import('./world.js');
const badgeTxt = n => n > 99 ? '99+' : String(n);

// ---------- my profile (name / photo) ----------
async function myProfile() { const W = await world(); return W.profile(); }
async function setMyPhoto(url) {
  const PR = await (await import('./cloud.js')).profiles(); const cur = PR.getProfile() || {};
  PR.saveProfile(Object.assign({}, cur, { avatarUrl: url || '' }));
  try { window.dispatchEvent(new CustomEvent('atq:profile-photo', { detail: { url: url || null } })); } catch (e) { /* ignore */ }
}

// ---------- title-screen button ----------
export function mountTitleButton() {
  if (!onlineAllowed()) return null; const title = document.getElementById('title'); if (!title || document.getElementById('btnMessages')) return document.getElementById('btnMessages');
  const b = document.createElement('button'); b.type = 'button'; b.id = 'btnMessages'; b.className = 'dmTitleBtn'; b.setAttribute('aria-label', 'Messages');
  b.innerHTML = '<span class="dmIco" aria-hidden="true">💬</span><span class="dmLbl">Messages</span><span class="dmBadge" hidden></span>';
  b.addEventListener('click', () => openMessages());
  title.append(b);
  DM.onUnread(n => { const s = b.querySelector('.dmBadge'); s.hidden = !n; s.textContent = n ? badgeTxt(n) : ''; b.setAttribute('aria-label', n ? `Messages, ${n} unread` : 'Messages'); });
  return b;
}

// ---------- Messages modal ----------
let M = null;
function build() {
  const root = document.createElement('div'); root.id = 'dmModal'; root.className = 'dmm hidden'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Private Messages');
  root.innerHTML = `<div class="dmPanel">
    <div class="dmHead"><button type="button" class="dmback">‹ Back</button><h2>MESSAGES</h2>
      <div class="dmMe" id="dmMe"></div></div>
    <div class="dmFlash hidden" id="dmFlash" role="status"></div>
    <div class="dmBody" id="dmBody">
      <div class="dmInbox">
        <div class="dmSearch"><input id="dmQ" type="search" maxlength="20" placeholder="New message: search players" autocomplete="off" enterkeyhint="search"></div>
        <div class="dmList" id="dmList"></div>
      </div>
      <div class="dmThread" id="dmThread">
        <div class="dmTHead" id="dmTHead"></div>
        <div class="dmMsgs" id="dmMsgs"></div>
        <form class="dmInput" id="dmForm" autocomplete="off"><input id="dmText" maxlength="500" placeholder="Message…" enterkeyhint="send"><button type="submit" class="primary" id="dmSend">Send</button></form>
      </div>
    </div></div>`;
  document.body.append(root);
  const q = s => root.querySelector(s);
  const S = { root, q, peer: null, rows: [], user: null, searching: false, timer: 0 };
  q('.dmback').onclick = () => { if (S.peer && root.classList.contains('narrow')) { closeThread(S); } else close(); };
  q('#dmQ').addEventListener('input', () => { clearTimeout(S.timer); S.timer = setTimeout(() => doSearch(S), 250); });
  q('#dmForm').addEventListener('submit', e => { e.preventDefault(); sendNow(S); });
  const fit = () => root.classList.toggle('narrow', window.innerWidth < 700); fit(); window.addEventListener('resize', fit);
  window.addEventListener('atq:dm-received', ev => { if (root.classList.contains('hidden')) return; const d = ev.detail || {}; if (S.peer && d.sender_id === S.peer.user_id) { loadThread(S, S.peer.user_id, true); } else loadInbox(S); });
  window.addEventListener('atq:profile-photo', () => { if (!root.classList.contains('hidden')) renderMe(S); });
  return S;
}
function flash(S, t) { const a = S.q('#dmFlash'); a.textContent = t; a.classList.remove('hidden'); clearTimeout(a._t); a._t = setTimeout(() => a.classList.add('hidden'), 4500); }
function close() { if (!M) return; M.root.classList.add('hidden'); M.peer = null; }
async function renderMe(S) {
  const p = await myProfile().catch(() => null); const el = S.q('#dmMe');
  if (!S.user) { el.innerHTML = ''; return; }
  el.innerHTML = `<button type="button" class="dmMeAv" id="dmEditPhoto" aria-label="Edit Photo">${avatarHTML(p && p.name, p && p.avatar, 'dmav')}<span class="dmCam" aria-hidden="true">📷</span></button><button type="button" class="dmEditBtn" id="dmEditPhoto2">Edit Photo</button>`;
  el.querySelector('#dmEditPhoto').onclick = el.querySelector('#dmEditPhoto2').onclick = () => openPhotoEditor();
}
export async function openMessages(opts = {}) {
  if (!onlineAllowed()) return; if (!M) M = build(); const S = M;
  S.root.classList.remove('hidden'); S.q('#dmQ').value = ''; S.peer = null; S.root.classList.remove('inThread');
  S.user = await DM.currentUser();
  if (!S.user) { renderSignedOut(S); return; }
  S.q('#dmBody').classList.remove('hidden'); renderMe(S);
  await loadInbox(S);
  let w = opts.with; if (typeof w === 'string') { const r = S.rows.find(x => x.user_id === w); const k = DM.knownPlayer(w); w = r || (k ? { user_id: w, name: k.name, avatar: k.avatar } : { user_id: w, name: 'Survivor', avatar: null }); }
  if (w && w.user_id) openThread(S, w); else if (!S.root.classList.contains('narrow') && S.rows.length) openThread(S, S.rows[0]); else renderEmptyThread(S);
}
function renderSignedOut(S) {
  S.q('#dmMe').innerHTML = '';
  S.q('#dmBody').classList.add('hidden');
  let so = S.q('#dmSignedOut'); if (!so) { so = document.createElement('div'); so.id = 'dmSignedOut'; so.className = 'dmSignedOut'; S.q('.dmPanel').append(so); }
  so.classList.remove('hidden');
  const g = googleAllowed();
  so.innerHTML = `<div class="dmBig">💬</div><h3>Private Messages &amp; Profile Photos</h3><p>Sign in with Google to message other survivors privately and set your own profile photo. Your messages are only ever seen by you and the player you are talking to.</p>${g ? '<button type="button" class="dmG" id="dmGoogle"><span class="gdot">G</span> Sign in with Google</button>' : '<p class="small">Google sign-in is turned off with this age setting.</p>'}`;
  const b = so.querySelector('#dmGoogle'); if (b) b.onclick = async () => { b.disabled = true; b.textContent = 'Opening Google…'; try { localStorage.setItem('atq.dm.resume', String(Date.now())); const o = await import('./online.js'); await o.signInGoogle('online'); } catch (e) { b.disabled = false; b.innerHTML = '<span class="gdot">G</span> Sign in with Google'; flash(S, 'Google sign-in unavailable: ' + (e.message || e)); } };
}
const hideSignedOut = S => { const so = S.q('#dmSignedOut'); if (so) so.classList.add('hidden'); };
async function loadInbox(S) {
  hideSignedOut(S); const list = S.q('#dmList'); if (!S.rows.length) list.innerHTML = '<div class="dmEmpty">Loading…</div>';
  try { S.rows = await DM.inbox(); } catch (e) { list.innerHTML = `<div class="dmEmpty">Can't load messages.<br><span class="small">${esc(netWhy(e))}</span><br><button type="button" id="dmRetry">Retry</button></div>`; const r = list.querySelector('#dmRetry'); if (r) r.onclick = () => loadInbox(S); return; }
  if (S.searching) return; renderInbox(S);
}
function renderInbox(S) {
  const list = S.q('#dmList');
  if (!S.rows.length) { list.innerHTML = '<div class="dmEmpty">No messages yet.<br><span class="small">Search a player\'s name above to start a private chat.</span></div>'; return; }
  list.innerHTML = S.rows.map(r => `<button type="button" class="dmRow${S.peer && S.peer.user_id === r.user_id ? ' sel' : ''}${r.unread ? ' new' : ''}" data-u="${esc(r.user_id)}">${avatarHTML(r.name, r.avatar)}<span class="dmRM"><span class="dmRT"><b>${esc(r.name)}</b><time>${esc(when(r.at))}</time></span><span class="dmSnip">${r.last_mine ? 'You: ' : ''}${esc(r.last_body)}</span></span>${r.unread ? `<span class="dmPill">${badgeTxt(r.unread)}</span>` : ''}</button>`).join('');
  list.querySelectorAll('.dmRow').forEach(b => b.onclick = () => openThread(S, S.rows.find(r => r.user_id === b.dataset.u)));
}
async function doSearch(S) {
  const v = S.q('#dmQ').value.trim(); const list = S.q('#dmList');
  if (v.length < 2) { S.searching = false; renderInbox(S); return; }
  S.searching = true; list.innerHTML = '<div class="dmEmpty">Searching…</div>';
  let rows = []; try { rows = await DM.search(v); } catch (e) { list.innerHTML = `<div class="dmEmpty">${esc(netWhy(e))}</div>`; return; }
  if (S.q('#dmQ').value.trim() !== v) return;
  list.innerHTML = `<div class="dmSecT">Players matching “${esc(v)}”</div>` + (rows.length ? rows.map(r => `<button type="button" class="dmRow" data-u="${esc(r.user_id)}">${avatarHTML(r.name, r.avatar)}<span class="dmRM"><span class="dmRT"><b>${esc(r.name)}</b></span><span class="dmSnip">Start a private chat</span></span><span class="dmGo">Message</span></button>`).join('') : '<div class="dmEmpty">No players found.</div>');
  list.querySelectorAll('.dmRow').forEach(b => b.onclick = () => { const r = rows.find(x => x.user_id === b.dataset.u); S.q('#dmQ').value = ''; S.searching = false; renderInbox(S); openThread(S, r); });
}
function renderEmptyThread(S) { S.q('#dmTHead').innerHTML = ''; S.q('#dmMsgs').innerHTML = '<div class="dmEmpty dmPick">Pick a conversation, or search a player to start one.</div>'; S.q('#dmForm').classList.add('hidden'); }
function closeThread(S) { S.peer = null; S.root.classList.remove('inThread'); renderInbox(S); renderEmptyThread(S); }
async function openThread(S, row) {
  if (!row) return; S.peer = { user_id: row.user_id, name: row.name, avatar: row.avatar || null };
  S.root.classList.add('inThread'); S.q('#dmForm').classList.remove('hidden');
  S.q('#dmTHead').innerHTML = `${avatarHTML(row.name, row.avatar)}<b>${esc(row.name)}</b><span class="small">Private chat</span>`;
  renderInbox(S); await loadThread(S, row.user_id);
  if (!S.root.classList.contains('narrow')) { try { S.q('#dmText').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}
async function loadThread(S, uid, live = false) {
  const box = S.q('#dmMsgs'); if (!live) box.innerHTML = '<div class="dmEmpty">Loading…</div>';
  let r; try { r = await DM.thread(uid); } catch (e) { box.innerHTML = `<div class="dmEmpty">Can't load this chat.<br><span class="small">${esc(netWhy(e))}</span></div>`; return; }
  if (!S.peer || S.peer.user_id !== uid) return;
  if (r.user) { S.peer.name = r.user.name; S.peer.avatar = r.user.avatar; S.q('#dmTHead').innerHTML = `${avatarHTML(r.user.name, r.user.avatar)}<b>${esc(r.user.name)}</b><span class="small">Private chat</span>`; }
  renderMsgs(S, r.messages || []);
  const row = S.rows.find(x => x.user_id === uid);
  if ((r.messages || []).some(m => m.sender_id === uid && !m.read_at) || (row && row.unread)) { try { await DM.markRead(uid); } catch (e) { /* ignore */ } if (row) row.unread = 0; if (!S.searching) renderInbox(S); }
}
function renderMsgs(S, msgs) {
  const box = S.q('#dmMsgs'); const peer = S.peer;
  if (!msgs.length) { box.innerHTML = `<div class="dmEmpty">Say hi to ${esc(peer.name)} 👋<br><span class="small">Only the two of you can see this chat.</span></div>`; return; }
  let last = 0;
  box.innerHTML = msgs.map(m => { const mine = m.sender_id !== peer.user_id; const t = new Date(m.created_at).getTime(); const gap = t - last > 10 * 60e3; last = t;
    return `${gap ? `<div class="dmTime">${esc(stamp(m.created_at))}</div>` : ''}<div class="dmMsg ${mine ? 'me' : 'them'}">${mine ? '' : avatarHTML(peer.name, peer.avatar, 'dmav xs')}<div class="dmBub">${esc(m.body)}</div></div>`; }).join('');
  box.scrollTop = box.scrollHeight;
}
async function sendNow(S) {
  const inp = S.q('#dmText'), btn = S.q('#dmSend'); const v = inp.value.trim(); if (!v || !S.peer) return;
  btn.disabled = true;
  try { await DM.send(S.peer.user_id, v); inp.value = ''; await loadThread(S, S.peer.user_id, true); loadInbox(S); }
  catch (e) { flash(S, 'Not sent: ' + netWhy(e)); }
  finally { btn.disabled = false; }
}

// ---------- Edit Profile Photo ----------
let P = null;
export async function openPhotoEditor() {
  const u = await DM.currentUser(); if (!u) { openMessages(); return; }
  if (!P) {
    const root = document.createElement('div'); root.id = 'dmPhoto'; root.className = 'dmPhoto hidden'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Edit Profile Photo');
    root.innerHTML = `<div class="dmPCard"><div class="dmPHead"><h3>Edit Profile Photo</h3><button type="button" class="dmx" aria-label="Close">✕</button></div>
      <div class="dmPRow"><div class="dmPPrev"><canvas id="dmPCan" width="256" height="256"></canvas><div class="dmPCur" id="dmPCur"></div></div>
      <div class="dmPCtl"><p class="small" id="dmPHint">Pick a photo from your phone. It is cropped to a square and shrunk to 256×256 before upload.</p>
        <label class="dmZoom hidden" id="dmZoomRow">Zoom <input type="range" id="dmZoom" min="1" max="3" step="0.01" value="1"></label>
        <div class="dmPBtns"><button type="button" id="dmPick">Choose Photo</button><button type="button" class="primary" id="dmPSave" disabled>Save Photo</button><button type="button" id="dmPRemove">Remove Photo</button></div>
        <div class="dmPMsg small" id="dmPMsg" role="status"></div></div></div>
      <input type="file" id="dmFile" accept="image/*" hidden></div>`;
    document.body.append(root);
    const q = s => root.querySelector(s); const can = q('#dmPCan');
    P = { root, q, src: null, zoom: 1, px: 0, py: 0 };
    const draw = () => { if (P.src) DM.drawSquare(P.src, can, P.zoom, P.px, P.py); };
    const msg = (t, bad) => { const m = q('#dmPMsg'); m.textContent = t || ''; m.classList.toggle('bad', !!bad); };
    P.msg = msg;
    q('.dmx').onclick = () => root.classList.add('hidden');
    q('#dmPick').onclick = () => q('#dmFile').click();
    q('#dmFile').onchange = async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      msg('Loading photo…');
      try { P.src = await DM.decodeImage(f); P.zoom = 1; P.px = P.py = 0; q('#dmZoom').value = '1'; root.classList.add('has'); q('#dmZoomRow').classList.remove('hidden'); draw(); q('#dmPSave').disabled = false; msg('Drag to move, zoom to fit, then Save.'); }
      catch (er) { msg(er.message, true); }
    };
    q('#dmZoom').oninput = e => { P.zoom = +e.target.value; draw(); };
    let drag = null;
    can.addEventListener('pointerdown', e => { if (!P.src) return; drag = { x: e.clientX, y: e.clientY, px: P.px, py: P.py }; can.setPointerCapture(e.pointerId); });
    can.addEventListener('pointermove', e => { if (!drag) return; const d = (window.__atqDlt || ((x, y) => ({ x, y })))(e.clientX - drag.x, e.clientY - drag.y); const w = can.offsetWidth || 1, h = can.offsetHeight || 1; /* v1.9.209 QA: rotated-portrait safe drag */ P.px = Math.max(-1, Math.min(1, drag.px - d.x / w * 2)); P.py = Math.max(-1, Math.min(1, drag.py - d.y / h * 2)); draw(); });
    can.addEventListener('pointerup', () => { drag = null; }); can.addEventListener('pointercancel', () => { drag = null; });
    q('#dmPSave').onclick = async () => {
      const b = q('#dmPSave'); if (!P.src) return; b.disabled = true; msg('Uploading…');
      try { const blob = await DM.squareBlob(P.src, P.zoom, P.px, P.py); const url = await DM.uploadPhoto(blob); await setMyPhoto(url); msg('Photo updated ✔'); await showCur(); setTimeout(() => root.classList.add('hidden'), 700); }
      catch (er) { msg('Could not save: ' + er.message, true); b.disabled = false; }
    };
    q('#dmPRemove').onclick = async () => {
      const b = q('#dmPRemove'); b.disabled = true; msg('Removing…');
      try { const g = await DM.removePhoto(); await setMyPhoto(g); P.src = null; root.classList.remove('has'); q('#dmPSave').disabled = true; q('#dmZoomRow').classList.add('hidden'); await showCur(); msg('Back to your default picture.'); }
      catch (er) { msg('Could not remove: ' + er.message, true); }
      finally { b.disabled = false; }
    };
  }
  const showCur = async () => { const p = await myProfile().catch(() => null); P.q('#dmPCur').innerHTML = avatarHTML(p && p.name, p && p.avatar, 'dmav big'); P.q('#dmPRemove').disabled = !(p && p.avatar && DM.isOwnPhoto(p.avatar, u.id)) && !(p && p.avatar && /^data:image\//.test(p.avatar)); };
  P.src = null; P.root.classList.remove('has'); P.q('#dmPSave').disabled = true; P.q('#dmZoomRow').classList.add('hidden'); P.msg('');
  await showCur(); P.root.classList.remove('hidden');
  return P.root;
}

/** Boot: title button + live unread badge. Re-opens Messages after a Google sign-in started from it. */
export function bootDmUi() {
  if (!onlineAllowed()) return;
  mountTitleButton(); setTimeout(() => DM.startDm(), 2500); // after the first paint: the badge + live DMs need the Supabase client
  try { const t = +localStorage.getItem('atq.dm.resume'); if (t) { localStorage.removeItem('atq.dm.resume'); if (Date.now() - t < 10 * 60e3) { let n = 0; const iv = setInterval(async () => { if (++n > 60) clearInterval(iv); if (await DM.currentUser()) { clearInterval(iv); openMessages(); } }, 1000); } } } catch (e) { /* ignore */ }
}
// AQG-122 notifications: tapping a message alert opens that chat; no alert while you are already reading that player's chat
if (typeof window !== 'undefined') window.__atqMessages = { open: peer => openMessages(peer ? { with: peer } : {}), activePeer: () => (M && !M.root.classList.contains('hidden') && M.peer ? M.peer.user_id : null) };
if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__atqDmUi = { openMessages, openPhotoEditor, mountTitleButton };
