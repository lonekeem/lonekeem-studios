// AQG-123: Friends list + Clan Invites API (Call of Duty-style social). Thin wrapper around the public.* RPCs in
// supabase/migrations/20261211_friends_clan_invites.sql. Everything needs a Google sign-in; guests see a sign-in prompt.
import { sb, getUser } from './online.js';

const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
// localhost-only preview data for screenshots/tests (no Supabase traffic): window.__MP_FAKE_AUTH.preview.social
const preview = () => (isLocal() && window.__MP_FAKE_AUTH && window.__MP_FAKE_AUTH.preview && window.__MP_FAKE_AUTH.preview.social) || null;

const friendly = (m) => {
  m = String(m || 'request failed');
  const map = [
    [/sign in first/i, 'Sign in with Google to add friends.'],
    [/already friends/i, 'You are already friends.'],
    [/already requested/i, 'Friend request already sent.'],
    [/already invited/i, 'Already invited to your clan.'],
    [/already in your clan/i, 'They are already in your clan.'],
    [/join a clan first/i, 'Join or create a clan first.'],
    [/officers only/i, 'Only the clan leader and officers can invite.'],
    [/clan full/i, 'That clan is full (30 members).'],
    [/friend list full/i, 'Your friends list is full.'],
    [/player not found/i, 'That player was not found.'],
    [/pick a player/i, 'Pick another player.'],
    [/not your (request|invite)/i, 'That request is no longer yours to answer.'],
    [/already resolved/i, 'That was already answered.'],
    [/too fast/i, 'Slow down a little and try again.'],
    [/banned/i, 'Your account is restricted right now.'],
    [/no clan/i, 'That clan is gone.'],
  ];
  for (const [re, t] of map) if (re.test(m)) return t;
  return m.replace(/^rejected:\s*/i, '');
};
export class SocialError extends Error { constructor(raw) { super(friendly(raw)); this.raw = String(raw || ''); const t = /switch clans from \[([^\]]*)\]/i.exec(this.raw); if (t) { this.needSwitch = true; this.fromTag = t[1]; } const l = /you lead \[([^\]]*)\]/i.exec(this.raw); if (l) { this.leader = true; this.fromTag = l[1]; this.message = `You lead [${l[1]}]. Transfer leadership or disband it before joining another clan.`; } } }

async function call(name, args) {
  const pv = preview(); if (pv) return mockCall(pv, name, args || {});
  const c = await sb();
  const { data, error } = await c.rpc(name, args || {});
  if (error) throw new SocialError(error.message);
  return data;
}

export const listFriends = () => call('list_social_friends');
export const searchPlayers = (q) => call('search_players', { q: String(q || '').trim().slice(0, 24) });
export const sendFriendRequest = (id) => call('send_friend_request', { target_uid: id });
export const respondFriendRequest = (reqId, accept) => call('respond_friend_request', { req_id: reqId, accept: !!accept });
export const removeFriend = (id) => call('remove_friend', { other_uid: id });
export const listClanInvites = () => call('list_clan_invites');
export const sendClanInvite = (id) => call('send_clan_invite', { target_uid: id });
export const respondClanInvite = (inviteId, accept, sw) => call('respond_clan_invite', { invite_id: inviteId, accept: !!accept, p_switch: !!sw });
export const cancelClanInvite = (inviteId) => call('clan_invite_cancel', { p_invite: inviteId });
/** AQG-138: invite a friend to the room I am in (waiting room Invite panel). Server: public.send_game_invite (20261211_game_invites.sql). */
export const sendGameInvite = (id, room, title) => call('send_game_invite', { target_uid: id, p_room: String(room || ''), p_title: title ? String(title).slice(0, 60) : null });

// ---------- badge + presence ----------
let badge = { friend_requests: 0, clan_invites: 0 };
const subs = new Set();
export const badgeCount = () => (badge.friend_requests | 0) + (badge.clan_invites | 0);
export const getBadge = () => Object.assign({}, badge);
export function onBadge(cb) { subs.add(cb); try { cb(badgeCount(), badge); } catch (e) { /* ignore */ } return () => subs.delete(cb); }
export function setBadge(b) {
  const n = { friend_requests: Math.max(0, (b && b.friend_requests) | 0), clan_invites: Math.max(0, (b && b.clan_invites) | 0) };
  badge = n; for (const cb of subs) { try { cb(badgeCount(), badge); } catch (e) { /* ignore */ } }
  paintTitleBadge();
}
function paintTitleBadge() {
  if (typeof document === 'undefined') return;
  const n = badgeCount();
  document.querySelectorAll('[data-friends-badge]').forEach(e => { e.textContent = n > 99 ? '99+' : (n ? String(n) : ''); e.hidden = !n; });
}
// The Supabase session lives in localStorage; skip loading the client entirely for guests.
const hasSession = () => { try { if (preview()) return true; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k || '')) return true; } } catch (e) { /* ignore */ } return false; };
let pingT = null, pinging = false;
export async function pingPresence() {
  if (pinging || !hasSession()) return null;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return null;
  pinging = true;
  try {
    const u = await getUser().catch(() => null); if (!u || !u.id) { setBadge({}); return null; }
    const d = await call('social_ping');
    if (d && d.ok) setBadge(d);
    return d;
  } catch (e) { return null; } finally { pinging = false; }
}
export function startSocialPresence() {
  if (pingT || typeof window === 'undefined') return;
  pingPresence();
  pingT = setInterval(pingPresence, 120000); // 2 min: green dot = seen in the last 5 min
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pingPresence(); });
}

export function lastSeenText(p) {
  if (!p) return '';
  if (p.online) return 'Online';
  if (!p.last_seen) return 'Offline';
  const s = Math.max(0, (Date.now() - new Date(p.last_seen).getTime()) / 1000);
  if (s < 3600) return 'Seen ' + Math.max(1, Math.round(s / 60)) + 'm ago';
  if (s < 86400) return 'Seen ' + Math.round(s / 3600) + 'h ago';
  if (s < 86400 * 30) return 'Seen ' + Math.round(s / 86400) + 'd ago';
  return 'Offline';
}

// ---------- localhost preview mock (same shapes as the real RPCs) ----------
function mockCall(pv, name, a) {
  const S = pv; S.friends = S.friends || []; S.incoming = S.incoming || []; S.outgoing = S.outgoing || []; S.players = S.players || []; S.clanIn = S.clanIn || []; S.clanOut = S.clanOut || [];
  const meClan = S.my_clan || null;
  const find = id => S.players.find(p => p.id === id) || S.friends.find(p => p.id === id) || S.incoming.find(p => p.id === id) || S.outgoing.find(p => p.id === id);
  const rel = id => S.friends.some(f => f.id === id) ? 'friends' : S.outgoing.some(f => f.id === id) ? 'outgoing' : S.incoming.some(f => f.id === id) ? 'incoming' : 'none';
  const fail = m => Promise.reject(new SocialError(m));
  const ok = v => Promise.resolve(JSON.parse(JSON.stringify(v)));
  S.log = S.log || []; S.log.push([name, a]);
  switch (name) {
    case 'social_ping': return ok({ ok: true, friend_requests: S.incoming.length, clan_invites: S.clanIn.length });
    case 'list_social_friends': return ok({ signed_in: true, me: 'me', my_clan: meClan, friends: S.friends, incoming: S.incoming.map(p => Object.assign({ req_id: 'r-' + p.id }, p)), outgoing: S.outgoing.map(p => Object.assign({ req_id: 'r-' + p.id }, p)), clan_invites_in: S.clanIn.length });
    case 'list_clan_invites': return ok({ signed_in: true, my_clan: meClan, incoming: S.clanIn, outgoing: S.clanOut });
    case 'search_players': { const q = String(a.q || '').toLowerCase(); if (q.length < 2) return ok([]); return ok(S.players.concat(S.friends).filter(p => String(p.name).toLowerCase().includes(q)).map(p => Object.assign({}, p, { relation: rel(p.id), invited: S.clanOut.some(i => i.invitee_id === p.id) }))); }
    case 'send_friend_request': { const id = a.target_uid, r = rel(id); if (r === 'friends') return fail('rejected: already friends'); if (r === 'outgoing') return fail('rejected: already requested'); const p = find(id); if (r === 'incoming') { S.incoming = S.incoming.filter(x => x.id !== id); S.friends.push(p); return ok({ ok: true, status: 'accepted' }); } S.outgoing.push(p); return ok({ ok: true, status: 'pending' }); }
    case 'respond_friend_request': { const id = String(a.req_id).replace(/^r-/, ''); const p = S.incoming.find(x => x.id === id); if (!p) return fail('rejected: not your request'); S.incoming = S.incoming.filter(x => x.id !== id); if (a.accept) S.friends.unshift(Object.assign({}, p, { online: true })); return ok({ ok: true, status: a.accept ? 'accepted' : 'declined' }); }
    case 'remove_friend': { const id = a.other_uid; S.friends = S.friends.filter(x => x.id !== id); S.outgoing = S.outgoing.filter(x => x.id !== id); S.incoming = S.incoming.filter(x => x.id !== id); return ok({ ok: true, removed: 1 }); }
    case 'send_clan_invite': { if (!meClan) return fail('rejected: join a clan first'); if (!meClan.can_invite) return fail('rejected: officers only'); const p = find(a.target_uid); if (p && p.clan_id && p.clan_id === meClan.id) return fail('rejected: already in your clan'); if (S.clanOut.some(i => i.invitee_id === a.target_uid)) return fail('rejected: already invited'); S.clanOut.unshift({ id: 'ci-' + a.target_uid, invitee_id: a.target_uid, name: p ? p.name : 'Survivor', avatar: null, inviter: 'You', created_at: new Date().toISOString() }); return ok({ ok: true, status: 'pending', tag: meClan.tag }); }
    case 'respond_clan_invite': { const inv = S.clanIn.find(i => i.id === a.invite_id); if (!inv) return fail('rejected: not your invite'); if (a.accept && meClan && meClan.id !== inv.clan_id) { if (meClan.role === 'leader') return fail(`rejected: you lead [${meClan.tag}] - transfer or disband it first`); if (!a.p_switch) return fail(`rejected: switch clans from [${meClan.tag}]`); } S.clanIn = S.clanIn.filter(i => i.id !== a.invite_id); if (a.accept) { S.my_clan = { id: inv.clan_id, name: inv.clan_name, tag: inv.clan_tag, role: 'member', members: (inv.members | 0) + 1, can_invite: false }; S.clanIn = []; } return ok({ ok: true, status: a.accept ? 'accepted' : 'declined' }); }
    case 'send_game_invite': { if (!find(a.target_uid)) return fail('rejected: no player'); S.gameInvites = S.gameInvites || []; S.gameInvites.push({ to: a.target_uid, room: a.p_room, title: a.p_title }); return ok({ ok: true }); }
    case 'clan_invite_cancel': { S.clanOut = S.clanOut.filter(i => i.id !== a.p_invite); return ok({ ok: true }); }
    default: return fail('unknown ' + name);
  }
}
