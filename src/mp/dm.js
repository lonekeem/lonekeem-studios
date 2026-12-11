// AQG-121 Private Messages (DMs) + profile photos: data layer.
// Server: supabase/migrations/20261211_dm_avatars.sql (atq_mp.direct_messages with strict RLS, public.dm_* RPCs, Storage bucket atq-avatars).
// Live: Realtime postgres_changes on atq_mp.direct_messages (RLS-filtered, recipient = me) + a light poll as a fallback.
// Every new incoming DM fires window event 'atq:dm-received' { detail: { id, sender_id, name, avatar, body, created_at } }
// and every unread change fires 'atq:dm-unread' { detail: { count } } (AQG-122 notifications hook into these).
import { sb, getUser, onAuthChange, SB_URL } from './online.js';
import { onlineAllowed } from '../ui/gate.js';

const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
// localhost-only test hook: window.__MP_FAKE_AUTH = { id, email, name, preview: { dm: { inbox, threads, players } } } runs everything on local mock data
const MOCK = () => { if (!isLocal()) return null; const f = window.__MP_FAKE_AUTH; return f && f.preview && f.preview.dm ? f.preview.dm : null; };
const fire = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch (e) { /* ignore */ } };
const err = e => new Error(String((e && e.message) || e || 'error').replace(/^rejected:\s*/, ''));
const nowIso = () => new Date().toISOString();

let unread = 0; const unreadCbs = new Set(); let me = null;
const names = new Map(); // user_id -> { name, avatar } (from inbox / search) so live DMs carry the sender's name
function setUnread(n) { n = Math.max(0, n | 0); if (n === unread) return; unread = n; unreadCbs.forEach(cb => { try { cb(n); } catch (e) { /* ignore */ } }); fire('atq:dm-unread', { count: n }); }
export const unreadCount = () => unread;
export function onUnread(cb) { unreadCbs.add(cb); try { cb(unread); } catch (e) { /* ignore */ } return () => unreadCbs.delete(cb); }
export async function currentUser() { const u = await getUser().catch(() => null); return u && u.id ? u : null; }

async function rpc(fn, args) {
  const c = await sb(); const { data, error } = await c.rpc(fn, args || {});
  if (error) throw err(error); return data;
}
const remember = rows => { (rows || []).forEach(r => { if (r && r.user_id) names.set(r.user_id, { name: r.name || 'Survivor', avatar: r.avatar || null }); }); return rows; };

// ---------- mock (localhost proofs only) ----------
function mockThread(m, uid) { m.threads = m.threads || {}; return (m.threads[uid] = m.threads[uid] || []); }
function mockInbox(m) {
  const meId = (window.__MP_FAKE_AUTH || {}).id;
  return (m.players || []).map(p => { const t = mockThread(m, p.user_id); const last = t[t.length - 1]; if (!last) return null; return { user_id: p.user_id, name: p.name, avatar: p.avatar || null, last_body: last.body, last_mine: last.sender_id === meId, at: last.created_at, unread: t.filter(x => x.recipient_id === meId && !x.read_at).length }; })
    .filter(Boolean).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
const mockUnread = m => mockInbox(m).reduce((a, r) => a + r.unread, 0);

// ---------- API ----------
export async function inbox() {
  const m = MOCK(); if (m) { const rows = remember(mockInbox(m)); setUnread(mockUnread(m)); return rows; }
  const rows = remember((await rpc('dm_inbox', { p_limit: 60 })) || []); setUnread(rows.reduce((a, r) => a + (r.unread || 0), 0)); return rows;
}
export async function thread(uid, before = null) {
  const m = MOCK(); if (m) { const p = (m.players || []).find(x => x.user_id === uid) || { name: 'Survivor' }; return { user: { user_id: uid, name: p.name, avatar: p.avatar || null }, messages: mockThread(m, uid).slice() }; }
  const r = await rpc('dm_thread', { p_with: uid, p_before: before, p_limit: 80 }); if (r && r.user) remember([r.user]); return r || { user: null, messages: [] };
}
export async function send(uid, body) {
  const b = String(body || '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!b) throw new Error('Type a message first.'); if (b.length > 500) throw new Error('Messages can be up to 500 characters.');
  const m = MOCK(); if (m) { const msg = { id: 'm' + Date.now(), sender_id: (window.__MP_FAKE_AUTH || {}).id, recipient_id: uid, body: b, created_at: nowIso(), read_at: null }; mockThread(m, uid).push(msg); return msg; }
  return rpc('dm_send', { p_to: uid, p_body: b });
}
export async function markRead(uid) {
  const m = MOCK(); if (m) { const meId = (window.__MP_FAKE_AUTH || {}).id; mockThread(m, uid).forEach(x => { if (x.recipient_id === meId && !x.read_at) x.read_at = nowIso(); }); setUnread(mockUnread(m)); return; }
  const n = await rpc('dm_mark_read', { p_with: uid }); if (n) refreshUnread(); return n;
}
export async function search(q) {
  q = String(q || '').trim(); if (q.length < 2) return [];
  const m = MOCK(); if (m) return (m.players || []).filter(p => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 20);
  return remember((await rpc('dm_search_players', { p_q: q })) || []);
}
export async function refreshUnread() {
  const m = MOCK(); if (m) { setUnread(mockUnread(m)); return unread; }
  if (!me) return 0; try { setUnread(await rpc('dm_unread_count')); } catch (e) { /* offline */ } return unread;
}
export const knownPlayer = uid => names.get(uid) || null;

// ---------- profile photo ----------
export const PHOTO_SIZE = 256, PHOTO_MAX_BYTES = 512 * 1024, PHOTO_MAX_INPUT = 25 * 1024 * 1024;
const PHOTO_PREFIX = SB_URL + '/storage/v1/object/public/atq-avatars/';
export const isOwnPhoto = (url, uid) => !!url && !!uid && String(url).startsWith(PHOTO_PREFIX + uid + '/');
/** Upload a ready 256x256 image blob, point my profile at it and return the public URL. */
export async function uploadPhoto(blob) {
  if (!blob || !/^image\/(jpeg|webp|png)$/.test(blob.type)) throw new Error('Pick a photo (JPEG, PNG or WebP).');
  if (blob.size > PHOTO_MAX_BYTES) throw new Error('That photo is still too big after shrinking it.');
  const u = await currentUser(); if (!u) throw new Error('Sign in with Google to change your photo.');
  if (MOCK()) return await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('read failed')); fr.readAsDataURL(blob); });
  const c = await sb(); const path = u.id + '/avatar';
  const { error } = await c.storage.from('atq-avatars').upload(path, blob, { upsert: true, contentType: blob.type, cacheControl: '60' });
  if (error) throw err(error);
  const url = PHOTO_PREFIX + path + '?v=' + Date.now();
  await rpc('profile_set_photo', { p_url: url });
  return url;
}
/** Remove my custom photo: back to my Google photo (or the initial badge). Returns the URL now shown (or null). */
export async function removePhoto() {
  const u = await currentUser(); if (!u) throw new Error('Sign in with Google first.');
  const md = u.user_metadata || {}; const g = /^https:\/\//.test(md.avatar_url || md.picture || '') ? (md.avatar_url || md.picture) : null;
  if (MOCK()) return g;
  const c = await sb(); try { await c.storage.from('atq-avatars').remove([u.id + '/avatar']); } catch (e) { /* already gone */ }
  await rpc('profile_set_photo', { p_url: null });
  return g;
}
/** Decode a picked image file, centre-crop (with optional zoom/pan) to a square and draw it at 256x256. Returns a canvas. */
export async function decodeImage(file) {
  if (!file || !/^image\//.test(file.type || '')) throw new Error('That file is not a photo.');
  if (file.size > PHOTO_MAX_INPUT) throw new Error('That photo is too big (25 MB max).');
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) { img = await new Promise((res, rej) => { const u = URL.createObjectURL(file); const i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Could not read that photo.')); }; i.src = u; }); }
  const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight; if (!w || !h) throw new Error('Could not read that photo.');
  return { img, w, h };
}
export function drawSquare(src, canvas, zoom = 1, panX = 0, panY = 0) {
  const S = canvas.width, side = Math.min(src.w, src.h) / Math.max(1, zoom);
  const cx = src.w / 2 + panX * (src.w - side) / 2, cy = src.h / 2 + panY * (src.h - side) / 2;
  const sx = Math.max(0, Math.min(src.w - side, cx - side / 2)), sy = Math.max(0, Math.min(src.h - side, cy - side / 2));
  const g = canvas.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, S, S); g.drawImage(src.img, sx, sy, side, side, 0, 0, S, S);
}
export async function squareBlob(src, zoom = 1, panX = 0, panY = 0) {
  const c = document.createElement('canvas'); c.width = c.height = PHOTO_SIZE; drawSquare(src, c, zoom, panX, panY);
  const tb = (type, q) => new Promise(res => c.toBlob(b => res(b), type, q));
  for (const q of [0.86, 0.75, 0.6, 0.45]) {
    let b = await tb('image/webp', q); if (!b || b.type !== 'image/webp') b = await tb('image/jpeg', q);
    if (b && b.size <= PHOTO_MAX_BYTES) return b;
  }
  throw new Error('Could not shrink that photo.');
}

// ---------- live ----------
let ch = null, poll = 0, started = false, lastSeenAt = '';
function onIncoming(row) {
  if (!row || !me || row.recipient_id !== me.id) return;
  const who = names.get(row.sender_id) || {};
  const detail = { id: row.id, sender_id: row.sender_id, peer: row.sender_id, name: who.name || null, fromName: who.name || null, avatar: who.avatar || null, body: row.body, text: row.body, created_at: row.created_at }; // name/body + fromName/text/peer for AQG-122 notify.js
  setUnread(unread + 1);
  const go = () => fire('atq:dm-received', detail);
  if (who.name || MOCK()) go(); else inbox().then(() => { const w = names.get(row.sender_id) || {}; detail.name = detail.fromName = w.name || 'Survivor'; detail.avatar = w.avatar || null; go(); }).catch(go);
}
async function subscribe() {
  unsubscribe(); if (!me || MOCK()) return;
  try {
    const c = await sb();
    ch = c.channel('atq-dm-' + me.id).on('postgres_changes', { event: 'INSERT', schema: 'atq_mp', table: 'direct_messages', filter: 'recipient_id=eq.' + me.id }, p => onIncoming(p && p.new)).subscribe();
  } catch (e) { console.warn('[dm] live updates unavailable', e && e.message); }
  // fallback poll (cheap count) while the app is visible: catches anything a dropped socket missed
  poll = setInterval(async () => {
    if (document.hidden || !me) return; const before = unread; await refreshUnread();
    if (unread > before && !ch) { try { const rows = await inbox(); const r = rows.find(x => x.unread && !x.last_mine && x.at > lastSeenAt); if (r) { lastSeenAt = r.at; fire('atq:dm-received', { id: null, sender_id: r.user_id, peer: r.user_id, name: r.name, fromName: r.name, avatar: r.avatar, body: r.last_body, text: r.last_body, created_at: r.at }); } } catch (e) { /* ignore */ } }
  }, 45000);
}
function unsubscribe() { if (poll) clearInterval(poll); poll = 0; if (ch) { const old = ch; ch = null; sb().then(c => c.removeChannel(old)).catch(() => {}); } }
async function refreshUser() {
  const u = await currentUser(); const id = u ? u.id : null;
  if ((me && me.id) === id) return; me = u ? { id: u.id } : null;
  if (!me) { unsubscribe(); setUnread(0); return; }
  await refreshUnread(); subscribe();
}
/** Boot once: follow the signed-in account, keep the unread badge fresh and listen for new DMs. */
export function startDm() {
  if (started || !onlineAllowed()) return; started = true;
  refreshUser();
  onAuthChange(() => { setTimeout(refreshUser, 50); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && me) refreshUnread(); });
}
// localhost-only proof hook: simulate an incoming DM
if (typeof window !== 'undefined' && isLocal()) window.__atqDm = { onIncoming: row => { const m = MOCK(); if (m && row) { mockThread(m, row.sender_id).push(row); } onIncoming(row); }, refreshUser, inbox };
