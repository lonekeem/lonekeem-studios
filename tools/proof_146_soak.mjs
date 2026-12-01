// Short High-quality soak in a local town (never the real lobby) while a car is driven.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_OUT || '/tmp/atq-vehsfx-soak';
const SECS = Number(process.env.ATQ_SOAK || 45);
mkdirSync(OUT, { recursive: true });

const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', voices: false, music: 0, sfxVol: 1, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists', 'pistol'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
};

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage'],
});
const DSF = Number(process.env.ATQ_DSF || 1);
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e.message || e)));
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i = 0; i < 50; i++) {
  const ok = await page.evaluate(() => {
    document.getElementById('gateSkip')?.click();
    document.getElementById('btnWarn')?.click();
    for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
    const t = document.getElementById('title');
    return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
  }).catch(() => false);
  if (ok) break;
  await page.waitForTimeout(200);
}
const room = 'test-vehsfx-soak-' + Date.now().toString(36);
await page.evaluate(async (room) => {
  document.getElementById('title')?.classList.add('hidden');
  const tw = await import('/src/mp/town/town.js');
  const look = { v: 1, name: 'Driver', base: 'mp_m1', skin: { t: .3, u: .2 }, hair: { id: 'buzz', c: '#15100c' }, worn: { top: { id: 'tee', c: '#ecebe6' }, pants: { id: 'jeans', c: '#2a2a2e' }, shoes: { id: 'sneaker', c: '#17171a' } }, acc: {} };
  await tw.enterTown({ look, solo: true, local: true, room, onExit: () => {} });
}, room);
await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
await page.evaluate(() => {
  const T = window.__mpTown;
  try { T.aud && T.aud.unlock && T.aud.unlock(true); } catch (e) {}
  const car = (T.cars() || []).find(c => c.kind === 'sedan') || T.cars()[0];
  if (car) { T.setPos(car.x + 2.4, car.z); T.enter(car); T.setDrive({ gas: 1 }); }
});
const t0 = Date.now();
const samples = [];
try {
  while (Date.now() - t0 < SECS * 1000) {
    await page.waitForTimeout(2000);
    const snap = await page.evaluate(() => {
      const T = window.__mpTown;
      const st = T && T.stats ? T.stats() : {};
      return { calls: st.calls, tris: st.tris, fps: (T && T.frameTimes && T.frameTimes().slice(-5)) || [] };
    }).catch(e => ({ err: String(e) }));
    samples.push(snap);
    if (snap && snap.err && /crash|Target closed|destroyed/i.test(snap.err)) break;
  }
} catch (e) {
  samples.push({ err: String(e) });
  console.log('soak loop ended', e.message || e);
}
try { await page.screenshot({ path: OUT + '/soak-high.png', timeout: 8000 }); } catch (e) { console.log('soak shot skip', e.message); }
writeFileSync(OUT + '/soak.json', JSON.stringify({ secs: SECS, errors, samples, elapsed: Date.now() - t0 }, null, 2));
console.log('soak High', SECS, 's samples', samples.length, 'errors', errors.length, samples[samples.length - 1]);
try { await b.close(); } catch (e) {}
const crashed = samples.some(s => s && s.err);
if (errors.length || crashed || samples.length < 3) process.exit(1);
