// v1.9.120: title menu, Survival Chapter 5 lock, Survival character pick.
// iPhone landscape (with camera cutout) and Pixel 7. No fake leaderboard data, no live lobby join.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4179/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-menu-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 800) : ''); };

const FAKE = ['Nia_Rose', 'quietfalls', 'BigGus77', 'DadMode', 'Survivor4821', 'RiversideRuth', 'MrWalt', 'zed_hunter', 'LongNameSurvivor'];

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

async function open(opts = {}) {
  const { viewport, userAgent, isMobile = true, safeLeft = 0, save = null, best = 0, label } = opts;
  const ctx = await b.newContext({ viewport, userAgent, isMobile, hasTouch: true, deviceScaleFactor: opts.deviceScaleFactor || 2 });
  await ctx.addInitScript(({ safeLeft, save, best }) => {
    const at = Date.now() - 86400000;
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
    if (best) localStorage.setItem('atq3.survBest', String(best));
    else localStorage.removeItem('atq3.survBest');
    localStorage.removeItem('atq3.survPlayed');
    if (save) localStorage.setItem('atq3_save', JSON.stringify(save));
    else localStorage.removeItem('atq3_save');
    if (safeLeft && document.documentElement) document.documentElement.style.setProperty('--atq-safe-left', safeLeft + 'px');
  }, { safeLeft, save, best });
  if (safeLeft) {
    await ctx.addInitScript(px => {
      try { if (document && document.documentElement) document.documentElement.style.setProperty('--atq-safe-left', px + 'px'); } catch (e) {}
    }, safeLeft);
  }
  const p = await ctx.newPage();
  if (safeLeft) {
    await p.addInitScript(px => {
      const apply = () => { try { if (document && document.documentElement) document.documentElement.style.setProperty('--atq-safe-left', px + 'px'); } catch (e) {} };
      apply(); document.addEventListener('DOMContentLoaded', apply);
    }, safeLeft);
  }
  const errs = [], bad = [];
  p.on('pageerror', e => errs.push(String((e && e.stack) || e.message || e).slice(0, 400)));
  p.on('response', r => { if (r.status() === 404) bad.push(r.url()); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 50; i++) {
    const titled = await p.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden'));
    }).catch(() => false);
    if (titled) break;
    await p.waitForTimeout(400);
  }
  if (safeLeft) {
    await p.evaluate(px => { if (document.documentElement) document.documentElement.style.setProperty('--atq-safe-left', px + 'px'); }, safeLeft);
    await p.waitForTimeout(100);
  }
  return { p, ctx, errs, bad, label };
}

async function info(p) {
  return p.evaluate(() => {
    const rect = id => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), text: (e.innerText || '').trim(), display: cs.display, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 }; };
    const safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--atq-safe-left')) || 0;
    const board = document.getElementById('titleBoardRows');
    return {
      foot: (document.getElementById('foot') || {}).textContent || '',
      lobby: rect('btnLobby'),
      online: rect('btnOnline'),
      story: rect('btnStory'),
      survival: rect('btnSurvival'),
      settings: rect('btnSettings'),
      continue: rect('btnContinue'),
      board: rect('titleBoard'),
      dock: (() => { const e = document.querySelector('#title .titleDock'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: +r.x.toFixed(1), w: +r.width.toFixed(1), left: +r.x.toFixed(1) }; })(),
      boardText: board ? board.innerText : '',
      survLocked: document.getElementById('btnSurvival')?.classList.contains('locked'),
      paneSurv: document.getElementById('paneSurv')?.classList.contains('on'),
      paneOnline: document.getElementById('paneOnline')?.classList.contains('on'),
      safe,
      playAsKeem: !!(document.getElementById('btnSurvKeem') && document.getElementById('btnSurvKeem').textContent.includes('Play as Keem')),
    };
  });
}

function cutoutClear(i, safe) {
  if (!i.dock) return false;
  return i.dock.left >= safe - 1;
}

const iphone = { viewport: { width: 852, height: 393 }, userAgent: devices['iPhone 14'].userAgent, isMobile: true, deviceScaleFactor: 2, safeLeft: 59 };
const pixel = { viewport: { width: 915, height: 412 }, userAgent: devices['Pixel 7'].userAgent, isMobile: true, deviceScaleFactor: 2.625, safeLeft: 0 };

// ---- 1. Fresh save, iPhone landscape with notch: Survival locked ----
const A = await open({ ...iphone, label: 'iphone-locked' });
let i = await info(A.p);
ok('iPhone title footer present', /v1\.9\.\d+/.test(i.foot), i.foot);
ok('iPhone #btnLobby present', !!(i.lobby && /World Lobby/i.test(i.lobby.text)), i.lobby);
ok('iPhone Multiplayer is visible and named Multiplayer', !!(i.online && i.online.visible && /Multiplayer/i.test(i.online.text)), i.online);
ok('iPhone Story visible', !!(i.story && i.story.visible), i.story);
ok('iPhone Settings visible', !!(i.settings && i.settings.visible), i.settings);
ok('iPhone leaderboard panel visible', !!(i.board && i.board.visible), i.board);
ok('iPhone Survival is locked with Chapter 5 text', !!(i.survLocked && /Finish Chapter 5 to unlock/i.test(i.survival.text)), i.survival);
ok('iPhone Play as Keem picker button exists', i.playAsKeem);
ok('iPhone dock clears the 59px camera cutout', !!(i.board && i.online && i.board.x >= 59 && i.online.x >= 59), { boardX: i.board && i.board.x, menuX: i.online && i.online.x, safe: i.safe });
await A.p.waitForFunction(() => { const t = document.getElementById('titleBoardRows'); return t && !/Loading/.test(t.innerText || ''); }, null, { timeout: 20000 }).catch(() => {});
i = await info(A.p);
const fakeHit = FAKE.filter(n => i.boardText.includes(n));
ok('iPhone board has no baked-in fake scores', fakeHit.length === 0, { fakeHit, text: i.boardText.slice(0, 400) });
ok('iPhone board shows real load, empty, or a retry — not a mock list', /Loading|No scores yet|Can't load|wave \d+/.test(i.boardText), i.boardText.slice(0, 400));
await A.p.screenshot({ path: OUT + '/120-iphone-locked.png' });
// clicking locked Survival must not leave the title
await A.p.click('#btnSurvival', { force: true });
await A.p.waitForTimeout(300);
const stillTitle = await A.p.evaluate(() => { const t = document.getElementById('title'); return t && !t.classList.contains('hidden'); });
ok('iPhone locked Survival click stays on the title', stillTitle);
const paneAfter = await A.p.evaluate(() => document.getElementById('paneSurv')?.classList.contains('on'));
ok('iPhone locked Survival does not open the character picker', !paneAfter);

// Multiplayer expands to World Lobby
await A.p.click('#btnOnline');
await A.p.waitForTimeout(200);
const lobbyOn = await A.p.evaluate(() => document.getElementById('paneOnline')?.classList.contains('on') && document.getElementById('btnLobby'));
ok('iPhone Multiplayer opens World Lobby (#btnLobby)', !!lobbyOn);
await A.p.screenshot({ path: OUT + '/120-iphone-multiplayer.png' });
await A.ctx.close();

// ---- 2. Chapter 5 finished: Survival unlocked, picker ----
const ch5 = { v: 3, played: true, step: 40, ch: 6, maxCh: 6, cash: 10, level: 2, kills: 0, owned: ['fists'], items: [], pages: [], mags: {} };
const B = await open({ ...iphone, save: ch5, label: 'iphone-unlocked' });
let j = await info(B.p);
ok('iPhone Continue shows after story progress', !!(j.continue && j.continue.visible && /Continue/i.test(j.continue.text)), j.continue);
ok('iPhone Survival unlocks after Chapter 5', !j.survLocked, j.survival);
await B.p.click('#btnSurvival');
await B.p.waitForTimeout(250);
const picker = await B.p.evaluate(() => {
  const pane = document.getElementById('paneSurv');
  const keem = document.getElementById('btnSurvKeem');
  const mp = document.getElementById('btnSurvMp');
  const edit = document.getElementById('btnSurvCustom');
  return { on: pane && pane.classList.contains('on'), keem: keem && keem.innerText, mp: mp && mp.innerText, edit: edit && edit.innerText };
});
ok('iPhone Survival opens Keem / My character picker', !!(picker.on && /Play as Keem/i.test(picker.keem) && /My character/i.test(picker.mp)), picker);
ok('iPhone Customize character uses the shared creator entry', /Customize character/i.test(picker.edit || ''), picker);
await B.p.screenshot({ path: OUT + '/120-iphone-picker.png' });
await B.ctx.close();

// ---- 3. Grandfathered Survival progress without Ch 5 ----
const C = await open({ ...iphone, best: 7, label: 'iphone-progress' });
const k = await info(C.p);
ok('iPhone existing Survival progress stays unlocked', !k.survLocked && /your best: wave 7/i.test(k.survival.text), k.survival);
await C.p.screenshot({ path: OUT + '/120-iphone-progress.png' });
await C.ctx.close();

// ---- 4. Pixel 7 landscape ----
const D = await open({ ...pixel, label: 'pixel-locked' });
let d = await info(D.p);
ok('Pixel 7 Multiplayer front and center', !!(d.online && d.online.visible && /Multiplayer/i.test(d.online.text)), d.online);
ok('Pixel 7 #btnLobby present', !!(d.lobby && /World Lobby/i.test(d.lobby.text)), d.lobby);
ok('Pixel 7 Survival locked', !!(d.survLocked && /Finish Chapter 5 to unlock/i.test(d.survival.text)), d.survival);
ok('Pixel 7 leaderboard panel visible', !!(d.board && d.board.visible), d.board);
ok('Pixel 7 Settings visible', !!(d.settings && d.settings.visible), d.settings);
await D.p.waitForFunction(() => { const t = document.getElementById('titleBoardRows'); return t && !/Loading/.test(t.innerText || ''); }, null, { timeout: 20000 }).catch(() => {});
d = await info(D.p);
const fakeP = FAKE.filter(n => d.boardText.includes(n));
ok('Pixel 7 board has no baked-in fake scores', fakeP.length === 0, { fakeP, text: d.boardText.slice(0, 400) });
await D.p.screenshot({ path: OUT + '/120-pixel-locked.png' });
await D.ctx.close();

const E = await open({ ...pixel, save: ch5, label: 'pixel-unlocked' });
await E.p.click('#btnSurvival');
await E.p.waitForTimeout(250);
const pPick = await E.p.evaluate(() => document.getElementById('paneSurv')?.classList.contains('on') && document.getElementById('btnSurvKeem')?.innerText.includes('Play as Keem'));
ok('Pixel 7 Survival picker with Play as Keem', !!pPick);
await E.p.screenshot({ path: OUT + '/120-pixel-picker.png' });
await E.ctx.close();

// errors from last contexts already closed — also a clean title error check
const F = await open({ ...iphone, label: 'errors' });
await F.p.waitForTimeout(500);
const not404 = F.bad.filter(u => !/favicon|sw\.js/.test(u));
ok('0 page errors on title', F.errs.length === 0, F.errs);
ok('0 unexpected 404s', not404.length === 0, not404);
await F.ctx.close();

fs.writeFileSync(OUT + '/120-menu.json', JSON.stringify({ fails }, null, 2));
console.log('RESULT', fails.length ? 'FAIL ' + fails.length : 'PASS');
await b.close();
process.exit(fails.length ? 1 : 0);
