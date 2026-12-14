// AQG-122b Friendly reminders (Lone Keem Studios): daily reward / daily challenges, "streak about to break", "a seasonal event started".
// Public API (anyone can call):  scheduleReminder(kind, when, opts?)  ->  Promise<boolean>
//   kind: 'daily' | 'streak' | 'season'       when: Date | ms timestamp | ISO string        opts: { title, body, key, extra }
// - Android APK: @capacitor/local-notifications (same plugin as notify.js). Scheduled when the player leaves the game, cancelled when they come back.
// - Web: NO push servers. In-app reminders only: a top banner when the page is open (once per day per kind), and the Notification API
//   while the tab is open in the background. A missed web reminder is turned into a banner the next time the game opens. iOS web push is skipped on purpose.
// - Permission: asked politely with our own card ONLY after the first session (2nd launch, or ~6 minutes of play), never at first launch.
// - Settings: a "Streak & event reminders" switch (on by default; nothing is sent until the player allows notifications). The existing
//   "Daily Reward Reminders" switch in notify.js still controls the daily reminder.
import { onAppLeave, onAppReturn } from '../bgPause.js';
import { readPrefs as readNotifyPrefs, permState, requestPerm, showToast } from './notify.js';

export const REM_KEY = 'atq.reminders.v1';
export const KINDS = { daily: { id: 12210, ch: 'atq_daily_novib' }, streak: { id: 12211, ch: 'atq_events_novib' }, season: { id: 12212, ch: 'atq_events_novib' } };
export const DAILY_HOUR = 17;   // 5 PM local: daily reward + daily challenges
export const STREAK_HOUR = 20;  // 8 PM local: "your streak ends at midnight"
export const SEASON_HOUR = 10;  // 10 AM local on the day an event starts
export const FIRST_SESSION_MS = 6 * 60e3; // ~6 minutes of play counts as a finished first session
export const LEGACY_IDS = [12201, 12202, 12203]; // notify.js old 10 AM daily ids (cleared so nobody gets two)

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };
const TEST = { now: null, last: [], menu: null };
const nowMs = () => (TEST.now != null ? TEST.now : Date.now());
const ICON = ((import.meta.env && import.meta.env.BASE_URL) || '/') + 'icon-192.png';

// ---------- saved state ----------
function readState() {
  const d = { on: true, sessions: 0, playMs: 0, asked: 0, askedAt: 0, answered: false, shown: {}, pending: [] };
  try { const o = JSON.parse(LSo().getItem(REM_KEY) || 'null'); if (o && typeof o === 'object') Object.assign(d, o); } catch (e) { /* defaults */ }
  if (!d.shown || typeof d.shown !== 'object') d.shown = {}; if (!Array.isArray(d.pending)) d.pending = [];
  return d;
}
let S = readState();
function save() { try { LSo().setItem(REM_KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }
export const remindersOn = () => S.on !== false;
export function setRemindersOn(v) { S.on = !!v; save(); if (!S.on) { cancelReminder('streak').catch(() => {}); cancelReminder('season').catch(() => {}); } }
const pad = n => String(n).padStart(2, '0');
const dayStr = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

// ---------- friendly wording ----------
export const COPY = {
  daily: ['Your daily reward is ready', 'Today\u2019s challenges and login reward are waiting in Quiet Falls. Come grab them!'],
  streak: n => ['Your ' + n + '-day streak ends tonight', 'Claim today\u2019s reward before midnight to keep your streak alive.'],
  season: name => [(name || 'A new event') + ' has started!', 'Limited-time rewards, new stages and fun stuff are live. Jump in!'],
};

// ---------- time helpers (pure, exported for tests) ----------
export function toMs(when) { const t = when instanceof Date ? +when : typeof when === 'number' ? when : Date.parse(String(when)); return Number.isFinite(t) ? t : NaN; }
export function atHour(now, dayOff, hour) { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOff, hour, 0, 0, 0).getTime(); }
/** Seasonal calendar. Month is 1-12. Replace with real event data any time: setSeasonSource(() => [{ name, start: ms }]) */
export const SEASONS = [
  { name: 'Winter Holiday Event', m: 12, d: 1 }, { name: 'Spring Bloom Event', m: 3, d: 20 },
  { name: 'Summer Heat Event', m: 6, d: 21 }, { name: 'Halloween Nights', m: 10, d: 15 },
];
let seasonSource = null;
/** Let the seasonal-events feature supply real events: fn(now) -> [{ name, start (ms) }] */
export function setSeasonSource(fn) { seasonSource = typeof fn === 'function' ? fn : null; }
export function seasonEvents(now) {
  if (seasonSource) { try { const l = seasonSource(now); if (Array.isArray(l)) return l.map(e => ({ name: e.name, start: toMs(e.start) })).filter(e => Number.isFinite(e.start)); } catch (e) { /* fall back */ } }
  const y = new Date(now).getFullYear(), out = [];
  for (const s of SEASONS) for (const yy of [y - 1, y, y + 1]) out.push({ name: s.name, start: atHour(new Date(yy, s.m - 1, s.d, 12).getTime(), 0, SEASON_HOUR) });
  return out.sort((a, b) => a.start - b.start);
}
/** The next event that has not started yet (within 70 days), or null. */
export function nextSeason(now) { return seasonEvents(now).find(e => e.start > now + 60e3 && e.start < now + 70 * 86400e3) || null; }
/** A started event that is still inside its first 2 days (for the in-app banner). */
export function runningSeason(now) { const l = seasonEvents(now).filter(e => e.start <= now && now < e.start + 2 * 86400e3); return l.length ? l[l.length - 1] : null; }

/** Pure planner: what to schedule given the daily-login status. Exported for tests. */
export function planAll(stat, now, opts = {}) {
  const out = [], o = Object.assign({ daily: true, extras: true }, opts), min = now + 60e3;
  if (stat && stat.kind !== 'clock') {
    const ready = stat.kind === 'ready';
    if (o.daily) { let t = atHour(now, 0, DAILY_HOUR); if (!ready || t < min) t = atHour(now, ready ? 1 : 1, DAILY_HOUR); out.push({ kind: 'daily', at: t, title: COPY.daily[0], body: COPY.daily[1] }); }
    if (o.extras) {
      // streak: only worth a nudge when there is a streak to lose (2+ days). Ready today -> tonight at 8 PM; claimed today -> tomorrow 8 PM (that is the day it would break).
      const streak = stat.streak | 0, live = ready ? (streak >= 2 && !stat.broke) : streak >= 2;
      if (live) { let t = ready ? atHour(now, 0, STREAK_HOUR) : atHour(now, 1, STREAK_HOUR); if (t < min) t = atHour(now, 1, STREAK_HOUR); const n = ready ? streak : streak; out.push({ kind: 'streak', at: t, title: COPY.streak(n)[0], body: COPY.streak(n)[1], streak: n }); }
    }
  }
  if (o.extras) { const s = nextSeason(now); if (s) out.push({ kind: 'season', at: s.start, title: COPY.season(s.name)[0], body: COPY.season(s.name)[1], key: s.name }); }
  return out.filter(p => p.at > min);
}

// ---------- native plugin ----------
let LNp = null;
function LN() { if (!LNp) LNp = import('@capacitor/local-notifications').then(m => m.LocalNotifications).catch(e => { console.warn('[reminders] plugin missing', e); return null; }); return LNp; }
let chDone = false;
async function ensureChannels(L) {
  if (chDone || !L || !L.createChannel) return; chDone = true;
  try { await L.createChannel({ id: 'atq_events_novib', name: 'Streaks & events', description: 'Streak warnings and seasonal events', importance: 3, visibility: 1, vibration: false }); } catch (e) { /* older Android */ }
  try { await L.createChannel({ id: 'atq_daily_novib', name: 'Daily reward reminders', description: 'Come back to claim your daily reward', importance: 3, visibility: 1, vibration: false }); } catch (e) { /* older Android */ }
}

// ---------- scheduleReminder: the one function other code calls ----------
let webTimers = {};
/** Schedule (or replace) one friendly reminder. Returns true when it was scheduled. Never throws. */
export async function scheduleReminder(kind, when, opts = {}) {
  try {
    const K = KINDS[kind]; if (!K) return false;
    const at = toMs(when), now = nowMs(); if (!Number.isFinite(at) || at <= now + 5e3) return false;
    if (kind === 'daily' ? !readNotifyPrefs().daily : !remindersOn()) return false; // daily follows the old 'Daily Reward Reminders' switch; streak + season follow the new one
    const d = kind === 'daily' ? COPY.daily : kind === 'streak' ? COPY.streak(opts.streak || 2) : COPY.season(opts.key);
    const title = opts.title || d[0], body = opts.body || d[1];
    // remember it so a missed web reminder still shows as an in-app banner next launch
    S.pending = S.pending.filter(p => p.kind !== kind); S.pending.push({ kind, at, title, body }); save();
    TEST.last.push({ kind, at, title, body, via: isNative() ? 'native' : 'web' }); if (TEST.last.length > 20) TEST.last.shift();
    if ((await permState()) !== 'granted') return false; // in-app only (banner on next open)
    if (isNative()) {
      const L = await LN(); if (!L) return false; await ensureChannels(L);
      try { await L.cancel({ notifications: [{ id: K.id }] }); } catch (e) { /* none */ }
      await L.schedule({ notifications: [{ id: K.id, title, body, largeBody: body, channelId: K.ch, schedule: { at: new Date(at), allowWhileIdle: true }, extra: Object.assign({ kind: kind === 'season' ? 'season' : kind }, opts.extra || {}), autoCancel: true }] });
      return true;
    }
    clearTimeout(webTimers[kind]); const wait = at - now;
    if (wait < 2 ** 31 - 1) webTimers[kind] = setTimeout(() => { if (document.hidden) webNotify(kind, title, body); else inApp(kind, title, body); dropPending(kind); }, wait);
    return true;
  } catch (e) { console.warn('[reminders] schedule failed', e); return false; }
}
function dropPending(kind) { S.pending = S.pending.filter(p => p.kind !== kind); save(); }
export async function cancelReminder(kind) {
  const K = KINDS[kind]; if (!K) return; clearTimeout(webTimers[kind]); delete webTimers[kind]; dropPending(kind);
  if (isNative()) { const L = await LN(); if (L) { try { await L.cancel({ notifications: [{ id: K.id }] }); } catch (e) { /* none pending */ } } }
}
export async function cancelAll() {
  for (const k of Object.keys(KINDS)) { clearTimeout(webTimers[k]); } webTimers = {}; S.pending = []; save();
  if (isNative()) { const L = await LN(); if (L) { try { await L.cancel({ notifications: Object.values(KINDS).map(k => ({ id: k.id })).concat(LEGACY_IDS.map(id => ({ id }))) }); } catch (e) { /* none */ } } }
}
async function dailyStatus() { try { const m = await import('./loginDaily.js'); return m.loginStatus(); } catch (e) { return null; } }
/** Plan + schedule everything from the current game state. Called when the player leaves the game. Returns what was planned. */
export async function scheduleAll() {
  await cancelAll();
  const np = readNotifyPrefs(), plan = planAll(await dailyStatus(), nowMs(), { daily: np.daily, extras: remindersOn() });
  for (const p of plan) await scheduleReminder(p.kind, p.at, { title: p.title, body: p.body, key: p.key, streak: p.streak || 0 });
  return plan;
}

// ---------- web / in-app delivery ----------
function webNotify(kind, title, body) {
  try { if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return; const n = new Notification(title, { body, tag: 'atq-' + kind, icon: ICON, badge: ICON, vibrate: [] }); n.onclick = () => { try { window.focus(); } catch (e) { /* focus */ } n.close(); }; } catch (e) { /* no notifications */ }
}
function inApp(kind, title, body) { // one banner per kind per day
  const k = kind + ':' + dayStr(nowMs()); if (S.shown[k]) return false; S.shown[k] = nowMs();
  for (const key of Object.keys(S.shown)) if (nowMs() - S.shown[key] > 8 * 86400e3) delete S.shown[key]; save();
  showToast(title, body, { kind: kind === 'season' ? 'info' : 'daily' }); return true;
}
/** On launch: turn what is relevant right now into ONE in-app banner (missed web reminders, unclaimed reward, streak at risk, event running). */
export async function inAppCheck() {
  if (!remindersOn() && !readNotifyPrefs().daily) return null; const now = nowMs();
  const missed = S.pending.filter(p => p.at <= now && now - p.at < 36 * 3600e3).sort((a, b) => b.at - a.at)[0];
  S.pending = S.pending.filter(p => p.at > now); save();
  if (missed && inApp(missed.kind, missed.title, missed.body)) return missed.kind;
  const stat = await dailyStatus();
  if (stat && stat.kind === 'ready' && readNotifyPrefs().daily) {
    const n = stat.streak | 0, c = n >= 2 && !stat.broke ? COPY.streak(n) : COPY.daily;
    if (inApp(n >= 2 && !stat.broke ? 'streak' : 'daily', c[0].replace('ends tonight', 'is waiting'), c[1])) return 'daily';
  }
  const r = remindersOn() ? runningSeason(now) : null; if (r && inApp('season', COPY.season(r.name)[0], COPY.season(r.name)[1])) return 'season';
  return null;
}

// ---------- polite permission card (only after the first session) ----------
const CSS = `#remAsk{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom,0px));transform:translate(-50%,160%);z-index:2147482900;width:min(420px,88vw);box-sizing:border-box;padding:12px 14px;border-radius:16px;background:rgba(8,22,14,.96);border:1px solid #3ddc84;box-shadow:0 8px 26px rgba(0,0,0,.6);color:#eafff1;font:14px/1.3 system-ui,sans-serif;opacity:0;transition:transform .3s ease,opacity .3s ease}
#remAsk.on{transform:translate(-50%,0);opacity:1}#remAsk b{display:block;font-size:15px;margin-bottom:3px;color:#3ddc84}#remAsk p{margin:0 0 10px;opacity:.9;font-size:13px}
#remAsk .remBtns{display:flex;gap:8px;justify-content:flex-end}#remAsk button{min-height:36px;padding:6px 14px;border-radius:10px;font:600 13px system-ui;cursor:pointer;border:1px solid #3ddc84;background:transparent;color:#eafff1}#remAsk button.go{background:#3ddc84;color:#05200f}`;
let askEl = null;
const menuUp = () => { if (TEST.menu != null) return TEST.menu; const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden')); };
function firstSessionDone() { return S.sessions >= 2 || S.playMs >= FIRST_SESSION_MS; }
export function shouldAsk() { if (S.answered || !remindersOn()) return false; if (S.asked >= 2) return false; if (S.asked === 1 && S.sessions < (S.askedAtSession || 0) + 3) return false; return firstSessionDone(); }
function hideAsk() { if (askEl) { askEl.classList.remove('on'); const e = askEl; askEl = null; setTimeout(() => e.remove(), 400); } }
export async function maybeAsk() {
  if (askEl || !shouldAsk() || !menuUp()) return false;
  const p = await permState(); if (p === 'granted' || p === 'denied' || p === 'unsupported') { if (p !== 'prompt') { S.answered = true; save(); } return false; }
  askEl = document.createElement('div'); askEl.id = 'remAsk'; askEl.setAttribute('role', 'dialog');
  askEl.innerHTML = '<b>Want a friendly heads-up?</b><p>We can remind you when your daily reward is ready, when your streak is about to break, and when a new seasonal event starts. No spam.</p><div class="remBtns"><button type="button" id="remNo">Not now</button><button type="button" class="go" id="remYes">Yes, remind me</button></div>';
  document.body.appendChild(askEl); void askEl.offsetWidth; askEl.classList.add('on'); S.asked++; S.askedAtSession = S.sessions; S.askedAt = nowMs(); save();
  askEl.querySelector('#remNo').addEventListener('click', hideAsk);
  askEl.querySelector('#remYes').addEventListener('click', async () => { hideAsk(); const r = await requestPerm(); S.answered = r !== 'prompt'; save(); if (r === 'granted') showToast('Reminders on', 'You can switch them off any time in Settings.', { kind: 'info' }); });
  return true;
}

// ---------- Settings switch (called by notify.js after it builds its Settings box) ----------
export function mountToggle(box) {
  if (!box || box.querySelector('#sNtfRem')) return;
  const lab = document.createElement('label'); lab.className = 'chk'; lab.innerHTML = '<input type="checkbox" id="sNtfRem"> Streak &amp; Event Reminders';
  const anchor = box.querySelector('#sNtfSt'); box.insertBefore(lab, anchor || null);
  const cb = lab.querySelector('input'); cb.checked = remindersOn();
  cb.addEventListener('change', async () => { setRemindersOn(cb.checked); if (cb.checked && (await permState()) === 'prompt') await requestPerm(); });
}

// ---------- install ----------
export function installReminders() {
  if (window.__atqReminders) return;
  S = readState(); S.sessions++; save();
  const t0 = performance.now(); let counted = 0;
  const bank = () => { const dt = performance.now() - t0; S.playMs += Math.max(0, dt - counted); counted = dt; save(); };
  cancelAll().catch(() => {});
  onAppLeave(() => { bank(); scheduleAll().catch(() => {}); });
  onAppReturn(() => { cancelAll().catch(() => {}); });
  // checks on the menu: first the polite permission card (after the first session), then at most one in-app banner
  let tries = 0; const iv = setInterval(() => { tries++; if (menuUp()) { clearInterval(iv); setTimeout(async () => { try { bank(); if (!(await maybeAsk())) await inAppCheck(); } catch (e) { /* reminders are optional */ } }, 2500); } else if (tries > 90) clearInterval(iv); }, 2000);
  window.__atqReminders = { scheduleReminder, cancelReminder, cancelAll, scheduleAll, inAppCheck, maybeAsk, owns: () => true };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) Object.assign(window.__atqReminders, { plan: planAll, nextSeason, last: () => TEST.last.slice(), state: () => JSON.parse(JSON.stringify(S)), setNow: t => { TEST.now = t == null ? null : +t; }, forceMenu: v => { TEST.menu = v == null ? null : !!v; }, setSessions: n => { S.sessions = n; save(); }, resetState: () => { S = readState(); S.on = true; S.sessions = 0; S.playMs = 0; S.asked = 0; S.answered = false; S.shown = {}; S.pending = []; save(); }, setSeasonSource });
}
