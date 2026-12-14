// Worldwide lobby + leaderboard (Online tab). Backend: the existing Supabase project (free tier).
//  - Open games: Supabase Realtime *presence* on one global channel. Everyone inside a game tracks {room, name, avatar};
//    the list is built from who is present, so games vanish by themselves when the last player leaves (no table, no cleanup job).
//  - Joining a game = entering the existing multiplayer town (src/mp/town/town.js) with that room id (Realtime broadcast room).
//  - Leaderboard: public.lb_top / public.lb_submit (supabase/migrations/20261121_world_lobby_leaderboard.sql). Guests need no login.
import { sb, getUser, signInGoogle, signOut, googleEnabled, installNativeAuth } from './online.js';
import { noteMpCrash } from '../game/crumbs.js';
import { onlineAllowed, showKidsOnlineBlock } from '../ui/gate.js';
import { profiles, openProfileScreen, syncOnSignIn, signedOut, onSyncStatus, watchTitle } from './cloud.js';
import { getActiveId, getPlayLook, getChar, KEEM_ID } from './chars.js';
import { pickMode, missionLabel, COOP_MAX } from './coop/picker.js';
import { attachClans } from './clanui.js';
import { attachStaff } from './modui.js';
import { attachFriends } from './friendsui.js';
import { myStatus, isStaffRole, formatBan, staffBadges } from './mod.js';
import { checkHTML, fillCheckSlots } from './badges.js';
import { refreshMine, myClanBrief, clanBoard } from './clans.js';
import { bannerCanvas } from './clanBanner.js'; // AQG-144 clan rows on the full-screen board
import { codeOfRoom, roomOfCode, cleanCode, newRoomCode, fetchCodesInUse, isLocalHost } from './roomcode.js';
import { isPrivPhRoom, mountPhTabs, phRoomOfCode, phLocalTest } from './phPrivate.js'; // PH-SOCIAL: private Prop Hunt rooms (4-letter codes) + menu tabs
import { isInfRoom } from './infection/rooms.js'; /* INFECTION */
const isPhRoom = room => /^(w-ph|test-ph|w-test-ph)/i.test(String(room || '')); // Paint & Prop Hunt rooms (town/propHunt.js)
const isTdmRoom = room => /^(w-tdm|test-tdm|w-test-tdm)/i.test(String(room || '')); // Team Deathmatch rooms (town/tdm.js) — kept out of the public lobby list
import { isGgRoom } from './gungame/rules.js'; // GUN GAME rooms (w-gg / w-test-gg)
const isFfaRoom = room => /^(w-ffa|test-ffa|w-test-ffa)/i.test(String(room || '')); // Free-for-all rooms (mp/ffa/ffa.js)
import { attachPlayerCards } from './playerCard.js'; // AQG-130 tap-to-view Player Profile + invite cards
import { myLevel, myRank, badgeHTML, rankCardHTML, onRankChange } from '../ui/ranks.js'; // AQG-127 rank badges
import { netLv, tierOf, emblemSVG } from '../ui/rankCore.js';
import './rankSlots.js'; // AQG-134 levels everywhere (friends, clan members, player cards)
const myLv = () => { try { return myLevel(); } catch (e) { return 0; } };
const roomMax = r => (r && r.mission ? COOP_MAX : MAX_PLAYERS);
const $ = s => document.querySelector(s);
const LS = (() => { try { localStorage.setItem('__w', 1); localStorage.removeItem('__w'); return localStorage; } catch (e) { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; } })();
const MAX_PLAYERS = 8;
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15); return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
const MOCK = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('worldmock'); // screenshot hook, localhost only
const isModFail = e => /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Unable to preload/i.test((e && e.message) || String(e || ''));
// v1.9.230: never reload the page under a joining / playing player; a stale file there shows the 'Update ready' toast instead
const reloadIfStale = e => { if (!isModFail(e)) return false; try { if (window.__mpJoining || window.__mpTown) { if (window.__atqUpdateToast) window.__atqUpdateToast(); return false; } return !!(window.__atqReloadStale && window.__atqReloadStale()); } catch (x) { return false; } };
const isLocal = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const isTestRoom = (room, meta) => !!(meta && meta.test) || /^(w-test-|test-)/i.test(String(room || ''));

// ---------- identity: Google profile or guest (device id + secret + nickname) ----------
export function guest() {
  let g = null; try { g = JSON.parse(LS.getItem('atq.guest') || 'null'); } catch (e) { /* ignore */ }
  if (!g || !g.id || !g.secret) { g = { id: uuid(), secret: uuid().replace(/-/g, '') + uuid().replace(/-/g, ''), name: '' }; LS.setItem('atq.guest', JSON.stringify(g)); }
  return g;
}
export const cleanName = n => (String(n || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16));
export async function profile() {
  if (MOCK()) return { kind: 'guest', name: 'Keem', avatar: null, id: 'mock' };
  const u = await getUser().catch(() => null); const lp = (await profiles()).getProfile() || {};
  if (u && u.id) { const m = u.user_metadata || {}; return { kind: 'google', id: u.id, name: cleanName(lp.name) || cleanName(m.full_name || m.name || (u.email || '').split('@')[0]) || 'Survivor', avatar: lp.avatarUrl || (/^https:\/\//.test(m.avatar_url || m.picture || '') ? (m.avatar_url || m.picture) : null), email: u.email }; }
  const g = guest(); return { kind: 'guest', id: g.id, name: cleanName(lp.name || g.name) || '', avatar: null };
}
async function setName(p, n) { n = cleanName(n); if (!n) return; const PR = await profiles(); PR.saveProfile(Object.assign({}, PR.getProfile() || {}, { name: n })); }
const fillChecks = box => fillCheckSlots(box, staffBadges); // AQG-126 red / blue checks for lists that only know a user id
const avatarHTML = (name, url, cls = 'wav') => url ? `<img class="${cls}" src="${esc(url)}" alt="" referrerpolicy="no-referrer">` : `<span class="${cls} wini" style="background:hsl(${[...String(name || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) * 47 % 360} 35% 32%)">${esc((String(name || '?').trim()[0] || '?').toUpperCase())}</span>`;

// ---------- leaderboard ----------
export async function submitRun(run) {
  if (!onlineAllowed()) return { skipped: true, reason: 'age' };
  const p = await profile(); if (!p.name && p.kind === 'guest') { const g = guest(); g.name = 'Survivor' + String(Math.abs([...g.id].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)) % 10000).padStart(4, '0'); LS.setItem('atq.guest', JSON.stringify(g)); p.name = g.name; }
  const g = guest(); const c = await sb();
  const args = { p_guest: p.kind === 'guest' ? g.id : null, p_secret: p.kind === 'guest' ? g.secret : null, p_name: p.name, p_kills: run.kills | 0, p_wave: run.wave | 0, p_hs: run.hs | 0, p_secs: Math.round(run.secs || 0) };
  const { data, error } = await c.rpc('lb_submit', args); if (error) throw new Error(error.message); return data;
}
export async function submitLife(batch) {
  if (!onlineAllowed()) return { skipped: true, reason: 'age' };
  const p = await profile(); if (!p.name && p.kind === 'guest') { const g = guest(); g.name = 'Survivor' + String(Math.abs([...g.id].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)) % 10000).padStart(4, '0'); LS.setItem('atq.guest', JSON.stringify(g)); p.name = g.name; }
  const g = guest(); const c = await sb();
  const args = { p_guest: p.kind === 'guest' ? g.id : null, p_secret: p.kind === 'guest' ? g.secret : null, p_name: p.name, p_kills: batch.kills | 0, p_hs: batch.hs | 0, p_secs: Math.round(batch.secs || 0) };
  const { data, error } = await c.rpc('lb_life_submit', args); if (error) throw new Error(error.message); return data;
}
export async function topLife(sort = 'kills', opts = {}) {
  if (MOCK() && !opts.real) { const rows = mockList().map(([name, w, k, h, x]) => ({ name, total_kills: Math.round(k * (x.lifeMul || 1)), total_hs: Math.round(h * (x.lifeMul || 1)), avatar: x.avatar || null, ctag: x.ctag || '', staff: x.staff || null, me: !!x.me })); const key = sort === 'hs' ? 'total_hs' : 'total_kills'; rows.sort((a, b) => b[key] - a[key]); rows.forEach((r, i) => r.rank = i + 1); return { rows, me: rows.find(r => r.me), players: rows.length }; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline. Check your connection and try again.');
  const p = await profile(); const c = await sb();
  const me = (p.kind === 'guest' && p.id && /^[0-9a-f-]{36}$/i.test(p.id)) ? p.id : null;
  const { data, error } = await c.rpc('lb_life_top', { p_sort: sort === 'hs' ? 'hs' : 'kills', p_limit: 100, p_me: me }); if (error) throw new Error(error.message);
  let d = data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { throw new Error('Bad leaderboard response'); } }
  if (Array.isArray(d)) d = d[0] || {};
  if (!d || typeof d !== 'object') throw new Error('Bad leaderboard response');
  if (!Array.isArray(d.rows)) d.rows = [];
  return d;
}
const MOCK_TAGS = { Nia_Rose: 'QFC', Keem: 'QFC', BigGus77: 'GUS', zed_hunter: 'ZED' };
// AQG-144: localhost ?worldmock screenshots can hand the board its own rows in page memory (window.__ATQ_LB_MOCK), never the server:
// { players: [{ name, wave, kills, hs, lv, ctag, avatar, staff, me }] }
const LBM = () => { try { const m = MOCK() && window.__ATQ_LB_MOCK; return m && Array.isArray(m.players) ? m : null; } catch (e) { return null; } };
const mockList = () => { const m = LBM(); return m ? m.players.map(r => [r.name, r.wave | 0, r.kills | 0, r.hs | 0, r]) : MOCK_ROWS.map(r => [...r, { ctag: MOCK_TAGS[r[0]] || '', me: r[0] === 'Keem' }]); };
const MOCK_ROWS = [['Nia_Rose', 34, 1611, 402], ['quietfalls', 29, 1380, 515], ['Keem', 27, 1204, 330], ['BigGus77', 22, 990, 120], ['DadMode', 19, 845, 201], ['Survivor4821', 14, 512, 98], ['RiversideRuth', 11, 402, 77], ['MrWalt', 8, 260, 31], ['zed_hunter', 6, 180, 44], ['LongNameSurvivor', 4, 96, 9]];
export async function topPlayers(sort = 'wave', opts = {}) {
  // Title menu and any real-score panel must pass { real: true } so localhost ?worldmock never paints fake names.
  if (MOCK() && !opts.real) { const rows = mockList().map(([name, w, k, h, x]) => ({ name, best_wave: w, total_kills: k, total_hs: h, avatar: x.avatar || null, ctag: x.ctag || '', staff: x.staff || null, me: !!x.me })); const key = { wave: 'best_wave', kills: 'total_kills', hs: 'total_hs' }[sort]; rows.sort((a, b) => b[key] - a[key]); rows.forEach((r, i) => r.rank = i + 1); return { rows, me: rows.find(r => r.me), players: rows.length }; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline. Check your connection and try again.');
  const p = await profile(); const c = await sb();
  const me = (p.kind === 'guest' && p.id && /^[0-9a-f-]{36}$/i.test(p.id)) ? p.id : null;
  const { data, error } = await c.rpc('lb_top', { p_sort: sort, p_limit: 100, p_me: me }); if (error) throw new Error(error.message);
  let d = data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { throw new Error('Bad leaderboard response'); } }
  if (Array.isArray(d)) d = d[0] || {};
  if (!d || typeof d !== 'object') throw new Error('Bad leaderboard response');
  if (!Array.isArray(d.rows)) d.rows = [];
  return d;
}

// ---------- AQG-127 career rank on the boards ----------
// public.lb_rank_submit stores this player's rank level (same guest id + secret / Google id as the boards); public.lb_ranks returns
// { name: level } for players on the boards. Clients can't read or write atq_mp.career_ranks directly.
let rankMap = null, rankMapAt = 0, rankSentLv = 0, rankSentAt = 0;
export async function submitRank(force) {
  if (!onlineAllowed() || MOCK()) return { skipped: true };
  const r = myRank(); if (!force && r.lv === rankSentLv && Date.now() - rankSentAt < 10 * 60e3) return { skipped: true };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { skipped: true };
  const p = await profile(); const g = guest(); const c = await sb();
  const { data, error } = await c.rpc('lb_rank_submit', { p_guest: p.kind === 'guest' ? g.id : null, p_secret: p.kind === 'guest' ? g.secret : null, p_lv: r.lv, p_xp: r.xp });
  if (error) throw new Error(error.message); rankSentLv = r.lv; rankSentAt = Date.now(); return data;
}
async function boardRanks() {
  if (MOCK()) { const m = LBM(); return m ? new Map(m.players.filter(r => netLv(r.lv)).map(r => [r.name, netLv(r.lv)])) : new Map(MOCK_ROWS.map(([name], i) => [name, [44, 31, 0, 22, 17, 12, 8, 5, 3, 1][i] || 1])); }
  if (rankMap && Date.now() - rankMapAt < 60e3) return rankMap;
  try { const c = await sb(); const { data, error } = await c.rpc('lb_ranks'); if (error) throw error; let d = data; if (typeof d === 'string') d = JSON.parse(d); const m = new Map(); if (d && typeof d === 'object') for (const k of Object.keys(d)) { const lv = netLv(d[k]); if (lv) m.set(k, lv); } rankMap = m; rankMapAt = Date.now(); }
  catch (e) { rankMap = rankMap || new Map(); }
  return rankMap;
}
try { onRankChange(ev => { if (ev && ev.up) { submitRank(true).catch(() => {}); retrackRank(); } }); } catch (e) { /* ranks */ }
// AQG-134: a level-up updates my lobby presence (rank rides the same presence entry) so everyone sees the new level right away
function retrackRank() { const L = lob; if (!L || !L.ready || !L.me) return; try { L.ch.track(Object.assign({}, L.me, { rk: myLv() || 1 })); } catch (e) { /* presence */ } }

// ---------- lobby presence ----------
let lob = null; // { ch, key, ready, rooms, onChange }
async function dropLobby() { const L = lob; lob = null; if (!L) return; try { L.ch && L.client && L.client.removeChannel(L.ch); } catch (e) { /* ignore */ } }
async function lobbyChannel() {
  if (lob && lob.ready) return lob; if (lob) await dropLobby();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline.');
  const c = await sb(); const key = guest().id.slice(0, 8) + Math.random().toString(36).slice(2, 6);
  lob = { ch: c.channel('atq-world-lobby', { config: { presence: { key } } }), key, ready: false, rooms: [], viewers: 0, onChange: null, subs: new Set(), client: c };
  const L = lob;
  L.ch.on('presence', { event: 'sync' }, () => {
    const st = L.ch.presenceState(); const rooms = new Map(); let people = 0; const roster = [];
    for (const k in st) for (const m of st[k]) {
      if (isTestRoom(m.room, m)) continue;
      people++; roster.push({ name: m.name || 'Survivor', rk: netLv(m.rk), ctag: lobbyTag(m.ctag), room: m.room || '', uid: m.uid || null }); if (!m.room) continue;
      const r = rooms.get(m.room) || { room: m.room, players: [], ptags: [], prk: [], at: Infinity, host: '', avatar: null, ctag: '' };
      r.players.push(m.name || 'Survivor'); r.ptags.push(lobbyTag(m.ctag)); r.prk.push(netLv(m.rk)); if ((m.at || 0) < r.at) { r.at = m.at || 0; r.host = m.name || 'Survivor'; r.hostUid = m.uid || null; r.ctag = lobbyTag(m.ctag); r.rk = netLv(m.rk); r.avatar = m.avatar || null; r.uid = m.uid || null; r.title = m.title || ''; r.mission = m.mission || null; }
      rooms.set(m.room, r);
    }
    L.rooms = [...rooms.values()].sort((a, b) => b.players.length - a.players.length || a.at - b.at); L.people = people; L.roster = roster; L.onChange && L.onChange(); L.subs.forEach(f => { try { f(L.rooms, people); } catch (e) { /* listener */ } });
  });
  try {
    await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('lobby timed out')), 10000); L.ch.subscribe(s => { if (s === 'SUBSCRIBED') { clearTimeout(t); L.ready = true; res(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') { clearTimeout(t); rej(new Error(s)); } }); });
  } catch (e) { await dropLobby(); throw e; }
  L.ch.on('system', { event: 'close' }, () => { L.ready = false; });
  return L;
}
function lobbyTag(t) { return String(t || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5); }
const tagSpan = t => t ? `<span class="ctag">[${esc(t)}]</span> ` : '';
// ---------- AQG-144 full-screen leaderboard: one-line header (title + tab pills + ✕), rows, slim "your rank" footer ----------
const LB_TABS = [['wave', 'Best Survival Wave'], ['kills', 'Most Kills'], ['hs', 'Most Headshots'], ['level', 'Highest Level'], ['clans', 'Clans']];
const fmtN = n => Math.max(0, Math.floor(+n || 0)).toLocaleString('en-US');
const lbRank = r => r <= 3 ? `<span class="lb2md lb2md${r}" title="Rank ${r}"><b>${r}</b></span>` : `<span class="lb2no">#${r | 0}</span>`;
const lbLv = (lv, full = false) => { lv = netLv(lv); if (!lv) return '<span class="lb2lv off"></span>'; const t = tierOf(lv); return `<span class="lb2lv rk-${t.id}" style="--rk:${t.c};--rkd:${t.d}" title="${t.name} · Level ${lv}">${emblemSVG(t, 14)}<b>${full ? t.name : 'Lv. ' + lv}</b></span>`; };
const lbScore = (v, unit) => `<span class="lb2sc"><b>${fmtN(v)}</b><small>${unit}</small></span>`;
const lbBanner = b => { try { const c = bannerCanvas(b, 60, 72); return c ? `<img class="lb2ban" width="30" height="36" alt="" src="${c.toDataURL('image/png')}">` : ''; } catch (e) { return ''; } };
let clanNames = null, clanNamesAt = 0; // [TAG] -> clan name for the line under each player name (from the public clan board)
async function clanNameMap() {
  if (clanNames && Date.now() - clanNamesAt < 120e3) return clanNames;
  try { let d = await clanBoard('total', 100); if (typeof d === 'string') d = JSON.parse(d); const m = new Map(); for (const c of (d && d.rows) || []) if (c && c.tag) m.set(lobbyTag(c.tag), String(c.name || '')); clanNames = m; clanNamesAt = Date.now(); }
  catch (e) { clanNames = clanNames || new Map(); }
  return clanNames;
}
const MOCK_RK = { Nia_Rose: 44, Keem: 0, DadMode: 17, zed_hunter: 3, MrWalt: 5, BigGus77: 22, RiversideRuth: 8, LongNameSurvivor: 3, a: 1, b: 2, c: 1, d: 12, e: 31, f: 1, g: 250, h: 1 }; // localhost ?worldmock only
const mockRoster = () => { const out = []; for (const r of MOCK_ROOMS) r.players.forEach((n, i) => out.push({ name: n, rk: n === 'Keem' ? myLv() : (MOCK_RK[n] || 1), ctag: (r.ptags || [])[i] || '', room: r.room })); out.push({ name: 'WanderingWalt', rk: 1, ctag: '', room: '' }, { name: 'ApexHunter', rk: 1000, ctag: 'APX', room: '' }); return out; };
const MOCK_ROOMS = [{ room: 'w-a1', host: 'Nia_Rose', title: "Nia_Rose's game", players: ['Nia_Rose', 'Keem', 'DadMode', 'zed_hunter', 'MrWalt'], ptags: ['QFC', 'QFC', '', 'ZED', ''], prk: [44, 0, 17, 3, 5], ctag: 'QFC', avatar: null, rk: 44 }, { room: 'w-b2', host: 'BigGus77', title: "BigGus77's game", players: ['BigGus77', 'RiversideRuth'], ptags: ['GUS', ''], prk: [22, 8], ctag: 'GUS', avatar: null, rk: 22 }, { room: 'w-c3', host: 'LongNameSurvivor', title: "LongNameSurvivor's game", players: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], prk: [1, 2, 1, 12, 31, 1, 250, 1], avatar: null, rk: 3 }];

// AQG-147 World Chat drawer (title screen): read-only view of the same open-games presence list (no track, no writes).
/** Calls cb(rooms, people) on every lobby sync; returns an unsubscribe function. Rejects when offline / lobby unreachable. */
export async function watchOpenRooms(cb) {
  const L = await Promise.race([lobbyChannel(), new Promise((_, rej) => setTimeout(() => rej(new Error('lobby timed out')), 12000))]);
  L.subs.add(cb); try { cb(L.rooms || [], L.people || 0); } catch (e) { /* listener */ }
  return () => { try { L.subs.delete(cb); } catch (e) { /* ignore */ } };
}
export const roomCapacity = r => roomMax(r);
export const roomModeLabel = r => missionLabel(r && r.mission);
/** JOIN from the drawer: the normal join flow (profile check, character pick, ban check, lobby listing). */
export function joinOpenRoom(r) { if (!r || !r.room || isTestRoom(r.room)) return false; joinRoom(r.room, r.title, UI, { mission: r.mission || null }); return true; }
/** TEAM UP from the drawer: the same flow as World Lobby > Create Game. */
export async function createGameFlow() { const pick = await pickMode({ title: 'Team Up' }); if (!pick) return false; const p = await profile(); const mi = pick.mission ? missionLabel(pick.mission).replace(/^.*· /, '') : ''; joinRoom('w-' + Math.random().toString(36).slice(2, 8), (p.name || 'Survivor') + "'s " + (mi || 'game'), UI, { mission: pick.mission }); return true; }
/** QUICK JOIN from the drawer: best open room (most players, not full), else start a new public game. */
export async function quickJoinFrom(rooms) { const open = (rooms || []).filter(r => r.players && r.players.length < roomMax(r) && !isTestRoom(r.room) && !isPhRoom(r.room) && !isGgRoom(r.room) && !isTdmRoom(r.room) && !isFfaRoom(r.room) && !isInfRoom(r.room)); /* mode rooms stay out of free-roam Quick Join */ if (open.length) { joinRoom(open[0].room, open[0].title, UI, { mission: open[0].mission || null }); return open[0]; } const p = await profile(); joinRoom('w-' + Math.random().toString(36).slice(2, 8), (p.name || 'Survivor') + "'s game", UI); return null; }

// ---------- joining: pick a saved character, then enter the town ----------
async function chooseLook(opts = {}) {
  if (opts.look) return { id: opts.charId || 'given', look: opts.look };
  const { pickCharacter } = await import('./charselect.js');
  return pickCharacter();
}
let FRM = null; // ./friendRooms.js once loaded
// v1.9.230: window.__mpJoining marks the whole join (look picker -> waiting room -> town loading) so index.html's update checks never reload
// the page under the player. A second tap within 1.5 s is ignored (a double tap could start two joins: two room beats, two towns).
async function joinRoom(room, title, ui, opts = {}) {
  const t0 = +window.__mpJoining || 0; if (t0 && Date.now() - t0 < 1500) { console.warn('[world] join already starting'); return; }
  const tok = window.__mpJoining = Date.now();
  try { return await joinRoomNow(room, title, ui, opts); } finally { if (window.__mpJoining === tok) window.__mpJoining = 0; }
}
async function joinRoomNow(room, title, ui, opts = {}) {
  const test = !!(opts.test || isTestRoom(room));
  const infMode = !!(opts.infection || isInfRoom(room)); /* INFECTION */
  const PR = await profiles();
  const fromPH = phEntry;
  const fromGG = ggEntry; // GUN GAME: one tap from the menu returns to the title, not the free-roam lobby
  const fromFFA = ffaEntry; /* Free-for-all menu tap returns to the title, not the world lobby */
  const back = (msg) => { try { window.__atq && window.__atq.hideLoading && window.__atq.hideLoading(); } catch (e) { /* ignore */ } if (fromGG) { ggBack(msg); return; } if (fromFFA) { ffaReturn(); return; } if (fromPH) { phReturn(msg); return; } /* v1.9.240: Prop Hunt started from its own home screen returns there */ $('#title').classList.remove('hidden'); if (infMode) { if (ui && ui.hide) ui.hide(); return; } /* INFECTION: title screen, not the World Lobby */ if (ui) { ui.open('games'); if (msg) { const s = document.querySelector('#wGamesInfo'); if (s) { s.textContent = msg; s.classList.add('warn'); } } } };
  try {
    if (!PR.hasProfile()) { const made = await openProfileScreen('auto'); if (!made) { if (fromGG) { ggBack(); return; } if (fromFFA) { ffaReturn(); return; } if (fromPH) { phReturn(); return; } if (infMode) back(); return; } }
    const picked = await chooseLook(opts); if (!picked) { if (fromGG) { ggBack(); return; } if (fromFFA) { ffaReturn(); return; } if (fromPH) { phReturn(); return; } if (infMode) back(); return; } // stay on the lobby
    if (!test) {
      try {
        const st = await myStatus();
        if (st && st.banned) { back('Your account is ' + (formatBan(st) || 'banned from online play') + '.'); return; }
      } catch (e) { /* status unavailable: still try to join; RPCs will reject banned accounts */ }
    }
    if (ui) ui.hide(); $('#title').classList.add('hidden');
    const p = PR.getProfile(); try { await refreshMine(); } catch (e) { /* offline / guest */ }
    const clan = myClanBrief();
    const look = Object.assign({}, picked.look, { name: (picked.look && picked.look.name) || (p && p.name) || 'Survivor', clan });
    let L = null;
    if (!test && !codeOfRoom(room) && !isPrivPhRoom(room)) { /* PH-SOCIAL: private Prop Hunt rooms stay unlisted */ // AQG-112: friend rooms are never listed in the public lobby
      try { L = await lobbyChannel(); await L.ch.track({ room, title: title || (p.name + "'s game"), name: p.name, uid: (p && p.uid) || null, ctag: (clan && clan.tag) || '', char: look.name, avatar: p.avatarUrl || null, at: Date.now(), mission: opts.mission || null, rk: myLv() || 1 }); L.me = { room, title: title || (p.name + "'s game"), name: p.name, uid: (p && p.uid) || null, ctag: (clan && clan.tag) || '', char: look.name, avatar: p.avatarUrl || null, at: Date.now(), mission: opts.mission || null }; } catch (e) { console.warn('[world] could not list this game in the lobby:', e.message); }
    }
    // 1-Tap Join Friend: let my accepted friends see this room (signed-in only, never test rooms) until I leave it — started before the waiting room so friends can join while we wait
    try { FRM = await import('./friendRooms.js'); if (!test) FRM.startRoomBeat(room, opts.mission || null); } catch (e) { /* friends optional */ }
    // AQG-138: 3D Room Waiting Lobby before the town (rooms that are already running drop straight into Quiet Falls)
    let playLook = look;
    if (opts.waitingRoom !== false && (!test || opts.waitingRoom)) {
      const code = codeOfRoom(room); let RC = null;
      if (code && !test) { try { RC = await import('./roomcode.js'); RC.holdCode(code); } catch (e) { /* code list optional */ } }
      const slot = picked.id && picked.id !== 'given' ? picked.id : null;
      const customize = async () => {
        const sid = slot || getActiveId(); await openProfileScreen('edit', { slotId: sid });
        const nl = getPlayLook(sid); return nl ? Object.assign({}, nl, { name: (nl && nl.name) || look.name, clan }) : null;
      };
      const WR = await import('./waitingRoom.js');
      let uid = null; try { const u = await getUser(); uid = (u && u.id) || null; } catch (e) { /* guest */ }
      const res = await WR.openWaitingRoom({ room, title, look, local: test, created: !!opts.created, mission: opts.mission || null, customize, uid });
      if (!res || res.action !== 'start') { try { FRM && FRM.stopRoomBeat(); } catch (e) { /* ignore */ } try { L && L.ch.untrack(); } catch (e) { /* ignore */ } try { RC && RC.releaseCode(); } catch (e) { /* ignore */ } back(); return; }
      playLook = Object.assign({}, res.look || look, { name: (res.look && res.look.name) || look.name, clan });
    }
    const tw = await import('./town/town.js');
    await tw.enterTown({ look: playLook, room, local: test, mission: opts.mission || null, clan, infection: !!opts.infection || isInfRoom(room), propHunt: !!opts.propHunt || isPhRoom(room), gunGame: !!opts.gunGame || isGgRoom(room), tdm: !!opts.tdm || isTdmRoom(room), ffa: !!opts.ffa || isFfaRoom(room), onExit: () => { try { FRM && FRM.stopRoomBeat(); } catch (e) { /* ignore */ } try { L && L.ch.untrack(); } catch (e) { /* ignore */ } back(); } }); /* INFECTION + TDM / Gun Game / FFA */
  } catch (e) { try { FRM && FRM.stopRoomBeat(); } catch (x) { /* ignore */ } if (reloadIfStale(e)) return; console.warn('[world] join failed:', e && e.message); back(isModFail(e) ? "Couldn't start the game: an update is ready. Tap Reload at the top." : "Couldn't start the game. " + (e && e.message ? e.message : 'Please try again.')); }
}

// ---------- UI ----------
let UI = null;
/** 1-Tap Join Friend: drop straight into a friend's active Quiet Falls room (public lobby room or 4-digit friend room) through the normal join flow. */
/** INFECTION hook: join a mode room (infection/infectionHome.js) with the normal join flow */
export function joinModeRoom(room, title, opts = {}) { if (!UI) { UI = buildUI(); hookFriendJoin(); } return joinRoom(room, title, UI, opts); }
export async function joinFriendRoom({ room, mission = null, name = '' } = {}) {
  const ok = /^(w-[a-z0-9]{1,16}|code-[0-9]{4})$/.test(String(room || '')) || (isLocalHost() && isTestRoom(room));
  if (!ok) return false;
  const ui = UI || openOnline('games'); if (!ui) return false;
  const code = codeOfRoom(room); const who = String(name || 'Friend').slice(0, 20);
  const o = code ? { mission, friendCode: code } : { mission };
  // one tap: players who already have a profile go in as their current character (no picker); new players still get profile + picker
  try { const PR = await profiles(); if (PR.hasProfile()) { const id = getActiveId(); const look = getPlayLook(id); if (look) { o.look = look; o.charId = id; } } } catch (e) { /* picker fallback */ }
  joinRoom(room, who + (code ? "'s friend room" : "'s game"), ui, o);
  return true;
}
/** FRIENDS-PARTY: party leader opens one shared room (town, Prop Hunt, or a co-op mission) and is the host. */
export async function startSharedRoom({ room, mode, mission, title, propHunt = false } = {}) {
  const ok = /^(w-[a-z0-9]{1,16}|code-[0-9]{4})$/.test(String(room || ''));
  if (!ok) return false;
  const ui = openOnlineQuiet();
  const ph = !!(propHunt || mode === 'prophunt');
  await joinRoom(room, title || (ph ? 'Prop Hunt' : 'Town'), ui, { created: true, mission: mission || null, propHunt: ph });
  return true;
}
// ---------- v1.9.240: Paint & Prop Hunt is its own multiplayer mode, entered from its own main-menu box ----------
let phEntry = false; // the join in progress started from the Prop Hunt home screen
let PHHOME = null, PHCONNECT = null, PHROOMS = () => [];
function phHome() {
  if (PHHOME) return PHHOME;
  const el = document.createElement('div'); el.id = 'phHome'; el.className = 'screen hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Paint & Prop Hunt');
  el.innerHTML = '<div class="phCard"><span class="phOwn">Its own online mode</span><h2>🎨 Paint &amp; Prop Hunt</h2>'
    + '<p>Hiders turn into a white mannequin and paint themselves to match the walls, or become a real prop. Hunters play as their own character. Bots fill in so you can play solo or with one friend.</p>'
    + '<p class="phMsg" id="phHomeMsg" role="status"></p>'
    + '<div class="phBtns"><button type="button" class="phPrimary" id="phHomeQuick">Quick Match</button><button type="button" id="phHomeFriend">Friend Room (code)</button><button type="button" class="phBack" id="phHomeBack">‹ Back</button></div></div>';
  document.body.appendChild(el);
  const hide = () => el.classList.add('hidden');
  try { mountPhTabs(el.querySelector('.phCard'), { create: c => { hide(); phEntry = true; joinPhCode(c, true); }, join: c => { hide(); phEntry = true; joinPhCode(c, false); } }); } catch (e) { console.warn('[ph tabs]', e); } // PH-SOCIAL: private 4-letter codes
  el.querySelector('#phHomeBack').onclick = () => { hide(); if (UI) UI.hide(); $('#title').classList.remove('hidden'); };
  el.querySelector('#phHomeQuick').onclick = async () => {
    const ui = openOnlineQuiet();
    const open = PHROOMS().filter(r => isPhRoom(r.room) && !isPrivPhRoom(r.room) && r.players.length < roomMax(r));
    phEntry = true; hide();
    if (open.length) await joinRoom(open[0].room, open[0].title, ui, { propHunt: true });
    else { const p = await profile(); await joinRoom('w-ph' + Math.random().toString(36).slice(2, 8), (p.name || 'Survivor') + "'s Prop Hunt", ui, { created: true, propHunt: true }); }
    phAfterJoin();
  };
  el.querySelector('#phHomeFriend').onclick = async () => {
    const b = el.querySelector('#phHomeFriend'); if (b.disabled) return; b.disabled = true; const old = b.textContent; b.textContent = 'Making code…';
    const ui = openOnlineQuiet();
    let code; try { ({ code } = await newRoomCode()); } catch (e) { code = String(Math.floor(Math.random() * 10000)).padStart(4, '0'); }
    b.disabled = false; b.textContent = old;
    const p = await profile();
    phEntry = true; hide();
    await joinRoom(roomOfCode(code), (p.name || 'Survivor') + "'s Prop Hunt room", ui, { friendCode: code, created: true, propHunt: true });
    phAfterJoin();
  };
  PHHOME = el; return el;
}
function openOnlineQuiet() { if (!UI) { UI = buildUI(); hookFriendJoin(); } return UI; } // build the online UI (for joins) without showing the lobby
function phAfterJoin() { // join ended without entering a game (profile / character pick cancelled): show the Prop Hunt home again
  if (!phEntry) return; phEntry = false;
  const t = document.getElementById('title'), on = document.getElementById('online');
  if (t && !t.classList.contains('hidden') && (!on || on.classList.contains('hidden')) && !document.getElementById('charSel')) phReturn();
}
function phReturn(msg) {
  phEntry = false;
  try { window.__atq && window.__atq.hideLoading && window.__atq.hideLoading(); } catch (e) { /* ignore */ }
  if (UI) UI.hide();
  $('#title').classList.remove('hidden');
  const el = phHome(); el.classList.remove('hidden');
  const m = el.querySelector('#phHomeMsg'); if (m) m.textContent = msg || '';
}
/** One tap from the main menu: join an open Team Deathmatch room, or start one. No extra menu. */
// ---------- Free-for-all: one tap on the main-menu box drops into a match (bots fill empty slots) ----------
let ffaEntry = false;
function ffaReturn() {
  ffaEntry = false;
  try { window.__atq && window.__atq.hideLoading && window.__atq.hideLoading(); } catch (e) { /* ignore */ }
  if (UI) UI.hide();
  $('#title').classList.remove('hidden');
}
function ffaAfterJoin() {
  if (!ffaEntry) return; ffaEntry = false;
  const t = document.getElementById('title');
  if (t && !t.classList.contains('hidden') && !document.body.classList.contains('mptown') && !document.getElementById('charSel')) ffaReturn();
}
export async function openFfa() {
  if (!onlineAllowed()) { showKidsOnlineBlock(); return null; }
  const ui = openOnlineQuiet();
  try { PHCONNECT && PHCONNECT(); } catch (e) { /* lobby list optional */ }
  const open = (PHROOMS() || []).filter(r => isFfaRoom(r.room) && r.players && r.players.length > 0 && r.players.length < roomMax(r));
  const opts = { ffa: true, waitingRoom: false };
  try {
    const PR = await profiles();
    if (PR.hasProfile()) { const id = getActiveId(); const look = getPlayLook(id); if (look) { opts.look = look; opts.charId = id; } }
  } catch (e) { /* picker fallback */ }
  ffaEntry = true;
  $('#title').classList.add('hidden');
  if (open.length) await joinRoom(open[0].room, open[0].title, ui, opts);
  else { const p = await profile(); opts.created = true; await joinRoom('w-ffa' + Math.random().toString(36).slice(2, 8), (p.name || 'Survivor') + "'s Free-for-all", ui, opts); }
  ffaAfterJoin();
  return true;
}
export async function openTdm() {
  if (!onlineAllowed()) { showKidsOnlineBlock(); return null; }
  const ui = openOnlineQuiet();
  try { PHCONNECT && PHCONNECT(); } catch (e) { /* lobby list optional */ }
  const opts = { tdm: true, waitingRoom: false, created: true };
  try { const PR = await profiles(); if (PR.hasProfile()) { const id = getActiveId(); const look = getPlayLook(id); if (look) { opts.look = look; opts.charId = id; } } } catch (e) { /* picker fallback */ }
  const open = (PHROOMS() || []).filter(r => isTdmRoom(r.room) && r.players && r.players.length < 12);
  if (open.length) { await joinRoom(open[0].room, open[0].title, ui, Object.assign({}, opts, { created: false, tdm: true, waitingRoom: false })); return open[0].room; }
  let title = 'Team Deathmatch'; try { const p = await profile(); title = (p.name || 'Survivor') + "'s Team Deathmatch"; } catch (e) { /* name */ }
  const room = 'w-tdm' + Math.random().toString(36).slice(2, 8);
  await joinRoom(room, title, ui, opts);
  return room;
}
export function openPropHunt() {
  if (!onlineAllowed()) { showKidsOnlineBlock(); return null; }
  openOnlineQuiet();
  try { PHCONNECT && PHCONNECT(); } catch (e) { /* lobby list optional */ }
  $('#title').classList.add('hidden');
  const el = phHome(); const m = el.querySelector('#phHomeMsg'); if (m) m.textContent = '';
  el.classList.remove('hidden'); watchTitle();
  return el;
}
/** PH-SOCIAL: join (or create) a private Paint & Prop Hunt room by its 4-letter code (also used by ?ph=CODE invite links). */
export async function joinPhCode(code, created = false) {
  const room = phRoomOfCode(code, phLocalTest()); if (!/phpv-[a-z2-9]{4}$/.test(room)) return false;
  if (phLocalTest() && typeof window.__ATQ_PH_JOIN === 'function') { window.__ATQ_PH_JOIN(room, String(code).toUpperCase(), !!created); return true; } // localhost test hook
  if (!onlineAllowed()) { showKidsOnlineBlock(); return false; } const ui = openOnlineQuiet(); const p = await profile();
  await joinRoom(room, (p.name || 'Survivor') + "'s private Prop Hunt", ui, { created: !!created, propHunt: true }); phAfterJoin();
  return true;
}
// ---------- GUN GAME: one tap from the main-menu box straight into a match (bots fill empty slots) ----------
let ggEntry = false;
function ggBack(msg) {
  ggEntry = false;
  try { window.__atq && window.__atq.hideLoading && window.__atq.hideLoading(); } catch (e) { /* ignore */ }
  if (UI) UI.hide();
  const t = $('#title'); if (t) t.classList.remove('hidden');
  if (msg) console.warn('[gungame]', msg);
}
export async function openGunGame() {
  if (!onlineAllowed()) { showKidsOnlineBlock(); return null; }
  const ui = openOnlineQuiet();
  const o = { gunGame: true, waitingRoom: false, created: true };
  try {
    const PR = await profiles();
    if (PR.hasProfile()) { const id = getActiveId(); const look = getPlayLook(id); if (look) { o.look = look; o.charId = id || 'keem'; } }
  } catch (e) { /* character picker fallback */ }
  const localProof = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]gglocal=1/.test(location.search);
  let room = null, title = '';
  if (!localProof) {
    try {
      const L = await Promise.race([lobbyChannel(), new Promise((_, rej) => setTimeout(() => rej(new Error('t')), 1500))]);
      const open = (L.rooms || []).filter(r => isGgRoom(r.room) && !isTestRoom(r.room) && r.players && r.players.length > 0 && r.players.length < MAX_PLAYERS);
      if (open.length) { room = open[0].room; title = open[0].title; o.created = false; }
    } catch (e) { /* start a fresh room */ }
  }
  const p = await profile().catch(() => ({ name: 'Survivor' }));
  if (!room) {
    room = (localProof ? 'w-test-gg' : 'w-gg') + Math.random().toString(36).slice(2, 8);
    title = (p.name || 'Survivor') + "'s Gun Game";
  }
  ggEntry = true;
  try { await joinRoom(room, title, ui, o); } finally { ggEntry = false; }
}
export function openOnline(tab = 'games') { if (!onlineAllowed()) { showKidsOnlineBlock(); return null; } if (!UI) { UI = buildUI(); hookFriendJoin(); } UI.open(tab); watchTitle(); return UI; }
// 1-Tap Join Friend: green Join buttons on Friends rows for friends who are in a Quiet Falls room right now
function hookFriendJoin() { const root = document.getElementById('online'); if (root) import('./friendJoin.js').then(m => m.installFriendJoin(root, { onJoin: f => joinFriendRoom(f) })).catch(e => console.warn('[world] friend join off', e && e.message)); }
function buildUI() {
  const root = document.createElement('div'); root.id = 'online'; root.className = 'screen hidden';
  root.innerHTML = `<div class="panel wpanel">
    <div class="whead"><button class="wback" aria-label="Back">‹ Back</button><h2>ONLINE</h2><div class="wheadR"><button type="button" class="wset" id="wSettings">Settings</button><span class="wnet" id="wNet">○ connecting…</span></div></div>
    <div class="wprof" id="wProf"></div>
    <div class="wflash hidden" id="wFlash" role="status"></div>
    <div class="wwel hidden" id="wWel"></div>
    <div class="wseg" id="wTabs" role="tablist"><button data-t="games" role="tab">World Lobby</button><button data-t="board" role="tab">Leaderboard</button><button data-t="clans" role="tab">Clans</button><button data-t="staff" role="tab" id="wStaffTab" class="hidden">Staff</button></div>
    <div class="wbody" id="wGames">
      <div class="wact"><button class="primary wbig" id="btnQuickJoin">Quick Join</button><button class="wbig" id="btnCreateGame">Create Game</button><button class="wbig" id="btnPractice">Practice Alone</button><div class="wfriendrow"><button class="wbig wfriend" id="btnFriendRoom">Create Friend Room</button><button class="wbig wfriend" id="btnJoinCode">Join by Code</button></div></div>
      <div class="wcode hidden" id="wCodeBox"></div>
      <div class="wsub small" id="wGamesInfo">Open games from players anywhere in the world</div>
      <div class="wlist" id="wRooms"></div>
      <div class="wwho hidden" id="wWho"></div>
    </div>
    <div class="wbody hidden" id="wBoard">
      <div class="lb2head">
        <h2 class="lb2title"><span class="lb2cup" aria-hidden="true">🏆</span><span>Leaderboard</span></h2>
        <div class="lb2tabs" id="wBoardTabs" role="tablist">${LB_TABS.map(([k, t]) => `<button type="button" role="tab" data-lt="${k}">${t}</button>`).join('')}</div>
        <button type="button" class="lb2x" id="wBoardClose" aria-label="Close leaderboard">✕</button>
      </div>
      <div class="lb2bar">
        <div class="lb2scope wsort" id="wBoardMode"><button type="button" data-mode="surv" class="sel">Survival</button><button type="button" data-mode="all">All Modes</button></div>
        <div class="lb2scope wsort hidden" id="wBoardSort"><button type="button" data-cs="weekly" class="sel">Weekly</button><button type="button" data-cs="total">All-Time</button></div>
        <span class="lb2sub" id="wBoardSub"></span>
      </div>
      <div class="wseg wsort hidden" id="wBoardKind" aria-hidden="true"><button data-kind="players" class="sel">Players</button><button data-kind="clans">Clans</button></div>
      <div class="wtable lb2rows" id="wRows" role="list"></div>
      <div class="lb2me" id="wMe" role="status"></div>
    </div>
    <div class="wbody hidden" id="wClans">
      <div id="cInbox" class="cinbox hidden"></div>
      <div id="cMain" class="cmain"></div>
    </div>
    <div class="wbody hidden" id="wStaff">
      <div class="sthead"><h3 id="stTitle">Staff</h3><p class="small" id="stBlurb"></p></div>
      <div class="wseg wsort stviews" id="stViews">
        <button data-v="roster" id="stRosterTab" class="hidden">Players &amp; Testers</button>
        <button data-v="reports" class="sel">Reports</button>
        <button data-v="players">Players</button>
        <button data-v="mods" id="stModsTab" class="hidden">Moderators</button>
        <button data-v="log" id="stLogTab" class="hidden">Log</button>
      </div>
      <div id="stMain" class="stmain"></div>
    </div></div>`;
  document.body.append(root);
  const q = s => root.querySelector(s); let tab = 'games', sort = 'wave', clanSort = 'weekly', boardMode = 'surv', prof = null, boardFrom = 'title', lbTab = 'wave', lbSeq = 0;
  const setBoardPage = on => {
    root.classList.toggle('boardpage', !!on);
    const h = q('.whead h2');
    if (h) h.textContent = on ? 'LEADERBOARD' : 'ONLINE';
  };
  function setTab(t, from) {
    const next = (t === 'board' || t === 'clans' || t === 'staff' || t === 'friends') ? t : 'games';
    if (next === 'board') {
      if (from) boardFrom = from;
      else if (tab !== 'board') boardFrom = 'lobby';
      setBoardPage(true);
    } else {
      setBoardPage(false);
    }
    tab = next;
    root.querySelectorAll('.wseg:not(.wsort) button').forEach(b => b.classList.toggle('sel', b.dataset.t === tab));
    const games = q('#wGames'), board = q('#wBoard'), clans = q('#wClans'), staff = q('#wStaff'), friends = q('#wFriends');
    if (friends) friends.classList.toggle('hidden', tab !== 'friends');
    if (games) games.classList.toggle('hidden', tab !== 'games');
    if (board) board.classList.toggle('hidden', tab !== 'board');
    if (clans) clans.classList.toggle('hidden', tab !== 'clans');
    if (staff) staff.classList.toggle('hidden', tab !== 'staff');
    if (tab === 'board') loadBoard();
    if (tab === 'clans' && ui._clans) ui._clans.show();
    if (tab === 'staff' && ui._staff) ui._staff.show();
    if (tab === 'friends' && ui._friends) ui._friends.show();
  }
  PHCONNECT = connect; PHROOMS = () => rooms;
  const ui = {
    show: () => { $('#title').classList.add('hidden'); root.classList.remove('hidden'); refreshProf(); if (tab === 'board') loadBoard(); installHook(ui); },
    hide: () => { setBoardPage(false); root.classList.add('hidden'); },
    open: t => { if (t === 'board') setTab('board', 'title'); else setTab(t); ui.show(); connect(); },
    askName: then => editName(then),
  };
  q('.wback').onclick = () => {
    if (root.classList.contains('boardpage') && boardFrom === 'lobby') { setTab('games'); return; }
    ui.hide(); $('#title').classList.remove('hidden');
  };
  q('#wSettings').onclick = () => { try { window.__atq && window.__atq.openSettings && window.__atq.openSettings('online'); } catch (e) { /* ignore */ } };
  root.querySelectorAll('.wseg:not(.wsort) button').forEach(b => b.onclick = () => setTab(b.dataset.t));
  root.querySelectorAll('#wBoardTabs button[data-lt]').forEach(b => b.onclick = () => { lbTab = b.dataset.lt; if (lbTab === 'wave' || lbTab === 'kills' || lbTab === 'hs') sort = lbTab; if (lbTab === 'wave') boardMode = 'surv'; q('#wRows').scrollTop = 0; loadBoard(); });
  q('#wBoardClose').onclick = () => q('.wback').onclick();
  root.querySelectorAll('#wBoardSort button[data-cs]').forEach(b => b.onclick = () => { clanSort = b.dataset.cs === 'total' ? 'total' : 'weekly'; loadBoard(); }); // Keem t1064u
  root.querySelectorAll('#wBoardMode button[data-mode]').forEach(b => b.onclick = () => {
    boardMode = b.dataset.mode === 'all' ? 'all' : 'surv';
    if (boardMode === 'all' && lbTab === 'wave') { lbTab = 'kills'; sort = 'kills'; }
    loadBoard();
  });
  let syncing = false, pendingNew = null;
  onSyncStatus(w => { const e = q('#wSync'); if (e && w === 'saving') e.textContent = '☁ Saving…'; if (e && w === 'saved') e.textContent = '☁ Signed in with Google · synced'; if (w === 'conflict') flash('Loaded newer progress from your other device'); });
  function markOwner(id) { if (!id) return; try { localStorage.setItem('atq.profile.owner', id); } catch (e) { /* ignore */ } }
  function clearOwner() { try { localStorage.removeItem('atq.profile.owner'); } catch (e) { /* ignore */ } }
  async function refreshProf() {
    const el = q('#wProf'); if (!el) return;
    let gOn = false;
    try {
      prof = await profile(); gOn = MOCK() ? true : await googleEnabled();
      // just came back from Google: load the saved profile, or start a new one for this account
      if (prof.kind === 'google' && !MOCK() && !syncing && localStorage.getItem('atq.profile.owner') !== prof.id) {
        syncing = true; el.innerHTML = '<div class="wpn"><b>Loading your profile…</b><span class="small">Signed in with Google</span></div>';
        let r = null;
        try {
          // localhost-only hook so we can test the signed-in load path without a real Google session
          if (isLocal() && window.__ATQ_TEST_SYNC) {
            r = window.__ATQ_TEST_SYNC;
            if (r.applySave) { try { window.__atq && window.__atq.reloadSave && window.__atq.reloadSave(); } catch (e) { /* ignore */ } }
          } else r = await syncOnSignIn();
        } catch (e) { r = { state: 'error', msg: e.message }; }
        syncing = false;
        prof = await profile();
        if (r && r.state === 'new') { pendingNew = r; welcome('new'); return; }
        if (r && (r.state === 'loaded' || r.state === 'uploaded')) markOwner(prof.id);
        if (r && r.state === 'loaded') flash('Profile loaded: ' + (r.name || prof.name));
        if (r && r.state === 'error') flash('Could not load your cloud profile: ' + r.msg);
      }
      if (!MOCK() && !(await profiles()).hasProfile()) {
        q('#wWel') && q('#wWel').classList.add('hidden'); root.classList.remove('wfirst');
        el.innerHTML = `${avatarHTML('?', null)}<div class="wpn"><b>Guest</b><span class="small">Create a profile to join games.</span></div>
          <div class="wpb">${gOn ? '<button id="wGoogle" class="wg"><span class="gdot">G</span> Sign in</button>' : ''}<button id="wMakeProf" class="primary">Create profile</button></div>`;
        const go = q('#wGoogle'); if (go) go.onclick = () => google(go);
        const mk = q('#wMakeProf'); if (mk) mk.onclick = () => welcome(prof.kind === 'google' ? 'new' : 'first', gOn);
        try { ui._staff && ui._staff.refresh(); } catch (e3) { /* staff tab */ }
        return;
      }
      q('#wWel') && q('#wWel').classList.add('hidden'); root.classList.remove('wfirst');
      const nm = prof.name || 'Pick a name';
      // AQG-121: Google players tap their picture to Edit Photo; everyone gets a Messages button (guests see the sign-in prompt there)
      const av = prof.kind === 'google' ? `<button type="button" class="wavEdit" id="wPhoto" aria-label="Edit Photo">${avatarHTML(prof.name, prof.avatar)}<span class="wcam" aria-hidden="true">📷</span></button>` : avatarHTML(prof.name, prof.avatar);
      el.innerHTML = `${av}<div class="wpn"><b>${esc(nm)}</b><span class="small" id="wSync">${prof.kind === 'google' ? '☁ Signed in with Google · synced' : 'Guest · saved on this device'}</span>${(() => { try { return rankCardHTML(); } catch (e) { return ''; } })()}</div>
        <div class="wpb"><button id="wMsg" class="wMsg">💬 Messages<span class="dmBadge" hidden></span></button><button id="wChar">Character</button><button id="wName">Name</button>${prof.kind === 'google' ? '<button id="wOut">Sign out</button>' : (gOn ? '<button id="wGoogle" class="wg"><span class="gdot">G</span> Sign in</button>' : '')}</div>`;
      const ph = q('#wPhoto'); if (ph) ph.onclick = () => import('./dmui.js').then(m => m.openPhotoEditor());
      const mb = q('#wMsg'); if (mb) { mb.onclick = () => import('./dmui.js').then(m => m.openMessages()); import('./dm.js').then(D => { const off = D.onUnread(n => { if (!mb.isConnected) { off(); return; } const s = mb.querySelector('.dmBadge'); s.hidden = !n; s.textContent = n > 99 ? '99+' : String(n || ''); }); }); }
      const nmBtn = q('#wName'); if (nmBtn) nmBtn.onclick = () => editName();
      const chBtn = q('#wChar'); if (chBtn) chBtn.onclick = () => makeCharacter();
      const go = q('#wGoogle'); if (go) go.onclick = () => google(go);
      const out = q('#wOut'); if (out) out.onclick = async () => { clearOwner(); await signedOut(); await signOut().catch(() => {}); refreshProf(); };
      try { ui._staff && ui._staff.refresh(); } catch (e3) { /* staff tab */ }
    } catch (e) {
      syncing = false;
      try {
        el.innerHTML = `${avatarHTML((prof && prof.name) || '?', prof && prof.avatar)}<div class="wpn"><b>${esc((prof && prof.name) || 'Signed in')}</b><span class="small">Could not finish loading your profile${e && e.message ? ': ' + esc(e.message) : ''}</span></div>
          <div class="wpb"><button id="wRetryProf" class="primary">Retry</button>${gOn ? '<button id="wGoogle" class="wg"><span class="gdot">G</span> Sign in</button>' : ''}</div>`;
        const rb = q('#wRetryProf'); if (rb) rb.onclick = () => refreshProf();
        const go = q('#wGoogle'); if (go) go.onclick = () => google(go);
      } catch (e2) { /* keep whatever is on screen rather than crash */ }
    }
  }
  async function google(btn) { if (btn) { btn.disabled = true; btn.textContent = 'Opening Google…'; } try { await signInGoogle('online'); } catch (e) { if (btn) { btn.disabled = false; btn.textContent = 'Sign in with Google'; } flash('Google sign-in unavailable: ' + (e.message || e)); } }
  function flash(t) {
    const a = q('#wFlash');
    if (a) { a.textContent = t; a.classList.remove('hidden'); a.classList.add('warn'); clearTimeout(a._t); a._t = setTimeout(() => { a.classList.add('hidden'); a.classList.remove('warn'); a.textContent = ''; }, 5000); }
  }
  // first time in Online: Sign in (load a saved profile) or Create profile; 'new' = signed in but this account has no profile yet
  async function welcome(kind, gOn = true) {
    { // the profile screen from fix/customize (welcome, Google button, step-by-step creator)
      ui.hide(); const p = await openProfileScreen(kind === 'new' ? 'create' : 'auto');
      if (p && pendingNew) { const PR = await profiles(); PR.saveProfile(Object.assign({}, p, { uid: pendingNew.uid, email: pendingNew.email, avatarUrl: p.avatarUrl || pendingNew.avatarUrl })); pendingNew = null; }
      if (p) ui.show(); else $('#title').classList.remove('hidden'); return;
    }
    const w = q('#wWel'); w.classList.remove('hidden'); root.classList.add('wfirst');
    const nameStep = (signedIn) => {
      w.innerHTML = `<h3>${signedIn ? 'Create your profile' : 'Create a profile'}</h3><p class="small">${signedIn ? 'It saves to your Google account, so it loads on any phone or computer.' : 'Guest profile: it saves on this device only. You can sign in with Google later to keep it.'}</p>
        <form class="wnameform"><input id="wNewName" maxlength="16" placeholder="Nickname" value="${esc((pendingNew && pendingNew.suggest) || (prof && prof.name) || '')}" autocomplete="off"><button class="primary" type="submit">Next</button></form>
        <button class="wlink" id="wWelBack">‹ Other options</button>`;
      const f = w.querySelector('form'), inp = w.querySelector('input'); setTimeout(() => inp.focus(), 50);
      f.onsubmit = async e => { e.preventDefault(); const n = cleanName(inp.value); if (n.length < 2) { inp.classList.add('bad'); return; } const PR = await profiles(); PR.saveProfile(Object.assign({ name: n }, pendingNew ? { uid: pendingNew.uid, email: pendingNew.email, avatarUrl: pendingNew.avatarUrl } : {})); pendingNew = null; charStep(); };
      w.querySelector('#wWelBack').onclick = () => signedIn ? (signOut().catch(() => {}).then(() => { pendingNew = null; refreshProf(); })) : welcome('first', gOn);
    };
    const charStep = () => {
      w.innerHTML = `<h3>Make your character</h3><p class="small">Pick skin, face, hair and outfit for the character you play online. You can change it any time.</p>
        <div class="wact"><button class="primary wbig" id="wMake">Make my character</button><button class="wbig" id="wSkip">Later</button></div>`;
      w.querySelector('#wMake').onclick = () => makeCharacter(); w.querySelector('#wSkip').onclick = () => refreshProf();
    };
    if (kind === 'new') { nameStep(true); return; }
    w.innerHTML = `<h3>Your profile</h3><p class="small">Your name, character, cash, stats and leaderboard rank.</p>
      <div class="wwbtns">${gOn ? `<button class="wg wbig" id="wWelG"><span class="gdot">G</span><span><b>Sign in with Google</b><small>Load your saved profile on any device</small></span></button>` : ''}
      <button class="primary wbig" id="wWelNew"><span><b>Create profile</b><small>${gOn ? 'Play as a guest · saves on this device' : 'Saves on this device'}</small></span></button></div>`;
    const g = w.querySelector('#wWelG'); if (g) g.onclick = () => google(g);
    w.querySelector('#wWelNew').onclick = () => nameStep(false);
  }
  // existing multiplayer character creator; the result becomes the profile's character (and syncs if signed in)
  async function makeCharacter() {
    ui.hide(); $('#title').classList.add('hidden'); const aid = getActiveId(); await openProfileScreen('edit', { slotId: aid }); $('#title').classList.remove('hidden'); ui.show();
  }
  function editName(then) {
    const el = q('#wProf'); el.innerHTML = `<form class="wnameform"><input id="wNameIn" maxlength="16" placeholder="Your nickname" value="${esc(prof && prof.name || '')}" autocomplete="off"><button class="primary" type="submit">Save</button><button type="button" id="wNameX">Cancel</button></form>`;
    const f = el.querySelector('form'), inp = el.querySelector('input'); setTimeout(() => inp.focus(), 50);
    f.onsubmit = e => { e.preventDefault(); const n = cleanName(inp.value); if (n.length < 2) { inp.classList.add('bad'); return; } setName(prof, n); refreshProf().then(() => then && then()); };
    el.querySelector('#wNameX').onclick = () => refreshProf();
  }
  function toast(t) { const s = q('#wGamesInfo'); s.textContent = t; s.classList.add('warn'); setTimeout(() => s.classList.remove('warn'), 4000); }
  // Keem t1064u: who is in the game, with their [CLAN] tag (host first)
  function roomPeople(r) { const ps = (r.players || []).map((n, i) => ({ n, t: (r.ptags || [])[i] || '', k: (r.prk || [])[i] || 0 })); if (!ps.length) return ''; const hi = ps.findIndex(x => x.n === r.host); if (hi > 0) ps.unshift(ps.splice(hi, 1)[0]); const shown = ps.slice(0, 4).map(x => `<span class="wpp">${x.k ? badgeHTML(x.k) : ''}${tagSpan(x.t)}${esc(x.n)}</span>`).join(''); return `<span class="wppl">${shown}${ps.length > 4 ? `<span class="wpp more">+${ps.length - 4}</span>` : ''}</span>`; }
  function renderRooms(rooms) {
    const el = q('#wRooms');
    rooms = rooms.filter(r => !isPhRoom(r.room) && !isGgRoom(r.room) && !isTdmRoom(r.room) && !isFfaRoom(r.room)); /* Prop Hunt, Gun Game, Team Deathmatch and Free-for-all are their own modes, not public lobby games */
    if (!rooms.length) { el.innerHTML = `<div class="wempty">No open games right now.<br><span class="small">Tap <b>Create Game</b> and others can join you.</span></div>`; return; }
    el.innerHTML = rooms.map(r => { const n = r.players.length, mx = roomMax(r), full = n >= mx; return `<div class="wroom" data-uid="${esc(r.uid || '')}" data-host="${esc(r.host || '')}">${avatarHTML(r.host, r.avatar)}<div class="wrn"><b>${esc(r.title || r.host + "'s game")}</b>${r.hostUid ? `<span class="vchkslot" data-huid="${esc(r.hostUid)}"></span>` : ''}<span class="small">${esc(missionLabel(r.mission))}</span>${roomPeople(r)}</div><span class="wcnt${full ? ' full' : ''}">${n}/${mx}</span><button data-room="${esc(r.room)}" ${full ? 'disabled' : ''}>${full ? 'Full' : 'Join'}</button></div>`; }).join('');
    fillChecks(el);
    el.querySelectorAll('button[data-room]').forEach(b => b.onclick = () => { const r = rooms.find(x => x.room === b.dataset.room); joinRoom(r.room, r.title, ui, { mission: r.mission }); });
  }
  // AQG-134: everyone in the world lobby with their level (players in games and players just browsing), highest level first
  function renderWho(roster) {
    const el = q('#wWho'); if (!el) return; roster = (roster || []).slice();
    if (!roster.length) { el.innerHTML = ''; el.classList.add('hidden'); return; }
    roster.sort((a, b) => (b.rk | 0) - (a.rk | 0) || String(a.name).localeCompare(String(b.name)));
    const shown = roster.slice(0, 60);
    el.classList.remove('hidden');
    el.innerHTML = `<div class="wwhoH">Who's in the lobby <span class="small">· ${roster.length} player${roster.length === 1 ? '' : 's'}</span></div><div class="wwhoL">${shown.map(x => `<span class="wwp" title="${x.room ? 'In a game' : 'Browsing'}">${x.rk ? badgeHTML(x.rk) : ''}${tagSpan(x.ctag)}<span class="wwn">${esc(x.name)}</span></span>`).join('')}${roster.length > shown.length ? `<span class="wwp more">+${roster.length - shown.length} more</span>` : ''}</div>`;
  }
  let rooms = [];
  async function connect() {
    const net = q('#wNet'); net.textContent = '○ Connecting…'; net.classList.remove('on');
    const roomsEl = q('#wRooms'); if (roomsEl) roomsEl.innerHTML = '<div class="wempty small">Connecting…</div>';
    if (MOCK()) { MOCK_ROOMS[0].prk[1] = myLv() || 1; rooms = MOCK_ROOMS; net.textContent = '● Online · 23 players'; net.classList.add('on'); renderRooms(rooms); renderWho(mockRoster()); return; }
    try { submitRank().catch(() => {}); } catch (e) { /* AQG-127 rank */ }
    try {
      const L = await Promise.race([
        lobbyChannel(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('lobby timed out')), 12000))
      ]);
      L.onChange = () => { rooms = L.rooms; renderWho(L.roster); const n = L.people || 0; net.textContent = n ? ('● Online · ' + n + ' player' + (n === 1 ? '' : 's')) : '● Online · no one else yet'; net.classList.add('on'); renderRooms(rooms); };
      try {
        await Promise.race([
          (L.me = { name: (prof && prof.name) || 'Survivor', uid: (prof && prof.id) || null, ctag: (myClanBrief() || {}).tag || '', at: Date.now() }, L.ch.track(Object.assign({ rk: myLv() || 1 }, L.me))),
          new Promise((_, rej) => setTimeout(() => rej(new Error('presence timed out')), 8000))
        ]);
      } catch (te) { /* subscribed but presence track hung or failed — still show the lobby */ }
      L.onChange();
    }
    catch (e) { if (reloadIfStale(e)) return; net.textContent = '○ Offline'; net.classList.remove('on'); q('#wRooms').innerHTML = `<div class="wempty">Can't reach the online lobby.<br><span class="small">${esc(e.message || 'Check your connection and try again.')}</span><br><button id="wRetry">Retry</button></div>`; const rb = q('#wRetry'); if (rb) rb.onclick = connect; }
  }
  q('#btnCreateGame').onclick = async () => { const pick = await pickMode({ title: 'Create Game' }); if (!pick) return; const p = await profile(); const mi = pick.mission ? missionLabel(pick.mission).replace(/^.*· /, '') : ''; joinRoom('w-' + Math.random().toString(36).slice(2, 8), (p.name || 'Survivor') + "'s " + (mi || 'game'), ui, { mission: pick.mission, created: true }); };
  q('#btnQuickJoin').onclick = async () => { const open = rooms.filter(r => r.players.length < roomMax(r) && !isPhRoom(r.room) && !isGgRoom(r.room) && !isTdmRoom(r.room) && !isFfaRoom(r.room)); /* TDM, FFA */ if (open.length) { const r = open[0]; joinRoom(r.room, r.title, ui, { mission: r.mission }); } else { const p = await profile(); joinRoom('w-' + Math.random().toString(36).slice(2, 8), (p.name || 'Survivor') + "'s game", ui, { created: true }); } };
  // AQG-112: friend rooms with a 4-digit code
  const codeBox = q('#wCodeBox');
  const closeCode = () => { codeBox.classList.add('hidden'); codeBox.innerHTML = ''; };
  const friendTitle = async () => { const p = await profile(); return (p.name || 'Survivor') + "'s friend room"; };
  q('#btnFriendRoom').onclick = async () => {
    const b = q('#btnFriendRoom'); if (b.disabled) return; b.disabled = true; const old = b.textContent; b.textContent = 'Making code…';
    let code; try { ({ code } = await newRoomCode()); } catch (e) { code = String(Math.floor(Math.random() * 10000)).padStart(4, '0'); }
    b.disabled = false; b.textContent = old;
    joinRoom(roomOfCode(code), await friendTitle(), ui, { friendCode: code, created: true });
  };
  q('#btnJoinCode').onclick = () => {
    if (!codeBox.classList.contains('hidden')) { closeCode(); return; }
    codeBox.classList.remove('hidden');
    codeBox.innerHTML = `<div class="wcodeL"><b>Join a friend's room</b><span class="small">Type the 4-digit code your friend sent you</span>
        <div class="wcodeDigits" id="wCodeDigits" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
        <input id="wCodeIn" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="one-time-code" aria-label="4-digit room code">
        <div class="wcodeMsg small" id="wCodeMsg" role="status"></div>
        <div class="wcodeBtns"><button type="button" id="wCodeCancel">Cancel</button><button type="button" class="primary" id="wCodeGo" disabled>Join Room</button></div></div>
      <div class="wpad" id="wPad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}<button type="button" data-k="del" aria-label="Delete">⌫</button><button type="button" data-k="0">0</button><button type="button" data-k="go" class="primary" aria-label="Join room">✓</button></div>`;
    const inp = codeBox.querySelector('#wCodeIn'), digs = [...codeBox.querySelectorAll('#wCodeDigits span')], go = codeBox.querySelector('#wCodeGo'), msg = codeBox.querySelector('#wCodeMsg');
    const sync = () => { const v = cleanCode(inp.value); if (inp.value !== v) inp.value = v; digs.forEach((d, i) => { d.textContent = v[i] || ''; d.classList.toggle('on', !!v[i]); d.classList.toggle('cur', i === v.length); }); go.disabled = v.length !== 4; codeBox.querySelector('[data-k="go"]').disabled = v.length !== 4; };
    const submit = async () => {
      const v = cleanCode(inp.value); if (v.length !== 4 || go.dataset.busy) return;
      go.dataset.busy = '1'; msg.textContent = 'Looking for room ' + v + '…'; msg.classList.remove('warn');
      const used = await fetchCodesInUse(v); // v1.9.233: listens for this exact code (the presence list now actually arrives)
      delete go.dataset.busy;
      if (codeBox.classList.contains('hidden')) return;
      if (used && !used.has(v)) { msg.textContent = 'No friend room with code ' + v + ' is open right now. Check the code with your friend.'; msg.classList.add('warn'); return; }
      closeCode(); joinRoom(roomOfCode(v), await friendTitle(), ui, { friendCode: v });
    };
    inp.addEventListener('input', sync);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    codeBox.querySelector('#wCodeDigits').onclick = () => inp.focus();
    codeBox.querySelector('#wPad').addEventListener('click', e => { const k = e.target.closest('button[data-k]'); if (!k) return; const key = k.dataset.k; if (key === 'go') { submit(); return; } let v = cleanCode(inp.value); v = key === 'del' ? v.slice(0, -1) : (v + key).slice(0, 4); inp.value = v; msg.textContent = ''; msg.classList.remove('warn'); sync(); });
    codeBox.querySelector('#wCodeCancel').onclick = closeCode; go.onclick = submit;
    sync(); if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => inp.focus(), 50);
  };
  q('#btnPractice').onclick = async () => {
    const pick = await pickMode({ title: 'Practice Alone', practice: true }); if (!pick) return;
    const PR = await profiles(); if (!PR.hasProfile()) { ui.hide(); const made = await openProfileScreen('auto'); if (!made) { $('#title').classList.remove('hidden'); ui.open('games'); return; } ui.show(); }
    const picked = await chooseLook(); if (!picked) return;
    const p = PR.getProfile(); ui.hide(); $('#title').classList.add('hidden');
    const jt = window.__mpJoining = Date.now(); /* v1.9.230: no update reloads while practice loads */
    try { const tw = await import('./town/town.js'); await tw.enterTown({ look: Object.assign({}, picked.look, { name: (picked.look && picked.look.name) || (p && p.name) || 'Survivor' }), solo: true, room: pick.mission ? 'practice-' + pick.mission : 'town', mission: pick.mission, onExit: () => { $('#title').classList.remove('hidden'); ui.open('games'); } }); }
    catch (e) { if (reloadIfStale(e)) return; $('#title').classList.remove('hidden'); ui.open('games'); const s = q('#wGamesInfo'); if (s) { s.textContent = "Couldn't start practice. " + (e.message || 'Please try again.'); s.classList.add('warn'); } }
    finally { if (window.__mpJoining === jt) window.__mpJoining = 0; }
  };
  // AQG-144: rows + slim footer for the full-screen board
  function lbRow(r, o) {
    const nm = String(r.name || 'Survivor'); const tg = lobbyTag(r.ctag); const cn = tg ? (o.clans.get(tg) || '') : '';
    const sub = tg ? `<span class="lb2l2"><span class="ctag">[${esc(tg)}]</span>${cn ? ' ' + esc(cn) : ''}</span>` : '<span class="lb2l2 none">No clan</span>';
    return `<div class="wtr lb2r${r.me ? ' me' : ''}${r.rank <= 3 ? ' top' + r.rank : ''}" role="listitem"><span class="wrk">${lbRank(r.rank)}</span>${avatarHTML(nm, r.avatar, 'wav lb2pic')}<span class="wnm lb2who"><b>${esc(nm)}</b>${checkHTML(r.staff)}${r.me ? '<i class="lb2you">You</i>' : ''}${sub}</span>${lbLv(o.lv(r), o.full)}${o.score(r)}</div>`;
  }
  function lbFoot(parts, lv, name, avatar) {
    const meEl = q('#wMe'); if (!meEl) return;
    meEl.innerHTML = `${avatarHTML(name || 'You', avatar, 'wav lb2mepic')}<span class="lb2mel">${parts.map((t, i) => (i ? '<i>·</i>' : '') + t).join('')}</span>${lbLv(lv)}`;
  }
  function lbSub(t) { const sub = q('#wBoardSub'); if (sub) sub.textContent = t; }
  const who = n => n === 1 ? '1 survivor' : (fmtN(n) + ' survivors');
  async function loadBoard() {
    try { submitRank().catch(() => {}); } catch (e) { /* AQG-127 rank */ }
    const seq = ++lbSeq; const live = () => seq === lbSeq;
    if (lbTab === 'wave') boardMode = 'surv';
    const clansOn = lbTab === 'clans';
    try { ui._clans && ui._clans.setBoardKind && ui._clans.setBoardKind(clansOn ? 'clans' : 'players'); } catch (e) { /* clans */ }
    root.classList.toggle('allmodes', (lbTab === 'kills' || lbTab === 'hs') && boardMode === 'all');
    root.querySelectorAll('#wBoardTabs button[data-lt]').forEach(b => { const on = b.dataset.lt === lbTab; b.classList.toggle('sel', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); if (on && b.scrollIntoView) { try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* old webview */ } } });
    const modeRow = q('#wBoardMode'), csRow = q('#wBoardSort');
    if (modeRow) modeRow.classList.toggle('hidden', !(lbTab === 'kills' || lbTab === 'hs'));
    root.querySelectorAll('#wBoardMode button[data-mode]').forEach(b => b.classList.toggle('sel', b.dataset.mode === boardMode));
    if (csRow) csRow.classList.toggle('hidden', !clansOn);
    root.querySelectorAll('#wBoardSort button[data-cs]').forEach(b => b.classList.toggle('sel', b.dataset.cs === clanSort));
    const rowsEl = q('#wRows'), meEl = q('#wMe');
    rowsEl.classList.toggle('lb2clans', clansOn);
    if (!rowsEl.querySelector('.lb2r')) rowsEl.innerHTML = '<div class="wempty small">Loading…</div>'; else rowsEl.classList.add('lb2busy');
    const done = () => rowsEl.classList.remove('lb2busy');
    const fail = (what, e) => { if (!live()) return; done(); rowsEl.innerHTML = `<div class="wempty">Can't load the ${what}.<br><span class="small">${esc((e && e.message) || e)}</span><br><button id="wBoardRetry">Retry</button></div>`; meEl.innerHTML = ''; const rb = q('#wBoardRetry'); if (rb) rb.onclick = loadBoard; };
    if (clansOn) {
      try {
        let d = await clanBoard(clanSort === 'total' ? 'total' : 'weekly', 50); if (typeof d === 'string') d = JSON.parse(d); if (!live()) return; done();
        const rows = (d && d.rows) || []; const key = clanSort === 'total' ? 'total_points' : 'weekly_points';
        lbSub(`${fmtN((d && d.clans) || rows.length)} clans · kill +1 · supply drop +10 · night +15 · Brute +50 · weekly resets Monday`);
        rowsEl.innerHTML = rows.length ? rows.map(r => `<div class="wtr lb2r lb2clan${r.me ? ' mine' : ''}${r.rank <= 3 ? ' top' + r.rank : ''}" role="listitem" data-id="${esc(r.id)}"><span class="wrk">${lbRank(r.rank)}</span><span class="lb2pic lb2bw">${lbBanner(r.banner)}</span><span class="wnm lb2who"><b class="lb2cn">${esc(r.name)}</b>${r.me ? '<i class="lb2you">Your clan</i>' : ''}<span class="lb2l2"><span class="ctag">[${esc(r.tag)}]</span> ${fmtN(r.members)} member${(r.members | 0) === 1 ? '' : 's'}</span></span><span class="lb2lv off"></span>${lbScore(r[key], clanSort === 'total' ? 'All-time pts' : 'Weekly pts')}</div>`).join('') : '<div class="wempty">No clans yet.<br><span class="small">Create a clan and it will show up here.</span></div>';
        const m = d && d.me;
        meEl.innerHTML = m ? `<span class="lb2pic lb2bw">${lbBanner(m.banner)}</span><span class="lb2mel"><b>Your Clan #${m.rank | 0}</b><i>·</i><span class="ctag">[${esc(m.tag)}]</span> ${esc(m.name)}<i>·</i>${fmtN(m.weekly_points)} weekly<i>·</i>${fmtN(m.total_points)} all-time</span>` : '<span class="lb2mel dim">Join or create a clan to earn clan points in Quiet Falls.</span>';
      } catch (e) { fail('clan board', e); }
      return;
    }
    try {
      const myName = async () => { try { return (prof || await profile()).name || ''; } catch (e) { return ''; } };
      if (lbTab === 'level') {
        const [RK, d, life, clans, nm] = await Promise.all([boardRanks(), topPlayers('wave').catch(() => ({ rows: [] })), topLife('kills').catch(() => ({ rows: [] })), clanNameMap(), myName()]);
        if (!live()) return; done();
        const info = new Map(); for (const r of [...(life.rows || []), ...(d.rows || [])]) info.set(r.name, Object.assign(info.get(r.name) || {}, r));
        const meName = (d.me && d.me.name) || (life.me && life.me.name) || ([...info.values()].find(r => r.me) || {}).name || nm;
        const list = [...RK.entries()].map(([name, lv]) => Object.assign({}, info.get(name) || {}, { name, lv }));
        if (meName && myLv()) { let m = list.find(x => x.name === meName); if (!m) { m = Object.assign({}, info.get(meName) || {}, { name: meName, lv: 0 }); list.push(m); } m.lv = Math.max(netLv(m.lv), myLv()); m.me = true; }
        list.forEach(r => { if (r.name !== meName) r.me = false; });
        list.sort((a, b) => b.lv - a.lv || (b.total_kills | 0) - (a.total_kills | 0) || String(a.name).localeCompare(String(b.name)));
        list.forEach((r, i) => { r.rank = i + 1; });
        const rows = list.slice(0, 100);
        lbSub(`${who(list.length)} · career level from every mode`);
        rowsEl.innerHTML = rows.length ? rows.map(r => lbRow(r, { clans, lv: x => x.lv, full: true, score: x => lbScore(x.lv, 'Level') })).join('') : '<div class="wempty">No levels yet.<br><span class="small">Earn career XP in any mode to show up here.</span></div>';
        const m = list.find(r => r.me);
        lbFoot(m ? [`<b>Your Rank #${m.rank}</b>`, `Level ${m.lv}`, esc(tierOf(m.lv).name)] : [`<b>Not ranked yet</b>`, 'Earn career XP in any mode'], m ? m.lv : myLv(), meName, m && m.avatar);
        return;
      }
      const all = boardMode === 'all' && lbTab !== 'wave';
      const [d, RK, clans, nm] = await Promise.all([all ? topLife(sort === 'hs' ? 'hs' : 'kills') : topPlayers(sort), boardRanks(), clanNameMap(), myName()]);
      if (!live()) return; done();
      const rows = d.rows || []; const lvOf = r => r.me ? Math.max(myLv(), netLv(RK.get(r.name))) : RK.get(r.name);
      const n = (d.players | 0) || rows.length;
      const score = lbTab === 'wave' ? (r => lbScore(r.best_wave, 'Wave')) : lbTab === 'hs' ? (r => lbScore(r.total_hs, 'Headshots')) : (r => lbScore(r.total_kills, 'Kills'));
      lbSub(n ? (lbTab === 'wave' ? `${who(n)} · Survival only · no top wave` : all ? `${who(n)} · every mode: Survival, story, free roam, hordes, co-op` : `${who(n)} · Survival runs`) : (lbTab === 'wave' ? 'Survival only · scores post when a run ends' : 'Scores post as you play'));
      rowsEl.innerHTML = rows.length ? rows.map(r => lbRow(r, { clans, lv: lvOf, score })).join('') : `<div class="wempty">No scores yet.<br><span class="small">${all ? 'Kills you make in any mode will show up here.' : 'Finish a Survival run to be the first on the board.'}</span></div>`;
      const m = d.me || rows.find(r => r.me); const lv = Math.max(myLv(), m ? netLv(RK.get(m.name)) : 0);
      const parts = m ? [`<b>Your Rank #${m.rank | 0}</b>`].concat(all ? [] : [`Wave ${fmtN(m.best_wave)}`], [`${fmtN(m.total_kills)} Kills`, `${fmtN(m.total_hs)} Headshots`]) : [`<b>Not ranked yet</b>`, all ? 'Kills from any mode count' : 'Play Survival to get on the board'];
      lbFoot(parts, lv, (m && m.name) || nm, m && m.avatar);
    } catch (e) { fail('leaderboard', e); }
  }
  installHook(ui);
  ui._clans = attachClans(root, {
    esc, avatarHTML,
    flash: (msg) => flash(msg),
    requireSignIn: () => google(q('#wGoogle') || q('#wProf')),
    profile: () => profile(),
    onBoardKind: kind => { lbTab = kind === 'clans' ? 'clans' : (lbTab === 'clans' ? 'wave' : lbTab); loadBoard(); },
    onClanPoints: () => { try { if (tab === 'board' && !root.classList.contains('hidden') && ui._clans && ui._clans.boardKind() === 'clans') loadBoard(); } catch (e) { /* board */ } }, // Keem t1064u: live update when clan points land
  });
  ui._staff = attachStaff(root, { flash: (msg) => flash(msg) });
  window.addEventListener('atq:profile-photo', () => { if (!root.classList.contains('hidden')) refreshProf(); }); // AQG-121
  // AQG-123: Friends & Invites (Call of Duty-style). The tab is inserted before Staff; its click goes through setTab like the others.
  ui._friends = attachFriends(root, {
    avatarHTML,
    flash: (msg) => flash(msg),
    requireSignIn: () => google(q('#wGoogle') || q('#wProf')),
    onClanChange: () => { try { ui._clans && ui._clans.reload(true); } catch (e) { /* ignore */ } },
  });
  { const fb = q('#wTabs [data-t="friends"]'); if (fb) fb.onclick = () => setTab('friends'); }
  ui.friendsTo = sub => { setTab('friends'); if (sub && ui._friends) ui._friends.show(sub); };
  // AQG-130: tap any player (lobby host, leaderboard, clan roster, friends, World Chat) -> Player Profile; Game Invite cards join here
  attachPlayerCards(root, {
    self: () => profile(),
    newCode: async () => { try { return (await newRoomCode()).code; } catch (e) { return String(Math.floor(Math.random() * 10000)).padStart(4, '0'); } },
    joinCode: async code => joinRoom(roomOfCode(code), await friendTitle(), ui, { friendCode: code }),
    joinRoom: (room, title) => joinRoom(room, title || 'Quiet Falls', ui),
    friendTitle,
  });
  return ui;
}

function installHook(ui) {
  if (typeof window === 'undefined' || !isLocal()) return;
  window.__atqWorld = Object.assign(window.__atqWorld || {}, {
    openOnline, joinRoom, topPlayers, topLife, isTestRoom, ui,
    joinTestRoom: (room, title, mission, extra = {}) => { if (!UI) UI = buildUI(); return joinRoom(room, title || 'Test game', UI, Object.assign({ test: true, mission: mission || null }, extra)); },
  });
}

// v1.9.187: the town keeps 'atq.mp.live' fresh while you are in an online game and clears it on a normal exit. If it is still there (and recent) at the
// next launch, the phone closed the page mid-game (out of memory / too hot). Say so plainly and offer a one-tap rejoin of the same room.
function offerMpRejoin() {
  let mk = null; try { mk = JSON.parse(LS.getItem('atq.mp.live') || 'null'); LS.removeItem('atq.mp.live'); } catch (e) { mk = null; }
  try { if (mk && mk.room && !isTestRoom(mk.room) && Date.now() - (mk.t || 0) < 30 * 60e3) noteMpCrash('live'); } catch (e) { /* v1.9.230: next join runs in low-memory mode */ }
  if (!mk || !mk.room || isTestRoom(mk.room) || !(Date.now() - (mk.t || 0) < 4 * 60e3)) return;
  let n = 0; const iv = setInterval(() => {
    const ti = $('#title'); if (++n > 120) { clearInterval(iv); return; } if (!ti || ti.classList.contains('hidden')) return; clearInterval(iv);
    const el = document.createElement('div'); el.id = 'mpRejoin';
    el.style.cssText = 'position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55)';
    el.innerHTML = '<div style="background:#14181f;color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:16px 18px;max-width:min(420px,88vw);font:14px/1.4 system-ui,sans-serif;text-align:center"><b style="font-size:16px">Your multiplayer game was closed</b><p style="margin:8px 0 12px;opacity:.85">Your phone closed the game in the middle of a session (usually low memory or the phone getting too hot). You were not kicked by another player.</p><div style="display:flex;gap:10px;justify-content:center"><button type="button" data-a="go" class="primary">Rejoin game</button><button type="button" data-a="no">Not now</button></div></div>';
    el.addEventListener('click', ev => { const a = ev.target && ev.target.dataset && ev.target.dataset.a; if (!a) return; el.remove(); if (a === 'go') { const ui = openOnline('games'); if (ui) joinRoom(mk.room, null, ui, { mission: mk.mission || null }); } });
    document.body.appendChild(el);
  }, 500);
}

// Called once at boot: Android sign-in return + reopen the Online screen after a Google redirect.
export function bootOnline() {
  if (!onlineAllowed()) return;
  watchTitle();
  installNativeAuth(() => { try { LS.removeItem('atq.online.resume'); } catch (e) { /* ignore */ } if (UI) UI.show(); else if (!$('#title').classList.contains('hidden')) openOnline(); }).catch(() => {});
  try { offerMpRejoin(); } catch (e) { /* ignore */ }
  try { const t = +LS.getItem('atq.online.resume'); if (t) { LS.removeItem('atq.online.resume'); if (Date.now() - t < 10 * 60e3) { let n = 0; const iv = setInterval(() => { const ti = $('#title'); if (++n > 120) clearInterval(iv); if (ti && !ti.classList.contains('hidden')) { clearInterval(iv); openOnline(); } }, 500); } } } catch (e) { /* ignore */ }
}

// localhost-only hook so smokes can join a private test room that is never listed in the public lobby
if (typeof window !== 'undefined') installHook(null);
