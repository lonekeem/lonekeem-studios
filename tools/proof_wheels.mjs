import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:5188/tools/car_studio.html?q=high';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-wheels-proof/after';
const NIGHT = process.env.ATQ_NIGHT === '1';
fs.mkdirSync(OUT, { recursive: true });

const KINDS = ['sedan', 'suv', 'suv-luxury', 'hatchback-sports', 'van', 'truck', 'police', 'taxi', 'ambulance', 'boxtruck', 'semi', 'military'];

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
p.setDefaultTimeout(180000);
const pageErrors = [];
p.on('pageerror', e => pageErrors.push(String(e.message || e)));
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await p.waitForFunction(() => !!(window.__studio && window.__studio.ready), null, { timeout: 180000 });

async function pose(kind, yaw, dist, lookY, pitch, lookX = 0, lookZ = 0) {
  return p.evaluate(({ kind, night, yaw, dist, lookY, pitch, lookX, lookZ }) => {
    return window.__studio.show(kind, night, yaw, dist, lookY, pitch, lookX, lookZ);
  }, { kind, night: NIGHT, yaw, dist, lookY, pitch, lookX, lookZ });
}

async function shot(kind, name, yaw, dist, lookY, pitch, lookX = 0, lookZ = 0) {
  const m = await pose(kind, yaw, dist, lookY, pitch, lookX, lookZ);
  await p.waitForTimeout(60);
  const file = path.join(OUT, `${kind}_${name}.jpg`);
  await p.screenshot({ path: file, type: 'jpeg', quality: 86 });
  return m;
}

const suffix = (n) => NIGHT ? n + '_night' : n;
const measures = {};
let bad = 0;
for (const kind of KINDS) {
  const info = await pose(kind, 0.7, 6.2, 0.7, 0.22);
  const H = (info && info.H) || 1.6;
  const L = (info && info.L) || 5;
  const lookY = Math.max(0.55, H * 0.42);
  const dist34 = Math.max(5.2, L * 1.15);
  const distSide = Math.max(5.4, L * 1.2);

  await shot(kind, suffix('front34'), 0.62, dist34, lookY, 0.20);
  await shot(kind, suffix('side'), Math.PI / 2, distSide, lookY, 0.08);
  await shot(kind, suffix('rear34'), Math.PI - 0.62, dist34, lookY, 0.20);

  const wheels = (info && info.wheels) || {};
  const wname = wheels['wheel-back-left'] ? 'wheel-back-left' : Object.keys(wheels)[0];
  const wp = wheels[wname] || [0.7, 0.45, -L * 0.25];
  await shot(kind, suffix('wheel_close'), Math.PI - 0.7, 2.05, wp[1], 0.10, wp[0], wp[2]);

  const fit = info.fit || [];
  const maxInset = fit.reduce((m, w) => Math.max(m, Math.abs(w.inset || 0)), 0);
  measures[kind] = { L, H, W: info.W, fit, maxInset };
  if (maxInset > 0.03) {
    bad++;
    console.log('WIDE INSET', kind, maxInset, JSON.stringify(fit));
  } else {
    console.log('ok', kind, 'maxInset', maxInset, 'W', info.W);
  }
}

fs.writeFileSync(path.join(OUT, 'measure.json'), JSON.stringify(measures, null, 2));
if (pageErrors.length) console.log('PAGE ERRORS', pageErrors);
console.log('done', OUT, 'bad', bad);
await b.close();
if (bad) process.exit(2);
