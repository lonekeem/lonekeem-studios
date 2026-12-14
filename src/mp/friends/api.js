// FRIENDS-PARTY: RPC access for codes, blocks, and parties.
// Signed-in players use public.* functions (supabase/migrations/20261214_friends_party.sql).
// Guests never call Supabase. Localhost preview uses window.__MP_FAKE_AUTH.preview.social (no network, no production rows).
// Until that migration is applied, the screen falls back to the existing list_social_friends + friends_rooms RPCs.
import { getUser, sb } from '../online.js';
import { listFriends, sendFriendRequest, respondFriendRequest, removeFriend as removeFriendRpc, SocialError } from '../friends.js';
import { fetchFriendRooms } from '../friendRooms.js';
import { blockPlayer as localBlock, unblockPlayer as localUnblock, blockKey } from '../blocklist.js';

const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const fake = () => (isLocal() && typeof window !== 'undefined' && window.__MP_FAKE_AUTH) || null;
// Only a preview the caller already set. Never create one: friends.js treats any preview.social as its mock, and we must not invent that.
const social = () => { const f = fake(); return (f && f.preview && f.preview.social) || null; };

const MAP = [
  [/party is full/i, 'That party is full (6 players).'],
  [/leader only/i, 'Only the party leader can start the game.'],
  [/friends only/i, 'You can only invite friends.'],
  [/already in your party/i, 'They are already in your party.'],
  [/already invited/i, 'Invite already sent.'],
  [/already friends/i, 'You are already friends.'],
  [/already requested/i, 'Friend request already sent.'],
  [/blocked/i, 'That player is blocked.'],
  [/bad code/i, 'Enter the 6-character friend code.'],
  [/code not found/i, 'No player has that friend code.'],
  [/player not found/i, 'That player was not found.'],
  [/invite gone/i, 'That invite expired.'],
  [/party gone/i, 'That party is gone.'],
  [/no party/i, 'You are not in a party.'],
  [/too fast/i, 'Slow down a little and try again.'],
  [/sign in first/i, 'Sign in with Google to add friends.'],
  [/does not exist|PGRST202|schema cache|404/i, 'Friends are not on the server yet.'],
  [/failed to fetch|networkerror|load failed/i, 'You are offline. Check your connection and try again.'],
];
export function explain(err) {
  const m = String((err && (err.raw || err.message)) || err || 'Something went wrong');
  for (const [re, t] of MAP) if (re.test(m)) return t;
  return m.replace(/^rejected:\s*/i, '');
}
export class FriendsError extends Error { constructor(raw) { super(explain(raw)); this.raw = String(raw || ''); } }
const missingFn = e => /PGRST202|does not exist|schema cache|could not find the function/i.test(String((e && e.message) || e || ''));

async function rpc(name, args) {
  const S = social();
  if (S) return mock(S, name, args || {});
  if (fake()) throw new FriendsError('Friends are not on the server yet.');
  const c = await sb();
  const { data, error } = await c.rpc(name, args || {});
  if (error) throw new FriendsError(error.message);
  return data;
}

let cache = { ids: new Set(), blocked: new Set(), signed: false, at: 0, home: null };
export const friendCache = () => cache;

function remember(home) {
  const friends = (home && home.friends) || [];
  const blocks = (home && home.blocks) || [];
  cache = {
    ids: new Set(friends.map(f => f && f.id).filter(Boolean)),
    blocked: new Set(blocks.map(b => b && b.id).filter(Boolean)),
    signed: !!(home && home.signed_in),
    at: Date.now(),
    home: home || null,
  };
  return home;
}

const empty = () => ({ signed_in: true, me: null, code: null, legacy: true, friends: [], incoming: [], party: null, party_invites: [], blocks: [] });

export async function loadHome() {
  let u = null;
  try { u = await getUser(); } catch (e) { u = null; }
  if (!u || !u.id) { remember({ signed_in: false }); return { signed_in: false }; }
  const S = social();
  if (S || fake()) return remember(mockHome(S || {}, u));
  try {
    const d = await rpc('friends_home');
    if (d && d.signed_in) return remember(d);
  } catch (e) {
    if (!missingFn(e)) return remember(Object.assign(empty(), { me: u.id, error: explain(e) }));
    return remember(await legacyHome(u));
  }
  return remember(await legacyHome(u));
}

async function legacyHome(u) {
  try {
    const [d, rooms] = await Promise.all([listFriends(), fetchFriendRooms()]);
    const friends = ((d && d.friends) || []).map(f => Object.assign({}, f, (rooms && rooms[f.id]) || {}));
    return {
      signed_in: true, me: (d && d.me) || u.id, code: null, legacy: true, error: null,
      friends, incoming: (d && d.incoming) || [], party: null, party_invites: [], blocks: [],
    };
  } catch (e) {
    return Object.assign(empty(), { me: u.id, error: explain(e) });
  }
}

export const addFriend = id => sendFriendRequest(id);
export const respondFriend = (reqId, accept) => respondFriendRequest(reqId, accept);
export function removeFriend(id) {
  const S = social(); if (S) mockUnlink(S, id);
  return removeFriendRpc(id);
}
export async function addByCode(code) { return rpc('add_friend_code', { p_code: String(code || '') }); }
export async function blockFriend(id, name) {
  const r = await rpc('block_player', { target_uid: id });
  try { localBlock(id, name); } catch (e) { /* local voice block is best-effort */ }
  return r;
}
export async function unblockFriend(id, name) {
  const r = await rpc('unblock_player', { target_uid: id });
  try { localUnblock(blockKey(id, name)); } catch (e) { /* local */ }
  return r;
}
export const partyInvite = id => rpc('party_invite', { target_uid: id });
export const partyRespond = (id, accept) => rpc('party_respond', { p_id: id, p_accept: !!accept });
export const partyLeave = () => rpc('party_leave');
export const partyKick = id => rpc('party_kick', { target_uid: id });
export const partyLaunch = (mode, room, mission) => rpc('party_launch', { p_mode: mode, p_room: room, p_mission: mission || null });
export const setMyPlay = (room, mission, mode) => rpc('set_my_play', { p_room: room || null, p_mission: mission || null, p_mode: mode || null });

// ---------- localhost mock (same JSON the RPCs return). Never touches Supabase. ----------
function meId(S) { const f = fake(); return (f && f.id) || S.me || 'me'; }
function mockHome(S, u) {
  S.friends = S.friends || []; S.incoming = S.incoming || []; S.blocks = S.blocks || [];
  S.party_invites = S.party_invites || [];
  if (!S.code) S.code = 'K7MQ2P';
  const me = (u && u.id) || meId(S);
  const blocked = new Set(S.blocks.map(b => b.id));
  const friends = S.friends.filter(f => f && !blocked.has(f.id)).map(f => Object.assign({ online: !!f.online, room: f.room || null, mission: f.mission || null, mode: f.mode || null }, f));
  return JSON.parse(JSON.stringify({
    signed_in: true, me, code: S.code, legacy: false, friends,
    incoming: S.incoming.filter(p => p && !blocked.has(p.id)).map(p => Object.assign({ req_id: p.req_id || ('r-' + p.id), from_id: p.id }, p)),
    party: S.party || null, party_invites: S.party_invites, blocks: S.blocks,
  }));
}
function findFriend(S, id) {
  return (S.friends || []).find(f => f.id === id) || (S.players || []).find(p => p.id === id) || null;
}
function ensureParty(S) {
  const me = meId(S);
  if (!S.party) {
    const f = fake();
    S.party = { id: 'pty-me', leader_id: me, mode: null, room: null, mission: null, launched_at: null, members: [{ id: me, name: (f && f.name) || 'You' }] };
  }
  S.party.members = S.party.members || [];
  return S.party;
}
function mockUnlink(S, id) {
  S.friends = (S.friends || []).filter(f => f.id !== id);
  S.incoming = (S.incoming || []).filter(f => f.id !== id);
  S.party_invites = (S.party_invites || []).filter(i => i.from_id !== id);
  if (S.party && S.party.members) {
    S.party.members = S.party.members.filter(m => m.id !== id);
    if (S.party.leader_id === id) S.party.leader_id = meId(S);
    if (!S.party.members.length) S.party = null;
  }
}
function mock(S, name, a) {
  S.log = S.log || []; S.log.push([name, a]);
  const fail = m => { throw new FriendsError(m); };
  const ok = v => JSON.parse(JSON.stringify(v));
  if (name === 'friends_home') return ok(mockHome(S, { id: meId(S) }));
  if (name === 'add_friend_code') {
    const code = String(a.p_code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) fail('rejected: bad code');
    const hit = (S.byCode || {})[code];
    if (!hit) fail('rejected: code not found');
    if ((S.blocks || []).some(b => b.id === hit.id)) fail('rejected: blocked');
    if ((S.friends || []).some(f => f.id === hit.id)) fail('rejected: already friends');
    S.outgoing = S.outgoing || []; S.outgoing.push(hit);
    return ok({ ok: true, status: 'pending' });
  }
  if (name === 'block_player') {
    const p = findFriend(S, a.target_uid) || { id: a.target_uid, name: 'Survivor' };
    S.blocks = S.blocks || [];
    if (!S.blocks.some(b => b.id === p.id)) S.blocks.push({ id: p.id, name: p.name || 'Survivor' });
    mockUnlink(S, p.id);
    return ok({ ok: true, blocked: p.id });
  }
  if (name === 'unblock_player') { S.blocks = (S.blocks || []).filter(b => b.id !== a.target_uid); return ok({ ok: true }); }
  if (name === 'party_invite') {
    const p = findFriend(S, a.target_uid);
    if (!p) fail('rejected: friends only');
    if ((S.blocks || []).some(b => b.id === p.id)) fail('rejected: blocked');
    const party = ensureParty(S);
    if (party.members.some(m => m.id === p.id)) fail('rejected: already in your party');
    if (party.members.length >= 6) fail('rejected: party is full');
    party.invites_out = party.invites_out || [];
    party.invites_out.push({ id: p.id, name: p.name });
    return ok({ ok: true, status: 'pending', party_id: party.id });
  }
  if (name === 'party_respond') {
    const inv = (S.party_invites || []).find(i => i.id === a.p_id);
    if (!inv) fail('rejected: invite gone');
    S.party_invites = S.party_invites.filter(i => i.id !== inv.id);
    if (!a.p_accept) return ok({ ok: true, status: 'declined' });
    const me = meId(S); const f = fake();
    S.party = { id: inv.party_id, leader_id: inv.from_id, mode: null, room: null, mission: null, launched_at: null, members: [{ id: inv.from_id, name: inv.name }, { id: me, name: (f && f.name) || 'You' }] };
    return ok({ ok: true, status: 'accepted', party_id: inv.party_id });
  }
  if (name === 'party_leave') { S.party = null; return ok({ ok: true }); }
  if (name === 'party_kick') { if (S.party) S.party.members = (S.party.members || []).filter(m => m.id !== a.target_uid); return ok({ ok: true }); }
  if (name === 'party_launch') {
    const party = S.party; const me = meId(S);
    if (!party) fail('rejected: no party');
    if (party.leader_id !== me) fail('rejected: leader only');
    party.mode = a.p_mode; party.room = a.p_room; party.mission = a.p_mission || null; party.launched_at = new Date().toISOString();
    return ok({ ok: true, room: party.room, mode: party.mode, mission: party.mission });
  }
  if (name === 'set_my_play') { S.myPlay = { room: a.p_room, mission: a.p_mission, mode: a.p_mode }; return ok({ ok: true, room: a.p_room, mode: a.p_mode }); }
  throw new SocialError('unknown ' + name);
}
