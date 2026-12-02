// AQG-100: standalone full-screen leaderboard proofs.
// Real scores only (no ?worldmock, no inserted rows). Does not join the live lobby.
import { chromium } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4197/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-aqg100-proof';
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (n, p, e) => {
  if (!p) fails.push({ n, e });
  console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 900) : '');
};

const VIEWPORTS = [
  { tag: 'iphone-852x393', width: 852, height: 393, safeLeft: 47 },
  { tag: 'pixel-915x412', width: 915, height: 412, safeLeft: 0 },
  { tag: 'wide-1024x471', width: 1024, height: 471, safeLeft: 0 },
];

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

async function open(vp) {
  const ctx = await b.newContext({
    viewport: { width: vp.width, height: vp.height },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  await ctx.addInitScript(({ safeLeft }) => {
    const at = Date.now() - 86400000;
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
    if (safeLeft && document.documentElement) document.documentElement.style.setProperty('--atq-safe-left', safeLeft + 'px');
  }, { safeLeft: vp.safeLeft });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String((e && e.message) || e).slice(0, 300)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 60; i++) {
    const titled = await p.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden'));
    }).catch(() => false);
    if (titled) break;
    await p.waitForTimeout(250);
  }
  if (vp.safeLeft) await p.evaluate(px => { if (document.documentElement) document.documentElement.style.setProperty('--atq-safe-left', px + 'px'); }, vp.safeLeft);
  await p.evaluate(() => { const n = document.getElementById('atqQualNotice'); if (n) n.remove(); });
  await p.waitForTimeout(300);
  return { p, ctx, errs };
}

async function waitBoard(p) {
  await p.waitForSelector('#online:not(.hidden) #wRows', { timeout: 25000 });
  await p.waitForFunction(() => {
    const t = (document.querySelector('#wRows') || {}).textContent || '';
    return t && !/Loading/.test(t);
  }, null, { timeout: 25000 });
  await p.waitForTimeout(400);
}

function boardInfo() {
  const vis = el => {
    if (!el) return { exists: false, visible: false };
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { exists: true, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight, x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
  };
  const online = document.getElementById('online');
  const rows = document.getElementById('wRows');
  const list = [...document.querySelectorAll('#wRows .wtr:not(.wth):not(.mepin)')];
  const visibleRows = list.filter(el => {
    if (!rows) return false;
    const rr = rows.getBoundingClientRect(), r = el.getBoundingClientRect();
    return r.bottom > rr.top + 2 && r.top < rr.bottom - 2;
  }).map(el => (el.querySelector('b') || el).textContent.trim());
  return {
    boardpage: !!(online && online.classList.contains('boardpage')),
    title: ((document.querySelector('#online .whead h2') || {}).textContent || '').trim(),
    prof: vis(document.getElementById('wProf')),
    tabs: vis(document.getElementById('wTabs')),
    table: vis(rows),
    rowCount: list.length,
    visibleRows,
    names: list.map(el => (el.querySelector('b') || el).textContent.trim()),
    foot: ((document.getElementById('wBoardSub') || {}).textContent || '').trim(),
    titleHidden: !!(document.getElementById('title') && document.getElementById('title').classList.contains('hidden')),
    lobbyBtn: !!document.getElementById('btnLobby'),
    playKeem: ((document.getElementById('btnSurvKeem') || {}).textContent || ''),
    href: location.href,
  };
}

const logs = {};

for (const vp of VIEWPORTS) {
  const { p, ctx, errs } = await open(vp);
  const t = vp.tag;

  const ids = await p.evaluate(() => ({
    lobby: !!document.getElementById('btnLobby'),
    keem: (document.getElementById('btnSurvKeem') || {}).textContent || '',
  }));
  ok(t + ' #btnLobby present', ids.lobby);
  ok(t + ' Play as Keem text present', /Play as Keem/.test(ids.keem), ids.keem);

  // Menu Leaderboard button -> standalone page
  await p.click('#btnLeaderboard');
  await waitBoard(p);
  const menuBoard = await p.evaluate(boardInfo);
  logs[t + '-menu'] = menuBoard;
  await p.screenshot({ path: `${OUT}/${t}-menu-board.png`, fullPage: false });
  ok(t + ' menu opens boardpage', menuBoard.boardpage && menuBoard.title === 'LEADERBOARD', menuBoard);
  ok(t + ' profile card hidden on board page', !menuBoard.prof.visible, menuBoard.prof);
  ok(t + ' lobby tabs hidden on board page', !menuBoard.tabs.visible, menuBoard.tabs);
  ok(t + ' table uses most of the height', menuBoard.table.visible && menuBoard.table.h >= 140, menuBoard.table);
  ok(t + ' shows more than one real row when scores exist', menuBoard.rowCount !== 1, { rowCount: menuBoard.rowCount, names: menuBoard.names, visible: menuBoard.visibleRows });
  ok(t + ' list can show several rows at once', menuBoard.visibleRows.length >= Math.min(4, menuBoard.rowCount || 0) || menuBoard.rowCount === 0, { visible: menuBoard.visibleRows, rowCount: menuBoard.rowCount });
  ok(t + ' no load error', !/Can't load/.test(menuBoard.foot + JSON.stringify(menuBoard.names)), menuBoard);
  ok(t + ' Survival-only label', /Survival/i.test(menuBoard.foot), menuBoard.foot);
  ok(t + ' no page errors', !errs.length, errs);

  // Back from menu-opened board returns to title
  await p.click('#online .wback');
  await p.waitForSelector('#title:not(.hidden)', { timeout: 10000 });
  const backTitle = await p.evaluate(() => ({
    title: !document.getElementById('title').classList.contains('hidden'),
    onlineHidden: !document.getElementById('online') || document.getElementById('online').classList.contains('hidden'),
    lobby: !!document.getElementById('btnLobby'),
  }));
  ok(t + ' Back from menu board returns to title', backTitle.title && backTitle.onlineHidden, backTitle);
  await p.screenshot({ path: `${OUT}/${t}-back-title.png`, fullPage: false });

  // Lobby tab -> standalone board; Back returns to lobby
  await p.click('#btnOnline');
  await p.waitForTimeout(200);
  await p.click('#btnLobby');
  await p.waitForSelector('#online:not(.hidden) #wGames:not(.hidden)', { timeout: 20000 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/${t}-lobby.png`, fullPage: false });
  await p.click('#online .wseg:not(.wsort) button[data-t="board"]');
  await waitBoard(p);
  const lobbyBoard = await p.evaluate(boardInfo);
  logs[t + '-lobbytab'] = lobbyBoard;
  await p.screenshot({ path: `${OUT}/${t}-lobby-tab-board.png`, fullPage: false });
  ok(t + ' lobby Leaderboard tab opens boardpage', lobbyBoard.boardpage && !lobbyBoard.prof.visible, lobbyBoard);

  if (t === 'iphone-852x393') {
    const kills = await p.evaluate(async () => {
      const btn = document.querySelector('#wBoardSort button[data-s="kills"]');
      if (btn) btn.click();
    });
    await waitBoard(p);
    const killInfo = await p.evaluate(boardInfo);
    logs[t + '-kills'] = killInfo;
    await p.screenshot({ path: `${OUT}/${t}-kills-tab.png`, fullPage: false });
    ok(t + ' Kills tab still lists players', killInfo.rowCount === lobbyBoard.rowCount || killInfo.rowCount > 0, { kills: killInfo.rowCount, wave: lobbyBoard.rowCount });
    // scroll to exercise sticky pin if a me-row exists (often none when signed out)
    await p.evaluate(() => { const box = document.getElementById('wRows'); if (box) box.scrollTop = box.scrollHeight; });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${t}-scrolled.png`, fullPage: false });
    await p.click('#wBoardSort button[data-s="wave"]');
    await waitBoard(p);
  }

  await p.click('#online .wback');
  await p.waitForTimeout(400);
  const backLobby = await p.evaluate(() => ({
    online: !!(document.getElementById('online') && !document.getElementById('online').classList.contains('hidden')),
    games: !!(document.getElementById('wGames') && !document.getElementById('wGames').classList.contains('hidden')),
    boardpage: !!(document.getElementById('online') && document.getElementById('online').classList.contains('boardpage')),
    titleHidden: !!(document.getElementById('title') && document.getElementById('title').classList.contains('hidden')),
  }));
  logs[t + '-back-lobby'] = backLobby;
  await p.screenshot({ path: `${OUT}/${t}-back-lobby.png`, fullPage: false });
  ok(t + ' Back from lobby-opened board returns to World Lobby', backLobby.online && backLobby.games && !backLobby.boardpage && backLobby.titleHidden, backLobby);

  await ctx.close();
}

fs.writeFileSync(OUT + '/metrics.json', JSON.stringify(logs, null, 2));
await b.close();
if (fails.length) {
  console.log('FAILED', fails.length);
  fails.forEach(f => console.log('-', f.n, JSON.stringify(f.e).slice(0, 400)));
  process.exit(1);
}
console.log('ALL OK');
