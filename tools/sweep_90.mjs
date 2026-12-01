// AQG-90 sweep harness (copy of sweep_88). Local solo room only (Supabase blocked) — never joins the real lobby, never posts scores.
// ATQ_STEP=town|story:<n>  ATQ_VIEW=iphone|pixel7|wide471  ATQ_SCRIPT=<file with async (page, H) => {...}>
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-aqg90-proof';
const BASE = process.env.ATQ_BASE || 'http://127.0.0.1:4597/';
const VIEW = process.env.ATQ_VIEW || 'iphone';
const MODE = process.env.ATQ_STEP || 'town';
mkdirSync(OUT, { recursive: true });
const VIEWS = {
  iphone: { viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  pixel7: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  wide471: { viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
};
const errs = [], cons = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--disable-dev-shm-usage', '--disable-features=ServiceWorker', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext(VIEWS[VIEW]);
await ctx.route(/supabase\.co/, r => r.abort());
const page = await ctx.newPage();
page.on('crash', () => { console.log('PAGE CRASH', JSON.stringify(errs).slice(0, 4000), JSON.stringify(cons.slice(-30))); });
page.on('pageerror', e => { errs.push(String(e && (e.stack || e.message) || e).slice(0, 1500)); });
page.on('console', m => { cons.push(m.type() + ': ' + m.text().slice(0, 400)); });
await page.addInitScript((QUAL) => {
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
    s.qual = QUAL; s.voices = false; s.voiceVol = 0; s.music = 0; s.sfxVol = 0.0; s.ctlRev = 3;
    localStorage.setItem('atq3.settings', JSON.stringify(s));
    localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
  } catch (e) { /* ignore */ }
}, process.env.ATQ_QUAL || 'low');
const H = {
  OUT, VIEW, errs, cons,
  shot: async (name) => { const p = `${OUT}/${VIEW}-${name}.png`; await page.screenshot({ path: p, timeout: 150000 }); return p; },
  wait: (ms) => page.waitForTimeout(ms),
  hideShell: () => page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate', 'gateAge', 'gateAgree', 'gateKids']) { const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; } }
    const t = document.getElementById('toast'); if (t) { t.classList.remove('on'); t.textContent = ''; }
  }),
};
const url = MODE.startsWith('story:') ? `${BASE}?step=${MODE.split(':')[1]}&god&noprologue=1` : `${BASE}?noprologue=1&noload=1`;
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
if (MODE === 'town') {
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(() => { document.getElementById('gateSkip')?.click(); const w = document.getElementById('btnWarn'); if (w && !w.closest('.hidden')) w.click(); for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click(); const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none'); }).catch(() => false);
    if (ok) break; await page.waitForTimeout(250);
  }
  errs.push('--- town boot start');
  await page.evaluate(async () => {
    try { const t = document.getElementById('title'); window.__rotBefore = getComputedStyle(document.getElementById('btnRotate')).display; t?.classList.add('hidden'); } catch (e) {}
    const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room: 'sweep90-' + Date.now(), onExit: () => {} });
  });
  await H.hideShell();
  await page.waitForTimeout(4000);
  errs.push('--- town booted');
} else {
  await page.waitForTimeout(20000);
}
let extra = {};
if (process.env.ATQ_SCRIPT) {
  const src = readFileSync(process.env.ATQ_SCRIPT, 'utf8');
  const fn = eval(src);
  try { extra = (await fn(page, H)) || {}; } catch (e) { extra = { scriptError: String(e.stack || e).slice(0, 1500) }; }
}
const rep = { view: VIEW, mode: MODE, errs, cons: cons.slice(0, 60), extra };
writeFileSync(`${OUT}/${VIEW}-${(process.env.ATQ_TAG || MODE).replace(/[^a-z0-9]+/gi, '_')}.json`, JSON.stringify(rep, null, 2));
console.log(JSON.stringify(rep, null, 1).slice(0, 6000));
await browser.close();
