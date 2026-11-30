import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
const OUT = '/workspace/atq-car-proof';
mkdirSync(OUT, { recursive: true });
const URL = 'http://127.0.0.1:4185/tools/car_studio.html?q=med';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'networkidle', timeout: 120000 });
await p.waitForFunction(() => !!window.__studio, null, { timeout: 30000 });

const shots = [
  // 3/4 front day — same-ish angle as the 122 in-game shots
  ['sedan', false, 0.95, 5.6, 0.72, 0.22, '123-studio-sedan-34-day.png'],
  ['truck', false, 0.95, 6.4, 0.8, 0.22, '123-studio-pickup-34-day.png'],
  ['boxtruck', false, 0.95, 8.2, 1.15, 0.2, '123-studio-boxtruck-34-day.png'],
  ['semi', false, 0.95, 10.0, 1.25, 0.18, '123-studio-semi-34-day.png'],
  ['military', false, 0.95, 7.4, 1.0, 0.22, '123-studio-military-34-day.png'],
  ['suv', false, 0.95, 6.0, 0.8, 0.22, '123-studio-suv-34-day.png'],
  ['police', false, 0.95, 5.8, 0.72, 0.22, '123-studio-police-34-day.png'],
  ['hatchback-sports', false, 0.95, 5.4, 0.7, 0.22, '123-studio-hatch-34-day.png'],
  // side — wheels and rims must be obvious
  ['sedan', false, Math.PI / 2, 5.4, 0.7, 0.08, '123-studio-sedan-side.png'],
  ['truck', false, Math.PI / 2, 6.2, 0.8, 0.08, '123-studio-pickup-side.png'],
  ['semi', false, Math.PI / 2, 9.4, 1.15, 0.08, '123-studio-semi-side.png'],
  // night 3/4
  ['sedan', true, 0.95, 5.6, 0.72, 0.22, '123-studio-sedan-34-night.png'],
  ['truck', true, 0.95, 6.4, 0.8, 0.22, '123-studio-pickup-34-night.png'],
  // wheel close-up
  ['sedan', false, 1.15, 1.35, 0.33, 0.08, '123-studio-sedan-wheel.png', 0.88, 1.36],
  // interior-ish through glass, slightly front-side
  ['sedan', false, 1.15, 3.2, 0.95, 0.12, '123-studio-sedan-glass.png'],
];
for (const row of shots) {
  const [kind, night, yaw, dist, lookY, pitch, file, lookX = 0, lookZ = 0] = row;
  await p.evaluate(({ kind, night, yaw, dist, lookY, pitch, lookX, lookZ }) => {
    window.__studio.show(kind, night, yaw, dist, lookY, pitch, lookX, lookZ);
  }, { kind, night, yaw, dist, lookY, pitch, lookX, lookZ });
  await p.waitForTimeout(120);
  await p.screenshot({ path: `${OUT}/${file}`, timeout: 60000 });
  console.log('shot', file);
}
await b.close();
console.log('STUDIO DONE');
