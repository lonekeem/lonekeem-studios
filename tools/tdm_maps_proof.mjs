// Headless proof for the four TDM maps: walk audit (auto + low) and day/night screenshots.
// Serves nothing itself — point ATQ_URL at a vite dev/preview server.
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4173/tools/tdm/preview.html';
const OUT = process.env.ATQ_PROOF || '/opt/cursor/artifacts/tdm';
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + (e.message || e)));
page.on('console', msg => { if (msg.type() === 'error') errs.push('console: ' + msg.text()); });

await page.goto(URL, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__tdmReady === true, null, { timeout: 180000 });

const maps = await page.evaluate(() => window.__tdm.maps);
const shots = ['overview', 'ground', 'spawn', 'feature'];
const phases = ['day', 'night'];
const audits = [];
let failed = false;

for (const id of maps) {
  for (const quality of ['auto', 'low']) {
    const res = await page.evaluate(async ({ id, quality }) => window.__tdm.prepare(id, quality), { id, quality });
    audits.push({ id, quality, stats: res.stats, ok: res.audit.ok, errors: res.audit.errors, probed: res.audit.probed });
    console.log((res.audit.ok ? 'OK  ' : 'FAIL'), id, quality, 'draws', res.stats.drawCalls, 'tris', res.stats.triangles, 'cols', res.stats.colliders);
    if (!res.audit.ok) {
      failed = true;
      for (const e of res.audit.errors.slice(0, 12)) console.log('   ', e.kind, e.msg, JSON.stringify(e));
    }
    if (quality !== 'auto') continue;
    for (const phase of phases) for (const shot of shots) {
      await page.evaluate(({ phase, shot }) => window.__tdm.frame(phase, shot), { phase, shot });
      await page.waitForTimeout(40);
      const file = path.join(OUT, id + '-' + phase + '-' + shot + '.png');
      await page.screenshot({ path: file });
      console.log('shot', path.basename(file));
    }
  }
}

const reward = await page.evaluate(() => {
  const save = { xp: 10, level: 1, cash: 5, cosmetics: [] };
  const a = window.__tdm.showRewards({ mode: 'tdm', won: true, kills: 8, mvp: true, save });
  const again = { xp: save.xp, level: save.level, cash: save.cash, cosmetics: save.cosmetics.slice() };
  return { lines: a.lines, xp: a.xp, cash: a.cash, cosmetics: a.cosmetics, save: again };
});
await page.waitForTimeout(30);
await page.screenshot({ path: path.join(OUT, 'rewards-card.png') });
console.log('rewards', JSON.stringify(reward));
const rewardOk = reward.xp === 50 + 8 * 15 + 100 + 60 && reward.cash === 30 + 8 * 8 + 75 + 45 && reward.cosmetics.length === 3 && reward.save.cosmetics.length === 3;
console.log(rewardOk ? 'OK  ' : 'FAIL', 'grantMatchRewards', reward.xp, reward.cash);

fs.writeFileSync(path.join(OUT, 'audit.json'), JSON.stringify({ audits, reward, errs }, null, 2));
await b.close();
if (!rewardOk || failed || errs.length) {
  console.log('ERRORS', errs.slice(0, 8));
  process.exit(1);
}
console.log('ALL OK');
