// Two local test-room clients: one drives, the other rides along. Never the real lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4430/';
const OUT = process.env.ATQ_OUT || '/workspace/atq-mpcarhit-proof';
mkdirSync(OUT, { recursive: true });

const INIT = (name) => () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name, createdAt: at, updatedAt: at }));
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

async function enterAs(page, look, room) {
  await page.evaluate(async ({ look, room }) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    await tw.enterTown({ look, solo: false, local: true, room, onExit: () => {} });
  }, { look, room });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
  await page.waitForTimeout(600);
}

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const view = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent };
const ctx = await b.newContext(view);
await ctx.addInitScript(INIT('Driver'));
const A = await ctx.newPage(), B = await ctx.newPage();
A.on('pageerror', e => console.log('A ERR', e.message));
B.on('pageerror', e => console.log('B ERR', e.message));
await A.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await B.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(A); await dismiss(B);

const room = 'test-pax-' + Date.now().toString(36);
const lookA = { v: 1, name: 'Driver', base: 'mp_m1', skin: { t: .25, u: .15 }, hair: { id: 'mohawk', c: '#1a1a1a', c2: '#2a2a2a', hl: .3 }, worn: { top: { id: 'tee', c: '#1e3a7a', c2: '#fff', p: 0 }, jacket: { id: 'bomber', c: '#1e3a7a', c2: '#d8b040', p: 0 }, pants: { id: 'cargo', c: '#5a3a22', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } };
const lookB = { v: 1, name: 'Rider', base: 'mp_f1', skin: { t: .45, u: .25 }, hair: { id: 'long', c: '#2a1a10', c2: '#5a3a22', hl: .3 }, worn: { top: { id: 'tee', c: '#c45a4a', c2: '#fff', p: 0 }, jacket: null, pants: { id: 'jeans', c: '#2a2a2e', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } };
await enterAs(A, lookA, room);
await enterAs(B, lookB, room);

// Wait until they see each other (BroadcastChannel).
let peers = { a: 0, b: 0 };
for (let i = 0; i < 40; i++) {
  peers = {
    a: await A.evaluate(() => window.__mpTown.peers()),
    b: await B.evaluate(() => window.__mpTown.peers()),
  };
  if (peers.a >= 1 && peers.b >= 1) break;
  await A.waitForTimeout(200);
}
console.log('peers', JSON.stringify(peers));

await A.evaluate(() => {
  const T = window.__mpTown;
  window.__MP_DTCAP = .15;
  const c = T.cars().find(k => k.id === 'c1') || T.cars()[0];
  c.x = -12; c.z = 26.1; c.ry = Math.PI / 2; c.fuel = 55; c.hp = 100; c.v = 0; c.sync && c.sync();
  T.setPos(-12, 26.1);
  T.enter(c);
  T.setDriveFp(false);
});
await B.evaluate(() => {
  const T = window.__mpTown;
  window.__MP_DTCAP = .15;
  T.setPos(-10.4, 26.1);
});
let seenDrv = null;
for (let i = 0; i < 40; i++) {
  seenDrv = await B.evaluate(() => {
    const T = window.__mpTown;
    const c = T.cars().find(k => k.id === 'c1') || T.cars()[0];
    return { driver: c && c.driver, id: c && c.id, acts: T.acts() };
  });
  if (seenDrv && seenDrv.driver) break;
  await B.waitForTimeout(150);
}
console.log('seenDrv', JSON.stringify(seenDrv));

const acts = await B.evaluate(() => {
  const T = window.__mpTown;
  const labels = T.acts();
  const car = T.cars().find(k => k.id === 'c1') || T.cars().find(k => k.driver);
  // Prefer the interact, but also call enterPassenger directly so the proof is not blocked by prompt timing.
  let entered = false;
  if (T.enterPassenger && car) entered = !!T.enterPassenger(car);
  return { labels, entered, driver: car && car.driver, seat: T.me.ride && T.me.ride.seat, ride: !!(T.me.ride && T.me.ride.car) };
});
console.log('ride', JSON.stringify(acts));

let seenRide = null;
for (let i = 0; i < 50; i++) {
  seenRide = await A.evaluate(() => {
    const T = window.__mpTown;
    const rem = [...T.remotes.values()].map(r => ({
      name: r.name, seated: !!(r.av && r.av.root && r.av.root.parent && r.av.root.parent !== T.scene),
      vis: !!(r.av && r.av.root && r.av.root.visible), ride: r.ride || null, x: r.x, z: r.z,
      pax: (T.me.drv && T.me.drv.pax) ? T.me.drv.pax : (T.cars().find(c => c.id === 'c1') || {}).pax || []
    }));
    return rem;
  });
  if (seenRide.some(r => r.seated || r.ride)) break;
  await A.waitForTimeout(150);
}
console.log('seenRide', JSON.stringify(seenRide));
await A.evaluate(() => {
  const T = window.__mpTown;
  if (T.me.drv) T.setDrive({ gas: 1, brake: 0 });
});
await A.waitForTimeout(800);

const snap = await Promise.all([A, B].map((p, i) => p.evaluate((who) => {
  const T = window.__mpTown;
  const rem = [...T.remotes.values()].map(r => ({
    name: r.name, id: r.id, x: r.x, z: r.z, vis: !!(r.av && r.av.root && r.av.root.visible),
    parent: r.av && r.av.root && r.av.root.parent && (r.av.root.parent.name || r.av.root.parent.type),
    seated: !!(r.av && r.av.root && r.av.root.parent && r.av.root.parent !== T.scene),
    drv: !!r.drv, ride: r.ride || null, seat: r.seat,
  }));
  const me = T.me;
  return {
    who, peers: T.peers(),
    me: { x: me.x, z: me.z, drv: !!(me.drv && me.drv.id), ride: !!(me.ride && me.ride.car), seat: me.ride && me.ride.seat, car: (me.drv && me.drv.id) || (me.ride && me.ride.car && me.ride.car.id) },
    rem,
    acts: T.acts(),
  };
}, i ? 'B' : 'A')));
console.log('snap', JSON.stringify(snap, null, 2));

const bounds = await Promise.all([A, B].map((pg, i) => pg.evaluate((who) => {
  const T = window.__mpTown;
  const worldOf = (obj) => { const v = obj.position.clone(); obj.getWorldPosition(v); return v; };
  const boxOf = (root) => {
    let miny = Infinity, maxy = -Infinity, minx = Infinity, maxx = -Infinity, n = 0;
    const v = root.position.clone();
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry; if (!g) return;
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox; if (!b) return;
      const c = [b.min.x, b.max.x], d = [b.min.y, b.max.y], e = [b.min.z, b.max.z];
      for (const x of c) for (const y of d) for (const z of e) {
        v.set(x, y, z).applyMatrix4(o.matrixWorld);
        if (v.y < miny) miny = v.y; if (v.y > maxy) maxy = v.y;
        if (v.x < minx) minx = v.x; if (v.x > maxx) maxx = v.x;
        n++;
      }
    });
    return n ? { miny: +miny.toFixed(3), maxy: +maxy.toFixed(3), minx: +minx.toFixed(3), maxx: +maxx.toFixed(3) } : null;
  };
  const dump = (root, label) => {
    if (!root) return { label, missing: true };
    root.updateMatrixWorld(true);
    const w = worldOf(root);
    return { label, vis: !!root.visible, parent: root.parent && (root.parent.name || root.parent.type), local: { x: +root.position.x.toFixed(3), y: +root.position.y.toFixed(3), z: +root.position.z.toFixed(3) }, world: { x: +w.x.toFixed(3), y: +w.y.toFixed(3), z: +w.z.toFixed(3) }, box: boxOf(root) };
  };
  const car = T.me.drv || (T.me.ride && T.me.ride.car) || T.cars().find(c => c.id === 'c1');
  const out = { who, roofY: car && car.roofY, carY: car && car.y, me: dump(T.me.av && T.me.av.root, 'me') };
  out.rem = [...T.remotes.values()].map(r => dump(r.av && r.av.root, r.name || 'rem'));
  if (car) {
    out.carBox = boxOf(car.m || car.g);
    let glass = 0;
    (car.m || car.g).traverse(o => { if (o.isMesh && (o.name === 'glass' || (o.userData && o.userData.glass))) glass++; });
    out.glassMeshes = glass;
  }
  return out;
}, i ? 'B' : 'A')));
console.log('bounds', JSON.stringify(bounds, null, 2));

// Park and frame a 3/4 rear view so both seated bodies are visible.
await A.evaluate(() => {
  const T = window.__mpTown;
  T.setDrive({ gas: 0, brake: 1 });
  const c = T.me.drv || (T.cars() || []).find(k => k.id === 'c1');
  if (!c) return;
  c.v = 0; c.sync && c.sync();
  window.__atqPhoto = { x: c.x, z: c.z, y: 3.4, lookY: 1.45, dist: 5.4, yaw: c.ry + 2.15, fov: 52 };
});
for (let i = 0; i < 20; i++) {
  const v = await A.evaluate(() => {
    const c = window.__mpTown.me.drv;
    if (c) { c.v = 0; window.__mpTown.setDrive({ gas: 0, brake: 1 }); }
    return c ? Math.abs(c.v) : 0;
  });
  if (v < 0.15) break;
  await A.waitForTimeout(100);
}
await A.evaluate(() => {
  const c = window.__mpTown.me.drv;
  if (!c) return;
  window.__atqPhoto = { x: c.x, z: c.z, y: 3.4, lookY: 1.45, dist: 5.4, yaw: c.ry + 2.15, fov: 52 };
});
await B.evaluate(() => {
  const T = window.__mpTown;
  const c = (T.me.ride && T.me.ride.car) || (T.cars() || []).find(k => k.id === 'c1');
  if (!c) return;
  window.__atqPhoto = { x: c.x, z: c.z, y: 3.4, lookY: 1.45, dist: 5.4, yaw: c.ry + 2.15, fov: 52 };
});
await A.waitForTimeout(500);
const shotA = `${OUT}/passenger-driver-view.png`;
const shotB = `${OUT}/passenger-rider-view.png`;
const shotSide = `${OUT}/passenger-side.png`;
writeFileSync(`${OUT}/passenger.json`, JSON.stringify({ peers, acts, snap, bounds }, null, 2));
const snapShot = async (page, path) => {
  try { await page.screenshot({ path, timeout: 20000 }); return path; }
  catch (e) { console.log('SHOT ERR', path, e.message); return null; }
};
await snapShot(A, shotSide);
await snapShot(A, shotA);
await snapShot(B, shotB);

const aSeesRider = snap[0].rem.some(r => r.seated && r.vis);
const bIsRiding = !!(snap[1].me && snap[1].me.ride);
const ok = aSeesRider && bIsRiding && peers.a >= 1 && peers.b >= 1;
console.log(ok ? 'PASS' : 'FAIL', 'shots', shotA, shotB, 'seesRider', aSeesRider, 'riding', bIsRiding);
await b.close();
process.exit(ok ? 0 : 1);
