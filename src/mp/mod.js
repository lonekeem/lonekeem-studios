// Staff (admin / moderator) API. Every write goes through a server RPC; the client never trusts a local role flag.
import { sb, getUser, getRole } from './online.js';
import { chatSeverity, AUTOKICK_NOTICE } from './filter.js';
export { chatSeverity, AUTOKICK_NOTICE };

const FAKE = () => (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) ? window.__MP_FAKE_AUTH : null;

export const isStaffRole = r => r === 'admin' || r === 'moderator';

export function friendlyModError(e) {
  const m = (e && e.message) || String(e || '');
  if (/sign in first/i.test(m)) return 'Sign in with Google first.';
  if (/banned/i.test(m)) return 'This account is banned from online play.';
  if (/muted/i.test(m)) return 'You are muted and cannot chat right now.';
  if (/staff only|admin only|permission|cannot moderate|cannot change your own|cannot %|cannot ban yourself|cannot mute yourself|cannot kick yourself/i.test(m)) return 'You do not have permission to do that.';
  if (/language/i.test(m)) return 'That message is not allowed.';
  if (/already reported/i.test(m)) return 'You already reported this.';
  if (/too fast/i.test(m)) return 'Slow down a little.';
  if (/empty/i.test(m)) return 'Type a message first.';
  if (/no player|no message|no report|no clan/i.test(m)) return 'Could not find that.';
  if (/own account|own banner/i.test(m)) return 'You cannot report yourself.';
  return m.replace(/^rejected:\s*/i, '').slice(0, 160) || 'Something went wrong.';
}

async function call(name, args = {}) {
  const c = await sb();
  const { data, error } = await c.schema('public').rpc(name, args);
  if (error) {
    const err = new Error(error.message || name + ' failed');
    err.code = error.code;
    throw err;
  }
  return data;
}

export async function myStatus() {
  const f = FAKE();
  if (f) {
    if (!f.email) return { signed_in: false, role: null };
    return {
      signed_in: true, user_id: f.id || 'fake-user', role: f.role || 'player',
      banned: !!f.banned, ban_reason: f.ban_reason || null, ban_ends: f.ban_ends || null,
      muted: !!f.muted, mute_reason: f.mute_reason || null, mute_ends: f.mute_ends || null,
      kicked: !!f.kicked, kick_reason: f.kick_reason || null, kick_room: f.kick_room || null, kick_ends: null,
    };
  }
  try {
    const u = await getUser();
    if (!u) return { signed_in: false, role: null };
    return await call('mp_my_status');
  } catch (e) {
    const r = await getRole().catch(() => null);
    return { signed_in: !!r, role: r, error: e.message };
  }
}

export async function staffBadges(ids) {
  const list = (ids || []).filter(Boolean);
  const f = FAKE();
  if (f && f.badges) return f.badges;
  if (!list.length) return [];
  try { return (await call('mp_staff_badges', { p_ids: list })) || []; } catch (e) { return []; }
}

export const searchPlayers = (q, limit = 20) => call('mp_admin_search', { p_q: q, p_limit: limit });
export const listStaff = () => call('mp_admin_list_staff');
export async function setRole(user, role) {
  const f = FAKE();
  if (f && f.preview) {
    if (f.role !== 'admin') throw new Error('rejected: admin only');
    const pv = f.preview; const all = [...((pv.roster && pv.roster.rows) || []), ...(pv.players || []), ...(pv.staff || [])];
    const hit = all.filter(x => (x.user_id || x.id) === user); if (!hit.length) throw new Error('rejected: no player');
    if (hit.some(x => x.role === 'admin')) throw new Error('rejected: cannot moderate the admin');
    hit.forEach(x => { x.role = role; });
    const nm = hit[0].name; pv.staff = (pv.staff || []).filter(x => x.user_id !== user); if (role === 'moderator') pv.staff.push({ user_id: user, name: nm, role });
    return { user_id: user, name: nm, role };
  }
  return call('mp_admin_set_role', { p_user: user, p_role: role });
}
// AQG-119 admin Players & Testers roster (server checks the caller is the admin on every call)
export async function adminRoster() {
  const f = FAKE();
  if (f && f.preview && f.preview.roster) return JSON.parse(JSON.stringify(f.preview.roster));
  return call('atq_admin_roster');
}
export async function setTester(id, on) {
  const f = FAKE();
  if (f && f.preview && f.preview.roster) {
    const r = f.preview.roster.rows.find(x => x.id === id); if (!r) throw new Error('rejected: no player');
    r.tester_flag = on; r.is_tester = on == null ? !!r.auto_tester : !!on;
    const rows = f.preview.roster.rows; f.preview.roster.summary.testers = rows.filter(x => x.is_tester).length; f.preview.roster.summary.regular = rows.length - f.preview.roster.summary.testers;
    return { id, is_tester: r.is_tester, tester_flag: r.tester_flag, auto_tester: r.auto_tester };
  }
  return call('atq_admin_set_tester', { p_id: id, p_tester: on });
}
export const auditLog = (limit = 80) => call('mp_mod_audit', { p_limit: limit });
export const mutePlayer = (user, minutes, reason = '') => call('mp_mod_mute', { p_user: user, p_minutes: minutes, p_reason: reason });
export const unmutePlayer = (user) => call('mp_mod_unmute', { p_user: user });
export const banPlayer = (user, minutes, reason = '') => call('mp_mod_ban', { p_user: user, p_minutes: minutes, p_reason: reason });
export const unbanPlayer = (user) => call('mp_mod_unban', { p_user: user });
export const kickPlayer = (user, room = null, reason = '') => call('mp_mod_kick', { p_user: user, p_room: room, p_reason: reason });
export const resetName = (user) => call('mp_mod_reset_name', { p_user: user });
export const resetClanBanner = (id) => call('mp_mod_reset_clan_banner', { p_id: id });
export const resetClanName = (id) => call('mp_mod_reset_clan_name', { p_id: id });
export const listReports = (status = 'open', limit = 50) => call('mp_mod_reports', { p_status: status, p_limit: limit });
export async function resolveReport(id, status) {
  const f = FAKE();
  if (f && f.preview && f.preview.reports) { const r = f.preview.reports.find(x => x.id === id); if (r) r.status = status; return { ok: true, id, status }; }
  return call('mp_mod_resolve_report', { p_id: id, p_status: status });
}
export const deleteChat = (id) => call('mp_mod_delete_chat', { p_id: id });
export const sendChat = (room, text, name) => call('mp_chat_send', { p_room: room, p_text: text, p_name: name || null });
export const recentChat = (room, limit = 12) => call('mp_chat_recent', { p_room: room, p_limit: limit });
export const fileReport = (opts) => fileReportRaw(opts).then(d => { emitStaff({ t: 'report' }); return d; });
const fileReportRaw = (opts) => call('mp_report', {
  p_type: opts.type,
  p_reason: opts.reason || '',
  p_user: opts.user || null,
  p_chat: opts.chat || null,
  p_clan: opts.clan || null,
  p_detail: opts.detail || null,
});

// AQG-126 Auto-Mod: the same word lists run here (offline / guest chat) and on the server (atq_mp.chat_severity),
// which is the real gate when signed in: it blocks the line, files an Auto-Mod report and may auto-kick.
export function chatNotAllowed(text) { return !!chatSeverity(text); }

// Local preview (localhost + __MP_FAKE_AUTH.preview) mirrors the server: strike 1 = warn, severe or strike 2 = kick.
function fakeFlag(f, room, text, sev) {
  const pv = f.preview || (f.preview = {});
  pv.strikes = (pv.strikes | 0) + 1;
  const kicked = f.role !== 'admin' && f.role !== 'moderator' && (sev === 'severe' || pv.strikes >= 2);
  const id = 'am-' + Date.now().toString(36) + pv.strikes;
  (pv.reports || (pv.reports = [])).unshift({ id, type: 'chat', reason: sev === 'severe' ? 'Auto-Mod: severe language' : 'Auto-Mod: inappropriate language', detail: 'strike ' + pv.strikes, status: 'open', at: new Date().toISOString(), source: 'automod', automod: true, severity: sev, auto_kicked: kicked, room, flagged_text: String(text).slice(0, 80), reporter: 'Auto-Mod', target_user: f.id || 'fake-user', target_name: f.name || 'Survivor', target_role: f.role || 'player', target_chat: null, chat: null });
  if (kicked) { f.kicked = true; f.kick_reason = AUTOKICK_NOTICE; f.kick_room = room; }
  return { blocked: true, severity: sev, strikes: pv.strikes, kicked, report_id: id, notice: kicked ? AUTOKICK_NOTICE : 'That message is not allowed' };
}

// Send a chat line through Auto-Mod. Resolves to the stored row ({id,text,...}) or {blocked:true, kicked, notice}.
export async function sendChatChecked(room, text, name) {
  const sev = chatSeverity(text);
  const f = FAKE();
  if (f && f.preview) {
    if (sev) return fakeFlag(f, room, text, sev);
    return { id: 'fk-' + Date.now().toString(36), room, user_id: f.id || 'fake-user', name: name || 'Survivor', text, role: f.role === 'admin' || f.role === 'moderator' ? f.role : null };
  }
  let row;
  try { row = await sendChat(room, text, name); } catch (e) { if (sev) return { blocked: true, severity: sev, kicked: false, notice: 'That message is not allowed' }; throw e; }
  if (row && row.blocked) return row;
  if (sev) return { blocked: true, severity: sev, kicked: false, notice: 'That message is not allowed' }; // never broadcast what the client flags
  return row;
}
// Lines that never touch mp_chat_send (offline rooms) still get logged when signed in; the server re-checks the text.
export async function flagChat(room, text) {
  const sev = chatSeverity(text); if (!sev) return { blocked: false };
  const f = FAKE();
  if (f && f.preview) return fakeFlag(f, room, text, sev);
  try { const u = await getUser(); if (!u) return { blocked: true, severity: sev, kicked: false, notice: 'That message is not allowed' }; return await call('mp_chat_flag', { p_room: room, p_text: text }); }
  catch (e) { return { blocked: true, severity: sev, kicked: false, notice: 'That message is not allowed' }; }
}
// Open report count for the Staff badge / new-report banner (staff only; others get null).
export async function reportCount() {
  const f = FAKE();
  if (f && f.preview && f.preview.reports) {
    const open = f.preview.reports.filter(r => (r.status || 'open') === 'open');
    const last = open[0];
    return { open: open.length, automod: open.filter(r => r.automod).length, player: open.filter(r => !r.automod).length, latest_at: last && last.at, latest_id: last && last.id, latest_automod: !!(last && last.automod), latest_name: last && last.target_name };
  }
  try { return await call('mp_mod_report_count'); } catch (e) { return null; }
}

// Global staff broadcast (kick / chat delete). Clients still confirm kicks with mp_my_status.
let staffCh = null, staffClient = null, staffHandlers = new Set();
export async function listenStaff(fn) {
  if (fn) staffHandlers.add(fn);
  if (FAKE()) return () => staffHandlers.delete(fn);
  if (staffCh) return () => staffHandlers.delete(fn);
  try {
    staffClient = await sb();
    staffCh = staffClient.channel('atq-staff', { config: { broadcast: { self: true } } });
    staffCh.on('broadcast', { event: 'mod' }, ({ payload }) => { for (const h of staffHandlers) try { h(payload); } catch (e) { /* ignore */ } });
    await staffCh.subscribe();
  } catch (e) { staffCh = null; }
  return () => staffHandlers.delete(fn);
}
export async function emitStaff(payload) {
  if (FAKE()) { for (const h of staffHandlers) try { h(payload); } catch (e) { /* ignore */ } return; }
  try {
    if (!staffCh) await listenStaff();
    if (staffCh) await staffCh.send({ type: 'broadcast', event: 'mod', payload });
  } catch (e) { /* ignore */ }
}

export function formatBan(st) {
  if (!st || !st.banned) return '';
  if (!st.ban_ends) return 'permanently banned' + (st.ban_reason ? ' (' + st.ban_reason + ')' : '');
  try { return 'banned until ' + new Date(st.ban_ends).toLocaleString() + (st.ban_reason ? ' (' + st.ban_reason + ')' : ''); }
  catch (e) { return 'banned'; }
}
