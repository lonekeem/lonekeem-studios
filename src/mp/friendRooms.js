// 1-Tap Join Friend: tell my accepted friends which Quiet Falls room I am in, and read which rooms my friends are in.
// Backed by public.set_my_room / public.friends_rooms (supabase/migrations/20261211_friend_rooms.sql): only accepted friends can read a room,
// test rooms (w-test-*) are never stored, and a room older than 3 minutes counts as "not in a game".
// Signed-in players only: guests never load Supabase for this. localhost tests use window.__MP_FAKE_AUTH.preview.social.rooms (no network).
import { sb } from './online.js';

const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const preview = () => (isLocal() && window.__MP_FAKE_AUTH && window.__MP_FAKE_AUTH.preview && window.__MP_FAKE_AUTH.preview.social) || null;
const hasSession = () => { try { if (preview()) return true; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k || '')) return true; } } catch (e) { /* ignore */ } return false; };
export const joinableRoom = r => /^(w-[a-z0-9]{1,16}|code-[0-9]{4})$/.test(String(r || '')) && !/^w-test/.test(String(r));

async function rpc(name, args) {
  const pv = preview();
  if (pv) { (pv.log = pv.log || []).push([name, args || {}]); if (name === 'friends_rooms') return JSON.parse(JSON.stringify(pv.rooms || [])); if (name === 'set_my_room') { pv.myRoom = args.p_room || null; return { ok: true, room: pv.myRoom }; } return null; }
  const c = await sb(); const { data, error } = await c.rpc(name, args || {}); if (error) throw new Error(error.message); return data;
}

// ---------- my room heartbeat (while inside a room) ----------
let beat = null; // { room, mission, iv }
const send = (room, mission) => rpc('set_my_room', { p_room: room, p_mission: mission || null }).catch(() => null);
export function startRoomBeat(room, mission) {
  stopRoomBeat(true);
  if (!hasSession() || !joinableRoom(room)) return false;
  const B = beat = { room, mission: mission || null, iv: 0 };
  send(room, B.mission);
  // FRIENDS-PARTY: also publish the mode label (town / prophunt / mission) for the Friends list.
  import('./friends/live.js').then(m => m.notePlay({ room, mission: B.mission || null })).catch(() => {});
  B.iv = setInterval(() => { if (beat === B && (typeof document === 'undefined' || document.visibilityState !== 'hidden')) send(room, B.mission); }, 60000);
  return true;
}
export function stopRoomBeat(silent) {
  const B = beat; beat = null; if (!B) return;
  clearInterval(B.iv);
  if (!silent) {
    send(null, null);
    import('./friends/live.js').then(m => m.notePlay(null)).catch(() => {}); // FRIENDS-PARTY: clear in-game status on exit
  }
}
export const currentBeat = () => beat && { room: beat.room, mission: beat.mission };

// ---------- friends' rooms ----------
/** Map friendId -> { room, mission, at } for friends who are in a joinable room right now ({} for guests / offline). */
export async function fetchFriendRooms() {
  if (!hasSession()) return {};
  try {
    const rows = await rpc('friends_rooms');
    const out = {}; for (const r of Array.isArray(rows) ? rows : []) if (r && r.id && joinableRoom(r.room)) out[r.id] = { room: r.room, mission: r.mission || null, mode: r.mode || null, at: r.at || null };
    return out;
  } catch (e) { return {}; }
}
