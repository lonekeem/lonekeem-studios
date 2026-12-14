// FRIENDS-PARTY: live "where is my friend" on top of friend_rooms.
// Realtime presence on one shared channel (atq-friends-live) for signed-in players, plus set_my_play
// so the room label sticks if presence drops. Guests and localhost fakes never open the socket.
import { sb, getUser } from '../online.js';
import { modeOf } from './status.js';

const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const isFake = () => isLocal() && typeof window !== 'undefined' && window.__MP_FAKE_AUTH;
const hasToken = () => {
  try { for (let i = 0; i < localStorage.length; i++) if (/^sb-.*-auth-token$/.test(localStorage.key(i) || '')) return true; } catch (e) { /* private */ }
  return false;
};

const live = new Map(); // userId -> { name, mode, room, mission }
const waiters = new Set();
let ch = null, uid = null, state = null, starting = null, rpcOff = false;

export function liveOf(id) { return live.get(id) || null; }
export function onLive(cb) { waiters.add(cb); return () => waiters.delete(cb); }
function notify() { for (const cb of waiters) { try { cb(); } catch (e) { /* listener */ } } }

function rebuild(channel) {
  live.clear();
  const st = channel.presenceState() || {};
  for (const key in st) {
    const rows = st[key] || [];
    const row = rows[rows.length - 1];
    if (!row) continue;
    live.set(key, { name: row.name || '', mode: row.mode || null, room: row.room || null, mission: row.mission || null });
  }
  notify();
}

function payload() {
  if (!state) return { name: '', mode: null, room: null, mission: null, at: Date.now() };
  return { name: state.name || '', mode: state.mode || null, room: state.room || null, mission: state.mission || null, at: Date.now() };
}

async function push(next) {
  if (rpcOff || isFake() || !hasToken()) return;
  try {
    const c = await sb();
    const { error } = await c.rpc('set_my_play', { p_room: next && next.room || null, p_mission: next && next.mission || null, p_mode: next && next.mode || null });
    if (error) {
      if (/PGRST202|does not exist|schema cache/i.test(error.message || '')) rpcOff = true;
    }
  } catch (e) { /* room label is best-effort; friend_rooms heartbeat still runs */ }
}

export function startLive() {
  if (ch || starting || isFake() || !hasToken()) return starting;
  starting = (async () => {
    const u = await getUser().catch(() => null);
    if (!u || !u.id) { starting = null; return null; }
    uid = u.id;
    const c = await sb();
    const channel = c.channel('atq-friends-live', { config: { presence: { key: uid } } });
    channel.on('presence', { event: 'sync' }, () => { if (ch === channel) rebuild(channel); });
    channel.on('broadcast', { event: 'ping' }, ({ payload: p }) => {
      if (!p || !p.to || p.to === uid) notify();
    });
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('presence timed out')), 8000);
      channel.subscribe(s => {
        if (s === 'SUBSCRIBED') { clearTimeout(t); res(); }
        else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') { clearTimeout(t); rej(new Error(s)); }
      });
    });
    ch = channel;
    if (state) { try { await channel.track(payload()); } catch (e) { /* track */ } }
    return channel;
  })().catch(() => { starting = null; ch = null; return null; });
  return starting;
}

/** Call with { room, mission, name } while in a match, or null on the way out. */
export function notePlay(info) {
  if (!info || !info.room) {
    state = null;
    if (ch) { try { ch.untrack(); } catch (e) { /* untrack */ } }
    push(null);
    return;
  }
  state = { room: info.room, mission: info.mission || null, mode: info.mode || modeOf(info.room, info.mission), name: info.name || '' };
  push(state);
  if (isFake() || !hasToken()) return;
  startLive();
  if (ch) { try { ch.track(payload()); } catch (e) { /* track */ } }
}

/** Wake a friend's client so the invite toast shows up without waiting for the poll. */
export function ping(to) {
  if (!ch || !to) return;
  try { ch.send({ type: 'broadcast', event: 'ping', payload: { to } }); } catch (e) { /* realtime optional */ }
}
