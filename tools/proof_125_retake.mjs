import { chromium, devices } from 'playwright';
const URL = 'http://127.0.0.1:4187/';
const OUT = '/workspace/atq-fp-proof';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 2000, owned: ['fists','pistol','rifle','shotgun','smg','bat'], outfits: ['classic'], cur: 'pistol', done: true, ch: 24, maxCh: 24, mags: { pistol: 12, rifle: 30, shotgun: 6 }, ammo: { light: 80, rifle: 80, shell: 24 } }));
};
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
await p.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'domcontentloaded', timeout: 180000 });
await p.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
await p.waitForTimeout(800);
await p.evaluate(() => {
  const g = window.__atq.game;
  g.god = true; g.dlgQ = []; g.dlgCur = null; g.paused = false; g.cut = null;
  document.querySelectorAll('.toast, #toast, #dlg, #prompt').forEach(e => e.style.display = 'none');
  g.player.root.position.set(2, 0, 18);
  g.cam.fp = true; g.settings.fp = true;
  g.equip('pistol', true);
});
await p.waitForTimeout(500);
await p.screenshot({ path: `${OUT}/125-iphone-story-fp-pistol.png`, timeout: 120000 });
for (const id of ['rifle', 'shotgun', 'fists']) {
  await p.evaluate((id) => { const g = window.__atq.game; g.cut = null; g.cam.fp = true; g.equip(id, true); }, id);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/125-iphone-story-fp-${id}.png`, timeout: 120000 });
  console.log('retake', id);
}
await p.evaluate(() => {
  const g = window.__atq.game;
  if (!g.truck) g.setTruck(0);
  const T = g.truck;
  T.g.position.set(2, 0, 22); T.head = 0; T.ch = 0; T.g.rotation.y = 0; T.st = 0.5; T.v = 10;
  g.updateTruckCol && g.updateTruckCol();
  g.enterTruck();
  g.cam.fp = true; g.cam.pitch = 0.12;
});
await p.waitForTimeout(700);
await p.screenshot({ path: `${OUT}/125-iphone-story-cockpit.png`, timeout: 120000 });
console.log('retake cockpit');
await b.close();
console.log('RETAKE DONE');
