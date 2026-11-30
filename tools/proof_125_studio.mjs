import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
const URL = 'http://127.0.0.1:4187/tools/fp_studio.html';
const OUT = '/workspace/atq-fp-proof';
mkdirSync(OUT, { recursive: true });
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
const ctx = await b.newContext({ viewport: { width: 1100, height: 620 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const shot = async (qs, file) => {
  const errs = [];
  p.once('pageerror', e => errs.push(String(e)));
  await p.goto(URL + qs, { waitUntil: 'networkidle', timeout: 120000 });
  await p.waitForFunction(() => window.__studio && window.__studio.ready, null, { timeout: 60000 });
  await p.waitForTimeout(250);
  await p.evaluate(() => window.__studioShot && window.__studioShot());
  await p.screenshot({ path: `${OUT}/${file}`, timeout: 60000 });
  console.log('shot', file, errs);
};
const guns = ['pistol','revolver','smg','shotgun','rifle','sniper','saw','lever','auto12','handcannon'];
const melee = ['bat','pan','machete','axe','chainsaw','katana','crowbar'];
const extra = ['harpoon','minigun','crossbow','flamer','launcher'];
for (const id of guns) {
  await shot(`?mode=weapon&id=${id}&yaw=0.95&pitch=0.22&dist=0.7`, `125-studio-${id}.png`);
}
for (const id of melee) {
  await shot(`?mode=weapon&id=${id}&yaw=0.95&pitch=0.15&dist=0.85`, `125-studio-${id}.png`);
}
for (const id of extra) {
  await shot(`?mode=weapon&id=${id}&yaw=0.95&pitch=0.18&dist=0.95`, `125-studio-${id}.png`);
}
// closer slide / barrel shots for a couple
await shot(`?mode=weapon&id=pistol&yaw=1.2&pitch=0.15&dist=0.28`, '125-studio-pistol-close.png');
await shot(`?mode=weapon&id=rifle&yaw=1.15&pitch=0.12&dist=0.45`, '125-studio-rifle-close.png');
await shot(`?mode=weapon&id=shotgun&yaw=1.1&pitch=0.1&dist=0.5`, '125-studio-shotgun-close.png');

// viewmodels
for (const id of ['pistol','rifle','shotgun','fists','bat','smg']) {
  await shot(`?mode=vm&id=${id}`, `125-studio-vm-${id}.png`);
}
// cockpits, wheel turned
for (const kind of ['sedan','suv','truck','van','boxtruck','semi','military']) {
  await shot(`?mode=cockpit&kind=${kind}&steer=0.55&color=%23c23a2a`, `125-studio-cockpit-${kind}.png`);
}
await b.close();
console.log('STUDIO DONE');
