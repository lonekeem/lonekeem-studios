// Before/after water shots: day and snowy night, close-up, on iPhone / Pixel 7 / 1024x471.
// Uses a unique local solo room. Never joins the live lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4470/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-147-proof/after';
const LABEL = process.env.ATQ_LABEL || 'after';
mkdirSync(OUT, { recursive: true });

const INIT = (qual) => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual, voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 2000, owned: ['fists', 'pistol'], outfits: ['classic'], cur: 'pistol', done: true, ch: 24, maxCh: 24, mags: { pistol: 12 }, ammo: { light: 80 } }));
};

async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) return true;
    await page.waitForTimeout(200);
  }
  return false;
}

function hideShell(page) {
  return page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate']) {
      const e = document.getElementById(id);
      if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage');
    if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
    const hud = document.getElementById('hud');
    if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
    const mini = document.getElementById('mini');
    if (mini) { mini.classList.remove('hidden'); mini.style.display = ''; }
    document.body.classList.add('mptown');
    document.body.classList.remove('cine', 'photo');
  });
}

async function enterTown(page, room) {
  const boot = await page.evaluate(async (room) => {
    document.getElementById('title')?.classList.add('hidden');
    document.body.classList.add('mptown');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room, onExit: () => {} });
    const T = window.__mpTown;
    return { ver: window.ATQ_VER, bounds: T && T.W && T.W.bounds, hasTick: !!(T && T.setDay) };
  }, room);
  if (!boot || !boot.bounds) throw new Error('town boot failed ' + JSON.stringify(boot));
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
  await hideShell(page);
  return boot;
}

async function snapAt(page, tag, name, s) {
  await page.evaluate((s) => {
    const T = window.__mpTown;
    T.setDay(s.day);
    T.setWeather(s.wx, true);
    T.setFp(!!s.fp);
    T.setPos(s.x, s.z);
    T.setLook(s.yaw, s.pitch || 0.08);
    T.camYaw(s.yaw);
    if (s.dist != null) T.setCam(s.yaw, s.pitch || 0.08, s.dist);
  }, s);
  await page.waitForTimeout(s.wait || 1400);
  await hideShell(page);
  await page.evaluate(() => {
    const T = window.__mpTown;
    try { T.renderer.render(T.scene, T.getCamera()); } catch (e) {}
  });
  const info = await page.evaluate(() => {
    const T = window.__mpTown;
    const mem = (typeof T.memSnap === 'function') ? T.memSnap() : null;
    const mats = [];
    T.scene.traverse(o => {
      if (o.isMesh && o.userData && o.userData.water) mats.push({ kind: o.userData.waterKind, type: o.material && o.material.type, y: +o.position.y.toFixed(2) });
    });
    return {
      ver: window.ATQ_VER,
      me: { x: +T.me.x.toFixed(1), z: +T.me.z.toFixed(1) },
      mem,
      water: mats.slice(0, 12),
      waterN: mats.length,
      night: T.DN ? (T.DN.state && T.DN.state.nightK) : (window.__dnP),
      wx: window.__wx,
    };
  });
  const path = `${OUT}/${tag}-${name}.png`;
  await page.screenshot({ path, timeout: 120000 });
  console.log(LABEL, tag, name, JSON.stringify({ me: info.me, waterN: info.waterN, types: [...new Set((info.water || []).map(w => w.type))], wx: info.wx }));
  return { path, info };
}

function cropClose(src, dest) {
  // Lower-middle band where the water usually sits in a third-person bank shot.
  const py = `
from PIL import Image
im = Image.open(${JSON.stringify(src)}).convert('RGB')
w, h = im.size
# center-bottom crop (water surface)
box = (int(w*0.18), int(h*0.42), int(w*0.82), int(h*0.92))
im.crop(box).save(${JSON.stringify(dest)})
`;
  execFileSync('python3', ['-c', py]);
}

function sampleColor(path) {
  const py = `
from PIL import Image
im = Image.open(${JSON.stringify(path)}).convert('RGB')
w, h = im.size
# sample a band likely on the water (center, mid-lower)
px = im.crop((int(w*0.3), int(h*0.48), int(w*0.7), int(h*0.82)))
pix = list(px.getdata())
n = len(pix)
r = sum(p[0] for p in pix)/n; g = sum(p[1] for p in pix)/n; b = sum(p[2] for p in pix)/n
# cyan-ness: high B, mid G, lower R, and brightness
mx = max(r,g,b); mn = min(r,g,b)
sat = 0 if mx < 1 else (mx-mn)/mx
bright = (r+g+b)/3
cyan = (b - r) / 255
print(f'{r:.1f} {g:.1f} {b:.1f} {bright:.1f} {sat:.3f} {cyan:.3f}')
`;
  const out = execFileSync('python3', ['-c', py], { encoding: 'utf8' }).trim().split();
  const [r, g, b, bright, sat, cyan] = out.map(Number);
  return { r, g, b, bright, sat, cyan };
}

const shots = [
  { name: 'day-river', day: 0.5, wx: 'clear', x: 262, z: 80, yaw: Math.PI / 2, pitch: -0.22, dist: 5.2, fp: false },
  { name: 'day-river-close', day: 0.5, wx: 'clear', x: 263, z: 70, yaw: Math.PI / 2, pitch: -0.46, dist: 3.2, fp: false },
  { name: 'day-bridge-sea', day: 0.5, wx: 'clear', x: 900, z: 24, yaw: 0.15, pitch: -0.28, dist: 6.0, fp: false },
  { name: 'day-shore-sea', day: 0.5, wx: 'clear', x: 794, z: 120, yaw: Math.PI / 2, pitch: -0.26, dist: 5.4, fp: false },
  { name: 'night-river', day: 0.02, wx: 'snow', x: 262, z: 80, yaw: Math.PI / 2, pitch: -0.22, dist: 5.2, fp: false, wait: 1600 },
  { name: 'night-river-close', day: 0.02, wx: 'snow', x: 263, z: 70, yaw: Math.PI / 2, pitch: -0.46, dist: 3.2, fp: false, wait: 1600 },
  { name: 'night-bridge-sea', day: 0.02, wx: 'snow', x: 900, z: 24, yaw: 0.15, pitch: -0.28, dist: 6.0, fp: false, wait: 1600 },
  { name: 'night-shore-sea', day: 0.02, wx: 'snow', x: 794, z: 120, yaw: Math.PI / 2, pitch: -0.26, dist: 5.4, fp: false, wait: 1600 },
];

const DSF = process.env.ATQ_DSF != null ? Number(process.env.ATQ_DSF) : null;
const views = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: DSF || 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent, qual: 'high' },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: DSF || 2.6, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, qual: 'high' },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, qual: 'med' },
];

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-features=ServiceWorker'],
});

const only = process.env.ATQ_ONLY;
const shotFilter = (process.env.ATQ_SHOTS || '').split(',').filter(Boolean);
const report = { label: LABEL, url: URL, ver: null };

for (const v of views) {
  if (only && v.tag !== only) continue;
  const ctx = await b.newContext({
    viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor, isMobile: v.isMobile, hasTouch: v.hasTouch,
    userAgent: v.userAgent || devices['Pixel 7'].userAgent, serviceWorkers: 'block',
  });
  await ctx.addInitScript(INIT, v.qual);
  const page = await ctx.newPage();
  const errs = [], notFounds = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
  page.on('response', r => { if (r.status() === 404) notFounds.push(r.url()); });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await dismiss(page);
  const boot = await enterTown(page, 'w147-' + LABEL + '-' + v.tag + '-' + Date.now());
  report.ver = boot.ver;
  const rows = {};
  for (const s of shots) {
    if (shotFilter.length && !shotFilter.includes(s.name)) continue;
    const row = await snapAt(page, v.tag, s.name, s);
    try {
      const close = `${OUT}/${v.tag}-${s.name}-crop.png`;
      cropClose(row.path, close);
      row.color = sampleColor(row.path);
      row.cropColor = sampleColor(close);
    } catch (e) { row.colorErr = String(e.message || e); }
    rows[s.name] = row;
  }
  report[v.tag] = { errs, notFounds, rows, ver: boot.ver, qual: v.qual };
  try { await page.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
  await page.close(); await ctx.close();
}
writeFileSync(`${OUT}/shots.json`, JSON.stringify(report, null, 2));
await b.close();
console.log('WATER PROOF DONE', LABEL, report.ver, Object.keys(report).filter(k => report[k] && report[k].rows).map(k => k + ' e=' + report[k].errs.length + ' 404=' + report[k].notFounds.length).join(' | '));
