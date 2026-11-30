import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = 'http://127.0.0.1:4188/';
const OUT = '/workspace/atq-128-keep/proof';
mkdirSync(OUT, { recursive: true });

function seedStorage({ qual, pending, lost }) {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual, voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: false,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  if (pending) localStorage.setItem('atq_boot_pending', JSON.stringify({ qual: pending, t: Date.now() - 5000 }));
  else localStorage.removeItem('atq_boot_pending');
  if (lost) localStorage.setItem('atq_gl_lost', JSON.stringify({ qual: lost, t: Date.now() - 2000 }));
  else localStorage.removeItem('atq_gl_lost');
}

async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });

const PHONES = [
  { tag: 'iphone', d: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' }, viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel', d: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' }, viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.5, userAgent: devices['Pixel 7'].userAgent },
];

const results = [];
let fail = 0;
const ok = (n, p, x) => { if (!p) fail++; const row = { n, p: !!p, x: x ?? null }; results.push(row); console.log(p ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };

async function runCase(phone, name, init, expect) {
  const ctx = await b.newContext({
    ...phone.d,
    viewport: phone.viewport,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: phone.deviceScaleFactor,
    userAgent: phone.userAgent,
  });
  await ctx.addInitScript(seedStorage, init);
  const page = await ctx.newPage();
  const errors = [];
  const notFound = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('response', r => { if (r.status() === 404 && /lonekeem|4188/.test(r.url())) notFound.push(r.url()); });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const title = await dismiss(page);
  await page.waitForTimeout(1400);
  const info = await page.evaluate(() => {
    const boot = window.__atqQualBoot || null;
    const S = (window.__atq && window.__atq.settings) || {};
    const sel = document.getElementById('sQual');
    const ultra = sel && sel.querySelector('option[value="ultra"]');
    const notice = document.getElementById('atqQualNotice');
    const lobby = document.getElementById('btnLobby');
    return {
      titleOn: !!(document.getElementById('title') && !document.getElementById('title').classList.contains('hidden')),
      boot,
      qual: S.qual,
      sel: sel && sel.value,
      ultraHidden: !!(ultra && (ultra.hidden || ultra.disabled || ultra.style.display === 'none')),
      ultraText: ultra && ultra.textContent,
      toast: (notice && notice.textContent) || window.__atqQualToast || '',
      toastOn: !!(notice && getComputedStyle(notice).opacity !== '0' && getComputedStyle(notice).display !== 'none'),
      lobby: !!(lobby && lobby.id === 'btnLobby'),
      options: sel ? Array.from(sel.options).filter(o => !o.hidden && !o.disabled).map(o => o.value) : [],
    };
  });
  const tag = `${phone.tag}-${name}`;
  await page.screenshot({ path: `${OUT}/${tag}-title.png`, timeout: 60000 });
  await page.evaluate(() => { document.getElementById('btnSettings')?.click(); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${tag}-settings.png`, timeout: 60000 });
  ok(tag + ' title visible', title && info.titleOn, { title, titleOn: info.titleOn });
  ok(tag + ' quality is ' + expect.qual, info.qual === expect.qual && info.sel === expect.qual, { qual: info.qual, sel: info.sel, boot: info.boot });
  ok(tag + ' boot source ' + expect.source, info.boot && info.boot.source === expect.source, info.boot);
  ok(tag + ' toast mentions Medium', /Medium/i.test(info.toast || ''), info.toast);
  ok(tag + ' notice visible on title', info.toastOn, { toastOn: info.toastOn, toast: info.toast });
  ok(tag + ' Ultra hidden or disabled', info.ultraHidden && !info.options.includes('ultra'), { hidden: info.ultraHidden, options: info.options, text: info.ultraText });
  ok(tag + ' #btnLobby present', info.lobby);
  ok(tag + ' 0 page errors', errors.length === 0, errors);
  ok(tag + ' 0 404s', notFound.length === 0, notFound);
  await ctx.close();
  return info;
}

for (const phone of PHONES) {
  await runCase(phone, 'migrate', { qual: 'ultra', pending: null, lost: null }, { qual: 'med', source: 'migrate' });
  await runCase(phone, 'crash', { qual: 'ultra', pending: 'ultra', lost: null }, { qual: 'med', source: 'crash' });
  await runCase(phone, 'lost', { qual: 'ultra', pending: null, lost: 'ultra' }, { qual: 'med', source: 'crash' });
}

await b.close();
writeFileSync(`${OUT}/results.json`, JSON.stringify({ fail, results }, null, 2));
if (fail) { console.error('FAILED', fail); process.exit(1); }
console.log('PROOF OK', OUT);
