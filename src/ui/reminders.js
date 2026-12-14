// AQG-122b Friendly reminders (Lone Keem Studios): daily reward / daily challenges, "streak about to break", "a seasonal event started".
// Public API (anyone can call):  scheduleReminder(kind, when, opts?)  ->  Promise<boolean>
//   kind: 'daily' | 'streak' | 'season'       when: Date | ms timestamp | ISO string
//   opts: { title, body, key, extra, streak, start }
// - Android APK: @capacitor/local-notifications on the no-vibration channels (atq_daily_novib / atq_events_novib).
//   Scheduled when the player leaves, cancelled when they come back. No push server.
// - Web: NO push servers. The in-app banner is the reminder. The Notification API is used only while the tab
//   is open in the background AND permission was granted. iOS web push is skipped on purpose (banner only).
// - A missed web reminder (its time passed while the tab was closed) is kept and shown as a banner next open.
//   Coming back must NOT wipe those. Ongoing seasonal events (already started) are still planned.
// - Permission: our own card ONLY after the first session (2nd launch, or ~6 minutes of play), never at first launch.
// - Settings: "Streak & Event Reminders" (on by default; nothing is sent until the player allows notifications).
//   The "Daily Reward Reminders" switch in notify.js still controls the daily reminder.
import { onAppLeave, onAppReturn } from '../bgPause.js';
import { readPrefs as readNotifyPrefs, permState, requestPerm, showToast } from './notify.js';

export const REM_KEY = 'atq.reminders.v1';
export const KINDS = { daily: { id: 12210, ch: 'atq_daily_novib' }, streak: { id: 12211, ch: 'atq_events_novib' }, season: { id: 12212, ch: 'atq_events_novib' } };
export const DAILY_HOUR = 17;   // 5 PM local: daily reward + daily challenges
export const STREAK_HOUR = 20;  // 8 PM local: "your streak ends at midnight"
export const SEASON_HOUR = 10;  // 10 AM local on the day an event starts (or the next morning if it is already on)
export const SEASON_DAYS = 21;  // how long a seasonal event stays "on" after its start
export const FIRST_SESSION_MS = 6 * 60e3; // ~6 minutes of play counts as a finished first session
export const LEGACY_IDS = [12201, 12202, 12203]; // notify.js old 10 AM daily ids (cleared so nobody gets two)
const MISS_MS = 36 * 3600e3; // a missed reminder can still become a banner for a day and a half

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };
/** iPhone / iPad browsers do not get web push. Reminders stay inside the game. */
export function iosWeb() {
  if (isNative()) return false;
  try {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) return true;
  } catch (e) { /* not iOS */ }
  return false;
}
const TEST = { now: null, last: [], menu: null };
const nowMs = () => (TEST.now != null ? TEST.now : Date.now());
const ICON = ((import.meta.env && import.meta.env.BASE_URL) || '/') + 'icon-192.png';

// ---------- saved state ----------
function freshState() {
  return { on: true, sessions: 0, playMs: 0, asked: 0, askedAt: 0, askedAtSession: 0, answered: false, shown: {}, pending: [] };
}
function readState() {
  const d = freshState();
  try { const o = JSON.parse(LSo().getItem(REM_KEY) || 'null'); if (o && typeof o === 'object') Object.assign(d, o); } catch (e) { /* defaults */ }
  if (!d.shown || typeof d.shown !== 'object') d.shown = {};
  if (!Array.isArray(d.pending)) d.pending = [];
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
  dailyLogin: ['Your daily reward is ready', 'Today\u2019s login reward is waiting in Quiet Falls. Come grab it!'],
  dailyChallenges: ['Daily challenges are waiting', 'Today\u2019s three challenges are still open in Quiet Falls.'],
  streak: n => ['Your ' + n + '-day streak ends tonight', 'Claim today\u2019s reward before midnight to keep your streak alive.'],
  season: name => [(name || 'A new event') + ' has started!', 'Limited-time rewards, new stages and fun stuff are live. Jump in!'],
};

// ---------- time helpers (pure, exported for tests) ----------
export function toMs(when) { const t = when instanceof Date ? +when : typeof when === 'number' ? when : Date.parse(String(when)); return Number.isFinite(t) ? t : NaN; }
export function atHour(now, dayOff, hour) { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOff, hour, 0, 0, 0).getTime(); }
/** Seasonal calendar. Month is 1-12. Each event stays on for SEASON_DAYS. Replace with real data: setSeasonSource(() => [{ name, start, end? }]) */
export const SEASONS = [
  { name: 'Winter Holiday Event', m: 12, d: 1 }, { name: 'Spring Bloom Event', m: 3, d: 20 },
  { name: 'Summer Heat Event', m: 6, d: 21 }, { name: 'Halloween Nights', m: 10, d: 15 },
];
let seasonSource = null;
/** Let the seasonal-events feature supply real events: fn(now) -> [{ name, start (ms), end? (ms) }] */
export function setSeasonSource(fn) { seasonSource = typeof fn === 'function' ? fn : null; }
function withEnd(name, start, end) {
  return { name, start, end: Number.isFinite(end) ? end : start + SEASON_DAYS * 86400e3 };
}
export function seasonEvents(now) {
  if (seasonSource) {
    try {
      const l = seasonSource(now);
      if (Array.isArray(l)) {
        return l.map(e => withEnd(e.name, toMs(e.start), toMs(e.end))).filter(e => Number.isFinite(e.start)).sort((a, b) => a.start - b.start);
      }
    } catch (e) { /* fall back */ }
  }
  const y = new Date(now).getFullYear(), out = [];
  for (const s of SEASONS) for (const yy of [y - 1, y, y + 1]) {
    const start = atHour(new Date(yy, s.m - 1, s.d, 12).getTime(), 0, SEASON_HOUR);
    out.push(withEnd(s.name, start));
  }
  return out.sort((a, b) => a.start - b.start);
}
/** The next event that has not started yet (within 70 days), or null. */
export function nextSeason(now) { return seasonEvents(now).find(e => e.start > now + 60e3 && e.start < now + 70 * 86400e3) || null; }
/** An event that has already started and has not ended yet. */
export function runningSeason(now) {
  const l = seasonEvents(now).filter(e => e.start <= now && now < e.end);
  return l.length ? l[l.length - 1] : null;
}
function seasonMark(name, start) {
  const y = start ? new Date(start).getFullYear() : new Date(nowMs()).getFullYear();
  return 'season-event:' + (name || 'event') + ':' + y;
}
function toldSeason(name, start) { return !!(name && S.shown[seasonMark(name, start)]); }

/** When today's daily nudge should fire. Challenges still open count as "something to do today". */
function dailyWhen(now, min, needToday) {
  const t = atHour(now, 0, DAILY_HOUR);
  if (needToday && t > min) return { at: t, today: true };
  if (needToday) {
    const soon = now + 3 * 3600e3, nine = atHour(now, 0, 21);
    if (soon > min && soon <= nine) return { at: soon, today: true };
  }
  return { at: atHour(now, 1, DAILY_HOUR), today: false };
}
function dailyCopy(loginReady, challenges, today) {
  if (!today || (loginReady && challenges)) return COPY.daily;
  if (loginReady) return COPY.dailyLogin;
  if (challenges) return COPY.dailyChallenges;
  return COPY.daily;
}

/** Pure planner. `opts.challengesOpen` is true when today's 3 daily challenges are not all done. */
export function planAll(stat, now, opts = {}) {
  const out = [], o = Object.assign({ daily: true, extras: true, challengesOpen: false }, opts), min = now + 60e3;
  const clock = !!(stat && stat.kind === 'clock');
  const loginReady = !!(stat && stat.kind === 'ready');
  const loginKnown = !!(stat && (stat.kind === 'ready' || stat.kind === 'claimed'));
  const challenges = !!o.challengesOpen;
  if (o.daily && ((!clock && loginKnown) || challenges)) {
    const slot = dailyWhen(now, min, loginReady || challenges);
    const copy = dailyCopy(loginReady, challenges, slot.today);
    out.push({ kind: 'daily', at: slot.at, title: copy[0], body: copy[1], challengesOpen: challenges, loginReady, today: slot.today });
  }
  if (o.extras && stat && stat.kind !== 'clock') {
    const streak = stat.streak | 0, ready = stat.kind === 'ready';
    const live = ready ? (streak >= 2 && !stat.broke) : streak >= 2;
    if (live) {
      let t = ready ? atHour(now, 0, STREAK_HOUR) : atHour(now, 1, STREAK_HOUR);
      if (t <= min) t = atHour(now, 1, STREAK_HOUR);
      out.push({ kind: 'streak', at: t, title: COPY.streak(streak)[0], body: COPY.streak(streak)[1], streak });
    }
  }
  if (o.extras) {
    const up = nextSeason(now), run = !up ? runningSeason(now) : null;
    if (up) out.push({ kind: 'season', at: up.start, title: COPY.season(up.name)[0], body: COPY.season(up.name)[1], key: up.name, start: up.start });
    else if (run) {
      let t = atHour(now, 0, SEASON_HOUR);
      if (t <= min) t = atHour(now, 1, SEASON_HOUR);
      out.push({ kind: 'season', at: t, title: COPY.season(run.name)[0], body: COPY.season(run.name)[1], key: run.name, start: run.start, ongoing: true });
    }
  }
  return out.filter(p => p.at > min);
}

// ---------- native plugin (no-vibration channels; Android restores a deleted channel's old buzz if the id is reused) ----------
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
function remember(kind, at, title, body, key, start) {
  const now = nowMs();
  // Keep a missed reminder of this kind. Replacing it with a future one is how they used to vanish.
  S.pending = S.pending.filter(p => p.kind !== kind || (p.at <= now && now - p.at < MISS_MS));
  S.pending.push({ kind, at, title, body, key: key || '', start: start || 0 });
  save();
}
/** Schedule (or replace) one friendly reminder. Returns true when it was scheduled. Never throws. */
export async function scheduleReminder(kind, when, opts = {}) {
  try {
    const K = KINDS[kind]; if (!K) return false;
    const at = toMs(when), now = nowMs(); if (!Number.isFinite(at) || at <= now + 5e3) return false;
    if (kind === 'daily' ? !readNotifyPrefs().daily : !remindersOn()) return false;
    const d = kind === 'daily' ? COPY.daily : kind === 'streak' ? COPY.streak(opts.streak || 2) : COPY.season(opts.key);
    const title = opts.title || d[0], body = opts.body || d[1];
    remember(kind, at, title, body, opts.key, opts.start);
    TEST.last.push({ kind, at, title, body, via: isNative() ? 'native' : 'web' }); if (TEST.last.length > 20) TEST.last.shift();
    if (isNative()) {
      if ((await permState()) !== 'granted') return false; // pending is kept; the banner shows it next open
      const L = await LN(); if (!L) return false; await ensureChannels(L);
      try { await L.cancel({ notifications: [{ id: K.id }] }); } catch (e) { /* none */ }
      await L.schedule({ notifications: [{ id: K.id, title, body, largeBody: body, channelId: K.ch, schedule: { at: new Date(at), allowWhileIdle: true }, extra: Object.assign({ kind }, opts.extra || {}), autoCancel: true }] });
      return true;
    }
    // Web, including when Notification permission is not granted: the in-app banner is the fallback.
    // iOS never uses web push. Other browsers use a system notification only while the tab is hidden.
    clearTimeout(webTimers[kind]);
    const wait = Math.max(0, at - now);
    const fire = () => {
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (hidden && webPushOk()) webNotify(kind, title, body, opts.key, opts.start);
      else inApp(kind, title, body, opts.key, opts.start);
      dropDue(kind);
    };
    if (wait < 2 ** 31 - 1) webTimers[kind] = setTimeout(fire, wait);
    return true;
  } catch (e) { console.warn('[reminders] schedule failed', e); return false; }
}
function webPushOk() {
  if (iosWeb()) return false;
  try { return typeof Notification !== 'undefined' && Notification.permission === 'granted'; } catch (e) { return false; }
}
function dropDue(kind) { const now = nowMs(); S.pending = S.pending.filter(p => !(p.kind === kind && p.at <= now)); save(); }
function dropPending(kind) { S.pending = S.pending.filter(p => p.kind !== kind); save(); }
export async function cancelReminder(kind) {
  const K = KINDS[kind]; if (!K) return; clearTimeout(webTimers[kind]); delete webTimers[kind]; dropPending(kind);
  if (isNative()) { const L = await LN(); if (L) { try { await L.cancel({ notifications: [{ id: K.id }] }); } catch (e) { /* none pending */ } } }
}
/** Cancel future reminders. Missed web reminders (already due) stay, so the next banner can show them. */
export async function cancelAll() {
  for (const k of Object.keys(KINDS)) clearTimeout(webTimers[k]);
  webTimers = {};
  const now = nowMs();
  S.pending = S.pending.filter(p => p && p.at <= now && now - p.at < MISS_MS);
  save();
  if (!isNative()) return;
  const L = await LN(); if (!L) return;
  try { await L.cancel({ notifications: Object.values(KINDS).map(k => ({ id: k.id })).concat(LEGACY_IDS.map(id => ({ id }))) }); } catch (e) { /* none */ }
}
async function dailyStatus() { try { const m = await import('./loginDaily.js'); return m.loginStatus(); } catch (e) { return null; } }
/** True when today's three daily challenges are not all done. */
export async function challengesWaiting() {
  try {
    const m = await import('./dailies.js');
    const d = m.getDailies();
    return !!(d && Array.isArray(d.items) && d.items.length && d.items.some(i => !i.done));
  } catch (e) { return false; }
}
/** Plan + schedule everything from the current game state. Called when the player leaves the game. Returns what was planned. */
export async function scheduleAll() {
  await cancelAll();
  const np = readNotifyPrefs();
  const open = await challengesWaiting();
  const plan = planAll(await dailyStatus(), nowMs(), { daily: np.daily, extras: remindersOn(), challengesOpen: open });
  for (const p of plan) {
    if (p.kind === 'season' && p.ongoing && toldSeason(p.key, p.start)) continue;
    await scheduleReminder(p.kind, p.at, { title: p.title, body: p.body, key: p.key, streak: p.streak || 0, start: p.start || 0 });
  }
  return plan;
}

// ---------- web / in-app delivery ----------
function webNotify(kind, title, body, eventName, start) {
  try {
    if (!webPushOk()) return;
    const n = new Notification(title, { body, tag: 'atq-' + kind, icon: ICON, badge: ICON, vibrate: [] });
    n.onclick = () => { try { window.focus(); } catch (e) { /* focus */ } n.close(); };
    if (kind === 'season' && eventName) { S.shown[seasonMark(eventName, start)] = nowMs(); save(); }
  } catch (e) { /* no notifications */ }
}
function inApp(kind, title, body, eventName, start) {
  const k = (kind === 'season' && eventName) ? seasonMark(eventName, start) : (kind + ':' + dayStr(nowMs()));
  if (S.shown[k]) return false;
  S.shown[k] = nowMs();
  for (const key of Object.keys(S.shown)) if (nowMs() - S.shown[key] > 60 * 86400e3) delete S.shown[key];
  save();
  showToast(title, body, { kind: kind === 'season' ? 'info' : 'daily' });
  return true;
}
async function systemOn() {
  if (iosWeb()) return false;
  try { return (await permState()) === 'granted'; } catch (e) { return false; }
}
/** On launch or return: ONE in-app banner. Missed web reminders win. Without notification permission, an ongoing event still banners. */
export async function inAppCheck() {
  if (!remindersOn() && !readNotifyPrefs().daily) return null;
  const now = nowMs();
  const missed = S.pending.filter(p => p.at <= now && now - p.at < MISS_MS).sort((a, b) => b.at - a.at)[0];
  S.pending = S.pending.filter(p => p.at > now);
  save();
  if (missed && inApp(missed.kind, missed.title, missed.body, missed.key, missed.start)) return missed.kind;
  const system = await systemOn();
  const run = remindersOn() ? runningSeason(now) : null;
  const seasonBanner = () => run && inApp('season', COPY.season(run.name)[0], COPY.season(run.name)[1], run.name, run.start);
  // No OS / browser notification: the banner is the only way a season reminder is seen.
  if (!system && seasonBanner()) return 'season';
  if (readNotifyPrefs().daily) {
    const stat = await dailyStatus();
    const open = await challengesWaiting();
    if (stat && stat.kind === 'ready') {
      const n = stat.streak | 0, streakish = n >= 2 && !stat.broke;
      const c = streakish ? COPY.streak(n) : (open ? COPY.daily : COPY.dailyLogin);
      const title = streakish ? c[0].replace('ends tonight', 'is waiting') : c[0];
      if (inApp(streakish ? 'streak' : 'daily', title, c[1])) return streakish ? 'streak' : 'daily';
    } else if (open) {
      if (inApp('daily', COPY.dailyChallenges[0], COPY.dailyChallenges[1])) return 'daily';
    }
  }
  if (system && seasonBanner()) return 'season';
  return null;
}

// ---------- polite permission card (only after the first session) ----------
const CSS = `#remAsk{position:fixed;z-index:2147482900;left:264px;bottom:28px;width:296px;box-sizing:border-box;padding:12px 12px 10px;border-radius:16px;background:rgba(8,22,14,.97);border:1px solid #3ddc84;box-shadow:0 10px 28px rgba(0,0,0,.62);color:#eafff1;font:15px/1.35 system-ui,sans-serif}
#remAsk b{display:block;font-size:16px;line-height:1.2;margin:0 0 4px;color:#3ddc84}
#remAsk p{margin:0 0 10px;font-size:13px;line-height:1.3;color:#eafff1}
#remAsk .remBtns{display:flex;gap:8px}
#remAsk .remBtns button{flex:1 1 auto;box-sizing:border-box;min-width:0;min-height:54px;height:54px;padding:0 10px;border-radius:12px;font:700 15px/1 system-ui,sans-serif;text-align:center;white-space:nowrap;cursor:pointer;border:1px solid #3ddc84;background:transparent;color:#eafff1;-webkit-tap-highlight-color:transparent}
#remAsk .remBtns button.go{background:#3ddc84;color:#05200f;border-color:#3ddc84}
#remAsk .remBtns button:focus-visible{outline:2px solid #fff;outline-offset:2px}
@media (max-width:700px){#remAsk{left:max(12px,env(safe-area-inset-left,0px),var(--atq-safe-left,0px));right:max(12px,env(safe-area-inset-right,0px),var(--atq-safe-right,0px));width:auto;bottom:max(12px,env(safe-area-inset-bottom,0px))}}`;
let askEl = null;
const menuUp = () => { if (TEST.menu != null) return TEST.menu; const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden')); };
function firstSessionDone() { return S.sessions >= 2 || S.playMs >= FIRST_SESSION_MS; }
export function shouldAsk() { if (S.answered || !remindersOn()) return false; if (S.asked >= 2) return false; if (S.asked === 1 && S.sessions < (S.askedAtSession || 0) + 3) return false; return firstSessionDone(); }
function hideAsk() { if (askEl) { askEl.classList.remove('on'); const e = askEl; askEl = null; setTimeout(() => e.remove(), 400); } }
function injectCss() {
  if (typeof document === 'undefined' || document.getElementById('rem-css')) return;
  const st = document.createElement('style'); st.id = 'rem-css'; st.textContent = CSS; document.head.appendChild(st);
}
export async function maybeAsk() {
  if (askEl || !shouldAsk() || !menuUp()) return false;
  if (!iosWeb()) {
    const p = await permState();
    if (p !== 'prompt') { S.answered = true; save(); return false; }
  }
  injectCss();
  askEl = document.createElement('div'); askEl.id = 'remAsk'; askEl.setAttribute('role', 'dialog'); askEl.setAttribute('aria-label', 'Reminder permission');
  askEl.innerHTML = '<b>Want a friendly heads-up?</b><p>We\u2019ll remind you about daily rewards, streaks, and seasonal events. No spam.</p><div class="remBtns"><button type="button" id="remNo">Not now</button><button type="button" class="go" id="remYes">Yes, remind me</button></div>';
  document.body.appendChild(askEl); askEl.classList.add('on');
  S.asked++; S.askedAtSession = S.sessions; S.askedAt = nowMs(); save();
  askEl.querySelector('#remNo').addEventListener('click', () => { hideAsk(); inAppCheck().catch(() => {}); });
  askEl.querySelector('#remYes').addEventListener('click', async () => {
    hideAsk();
    if (iosWeb()) {
      S.answered = true; save();
      showToast('Reminders on', 'You\u2019ll see them in the game. Switch them off any time in Settings.', { kind: 'info' });
    } else {
      const r = await requestPerm();
      S.answered = r !== 'prompt'; save();
      if (r === 'granted') showToast('Reminders on', 'You can switch them off any time in Settings.', { kind: 'info' });
    }
    // Let the "Reminders on" note stay up. The event / daily banner follows once it has gone.
    setTimeout(() => inAppCheck().catch(() => {}), 5600);
  });
  return true;
}

// ---------- Settings switch (called by notify.js after it builds its Settings box) ----------
export function mountToggle(box) {
  if (!box || box.querySelector('#sNtfRem')) return;
  const lab = document.createElement('label'); lab.className = 'chk'; lab.innerHTML = '<input type="checkbox" id="sNtfRem"> Streak &amp; Event Reminders';
  const anchor = box.querySelector('#sNtfSt'); box.insertBefore(lab, anchor || null);
  const cb = lab.querySelector('input'); cb.checked = remindersOn();
  cb.addEventListener('change', async () => {
    setRemindersOn(cb.checked);
    if (cb.checked && !iosWeb() && (await permState()) === 'prompt') await requestPerm();
  });
}

// ---------- install ----------
export function installReminders() {
  if (window.__atqReminders) return;
  injectCss();
  S = readState(); S.sessions++; save();
  const t0 = performance.now(); let counted = 0;
  const bank = () => { const dt = performance.now() - t0; S.playMs += Math.max(0, dt - counted); counted = dt; save(); };
  // Keep missed web reminders (cancelAll no longer wipes them) so the banner can show one.
  cancelAll().catch(() => {});
  onAppLeave(() => { bank(); scheduleAll().catch(() => {}); });
  // AQG-122b: coming back cancels FUTURE reminders only. A missed one stays and is shown as a banner.
  onAppReturn(() => { cancelAll().then(() => inAppCheck()).catch(() => {}); });
  const title = document.getElementById('title');
  if (title && typeof MutationObserver !== 'undefined') new MutationObserver(() => { if (!menuUp()) hideAsk(); }).observe(title, { attributes: true, attributeFilter: ['class'] });
  let tries = 0; const iv = setInterval(() => { tries++; if (menuUp()) { clearInterval(iv); setTimeout(async () => { try { bank(); if (!(await maybeAsk())) await inAppCheck(); } catch (e) { /* reminders are optional */ } }, 2500); } else if (tries > 90) clearInterval(iv); }, 2000);
  window.__atqReminders = { scheduleReminder, cancelReminder, cancelAll, scheduleAll, inAppCheck, maybeAsk, challengesWaiting, owns: () => true };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) Object.assign(window.__atqReminders, {
    plan: planAll, nextSeason, runningSeason, atHour, seasonEvents, iosWeb, COPY, SEASON_DAYS,
    last: () => TEST.last.slice(), state: () => JSON.parse(JSON.stringify(S)),
    setNow: t => { TEST.now = t == null ? null : +t; },
    forceMenu: v => { TEST.menu = v == null ? null : !!v; },
    setSessions: n => { S.sessions = n; save(); },
    resetState: () => { S = freshState(); save(); },
    setSeasonSource,
  });
}
