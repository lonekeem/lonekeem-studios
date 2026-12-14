// AQG-106 Daily Login Rewards (Lone Keem Studios). A 7-day calendar popup: cash, ammo, first-aid kits, and a cosmetic (first time) or bigger cash on Day 7.
// One claim per local calendar day; miss a whole day and the row starts again at Day 1. Rewards go to the ONE shared wallet (Story / Survival / Quiet Falls).
// Stored in atq.login.v1 and carried by the existing cloud save (see mp/cloud.js + mp/savemerge.js); no server writes of its own, no scores, no lobby traffic.
import { defaultSave, loadSave, writeSave } from '../game/data.js';
import { LOGIN_KEY, REWARDS, status, claim as claimCore, note, ticked, norm, msToMidnight, dayKey } from './loginCore.js';

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TEST = { now: null }; // localhost test hook only (see bottom)
const nowMs = () => {
  if (TEST.now != null) return TEST.now;
  // AQG-META: window.__atqMetaTest.setClock drives the daily streak in tests (same clock as the Season Pass).
  try { const c = window.__atqMetaClock; if (typeof c === 'function') { const t = +c(); if (t > 0) return t; } } catch (e) { /* clock */ }
  return Date.now();
};

function read() { try { return norm(JSON.parse(LSo().getItem(LOGIN_KEY) || 'null')); } catch (e) { return norm(null); } }
function write(s) { try { LSo().setItem(LOGIN_KEY, JSON.stringify(s)); } catch (e) { /* private mode */ } }
/** load + remember the latest time we ever saw (the clock-set-back lock) */
function load() { const s = read(); const n = note(s, nowMs()); if (n.hw !== s.hw) write(n); return n; }
export const getLogin = () => load();
export const loginStatus = () => status(load(), nowMs());

// ---------- shared wallet ----------
const AMMO_BAG = { light: 'ammo_light', shell: 'ammo_shell', rifle: 'ammo_rifle' };
const AMMO_NAME = { light: '9mm rounds', shell: 'shotgun shells', rifle: 'rifle rounds' };
function townApi() { try { const T = window.__mpTown; return T && document.body.classList.contains('mptown') && T.bag ? T : null; } catch (e) { return null; } }
function walletCash() { const T = townApi(); if (T) return T.bag.count('cash') | 0; const s = (window.__atq && window.__atq.save) || loadSave(LSo()) || defaultSave(); return s.cash | 0; }
function payout(r) {
  const T = townApi();
  if (T) { // in Quiet Falls the bag is the wallet; it syncs into the save
    if (r.cash) T.bag.give('cash', r.cash); for (const [k, n] of Object.entries(r.ammo || {})) if (n && AMMO_BAG[k]) T.bag.give(AMMO_BAG[k], n); if (r.meds) T.bag.give('medkit', r.meds);
    try { T.syncBagToSave && T.syncBagToSave(); } catch (e) { /* sync */ } return;
  }
  const s = (window.__atq && window.__atq.save) || loadSave(LSo()) || defaultSave();
  s.cash = (s.cash | 0) + (r.cash | 0); s.ammo = s.ammo || {}; for (const [k, n] of Object.entries(r.ammo || {})) s.ammo[k] = (s.ammo[k] | 0) + n; s.meds = (s.meds | 0) + (r.meds | 0);
  writeSave(LSo(), s);
  try { const g = window.__atq && window.__atq.game; if (g && g.save && g.save !== s) { g.save.cash = s.cash; g.save.ammo = Object.assign(g.save.ammo || {}, s.ammo); g.save.meds = s.meds; } } catch (e) { /* ignore */ }
  try { const sc = document.getElementById('shopCash'); if (sc) sc.innerHTML = 'Cash: $' + s.cash + '  ·  Level ' + (s.level || 1); const pc = document.getElementById('profCash'); if (pc) pc.textContent = '$' + s.cash; } catch (e) { /* ignore */ }
}
const rewardText = (r, first) => {
  const bits = ['$' + r.cash.toLocaleString('en-US')]; for (const [k, n] of Object.entries(r.ammo || {})) if (n) bits.push(n + ' ' + AMMO_NAME[k]); if (r.meds) bits.push(r.meds + ' first-aid kit' + (r.meds > 1 ? 's' : '')); if (first) bits.push('Seven-Day Spark skin + Calendar Keeper badge');
  return bits;
};

/** Claim today's reward. Re-reads storage first and writes the new state BEFORE paying, so a double tap or a second tab can never pay twice. */
export function claimToday() {
  const s = load(); const c = claimCore(s, nowMs()); if (!c) { render(); return null; }
  write(c.state); payout(c.reward);
  try { dispatchEvent(new CustomEvent('atq:login', { detail: { day: c.day, streak: c.state.streak, total: c.state.total } })); } catch (e) { /* AQG-META */ }
  if (c.reward.cosmetic) import('./rewards.js').then(m => m.addStats({ loginWeeks: 1 })).catch(() => {});
  last = { day: c.day, bits: rewardText(c.reward, c.reward.cosmetic), week: c.weekDone };
  try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('confirm'); } catch (e) { /* sfx */ }
  toast('Day ' + c.day + ' reward · ' + rewardText(c.reward, false).join(' · '));
  render(); return c;
}

// ---------- toast ----------
let tEl = null, tTm = 0;
function toast(msg) { if (!document.body) return; if (!tEl) { tEl = document.createElement('div'); tEl.id = 'lgToast'; document.body.appendChild(tEl); } tEl.textContent = msg; tEl.className = 'on'; clearTimeout(tTm); tTm = setTimeout(() => { if (tEl) tEl.className = ''; }, 4200); }

// ---------- popup ----------
let panel = null, last = null, autoDone = false;
function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'loginRw'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Daily Rewards');
  panel.innerHTML = '<div class="lgPanel"><div class="lgHead"><div><h2>Daily Rewards</h2><p class="lgSub" id="lgSub"></p></div><div class="lgCash" id="lgCash"></div></div><div class="lgGrid" id="lgGrid"></div><div class="lgFoot"><span class="lgMsg" id="lgMsg"></span><button type="button" class="lgClaim" id="lgClaim">Claim</button><button type="button" class="lgClose" id="lgClose">Close</button></div></div>';
  document.body.appendChild(panel);
  panel.addEventListener('click', e => { const t = e.target; if (t.id === 'lgClaim') { e.preventDefault(); claimToday(); return; } if (t.id === 'lgClose' || t === panel) closeLogin(); });
  return panel;
}
export function openLogin() { ensurePanel(); last = null; render(); panel.classList.add('on'); }
export function closeLogin() { if (panel) panel.classList.remove('on'); }
export const loginOpen = () => !!(panel && panel.classList.contains('on'));

const dur = ms => { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'; };
function render() {
  const s = load(); const st = status(s, nowMs()); const tk = ticked(st);
  document.querySelectorAll('.lgBadge').forEach(b => b.classList.toggle('on', st.kind === 'ready'));
  const sub = document.getElementById('lgPaneTxt'); if (sub) sub.textContent = st.kind === 'ready' ? 'Day ' + st.day + ' ready' : st.kind === 'claimed' ? 'Back in ' + dur(st.next) : 'Day ' + Math.max(1, s.streak);
  if (!panel) return;
  const first = (st.kind === 'claimed' && st.day === 7 ? s.wk - 1 : s.wk) < 1; // Day 7 shows what this week paid (cosmetic the first time)
  if (st.kind === 'ready') last = null;
  panel.querySelector('#lgGrid').innerHTML = REWARDS.map(r => {
    const n = r.day; const done = n <= tk && !(st.kind === 'ready' && false); const today = (st.kind === 'ready' && n === st.day) || (st.kind === 'claimed' && n === st.day); 
    const cash = n === 7 && !first && r.repeatCash ? r.repeatCash : r.cash; const bits = rewardText({ cash, ammo: r.ammo, meds: r.meds }, false).slice(1);
    const extra = n === 7 ? (first ? '<em>Skin + badge</em>' : '<em>Big bonus</em>') : '';
    return '<div class="lgCell' + (done ? ' done' : '') + (today ? ' today' : '') + (n === 7 ? ' big' : '') + '"><b>Day ' + n + '</b><strong>$' + cash.toLocaleString('en-US') + '</strong><span>' + bits.map(esc).join('<br>') + '</span>' + extra + (done ? '<i class="lgTick">✓</i>' : '') + '</div>';
  }).join('');
  panel.querySelector('#lgSub').textContent = s.streak ? 'Streak: ' + s.streak + ' day' + (s.streak === 1 ? '' : 's') + ' · one claim every local day' : 'One claim every local day. Miss a day and the row starts again.';
  panel.querySelector('#lgCash').innerHTML = 'Wallet <b>$' + walletCash().toLocaleString('en-US') + '</b>';
  const btn = panel.querySelector('#lgClaim'), msg = panel.querySelector('#lgMsg');
  btn.style.display = st.kind === 'ready' ? '' : 'none'; btn.textContent = 'Claim Day ' + (st.day || 1);
  if (last) msg.innerHTML = '<b>Day ' + last.day + ' claimed!</b> ' + last.bits.map(esc).join(' · ') + (st.kind === 'claimed' ? '<br>Come back tomorrow (in ' + dur(st.next) + ')' : '');
  else if (st.kind === 'ready') msg.innerHTML = st.broke ? 'You missed a day, so the row starts again at Day 1.' : 'Day ' + st.day + ' is ready: ' + esc(rewardText(REWARDS[st.day - 1] && Object.assign({}, REWARDS[st.day - 1], { cash: st.day === 7 && !first ? REWARDS[6].repeatCash : REWARDS[st.day - 1].cash }), false).join(' · '));
  else if (st.kind === 'claimed') msg.innerHTML = 'Today\'s reward is claimed. Next one in <b>' + dur(st.next) + '</b> (at midnight).';
  else msg.innerHTML = 'Your device clock looks set back. Rewards come back once it passes ' + esc(new Date(st.until).toLocaleString()) + '.';
}

const CSS = `
#loginRw{position:fixed;inset:0;z-index:96;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.84);padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
#loginRw.on{display:flex}
#loginRw .lgPanel{width:min(740px,96vw);max-height:100%;overflow:auto;display:flex;flex-direction:column;background:rgba(8,22,14,.97);border:1px solid var(--gd,#2f6b45);border-radius:12px;padding:10px 14px;box-sizing:border-box;color:var(--tx,#e6efe8);box-shadow:0 8px 30px #000a}
#loginRw .lgHead{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px}
#loginRw h2{margin:0;color:var(--g,#7fd49a);letter-spacing:.08em;font-size:18px}
#loginRw .lgSub{margin:2px 0 0;font:11px system-ui;opacity:.75}
#loginRw .lgCash{font:12px system-ui;white-space:nowrap;padding:4px 9px;border-radius:999px;background:#0007;border:1px solid #1d3a28}#loginRw .lgCash b{color:#9be37a;font-size:13px}
#loginRw .lgGrid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
#loginRw .lgCell{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 3px 6px;border-radius:9px;background:rgba(0,0,0,.3);border:1px solid #1d3a28;text-align:center;min-width:0;min-height:96px}
#loginRw .lgCell b{font:700 11px system-ui;letter-spacing:.06em;color:#9fc4ab;text-transform:uppercase}
#loginRw .lgCell strong{font:800 17px system-ui;color:#ffd34a}
#loginRw .lgCell span{font:10.5px/1.25 system-ui;opacity:.85}
#loginRw .lgCell em{font:700 10px system-ui;font-style:normal;color:#6ee0d6;margin-top:auto}
#loginRw .lgCell.today{border-color:#ffd34a;box-shadow:0 0 0 1px #ffd34a,0 0 14px #ffd34a55;background:rgba(80,64,10,.35)}
#loginRw .lgCell.done{opacity:.7;border-color:#2f6b45;background:rgba(47,107,69,.28)}
#loginRw .lgCell.big{background:linear-gradient(160deg,rgba(60,48,8,.55),rgba(14,50,52,.5));border-color:#c9a227}
#loginRw .lgTick{position:absolute;top:3px;right:5px;font:900 14px system-ui;font-style:normal;color:#9be37a}
#loginRw .lgFoot{display:flex;align-items:center;gap:10px;margin-top:9px}
#loginRw .lgMsg{flex:1;font:12px/1.35 system-ui;opacity:.92}#loginRw .lgMsg b{color:#ffd34a}
#loginRw .lgClaim{min-height:54px;min-width:54px;padding:6px 20px;border-radius:9px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 16px system-ui;cursor:pointer;margin:0;width:auto;white-space:nowrap;flex-shrink:0}
#loginRw .lgClose{min-height:54px;min-width:54px;margin:0;width:auto;font:700 16px system-ui;color:#eafff0;background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));border:1px solid var(--g,#7fd49a);border-radius:9px;padding:6px 16px;cursor:pointer;flex-shrink:0}
@media (max-width:620px){#loginRw .lgGrid{grid-template-columns:repeat(4,1fr)}}
@media (max-height:430px){#loginRw .lgPanel{padding:7px 12px}#loginRw h2{font-size:16px}#loginRw .lgCell{min-height:72px;padding:4px 3px}#loginRw .lgCell strong{font-size:15px}#loginRw .lgFoot{margin-top:6px}#loginRw .lgClaim,#loginRw .lgClose{min-height:54px;min-width:54px}}
#lgToast{position:fixed;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 44px);transform:translate(-50%,-8px);z-index:94;max-width:min(80vw,520px);padding:4px 12px;border-radius:999px;background:rgba(6,20,12,.92);border:1px solid #ffd34a;color:#ffe9a8;font:650 11.5px/1.25 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#lgToast.on{opacity:1;transform:translate(-50%,0)}
.lgBadge{display:none;position:absolute;top:-4px;right:-4px;width:14px;height:14px;border-radius:50%;background:#ffd34a;box-shadow:0 0 8px #ffd34a}.lgBadge.on{display:block}
#btnLogin,#btnPLogin{position:relative}`;

function injectButtons() {
  const pane = document.getElementById('paneOnline');
  if (pane && !document.getElementById('btnLogin')) {
    const b = document.createElement('button'); b.id = 'btnLogin'; b.type = 'button'; b.innerHTML = 'Daily Rewards<small id="lgPaneTxt">7-day calendar</small><span class="lgBadge"></span>';
    const after = document.getElementById('btnWeekly') || document.getElementById('btnRewards') || document.getElementById('btnDailies');
    if (after && after.nextSibling) pane.insertBefore(b, after.nextSibling); else pane.appendChild(b);
    b.addEventListener('click', () => openLogin());
  }
  const pz = document.querySelector('#pause .panel');
  if (pz && !document.getElementById('btnPLogin')) {
    const b = document.createElement('button'); b.id = 'btnPLogin'; b.type = 'button'; b.innerHTML = 'Daily Rewards<span class="lgBadge"></span>'; b.style.gridColumn = '1/-1';
    const before = document.getElementById('btnQuit'); if (before) pz.insertBefore(b, before); else pz.appendChild(b);
    b.addEventListener('click', () => openLogin());
  }
}
const visible = el => { if (!el || el.classList.contains('hidden')) return false; try { const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden'; } catch (e) { return true; } };
/** pop the calendar once per app start, when the title screen is up and nothing else (age gate, intro, sign-in) is in the way. Automated browsers (tests) skip it. */
function autoOpen() {
  if (autoDone || loginOpen()) return;
  // AQG-META: ?metatest=1 on localhost lets the Playwright proof see the real daily popup. Other automated browsers still skip it.
  const metaTest = /[?&]metatest=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (typeof navigator !== 'undefined' && navigator.webdriver && !metaTest) { autoDone = true; return; }
  if (/[?&]nodaily\b/.test(location.search)) { autoDone = true; return; }
  if (!visible(document.getElementById('title'))) return;
  if (['#gateIntro', '#gateAge', '#gateAgree', '#gateKids', '#warning', '#accountGate', '#charSel', '#prof', '#mpc', '#tutOffer', '#online', '#welcomePack.on', '#whatsNew.on'].some(q => visible(document.querySelector(q)))) return;
  if (document.querySelector('.gate:not(.hidden), #gate:not(.hidden)')) return;
  if (status(load(), nowMs()).kind !== 'ready') { autoDone = true; return; }
  autoDone = true; openLogin();
}

export function initLogin() {
  if (document.getElementById('lg-css')) return;
  const st = document.createElement('style'); st.id = 'lg-css'; st.textContent = CSS; document.head.appendChild(st);
  load(); injectButtons(); render();
  setInterval(() => { load(); if (loginOpen() || document.querySelector('.lgBadge')) render(); injectButtons(); }, 20000);
  const ai = setInterval(() => { autoOpen(); if (autoDone) clearInterval(ai); }, 1200);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); render(); } });
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqLogin = { get: getLogin, status: loginStatus, claim: claimToday, open: openLogin, close: closeLogin, render, dayKey, REWARDS, setNow: t => { TEST.now = t == null ? null : +t; render(); }, reset: () => { LSo().removeItem(LOGIN_KEY); render(); return getLogin(); } };
  }
}
