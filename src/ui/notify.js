// AQG-122 Notifications (Lone Keem Studios): Daily Reward come-back reminders + private-message alerts.
// - Android APK: @capacitor/local-notifications. Reminders are SCHEDULED on the phone when the player leaves the game (home button, lock, swipe away),
//   so they still show when After the Quiet is fully closed. Coming back to the game cancels them, so it never nags while you are playing.
// - Web: the standard Notification API. A reminder / message alert can only show while the tab is still open (hidden or in the background).
// - Messages: the Messages feature fires `atq:dm-received` ({ from|fromName|name, text|body, peer|peerId|fromId|uid, thread|threadId }).
//   App open (not in that chat) -> top toast banner that opens Messages. App/tab in the background -> system notification.
//   Closed-app remote push for messages would need Firebase Cloud Messaging (google-services.json) + a server sender; NOT built here.
// - Never asks for permission on page load: only when the player taps Enable / turns a toggle on / taps Test.
import { onAppLeave, onAppReturn, isAway } from '../bgPause.js';

export const NOTIFY_KEY = 'atq.notify.v1';
export const DAILY_IDS = [12201, 12202, 12203];
export const TEST_ID = 12290;
export const COPY = {
  dailyTitle: 'After the Quiet — Daily Reward Ready!',
  dailyBody: 'Come back to Quiet Falls to claim your daily reward and keep your streak alive.',
  dailyBody2: 'Your daily reward is still waiting in Quiet Falls. Come back and claim it!',
};
export const REMIND_HOUR = 10; // friendly local time for next-day reminders

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };
const TEST = { now: null, last: [], forceAway: null };
const ICON = ((import.meta.env && import.meta.env.BASE_URL) || '/') + 'icon-192.png';
const nowMs = () => (TEST.now != null ? TEST.now : Date.now());

export function readPrefs() {
  const d = { daily: true, dm: true };
  try { const o = JSON.parse(LSo().getItem(NOTIFY_KEY) || 'null'); if (o && typeof o === 'object') { if (typeof o.daily === 'boolean') d.daily = o.daily; if (typeof o.dm === 'boolean') d.dm = o.dm; } } catch (e) { /* default */ }
  return d;
}
function writePrefs(p) { try { LSo().setItem(NOTIFY_KEY, JSON.stringify({ daily: !!p.daily, dm: !!p.dm })); } catch (e) { /* private mode */ } }
let prefs = readPrefs();

/** Pure: when the come-back reminders should fire, given the daily-login status. Exported for tests. */
export function planReminders(stat, now = Date.now(), hour = REMIND_HOUR) {
  if (!stat || stat.kind === 'clock') return [];
  const d = new Date(now); const at = (dayOff, h) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOff, h, 0, 0, 0).getTime();
  let first;
  if (stat.kind === 'ready') { // today's reward is waiting: nudge in ~3 hours if that is still a friendly time today, otherwise tomorrow morning
    const soon = now + 3 * 3600e3; first = (soon < at(0, 21) && new Date(soon).getHours() >= 9) ? soon : (now < at(0, hour) - 30 * 60e3 ? at(0, hour) : at(1, hour));
  } else first = at(1, hour); // claimed today: tomorrow's reward unlocks at midnight, remind in the morning
  const out = [first]; const f = new Date(first);
  for (let k = 1; k < DAILY_IDS.length; k++) out.push(new Date(f.getFullYear(), f.getMonth(), f.getDate() + k, hour, 0, 0, 0).getTime());
  return out.filter(t => t > now + 60e3);
}

async function dailyStatus() { try { const m = await import('./loginDaily.js'); return m.loginStatus(); } catch (e) { return null; } }

// ---------- native plugin ----------
let LNp = null;
function LN() { if (!LNp) LNp = import('@capacitor/local-notifications').then(m => m.LocalNotifications).catch(e => { console.warn('[notify] plugin missing', e); return null; }); return LNp; }
// AQG-152: new channel ids — Android restores a deleted channel's old (vibrating) settings if it is recreated with the same id.
const DAILY_CH = 'atq_daily_novib', MSGS_CH = 'atq_msgs_novib';
let channelsDone = false;
async function ensureChannels(L) {
  if (channelsDone || !L || !L.createChannel) return; channelsDone = true;
  try { await L.createChannel({ id: DAILY_CH, name: 'Daily reward reminders', description: 'Come back to claim your daily reward', importance: 3, visibility: 1, vibration: false }); } catch (e) { /* older Android */ }
  try { await L.createChannel({ id: MSGS_CH, name: 'Messages', description: 'New private messages from players', importance: 4, visibility: 0, vibration: false }); } catch (e) { /* older Android */ }
  // AQG-152: the old channels were created with vibration on and Android won't let an app change that,
  // so drop them (notifications now go to the silent-vibration channels above).
  if (L.deleteChannel) for (const id of ['atq_daily', 'atq_msgs']) { try { await L.deleteChannel({ id }); } catch (e) { /* none */ } }
}

/** 'granted' | 'denied' | 'prompt' | 'unsupported' */
export async function permState() {
  if (isNative()) { const L = await LN(); if (!L) return 'unsupported'; try { const r = await L.checkPermissions(); return r.display === 'granted' ? 'granted' : r.display === 'denied' ? 'denied' : 'prompt'; } catch (e) { return 'unsupported'; } }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'prompt';
}
/** Only call from a user tap. */
export async function requestPerm() {
  if (isNative()) { const L = await LN(); if (!L) return 'unsupported'; try { const r = await L.requestPermissions(); await ensureChannels(L); return r.display === 'granted' ? 'granted' : r.display === 'denied' ? 'denied' : 'prompt'; } catch (e) { return 'unsupported'; } }
  if (typeof Notification === 'undefined') return 'unsupported';
  try { const r = await Notification.requestPermission(); return r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'prompt'; } catch (e) { return 'unsupported'; }
}

// ---------- show a system notification now ----------
async function webShow(title, body, tag, data) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  const opts = { body, tag, icon: ICON, badge: ICON, data: data || {}, vibrate: [] }; // AQG-152: no vibration
  try { const n = new Notification(title, opts); n.onclick = () => { try { window.focus(); } catch (e) { /* focus */ } onTap(data || {}); n.close(); }; return true; } catch (e) {
    try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) { await reg.showNotification(title, opts); return true; } } catch (e2) { /* no sw */ }
  }
  return false;
}
let dmSeq = 0;
export async function systemNotify(title, body, extra = {}, inMs = 0) {
  TEST.last.push({ title, body, extra, inMs, at: nowMs(), via: isNative() ? 'native' : 'web' }); if (TEST.last.length > 20) TEST.last.shift();
  if (isNative()) {
    const L = await LN(); if (!L) return false; await ensureChannels(L);
    const id = extra.id || (13000 + (dmSeq++ % 500));
    const n = { id, title, body, largeBody: body, channelId: extra.kind === 'dm' ? MSGS_CH : DAILY_CH, extra, autoCancel: true, group: extra.kind === 'dm' ? MSGS_CH : undefined };
    if (inMs > 0) n.schedule = { at: new Date(Date.now() + inMs), allowWhileIdle: true };
    try { await L.schedule({ notifications: [n] }); return true; } catch (e) { console.warn('[notify] schedule failed', e); return false; }
  }
  if (inMs > 0) { setTimeout(() => webShow(title, body, extra.kind || 'atq', extra), inMs); return true; }
  return webShow(title, body, extra.kind || 'atq', extra);
}

// ---------- daily come-back reminders ----------
let webTimers = [], scheduled = [];
async function cancelDaily() {
  webTimers.forEach(clearTimeout); webTimers = []; scheduled = [];
  if (isNative()) { const L = await LN(); if (L) { try { await L.cancel({ notifications: DAILY_IDS.map(id => ({ id })) }); } catch (e) { /* none pending */ } } }
}
export async function scheduleDaily() {
  await cancelDaily();
  if (window.__atqReminders) { await window.__atqReminders.scheduleAll(); return []; } // reminders.js plans daily (5 PM) + streak + seasonal event together
  if (!prefs.daily || (await permState()) !== 'granted') return [];
  const times = planReminders(await dailyStatus(), nowMs()); if (!times.length) return [];
  scheduled = times.slice();
  if (isNative()) {
    const L = await LN(); if (!L) return []; await ensureChannels(L);
    const notifications = times.map((t, i) => ({ id: DAILY_IDS[i], title: COPY.dailyTitle, body: i ? COPY.dailyBody2 : COPY.dailyBody, largeBody: i ? COPY.dailyBody2 : COPY.dailyBody, channelId: DAILY_CH, schedule: { at: new Date(t), allowWhileIdle: true }, extra: { kind: 'daily' }, autoCancel: true }));
    try { await L.schedule({ notifications }); } catch (e) { console.warn('[notify] daily schedule failed', e); return []; }
  } else { // web: only while the tab stays open in the background
    const t0 = times[0], wait = t0 - nowMs(); if (wait > 0 && wait < 2 ** 31 - 1) webTimers.push(setTimeout(() => { if (document.hidden) webShow(COPY.dailyTitle, COPY.dailyBody, 'atq-daily', { kind: 'daily' }); }, wait));
  }
  TEST.last.push({ title: COPY.dailyTitle, scheduled: times.slice(), via: isNative() ? 'native' : 'web' });
  return times;
}

// ---------- taps ----------
function openMessages(peer) {
  try { window.dispatchEvent(new CustomEvent('atq:open-messages', { detail: { peer: peer || null } })); } catch (e) { /* event */ }
  try { const M = window.__atqMessages || window.__atqDM; if (M && typeof M.open === 'function') { M.open(peer || undefined); return; } } catch (e) { /* api */ }
  const b = document.getElementById('btnMessages') || document.getElementById('btnDM') || document.querySelector('[data-open="messages"]'); if (b) b.click();
}
function onTap(extra) {
  if (extra && extra.kind === 'dm') openMessages(extra.peer);
  else if (extra && (extra.kind === 'daily' || extra.kind === 'streak')) import('./loginDaily.js').then(m => { try { m.openLogin(); } catch (e) { /* not ready */ } }).catch(() => {});
}

// ---------- in-app toast banner ----------
const CSS = `#ntfToast{position:fixed;left:50%;top:calc(8px + env(safe-area-inset-top,0px));transform:translate(-50%,-140%);z-index:2147483000;display:flex;align-items:center;gap:10px;max-width:min(460px,86vw);padding:8px 14px 8px 10px;border-radius:14px;background:rgba(8,22,14,.94);border:1px solid #3ddc84;box-shadow:0 6px 22px rgba(0,0,0,.55),0 0 12px rgba(61,220,132,.25);color:#eafff1;font:13px/1.25 system-ui,sans-serif;cursor:pointer;opacity:0;transition:transform .28s ease,opacity .28s ease;pointer-events:none;-webkit-tap-highlight-color:transparent}
#ntfToast.on{transform:translate(-50%,0);opacity:1;pointer-events:auto}
#ntfToast .ntfIc{flex:none;width:30px;height:30px;border-radius:50%;background:#3ddc84;color:#05200f;display:grid;place-items:center;font:700 15px system-ui}
#ntfToast .ntfTx{min-width:0;display:flex;flex-direction:column}#ntfToast b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ntfToast span{opacity:.82;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ntfToast .ntfGo{flex:none;font:600 11px system-ui;color:#3ddc84;margin-left:4px}
#settings .sNotify{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:6px 10px;border:1px solid rgba(61,220,132,.35);border-radius:10px;background:rgba(61,220,132,.06)}
#settings .sNotify .sNtfH{font:700 13px system-ui;color:#3ddc84;margin-right:2px}
#settings .sNotify label.chk{margin:0;white-space:nowrap}#settings .sNotify .sNtfSt{flex:1 1 140px;font:12px system-ui;opacity:.85;line-height:1.25;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#settings .sNotify .sNtfSt.ok{color:#8ff0b5}#settings .sNotify .sNtfSt.bad{color:#ffb4a0}
#settings .sNotify .sNtfBtns{display:flex;gap:6px;flex:0 0 auto}#settings .sNotify .sNtfBtns button{min-height:32px;padding:4px 10px;font-size:12px}
@media (min-aspect-ratio:4/3) and (max-height:560px){#settings .sNotify{padding:4px 8px;gap:4px 10px;flex:none}#settings .sNotify .sNtfSt{font-size:11px}}`;
let tEl = null, tTm = 0, tExtra = null;
export function showToast(title, body, extra) {
  if (!document.body) return; tExtra = extra || null;
  if (!tEl) { tEl = document.createElement('div'); tEl.id = 'ntfToast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl); tEl.addEventListener('click', () => { const x = tExtra; hideToast(); onTap(x); }); }
  tEl.innerHTML = `<div class="ntfIc">${extra && extra.kind === 'dm' ? '✉' : '★'}</div><div class="ntfTx"><b>${esc(title)}</b>${body ? `<span>${esc(body)}</span>` : ''}</div>${extra && extra.kind === 'dm' ? '<div class="ntfGo">Open ›</div>' : ''}`;
  void tEl.offsetWidth; tEl.classList.add('on'); clearTimeout(tTm); tTm = setTimeout(hideToast, 5200);
}
function hideToast() { if (tEl) tEl.classList.remove('on'); }

// ---------- private messages ----------
const seenMsg = new Set();
function activeThreadPeer() { try { const M = window.__atqMessages || window.__atqDM; if (M) { if (typeof M.activePeer === 'function') return M.activePeer(); if (M.activePeer) return M.activePeer; } } catch (e) { /* api */ } return null; }
const appAway = () => (TEST.forceAway != null ? TEST.forceAway : (isAway() || (typeof document !== 'undefined' && document.hidden)));
/** Call for every incoming private message (the `atq:dm-received` event does this). */
export function notifyDM(d) {
  d = d || {}; if (!prefs.dm) return 'off';
  const from = String(d.fromName || d.from || d.name || d.sender || 'a player').slice(0, 40);
  const text = String(d.text || d.body || d.message || '').replace(/\s+/g, ' ').trim();
  const preview = text.length > 90 ? text.slice(0, 87) + '…' : text;
  const peer = d.peer || d.peerId || d.fromId || d.uid || d.from_id || null;
  const key = d.id || d.msgId || (peer + '|' + text + '|' + (d.at || d.created_at || ''));
  if (seenMsg.has(key)) return 'dup'; seenMsg.add(key); if (seenMsg.size > 300) seenMsg.clear();
  if (d.mine || d.self) return 'mine';
  const title = 'New message from ' + from;
  if (appAway()) { systemNotify(title, preview || 'Tap to read it in After the Quiet.', { kind: 'dm', peer }); return 'system'; }
  if (d.active || (peer && activeThreadPeer() === peer)) return 'in-thread';
  showToast(title, preview, { kind: 'dm', peer }); return 'toast';
}

// ---------- Settings section ----------
let stEl = null;
async function renderStatus() {
  if (!stEl) return; const p = await permState(); const ok = p === 'granted';
  const en = document.getElementById('nEnable'), tb = document.getElementById('nTest');
  let txt, cls = '';
  if (p === 'unsupported') txt = 'Not supported on this browser';
  else if (p === 'denied') { txt = 'Blocked in ' + (isNative() ? 'phone' : 'browser') + ' settings — allow notifications for After the Quiet there'; cls = 'bad'; }
  else if (!ok) txt = 'Tap Enable to allow notifications';
  else {
    cls = 'ok'; txt = 'Enabled';
    if (prefs.daily) {
      let t = null;
      try { // AQG-122b: next reminder is the 5 PM plan, which also knows if daily challenges are still open
        const rem = await import('./reminders.js');
        const open = await rem.challengesWaiting();
        const row = rem.planAll(await dailyStatus(), nowMs(), { daily: true, extras: false, challengesOpen: open }).find(p => p.kind === 'daily');
        t = row && row.at;
      } catch (e) { t = null; }
      if (!t) t = planReminders(await dailyStatus(), nowMs())[0];
      if (t) txt += (isNative() ? ' · next reminder if you\'re away: ' : ' · next reminder: ') + new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    }
    if (!isNative()) txt += ' (tab must stay open)';
  }
  stEl.textContent = txt; stEl.className = 'sNtfSt ' + cls;
  if (en) en.style.display = ok || p === 'unsupported' ? 'none' : ''; if (en) en.textContent = p === 'denied' ? 'How to allow' : 'Enable';
  if (tb) tb.style.display = ok ? '' : 'none';
}
function injectSettings() {
  const cols = document.querySelector('#settings .sCols'); if (!cols || document.getElementById('sNotify')) return;
  const box = document.createElement('div'); box.id = 'sNotify'; box.className = 'sNotify';
  box.innerHTML = `<span class="sNtfH">Notifications</span>
    <label class="chk"><input type="checkbox" id="sNtfDaily"> Daily Reward Reminders</label>
    <label class="chk"><input type="checkbox" id="sNtfDM"> Message Alerts</label>
    <span class="sNtfSt" id="sNtfSt">…</span>
    <span class="sNtfBtns"><button type="button" id="nEnable">Enable</button><button type="button" id="nTest">Test Notification</button></span>`;
  cols.insertBefore(box, cols.firstChild); stEl = box.querySelector('#sNtfSt');
  import('./reminders.js').then(m => m.mountToggle(box)).catch(() => {}); // streak + event reminders switch
  const cd = box.querySelector('#sNtfDaily'), cm = box.querySelector('#sNtfDM'); cd.checked = prefs.daily; cm.checked = prefs.dm;
  const onToggle = async (k, el) => {
    prefs[k] = el.checked; writePrefs(prefs);
    if (el.checked && (await permState()) === 'prompt') await requestPerm();
    if (k === 'daily' && !el.checked) {
      cancelDaily();
      import('./reminders.js').then(m => m.cancelReminder('daily')).catch(() => {}); // AQG-122b: also cancel the 5 PM daily reminder
    }
    renderStatus();
  };
  cd.addEventListener('change', () => onToggle('daily', cd)); cm.addEventListener('change', () => onToggle('dm', cm));
  box.querySelector('#nEnable').addEventListener('click', async () => {
    const p = await permState();
    if (p === 'denied') { showToast('Notifications are blocked', isNative() ? 'Phone Settings › Apps › After the Quiet › Notifications › Allow' : 'Tap the lock icon by the web address › Notifications › Allow', { kind: 'info' }); return; }
    const r = await requestPerm(); renderStatus();
    if (r === 'granted') showToast('Notifications on', 'We\'ll remind you about daily rewards and new messages.', { kind: 'info' });
  });
  box.querySelector('#nTest').addEventListener('click', async () => {
    if ((await permState()) !== 'granted') { renderStatus(); return; }
    const native = isNative();
    await systemNotify('After the Quiet — Test Notification', 'Notifications are working! You\'ll get daily reward reminders and message alerts here.', { kind: 'test', id: TEST_ID }, native ? 5000 : 0);
    showToast('Test notification sent', native ? 'Arrives in 5 seconds — go to your home screen to see it.' : 'Check your notifications.', { kind: 'info' });
  });
  renderStatus();
}

export function installNotify() {
  if (typeof document === 'undefined' || document.getElementById('ntf-css')) return;
  const st = document.createElement('style'); st.id = 'ntf-css'; st.textContent = CSS; document.head.appendChild(st);
  injectSettings(); setTimeout(injectSettings, 1500);
  const sEl = document.getElementById('settings');
  if (sEl && typeof MutationObserver !== 'undefined') new MutationObserver(() => { if (!sEl.classList.contains('hidden')) { injectSettings(); renderStatus(); } }).observe(sEl, { attributes: true, attributeFilter: ['class'] });
  // leave the game -> schedule come-back reminders; come back -> cancel them (and clear stale ones from the shade)
  onAppLeave(() => { scheduleDaily().catch(() => {}); });
  onAppReturn(() => { cancelDaily().catch(() => {}); if (isNative()) LN().then(L => { if (L) L.removeAllDeliveredNotifications().catch(() => {}); }); });
  addEventListener('pagehide', () => { if (!isNative()) return; scheduleDaily().catch(() => {}); });
  // a fresh open always clears pending reminders (they get rescheduled when the player leaves again)
  cancelDaily().catch(() => {});
  if (isNative()) LN().then(async L => { if (!L) return; try { await L.addListener('localNotificationActionPerformed', a => onTap((a && a.notification && a.notification.extra) || {})); } catch (e) { /* listener */ } if ((await permState()) === 'granted') ensureChannels(L); });
  // incoming private messages (AQG-121 Messages fires this event)
  try { navigator.serviceWorker && navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.atqNotifyTap) onTap(e.data.atqNotifyTap); }); } catch (e) { /* no sw */ }
  addEventListener('atq:dm-received', e => { try { notifyDM(e.detail); } catch (err) { console.warn('[notify] dm', err); } });
  window.__atqNotify = { dm: notifyDM, toast: showToast, prefs: () => Object.assign({}, prefs), perm: permState };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) Object.assign(window.__atqNotify, { plan: planReminders, schedule: scheduleDaily, status: dailyStatus, last: () => TEST.last.slice(), scheduled: () => scheduled.slice(), setNow: t => { TEST.now = t == null ? null : +t; }, forceAway: v => { TEST.forceAway = v == null ? null : !!v; }, render: renderStatus });
}
