// Sit / sleep proofs: iPhone landscape, Pixel 7, 1024x471. Close-ups of seated and sleeping poses.
// Local/test room only — never joins the real lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4446/';
const OUT = process.env.ATQ_OUT || '/workspace/atq-furnish-proof/camfix-mp';
mkdirSync(OUT, { recursive: true });

const VIEWS = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
];

const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 500, owned: ['fists', 'pistol'], outfits: ['classic'], cur: 'pistol', done: true, ch: 24, maxCh: 24 }));
};

async function dismiss(page) {
  for (let i = 0; i < 50; i++) {
    const ok = await page.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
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

const LOOK = { exclusive: 'skin.keem_story', name: 'Keem' }; // clothed story Keem; modular dress was showing the bare base body in proofs

async function enterTown(page) {
  await page.evaluate(async ({ look }) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    await tw.enterTown({ look, solo: true, local: true, room: 'test-sit-' + Date.now(), onExit: () => {} });
  }, { look: LOOK });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
  await page.waitForTimeout(400);
}

async function hideShell(page) {
  await page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; }
    document.body.classList.add('mptown');
  });
}


async function installHelpers(page) {
  await page.evaluate(() => {
    window.infestedIds = function () {
      const T = window.__mpTown;
      const api = T.infest || (T.W && T.W.infest);
      const list = (api && api.list && api.list()) || [];
      return new Set(list.filter(s => s && s.st === 'infested').map(s => s.id));
    };
    window.pickSeat = function (kind) {
      const T = window.__mpTown;
      const seats = (T.seats && T.seats()) || [];
      let best = null, bd = 1e9;
      for (const s of seats) {
        if (s.kind !== kind) continue;
        const d = Math.hypot(s.x - (-6), s.z - 21.5);
        if (d < bd) { bd = d; best = s; }
      }
      if (best && best.b) {
        const api = T.infest || (T.W && T.W.infest);
        try { if (api && api.clearNow) api.clearNow(best.b); } catch (e) { /* clear */ }
      }
      return best;
    };
    window.framePhoto = function (mode, close) {
      const T = window.__mpTown, rest = T.getRest && T.getRest(), seat = rest && rest.seat, p = T.me.av.root.position;
      const col = T.W && T.W.col;
      const inside = T.insideB;
      const base = seat ? (seat.kind === 'bed' ? (seat.sleepRy != null ? seat.sleepRy : seat.ry) : seat.ry) : T.me.ry;
      const yaws = mode === 'bed'
        ? [base + Math.PI / 2, base - Math.PI / 2, base + Math.PI, base + 0.7, base]
        : [base + 0.95, base - 0.95, base + Math.PI / 2, base - Math.PI / 2, base + 0.5, base, base + Math.PI];
      const dists = close ? [1.7, 1.5, 2.0, 2.3] : [2.3, 2.0, 2.7];
      const lookY = mode === 'bed' ? 0.52 : 0.58;
      const hy = mode === 'bed' ? 1.35 : 1.55;
      const blocked = (cx, cz) => {
        if (col && col.hit && col.hit(cx, cz, 0.25)) return true;
        if (inside && !inside(cx, cz) && inside(p.x, p.z)) return true;
        if (col && col.hit) {
          for (let t = 0.2; t < 0.85; t += 0.15) {
            if (col.hit(p.x + (cx - p.x) * t, p.z + (cz - p.z) * t, 0.12)) return true;
          }
        }
        return false;
      };
      for (const yaw of yaws) for (const dist of dists) {
        const cx = p.x + Math.sin(yaw) * dist, cz = p.z + Math.cos(yaw) * dist;
        if (blocked(cx, cz)) continue;
        window.__atqPhoto = { x: p.x, z: p.z, yaw, dist, y: hy, lookY, fov: close ? 46 : 52 };
        return { yaw, dist, hy, lookY };
      }
      window.__atqPhoto = { x: p.x, z: p.z, yaw: base + 0.55, dist: close ? 2.2 : 2.6, y: mode === 'bed' ? 1.7 : 1.85, lookY, fov: close ? 48 : 52 };
      return { yaw: base + 0.4, dist: 3.0, hy: mode === 'bed' ? 2.0 : 2.45, lookY, fallback: 1 };
    };
  });
}

async function goSeat(page, kind, mode) {
  return page.evaluate(({ kind, mode }) => {
    const T = window.__mpTown;
    const best = window.pickSeat(kind);
    if (!best) return { ok: false, reason: 'no-' + kind, n: ((T.seats && T.seats()) || []).length };
    if (T.getRest && T.getRest()) T.exitRest();
    const fy = Math.sin(best.ry || 0), fz = Math.cos(best.ry || 0);
    T.setPos(best.x + fy * 0.7, best.z + fz * 0.7);
    T.camYaw(best.ry);
    const hit = { seat: best, slot: 0 };
    const ok = T.enterRest(hit);
    const rest = T.getRest && T.getRest();
    const root = T.me.av.root;
    let bb = null;
    try {
      root.updateMatrixWorld(true);
      const THREE = (T.scene && T.scene.isScene) ? null : null;
    } catch (e) { /* */ }
    try {
      const max = { x: -1e9, y: -1e9, z: -1e9 }, min = { x: 1e9, y: 1e9, z: 1e9 };
      root.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        o.geometry.computeBoundingBox && o.geometry.computeBoundingBox();
        const g = o.geometry.boundingBox; if (!g) return;
        const v = g.min.clone(); o.localToWorld(v);
        min.x = Math.min(min.x, v.x); min.y = Math.min(min.y, v.y); min.z = Math.min(min.z, v.z);
        const w = g.max.clone(); o.localToWorld(w);
        max.x = Math.max(max.x, w.x); max.y = Math.max(max.y, w.y); max.z = Math.max(max.z, w.z);
      });
      bb = { min, max, h: max.y - min.y };
    } catch (e) { bb = { err: String(e) }; }
    window.__atqPhoto = null;
    const prompt = (document.getElementById('prompt') || {}).textContent || '';
    return { ok: !!ok && !!rest, kind: best.kind, id: best.id, x: best.x, z: best.z, b: best.b, restKind: rest && rest.kind, pose: root.rotation.toArray(), pos: root.position.toArray(), clip: T.me.av.motion && T.me.av.motion.curName, prompt, bb, pillow: best.pillow || null };
  }, { kind, mode });
}

const report = { views: {}, seats: null };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });

const only = process.env.ATQ_VIEW;
const views = only ? VIEWS.filter(v => v.tag === only) : VIEWS;
const first = views[0] || VIEWS[0];
const ctx = await b.newContext({ ...first, deviceScaleFactor: 1 });
await ctx.addInitScript(INIT);
const page = await ctx.newPage();
page.on('pageerror', e => console.log('ERR', e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(page);
await enterTown(page);
await hideShell(page);
await installHelpers(page);
await page.evaluate(() => {
    window.__MP_DTCAP = 0.15;
    try {
      const T = window.__mpTown;
      if (T.bag) { T.bag.pref = 'fists'; if (T.equipWeapon) T.equipWeapon('fists'); }
    } catch (e) {}
  });
report.seats = await page.evaluate(() => {
  const T = window.__mpTown;
  const seats = (T.seats && T.seats()) || [];
  const info = (s) => s ? { id: s.id, kind: s.kind, x: s.x, z: s.z, ry: s.ry, d: Math.hypot(s.x + 6, s.z - 21.5), slots: s.slots, lieY: s.lieY, b: s.b } : null;
  return { n: seats.length, chair: info(window.pickSeat('chair')), couch: info(window.pickSeat('couch')), bed: info(window.pickSeat('bed')), kinds: seats.reduce((a, s) => (a[s.kind] = (a[s.kind] || 0) + 1, a), {}), infested: [...window.infestedIds()] };
});
console.log('seats', JSON.stringify(report.seats));

async function shootPose(kind, mode, prefix) {
  const info = await goSeat(page, kind, mode);
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => {
    const T = window.__mpTown, root = T.me.av.root;
    return { rest: !!(T.getRest && T.getRest()), kind: T.getRest && T.getRest() && T.getRest().kind, clip: T.me.av.motion && T.me.av.motion.curName, pos: root.position.toArray(), rot: [root.rotation.x, root.rotation.y, root.rotation.z], prompt: (document.getElementById('prompt') || {}).textContent || '', y: root.position.y };
  });
  console.log(prefix, JSON.stringify({ info, after }));
  for (const view of views) {
    await page.setViewportSize(view.viewport);
    await page.waitForTimeout(180);
    await page.evaluate((close) => {
      const T = window.__mpTown, cam = T.getCamera && T.getCamera();
      window.__atqPhoto = null;
      if (cam) { cam.fov = close ? 46 : 54; cam.updateProjectionMatrix(); }
    }, false);
    await page.waitForTimeout(400);
    try { await page.screenshot({ path: `${OUT}/${prefix}-${view.tag}.png`, type: 'png', timeout: 30000 }); } catch (e) { console.log(view.tag, 'shot', prefix, e.message); }
    await page.evaluate(() => {
      const T = window.__mpTown, cam = T.getCamera && T.getCamera();
      window.__atqPhoto = null;
      if (cam) { cam.fov = 46; cam.updateProjectionMatrix(); }
    });
    await page.waitForTimeout(220);
    try { await page.screenshot({ path: `${OUT}/${prefix}-${view.tag}-close.png`, type: 'png', timeout: 30000 }); } catch (e) { console.log(view.tag, 'shot', prefix + '-close', e.message); }
  }
  return { info, after };
}

const want = (process.env.ATQ_POSES || 'chair,couch,bed').split(',').map(s => s.trim()).filter(Boolean);
const results = {};
if (want.includes('chair')) results.chair = await shootPose('chair', 'sit', 'chair');
if (want.includes('couch')) results.couch = await shootPose('couch', 'sit', 'couch');
if (want.includes('bed')) results.bed = await shootPose('bed', 'bed', 'sleep');
for (const view of views) report.views[view.tag] = results;

try { await page.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} }); } catch (e) {}
await ctx.close();
writeFileSync(`${OUT}/sit-sleep.json`, JSON.stringify(report, null, 2));
console.log('WROTE', OUT);
await b.close();
