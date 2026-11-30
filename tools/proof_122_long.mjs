import { chromium, devices } from 'playwright';
const URL = 'http://127.0.0.1:4184/';
const OUT = '/workspace/atq-car-proof';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
};
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i = 0; i < 40; i++) {
  const ok = await p.evaluate(() => {
    const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip'); if (skip) skip.click();
    const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
    for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
    const t = document.getElementById('title');
    return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
  }).catch(() => false);
  if (ok) break;
  await p.waitForTimeout(250);
}
await p.evaluate(async () => {
  document.getElementById('title')?.classList.add('hidden');
  const tw = await import('/src/mp/town/town.js');
  const look = { v: 1, name: 'Keem', exclusive: 'skin.keem_story' };
  await tw.enterTown({ look, solo: true, local: true, room: 'test-cars-long', onExit: () => {} });
});
await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
await p.waitForTimeout(400);
for (const kind of ['boxtruck', 'semi', 'military']) {
  await p.evaluate(({ kind }) => {
    const T = window.__mpTown;
    const list = T.cars() || [];
    for (const o of list) if (o.g) o.g.visible = o.kind === kind;
    const c = list.find(x => x.kind === kind);
    c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.sync();
    T.setDay(0.45); T.setPos(-22, 24);
    T.scene.traverse(o => { if (o.isSprite) o.visible = false; });
    const fwd = 7.2, side = 4.4;
    const dx = Math.sin(c.ry) * fwd + Math.cos(c.ry) * side;
    const dz = Math.cos(c.ry) * fwd - Math.sin(c.ry) * side;
    window.__atqPhoto = { x: c.x, z: c.z, yaw: Math.atan2(dx, dz), dist: Math.hypot(dx, dz), fov: 40, y: 1.85, lookY: 1.15 };
  }, { kind });
  await p.waitForTimeout(350);
  const file = kind === 'boxtruck' ? '122-iphone-boxtruck-day.png' : kind === 'semi' ? '122-iphone-semi-day.png' : '122-iphone-military-day.png';
  await p.screenshot({ path: `${OUT}/${file}`, timeout: 120000 });
  console.log('shot', file);
}
await p.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await b.close();
console.log('DONE');
