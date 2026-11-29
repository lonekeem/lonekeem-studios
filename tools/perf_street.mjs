import { chromium, devices } from 'playwright';
import fs from 'fs';
const URL = process.env.ATQ_URL;
const OUT = process.env.ATQ_PROOF;
const quals = (process.env.ATQ_QUALS || 'low,med,high,ultra').split(',');
const installGate = ({ qual, at }) => {
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual, gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0,
    hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
};
const iphone = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent };
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const collect = () => {
  const g = window.__atq.game, r = g.renderer;
  if (r.info) r.info.autoReset = false;
  if (r.info && r.info.reset) r.info.reset();
  r.render(g.scene, g.camera);
  return {
    q: g.Q && g.Q.name, pr: g.pr, shadows: !!(r.shadowMap && r.shadowMap.enabled),
    shadowMap: g.moon && g.moon.shadow && g.moon.shadow.mapSize && g.moon.shadow.mapSize.x,
    post: !!g.composer, camFar: g.camera && g.camera.far,
    calls: r.info.render.calls, triangles: r.info.render.triangles,
    textures: r.info.memory.textures, geometries: r.info.memory.geometries,
    programs: (r.info.programs && r.info.programs.length) || 0,
  };
};
const results = {};
for (const qual of quals) {
  const ctx = await b.newContext(iphone);
  await ctx.addInitScript(installGate, { qual, at: Date.now() - 86400000 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message || e)));
  await p.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
  await p.evaluate(() => {
    const g = window.__atq.game;
    for (let i = 0; i < 120; i++) { try { g.skipLine && g.skipLine(); } catch (e) {} }
    g.cut = null; g.paused = false; g.god = true;
    if (g.player && g.player.root) g.player.root.position.set(2, 0, -12);
    g.cam.yaw = 0.55; g.cam.pitch = -0.18; g.cam.dist = 7.2;
    for (let i = 0; i < 50; i++) { try { g.update(1 / 60, 1 / 60); } catch (e) {} }
    g.paused = true;
  });
  const perf = await p.evaluate(collect);
  perf.errs = errs;
  results[qual] = perf;
  console.log('PERF', qual, JSON.stringify(perf));
  await ctx.close();
}
fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
await b.close();
console.log('WROTE', OUT);
