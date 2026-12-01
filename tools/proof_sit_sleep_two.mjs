// Two local test-room clients: A sits / sleeps, B sees the pose in real time. Never the real lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4446/';
const OUT = process.env.ATQ_OUT || '/workspace/atq-furnish-proof';
mkdirSync(OUT, { recursive: true });

const INIT = (name) => () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name, createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 500, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
};

async function dismiss(page) {
  for (let i = 0; i < 50; i++) {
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

async function enterAs(page, look, room) {
  await page.evaluate(async ({ look, room }) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    await tw.enterTown({ look, solo: false, local: true, room, onExit: () => {} });
  }, { look, room });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
  await page.waitForTimeout(500);
}

const lookA = { v: 1, name: 'Sitter', base: 'mp_m1', skin: { t: .25, u: .15 }, hair: { id: 'mohawk', c: '#1a1a1a', c2: '#2a2a2a', hl: .3 }, worn: { top: { id: 'tee', c: '#1e3a7a', c2: '#fff', p: 0 }, jacket: { id: 'bomber', c: '#1e3a7a', c2: '#d8b040', p: 0 }, pants: { id: 'cargo', c: '#5a3a22', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } };
const lookB = { v: 1, name: 'Watcher', base: 'mp_f1', skin: { t: .45, u: .25 }, hair: { id: 'long', c: '#2a1a10', c2: '#5a3a22', hl: .3 }, worn: { top: { id: 'tee', c: '#c45a4a', c2: '#fff', p: 0 }, jacket: null, pants: { id: 'jeans', c: '#2a2a2e', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } };

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const view = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent };
const ctx = await b.newContext(view);
await ctx.addInitScript(INIT('Sitter'));
const A = await ctx.newPage(), B = await ctx.newPage();
A.on('pageerror', e => console.log('A ERR', e.message));
B.on('pageerror', e => console.log('B ERR', e.message));
await A.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await B.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(A); await dismiss(B);
const room = 'test-sit-' + Date.now().toString(36);
await enterAs(A, lookA, room);
await enterAs(B, lookB, room);

let peers = { a: 0, b: 0 };
for (let i = 0; i < 40; i++) {
  peers = { a: await A.evaluate(() => window.__mpTown.peers()), b: await B.evaluate(() => window.__mpTown.peers()) };
  if (peers.a >= 1 && peers.b >= 1) break;
  await A.waitForTimeout(200);
}
console.log('peers', JSON.stringify(peers));

const seat = await A.evaluate(() => {
  window.__MP_DTCAP = 0.15;
  const T = window.__mpTown;
  const seats = T.seats() || [];
  let chair = null, bed = null, cd = 1e9, bd = 1e9;
  for (const s of seats) {
    const d = Math.hypot(s.x - (-6), s.z - 21.5);
    if (s.kind === 'chair' && d < cd) { cd = d; chair = s; }
    if (s.kind === 'bed' && d < bd) { bd = d; bed = s; }
  }
  return { chair: chair && { id: chair.id, x: chair.x, z: chair.z, ry: chair.ry, d: cd }, bed: bed && { id: bed.id, x: bed.x, z: bed.z, ry: bed.ry, sleepRy: bed.sleepRy, d: bd }, n: seats.length };
});
console.log('seats', JSON.stringify(seat));

async function poseA(kindKey) {
  return A.evaluate((kindKey) => {
    const T = window.__mpTown;
    const api = T.infest || (T.W && T.W.infest);
    const bad = new Set(((api && api.list && api.list()) || []).filter(s => s && s.st === 'infested').map(s => s.id));
    const seats = T.seats() || [];
    let best = null, bd = 1e9;
    for (const s of seats) {
      if (s.kind !== kindKey) continue;
      if (s.b && bad.has(s.b)) continue;
      const d = Math.hypot(s.x - (-6), s.z - 21.5);
      if (d < bd) { bd = d; best = s; }
    }
    if (!best) {
      bd = 1e9;
      for (const s of seats) {
        if (s.kind !== kindKey) continue;
        const d = Math.hypot(s.x - (-6), s.z - 21.5);
        if (d < bd) { bd = d; best = s; }
      }
    }
    if (!best) return { ok: false };
    if (T.getRest()) T.exitRest();
    const fy = Math.sin(best.ry || 0), fz = Math.cos(best.ry || 0);
    T.setPos(best.x + fy * 0.7, best.z + fz * 0.7);
    const ok = T.enterRest({ seat: best, slot: 0 });
    const yaw = best.kind === 'bed' ? (best.sleepRy != null ? best.sleepRy : best.ry) : best.ry;
    if (T.setCam) T.setCam(yaw + Math.PI / 2, 0.15, 2.1);
    return { ok, id: best.id, x: best.x, z: best.z, ry: yaw, clip: T.me.av.motion && T.me.av.motion.curName };
  }, kindKey);
}

async function watchB(kindKey, info) {
  return B.evaluate(({ kindKey, info }) => {
    window.__MP_DTCAP = 0.15;
    const T = window.__mpTown;
    const rx = Math.cos(info.ry || 0), rz = -Math.sin(info.ry || 0);
    T.setPos(info.x + rx * 2.1, info.z + rz * 2.1);
    const lookY = kindKey === 'bed' ? 0.58 : 0.75;
    window.__atqPhoto = { x: info.x, z: info.z, yaw: (info.ry || 0) + Math.PI / 2, dist: kindKey === 'bed' ? 2.0 : 1.8, y: kindKey === 'bed' ? 1.25 : 1.2, lookY, fov: 48 };
    const rem = [...T.remotes.values()];
    const r = rem[0];
    return {
      peers: T.peers(),
      remotes: rem.length,
      rrest: r && r.rest,
      rclip: r && r.av && r.av.motion && r.av.motion.curName,
      rpos: r && r.av && r.av.root.position.toArray(),
      rrot: r && r.av && [r.av.root.rotation.x, r.av.root.rotation.y, r.av.root.rotation.z],
      rx: r && r.x, rz: r && r.z
    };
  }, { kindKey, info });
}

const sit = await poseA('couch');
await A.waitForTimeout(800);
const sitB = await watchB('chair', sit);
await B.waitForTimeout(400);
await A.screenshot({ path: `${OUT}/two-sit-A.png`, type: 'png' });
await B.screenshot({ path: `${OUT}/two-sit-B.png`, type: 'png' });
console.log('sit', JSON.stringify({ sit, sitB }));

const slp = await poseA('bed');
await A.waitForTimeout(900);
const slpB = await watchB('bed', slp);
await B.waitForTimeout(400);
await A.screenshot({ path: `${OUT}/two-sleep-A.png`, type: 'png' });
await B.screenshot({ path: `${OUT}/two-sleep-B.png`, type: 'png' });
console.log('sleep', JSON.stringify({ slp, slpB }));

writeFileSync(`${OUT}/two.json`, JSON.stringify({ peers, seat, sit, sitB, slp, slpB }, null, 2));
console.log('WROTE two-client proofs');
await b.close();
