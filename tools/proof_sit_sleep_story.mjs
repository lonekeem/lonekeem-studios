// Story-mode sit/sleep close-ups in Keem's house (lighter than the MP town).
// iPhone landscape, Pixel 7, 1024x471. One Chrome. Qual low — story Keem is fully clothed.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4446/';
const OUT = process.env.ATQ_OUT || '/workspace/atq-furnish-proof';
mkdirSync(OUT, { recursive: true });

const VIEWS = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
];

const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 1, cash: 500, owned: ['fists', 'pistol'], outfits: ['classic'], cur: 'fists', done: false, ch: 1, maxCh: 24 }));
};

async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      return !!(window.__atq && window.__atq.game && window.__atq.game.running);
    }).catch(() => false);
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

function frameCut(mode, close, seat, p) {
  const base = seat.kind === 'bed' ? (seat.sleepRy != null ? seat.sleepRy : seat.ry) : (seat.ry || 0);
  const yaw = mode === 'bed' ? base + Math.PI / 2 : base + 0.95;
  const dist = close ? 1.7 : 2.3;
  const hy = mode === 'bed' ? 1.45 : 1.65;
  const lookY = mode === 'bed' ? 0.55 : 0.70;
  const cx = p.x + Math.sin(yaw) * dist;
  const cz = p.z + Math.cos(yaw) * dist;
  return { cam: { x: cx, y: hy, z: cz }, look: { x: p.x, y: lookY, z: p.z }, fov: close ? 46 : 52 };
}

const report = { mode: 'story', views: {} };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const only = process.env.ATQ_VIEW;
const views = only ? VIEWS.filter(v => v.tag === only) : VIEWS;
const first = views[0] || VIEWS[0];
const ctx = await b.newContext({ ...first, deviceScaleFactor: 1 });
await ctx.addInitScript(INIT);
const page = await ctx.newPage();
page.on('pageerror', e => console.log('ERR', e.message));
const goto = URL.replace(/\/?$/, '/') + '?step=1&god';
await page.goto(goto, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(page);
await page.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.running), null, { timeout: 180000 });
await page.waitForTimeout(800);
await page.evaluate(() => {
  const g = window.__atq.game;
  g.god = true;
  try { for (let i = 0; i < 80; i++) g.skipLine && g.skipLine(); } catch (e) {}
  g.cam.fp = false;
  g.cut = null;
  for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate']) {
    const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
  }
  const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; }
});
report.seats = await page.evaluate(() => {
  const g = window.__atq.game;
  const seats = (g.world && g.world.seats) || [];
  const info = (s) => s ? { id: s.id, kind: s.kind, x: s.x, z: s.z, ry: s.ry, hipY: s.hipY, back: s.back, lieY: s.lieY, slots: s.slots } : null;
  const by = (k) => seats.find(s => s.kind === k && (k !== 'chair' || s.id.includes('dining-s'))) || seats.find(s => s.kind === k);
  return { n: seats.length, chair: info(by('chair')), couch: info(by('couch')), bed: info(by('bed')), all: seats.map(s => s.id) };
});
console.log('seats', JSON.stringify(report.seats));

async function goSeat(kind) {
  return page.evaluate((kind) => {
    const g = window.__atq.game;
    const seats = (g.world && g.world.seats) || [];
    const seat = seats.find(s => s.kind === kind && (kind !== 'chair' || s.id.includes('dining-s'))) || seats.find(s => s.kind === kind);
    if (!seat) return { ok: false, reason: 'no-' + kind };
    if (g.rest) g.exitRest();
    g.cut = null;
    const fy = Math.sin(seat.ry || 0), fz = Math.cos(seat.ry || 0);
    g.player.root.position.set(seat.x + fy * 0.5, 0, seat.z + fz * 0.5);
    g.cam.fp = false;
    const ok = g.enterRest({ seat, slot: 0 });
    g.update(1 / 30, 1 / 30);
    const root = g.player.root;
    const p = root.position;
    return {
      ok: !!ok && !!g.rest, id: seat.id, kind: seat.kind, restKind: g.rest && g.rest.kind,
      pos: [p.x, p.y, p.z], rot: [root.rotation.x, root.rotation.y, root.rotation.z],
      clip: g.player.curName, prompt: (document.getElementById('prompt') || {}).textContent || '',
      seat: { x: seat.x, z: seat.z, ry: seat.ry, hipY: seat.hipY, back: seat.back, lieY: seat.lieY },
    };
  }, kind);
}

async function applyCam(kind, close) {
  await page.evaluate(({ kind, close }) => {
    const g = window.__atq.game;
    const seat = g.rest && g.rest.seat;
    const p = g.player.root.position;
    const mode = kind === 'bed' ? 'bed' : 'sit';
    const base = seat && (mode === 'bed' ? (seat.sleepRy != null ? seat.sleepRy : seat.ry) : seat.ry) || 0;
    const hy = mode === 'bed' ? 1.45 : 1.65;
    const lookY = mode === 'bed' ? 0.55 : 0.70;
    const dists = close ? [1.8, 1.55, 2.1, 2.4] : [2.3, 2.0, 2.6];
    const yaws = mode === 'bed'
      ? [base + Math.PI, base - Math.PI / 2, base + Math.PI / 2, base + 2.4, base + 0.7]
      : [base + 0.95, base - 0.95, base + Math.PI / 2, base - Math.PI / 2, base + 0.5];
    // Stay inside Keem's house so the camera isn't in a wall or out in the dark.
    const KH = { x0: 12.4, x1: 19.6, z0: 35.4, z1: 44.6 };
    let cx = 16.2, cz = 40.2, used = 'fallback';
    for (const yaw of yaws) {
      for (const d of dists) {
        const x = p.x + Math.sin(yaw) * d, z = p.z + Math.cos(yaw) * d;
        if (x > KH.x0 && x < KH.x1 && z > KH.z0 && z < KH.z1) { cx = x; cz = z; used = 'ok'; break; }
      }
      if (used === 'ok') break;
    }
    const V3 = (x, y, z) => new g.camera.position.constructor(x, y, z);
    g.cam.fp = false;
    g.cut = {
      snap: true,
      anim: (g.player && g.player.curName) || (mode === 'bed' ? 'Idle_Loop' : 'Sitting_Idle_Loop'),
      cam: V3(cx, hy, cz),
      look: V3(p.x, lookY, p.z),
      fov: close ? 46 : 52,
    };
    // A little fill so indoor close-ups are readable
    if (!g.__pl) { g.__pl = new g.faceL.constructor('#fff0dc', 1.6, 10, 1.4); g.scene.add(g.__pl); }
    g.__pl.position.set(cx, hy, cz);
    g.__pl.visible = true;
    g.__pl.intensity = 1.6;
    g.render(1 / 30);
  }, { kind, close });
}

async function shootPose(kind, prefix) {
  const info = await goSeat(kind);
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => {
    const g = window.__atq.game, root = g.player.root;
    const prompt = document.getElementById('prompt');
    return { rest: !!g.rest, kind: g.rest && g.rest.kind, clip: g.player.curName, pos: root.position.toArray(), rot: [root.rotation.x, root.rotation.y, root.rotation.z], prompt: (prompt && prompt.textContent) || '', y: root.position.y };
  });
  console.log(prefix, JSON.stringify({ info, after }));
  for (const view of views) {
    await page.setViewportSize(view.viewport);
    await page.evaluate(() => { try { window.__atq.game.resize(); } catch (e) {} });
    await page.waitForTimeout(120);
    await applyCam(kind, false);
    await page.waitForTimeout(120);
    try { await page.screenshot({ path: `${OUT}/${prefix}-${view.tag}.png`, type: 'png', timeout: 30000 }); } catch (e) { console.log(view.tag, 'shot', prefix, e.message); }
    await applyCam(kind, true);
    await page.waitForTimeout(120);
    try { await page.screenshot({ path: `${OUT}/${prefix}-${view.tag}-close.png`, type: 'png', timeout: 30000 }); } catch (e) { console.log(view.tag, 'shot', prefix + '-close', e.message); }
  }
  return { info, after };
}

const want = (process.env.ATQ_POSES || 'chair,couch,bed').split(',').map(s => s.trim()).filter(Boolean);
const results = {};
if (want.includes('chair')) results.chair = await shootPose('chair', 'chair');
if (want.includes('couch')) results.couch = await shootPose('couch', 'couch');
if (want.includes('bed')) results.bed = await shootPose('bed', 'sleep');
for (const view of views) report.views[view.tag] = results;

try { await page.evaluate(() => { try { window.__atq.game.cut = null; window.__atq.game.paused = true; } catch (e) {} }); } catch (e) {}
await ctx.close();
writeFileSync(`${OUT}/sit-sleep.json`, JSON.stringify(report, null, 2));
console.log('WROTE', OUT);
await b.close();
