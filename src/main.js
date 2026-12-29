import { initLayout } from './game/layout.js';
import { showLoading, hideLoading, setProgress, setProgressRange, yieldPaint } from './ui/loading.js';
import { AudioSys } from './audio.js';
import { initMenu, trackGame, renderSurvivalBtn } from './ui/menu.js';
import { installLifetime, hookGame, flushKills } from './mp/lifetime.js';
import { survivalOpen, markSurvivalPlayed, saveSurvChar, clearSurvCk, readSurvCk, loadSurvChar } from './ui/survivalGate.js';
import { initTutorial, offerTutorial, onGameReady as onTutReady } from './ui/tutorial.js';
import { installHardwareBack } from './ui/hwBack.js';
import { installPadNav } from './ui/padnav.js';
import { padKind } from './game/gamepad.js'; // PAD-HOOK
import { installDeviceWatch, installControlsScreen } from './ui/controls.js';
import { runLaunchFlow, playIntroThen, applySafeDefaults, installGateSettings, isUnder13 } from './ui/gate.js';
import { playStudioIdent } from './ui/studioIdent.js';
import { ensureAccount, markCloudReset } from './ui/accountGate.js';
import { initDailies, attachDailies, renderDailies } from './ui/dailies.js';
import { initWeekly, attachWeekly } from './ui/weekly.js';
import { initAchievements } from './ui/achievements.js';
import { initLogin } from './ui/loginDaily.js'; // AQG-106 Daily Login Rewards
import { initPass } from './ui/survivorPass.js'; // AQG-SP Free Survivor Pass
import { initMeta } from './game/meta/index.js'; // AQG-META Season Pass + Daily Login hooks + extra Achievements
import { initWelcome } from './ui/welcomePack.js'; // AQG-120 New Player Welcome Starter Pack
import { initWhatsNew } from './ui/whatsNew.js'; // What's New update screen (once per version + Settings)
import { installGetApp } from './ui/getApp.js'; // AQG-158 Get the App install guide (Home Screen)
import { installShareQr } from './ui/shareQr.js'; // Home Screen Share QR button (scannable QR to share the app)
import { initCosShop } from './ui/cosShop.js'; // AQG-121 Cosmetics & Weapon Skins Shop
import { installTournament, tnHookGame } from './mp/tournament.js'; // Weekend Survival Tournaments (kills + no-death streak, Quiet Falls + Survival)
import { initTournamentUi } from './ui/tournamentUi.js';
import { initRanks, rankCardHTML } from './ui/ranks.js'; // AQG-127 Rank Levels & Prestige Badges
import { initRankedUi } from './ui/rankedUi.js'; // RANKED-HOOK
import { initRewards, attachRewards } from './ui/rewards.js';
import { SURVIVAL_STEP, chOf, CH_START, CHAPTERS, LAST_CH, LAST_STORY_STEP, TOTAL_PAGES, STORY } from './game/story.js';
import { WEAPONS, WEAPON_ORDER, UPGRADES, upCost, AMMO_SHOP, PERKS, xpFor, defaultSave, loadSave, writeSave, clearSave, stat, ARMOR, ARMOR_ORDER, hasStoryProgress } from './game/data.js';
import { BAG_TIERS, BAG_STYLES, BAG_COLORS, BAG_MATS, bagCapOf, bagCapText, hasShopBag, ownedBagIds, bestBagTier, buyBagTier, setBagStyle, setBagColor, setBagAccent, setBagMat, bagColorsResolved, matchBagToOutfit } from './game/bags.js';
import { DIFF, diffId, STAR_RULES, starStr, fmtT, recordStars, saveRun } from './game/difficulty.js';
import { installBgListeners, onAppLeave, onAppReturn, leaveApp, returnApp, isAway } from './bgPause.js';
import { photoOpen, photoClose } from './game/photoMode.js';
import { qualHintText, applyQualBoot, resolveQuality, normalizeQual, clearSessionQualCaps } from './game/quality.js';
import { uploadPendingCrumb } from './game/crumbs.js';
import { syncFpsFromSettings } from './ui/fps.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DEF = { vol: 0.9, auto: true, music: 0.6, text: 1, subs: true, playSubs: false, gore: true, lang: 'on', qteEasy: false, still: false, hints: true, qual: 'auto', sens: 1, fp: false, sfxVol: 1, voiceVol: 1, voices: true, qcVoice: 'male', showFps: false,
  ctl: 'twin', autoFire: false, assist: 0, stick: 'float', hand: 'right', btnScale: 1, btnOp: 1, invertY: false, padSens: 1, padDead: 0.15, padVib: true, btnLay: {}, hudv2: false, smoothMove: false, ctlRev: 0, ctlPreset: 'classic', fireMode: 'hold' };
const LS = (() => { try { const k = '__t'; localStorage.setItem(k, 1); localStorage.removeItem(k); return localStorage; } catch { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; } })();
let _saved = {}; try { _saved = JSON.parse(LS.getItem('atq3.settings') || '{}') || {}; } catch {}
const S = Object.assign({}, DEF, _saved); const saveS = () => { LS.setItem('atq3.settings', JSON.stringify(S)); try { dispatchEvent(new CustomEvent('atq:settings')); } catch (e) { /* ignore */ } };
// v1.9.10: controls go back to exactly how v1.9.7 played (classic HUD layout, stick, aim button, movement). One-time reset of every control setting saved by v1.9.8/v1.9.9; the new layout / smooth movement / schemes are opt-in under Settings -> Control scheme. Look sensitivity is kept.
// v1.9.106: bump ctlRev to 3. Cloud settings sync could re-apply hudv2:true after the v1.9.10 reset because reloadSettings kept ctlRev but not hudv2 — that is what moved Keem's iPhone buttons. Locked by Keem's request: restore the classic v1.9.7 layout and do not let cloud (or an update) turn thumb-arc back on. The Settings checkbox still works if he turns it on himself.
if (+S.btnScale > 1.1) { S.btnScale = 1.1; try { saveS(); } catch (e) { } }
if (S.ctlRev !== 3) { Object.assign(S, { btnLay: {}, hudv2: false, ctlRev: 3 }); try { saveS(); } catch (e) { } }
// v1.9.113: ?q=low|med|high|ultra|auto (works with ?atq= cache-bust) and crash-recovery before any renderer.
const _qualBoot = applyQualBoot(S, saveS);
try { uploadPendingCrumb(); } catch (e) { /* ignore */ }
const audio = new AudioSys(S);
let save = loadSave(LS) || defaultSave(); let game = null, gamePromise = null; let state = 'boot', back = '#title';
let dropStory = false, playGen = 0;
function evictStoryGame() {
  playGen++;
  dropStory = true;
  if (game) {
    try { if (game.running && game.leave) game.leave(); } catch (e) { /* ignore */ }
    try { if (game.evictForTown) game.evictForTown(); else if (game.park) game.park(); } catch (e) { /* ignore */ }
    game = null; gamePromise = null;
  }
}
async function enterPracticeTown(opts) { const tw = await import('./mp/town/town.js'); return tw.enterTown(Object.assign({ solo: true, local: true, look: { name: 'Keem' } }, opts || {})); }
window.__atq = { get story() { return STORY; }, get audio() { return audio; }, vehPreview: (kind) => audio && audio.vehPreview && audio.vehPreview(kind), vehKinds: () => (audio && audio.VEH_KINDS) || [], get game() { return game; }, get gameLoading() { return !!gamePromise; }, evictStoryGame, enterPracticeTown, get state() { return state; }, get save() { return save; }, get settings() { return S; }, qualityOf: () => resolveQuality(S), showLoading, hideLoading, setProgress,
  leaveApp, returnApp, isAway,
  reloadSave: () => { save = loadSave(LS) || save; try { refreshTitleProgress(); } catch (e) {} }, reloadSettings: o => { if (!o || typeof o !== 'object') return; const keep = { qual: S.qual, qualUser: S.qualUser, btnLay: S.btnLay, ctlRev: S.ctlRev, hudv2: S.hudv2 }; Object.assign(S, o, keep); saveS(); try { applyCtl(); } catch (e) { } try { applyS(); } catch (e) { } }, /* v1.9.85/v1.9.106 cloud saves: quality, button layout, and hudv2 stay per device */ openTownShop, closeTownShop,
  openSettings: (from) => openSettingsFrom(from) }; // cloud sync: refresh in-memory save + Continue. Never call toTitle()/showScreen here — #online is a .screen, so that would hide the lobby and kick a signed-in player back to the menu.
try { audio.loadTracks(); } catch (e) { /* ignore */ }

function showScreen(id) { $$('.screen').forEach(s => s.classList.add('hidden')); if (id) $(id).classList.remove('hidden'); try { syncRotateBtn(); } catch (e) {}
  try {
    const mpOn = !!(document.querySelector('#mpt .pausep') && document.querySelector('#mpt .pausep').style.display === 'flex');
    if (id === '#pause') document.body.classList.add('atq-pause');
    else if (!mpOn) document.body.classList.remove('atq-pause');
  } catch (e) { /* ignore */ }
}
let settingsFrom = null;
function openSettingsFrom(from) {
  settingsFrom = from || 'title';
  try { const n = document.getElementById('atqQualNotice'); if (n) n.style.opacity = '0'; } catch (e) { /* ignore */ }
  try { applyS(); } catch (e) { /* ignore */ }
  if (from === 'town' || from === 'online') {
    showScreen('#settings');
    return;
  }
  if (from === 'pause') { back = '#pause'; state = 'settings'; }
  else { back = '#title'; state = 'settings'; }
  showScreen('#settings');
}

function fadeIn() { $('#fade').style.opacity = 0; }
const prologueSeen = () => LS.getItem('atq_prologue_seen') === '1'; // kept for any older callers; the opening cutscene now plays when Chapter 1 starts, not on app launch

function refreshTitleProgress() { save = loadSave(LS) || save; try { const sv = loadSave(LS), has = hasStoryProgress(sv); const b = $('#btnContinue'); if (b) { b.classList.toggle('hidden', !has); if (has) { const st = (sv && sv.ck && sv.ck.step != null) ? sv.ck.step : ((sv && sv.step) || 0); b.textContent = 'Continue · Chapter ' + chOf(st) + (CHN[chOf(st)] ? ' · ' + CHN[chOf(st)] : ''); } } } catch (e) {} try { renderDailies(); } catch (e) {} try { renderSurvivalBtn(); } catch (e) {} }
function toTitle() { playGen++; try { flushKills('title'); } catch (e) { /* ignore */ } state = 'title'; if (game) { try { game.leave(); } catch (e) {} } try { hideLoading(); } catch (e) {} $('#stage').classList.add('hidden'); $('#hud').classList.add('hidden'); $('#touch').classList.add('hidden'); try { audio.stopGameplay && audio.stopGameplay(); } catch (e) {} try { audio.resumeAll(); } catch (e) {} audio.beat && audio.beat(0); audio.setMood('menu'); refreshTitleProgress(); showScreen('#title'); back = '#title'; try { offerTutorial({ play: () => play(SURVIVAL_STEP, { tutorial: true }), toTitle }); } catch (e) { /* ignore */ } }

async function ensureGame(opts = {}) {
  const quiet = !!opts.quiet;
  if (!quiet) dropStory = false;
  if (game) return game;
  if (gamePromise) return gamePromise;
  const studioOn = $('#studio') && !$('#studio').classList.contains('hidden');
  // Quiet preload behind the title menu — do not cover it with LOADING Riverside (that looked like a hang on first launch).
  if (!quiet && !studioOn && (!$('#loading') || $('#loading').classList.contains('hidden'))) showLoading({ message: 'LOADING', title: 'Riverside' });
  gamePromise = (async () => { const { Game } = await import('./game/game.js'); const g = new Game({ settings: S, audio, LS, save }); { const NM = { keem: 'Keem', marcus: 'Dad', nia: 'Nia', npcf: 'Neighbor', npcm: 'Neighbor', walt: 'Mr. Walt', ruth: 'Ruth', gus: 'Big Gus' }; let bk = document.getElementById('bark'); if (!bk) { bk = document.createElement('div'); bk.id = 'bark'; bk.style.cssText = 'position:fixed;left:50%;bottom:22%;transform:translateX(-50%);max-width:80vw;padding:4px 10px;border-radius:8px;background:rgba(0,0,0,.55);color:#eee;font:14px Georgia,serif;pointer-events:none;opacity:0;transition:opacity .25s;z-index:30;text-align:center'; document.body.appendChild(bk); } let bt; audio.onBark = (who, t) => { if (!t || S.playSubs === false || (g.dlgCur)) return; bk.textContent = (NM[who] || who) + ': ' + t.replace(/\{([^|}]*)\|([^}]*)\}/g, (m, a, b) => S.lang === 'off' ? b : a); bk.style.opacity = 1; clearTimeout(bt); bt = setTimeout(() => bk.style.opacity = 0, 2600); }; }
    await g.load(p => setProgress(p));
    g.onDeath = () => { try { flushKills('death'); } catch (e) { /* ignore */ } if (g.survival) { try { g.clearSurvCk && g.clearSurvCk(); clearSurvCk(LS); } catch (e) { /* ignore */ } } if (g.run && !g.survival) { g.run.deaths = (g.run.deaths || 0) + 1; saveRun(LS, g.run); } state = 'dead'; $('#deadMsg').textContent = g.survival ? 'Survived to wave ' + (g.stepData.wave || 0) + ' · Best: wave ' + (LS.getItem('atq3.survBest') || 0) : ['They got you.', 'Keem didn\'t make it.', 'Torn apart in Riverside.', 'Should\'ve rolled.'][(Math.random() * 4) | 0]; showScreen('#dead'); };
    g.onPause = () => { if (state === 'play') pause(); else if (state === 'paused') resume(); };
    g.onComplete = (ch = 1) => { try { flushKills('complete'); } catch (e) { /* ignore */ } const C = CHAPTERS, last = ch >= LAST_CH, nx = Math.min(LAST_CH, ch + 1); // chapter table comes from src/game/chapters (no hard-coded last chapter)
      const run = g.run && g.run.ch === ch ? g.run : null, rs = recordStars(save, ch, run); g.run = null; saveRun(LS, null);
      const starHtml = `<div class="endStars" aria-label="${rs.s} of 3 stars">${starStr(rs.s)}</div><div class="small endRun">${STAR_RULES.map((t, i) => `<span class="${rs.got[i] ? 'ok' : 'no'}">${rs.got[i] ? '★' : '☆'} ${t}</span>`).join('')}</div><div class="small">${run ? 'Time ' + fmtT(run.t) + ' · Damage taken ' + Math.round(run.dmg) + ' · Deaths ' + (run.deaths | 0) + ' · ' + DIFF[run.diff].name : ''}${rs.newBest && save.stars[ch] && run ? ' · <b>New best!</b>' : ''}</div>`;
      if (g.replay) { save.rp = null; writeSave(LS, save); state = 'ending'; g.paused = true; $('#endStats').innerHTML = starHtml; $('#endH').textContent = 'Replay complete · Chapter ' + ch + ' · ' + C[ch].title; $('#endQ').textContent = C[ch].endQuote; $('#endNext').textContent = 'Your story progress is unchanged. Best: ' + starStr(save.stars[ch].s) + (save.stars[ch].t ? ' in ' + fmtT(save.stars[ch].t) : '') + '.'; $('#btnEndNext').classList.add('hidden'); $('#btnEndSel').classList.remove('hidden'); showScreen('#ending'); { const ep = $('#ending .panel'); if (ep) ep.scrollTop = 0; } audio.setMood('sad'); return; }
      $('#btnEndSel').classList.add('hidden');
      save.done = true; if (ch >= 2) save.done2 = true; try { dispatchEvent(new CustomEvent('atq:chapter', { detail: { ch } })); } catch (e) { /* AQG-META */ } save.maxCh = Math.max(save.maxCh || 1, nx); save.ch = nx; save.step = last ? LAST_STORY_STEP : CH_START[nx]; writeSave(LS, save); state = 'ending'; g.paused = true; $('#endStats').innerHTML = starHtml + `<div class="small">Kills: ${save.kills} · Level ${save.level} · Cash $${save.cash} · Comic pages ${save.pages.length}/${TOTAL_PAGES}</div>`;
      $('#endH').textContent = 'End of Chapter ' + ch + ' · ' + C[ch].title; $('#endQ').textContent = C[ch].endQuote; $('#endNext').textContent = last ? (C[ch].nextTeaser || 'To be continued — Chapter ' + (ch + 1) + ' coming soon.') : 'Chapter ' + (ch + 1) + ' · ' + C[ch + 1].title + ' is unlocked. Your level, cash and weapons carry over.'; $('#btnEndNext').textContent = 'Continue to Chapter ' + nx; $('#btnEndNext').classList.toggle('hidden', last); showScreen('#ending'); { const ep = $('#ending .panel'); if (ep) ep.scrollTop = 0; } audio.setMood('sad'); };
    try { trackGame(g, i => i === SURVIVAL_STEP); } catch (e) { console.warn('leaderboard tracking off', e); }
    try { hookGame(g); } catch (e) { console.warn('lifetime tracking off', e); }
    try { tnHookGame(g); } catch (e) { console.warn('tournament tracking off', e); }
    try { attachDailies(g); } catch (e) { console.warn('dailies tracking off', e); }
    try { attachWeekly(g); } catch (e) { console.warn('weekly tracking off', e); }
    try { attachRewards(g); } catch (e) { console.warn('rewards tracking off', e); }
    try { onTutReady(g); } catch (e) { /* ignore */ }
    if (dropStory) { try { if (g.evictForTown) g.evictForTown(); } catch (e) { /* ignore */ } game = null; gamePromise = null; if (!quiet) hideLoading(); return null; } game = g; if (window.__atqQualToast && g.toast) { g.toast(window.__atqQualToast, 4.5); window.__atqQualToast = null; } if (!quiet) hideLoading(); return g; })().catch(e => { gamePromise = null; console.error(e); try { hideLoading(); } catch (x) {} try { window.__atqShowErr && window.__atqShowErr('The game could not finish loading.<br><small>' + String((e && e.message) || e).slice(0, 140) + '</small>'); } catch (x) {} throw e; });
  return gamePromise; }
function isNativeApp() { try { return !!(window.Capacitor && (window.Capacitor.isNativePlatform ? window.Capacitor.isNativePlatform() : window.Capacitor.isNative)); } catch (e) { return false; } }
function isIOS() { try { const ua = navigator.userAgent || ''; if (/iP(hone|ad|od)/.test(ua)) return true; if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true; const cap = window.Capacitor; if (cap && cap.getPlatform && cap.getPlatform() === 'ios') return true; return false; } catch (e) { return false; } }
function isAndroid() { if (isIOS()) return false; try { const cap = window.Capacitor; if (cap && cap.getPlatform) { const p = cap.getPlatform(); if (p === 'android') return true; if (p === 'ios') return false; } return /Android/i.test(navigator.userAgent || ''); } catch (e) { return /Android/i.test(navigator.userAgent || ''); } }
function lockLandscape() { try { const o = screen.orientation, lock = o && o.lock; if (lock) Promise.resolve(lock.call(o, 'landscape')).catch(() => {}); } catch (e) {} }
function goLandscape() {
  if (document.body.dataset.dev !== 'touch') return;
  // v1.9.109: lock the Android APK immediately (no fullscreen). v1.9.110: Android Chrome still needs a tap + fullscreen before lock will work. iOS is unchanged.
  if (isNativeApp()) { lockLandscape(); return; }
  if (isIOS()) {
    try { const d = document.documentElement, rq = d.requestFullscreen || d.webkitRequestFullscreen; const p = !document.fullscreenElement && rq ? rq.call(d, { navigationUI: 'hide' }) : null; Promise.resolve(p).then(() => lockLandscape()).catch(() => {}); } catch (e) {}
    return;
  }
  try { const d = document.documentElement, rq = d.requestFullscreen || d.webkitRequestFullscreen; const p = !document.fullscreenElement && rq ? rq.call(d, { navigationUI: 'hide' }) : null; Promise.resolve(p).then(() => lockLandscape()).catch(() => {}); } catch (e) {}
}
let _sizeShim = false, _iwGet = null, _ihGet = null;
function cssLand() { return document.documentElement.classList.contains('atq-css-land'); }
function nativeInner() {
  const w = _iwGet ? _iwGet.call(window) : window.innerWidth, h = _ihGet ? _ihGet.call(window) : window.innerHeight;
  return { w, h };
}
// Visible portrait box: visualViewport (Custom Tab / toolbar / URL bar), not screen.* and not 100vh.
function visBox() {
  const vv = window.visualViewport;
  if (vv && vv.width && vv.height) return { pw: vv.width, ph: vv.height, ox: vv.offsetLeft || 0, oy: vv.offsetTop || 0 };
  const n = nativeInner();
  return { pw: n.w, ph: n.h, ox: 0, oy: 0 };
}
function landBox() {
  const v = visBox(), lw = Math.max(v.pw, v.ph), lh = Math.min(v.pw, v.ph);
  return { ...v, lw, lh };
}
function installSizeShim() {
  if (_sizeShim) return; _sizeShim = true;
  const iw = Object.getOwnPropertyDescriptor(window, 'innerWidth') || Object.getOwnPropertyDescriptor(Window.prototype, 'innerWidth');
  const ih = Object.getOwnPropertyDescriptor(window, 'innerHeight') || Object.getOwnPropertyDescriptor(Window.prototype, 'innerHeight');
  if (!iw || !iw.get || !ih || !ih.get) return;
  _iwGet = iw.get; _ihGet = ih.get;
  try {
    Object.defineProperty(window, 'innerWidth', { configurable: true, enumerable: true, get() { const L = landBox(); return cssLand() ? L.lw : _iwGet.call(this); } });
    Object.defineProperty(window, 'innerHeight', { configurable: true, enumerable: true, get() { const L = landBox(); return cssLand() ? L.lh : _ihGet.call(this); } });
  } catch (e) { /* some WebViews may freeze the native getter */ }
  window.__atqView = () => { const L = landBox(); return cssLand() ? { w: L.lw, h: L.lh } : { w: L.pw, h: L.ph }; };
  // Viewport (clientX/Y) -> landscape body coordinates when CSS-rotate is on.
  window.__atqPtr = (cx, cy) => { if (!cssLand()) return { x: cx, y: cy }; const L = landBox(); return { x: cy - L.oy, y: L.pw - (cx - L.ox) }; };
  window.__atqDlt = (dx, dy) => cssLand() ? { x: dy, y: -dx } : { x: dx, y: dy };
}
function applyCssLandscape() {
  const root = document.documentElement;
  if (isIOS()) {
    root.classList.remove('atq-css-land');
    ['--atq-pw','--atq-ph','--atq-lw','--atq-lh','--atq-ox','--atq-oy'].forEach(k => root.style.removeProperty(k));
    const gl = document.getElementById('gl'); if (gl) { gl.style.width = ''; gl.style.height = ''; }
    return false;
  }
  const on = !!(isAndroid() && matchMedia('(orientation: portrait)').matches);
  root.classList.toggle('atq-css-land', on);
  if (on) {
    const L = landBox();
    root.style.setProperty('--atq-pw', L.pw + 'px');
    root.style.setProperty('--atq-ph', L.ph + 'px');
    root.style.setProperty('--atq-lw', L.lw + 'px');
    root.style.setProperty('--atq-lh', L.lh + 'px');
    root.style.setProperty('--atq-ox', L.ox + 'px');
    root.style.setProperty('--atq-oy', L.oy + 'px');
    sizeGlCanvas(L.lw, L.lh);
  } else {
    ['--atq-pw','--atq-ph','--atq-lw','--atq-lh','--atq-ox','--atq-oy'].forEach(k => root.style.removeProperty(k));
    const gl = document.getElementById('gl'); if (gl) { gl.style.width = ''; gl.style.height = ''; }
  }
  return on;
}
function installAndroidLandscape() {
  if (isIOS()) return;
  installSizeShim();
  let applying = false;
  const apply = () => {
    if (applying) return;
    applying = true;
    try {
      applyCssLandscape();
      try { dispatchEvent(new Event('resize')); } catch (e) {}
    } finally { applying = false; }
  };
  apply();
  [200, 800, 2000].forEach(ms => setTimeout(apply, ms));
  addEventListener('resize', apply);
  addEventListener('orientationchange', () => setTimeout(apply, 60));
  try { screen.orientation && screen.orientation.addEventListener('change', () => setTimeout(apply, 60)); } catch (e) {}
  try {
    const vv = window.visualViewport;
    if (vv) { vv.addEventListener('resize', apply); vv.addEventListener('scroll', apply); }
  } catch (e) {}
  // v1.9.110: first tap anywhere on Android (site or PWA) requests fullscreen then locks landscape
  const onGesture = () => { goLandscape(); setTimeout(apply, 80); };
  ['pointerdown', 'touchend', 'click'].forEach(ev => addEventListener(ev, onGesture, { capture: true, passive: true }));
}
// v1.9.163 (AQG-87): iPhone Safari / home-screen app sometimes leaves a black strip under the game
// (iOS 26+ fixed-container gap, and the home-screen viewport staying short after the chat keyboard closes).
// Size the game root to the real visible screen in px instead of trusting a short layout viewport.
let _iosFill = null;
function iosStandalone() { try { return !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches); } catch (e) { return false; } }
function iosFillBox() {
  const n = nativeInner(), vv = window.visualViewport, de = document.documentElement;
  let w = Math.max(n.w, de ? de.clientWidth : 0), h = Math.max(n.h, de ? de.clientHeight : 0);
  if (vv && vv.height) { w = Math.max(w, Math.round(vv.width)); h = Math.max(h, Math.round(vv.height + (vv.offsetTop || 0))); }
  const kb = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (iosStandalone() && !kb) {
    // Home-screen app is drawn edge to edge (viewport-fit=cover + black-translucent), so the screen is the view.
    const a = Math.max(screen.width || 0, screen.height || 0), b = Math.min(screen.width || 0, screen.height || 0);
    const land = w > h;
    if (a && b) { const sw = land ? a : b, sh = land ? b : a; if (Math.abs(sw - w) <= 2) h = Math.max(h, sh); }
  }
  return { w, h };
}
function applyIosFill() {
  const root = document.documentElement; const B = iosFillBox(); _iosFill = B;
  root.classList.add('atq-ios-fill');
  root.style.setProperty('--atq-fw', B.w + 'px'); root.style.setProperty('--atq-fh', B.h + 'px');
  return B;
}
function installIosFill() {
  if (!isIOS()) return;
  const iw = Object.getOwnPropertyDescriptor(window, 'innerWidth') || Object.getOwnPropertyDescriptor(Window.prototype, 'innerWidth');
  const ih = Object.getOwnPropertyDescriptor(window, 'innerHeight') || Object.getOwnPropertyDescriptor(Window.prototype, 'innerHeight');
  if (iw && iw.get && ih && ih.get && !_iwGet) {
    _iwGet = iw.get; _ihGet = ih.get;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, enumerable: true, get() { return _iosFill ? _iosFill.w : _iwGet.call(this); } });
      Object.defineProperty(window, 'innerHeight', { configurable: true, enumerable: true, get() { return _iosFill ? _iosFill.h : _ihGet.call(this); } });
    } catch (e) { /* frozen getter: CSS vars still fill */ }
  }
  let applying = false, last = '';
  const apply = () => {
    if (applying) return; applying = true;
    try { const B = applyIosFill(); const k = B.w + 'x' + B.h; if (k !== last) { last = k; try { dispatchEvent(new Event('resize')); } catch (e) {} } }
    finally { applying = false; }
  };
  apply();
  [150, 600, 1500].forEach(ms => setTimeout(apply, ms));
  addEventListener('resize', apply);
  addEventListener('orientationchange', () => { [60, 300, 800].forEach(ms => setTimeout(apply, ms)); });
  try { screen.orientation && screen.orientation.addEventListener('change', () => setTimeout(apply, 60)); } catch (e) {}
  try { const vv = window.visualViewport; if (vv) { vv.addEventListener('resize', apply); vv.addEventListener('scroll', apply); } } catch (e) {}
  // After the chat keyboard closes, nudge iOS back to the top so the view isn't left scrolled/short.
  addEventListener('focusout', () => { setTimeout(() => { try { if (!document.activeElement || !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) window.scrollTo(0, 0); } catch (e) {} apply(); }, 120); [500, 1200].forEach(ms => setTimeout(apply, ms)); }, true);
  addEventListener('pageshow', apply); document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(apply, 100); });
  window.__atqIosFill = () => ({ ...iosFillBox(), native: nativeInner(), standalone: iosStandalone() });
}
function isStandalonePwa() {
  try { if (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches)) return true; } catch (e) {}
  try { if (navigator.standalone) return true; } catch (e) {}
  return false;
}
function isInAppBrowser() {
  const ua = navigator.userAgent || '';
  if (/; wv\)/.test(ua)) return true;
  if (/\b(FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|TikTok|Bytedance|MicroMessenger|WhatsApp|Pinterest)\b/i.test(ua)) return true;
  if (/^android-app:\/\//i.test(document.referrer || '')) return true;
  return false;
}

function sizeGlCanvas(lw, lh) {
  const gl = document.getElementById('gl');
  if (!gl || !lw || !lh) return;
  gl.style.width = lw + 'px';
  gl.style.height = lh + 'px';
  // Before the renderer boots, the default 300x150 buffer is composited as a small strip
  // inside the rotated body. Set the drawing buffer to the visible landscape size first.
  // Do not reset width/height once the game has already sized it (that would drop the GL context).
  if (gl.width <= 300 || gl.height <= 150) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    gl.width = Math.max(1, Math.round(lw * dpr));
    gl.height = Math.max(1, Math.round(lh * dpr));
  }
}
function syncRotateBtn() {
  const btn = document.getElementById('btnRotate');
  if (!btn) return;
  if (isIOS() || isNativeApp() || !isAndroid()) { btn.classList.add('hidden'); return; }
  const menu = Array.from(document.querySelectorAll('.screen')).some(s => !s.classList.contains('hidden'));
  const studioOn = document.getElementById('studio') && !document.getElementById('studio').classList.contains('hidden');
  const inTown = document.body.classList.contains('mptown');
  btn.classList.toggle('hidden', !menu || studioOn || inTown);
}
function installRotateButton() {
  if (isIOS() || isNativeApp() || !isAndroid()) return;
  const btn = document.getElementById('btnRotate');
  if (!btn) return;
  btn.addEventListener('click', ev => {
    ev.preventDefault();
    ev.stopPropagation();
    goLandscape();
    applyCssLandscape();
    try { dispatchEvent(new Event('resize')); } catch (e) {}
  });
  syncRotateBtn();
  // AQG-88: screens are often hidden with classList directly (title -> multiplayer town, studio, etc.), which skipped
  // syncRotateBtn and left the Rotate pill on top of the in-game eye / pause buttons while playing. Re-check on any screen change.
  try { const mo = new MutationObserver(() => { try { syncRotateBtn(); } catch (e) {} }); document.querySelectorAll('.screen, #studio').forEach(s => mo.observe(s, { attributes: true, attributeFilter: ['class'] })); mo.observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
}

function installPwaPrompt() {
  // AQG-158: the old Android-only "Install app" pill is now the always-visible "Get the App" guide
  // (iPhone + Android steps, Chrome Install Now, direct APK). src/ui/getApp.js owns the button and
  // captures beforeinstallprompt itself, so nothing here shows or hides it anymore.
  installGetApp();
  try { installShareQr(); } catch (e) { console.warn('share qr', e); }
}
async function play(step, o = {}) {
  const myGen = ++playGen;
  dropStory = false;
  try { audio.cancelSting && audio.cancelSting(); } catch (e) {}
  // Chapter 1 opening video (atq-backstory.mp4) plays every time Chapter 1 starts from the beginning
  // (New Game, Chapter Select on Ch 1, or Continue at step 0). Not on app launch, not mid-chapter, not other chapters.
  // ?noprologue=1 skips it so test:ctl and other step=0 harnesses can enter gameplay directly.
  const skipOpen = /[?&]noprologue=1/.test(location.search) || !!o.skipPrologue;
  const ch1Start = !o.tutorial && !o.survPick && step !== SURVIVAL_STEP && chOf(step || 0) === 1 && (step || 0) === 0;
  const wantOpen = !skipOpen && !!(o.prologue || ch1Start);
  goLandscape(); showScreen(null); $('#hud').classList.add('hidden'); $('#touch').classList.add('hidden');
  if (wantOpen) {
    state = 'loading';
    hideLoading();
    try {
      audio._stopTrack && audio._stopTrack('menu', 0.2);
      audio._stopTrack && audio._stopTrack('loading', 0.2);
      if (audio.windG && audio.ctx) audio.windG.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.15);
    } catch (e) {}
    await playIntroThen({ hasGesture: !o.prologue });
    if (myGen !== playGen) return;
    try { LS.setItem('atq_prologue_seen', '1'); } catch (e) {}
  }
  const glC = $('#gl'); if (glC) glC.style.display = '';
  $('#stage').classList.remove('hidden'); state = 'loading';
  const showChLoad = () => { if (step === SURVIVAL_STEP) showLoading({ message: 'SURVIVAL', title: 'Endless waves' }); else { const ch = chOf(step || 0); showLoading({ ch, title: (CHAPTERS[ch] && CHAPTERS[ch].title) || 'Riverside' }); } };
  const firstLoad = !game && !gamePromise;
  showChLoad(); await yieldPaint();
  if (myGen !== playGen) return;
  if (firstLoad) setProgressRange(0, 0.58);
  let g;
  try { g = await ensureGame(); } catch (e) { if (myGen === playGen) { hideLoading(); toTitle(); } return; }
  if (myGen !== playGen) { try { g && g.leave && g.leave(); } catch (e) {} return; }
  if (!g) { hideLoading(); toTitle(); return; }
  g.save = save; g.settings = S; g.replay = o.replay || null; g.run = null; audio.init();
  setProgressRange(firstLoad ? 0.58 : 0, 1);
  if (step === SURVIVAL_STEP) showLoading({ message: 'SURVIVAL', title: 'Endless waves', reset: false });
  else { const ch = chOf(step || 0); showLoading({ ch, title: (CHAPTERS[ch] && CHAPTERS[ch].title) || 'Riverside', reset: false }); }
  await yieldPaint();
  if (myGen !== playGen) return;
  $('#hud').classList.add('hidden'); $('#touch').classList.add('hidden');
  try { await g.start(step, { overlay: true, survPick: o.survPick, survResume: !!o.survResume }); } catch (e) { console.error(e); /* v1.9.72: a failed start used to leave a dead, untappable screen; go back to the menu instead */ try { g.running = false; } catch (x) {} if (myGen === playGen) { hideLoading(); toTitle(); try { window.__atqShowErr && window.__atqShowErr('That mode could not start.<br><small>' + String((e && e.message) || e).slice(0, 120) + '</small>'); } catch (x) {} } return; }
  if (myGen !== playGen) { try { g.leave(); } catch (e) {} return; }
  await yieldPaint();
  if (myGen !== playGen) { try { g.leave(); } catch (e) {} return; }
  hideLoading(); state = 'play';
  $('#hud').classList.remove('hidden'); $('#touch').classList.toggle('hidden', !(matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window));
  try { onTutReady(g); } catch (e) { /* ignore */ }
  if (isAway()) pause(); }
function inGameplay() { if (state === 'play') return true; if (game && game.running && (game.pro || state === 'loading')) return true; return false; }
function fromPauseMenu() { return state === 'paused' || (state === 'photo' || ['shop', 'inv', 'settings', 'custom'].includes(state) && back === '#pause'); }
function pause() {
  if (!game) return;
  if (state === 'paused' || fromPauseMenu()) { game.paused = true; return; }
  if (!inGameplay()) return;
  state = 'paused'; game.paused = true;
  if (document.pointerLockElement) document.exitPointerLock();
  try { game.checkpoint && game.checkpoint(); } catch (e) {}
  try { writeSave(LS, save); } catch (e) {}
  try { import('./mp/cloud.js').then(m => m.flushCloudSave && m.flushCloudSave()).catch(() => {}); } catch (e) {}
  showScreen('#pause'); back = '#pause';
}
function resume() { state = 'play'; showScreen(null); try { audio.resumeAll(); } catch (e) {} if (game) { game.paused = false; game.last = performance.now(); } }
addEventListener('keydown', e => { audio.init(); if (state === 'photo') { e.__atqHandled = 1; if (e.key === 'Escape') photoClose(game); return; } if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && state !== 'play') { e.__atqHandled = 1; /* v1.9.90: the game's own key listener must not re-pause on this same press */ if (settingsFrom === 'town' && !$('#settings').classList.contains('hidden')) { settingsFrom = null; showScreen(null); try { window.__mpTown && window.__mpTown.reopenPause && window.__mpTown.reopenPause(); } catch (err) {} return; } if (settingsFrom === 'online' && !$('#settings').classList.contains('hidden')) { settingsFrom = null; showScreen('#online'); return; } if (state === 'paused') resume(); else if (['shop', 'inv', 'settings'].includes(state) && back === '#pause') { state = 'paused'; showScreen('#pause'); } }
  if ((e.key === 'i' || e.key === 'I' || e.key === 'Tab') && state === 'play') { e.preventDefault(); pause(); openInv(); } });
addEventListener('pointerdown', () => audio.init());
// v1.5.1 tap-to-unlock: iOS only unlocks Web Audio from touchend/click, so resume (plus a 1-sample buffer) on each tap until 'running'. Respects the silent switch.
function unlockAudio() {
  try {
    const vis = !document.hidden && document.visibilityState !== 'hidden';
    // v1.9.136: if a stale leaveApp() left _bgSuspended on while the app is
    // actually visible (common on Android WebView blur), recover so the tap
    // can start WebAudio again instead of being ignored.
    if (audio._bgSuspended && vis) { try { audio.resumeAll(); } catch (e) {} }
    if (audio._bgSuspended) return;
    audio.unlock ? audio.unlock() : audio.init();
  } catch (e) {}
}
['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'].forEach(ev => addEventListener(ev, unlockAudio, { capture: true, passive: true }));
// v1.9.31: pause + mute when the app is backgrounded (visibility, pagehide/blur, Capacitor pause).
const MENU_STATES = ['title', 'settings', 'credits', 'chapters', 'controls', 'boot', 'ending', 'dead'];
onAppLeave(() => {
  try { audio.suspendAll(); } catch (e) {}
  try { import('./mp/cloud.js').then(m => m.flushCloudSave && m.flushCloudSave()).catch(() => {}); } catch (e) {}
  if (inGameplay()) pause();
  else if (fromPauseMenu() && game) game.paused = true;
});
onAppReturn(() => {
  // v1.9.136: always recover the audio graph when the app is visible again.
  // Town still opens its own pause menu, but skipping resumeAll here used to
  // leave _bgSuspended true so later unlock() taps were ignored.
  try { audio.resumeAll(); } catch (e) {}
  if (window.__mpTown) return;
  if (game && game.paused) game.last = performance.now();
  const menu = MENU_STATES.includes(state) || (['shop', 'inv', 'custom', 'settings'].includes(state) && back !== '#pause');
  if (menu) {
    try { if (state === 'title' || state === 'settings' || state === 'credits' || state === 'chapters' || state === 'controls' || state === 'boot') audio.setMood('menu'); } catch (e) {}
  }
});
installBgListeners();


function currentOutfitId() { try { const sel = JSON.parse(LS.getItem('atq3.look') || 'null'); if (sel && sel.outfit) return sel.outfit; } catch (e) {} return 'classic'; }
let _outfits = null, _outfitMap = null;
async function loadOutfits() {
  if (_outfits) return { OUTFITS: _outfits, OUTFIT: _outfitMap };
  const m = await import('./game/looks.js');
  _outfits = m.OUTFITS; _outfitMap = m.OUTFIT;
  return { OUTFITS: _outfits, OUTFIT: _outfitMap };
}
async function applyStoreOutfit(id) {
  save.outfits = [...new Set(['classic', ...(save.outfits || []), id])];
  let sel = { outfit: id, parts: {} };
  try { sel = Object.assign({}, JSON.parse(LS.getItem('atq3.look') || '{}') || {}, { outfit: id, parts: {} }); } catch (e) { sel = { outfit: id, parts: {} }; }
  try { LS.setItem('atq3.look', JSON.stringify(sel)); } catch (e) {}
  try {
    const SL = await import('./mp/storeLook.js');
    const chars = await import('./mp/chars.js');
    const { OUTFIT } = await loadOutfits();
    const cur = chars.playableBase(chars.getPlayLook());
    const L = SL.patchLook(cur, sel, 'outfit', OUTFIT);
    L.outfit = id;
    L.name = cur.name || L.name;
    L.voice = cur.voice || L.voice;
    if (cur.exclusive) L.exclusive = cur.exclusive;
    L.exact = true;
    chars.commitAppearance(L, { outfit: id, parts: {} });
    try { if (game && game.refreshShopVisuals) game.refreshShopVisuals(); } catch (e) {}
  } catch (e) { console.warn('outfit', e); }
}
async function applyStorePiece(slot, id, opts = {}) {
  if (id && id !== 'none') save.cosmetics = [...new Set([...(save.cosmetics || []), id])];
  let sel = { parts: {} };
  try { sel = Object.assign({ parts: {} }, JSON.parse(LS.getItem('atq3.look') || '{}') || {}); } catch (e) { sel = { parts: {} }; }
  sel.parts = Object.assign({}, sel.parts || {}); sel.parts[slot] = id;
  if (opts.mirror) sel.parts[opts.mirror] = id;
  if (slot === 'glasses') sel.glasses = id !== 'none' && !!id;
  try { LS.setItem('atq3.look', JSON.stringify(sel)); } catch (e) {}
  try {
    const SL = await import('./mp/storeLook.js');
    const chars = await import('./mp/chars.js');
    const { OUTFIT } = await loadOutfits();
    const cur = chars.playableBase(chars.getPlayLook());
    const only = { [slot]: id };
    if (opts.mirror) only[opts.mirror] = id;
    const L = SL.patchLook(cur, { parts: only }, 'clothes', OUTFIT);
    L.name = cur.name || L.name;
    L.outfit = cur.outfit || sel.outfit;
    L.voice = cur.voice || L.voice;
    if (cur.exclusive) L.exclusive = cur.exclusive;
    L.exact = true;
    chars.commitAppearance(L, { outfit: L.outfit, parts: sel.parts, glasses: sel.glasses });
    try { if (game && game.refreshShopVisuals) game.refreshShopVisuals(); } catch (e) {}
  } catch (e) { console.warn('cosmetic', e); }
}
function equipStoreArmor(id) {
  save.armors = [...new Set([...(save.armors || []), id])];
  save.armor = id;
  try { if (window.__mpTown && window.__mpTown.applyArmor) window.__mpTown.applyArmor(); } catch (e) {}
  try { if (game && game.refreshShopVisuals) game.refreshShopVisuals(); } catch (e) {}
}

// ---------- shop ----------
let shopTab = 'guns', shopClothesSub = 'outfits', shopOverlay = false, shopOnClose = null;
function closeTownShop() {
  const el = $('#shop'); if (!el) return;
  el.classList.add('hidden'); el.classList.remove('town-overlay');
  const bc = $('#btnShopCustom'); if (bc) bc.style.display = '';
  shopOverlay = false; const cb = shopOnClose; shopOnClose = null; if (cb) try { cb(); } catch (e) {}
}
function openShop() { shopOverlay = false; shopOnClose = null; const bc = $('#btnShopCustom'); if (bc) bc.style.display = ''; state = 'shop'; renderShop(); showScreen('#shop'); }
function openTownShop(onClose) {
  shopOverlay = true; shopOnClose = onClose || null;
  const el = $('#shop'); el.classList.remove('hidden'); el.classList.add('town-overlay');
  const bc = $('#btnShopCustom'); if (bc) bc.style.display = 'none';
  renderShop();
}
function renderShop() {
  const title = $('#shopTitle'); if (title) title.textContent = shopOverlay ? 'Store' : 'Armory';
  const blurb = $('#shopBlurb'); if (blurb) blurb.textContent = shopOverlay
    ? 'Buy guns, melee and swords, ammo, med kits, grenades, armor and clothes with your shared in-game cash. No real-money purchases.'
    : 'Spend shared in-game cash on guns, melee, ammo, gear and clothes. In-game money only — there are no real-money purchases in this game.';
  const ar = ARMOR[save.armor];
  $('#shopCash').innerHTML = `Cash: $${save.cash}  ·  Level ${save.level}` + (ar ? ` <span class="armtag">· ${ar.name} (−${Math.round(ar.absorb * 100)}% dmg)</span>` : '');
  if (shopTab === 'sup') shopTab = 'ammo';
  const tabs = [['guns', 'Guns'], ['melee', 'Melee'], ['ammo', 'Ammo'], ['gear', 'Gear'], ['clothes', 'Clothes'], ['up', 'Upgrades']];
  $('#shopTabs').innerHTML = ''; tabs.forEach(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.className = shopTab === k ? 'on' : ''; b.onclick = () => { shopTab = k; renderShop(); }; $('#shopTabs').appendChild(b); });
  const L = $('#shopList'); L.innerHTML = ''; const card = (html, btns, eq) => { const d = document.createElement('div'); d.className = 'gi' + (eq ? ' eq' : ''); d.innerHTML = html; btns.forEach(([t, fn, dis]) => { const b = document.createElement('button'); b.textContent = t; b.disabled = !!dis; b.onclick = () => { const r = fn(); writeSave(LS, save); audio.pickup(); if (shopOverlay && window.__mpTown && window.__mpTown.seedLoadout) try { window.__mpTown.seedLoadout(); } catch (e) {} Promise.resolve(r).finally(() => renderShop()); }; d.appendChild(b); }); L.appendChild(d); };
  const buy = (n) => { if (save.cash < n) return false; save.cash -= n; return true; };
  if (shopTab === 'guns' || shopTab === 'melee') WEAPON_ORDER.filter(id => (WEAPONS[id].type === 'gun') === (shopTab === 'guns') && id !== 'fists').forEach(id => { const w = WEAPONS[id], s = stat(save, id), own = save.owned.includes(id);
    const st = w.type === 'gun' ? `DMG ${Math.round(s.dmg)}${w.pellets ? '×' + w.pellets : ''} · MAG ${s.mag} · RLD ${s.reload.toFixed(1)}s · ${w.auto ? 'auto' : 'semi'} · ${w.ammo || ''} ammo` : `DMG ${Math.round(s.dmg)} · ${w.sever ? 'can sever limbs' : 'blunt'}${w.bonk ? ' · BONK' : ''}${w.pry ? ' · pries doors' : ''}${w.blade ? ' · blade' : ''}`;
    const lockCh = !shopOverlay && w.ch && !(save.done || (save.ch || 1) >= w.ch); const btns = lockCh ? [['Chapter ' + w.ch + ' unlock', () => {}, true]] : own ? [[save.cur === id ? 'Equipped' : 'Equip', () => { save.cur = id; if (game && !shopOverlay && state !== 'title') game.equip(id, true); if (shopOverlay && window.__mpTown && window.__mpTown.equipWeapon) try { window.__mpTown.seedLoadout && window.__mpTown.seedLoadout(); window.__mpTown.equipWeapon(id); } catch (e) {} }, save.cur === id]] : [[w.price ? `Buy $${w.price}` : 'Take (free)', () => { if (!w.price || buy(w.price)) { if (!save.owned.includes(id)) save.owned.push(id); if (w.type === 'gun') save.mags[id] = s.mag; save.cur = id; if (game && !shopOverlay && state !== 'title' && game.equip) game.equip(id, true); if (shopOverlay && window.__mpTown && window.__mpTown.equipWeapon) try { window.__mpTown.seedLoadout && window.__mpTown.seedLoadout(); window.__mpTown.equipWeapon(id); } catch (e) {} } }, !!(w.price && save.cash < w.price)]];
    card(`<b>${w.name}</b><div class="st">${st}</div><div class="small">${w.desc || ''}</div>`, btns, save.cur === id); });
  if (shopTab === 'up') { const owned = WEAPON_ORDER.filter(id => save.owned.includes(id) && id !== 'fists'); if (!owned.length) L.innerHTML = '<p class="small">Find or buy a weapon first.</p>';
    owned.forEach(id => { const w = WEAPONS[id]; const u = save.up[id] = save.up[id] || {}; const keys = w.type === 'gun' ? ['dmg', 'mag', 'rel', 'acc'] : ['dmg'];
      card(`<b>${w.name}</b><div class="st">${keys.map(k => `${UPGRADES[k].name} ${u[k] || 0}/${UPGRADES[k].max}`).join(' · ')}</div>`, keys.map(k => { const lv = u[k] || 0, c = upCost(id, k, lv); return [lv >= UPGRADES[k].max ? `${UPGRADES[k].name} MAX` : `${UPGRADES[k].name} $${c}`, () => { if (buy(c)) { u[k] = lv + 1; if (game) game.ws = stat(save, save.cur); } }, lv >= UPGRADES[k].max || save.cash < c]; })); }); }
  if (shopTab === 'ammo') Object.entries(AMMO_SHOP).filter(([k]) => k !== 'grenade' && k !== 'med').forEach(([k, a]) => { const have = save.ammo[k] || 0;
    card(`<b>${a.name}</b><div class="st">You have: ${have}</div>`, [[`Buy $${a.price}`, () => { if (buy(a.price)) save.ammo[k] = (save.ammo[k] || 0) + a.n; }, save.cash < a.price]]); });
  if (shopTab === 'gear') {
    const sup = [['med', AMMO_SHOP.med], ['grenade', AMMO_SHOP.grenade]];
    sup.forEach(([k, a]) => { if (!a) return; const have = k === 'grenade' ? save.grenades : save.meds;
      card(`<b>${a.name}</b><div class="st">You have: ${have}</div>`, [[`Buy $${a.price}`, () => { if (buy(a.price)) { if (k === 'grenade') save.grenades += a.n; else save.meds += a.n; } }, save.cash < a.price]]); });
    ARMOR_ORDER.forEach(id => { const a = ARMOR[id], own = (save.armors || []).includes(id) || save.armor === id, eq = save.armor === id;
      const btns = own ? [[eq ? 'Equipped' : 'Equip', () => equipStoreArmor(id), eq]] : [[`Buy $${a.price}`, () => { if (buy(a.price)) equipStoreArmor(id); }, save.cash < a.price]];
      card(`<b>${a.name}</b><div class="st arm">Reduces damage by ${Math.round(a.absorb * 100)}%</div><div class="small">${a.desc}</div>`, btns, eq); });
    const bagNote = document.createElement('div'); bagNote.className = 'gi'; bagNote.style.gridColumn = '1 / -1';
    bagNote.innerHTML = '<b>Bags</b><div class="st">A back accessory — they never change your character\'s look, including Play as Keem. Anyone can buy them with shared cash. Higher tiers hold more.</div>';
    L.appendChild(bagNote);
    const applyBag = () => { try { if (window.__mpTown && window.__mpTown.applyShopBag) window.__mpTown.applyShopBag(); } catch (e) { /* visual */ } try { if (game && game.refreshShopVisuals) game.refreshShopVisuals(); } catch (e) { /* visual */ } };
    const have = new Set(ownedBagIds(save)); const best = bestBagTier(save);
    BAG_TIERS.forEach(t => {
      const own = have.has(t.id) || (best && t.cap <= best.cap);
      const cap = bagCapText(t.cap);
      const eq = !!(best && best.id === t.id);
      const st = own ? (eq ? `Owned · ${cap} kg · your bag` : `Owned · ${cap} kg`) : `${cap} kg capacity`;
      const btns = own
        ? [[eq ? 'Using' : 'Owned', () => {}, true]]
        : [[`Buy $${t.price}`, () => { if (buy(t.price) && buyBagTier(save, t.id)) applyBag(); }, save.cash < t.price]];
      card(`<b>${t.name}</b><div class="st">${st}</div><div class="small">${t.desc}</div>`, btns, eq);
    });
    if (hasShopBag(save)) {
      const sh = document.createElement('div'); sh.className = 'gi'; sh.style.gridColumn = '1 / -1'; sh.innerHTML = '<b>Style</b><div class="st">Same bag, different shape. Fits every character. You can also change this in My Character → Gear.</div>'; L.appendChild(sh);
      BAG_STYLES.forEach(s => {
        const eq = (save.bagStyle || 'backpack') === s.id;
        card(`<b>${s.name}</b><div class="st">${eq ? 'Wearing now' : 'Style'}</div>`, [[eq ? 'Wearing' : 'Wear', () => { if (setBagStyle(save, s.id)) applyBag(); }, eq]], eq);
      });
      const resolved = bagColorsResolved(save);
      const ch = document.createElement('div'); ch.className = 'gi'; ch.style.gridColumn = '1 / -1'; ch.innerHTML = '<b>Bag colour</b><div class="st">Main fabric colour.</div>'; L.appendChild(ch);
      BAG_COLORS.forEach(c => {
        const eq = !save.bagColorHex && (save.bagColor || 'olive') === c.id;
        card(`<b>${c.name}</b><div class="st">${eq ? 'Wearing now' : 'Colour'}</div><div class="small"><span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${c.c};border:1px solid ${c.c};vertical-align:middle;margin-right:6px"></span></div>`, [[eq ? 'Wearing' : 'Wear', () => { if (setBagColor(save, c.id)) applyBag(); }, eq]], eq);
      });
      const ac = document.createElement('div'); ac.className = 'gi'; ac.style.gridColumn = '1 / -1'; ac.innerHTML = '<b>Strap / accent</b><div class="st">Straps, piping and pockets.</div>'; L.appendChild(ac);
      BAG_COLORS.forEach(c => {
        const eq = !save.bagAccentHex && (save.bagAccent || '') === c.id;
        card(`<b>${c.name}</b><div class="st">${eq ? 'Wearing now' : 'Accent'}</div><div class="small"><span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${c.c};border:1px solid ${c.c};vertical-align:middle;margin-right:6px"></span></div>`, [[eq ? 'Wearing' : 'Wear', () => { if (setBagAccent(save, c.id)) applyBag(); }, eq]], eq);
      });
      const mh = document.createElement('div'); mh.className = 'gi'; mh.style.gridColumn = '1 / -1'; mh.innerHTML = '<b>Material</b>'; L.appendChild(mh);
      BAG_MATS.forEach(m => {
        const eq = (save.bagMat || 'canvas') === m.id;
        card(`<b>${m.name}</b><div class="st">${eq ? 'Using now' : 'Material'}</div>`, [[eq ? 'Using' : 'Use', () => { if (setBagMat(save, m.id)) applyBag(); }, eq]], eq);
      });
      const matchOn = !!resolved.match;
      card(`<b>Match outfit</b><div class="st">${matchOn ? 'Colours matched to your current outfit' : 'Set the bag and straps to your outfit colours'}</div>`, [['Match outfit', () => {
        let look = null;
        try { const pr = window.__atqProfile && window.__atqProfile.getProfile && window.__atqProfile.getProfile(); look = pr && pr.look; } catch (e) { look = null; }
        if (!look) { try { look = JSON.parse(localStorage.getItem('atq.mp.look.v1') || 'null'); } catch (e) { look = null; } }
        if (matchBagToOutfit(save, look)) applyBag();
      }, matchOn]], matchOn);
    }
  }
  if (shopTab === 'clothes') {
    if (!_outfits) { L.innerHTML = '<p class="small">Loading clothes…</p>'; Promise.all([loadOutfits(), import('./mp/cosmetics.js')]).then(() => renderShop()); }
    else {
      import('./mp/cosmetics.js').then(COS => {
        if (shopTab !== 'clothes') return;
        L.innerHTML = '';
        const sub = document.createElement('div'); sub.className = 'tabs'; sub.style.margin = '0 0 8px';
        [['outfits', 'Outfits'], ['pieces', 'Clothes'], ['acc', 'Accessories']].forEach(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.className = shopClothesSub === k ? 'on' : ''; b.onclick = () => { shopClothesSub = k; renderShop(); }; sub.appendChild(b); });
        L.appendChild(sub);
        if (shopClothesSub === 'outfits') {
          const worn = currentOutfitId();
          const owned = new Set(['classic', ...(save.outfits || [])]);
          _outfits.forEach(o => {
            const own = !o.price || owned.has(o.id); let _parts = {}; try { _parts = JSON.parse(LS.getItem('atq3.look') || '{}').parts || {}; } catch (e) { _parts = {}; } const eq = worn === o.id && !Object.keys(_parts).length;
            const lockLv = !shopOverlay && o.lvl && (save.level || 1) < o.lvl;
            const btns = lockLv ? [['Level ' + o.lvl + ' unlock', () => {}, true]] : own ? [[eq ? 'Wearing' : 'Wear', () => applyStoreOutfit(o.id), eq]] : [[`Buy $${o.price}`, () => { if (buy(o.price)) return applyStoreOutfit(o.id); }, save.cash < o.price]];
            card(`<b>${o.name}</b><div class="st">${own ? (eq ? 'Wearing now' : 'Owned') : 'Outfit · in-game cash'}${o.lvl && !shopOverlay && !own ? ' · Lv ' + o.lvl : ''}</div>`, btns, eq);
          });
          return;
        }
        let selParts = {}; try { selParts = (JSON.parse(LS.getItem('atq3.look') || '{}').parts) || {}; } catch (e) { selParts = {}; }
        const curOf = slot => { const v = selParts[slot]; return v == null ? null : (typeof v === 'string' ? v : v.id); };
        const sections = shopClothesSub === 'pieces' ? COS.STORE_SECTIONS.filter(s => !s.acc) : COS.STORE_SECTIONS.filter(s => s.acc);
        sections.forEach(sec => {
          const h = document.createElement('p'); h.className = 'small'; h.style.margin = '10px 0 4px'; h.textContent = sec.title; L.appendChild(h);
          const rows = sec.items || COS.catalogEntries(sec.list);
          const list = [...rows];
          if (sec.slot !== 'top' && sec.slot !== 'pants' && sec.slot !== 'shoes') list.unshift(['none', 'None']);
          list.forEach(row => {
            const id = row[0], name = row[1] || COS.itemName(id); const p = COS.priceOf(id); const own = COS.ownedCosmetic(save, id);
            const eq = (id === 'none' ? (curOf(sec.slot) == null || curOf(sec.slot) === 'none') : curOf(sec.slot) === id) || (sec.slot === 'pierce' && Array.isArray(selParts.pierce) && selParts.pierce.includes(id));
            const btns = own || !p ? [[eq ? 'Wearing' : 'Wear', () => applyStorePiece(sec.slot, id, { mirror: sec.mirror }), eq]] : [[`Buy $${p}`, () => { if (buy(p)) { save.cosmetics = [...new Set([...(save.cosmetics || []), id])]; return applyStorePiece(sec.slot, id, { mirror: sec.mirror }); } }, save.cash < p]];
            card(`<b>${name}</b><div class="st">${own || !p ? (eq ? 'Wearing now' : (p ? 'Owned' : 'Free in the creator')) : 'In-game cash'}</div>`, btns, eq);
          });
        });
      });
    }
  }
}
// ---------- customizer ----------
// v1.9.28: story Keem always keeps his canon look. "My Character" opens the player PROFILE + character creator (src/mp/profileui.js):
// the player's own multiplayer survivor, paid for with the shared cash. Data lives behind src/mp/profile.js (getProfile / saveProfile).
async function openCustom(from) { back = from; state = 'profile';
  const { openProfileScreen } = await import('./mp/cloud.js'); await openProfileScreen('auto'); // same profile screen + Google cloud sync
  save = loadSave(LS) || save;
  if (from === '#pause') { try { if (game && game.survival && game.refreshSurvivorLook) await game.refreshSurvivorLook(); } catch (e) { /* surv */ } state = 'paused'; showScreen('#pause'); } else if (from === '#shop') openShop(); else { state = 'title'; showScreen('#title'); } }
// ---------- inventory ----------
function openInv() { state = 'inv'; renderInv(); showScreen('#inv'); }
function renderInv() { const s = save; const need = xpFor(s.level);
  $('#invStats').innerHTML = `Level ${s.level} · XP ${s.xp}/${need} · Cash $${s.cash} · Kills ${s.kills} · Comic pages ${s.pages.length}/${TOTAL_PAGES}` + (() => { try { return rankCardHTML(); } catch (e) { return ''; } })(); // AQG-127 career rank
  const L = $('#invList'); L.innerHTML = ''; const add = (h, btns = [], eq) => { const d = document.createElement('div'); d.className = 'gi' + (eq ? ' eq' : ''); d.innerHTML = h; btns.forEach(([t, fn]) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { fn(); writeSave(LS, save); renderInv(); }; d.appendChild(b); }); L.appendChild(d); };
  WEAPON_ORDER.filter(id => s.owned.includes(id)).forEach(id => { const w = WEAPONS[id]; add(`<b>${w.name}</b><div class="st">${w.type === 'gun' ? `Mag ${s.mags[id] ?? 0} · Reserve ${s.ammo[w.ammo] || 0} ${w.ammo}` : 'Melee'}</div>`, s.cur === id ? [] : [['Equip', () => { s.cur = id; if (game) game.equip(id, true); }]], s.cur === id); });
  add(`<b>Supplies</b><div class="st">Med kits ${s.meds} · Pipe grenades ${s.grenades}<br>9mm/.44 ${s.ammo.light || 0} · Shells ${s.ammo.shell || 0} · Rifle ${s.ammo.rifle || 0}</div>`, s.meds && game && back === '#pause' ? [['Use med kit (+50 HP)', () => game.heal()]] : []);
  add(`<b>Gear</b><div class="st">${s.items.includes('backpack') ? 'Backpack ✔' : 'No backpack yet'}${hasShopBag(s) ? ` · Bag ${bagCapText(bagCapOf(s))} kg` : ''}</div>`);
  add(`<b>Perks</b><div class="st">${PERKS.map((p, i) => p ? `${s.level >= i ? '✔' : '🔒'} Lv${i} ${p.name}: ${p.desc}` : '').filter(Boolean).join('<br>')}</div>`);
  add(`<b>Collectibles</b><div class="st">${s.pages.length ? s.pages.length + ' Captain Riverside comic pages found' : 'Find the ' + TOTAL_PAGES + ' Captain Riverside comic pages hidden around the story.'}</div>`); }

// ---------- buttons ----------
let subFrom = null; // v1.9.73: Controls / Credits opened from Settings go back to Settings, not the title
$$('.back').forEach(b => b.onclick = () => { const scr = b.closest('.screen'); if (subFrom && scr && (scr.id === 'controls' || scr.id === 'credits')) { const f = subFrom; subFrom = null; showScreen(f); return; } subFrom = null; if (shopOverlay || ($('#shop') && $('#shop').classList.contains('town-overlay'))) { closeTownShop(); return; } if (state === 'custom' && back === '#shop') { openShop(); return; } if (settingsFrom === 'town') { settingsFrom = null; showScreen(null); try { window.__mpTown && window.__mpTown.reopenPause && window.__mpTown.reopenPause(); } catch (e) { /* ignore */ } return; } if (settingsFrom === 'online') { settingsFrom = null; showScreen('#online'); return; } if (back === '#pause') { state = 'paused'; showScreen('#pause'); return; } state = 'title'; showScreen('#title'); });
$('#btnWarn').onclick = async () => {
  try { audio.init(); audio.unlock && audio.unlock(); } catch (e) {}
  showScreen(null); fadeIn();
  { const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || /[?&]noload=1/.test(location.search); if (!phone) ensureGame({ quiet: true }).catch(e => console.error(e)); }
  hideLoading();
  // v1.9.136: animated logo ident (video already has the approved sting). Chapter 1 cutscene stays Chapter 1 only.
  await new Promise(resolve => playStudioIdent({ hasGesture: true, audio, onDone: resolve }));
  toTitle();
};
$('#btnNew').onclick = async () => { const had = hasStoryProgress(loadSave(LS)); const acc = await ensureAccount({ must: !had }); if (!acc.ok) return; save = loadSave(LS) || save; if (hasStoryProgress(save) && !confirm('Start a new game? Your current progress (level, cash, weapons) will be reset.')) return; if (hasStoryProgress(save)) markCloudReset(); clearSave(LS); save = defaultSave(); writeSave(LS, save); play(0); };
$('#btnWatchIntro').onclick = () => { const ret = back === '#pause' ? '#pause' : '#settings'; showScreen(null); playIntroThen({ hasGesture: true, onDone: () => { if (ret === '#pause') { state = 'paused'; showScreen('#pause'); } else { state = 'settings'; showScreen('#settings'); } } }); };
$('#btnEndNext').onclick = () => { save = loadSave(LS) || save; const nc = Math.min(LAST_CH, Math.max(2, save.ch || 2)); if (chOf(save.step || 0) !== nc) save.step = CH_START[nc]; writeSave(LS, save); play(save.step); };
var CHN = CHAPTERS.map(c => (c ? c.title : '')), CHS = CHAPTERS.map(c => (c ? c.start : 0)); // derived from the chapter registry
const unlockedCh = (s) => Math.max(s.maxCh || 1, s.done || (s.step || 0) >= 7 ? 2 : 1, s.done2 ? 3 : 1, CHS.findLastIndex(v => (s.step || 0) >= v) || 1);
// chapter-select buttons are generated from the registry (src/game/chapters), so adding a chapter needs no HTML/menu edits
{ const ft = $('#foot'); if (ft) ft.textContent = 'v1.9.286 · Story Mode · Chapters 1–' + LAST_CH + ' · ' + CHAPTERS[LAST_CH].title + ' · Multiplayer (Beta)'; }
const chList = $('#chList'); for (let c = 1; c <= LAST_CH; c++) { const b = document.createElement('button'); b.id = 'btnCh' + c; b.className = 'chb'; b.innerHTML = '<span class="cht"></span><span class="chs"></span>'; b.querySelector('.cht').textContent = 'Chapter ' + c + ' · ' + CHN[c]; chList.appendChild(b); }
// v1.9.85: difficulty picker + star ratings; chapters behind your story progress start as replays (story progress untouched)
const progCh = (s) => (s.step || 0) >= LAST_STORY_STEP && s.done ? LAST_CH + 1 : chOf(s.step || 0);
function renderChapters() { const s = loadSave(LS) || defaultSave(); const u = unlockedCh(s), pc = progCh(s), d = diffId(s), st = s.stars || {};
  document.querySelectorAll('#diffSel button').forEach(b => b.classList.toggle('on', b.dataset.d === d)); $('#diffBlurb').textContent = DIFF[d].name + ': ' + DIFF[d].blurb + (d === 'easy' ? ' · max 2 stars' : '');
  for (let c = 1; c <= LAST_CH; c++) { const b = $('#btnCh' + c), lock = false, r = st[c]; b.disabled = false; b.classList.toggle('replay', !lock && c < pc); b.classList.toggle('cur', c === pc);
    b.querySelector('.cht').textContent = 'Chapter ' + c + ' · ' + CHN[c] + (lock ? ' (finish Chapter ' + (c - 1) + ')' : '');
    b.querySelector('.chs').innerHTML = lock ? '' : (r ? `<b>${starStr(r.s)}</b><i>${r.t ? fmtT(r.t) + ' · ' : ''}${DIFF[r.diff] ? DIFF[r.diff].name : ''}</i>` : `<b class="dim">☆☆☆</b><i>${c === pc ? 'Up next' : c < pc ? 'Replay' : ''}</i>`); } }
$('#diffSel').innerHTML = Object.values(DIFF).map(x => `<button data-d="${x.id}">${x.name}</button>`).join(''); $('#starRules').textContent = STAR_RULES.map(t => '★ ' + t).join('  ·  ');
document.querySelectorAll('#diffSel button').forEach(b => b.onclick = () => { save = loadSave(LS) || defaultSave(); save.diff = b.dataset.d; writeSave(LS, save); renderChapters(); });
$('#btnChapters').onclick = () => { renderChapters(); showScreen('#chapters'); };
const startCh = async (c) => { const acc = await ensureAccount({ must: !hasStoryProgress(loadSave(LS)) }); if (!acc.ok) return; save = loadSave(LS) || defaultSave(); const pc = progCh(save); if (c < pc) { save.rp = { ch: c, step: CHS[c] }; writeSave(LS, save); play(c === 1 ? 0 : CHS[c], { replay: { ch: c } }); return; } if (c > 1) save.ch = c; writeSave(LS, save); play(c === 1 ? 0 : CHS[c]); };
for (let c = 1; c <= LAST_CH; c++) $('#btnCh' + c).onclick = () => startCh(c);
$('#btnEndSel').onclick = () => { toTitle(); renderChapters(); showScreen('#chapters'); };
async function startSurvival(pick, opts = {}) {
  const acct = await ensureAccount({ must: !hasStoryProgress(loadSave(LS)) }); if (!acct.ok) return;
  save = loadSave(LS) || defaultSave();
  const acc = survivalOpen(save, LS);
  if (!acc.ok) { try { renderSurvivalBtn(); } catch (e) {} return; }
  markSurvivalPlayed(LS);
  let kind = pick === 'mp' ? 'mp' : 'keem';
  let survCharId = 'keem';
  if (kind === 'mp') {
    const chars = await import('./mp/chars.js');
    const slots = (chars.listSlots && chars.listSlots()) || [];
    if (!slots.length) { openCustom('#title'); return; }
    const activeId = chars.getActiveId && chars.getActiveId();
    const wanted = opts.survCharId && opts.survCharId !== chars.KEEM_ID && slots.some(s => s.id === opts.survCharId) ? opts.survCharId : null;
    survCharId = wanted || (activeId && activeId !== chars.KEEM_ID && slots.some(s => s.id === activeId) ? activeId : slots[0].id);
    saveSurvChar(survCharId, LS);
  } else saveSurvChar('keem', LS);
  writeSave(LS, save);
  if (!opts.resume) try { clearSurvCk(LS); } catch (e) { /* ignore */ }
  play(SURVIVAL_STEP, { survPick: kind, survCharId, survResume: !!opts.resume });
}
$('#btnSurvival').onclick = () => { /* picker in initMenu */ };
const bindSurv = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
bindSurv('#btnSurvResume', () => {
  const ck = readSurvCk(LS);
  if (!ck || ck.wave < 1) return;
  const sc = loadSurvChar(LS);
  startSurvival(sc === 'keem' || !sc ? 'keem' : 'mp', { resume: true, survCharId: sc });
});
bindSurv('#btnSurvKeem', () => startSurvival('keem'));
bindSurv('#btnSurvMp', () => startSurvival('mp'));
bindSurv('#btnSurvCustom', () => openCustom('#title'));

$('#btnContinue').onclick = async () => { const acc = await ensureAccount({ must: false }); if (!acc.ok && !hasStoryProgress(loadSave(LS))) return; save = loadSave(LS) || defaultSave(); const st = (save.ck && save.ck.step != null) ? save.ck.step : (save.step || 0); play(st); };
$('#btnCustom').textContent = 'My Character'; $('#btnCustom').onclick = () => openCustom('#title'); $('#btnShopCustom').onclick = () => openCustom(back === '#pause' ? '#pause' : '#shop');
$('#btnArmory').onclick = () => { back = '#title'; openShop(); }; $('#btnInvT').onclick = () => { back = '#title'; openInv(); };
$('#btnPShop').onclick = () => { back = '#pause'; openShop(); }; $('#btnPInv').onclick = () => { back = '#pause'; openInv(); };
$('#btnSettings').onclick = () => { back = '#title'; state = 'settings'; showScreen('#settings'); }; $('#btnControls').onclick = () => { subFrom = '#settings'; showScreen('#controls'); }; $('#btnCredits').onclick = () => { subFrom = '#settings'; showScreen('#credits'); };
$('#btnPhoto').onclick = () => { if (!game || state !== 'paused') return; state = 'photo'; game.paused = true; /* PHOTO-HOOK: story photo mode keeps the world frozen */ showScreen(null); photoOpen(game, () => { state = 'paused'; game.paused = true; showScreen('#pause'); }); };
$('#btnPControls').onclick = () => { subFrom = '#pause'; showScreen('#controls'); };
$('#btnPauseSettings').onclick = () => { back = '#pause'; state = 'settings'; showScreen('#settings'); };
$('#btnResume').onclick = resume; $('#btnPause').onclick = e => { e.stopPropagation(); pause(); };
$('#skipObj').onclick = () => game && game.skipObjective();
$('#btnRestartCp').onclick = () => { resume(); game.restartCheckpoint(); };
$('#btnQuit').onclick = () => { try { game && game.checkpoint && game.checkpoint(); } catch (e) {} try { writeSave(LS, save); } catch (e) {} try { import('./mp/cloud.js').then(m => m.flushCloudSave && m.flushCloudSave()).catch(() => {}); } catch (e) {} toTitle(); };
$('#btnRetry').onclick = () => { showScreen(null); state = 'play'; save = loadSave(LS) || save; game.save = save; game.paused = false; game.last = performance.now(); if (!game.survival) game.step = game.replay && save.rp && save.rp.ch === game.replay.ch ? save.rp.step : save.step; game.restartCheckpoint(); };
$('#btnDeadQuit').onclick = () => { try { writeSave(LS, save); } catch (e) {} toTitle(); }; $('#btnEndTitle').onclick = toTitle;
// ---------- settings ----------
const bindS = (id, k, kind) => { const el = $(id); if (!el) return; if (kind === 'chk') { el.checked = !!S[k]; el.onchange = () => { S[k] = el.checked; saveS(); applyS(k); }; } else if (kind === 'sel') { el.value = S[k]; el.onchange = () => { S[k] = el.value; saveS(); applyS(k); }; } else { el.value = S[k]; el.oninput = () => { S[k] = +el.value; saveS(); applyS(k); }; } };
const BTN_SCALE_MAX = 1.1; // v1.9.285: v1.9.285: above this, touch buttons overlap on phone landscape
function clampBtnScale() { const v = +S.btnScale; if (v > BTN_SCALE_MAX) { S.btnScale = BTN_SCALE_MAX; try { saveS(); } catch (e) { } } }
function applyCtl() { clampBtnScale(); try { layoutApi && layoutApi.refresh(); } catch (e) { } const b = document.body; b.classList.toggle('lefty', S.hand === 'left'); b.classList.toggle('simple', S.ctl === 'simple'); b.classList.toggle('hudv2', !!S.hudv2); { const u = document.getElementById('tUse'), a = document.getElementById('tAim'); if (u) u.textContent = S.hudv2 ? 'USE' : '✋'; if (a) a.textContent = S.hudv2 ? 'AIM' : '◎'; } b.style.setProperty('--tbs', S.btnScale || 1); b.style.setProperty('--tbo', S.btnOp ?? 1); /* selectable layouts: Classic adds no class */ const pre = S.hudv2 ? 'classic' : (S.ctlPreset === 'lefty' || S.ctlPreset === 'pro' ? S.ctlPreset : 'classic'); b.classList.toggle('ctl-lefty', pre === 'lefty'); b.classList.toggle('ctl-pro', pre === 'pro'); b.classList.toggle('cs-scaled', Math.abs((+S.btnScale || 1) - 1) > 0.001); b.dataset.fireMode = S.fireMode === 'tap' ? 'tap' : 'hold'; }
function syncQualHint() { const el = $('#sQualHint'); if (el) el.textContent = qualHintText(S); }
function syncQualOptions() {
  // AQG-145: only Auto / Low / High exist; map any legacy value onto them so the select never shows blank.
  const sel = $('#sQual');
  const q = normalizeQual(S.qual);
  if (S.qual !== q) { S.qual = q; try { saveS(); } catch (e) {} }
  if (sel && sel.value !== q) sel.value = q;
  // AQG-145: show what Auto picked for this device, e.g. "Auto (High)" / "Auto (Low)".
  const ao = sel && sel.querySelector('option[value="auto"]');
  if (ao) { let picked = 'high'; try { const R = resolveQuality(Object.assign({}, S, { qual: 'auto' })); picked = R.picked === 'low' ? 'low' : 'high'; /* the device's own Auto tier; a session-only safety cap must not rewrite this label */ } catch (e) { /* ignore */ } ao.textContent = 'Auto (' + (picked === 'low' ? 'Low' : 'High') + ')'; }
}
function applyS(k) { applyCtl(); audio.applyVolumes(); document.body.classList.toggle('still', S.still); if (game && k === 'fp') game.cam.fp = S.fp; try { syncFpsFromSettings(S); } catch (e) { /* ignore */ }
  if (k === 'qual' || !k) { try { syncQualOptions(); } catch (e) { /* ignore */ } }
  if (k === 'qual') {
    syncQualHint(); let live = false; try { if (game && game.applyQuality) { game.applyQuality(); live = true; } } catch (e) { /* ignore */ } try { if (window.__atq && window.__atq.applyTownQuality) { window.__atq.applyTownQuality(); live = true; } } catch (e) { /* ignore */ } if (game) game.toast?.(live ? 'Quality updated.' : 'Quality change applies when you start playing.', 2.4);
  }
  if (k === 'playSubs' && game) { const d = document.getElementById('dlg'); if (d && game.dlgCur) { if (S.playSubs || game.cut) d.classList.add('on'); else d.classList.remove('on'); } const bk = document.getElementById('bark'); if (bk && !S.playSubs) bk.style.opacity = 0; }
}
bindS('#sVol', 'vol'); bindS('#sMusic', 'music'); bindS('#sSfx', 'sfxVol'); bindS('#sVoiceVol', 'voiceVol'); bindS('#sVoices', 'voices', 'chk'); bindS('#sPlaySubs', 'playSubs', 'chk'); bindS('#sText', 'text'); bindS('#sAuto', 'auto', 'chk'); bindS('#sGore', 'gore', 'chk'); bindS('#sQte', 'qteEasy', 'chk'); bindS('#sMotion', 'still', 'chk'); bindS('#sHints', 'hints', 'chk'); bindS('#sFps', 'showFps', 'chk');
bindS('#sQual', 'qual', 'sel'); { const sq = $('#sQual'), o0 = sq && sq.onchange; if (sq && o0) sq.onchange = () => { S.qualUser = true; /* the player picked: from now on this choice is theirs, and any session-only safety cap is lifted */ try { clearSessionQualCaps(); } catch (e) { /* ignore */ } o0(); }; } bindS('#sLang', 'lang', 'sel'); bindS('#sQcVoice', 'qcVoice', 'sel'); bindS('#sSens', 'sens'); bindS('#sFP', 'fp', 'chk'); applyS(); syncQualOptions(); syncQualHint();
if (_qualBoot && _qualBoot.qual) { const el = $('#sQual'); if (el) el.value = _qualBoot.qual; }
function showQualBootToast(msg) {
  if (!msg) return;
  // Never cover the logo ident. #studio starts hidden, so wait until the title menu is actually on screen.
  const title = document.getElementById('title');
  const titleOn = !!(title && !title.classList.contains('hidden'));
  if (!titleOn) {
    clearTimeout(showQualBootToast._wait);
    showQualBootToast._wait = setTimeout(() => showQualBootToast(msg), 400);
    return;
  }
  // #toast lives inside #stage (under the title screen). The boot notice must sit on the body.
  let e = document.getElementById('atqQualNotice');
  if (!e) {
    e = document.createElement('div');
    e.id = 'atqQualNotice';
    e.style.cssText = 'position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:45;max-width:min(520px,86vw);background:rgba(5,20,10,.94);border:1px solid #7fd49a;color:#e8f6ec;padding:12px 18px;border-radius:10px;font:15px/1.45 Georgia,serif;text-align:center;pointer-events:none;box-shadow:0 8px 28px rgba(0,0,0,.5);opacity:0;transition:opacity .35s';
    document.body.appendChild(e);
  }
  e.textContent = msg;
  requestAnimationFrame(() => { e.style.opacity = '1'; });
  clearTimeout(showQualBootToast._t);
  showQualBootToast._t = setTimeout(() => { e.style.opacity = '0'; }, 10000);
}
try { window.__atqQualBoot = _qualBoot; } catch (e) {}
if (_qualBoot && _qualBoot.toast) { window.__atqQualToast = _qualBoot.toast; const show = () => showQualBootToast(_qualBoot.toast); show(); }
applySafeDefaults(S, saveS);
installGateSettings();
{ const langEl = $('#sLang'); if (langEl) { const prev = langEl.onchange; langEl.onchange = ev => { if (isUnder13()) { S.lang = 'clean'; langEl.value = 'clean'; saveS(); return; } prev && prev.call(langEl, ev); }; } }
// control settings screen (scheme, joystick, layout, sensitivity)
const CTL_BINDS = () => { bindS('#cCtl', 'ctl', 'sel'); bindS('#cAuto', 'autoFire', 'chk'); bindS('#cAssist', 'assist'); bindS('#cStick', 'stick', 'sel'); bindS('#cHand', 'hand', 'sel'); bindS('#cBtn', 'btnScale'); bindS('#cOp', 'btnOp'); bindS('#cSens', 'sens'); bindS('#cPad', 'padSens'); bindS('#cDead', 'padDead'); bindS('#cInv', 'invertY', 'chk'); if (S.padVib === undefined) S.padVib = true; bindS('#cVib', 'padVib', 'chk'); /* PAD-HOOK */ bindS('#cHud', 'hudv2', 'chk'); bindS('#cSmooth', 'smoothMove', 'chk'); };
CTL_BINDS();
// Settings -> Controls: layout presets, size, opacity, look sensitivity, invert Y, fire mode (saved in atq3.settings, applied instantly)
const CO_HINT = { classic: 'Classic: the original layout. Joystick left, buttons right, the yellow hand next to JUMP, RUN and CRCH on the left.', lefty: 'Left-handed: mirrored. Joystick on the right, buttons and the yellow hand on the left, RUN and CRCH on the right.', pro: 'Compact / Pro: the Classic layout plus a second FIRE button on the left, so you can shoot with either thumb.' };
const coPreset = () => (S.ctlPreset === 'lefty' || S.ctlPreset === 'pro') ? S.ctlPreset : 'classic';
const CO_SYNC = () => { const cur = coPreset(); document.querySelectorAll('#coPresets .coP').forEach(b => { const on = b.dataset.p === cur; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); const h = $('#coHint'); if (h) h.textContent = CO_HINT[cur];
  const set = (id, v) => { const e = $(id); if (e) { if (e.type === 'checkbox') e.checked = !!v; else e.value = v; } };
  set('#coSize', S.btnScale || 1); set('#coOp', S.btnOp ?? 1); set('#coSens', S.sens || 1); set('#coInv', S.invertY); set('#coFire', S.fireMode === 'tap' ? 'tap' : 'hold');
  // keep the older controls below in sync
  set('#cBtn', S.btnScale || 1); set('#cOp', S.btnOp ?? 1); set('#cSens', S.sens || 1); set('#sSens', S.sens || 1); set('#cInv', S.invertY); };
document.querySelectorAll('#coPresets .coP').forEach(b => b.onclick = () => { S.ctlPreset = b.dataset.p; if (S.ctlPreset !== 'classic' && S.hudv2) S.hudv2 = false; saveS(); applyCtl(); CO_SYNC(); CTL_BINDS(); });
{ const rng = (id, k) => { const e = $(id); if (!e) return; e.oninput = () => { S[k] = +e.value; saveS(); applyS(k); CO_SYNC(); }; }; rng('#coSize', 'btnScale'); rng('#coOp', 'btnOp'); rng('#coSens', 'sens'); }
{ const e = $('#coInv'); if (e) e.onchange = () => { S.invertY = e.checked; saveS(); applyS('invertY'); CO_SYNC(); }; }
{ const e = $('#coFire'); if (e) e.onchange = () => { S.fireMode = e.value === 'tap' ? 'tap' : 'hold'; saveS(); applyS('fireMode'); CO_SYNC(); }; }
$('#cCtl').addEventListener('change', () => { if (S.ctl === 'simple') { S.autoFire = true; S.assist = Math.max(S.assist || 0, 0.8); } else { S.autoFire = false; S.assist = 0; } saveS(); CTL_BINDS(); applyCtl(); });
const padName = () => { const p = navigator.getGamepads ? [...navigator.getGamepads()].find(q => q && q.connected) : null; $('#cPadState').textContent = (p ? (padKind() === 'xbox' ? 'Xbox controller connected: ' : 'PlayStation controller connected: ') + p.id.slice(0, 48) + '. ' /* PAD-HOOK */ : 'No controller detected (plug in / pair one and press a button). ') + 'Keyboard + mouse: WASD, mouse (click to lock), left click fire, right click aim.'; };
addEventListener('gamepadconnected', padName); addEventListener('gamepaddisconnected', padName);
const layoutApi = initLayout(S, saveS, () => showScreen('#ctlset'));
$('#btnLayEdit').onclick = () => { if (!S.hudv2) { S.hudv2 = true; saveS(); applyCtl(); } showScreen(null); layoutApi.open(); };
$('#btnCtlSet').onclick = () => { CTL_BINDS(); CO_SYNC(); padName(); showScreen('#ctlset'); };
$('#btnCtlRef').onclick = () => { showScreen('#controls'); back = back; };
$('#btnCtlReset').onclick = () => { Object.assign(S, { ctl: 'twin', autoFire: false, assist: 0, stick: 'float', hand: 'right', btnScale: 1, btnOp: 1, invertY: false, padSens: 1, padDead: 0.15, padVib: true, sens: 1, btnLay: {}, hudv2: false, smoothMove: false, ctlPreset: 'classic', fireMode: 'hold' }); saveS(); CTL_BINDS(); applyCtl(); CO_SYNC(); };
$$('.back2').forEach(b => b.onclick = () => { $('#sSens').value = S.sens; showScreen('#settings'); });

// boot
document.body.dataset.dev = 'ontouchstart' in window ? 'touch' : 'kbd'; installAndroidLandscape(); installIosFill(); if (isNativeApp() || isAndroid()) goLandscape(); installPwaPrompt(); installRotateButton(); fadeIn(); // v1.9.111: visualViewport CSS-land + PWA install + rotate button; iOS unchanged
const qs = new URLSearchParams(location.search);
if (qs.has('prologue')) { $('#warning').classList.add('hidden'); save = defaultSave(); play(0, { prologue: true }); }
else if (qs.has('step')) { $('#warning').classList.add('hidden'); save = defaultSave(); if (qs.has('god')) Object.assign(save, { owned: ['fists', 'bat', 'pistol', 'rifle', 'shotgun'], items: ['backpack'], ammo: { light: 99, shell: 30, rifle: 200 }, grenades: 3, cash: 2000, cur: 'rifle' }); play(+qs.get('step')); }
else { $('#warning').classList.add('hidden'); applySafeDefaults(S, saveS); runLaunchFlow({ audio, applySettings: () => applySafeDefaults(S, saveS), onDone: () => { toTitle(); setTimeout(() => { const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || /[?&]noload=1/.test(location.search); if (!phone && !game && !gamePromise) ensureGame({ quiet: true }).catch(e => console.error(e)); }, 400); } }); } // v1.9.52: preload the engine quietly behind the title again (the launch gate had moved all of it onto the Play tap). v1.9.133: skip on phones so town/story do not fight for the heap.
initMenu();
try { installLifetime(); } catch (e) { console.warn('lifetime off', e); }
initDailies();
initRewards();
try { initWeekly(); } catch (e) { console.warn('weekly off', e); }
try { initCosShop(); } catch (e) { console.warn('cosmetics shop off', e); } // AQG-121
try { installTournament(); initTournamentUi(); } catch (e) { console.warn('tournament off', e); } // Weekend Survival Tournaments
try { initPass(); } catch (e) { console.warn('survivor pass off', e); }
try { initRanks(); } catch (e) { console.warn('ranks off', e); }
try { initRankedUi(); } catch (e) { console.warn('ranked off', e); } // RANKED-HOOK
try { initAchievements(); } catch (e) { console.warn('achievements off', e); } // AQG-139
try { initWelcome(); } catch (e) { console.warn('welcome pack off', e); } // AQG-120 (before Daily Rewards, which waits while it is open)
try { initLogin(); } catch (e) { console.warn('daily login off', e); }
try { initMeta(); } catch (e) { console.warn('meta off', e); } // AQG-META
try { initWhatsNew(); } catch (e) { console.warn('whats new off', e); }
initTutorial({ play: () => play(SURVIVAL_STEP, { tutorial: true }), toTitle });
try { window.__atq.play = (step, o) => play(step, o); window.__atq.audSnapshot = () => audio.audSnapshot && audio.audSnapshot(); window.__atq.audio = audio; } catch (e) {}
window.__atqBooted = true;
installHardwareBack(); installPadNav(); installDeviceWatch(); installControlsScreen();
// v1.9.52: soft UI sounds on menu buttons (never during live gameplay)
document.addEventListener('click', (e) => { try { const b = e.target && e.target.closest && e.target.closest('button, .btn, [role=button]'); if (!b || (game && game.running && !game.paused)) return;
  const id = (b.id || '') + ' ' + (b.className || ''); audio.ui && audio.ui(/back|close|cancel|quit|no\b/i.test(id) ? 'back' : /play|new|cont|start|buy|equip|retry|ok|yes|agree|confirm/i.test(id) ? 'confirm' : 'tap'); } catch (err) { /* ui sound only */ } }, true);
// (title background image removed in v1.3.1)

// Multiplayer (Beta): separate module, adds one title-menu button (see docs/multiplayer.md)
import('./mp/entry.js').then(m => m.install()).catch(e => console.warn('mp entry failed', e));
import('./mp/installs.js').then(m => m.scheduleInstallPing()).catch(() => {}); // AQG-119: one check-in per launch for the admin Players & Testers list
import('./mp/dmui.js').then(m => m.bootDmUi()).catch(() => {}); // AQG-121: Messages button + unread badge on the main page, live DMs ('atq:dm-received')
import('./mp/worldChatUi.js').then(m => m.bootWorldChat()).catch(e => console.warn('world chat off', e && e.message)); // AQG-147: CoD-style World Chat + Quick Team drawer (title screen bottom-left)
Promise.all([import('./mp/storeLook.js'), import('./game/looks.js')]).then(([SL, LK]) => SL.migrateOnce(LK.OUTFIT)).catch(() => {}); // v1.9.28: old Customize Keem look -> multiplayer character (once)
import('./ui/seasonMenu.js').then(m => m.initSeasonMenu()).catch(e => console.warn('season menu off', e)); // seasonal events: menu look + banner (date based, see src/game/seasons.js)
import('./ui/notify.js').then(m => m.installNotify()).catch(e => console.warn('notify off', e)); // AQG-122: daily come-back reminders + message alerts (Settings > Notifications)
import('./ui/reminders.js').then(m => m.installReminders()).catch(e => console.warn('reminders off', e)); // AQG-122b: streak + seasonal-event reminders, polite permission card after the first session; API: window.__atqReminders.scheduleReminder(kind, when) // AQG-122: daily come-back reminders + message alerts (Settings > Notifications)
