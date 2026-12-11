// AQG-147 World Chat + Clan Chat data layer (Call of Duty-style drawer on the main title screen, UI: ./worldChatUi.js).
// Backend: Supabase Realtime *broadcast* only (no tables, no migrations, nothing stored server-side):
//   WORLD -> one global channel 'atq_world_chat'      CLAN -> one channel per clan 'atq_clan_chat_<clan id>'
// Every outgoing AND every incoming line runs through the Auto-Mod filter (./filter.js, same word list as the server's
// atq_mp.chat_severity): flagged lines are never sent and never shown. A small per-tab session buffer keeps the last lines
// so reopening the drawer is instant. localhost tests use window.__MP_FAKE_AUTH.preview.worldChat (no network at all).
import { sb } from './online.js';
import { chatSeverity } from './filter.js';

const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const preview = () => (isLocal() && window.__MP_FAKE_AUTH && window.__MP_FAKE_AUTH.preview && window.__MP_FAKE_AUTH.preview.worldChat) || null;
export const WORLD_TOPIC = 'atq_world_chat';
export const clanTopic = id => 'atq_clan_chat_' + String(id || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40);
export const MAX_LEN = 120;
const MAX_BUF = 60, SEND_GAP = 2000, FLOOD_N = 4, FLOOD_MS = 8000;

const SS = (() => { try { sessionStorage.setItem('__wc', 1); sessionStorage.removeItem('__wc'); return sessionStorage; } catch (e) { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; } })();
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- sanitising ----------
export const cleanText = t => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
const cleanName = n => String(n || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Survivor';
const cleanTag = t => String(t || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5);
const isUuid = u => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(u || ''));
// only profile photos from our own Supabase storage or Google accounts ride along (never arbitrary URLs, never big data: URLs)
export const okAvatar = u => (typeof u === 'string' && u.length < 500 && /^https:\/\/([a-z0-9-]+\.)*(supabase\.co|googleusercontent\.com)\//i.test(u)) ? u : null;
/** Auto-Mod: null when clean, else 'warn' | 'severe'. */
export const modCheck = text => chatSeverity(text);

function normalize(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const t = cleanText(raw.t); if (!t) return null;
  const now = Date.now(); let at = +raw.at || now; if (at > now + 60e3 || at < now - 86400e3) at = now;
  const lv = Math.max(0, Math.min(1000, Math.floor(+raw.lv || 0)));
  return { id: String(raw.id || rid()).replace(/[^a-z0-9-]/gi, '').slice(0, 40) || rid(), uid: isUuid(raw.uid) ? raw.uid : null, name: cleanName(raw.name), lv, ctag: cleanTag(raw.ctag), av: okAvatar(raw.av), t, at, me: !!raw.me };
}

// ---------- buffers + listeners ----------
const bufKey = key => 'atq.wchat.' + key;
const bufs = new Map(); // key ('world' | 'clan:<id>') -> messages[]
export const stats = { blockedIn: 0, blockedOut: 0, sent: 0, received: 0 };
function buf(key) {
  if (!bufs.has(key)) { let a = []; try { a = JSON.parse(SS.getItem(bufKey(key)) || '[]'); } catch (e) { a = []; } bufs.set(key, (Array.isArray(a) ? a : []).map(normalize).filter(Boolean).slice(-MAX_BUF)); }
  return bufs.get(key);
}
const subs = new Set(); // fn(key, msg)
export function onMessage(fn) { subs.add(fn); return () => subs.delete(fn); }
export const messages = key => buf(key).slice();
const flood = new Map();
function floodOk(m) {
  const k = (m.uid || '') + '|' + m.name; const now = Date.now(); const a = (flood.get(k) || []).filter(x => now - x < FLOOD_MS);
  if (a.length >= FLOOD_N) { flood.set(k, a); return false; } a.push(now); flood.set(k, a); return true;
}
/** Add a line to a tab (incoming from Realtime, my own sends, or test injection). Returns the stored message or null if Auto-Mod / flood / dup dropped it. */
export function addMessage(key, raw, { mine = false } = {}) {
  const m = normalize(raw); if (!m) return null;
  if (modCheck(m.t)) { stats.blockedIn++; return null; } // never display a flagged line
  if (!mine && !floodOk(m)) return null;
  const b = buf(key); if (b.some(x => x.id === m.id)) return null;
  if (mine) m.me = true; else stats.received++;
  b.push(m); b.sort((x, y) => x.at - y.at); if (b.length > MAX_BUF) b.splice(0, b.length - MAX_BUF);
  try { SS.setItem(bufKey(key), JSON.stringify(b)); } catch (e) { /* storage full */ }
  subs.forEach(f => { try { f(key, m); } catch (e) { /* listener */ } });
  return m;
}

// ---------- Realtime channels ----------
const chans = new Map(); // key -> { ch, client, state, topic }
const stateSubs = new Set();
export function onState(fn) { stateSubs.add(fn); return () => stateSubs.delete(fn); }
export const stateOf = key => (chans.get(key) || {}).state || 'off';
function setState(key, st) { const c = chans.get(key); if (c) c.state = st; stateSubs.forEach(f => { try { f(key, st); } catch (e) { /* listener */ } }); }

/** Join a chat channel (key 'world' or 'clan:<id>'). Resolves 'live' | 'offline' | 'error'. Safe to call repeatedly. */
export async function connect(key) {
  const pv = preview();
  if (pv) { chans.set(key, { state: pv.offline ? 'offline' : 'live' }); setState(key, pv.offline ? 'offline' : 'live'); return stateOf(key); }
  const cur = chans.get(key); if (cur && (cur.state === 'live' || cur.state === 'connecting')) return cur.p || cur.state;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { chans.set(key, { state: 'offline' }); setState(key, 'offline'); return 'offline'; }
  const topic = key === 'world' ? WORLD_TOPIC : clanTopic(key.slice(5));
  const C = { state: 'connecting', topic, ch: null, client: null }; chans.set(key, C); setState(key, 'connecting');
  C.p = (async () => {
    try {
      const client = await sb(); if (chans.get(key) !== C) return 'off';
      const ch = client.channel(topic, { config: { broadcast: { self: false, ack: false } } }); C.ch = ch; C.client = client;
      ch.on('broadcast', { event: 'msg' }, ({ payload }) => { if (chans.get(key) === C) addMessage(key, Object.assign({}, payload, { me: false })); });
      await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timed out')), 10000); ch.subscribe(s => { if (s === 'SUBSCRIBED') { clearTimeout(t); res(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') { clearTimeout(t); rej(new Error(s)); } }); });
      if (chans.get(key) !== C) return 'off';
      setState(key, 'live'); return 'live';
    } catch (e) { if (chans.get(key) === C) { try { C.ch && C.client && C.client.removeChannel(C.ch); } catch (x) { /* ignore */ } setState(key, 'error'); } return 'error'; }
  })();
  return C.p;
}
export function disconnect(key) {
  const C = chans.get(key); if (!C) return; chans.delete(key);
  try { C.ch && C.client && C.client.removeChannel(C.ch); } catch (e) { /* ignore */ }
  stateSubs.forEach(f => { try { f(key, 'off'); } catch (e) { /* listener */ } });
}
export function disconnectAll() { [...chans.keys()].forEach(disconnect); }

// ---------- sending ----------
let lastSend = 0; const recent = [];
export class ChatBlocked extends Error { constructor(msg, kind) { super(msg); this.kind = kind; } }
/** Send a line on 'world' / 'clan:<id>'. me = { uid, name, lv, ctag, av }. Throws ChatBlocked for Auto-Mod / rate / empty. */
export async function send(key, text, me = {}) {
  const t = cleanText(text);
  if (!t) throw new ChatBlocked('Type a message first.', 'empty');
  const sev = modCheck(t);
  if (sev) { stats.blockedOut++; throw new ChatBlocked(sev === 'severe' ? 'Auto-Mod blocked that message. Slurs, threats and explicit messages are not allowed.' : 'Auto-Mod blocked that message. Keep World Chat clean.', 'automod'); }
  const now = Date.now();
  if (now - lastSend < SEND_GAP) throw new ChatBlocked('Slow down a little: one message every 2 seconds.', 'rate');
  if (recent.filter(x => x === t.toLowerCase()).length >= 2) throw new ChatBlocked("You already sent that. Try saying something new.", 'repeat');
  const msg = { id: rid(), uid: isUuid(me.uid) ? me.uid : null, name: cleanName(me.name), lv: me.lv || 0, ctag: cleanTag(me.ctag), av: okAvatar(me.av), t, at: now };
  const pv = preview();
  if (pv) { (pv.sent = pv.sent || []).push({ key, msg: Object.assign({}, msg) }); }
  else {
    const C = chans.get(key);
    if (!C || C.state !== 'live' || !C.ch) { const st = await connect(key); if (st !== 'live') throw new ChatBlocked("Can't reach chat right now. Check your connection and try again.", 'offline'); }
    const r = await chans.get(key).ch.send({ type: 'broadcast', event: 'msg', payload: msg });
    if (r && r !== 'ok') throw new ChatBlocked("Message didn't send. Try again.", 'net');
  }
  lastSend = now; recent.push(t.toLowerCase()); if (recent.length > 6) recent.shift(); stats.sent++;
  return addMessage(key, msg, { mine: true });
}
/** test hook only: reset the send throttle */
export function _resetThrottle() { lastSend = 0; recent.length = 0; }
