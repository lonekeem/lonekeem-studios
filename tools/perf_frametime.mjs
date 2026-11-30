// Steady-state street frame time + draw stats. Warmup 90 frames, then 90 timed renders.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL;
const OUT = process.env.ATQ_PROOF;
const quals = (process.env.ATQ_QUALS || 'low,med,high,ultra').split(',');
const devicespec = process.env.ATQ_DEVICE || 'iphone'; // iphone | pixel7

const installGate = ({ qual, at }) => {
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual, gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0,
    hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
};

const specs = {
  iphone: { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  pixel7: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
};

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

const measure = () => {
  const g = window.__atq.game, r = g.renderer;
  g.paused = true;
  if (r.info) { r.info.autoReset = false; if (r.info.reset) r.info.reset(); }
  r.render(g.scene, g.camera);
  const calls = r.info.render.calls, triangles = r.info.render.triangles;
  const textures = r.info.memory.textures, geometries = r.info.memory.geometries;
  const programs = (r.info.programs && r.info.programs.length) || 0;
  let texBytes = 0, texN = 0;
  r.info.reset();
  // warmup
  for (let i = 0; i < 30; i++) r.render(g.scene, g.camera);
  const times = [];
  for (let i = 0; i < 60; i++) {
    const t0 = performance.now();
    r.render(g.scene, g.camera);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const pct = (p) => times[Math.min(times.length - 1, Math.floor(p / 100 * times.length))];
  const sum = times.reduce((a, b) => a + b, 0);
  try {
    const seen = new Set();
    g.renderer && g.scene && g.scene.traverse(o => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'envMap']) {
          const tex = m && m[k]; if (!tex || seen.has(tex)) continue; seen.add(tex);
          const img = tex.image; const w = (img && (img.width || img.videoWidth)) || tex.source?.data?.width || 0;
          const h = (img && (img.height || img.videoHeight)) || tex.source?.data?.height || 0;
          if (w && h) { texBytes += w * h * 4; texN++; }
        }
      }
    });
  } catch (e) {}
  return {
    q: g.Q && g.Q.name, pr: g.pr,
    shadows: !!(r.shadowMap && r.shadowMap.enabled),
    shadowMap: g.moon && g.moon.shadow && g.moon.shadow.mapSize && g.moon.shadow.mapSize.x,
    post: !!g.composer, camFar: g.camera && g.camera.far,
    calls, triangles, textures, geometries, programs, texBytes, texN,
    medMs: +pct(50).toFixed(2), p95Ms: +pct(95).toFixed(2),
    avgMs: +(sum / times.length).toFixed(2), minMs: +times[0].toFixed(2), maxMs: +times[times.length - 1].toFixed(2),
    fpsEst: +(1000 / (pct(50) || 1)).toFixed(1),
    foot: document.getElementById('foot')?.textContent || '',
    btnLobby: !!document.getElementById('btnLobby'),
  };
};

const results = {};
const errsAll = [];
for (const qual of quals) {
  const ctx = await b.newContext(specs[devicespec] || specs.iphone);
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
    for (let i = 0; i < 180; i++) { try { g.update(1 / 60, 1 / 60); } catch (e) {} }
    g.paused = true;
  });
  const perf = await p.evaluate(measure);
  perf.errs = errs;
  results[qual] = perf;
  errsAll.push(...errs);
  console.log('FT', devicespec, qual, JSON.stringify(perf));
  await ctx.close();
}
fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
await b.close();
console.log('WROTE', OUT, 'errors', errsAll.length);
if (errsAll.length) process.exitCode = 1;
