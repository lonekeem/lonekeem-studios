import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
const OUT = '/workspace/atq-car-proof';
mkdirSync(OUT, { recursive: true });
const URL = 'http://127.0.0.1:4186/tools/car_studio.html?q=med&src=kenney';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
p.on('pageerror', e => console.log('PAGEERROR', e.message));
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()); });
await p.goto(URL, { waitUntil: 'networkidle', timeout: 120000 });
await p.waitForFunction(() => window.__studio && window.__studio.ready, null, { timeout: 60000 });

const shots = [
  ['sedan', false, 0.95, 5.6, 0.72, 0.22, '124-studio-sedan-34-day.png'],
  ['truck', false, 0.95, 6.4, 0.8, 0.22, '124-studio-pickup-34-day.png'],
  ['boxtruck', false, 0.95, 8.2, 1.15, 0.2, '124-studio-boxtruck-34-day.png'],
  ['semi', false, 0.95, 10.0, 1.25, 0.18, '124-studio-semi-34-day.png'],
  ['military', false, 0.95, 7.4, 1.0, 0.22, '124-studio-military-34-day.png'],
  ['suv', false, 0.95, 6.0, 0.8, 0.22, '124-studio-suv-34-day.png'],
  ['police', false, 0.95, 5.8, 0.72, 0.22, '124-studio-police-34-day.png'],
  ['hatchback-sports', false, 0.95, 5.4, 0.7, 0.22, '124-studio-hatch-34-day.png'],
  ['van', false, 0.95, 6.4, 0.9, 0.22, '124-studio-van-34-day.png'],
  ['taxi', false, 0.95, 5.6, 0.72, 0.22, '124-studio-taxi-34-day.png'],
  ['ambulance', false, 0.95, 7.0, 1.0, 0.22, '124-studio-ambulance-34-day.png'],
  ['suv-luxury', false, 0.95, 6.0, 0.8, 0.22, '124-studio-suvlux-34-day.png'],
  ['sedan', false, Math.PI / 2, 5.4, 0.7, 0.08, '124-studio-sedan-side.png'],
  ['truck', false, Math.PI / 2, 6.2, 0.8, 0.08, '124-studio-pickup-side.png'],
  ['semi', false, Math.PI / 2, 9.4, 1.15, 0.08, '124-studio-semi-side.png'],
  ['sedan', true, 0.95, 5.6, 0.72, 0.22, '124-studio-sedan-34-night.png'],
  ['truck', true, 0.95, 6.4, 0.8, 0.22, '124-studio-pickup-34-night.png'],
  ['sedan', false, 1.15, 3.2, 0.95, 0.12, '124-studio-sedan-glass.png'],
];
for (const row of shots) {
  const [kind, night, yaw, dist, lookY, pitch, file, lookX = 0, lookZ = 0] = row;
  const info = await p.evaluate(({ kind, night, yaw, dist, lookY, pitch, lookX, lookZ }) => {
    return window.__studio.show(kind, night, yaw, dist, lookY, pitch, lookX, lookZ);
  }, { kind, night, yaw, dist, lookY, pitch, lookX, lookZ });
  console.log(file, JSON.stringify(info));
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${OUT}/${file}`, timeout: 60000 });
}

// Wheel close-up: aim at the actual front-right wheel
const winfo = await p.evaluate(() => {
  const info = window.__studio.show('sedan', false, 1.15, 1.35, 0.33, 0.08, 0, 0);
  return info;
});
console.log('sedan bounds for wheel', winfo);
// get exact wheel pos and reframe
const wpos = await p.evaluate(() => {
  // last car is in scene; __studio.show returns wheel world pos
  return window.__studio.show('sedan', false, 1.15, 1.35, 0.33, 0.08, 0, 0);
});
if (wpos && wpos.wheel) {
  const [wx, wy, wz] = wpos.wheel;
  // Stand outboard of the right-front wheel so spokes read clearly (not inside the well)
  await p.evaluate(({ wx, wy, wz }) => {
    window.__studio.show('sedan', false, 1.2, 3.05, 0.55, 0.1, 0, 1.15);
  }, { wx, wy, wz });
  await p.waitForTimeout(120);
}
await p.screenshot({ path: `${OUT}/124-studio-sedan-wheel.png`, timeout: 60000 });
console.log('shot 124-studio-sedan-wheel.png');
await b.close();
console.log('STUDIO DONE');
