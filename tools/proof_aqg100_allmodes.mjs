// AQG-100 follow-up: All Modes lifetime kills on the standalone leaderboard.
// Real scores only (no ?worldmock, no inserted rows). Does not join the live lobby.
import { chromium } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4193/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-aqg100-proof2';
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
  const head = [...document.querySelectorAll('#wRows .wtr.wth > span')].map(el => el.textContent.trim());
  const mode = vis(document.getElementById('wBoardMode'));
  const waveBtn = document.querySelector('#wBoardSort button[data-s="wave"]');
  const allSel = !!(document.querySelector('#wBoardMode button[data-mode="all"]') || {}).classList?.contains('sel');
  const survSel = !!(document.querySelector('#wBoardMode button[data-mode="surv"]') || {}).classList?.contains('sel');
  return {
    boardpage: !!(online && online.classList.contains('boardpage')),
    allmodes: !!(online && online.classList.contains('allmodes')),
    title: ((document.querySelector('#online .whead h2') || {}).textContent || '').trim(),
    prof: vis(document.getElementById('wProf')),
    tabs: vis(document.getElementById('wTabs')),
    mode,
    waveVisible: !!(waveBtn && !waveBtn.classList.contains('hidden') && getComputedStyle(waveBtn).display !== 'none'),
    allSel, survSel,
    head,
    table: vis(rows),
    rowCount: list.length,
    visibleRows,
    names: list.map(el => (el.querySelector('b') || el).textContent.trim()),
    cells: list.map(el => [...el.querySelectorAll(':scope > span')].map(s => s.textContent.trim())),
    foot: ((document.getElementById('wBoardSub') || {}).textContent || '').trim(),
    lobbyBtn: !!document.getElementById('btnLobby'),
    playKeem: ((document.getElementById('btnSurvKeem') || {}).textContent || ''),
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

  await p.click('#btnLeaderboard');
  await waitBoard(p);
  const surv = await p.evaluate(boardInfo);
  logs[t + '-survival'] = surv;
  await p.screenshot({ path: `${OUT}/${t}-survival.png`, fullPage: false });
  ok(t + ' Survival boardpage', surv.boardpage && surv.title === 'LEADERBOARD' && surv.survSel && !surv.allmodes, surv);
  ok(t + ' Survival still has Best Wave', surv.waveVisible && surv.head.includes('Wave'), surv.head);
  ok(t + ' Survival lists more than one real row', surv.rowCount > 1, { rowCount: surv.rowCount, names: surv.names });
  ok(t + ' Survival footer is Survival-only', /Survival/i.test(surv.foot) && !/All Modes counts/i.test(surv.foot), surv.foot);

  await p.click('#wBoardMode button[data-mode="all"]');
  await waitBoard(p);
  const all = await p.evaluate(boardInfo);
  logs[t + '-allmodes'] = all;
  await p.screenshot({ path: `${OUT}/${t}-allmodes.png`, fullPage: false });
  ok(t + ' All Modes selected', all.allSel && all.allmodes && !all.waveVisible, { allSel: all.allSel, wave: all.waveVisible, head: all.head });
  ok(t + ' All Modes header is Kills and Head only', all.head.includes('Kills') && (all.head.includes('Head') || all.head.includes('Headshots')) && !all.head.includes('Wave'), all.head);
  ok(t + ' All Modes shows real backfilled scores', all.rowCount >= 3 && all.names.includes('Lone Keem') && all.names.includes('Nova'), { rowCount: all.rowCount, names: all.names, cells: all.cells });
  ok(t + ' All Modes footer lists the modes', /free roam/i.test(all.foot) && /horde/i.test(all.foot) && /co-op/i.test(all.foot) && /story/i.test(all.foot), all.foot);
  ok(t + ' no load error', !/Can't load/.test(all.foot + JSON.stringify(all.names)), all);
  ok(t + ' no page errors', !errs.length, errs);

  if (t === 'iphone-852x393') {
    await p.click('#wBoardSort button[data-s="hs"]');
    await waitBoard(p);
    const hs = await p.evaluate(boardInfo);
    logs[t + '-allmodes-hs'] = hs;
    await p.screenshot({ path: `${OUT}/${t}-allmodes-hs.png`, fullPage: false });
    ok(t + ' All Modes Headshots still lists the same players', hs.rowCount === all.rowCount && hs.allSel, { rowCount: hs.rowCount, names: hs.names });

    await p.click('#wBoardMode button[data-mode="surv"]');
    await waitBoard(p);
    const back = await p.evaluate(boardInfo);
    logs[t + '-back-survival'] = back;
    await p.screenshot({ path: `${OUT}/${t}-back-survival.png`, fullPage: false });
    ok(t + ' Survival tab restores Best Wave', back.survSel && back.waveVisible && back.head.includes('Wave'), back.head);

    await p.click('#wBoardKind button[data-kind="clans"]');
    await waitBoard(p);
    const clans = await p.evaluate(boardInfo);
    logs[t + '-clans'] = clans;
    await p.screenshot({ path: `${OUT}/${t}-clans.png`, fullPage: false });
    ok(t + ' Clans hides the All Modes row', clans.mode.exists && !clans.mode.visible, clans.mode);
    await p.click('#wBoardKind button[data-kind="players"]');
    await waitBoard(p);
  }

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
