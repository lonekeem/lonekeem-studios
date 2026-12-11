// Clan API: thin wrapper around public.clan_* RPCs. Guests can browse + see the board; writes need Google sign-in.
import { sb, getUser } from './online.js';
import { getProfile, saveProfile } from './profile.js';
import { cleanBanner, DEFAULT_BANNER } from './clanBanner.js';
import { myRank } from '../ui/ranks.js'; // AQG-134 career level gate for creating a clan

const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const rpcErr = (error) => {
  const m = (error && error.message) || 'request failed';
  const map = [
    [/sign in first/i, 'Sign in with Google to use clans.'],
    [/already in a clan/i, 'You are already in a clan. Leave it first.'],
    [/name taken/i, 'That clan name is taken.'],
    [/tag taken/i, 'That tag is taken.'],
    [/name not allowed|tag not allowed/i, 'Please pick a different name or tag.'],
    [/tag reserved/i, 'That tag is reserved.'],
    [/name length/i, 'Names need 3–24 letters or numbers.'],
    [/tag length/i, 'Tags need 2–5 letters or numbers.'], // server still accepts 2–5 so older app versions keep working; this app asks for 2–3
    [/create limit/i, 'You can only create a few clans per day.'],
    [/already invited|already requested/i, 'That is already pending.'],
    [/clan full/i, 'That clan is full (30 members).'],
    [/invite only/i, 'This clan is invite-only.'],
    [/officers only|leader only/i, "You don't have permission to do that."],
    [/transfer or disband/i, 'Transfer leadership or disband the clan first.'],
    [/player not found/i, 'No player with that name was found.'],
    [/cannot kick/i, "You can't kick that member."],
    [/too fast/i, 'Slow down a little and try again.'],
    [/already reported/i, 'You already reported this banner.'],
    [/own banner/i, "You can't report your own clan's banner. Edit or reset it instead."],
    [/admin only/i, 'Only an admin can do that.'],
    [/no clan/i, 'That clan is gone.'],
    [/level 10 needed/i, "Your level hasn't synced to your account yet (or you're below Lv. 10). Wait a few seconds and try again — joining a clan works at any level."],
    [/not enough cash/i, 'Not enough cash to create a clan.'],
    [/sync cash first/i, 'Your cash has not been saved to your account yet. Sign in, wait a moment, then try again.'],
  ];
  for (const [re, t] of map) if (re.test(m)) return t;
  return m.replace(/^rejected:\s*/i, '');
};
async function call(name, args) {
  const c = await sb();
  const { data, error } = await c.rpc(name, args || {});
  if (error) throw new Error(rpcErr(error));
  return data;
}

export const MAX_MEMBERS = 30;
export const CLAN_CREATE_MIN_LV = 10; // AQG-134: Lv 10 (Survivor) to create/buy a clan. JOINING (browse, request, invite) is open at ANY level. Server: atq_mp.clan_create_min_lv()
export const clanLockMsg = lv => `Reach Lv. ${CLAN_CREATE_MIN_LV} (Survivor) to create a clan (you're Lv. ${lv}) — you can still join any clan at any level!`;
export function myClanLevel() { try { return myRank().lv | 0 || 1; } catch (e) { return 1; } }
export const canCreateClan = () => myClanLevel() >= CLAN_CREATE_MIN_LV;
export const CLAN_CREATE_PRICE = 10000; // AQG-157: in-game cash (was $2,500); must match atq_mp.clan_create_price()
export const money = n => '$' + Math.max(0, Math.floor(+n || 0)).toLocaleString('en-US');

export function sharedCash() {
  try { if (typeof window !== 'undefined' && window.__atq && window.__atq.save && window.__atq.save.cash != null) return window.__atq.save.cash | 0; } catch (e) { /* ignore */ }
  const p = getProfile && getProfile();
  return (p && p.cash) | 0;
}
export function applySharedCash(n) {
  n = Math.max(0, Math.floor(+n || 0));
  try { if (typeof window !== 'undefined' && window.__atq && window.__atq.save) window.__atq.save.cash = n; } catch (e) { /* ignore */ }
  try { saveProfile({ cash: n }, { silent: false }); } catch (e) { /* ignore */ }
  try {
    const shop = document.getElementById('shopCash');
    if (shop && window.__atq && window.__atq.save) {
      const save = window.__atq.save;
      shop.innerHTML = 'Cash: $' + save.cash + '  ·  Level ' + (save.level || 1);
    }
    const inv = document.getElementById('invStats');
    if (inv && window.__atq && window.__atq.save && /Cash \$/.test(inv.textContent || '')) {
      inv.textContent = (inv.textContent || '').replace(/Cash \$\d+/, 'Cash $' + n);
    }
    const pc = document.getElementById('profCash'); if (pc) pc.textContent = '$' + n;
    const cc = document.getElementById('cCash'); if (cc) cc.textContent = 'Cash: $' + n;
    const wal = document.getElementById('cWallet'); if (wal) wal.textContent = 'Your cash: ' + money(n);
  } catch (e) { /* ignore */ }
  try { window.__atq && window.__atq.reloadSave && window.__atq.reloadSave(); } catch (e) { /* ignore */ }
}

export function cleanClanName(n) { return String(n || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24); }
export function cleanClanTag(t) { return String(t || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5); }
// AQG-157: new clan tags are 2–3 letters/numbers. Existing 4–5 char tags stay valid (server + display unchanged).
export const CLAN_TAG_MIN = 2, CLAN_TAG_MAX = 3;
export function cleanNewClanTag(t) { return cleanClanTag(t).slice(0, CLAN_TAG_MAX); }
/** Suggest a short 2–3 char tag from a clan name: "Quiet1" -> "QUI", "Lone Keem" -> "LK", "Quiet Falls Crew" -> "QFC". */
export function suggestClanTag(name) {
  const words = String(name || '').split(/[^A-Za-z0-9]+/).filter(Boolean);
  let s = '';
  if (words.length >= 2) {
    s = words.map(w => w[0]).join('').slice(0, CLAN_TAG_MAX);
    if (s.length < CLAN_TAG_MIN) s = words.join('').slice(0, CLAN_TAG_MAX); // e.g. "A" + something odd
  } else if (words.length === 1) {
    s = words[0].slice(0, CLAN_TAG_MAX);
  }
  return s.toUpperCase();
}

export async function clanMine() { return call('clan_mine'); }
export async function clanGet(id) { return call('clan_get', { p_id: id }); }
export async function clanSearch(q = '', limit = 30) { return call('clan_search', { p_q: q || '', p_limit: limit }); }
export async function clanBoard(sort = 'kills', limit = 50) {
  const u = await getUser().catch(() => null);
  return call('clan_board', { p_sort: sort, p_limit: limit, p_me: u && u.id ? u.id : null });
}
export async function clanTags(ids = []) { return call('clan_tags', { p_ids: ids }); }
/** put my current career level on the server (atq_mp.career_ranks) so clan_create's level check sees it; "too fast" just means it was synced a moment ago */
async function syncRankBeforeCreate() {
  const r = myRank(); const c = await sb();
  const { error } = await c.rpc('lb_rank_submit', { p_guest: null, p_secret: null, p_lv: r.lv, p_xp: r.xp });
  if (error && !/too fast/i.test(error.message || '')) throw new Error("Couldn't sync your level to your account — check your connection and try again.");
}
export async function clanCreate({ name, tag, banner, join }) {
  const lv = myClanLevel(); if (lv < CLAN_CREATE_MIN_LV) throw new Error(clanLockMsg(lv));
  await syncRankBeforeCreate();
  const data = await call('clan_create', { p_name: cleanClanName(name), p_tag: cleanClanTag(tag), p_banner: cleanBanner(banner || DEFAULT_BANNER), p_join: join === 'invite' ? 'invite' : 'request' });
  if (data && data.cash != null) applySharedCash(data.cash);
  return data;
}
export async function clanUpdate(id, patch) {
  const args = { p_id: id };
  if (patch.name != null) args.p_name = cleanClanName(patch.name);
  if (patch.tag != null) args.p_tag = cleanClanTag(patch.tag);
  if (patch.banner != null) args.p_banner = cleanBanner(patch.banner);
  if (patch.join != null) args.p_join = patch.join === 'invite' ? 'invite' : 'request';
  return call('clan_update', args);
}
export async function clanDisband(id) { return call('clan_disband', { p_id: id }); }
export async function clanLeave(id) { return call('clan_leave', { p_id: id }); }
export async function clanTransfer(id, userId) { return call('clan_transfer', { p_id: id, p_user: userId }); }
export async function clanKick(id, userId) { return call('clan_kick', { p_id: id, p_user: userId }); }
export async function clanPromote(id, userId, role) { return call('clan_promote', { p_id: id, p_user: userId, p_role: role }); }
export async function clanInvite(id, userId) { return call('clan_invite', { p_id: id, p_user: userId }); }
export async function clanInviteByName(id, name) { return call('clan_invite_by_name', { p_id: id, p_name: String(name || '').trim() }); }
export async function clanInviteRespond(inviteId, accept) { return call('clan_invite_respond', { p_invite: inviteId, p_accept: !!accept }); }
export async function clanInviteCancel(inviteId) { return call('clan_invite_cancel', { p_invite: inviteId }); }
export async function clanRequest(id) { return call('clan_request', { p_id: id }); }
export async function clanRequestRespond(requestId, accept) { return call('clan_request_respond', { p_request: requestId, p_accept: !!accept }); }
export async function clanReportBanner(id) { return call('clan_report_banner', { p_id: id }); }
export async function clanAdminResetBanner(id) { return call('clan_admin_reset_banner', { p_id: id }); }

let cache = { at: 0, mine: null };
export function cachedMine() { return cache.mine; }
export async function refreshMine(force) {
  if (!force && cache.mine && Date.now() - cache.at < 8000) return cache.mine;
  const u = await getUser().catch(() => null);
  if (!u || !u.id) { cache = { at: Date.now(), mine: { signed_in: false, clan: null, inbox: [] } }; return cache.mine; }
  try { cache = { at: Date.now(), mine: await clanMine() }; } catch (e) { cache = { at: Date.now(), mine: { signed_in: !!u, clan: null, inbox: [], error: e.message } }; }
  return cache.mine;
}
export function forgetMine() { cache = { at: 0, mine: null }; }
export function myClanBrief() {
  const m = cache.mine; if (!m || !m.clan) return null;
  return { id: m.clan.id, name: m.clan.name, tag: m.clan.tag, banner: m.clan.banner, role: m.role };
}


// ---------- Clan points (weekly + all-time Clan Leaderboard, Keem t1064u) ----------
// Gameplay code fires window 'atq:clanpts' events ({ kind: 'kill' | 'drop' | 'night' | 'boss', n }); we batch them and send
// one clan_award_points RPC every few seconds. Guests / clanless players send nothing (the server would award 0 anyway).
export const CLAN_POINTS = { kill: 1, drop: 10, night: 15, boss: 50 };
const ptsQ = { kills: 0, drops: 0, nights: 0, bosses: 0 };
let ptsTimer = 0, ptsSending = false;
export const clanPtsStats = { queued: 0, sent: 0, awarded: 0, last: null, err: null };
async function clanAwardRpc(b) { return call('clan_award_points', { p_kills: b.kills, p_drops: b.drops, p_nights: b.nights, p_bosses: b.bosses }); }
export async function flushClanPoints(why) {
  if (ptsTimer) { clearTimeout(ptsTimer); ptsTimer = 0; }
  if (ptsSending) return null;
  if (!(ptsQ.kills || ptsQ.drops || ptsQ.nights || ptsQ.bosses)) return null;
  const b = { kills: Math.min(ptsQ.kills, 60), drops: Math.min(ptsQ.drops, 2), nights: Math.min(ptsQ.nights, 2), bosses: Math.min(ptsQ.bosses, 2) };
  ptsQ.kills -= b.kills; ptsQ.drops -= b.drops; ptsQ.nights -= b.nights; ptsQ.bosses -= b.bosses;
  ptsSending = true;
  try {
    const mine = cache.mine || await refreshMine(false);
    if (!mine || !mine.signed_in || !mine.clan) return null; // guest or no clan: nothing to send
    const r = await clanAwardRpc(b); clanPtsStats.sent++; clanPtsStats.last = r; clanPtsStats.err = null;
    if (r && r.awarded > 0) {
      clanPtsStats.awarded += r.awarded;
      try { if (cache.mine && cache.mine.clan) { cache.mine.clan.weekly_points = r.weekly_points; cache.mine.clan.total_points = r.total_points; } } catch (e) { /* cache */ }
      try { dispatchEvent(new CustomEvent('atq:clanpts-awarded', { detail: Object.assign({ why: why || '' }, r) })); } catch (e) { /* event */ }
    }
    return r;
  } catch (e) { clanPtsStats.err = e.message; return null; }
  finally { ptsSending = false; if (ptsQ.kills || ptsQ.drops || ptsQ.nights || ptsQ.bosses) schedulePts(4000); }
}
function schedulePts(ms) { if (!ptsTimer) ptsTimer = setTimeout(() => { ptsTimer = 0; flushClanPoints('timer'); }, ms); }
export function addClanPoints(kind, n = 1) {
  n = Math.max(0, Math.floor(+n || 0)); if (!n) return;
  const k = { kill: 'kills', drop: 'drops', night: 'nights', boss: 'bosses' }[kind]; if (!k) return;
  ptsQ[k] = Math.min(ptsQ[k] + n, k === 'kills' ? 600 : 6); clanPtsStats.queued += n;
  schedulePts(kind === 'kill' ? 8000 : 1500);
}
if (typeof window !== 'undefined' && !window.__atqClanPtsBound) {
  window.__atqClanPtsBound = true;
  addEventListener('atq:clanpts', e => { try { const d = e.detail || {}; addClanPoints(d.kind, d.n == null ? 1 : d.n); } catch (err) { /* ignore */ } });
  addEventListener('pagehide', () => { flushClanPoints('hide'); });
  try { document.addEventListener('visibilitychange', () => { if (document.hidden) flushClanPoints('hide'); }); } catch (e) { /* no document */ }
}
/** fire-and-forget helper for gameplay code */
export function clanPts(kind, n = 1) { try { dispatchEvent(new CustomEvent('atq:clanpts', { detail: { kind, n } })); } catch (e) { /* ignore */ } }

// user id -> clan tag (for chat lines and anything else that only knows the account id)
const tagCache = new Map(); let tagWant = new Set(), tagT = 0; const tagWaiters = [];
export function cachedTagFor(uid) { const v = uid && tagCache.get(uid); return v && v.tag ? v.tag : ''; }
export function lookupTags(uids) {
  const ids = (uids || []).filter(u => u && /^[0-9a-f-]{36}$/i.test(u) && !tagCache.has(u));
  if (!ids.length) return Promise.resolve();
  ids.forEach(u => tagWant.add(u));
  return new Promise(res => {
    tagWaiters.push(res);
    if (!tagT) tagT = setTimeout(async () => {
      tagT = 0; const list = [...tagWant].slice(0, 60); tagWant = new Set(); const w = tagWaiters.splice(0);
      try { const rows = await clanTags(list); list.forEach(u => tagCache.set(u, { tag: '' })); for (const r of (rows || [])) if (r && r.user_id) tagCache.set(r.user_id, { tag: cleanClanTag(r.tag), name: r.name }); }
      catch (e) { /* offline: try again next time */ }
      w.forEach(f => f());
    }, 250);
  });
}

if (typeof window !== 'undefined' && isLocal()) {
  window.__atqClans = { __testMine: m => { cache = { at: Date.now() + 1e9, mine: m }; }, clanPts, addClanPoints, flushClanPoints, clanPtsStats, CLAN_POINTS, lookupTags, cachedTagFor, clanMine, clanSearch, clanBoard, clanCreate, clanUpdate, refreshMine, cachedMine, cleanClanName, cleanClanTag, cleanBanner, CLAN_CREATE_PRICE, money, sharedCash, applySharedCash };
}
