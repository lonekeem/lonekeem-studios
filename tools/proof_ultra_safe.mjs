// v1.9.113: Ultra memory budget, ?q= override, crash-recovery. iPhone landscape + Pixel 7.
import { chromium, devices } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4179/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-ultra-safe-proof';
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : '');
};

const install = (qual, pending) => (args) => {
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual: args.qual, gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0,
    hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: args.at }));
  if (args.pending) localStorage.setItem('atq_boot_pending', JSON.stringify({ qual: args.pending, t: Date.now() - 1000 }));
  else localStorage.removeItem('atq_boot_pending');
};

const iphone = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent };
const pixel = { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent };

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

async function openPage(dev, { qual = 'auto', pending = null, url = URL } = {}) {
  const ctx = await b.newContext(dev);
  await ctx.addInitScript(install(), { qual, pending, at: Date.now() - 86400000 });
  const p = await ctx.newPage();
  const errs = [], notFounds = [];
  p.on('pageerror', e => errs.push(String(e.message || e)));
  p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) notFounds.push(r.url()); });
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  return { ctx, p, errs, notFounds };
}

async function reachTitle(p) {
  await p.waitForFunction(() => document.body && document.body.dataset.dev, null, { timeout: 60000 });
  for (let i = 0; i < 40; i++) {
    const ready = await p.evaluate(() => {
      const t = document.getElementById('title');
      if (t && !t.classList.contains('hidden')) return 'title';
      const skip = document.getElementById('gateSkip');
      if (skip) { skip.click(); return 'clicked'; }
      return 'wait';
    });
    if (ready === 'title') return;
    await p.waitForTimeout(300);
  }
  await p.waitForFunction(() => {
    const t = document.getElementById('title');
    return t && !t.classList.contains('hidden');
  }, null, { timeout: 90000 });
}

async function openSettings(p) {
  await p.evaluate(() => document.getElementById('btnSettings')?.click());
  await p.waitForFunction(() => {
    const s = document.getElementById('settings');
    return s && !s.classList.contains('hidden');
  }, null, { timeout: 15000 });
}

// ---- ?q=low with ?atq= cache-bust, starting from saved Ultra (iPhone)
{
  const { ctx, p, errs, notFounds } = await openPage(iphone, { qual: 'ultra', url: URL.replace(/\/?$/, '/') + '?atq=bust112&q=low' });
  await reachTitle(p);
  const info = await p.evaluate(() => {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('atq3.settings') || '{}'); } catch (e) {}
    const q = window.__atq && window.__atq.qualityOf && window.__atq.qualityOf();
    return {
      ver: (document.getElementById('foot') || {}).textContent || '',
      btnLobby: !!document.getElementById('btnLobby'),
      stored: s.qual,
      pending: localStorage.getItem('atq_boot_pending'),
      budget: q && q.Q && { name: q.Q.name, pr: q.Q._pr, px: q.Q._budgetPx, max: q.Q._maxPx, samples: q.Q.samples, sm: q.Q.shadowMap, aniso: q.Q.aniso, aa: q.Q.aa },
    };
  });
  await openSettings(p);
  const sel = await p.evaluate(() => (document.getElementById('sQual') || {}).value);
  await p.screenshot({ path: path.join(OUT, 'iphone-q-low.png'), timeout: 60000 });
  ok('footer is v1.9.113', /v1\.9\.113/.test(info.ver), info.ver);
  ok('btnLobby present', info.btnLobby);
  ok('?atq=&q=low saved low (from Ultra)', info.stored === 'low', info);
  ok('settings select is low', sel === 'low', sel);
  ok('q=low cleared boot pending', !info.pending, info.pending);
  ok('iphone low budget under cap', info.budget && info.budget.px <= 2.6e6, info.budget);
  ok('?q=low no page errors', errs.length === 0, errs.slice(0, 5));
  ok('?q=low no 404s', notFounds.length === 0, notFounds.slice(0, 5));
  console.log('iphone ?q=low budget', info.budget);
  await ctx.close();
}

// ---- crash flag Ultra -> High on iPhone and Pixel 7
for (const [tag, dev] of [['iphone', iphone], ['pixel7', pixel]]) {
  const { ctx, p, errs, notFounds } = await openPage(dev, { qual: 'ultra', pending: 'ultra' });
  await reachTitle(p);
  await p.waitForTimeout(1200);
  const info = await p.evaluate(() => {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('atq3.settings') || '{}'); } catch (e) {}
    const toast = document.getElementById('toast');
    const q = window.__atq && window.__atq.qualityOf && window.__atq.qualityOf();
    return {
      stored: s.qual,
      toast: toast ? toast.textContent : '',
      toastOn: toast && toast.classList.contains('on'),
      bootMsg: window.__atqQualToast || null,
      budget: q && q.Q && { name: q.Q.name, pr: q.Q._pr, px: q.Q._budgetPx, max: q.Q._maxPx, samples: q.Q.samples, sm: q.Q.shadowMap, aniso: q.Q.aniso, aa: q.Q.aa },
    };
  });
  await openSettings(p);
  const sel = await p.evaluate(() => (document.getElementById('sQual') || {}).value);
  await p.screenshot({ path: path.join(OUT, `${tag}-crash-recover.png`), timeout: 60000 });
  ok(`${tag} crash Ultra stepped to High and saved`, info.stored === 'high', info);
  ok(`${tag} settings show High`, sel === 'high', sel);
  ok(`${tag} recovery toast mentions High`, /High/.test(info.toast || info.bootMsg || ''), { toast: info.toast, boot: info.bootMsg });
  ok(`${tag} Ultra-as-High budget under 3M`, info.budget && info.budget.px <= 3.0e6, info.budget);
  ok(`${tag} crash path no page errors`, errs.length === 0, errs.slice(0, 5));
  ok(`${tag} crash path no 404s`, notFounds.length === 0, notFounds.slice(0, 5));
  console.log(tag, 'crash-recover budget', info.budget);
  await ctx.close();
}

// ---- budget numbers for Ultra on both devices (no crash)
for (const [tag, dev] of [['iphone', iphone], ['pixel7', pixel]]) {
  const { ctx, p, errs } = await openPage(dev, { qual: 'ultra' });
  await reachTitle(p);
  const info = await p.evaluate(() => {
    const q = window.__atq && window.__atq.qualityOf && window.__atq.qualityOf();
    return q && q.Q && { name: q.Q.name, pr: q.Q._pr, px: q.Q._budgetPx, max: q.Q._maxPx, samples: q.Q.samples, sm: q.Q.shadowMap, aniso: q.Q.aniso, aa: q.Q.aa, dpr: (q.caps && q.caps.dpr) };
  });
  ok(`${tag} Ultra preset still named ultra`, info && info.name === 'ultra', info);
  ok(`${tag} Ultra pr well under device dpr 3/2.5`, info && info.pr <= 2.4, info);
  ok(`${tag} Ultra pixels under budget`, info && info.px <= info.max + 1, info);
  ok(`${tag} Ultra aniso <= 8`, info && info.aniso <= 8, info);
  if (tag === 'iphone') {
    ok('iphone Ultra samples <= 2', info && info.samples <= 2, info);
    ok('iphone Ultra shadow <= 1024', info && info.sm <= 1024, info);
  }
  console.log(tag, 'Ultra budget', info);
  fs.writeFileSync(path.join(OUT, `${tag}-ultra-budget.json`), JSON.stringify(info, null, 2));
  await ctx.close();
}

// ---- never-loop at Low
{
  const { ctx, p } = await openPage(iphone, { qual: 'low', pending: 'low' });
  await reachTitle(p);
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('atq3.settings') || '{}').qual);
  ok('crash on Low stays Low', stored === 'low', stored);
  await ctx.close();
}

await b.close();
if (fails.length) { console.error('FAILED', fails.length, fails); process.exit(1); }
console.log('ALL OK');
