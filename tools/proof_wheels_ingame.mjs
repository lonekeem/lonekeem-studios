import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:5188/?step=4&god&noprologue=1';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-wheels-proof/ingame';
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await b.newContext({
  viewport: { width: 852, height: 393 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: devices['iPhone 14'].userAgent,
});
await ctx.addInitScript(() => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual: 'high', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0,
    hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, vibrate: false, showFps: false,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
});
const p = await ctx.newPage();
p.setDefaultTimeout(180000);
const pageErrors = [];
p.on('pageerror', e => pageErrors.push(String(e.message || e).slice(0, 200)));

await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i = 0; i < 50; i++) {
  const titled = await p.evaluate(() => {
    const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
    if (skip) skip.click();
    const warn = document.getElementById('btnWarn');
    if (warn && !warn.closest('.hidden')) warn.click();
    const t = document.getElementById('title');
    if (t && !t.classList.contains('hidden')) {
      const btn = document.getElementById('btnStory') || document.getElementById('btnSolo');
      if (btn) btn.click();
    }
    return !!(window.__atq && window.__atq.game && window.__atq.game.running);
  }).catch(() => false);
  if (titled) break;
  await p.waitForTimeout(500);
}
await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.running), null, { timeout: 180000 });
await p.evaluate(() => {
  const g = window.__atq.game;
  for (let i = 0; i < 80; i++) g.skipLine && g.skipLine();
  g.cut = null; g.paused = false; g.god = true;
  document.getElementById('title')?.classList.add('hidden');
  document.getElementById('online')?.classList.add('hidden');
  document.getElementById('hud')?.classList.remove('hidden');
  document.getElementById('touch')?.classList.remove('hidden');
});
await p.waitForTimeout(800);

const info = await p.evaluate(async () => {
  const g = window.__atq.game;
  const T = g.truck;
  if (!T || !T.g) return { ok: false, reason: 'no truck' };
  const p = T.g.position;
  const head = T.head || T.g.rotation.y || 0;
  // Player near the truck, camera at rear 3/4 (Keem's angle)
  const yaw = head + Math.PI - 0.55;
  const dist = 5.4;
  const cx = p.x + Math.sin(yaw) * dist;
  const cz = p.z + Math.cos(yaw) * dist;
  const THREE = (await import('/node_modules/three/build/three.module.js'));
  g.player.root.position.set(p.x + Math.cos(head) * 2.2, 0, p.z - Math.sin(head) * 2.2);
  g.cut = { snap: 1, fov: 58, cam: new THREE.Vector3(cx, 1.65, cz), look: new THREE.Vector3(p.x, 0.75, p.z) };
  g.paused = false;
  const wheels = {};
  ['wheel-front-left','wheel-front-right','wheel-back-left','wheel-back-right'].forEach(n => {
    const w = T.g.getObjectByName(n);
    if (w) wheels[n] = { x: +w.position.x.toFixed(3), y: +w.position.y.toFixed(3), z: +w.position.z.toFixed(3) };
  });
  // measure inset
  const { measureWheelFit } = await import('/src/mp/town/wheelFit.js');
  const fit = measureWheelFit(T.g);
  return { ok: true, pos: [p.x, p.y, p.z], head, wheels, fit, kind: T.g.userData && T.g.userData.kind };
});
console.log('posed', JSON.stringify(info));
if (!info.ok) {
  console.log('FAILED to pose truck');
  await p.screenshot({ path: OUT + '/fail.jpg', type: 'jpeg', quality: 80 }).catch(() => {});
  await b.close();
  process.exit(1);
}

async function shot(name, w, h) {
  await p.setViewportSize({ width: w, height: h });
  await p.evaluate(() => {
    const g = window.__atq.game;
    g.camera.aspect = innerWidth / innerHeight;
    g.camera.updateProjectionMatrix();
    if (g.renderer && g.renderer.setSize) g.renderer.setSize(innerWidth, innerHeight, false);
  });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 86 });
  console.log('shot', name);
}

await shot('iphone_landscape_rear34', 852, 393);

// closer wheel shot
await p.evaluate(async () => {
  const g = window.__atq.game;
  const T = g.truck.g;
  const w = T.getObjectByName('wheel-back-left') || T.getObjectByName('wheel-front-left');
  const THREE = await import('/node_modules/three/build/three.module.js');
  const wp = new THREE.Vector3();
  w.getWorldPosition(wp);
  const head = g.truck.head || T.rotation.y || 0;
  const yaw = head + Math.PI - 0.7;
  const dist = 2.15;
  const cx = wp.x + Math.sin(yaw) * dist;
  const cz = wp.z + Math.cos(yaw) * dist;
  g.cut = { snap: 1, fov: 50, cam: new THREE.Vector3(cx, wp.y + 0.25, cz), look: wp.clone() };
});
await p.waitForTimeout(250);
await shot('iphone_landscape_wheel', 852, 393);

// restore rear 3/4 for other devices
await p.evaluate(() => {
  const g = window.__atq.game;
  const p0 = g.truck.g.position;
  const head = g.truck.head || g.truck.g.rotation.y || 0;
  const yaw = head + Math.PI - 0.55;
  const dist = 5.4;
  g.cut.cam.set(p0.x + Math.sin(yaw) * dist, 1.65, p0.z + Math.cos(yaw) * dist);
  g.cut.look.set(p0.x, 0.75, p0.z);
});
await shot('pixel7_landscape_rear34', 915, 412);
await shot('wide_1024x471_rear34', 1024, 471);

// wheel spin + seat check
const drive = await p.evaluate(() => {
  const g = window.__atq.game;
  const T = g.truck;
  const w = T.g.getObjectByName('wheel-front-left');
  const r0 = w ? w.rotation.x : null;
  T.v = 8; T.st = 0.3; T.driving = true;
  g.updateTruck(0.16);
  g.updateTruck(0.16);
  const r1 = w ? w.rotation.x : null;
  const names = ['wheel-front-left','wheel-front-right','wheel-back-left','wheel-back-right'].map(n => !!T.g.getObjectByName(n));
  return { r0, r1, spun: r1 != null && r0 != null && Math.abs(r1 - r0) > 0.01, names, frontSteer: w ? +w.rotation.y.toFixed(3) : null };
});
console.log('drive', JSON.stringify(drive));
fs.writeFileSync(OUT + '/ingame.json', JSON.stringify({ info, drive, pageErrors }, null, 2));
if (pageErrors.length) console.log('PAGE ERRORS', pageErrors.slice(0, 8));
if (!drive.spun) {
  console.log('WARN wheels did not spin');
}
await b.close();
console.log('done', OUT);
