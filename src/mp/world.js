// Worldwide lobby + leaderboard (Online tab). Backend: the existing Supabase project (free tier).
//  - Open games: Supabase Realtime *presence* on one global channel. Everyone inside a game tracks {room, name, avatar};
//    the list is built from who is present, so games vanish by themselves when the last player leaves (no table, no cleanup job).
//  - Joining a game = entering the existing multiplayer town (src/mp/town/town.js) with that room id (Realtime broadcast room).
//  - Leaderboard: public.lb_top / public.lb_submit (supabase/migrations/20261121_world_lobby_leaderboard.sql). Guests need no login.
import { sb, getUser, signInGoogle, signOut, googleEnabled, installNativeAuth } from './online.js';
import { onlineAllowed, showKidsOnlineBlock } from '../ui/gate.js';
import { profiles, openProfileScreen, syncOnSignIn, signedOut, onSyncStatus, watchTitle } from './cloud.js';
import { getActiveId, getPlayLook, getChar, KEEM_ID } from './chars.js';
import { pickMode, missionLabel, COOP_MAX } from './coop/picker.js';
import { attachClans } from './clanui.js';
import { attachStaff } from './modui.js';
import { attachFriends } from './friendsui.js';
import { myStatus, isStaffRole, formatBan, staffBadges } from './mod.js';
import { checkHTML, fillCheckSlots } from './badges.js';
import { refreshMine, myClanBrief } from './clans.js';
import { codeOfRoom, roomOfCode, cleanCode, newRoomCode, fetchCodesInUse, isLocalHost } from './roomcode.js';
import { attachPlayerCards } from './playerCard.js'; // AQG-130 tap-to-view Player Profile + invite cards
import { myLevel, myRank, badgeHTML, rankCardHTML, onRankChange } from '../ui/ranks.js'; // AQG-127 rank badges
import { netLv } from '../ui/rankCore.js';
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
const reloadIfStale = e => { if (!isModFail(e)) return false; try { return !!(window.__atqReloadStale && window.__atqReloadStale()); } catch (x) { return false; } };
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
  if (MOCK() && !opts.real) { const rows = MOCK_ROWS.map(([name, w, k, h], i) => ({ name, total_kills: k, total_hs: h, avatar: null, ctag: MOCK_TAGS[name] || '', me: name === 'Keem' })); const key = sort === 'hs' ? 'total_hs' : 'total_kills'; rows.sort((a, b) => b[key] - a[key]); rows.forEach((r, i) => r.rank = i + 1); return { rows, me: rows.find(r => r.me), players: rows.length }; }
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
const MOCK_ROWS = [['Nia_Rose', 34, 1611, 402], ['quietfalls', 29, 1380, 515], ['Keem', 27, 1204, 330], ['BigGus77', 22, 990, 120], ['DadMode', 19, 845, 201], ['Survivor4821', 14, 512, 98], ['RiversideRuth', 11, 402, 77], ['MrWalt', 8, 260, 31], ['zed_hunter', 6, 180, 44], ['LongNameSurvivor', 4, 96, 9]];
export async function topPlayers(sort = 'wave', opts = {}) {
  // Title menu and any real-score panel must pass { real: true } so localhost ?worldmock never paints fake names.
  if (MOCK() && !opts.real) { const rows = MOCK_ROWS.map(([name, w, k, h], i) => ({ name, best_wave: w, total_kills: k, total_hs: h, avatar: null, ctag: MOCK_TAGS[name] || '', me: name === 'Keem' })); const key = { wave: 'best_wave', kills: 'total_kills', hs: 'total_hs' }[sort]; rows.sort((a, b) => b[key] - a[key]); rows.forEach((r, i) => r.rank = i + 1); return { rows, me: rows.find(r => r.me), players: rows.length }; }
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
  if (MOCK()) return new Map(MOCK_ROWS.map(([name], i) => [name, [44, 31, 0, 22, 17, 12, 8, 5, 3, 1][i] || 1]));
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
  lob = { ch: c.channel('atq-world-lobby', { config: { presence: { key } } }), key, ready: false, rooms: [], viewers: 0, onChange: null, client: c };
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
    L.rooms = [...rooms.values()].sort((a, b) => b.players.length - a.players.length || a.at - b.at); L.people = people; L.roster = roster; L.onChange && L.onChange();
  });
  try {
    await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('lobby timed out')), 10000); L.ch.subscribe(s => { if (s === 'SUBSCRIBED') { clearTimeout(t); L.ready = true; res(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') { clearTimeout(t); rej(new Error(s)); } }); });
  } catch (e) { await dropLobby(); throw e; }
  L.ch.on('system', { event: 'close' }, () => { L.ready = false; });
  return L;
}
function lobbyTag(t) { return String(t || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5); }
const tagSpan = t => t ? `<span class="ctag">[${esc(t)}]</span> ` : '';
const MOCK_RK = { Nia_Rose: 44, Keem: 0, DadMode: 17, zed_hunter: 3, MrWalt: 5, BigGus77: 22, RiversideRuth: 8, LongNameSurvivor: 3, a: 1, b: 2, c: 1, d: 12, e: 31, f: 1, g: 250, h: 1 }; // localhost ?worldmock only
const mockRoster = () => { const out = []; for (const r of MOCK_ROOMS) r.players.forEach((n, i) => out.push({ name: n, rk: n === 'Keem' ? myLv() : (MOCK_RK[n] || 1), ctag: (r.ptags || [])[i] || '', room: r.room })); out.push({ name: 'WanderingWalt', rk: 1, ctag: '', room: '' }, { name: 'ApexHunter', rk: 1000, ctag: 'APX', room: '' }); return out; };
const MOCK_ROOMS = [{ room: 'w-a1', host: 'Nia_Rose', title: "Nia_Rose's game", players: ['Nia_Rose', 'Keem', 'DadMode', 'zed_hunter', 'MrWalt'], ptags: ['QFC', 'QFC', '', 'ZED', ''], prk: [44, 0, 17, 3, 5], ctag: 'QFC', avatar: null, rk: 44 }, { room: 'w-b2', host: 'BigGus77', title: "BigGus77's game", players: ['BigGus77', 'RiversideRuth'], ptags: ['GUS', ''], prk: [22, 8], ctag: 'GUS', avatar: null, rk: 22 }, { room: 'w-c3', host: 'LongNameSurvivor', title: "LongNameSurvivor's game", players: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], prk: [1, 2, 1, 12, 31, 1, 250, 1], avatar: null, rk: 3 }];

// ---------- joining: pick a saved character, then enter the town ----------
async function chooseLook(opts = {}) {
  if (opts.look) return { id: opts.charId || 'given', look: opts.look };
  const { pickCharacter } = await import('./charselect.js');
  return pickCharacter();
}
let FRM = null; // ./friendRooms.js once loaded
async function joinRoom(room, title, ui, opts = {}) {
  const test = !!(opts.test || isTestRoom(room));
  const PR = await profiles();
  const back = (msg) => { try { window.__atq && window.__atq.hideLoading && window.__atq.hideLoading(); } catch (e) { /* ignore */ } $('#title').classList.remove('hidden'); if (ui) { ui.open('games'); if (msg) { const s = document.querySelector('#wGamesInfo'); if (s) { s.textContent = msg; s.classList.add('warn'); } } } };
  try {
    if (!PR.hasProfile()) { const made = await openProfileScreen('auto'); if (!made) return; }
    const picked = await chooseLook(opts); if (!picked) return; // stay on the lobby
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
    if (!test && !codeOfRoom(room)) { // AQG-112: friend rooms are never listed in the public lobby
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
    await tw.enterTown({ look: playLook, room, local: test, mission: opts.mission || null, clan, onExit: () => { try { FRM && FRM.stopRoomBeat(); } catch (e) { /* ignore */ } try { L && L.ch.untrack(); } catch (e) { /* ignore */ } back(); } });
  } catch (e) { try { FRM && FRM.stopRoomBeat(); } catch (x) { /* ignore */ } if (reloadIfStale(e)) return; console.warn('[world] join failed:', e && e.message); back("Couldn't start the game. " + (e && e.message ? e.message : 'Please try again.')); }
}

// ---------- UI ----------
let UI = null;
/** 1-Tap Join Friend: drop straight into a friend's active Quiet Falls room (public lobby room or 4-digit friend room) through the normal join flow. */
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
      <div class="wseg wsort" id="wBoardKind"><button data-kind="players" class="sel">Players</button><button data-kind="clans">Clan Leaderboard</button></div>
      <div class="wseg wsort" id="wBoardMode"><button data-mode="surv" class="sel">Survival</button><button data-mode="all">All Modes</button></div>
      <div class="wseg wsort" id="wBoardSort"><button data-s="wave">Best Wave</button><button data-s="kills">Kills</button><button data-s="hs">Headshots</button><button data-cs="weekly" class="hidden">Weekly</button><button data-cs="total" class="hidden">All-Time</button></div>
      <div class="wme" id="wMe"></div>
      <div class="wtable" id="wRows"></div>
      <div class="wsub small" id="wBoardSub">Survival runs only · updates when a run ends</div>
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
  const q = s => root.querySelector(s); let tab = 'games', sort = 'wave', clanSort = 'weekly', boardMode = 'surv', prof = null, boardFrom = 'title', meObs = null;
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
  root.querySelectorAll('.wsort button[data-s]').forEach(b => b.onclick = () => { sort = b.dataset.s; loadBoard(); });
  root.querySelectorAll('#wBoardSort button[data-cs]').forEach(b => b.onclick = () => { clanSort = b.dataset.cs === 'total' ? 'total' : 'weekly'; loadBoard(); }); // Keem t1064u
  root.querySelectorAll('#wBoardMode button[data-mode]').forEach(b => b.onclick = () => {
    boardMode = b.dataset.mode === 'all' ? 'all' : 'surv';
    if (boardMode === 'all' && sort === 'wave') sort = 'kills';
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
  q('#btnQuickJoin').onclick = async () => { const open = rooms.filter(r => r.players.length < roomMax(r)); if (open.length) { const r = open[0]; joinRoom(r.room, r.title, ui, { mission: r.mission }); } else { const p = await profile(); joinRoom('w-' + Math.random().toString(36).slice(2, 8), (p.name || 'Survivor') + "'s game", ui, { created: true }); } };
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
      const used = await fetchCodesInUse();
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
    try { const tw = await import('./town/town.js'); await tw.enterTown({ look: Object.assign({}, picked.look, { name: (picked.look && picked.look.name) || (p && p.name) || 'Survivor' }), solo: true, room: pick.mission ? 'practice-' + pick.mission : 'town', mission: pick.mission, onExit: () => { $('#title').classList.remove('hidden'); ui.open('games'); } }); }
    catch (e) { if (reloadIfStale(e)) return; $('#title').classList.remove('hidden'); ui.open('games'); const s = q('#wGamesInfo'); if (s) { s.textContent = "Couldn't start practice. " + (e.message || 'Please try again.'); s.classList.add('warn'); } }
  };
  function pinMeRow(rowsEl) {
    if (meObs) { try { meObs.disconnect(); } catch (e) { /* ignore */ } meObs = null; }
    const old = rowsEl.querySelector('.wtr.mepin'); if (old) old.remove();
    const me = rowsEl.querySelector('.wtr.me'); if (!me) return;
    const pin = me.cloneNode(true);
    pin.classList.add('mepin'); pin.setAttribute('aria-hidden', 'true');
    rowsEl.appendChild(pin);
    if (typeof IntersectionObserver === 'undefined') return;
    meObs = new IntersectionObserver(ents => {
      pin.classList.toggle('show', ents.every(e => !e.isIntersecting));
    }, { root: rowsEl, threshold: 0.6 });
    meObs.observe(me);
  }
  function boardFoot(kind, n, empty) {
    const sub = q('#wBoardSub'); if (!sub) return;
    if (kind === 'clans') { sub.textContent = 'Clan points from real play: zombie kill +1 · supply drop +10 · night survived +15 · Brute kill +50 · Weekly resets Monday'; return; }
    const who = n === 1 ? '1 survivor on the board so far' : (n ? (n + ' survivors on the board' + (n < 20 ? ' so far' : '')) : '');
    if (kind === 'all') {
      if (empty) { sub.textContent = 'Kills from Survival, story, free roam, horde nights and co-op · updates as you play'; return; }
      sub.textContent = who + ' · All Modes counts kills from Survival, story, free roam, horde nights and co-op · updates as you play';
      return;
    }
    if (empty) { sub.textContent = 'Best Wave is Survival only · scores post when a Survival run ends'; return; }
    const what = sort === 'wave' ? 'Best Wave is Survival only' : 'Kills and headshots on this board are from Survival runs';
    sub.textContent = who + ' · ' + what + ' · updates when a Survival run ends';
  }
  async function loadBoard() {
    try { submitRank().catch(() => {}); } catch (e) { /* AQG-127 rank */ }
    const clansOn = !!(ui._clans && ui._clans.boardKind() === 'clans');
    if (clansOn) boardMode = 'surv';
    root.classList.toggle('allmodes', !clansOn && boardMode === 'all');
    root.querySelectorAll('#wBoardMode button[data-mode]').forEach(b => b.classList.toggle('sel', b.dataset.mode === boardMode));
    const waveBtn = q('#wBoardSort button[data-s="wave"]');
    if (waveBtn) waveBtn.classList.toggle('hidden', boardMode === 'all');
    const sortRow = q('#wBoardSort'); if (sortRow) sortRow.classList.toggle('life', boardMode === 'all');
    const modeRow = q('#wBoardMode'); if (modeRow) modeRow.classList.toggle('hidden', clansOn);
    if (boardMode === 'all' && sort === 'wave') sort = 'kills';
    root.querySelectorAll('#wBoardSort button[data-s]').forEach(b => { b.classList.toggle('sel', b.dataset.s === sort); if (clansOn) b.classList.add('hidden'); else if (b.dataset.s !== 'wave') b.classList.remove('hidden'); });
    root.querySelectorAll('#wBoardSort button[data-cs]').forEach(b => { b.classList.toggle('hidden', !clansOn); b.classList.toggle('sel', b.dataset.cs === clanSort); });
    const rowsEl = q('#wRows'), meEl = q('#wMe'); rowsEl.innerHTML = '<div class="wempty small">Loading…</div>';
    if (meObs) { try { meObs.disconnect(); } catch (e) { /* ignore */ } meObs = null; }
    if (clansOn) {
      boardFoot('clans');
      try { await ui._clans.loadClanBoardInto(rowsEl, meEl, clanSort); pinMeRow(rowsEl); }
      catch (e) { rowsEl.innerHTML = `<div class="wempty">Can't load the clan board.<br><span class="small">${esc(e.message || e)}</span><br><button id="wBoardRetry">Retry</button></div>`; meEl.innerHTML = ''; const rb = q('#wBoardRetry'); if (rb) rb.onclick = loadBoard; }
      return;
    }
    try {
      if (boardMode === 'all') {
        const [d, RK] = await Promise.all([topLife(sort === 'hs' ? 'hs' : 'kills'), boardRanks()]); const rows = d.rows || []; const rkOf = r => badgeHTML(r.me ? myLv() : RK.get(r.name));
        const n = (d.players | 0) || rows.length;
        const head = `<div class="wtr wth life"><span class="wrk">#</span><span class="wnm">Player</span><span class="${sort !== 'hs' ? 'on' : ''}">Kills</span><span class="${sort === 'hs' ? 'on' : ''}">Head</span></div>`;
        rowsEl.innerHTML = rows.length ? head + rows.map(r => `<div class="wtr life${r.me ? ' me' : ''}"><span class="wrk">${r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span><span class="wnm">${avatarHTML(r.name, r.avatar, 'wav sm')}${rkOf(r)}${tagSpan(lobbyTag(r.ctag))}<b>${esc(r.name)}</b>${checkHTML(r.staff)}</span><span>${r.total_kills}</span><span>${r.total_hs}</span></div>`).join('') : '<div class="wempty">No all-modes scores yet.<br><span class="small">Kills you make in Survival, story, free roam, horde nights or co-op will show up here.</span></div>';
        const m = d.me; meEl.innerHTML = m ? `<div class="wstat"><b>#${m.rank}</b><span>Your rank</span></div><div class="wstat"><b>${m.total_kills}</b><span>All-mode kills</span></div><div class="wstat"><b>${m.total_hs}</b><span>Headshots</span></div>` : `<div class="wstat wide"><span>Kills from every mode show up here as you play.</span></div>`;
        boardFoot('all', n, !rows.length);
        pinMeRow(rowsEl);
        return;
      }
      const [d, RK] = await Promise.all([topPlayers(sort), boardRanks()]); const rows = d.rows || []; const rkOf = r => badgeHTML(r.me ? myLv() : RK.get(r.name));
      const n = (d.players | 0) || rows.length;
      const head = `<div class="wtr wth"><span class="wrk">#</span><span class="wnm">Player</span><span class="${sort === 'wave' ? 'on' : ''}">Wave</span><span class="${sort === 'kills' ? 'on' : ''}">Kills</span><span class="${sort === 'hs' ? 'on' : ''}">Head</span></div>`;
      rowsEl.innerHTML = rows.length ? head + rows.map(r => `<div class="wtr${r.me ? ' me' : ''}"><span class="wrk">${r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span><span class="wnm">${avatarHTML(r.name, r.avatar, 'wav sm')}${rkOf(r)}${tagSpan(lobbyTag(r.ctag))}<b>${esc(r.name)}</b>${checkHTML(r.staff)}</span><span>${r.best_wave}</span><span>${r.total_kills}</span><span>${r.total_hs}</span></div>`).join('') : '<div class="wempty">No scores yet.<br><span class="small">Finish a Survival run to be the first on the board. Story, free roam, and other modes do not post a Best Wave.</span></div>';
      const m = d.me; meEl.innerHTML = m ? `<div class="wstat"><b>#${m.rank}</b><span>Your rank</span></div><div class="wstat"><b>${m.best_wave}</b><span>Best wave</span></div><div class="wstat"><b>${m.total_kills}</b><span>Kills</span></div><div class="wstat"><b>${m.total_hs}</b><span>Headshots</span></div>` : `<div class="wstat wide"><span>Play Survival and your kills, best wave and headshots show up here.</span></div>`;
      boardFoot('players', n, !rows.length);
      pinMeRow(rowsEl);
    } catch (e) { rowsEl.innerHTML = `<div class="wempty">Can't load the leaderboard.<br><span class="small">${esc(e.message || e)}</span><br><button id="wBoardRetry">Retry</button></div>`; meEl.innerHTML = ''; const rb = q('#wBoardRetry'); if (rb) rb.onclick = loadBoard; }
  }
  installHook(ui);
  ui._clans = attachClans(root, {
    esc, avatarHTML,
    flash: (msg) => flash(msg),
    requireSignIn: () => google(q('#wGoogle') || q('#wProf')),
    profile: () => profile(),
    onBoardKind: kind => { loadBoard(); },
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
