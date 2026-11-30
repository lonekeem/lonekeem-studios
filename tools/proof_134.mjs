import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4194/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-134-proof';
mkdirSync(OUT, { recursive: true });

function seedStorage(opts = {}) {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  const step = opts.step ?? 0;
  const played = opts.played ?? false;
  const ch = opts.ch ?? 1;
  const save = {
    v: 3, step, cash: 400, xp: 0, level: 1, owned: ['fists', 'pistol'], outfits: ['classic'],
    cosmetics: [], up: {}, ammo: { light: 24, shell: 0, rifle: 0, bolt: 0, fuel: 0, gl: 0 },
    mags: { pistol: 12 }, grenades: 0, meds: 1, armor: null, armors: [], pages: [], items: [],
    loot: [], cur: 'pistol', kills: 0, bites: 0, done: false, ch, done2: false, played,
  };
  if (opts.ck) save.ck = opts.ck;
  localStorage.setItem('atq3_save', JSON.stringify(save));
}

async function dismiss(page) {
  for (let i = 0; i < 48; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden') && getComputedStyle(warn).display !== 'none') warn.click();
      for (const b of document.querySelectorAll('button')) {
        const t = (b.textContent || '').trim();
        if (t === 'Skip for now' || t === 'Skip' || /^skip/i.test(t)) b.click();
      }
      const vid = document.querySelector('#intro video, video#introVid, #introVid');
      if (vid) { try { vid.pause(); vid.currentTime = 99; vid.dispatchEvent(new Event('ended')); } catch (e) {} }
      const skip = document.getElementById('introSkip') || document.getElementById('btnIntroSkip');
      if (skip) skip.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

function menuInfo() {
  const ids = ['btnContinue', 'btnOnline', 'btnStory', 'btnSurvival', 'btnLeaderboard', 'btnSettings', 'btnLobby', 'btnBoard', 'btnSurvKeem', 'foot'];
  const out = { version: '', buttons: {}, order: [] };
  const ft = document.getElementById('foot');
  out.version = (ft && ft.textContent) || '';
  const title = document.getElementById('title');
  const menu = title && title.querySelector('.menu');
  if (menu) {
    out.order = [...menu.querySelectorAll(':scope > button, :scope > .mpane, :scope > div')].map(el => el.id || el.className);
    out.menuButtons = [...menu.querySelectorAll('button')].filter(b => b.offsetParent).map(b => ({ id: b.id, y: Math.round(b.getBoundingClientRect().y), text: (b.textContent || '').replace(/\s+/g, ' ').trim() }));
  }
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) { out.buttons[id] = null; continue; }
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    out.buttons[id] = {
      text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
      hidden: el.classList.contains('hidden') || cs.display === 'none',
      y: Math.round(r.y), x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height),
    };
  }
  const tbg = title && title.querySelector('.tbg');
  out.titleBg = tbg ? (tbg.getAttribute('style') || '') : '';
  return out;
}

const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });

const PHONES = [
  { tag: 'iphone', d: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' }, viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { tag: 'pixel', d: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' }, viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.5, userAgent: devices['Pixel 7'].userAgent },
];

const results = [];
let fail = 0;
const ok = (n, p, x) => { if (!p) fail++; results.push({ n, p: !!p, x: x ?? null }); console.log(p ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };

async function ctxFor(phone, init) {
  const ctx = await b.newContext({
    ...phone.d,
    viewport: phone.viewport,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: phone.deviceScaleFactor,
    userAgent: phone.userAgent || phone.d.userAgent,
  });
  await ctx.addInitScript(seedStorage, init);
  const page = await ctx.newPage();
  page.setDefaultTimeout(180000);
  const errors = [], notFound = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('response', r => {
    if (r.status() === 404 && /4194|lonekeem|opening-splash|studio-intro|atq-studio/.test(r.url())) notFound.push(r.url());
  });
  return { ctx, page, errors, notFound };
}

for (const phone of PHONES) {
  const { ctx, page, errors, notFound } = await ctxFor(phone, { played: true, step: 12, ch: 2, ck: { step: 12, at: Date.now() } });
  await page.goto(URL, { waitUntil: 'load', timeout: 180000 });
  const titled = await dismiss(page);
  ok(`${phone.tag} reached title`, titled);
  await page.waitForTimeout(600);
  const menu = await page.evaluate(menuInfo);
  await page.screenshot({ path: `${OUT}/${phone.tag}-title.png`, fullPage: false });
  ok(`${phone.tag} footer is v1.9.134`, /v1\.9\.134/.test(menu.version), menu.version);
  ok(`${phone.tag} #btnLobby present`, !!(menu.buttons.btnLobby && !menu.buttons.btnLobby.hidden), menu.buttons.btnLobby);
  const keem = menu.buttons.btnSurvKeem;
  ok(`${phone.tag} Play as Keem present`, !!(keem && /Play as Keem/i.test(keem.text)), keem);
  const surv = menu.buttons.btnSurvival, board = menu.buttons.btnLeaderboard;
  ok(`${phone.tag} Leaderboard is a green menu button under Survival`, !!(surv && board && !board.hidden && board.y > surv.y), { surv: surv && { y: surv.y, text: surv.text }, board: board && { y: board.y, text: board.text } });
  ok(`${phone.tag} Continue visible for in-progress save`, !!(menu.buttons.btnContinue && !menu.buttons.btnContinue.hidden), menu.buttons.btnContinue);
  ok(`${phone.tag} title uses opening splash`, /opening-splash\.jpg/.test(menu.titleBg), menu.titleBg);

  // Studio opening picture (approved splash), typography card hidden
  const studio = await page.evaluate(() => {
    const st = document.getElementById('studio');
    st.classList.remove('hidden');
    document.getElementById('title')?.classList.add('hidden');
    const sbg = st.querySelector('.sbg');
    const scard = st.querySelector('.scard');
    const cs = sbg && getComputedStyle(sbg);
    const cr = scard && scard.getBoundingClientRect();
    return {
      hasPhoto: st.classList.contains('has-photo'),
      bg: sbg ? (sbg.getAttribute('style') || '') : '',
      bgSize: cs && cs.backgroundImage,
      scardW: cr ? Math.round(cr.width) : null,
      scardH: cr ? Math.round(cr.height) : null,
    };
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${phone.tag}-studio.png`, fullPage: false });
  ok(`${phone.tag} studio uses opening splash`, /opening-splash\.jpg/.test(studio.bg), studio);
  ok(`${phone.tag} studio typography card is hidden so the photo can carry the title`, studio.scardW === 0 && studio.scardH === 0, studio);

  // hide studio again
  await page.evaluate(() => {
    document.getElementById('studio')?.classList.add('hidden');
    document.getElementById('title')?.classList.remove('hidden');
  });

  // Chapter 1 start should request the opening cutscene
  const started = await page.evaluate(() => {
    const p = window.__atq && window.__atq.play;
    if (!p) return false;
    p(0);
    return true;
  });
  ok(`${phone.tag} play hook fired`, started);
  try {
    await page.waitForFunction(() => {
      const g = window.__atq && window.__atq.game;
      return !!(g && (g.wantPrologue || g.cut || g.running));
    }, null, { timeout: 90000 });
  } catch (e) { /* checked below */ }
  await page.waitForTimeout(1200);
  const ch1 = await page.evaluate(() => {
    const g = window.__atq && window.__atq.game;
    return {
      state: window.__atq && window.__atq.state,
      wantPrologue: !!(g && g.wantPrologue),
      hasCut: !!(g && g.cut),
      holdSave: !!(g && g.holdSave),
      running: !!(g && g.running),
    };
  });
  await page.screenshot({ path: `${OUT}/${phone.tag}-ch1-opening.png`, fullPage: false });
  ok(`${phone.tag} Chapter 1 start wants the opening cutscene`, !!(ch1.wantPrologue || ch1.hasCut), ch1);

  ok(`${phone.tag} 0 page errors`, errors.length === 0, errors.slice(0, 6));
  ok(`${phone.tag} 0 404s`, notFound.length === 0, notFound.slice(0, 6));
  await ctx.close();

  // Mid-chapter Continue must NOT play the opening cutscene
  const mid = await ctxFor(phone, { played: true, step: 3, ch: 1, ck: { step: 3, at: Date.now() } });
  await mid.page.goto(URL, { waitUntil: 'load', timeout: 180000 });
  const midTitle = await dismiss(mid.page);
  ok(`${phone.tag} mid-chapter reached title`, midTitle);
  await mid.page.evaluate(() => window.__atq.play(3));
  try { await mid.page.waitForFunction(() => window.__atq && window.__atq.game && (window.__atq.game.running || window.__atq.state === 'play'), null, { timeout: 90000 }); } catch (e) {}
  await mid.page.waitForTimeout(800);
  const midRes = await mid.page.evaluate(() => {
    const g = window.__atq && window.__atq.game;
    return { state: window.__atq && window.__atq.state, wantPrologue: !!(g && g.wantPrologue), hasCut: !!(g && g.cut), running: !!(g && g.running) };
  });
  await mid.page.screenshot({ path: `${OUT}/${phone.tag}-midchapter.png`, fullPage: false });
  ok(`${phone.tag} mid-chapter Continue does not play the opening cutscene`, !midRes.wantPrologue && !midRes.hasCut, midRes);
  ok(`${phone.tag} mid-chapter 0 page errors`, mid.errors.length === 0, mid.errors.slice(0, 6));
  await mid.ctx.close();

  // Other chapter (Ch 5 start) must NOT play it
  const other = await ctxFor(phone, { played: true, step: 20, ch: 5 });
  await other.page.goto(URL, { waitUntil: 'load', timeout: 180000 });
  await dismiss(other.page);
  await other.page.evaluate(() => window.__atq.play(20));
  try { await other.page.waitForFunction(() => window.__atq && window.__atq.game && (window.__atq.game.running || window.__atq.state === 'play'), null, { timeout: 90000 }); } catch (e) {}
  await other.page.waitForTimeout(800);
  const othRes = await other.page.evaluate(() => {
    const g = window.__atq && window.__atq.game;
    return { state: window.__atq && window.__atq.state, wantPrologue: !!(g && g.wantPrologue), hasCut: !!(g && g.cut), running: !!(g && g.running) };
  });
  await other.page.screenshot({ path: `${OUT}/${phone.tag}-ch5.png`, fullPage: false });
  ok(`${phone.tag} Chapter 5 start does not play the opening cutscene`, !othRes.wantPrologue && !othRes.hasCut, othRes);
  await other.ctx.close();
}

writeFileSync(`${OUT}/results.json`, JSON.stringify({ fail, results }, null, 2));
console.log(fail ? `\n${fail} FAIL` : '\nALL OK');
await b.close();
process.exit(fail ? 1 : 0);
