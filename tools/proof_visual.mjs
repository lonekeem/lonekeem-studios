// Before/after visual-upgrade proofs: same story scenes on iPhone landscape + Pixel 7.
// Usage: ATQ_URL=http://127.0.0.1:4180/ ATQ_PROOF=/workspace/atq-visual-proof/before node tools/proof_visual.mjs
import { chromium, devices } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4180/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-visual-proof/before';
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra).slice(0, 240) : '');
};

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
const pixel = { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent };

const SCENES = [
  { id: 'street', px: 2, pz: -12, yaw: 0.55, pitch: -0.18, dist: 7.2 },
  { id: 'cars', px: 6.2, pz: 10.2, yaw: 2.4, pitch: -0.12, dist: 5.4 },
  { id: 'house', px: 9.2, pz: 20, yaw: 1.57, pitch: -0.08, dist: 6.2 },
  { id: 'shop', px: -11, pz: -32, yaw: -1.57, pitch: -0.1, dist: 7.0 },
  { id: 'road', px: 0.4, pz: -40, yaw: 3.14, pitch: -0.16, dist: 8.5 },
  { id: 'weapon', px: 2, pz: -8, yaw: 0.35, pitch: -0.22, dist: 2.15, gun: 'rifle' },
  { id: 'zombie', px: 1.2, pz: -10, yaw: 0.15, pitch: -0.12, dist: 3.4, zed: true },
];

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

async function openPage(dev, qual) {
  const ctx = await b.newContext(dev);
  await ctx.addInitScript(installGate, { qual, at: Date.now() - 86400000 });
  const p = await ctx.newPage();
  const errs = [], notFounds = [];
  p.on('pageerror', e => errs.push(String(e.message || e)));
  p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) notFounds.push(r.url()); });
  await p.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'load', timeout: 180000 });
  return { ctx, p, errs, notFounds };
}

async function bootGame(p) {
  await p.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
  await p.evaluate(() => {
    const g = window.__atq.game;
    for (let i = 0; i < 120; i++) { try { g.skipLine && g.skipLine(); } catch (e) {} }
    g.cut = null; g.paused = false; g.god = true;
    document.getElementById('hud')?.classList.add('hidden');
    document.getElementById('touch')?.classList.add('hidden');
    document.getElementById('speech')?.classList.add('hidden');
    document.getElementById('obj')?.classList.add('hidden');
  });
}

async function shotPage(p, file) {
  try {
    await p.screenshot({ path: file, timeout: 120000 });
  } catch (e) {
    const b64 = await p.evaluate(() => {
      const c = document.getElementById('gl');
      return c && c.toDataURL ? c.toDataURL('image/png') : null;
    });
    if (!b64) throw e;
    fs.writeFileSync(file, Buffer.from(b64.split(',')[1], 'base64'));
  }
}

function poseScene(scene) {
  const g = window.__atq.game;
  const hideUI = () => {
    document.getElementById('hud')?.classList.add('hidden');
    document.getElementById('touch')?.classList.add('hidden');
    document.getElementById('speech')?.classList.add('hidden');
    document.getElementById('obj')?.classList.add('hidden');
    document.getElementById('bossbar')?.classList.add('hidden');
  };
  hideUI();
  if (scene.gun) {
    try { g.give(scene.gun); } catch (e) { try { g.save.owned.push(scene.gun); g.equip(scene.gun); } catch (e2) {} }
  }
  if (scene.zed && !g._visZed) {
    try {
      const z = g.spawnZ(scene.px + 1.6, scene.pz + 2.4, { kind: 'walker', idle: true, aggro: 0 });
      if (z && z.root) { z.root.rotation.y = Math.PI; z.idle = true; z.aggro = 0; }
      g._visZed = z;
    } catch (e) { console.warn('spawn zed', e); }
  }
  if (g.player && g.player.root) g.player.root.position.set(scene.px, 0, scene.pz);
  g.cam.yaw = scene.yaw; g.cam.pitch = scene.pitch; g.cam.dist = scene.dist;
  g.cut = null; g.paused = false;
  for (let i = 0; i < 50; i++) { try { g.update(1 / 60, 1 / 60); } catch (e) {} }
  g.paused = true;
  hideUI();
  try { if (g.composer) g.composer.render(); else g.renderer.render(g.scene, g.camera); } catch (e) {}
}

function collectPerf() {
  const g = window.__atq.game;
  const r = g.renderer;
  const times = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    if (g.composer) g.composer.render(); else r.render(g.scene, g.camera);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const mid = times.slice(2, -2);
  const avg = mid.reduce((s, x) => s + x, 0) / Math.max(1, mid.length);
  if (r.info) r.info.autoReset = false;
  if (r.info && r.info.reset) r.info.reset();
  r.render(g.scene, g.camera);
  const info = { render: { ...r.info.render }, memory: { ...r.info.memory }, programs: r.info.programs };
  if (g.composer) g.composer.render();
  const seen = new Set();
  let texBytes = 0, texN = 0;
  const addTex = (t) => {
    if (!t || !t.isTexture || seen.has(t)) return;
    seen.add(t);
    const img = t.image;
    const w = (img && (img.width || img.videoWidth)) || t.source?.data?.width || 0;
    const h = (img && (img.height || img.videoHeight)) || t.source?.data?.height || 0;
    if (w && h) { texBytes += w * h * 4; texN++; }
  };
  g.scene.traverse(o => {
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      if (!m) continue;
      for (const k of Object.keys(m)) addTex(m[k]);
    }
  });
  const sm = g.moon && g.moon.shadow && g.moon.shadow.map;
  if (sm) { texBytes += (sm.width || 0) * (sm.height || 0) * 2; texN++; }
  return {
    q: g.Q && g.Q.name,
    pr: g.pr,
    shadows: !!(r.shadowMap && r.shadowMap.enabled),
    shadowMap: g.moon && g.moon.shadow && g.moon.shadow.mapSize && g.moon.shadow.mapSize.x,
    post: !!g.composer,
    camFar: g.camera && g.camera.far,
    fog: g.scene && g.scene.fog && (g.scene.fog.density || g.scene.fog.far),
    calls: info.render.calls,
    triangles: info.render.triangles,
    textures: info.memory.textures,
    geometries: info.memory.geometries,
    programs: (info.programs && info.programs.length) || 0,
    texBytes,
    texN,
    avgMs: +avg.toFixed(2),
    minMs: +times[0].toFixed(2),
    maxMs: +times[times.length - 1].toFixed(2),
    foot: (document.getElementById('foot') || {}).textContent || '',
    btnLobby: !!document.getElementById('btnLobby'),
    playKeem: !!(document.getElementById('btnPlay') || [...document.querySelectorAll('button,a')].find(el => /Play as Keem/i.test(el.textContent || ''))),
  };
}

async function runDev(dev, tag, qual) {
  const { ctx, p, errs, notFounds } = await openPage(dev, qual);
  await bootGame(p);
  const perScene = {};
  for (const sc of SCENES) {
    await p.evaluate(poseScene, sc);
    await p.waitForTimeout(250);
    const file = path.join(OUT, `${tag}-${qual}-${sc.id}.png`);
    await shotPage(p, file);
    const perf = await p.evaluate(collectPerf);
    perScene[sc.id] = { file, perf };
    console.log('SHOT', tag, qual, sc.id, 'calls', perf.calls, 'tris', perf.triangles, 'tex', perf.textures, 'ms', perf.avgMs);
  }
  ok(`${tag} ${qual} no page errors`, errs.length === 0, errs.slice(0, 6));
  ok(`${tag} ${qual} no 404s`, notFounds.length === 0, notFounds.slice(0, 8));
  const any = perScene.street && perScene.street.perf;
  if (any) {
    ok(`${tag} ${qual} resolved preset`, any.q === qual, any);
    ok(`${tag} ${qual} btnLobby present`, any.btnLobby, any);
  }
  fs.writeFileSync(path.join(OUT, `${tag}-${qual}-perf.json`), JSON.stringify({ perScene, errs, notFounds }, null, 2));
  await ctx.close();
  return { perScene, errs, notFounds };
}

const jobs = [];
jobs.push(await runDev(iphone, 'iphone', 'high'));
jobs.push(await runDev(pixel, 'pixel7', 'high'));
jobs.push(await runDev(iphone, 'iphone', 'low'));
// Medium + Ultra perf on iPhone street only would be nice; do full Medium? skip to save time.
// Also measure med/ultra on iPhone for budgets
{
  const { ctx, p, errs, notFounds } = await openPage(iphone, 'med');
  await bootGame(p);
  await p.evaluate(poseScene, SCENES[0]);
  const perf = await p.evaluate(collectPerf);
  await shotPage(p, path.join(OUT, 'iphone-med-street.png'));
  fs.writeFileSync(path.join(OUT, 'iphone-med-perf.json'), JSON.stringify({ perf, errs, notFounds }, null, 2));
  ok('iphone med no page errors', errs.length === 0, errs.slice(0, 6));
  await ctx.close();
  console.log('SHOT iphone med street', perf);
}
{
  const { ctx, p, errs, notFounds } = await openPage(iphone, 'ultra');
  await bootGame(p);
  await p.evaluate(poseScene, SCENES[0]);
  const perf = await p.evaluate(collectPerf);
  await shotPage(p, path.join(OUT, 'iphone-ultra-street.png'));
  fs.writeFileSync(path.join(OUT, 'iphone-ultra-perf.json'), JSON.stringify({ perf, errs, notFounds }, null, 2));
  ok('iphone ultra no page errors', errs.length === 0, errs.slice(0, 6));
  await ctx.close();
  console.log('SHOT iphone ultra street', perf);
}

const report = { fails, out: OUT, url: URL };
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
await b.close();
if (fails.length) {
  console.error('FAILED', fails.length, fails);
  process.exit(1);
}
console.log('ALL OK', OUT);
