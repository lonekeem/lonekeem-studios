// Close-up retakes + same-context private-room peer check for AQG-67.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4183/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-keem-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 500) : ''); };

const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', uid: null, createdAt: at, updatedAt: at }));
  localStorage.setItem('atq.mp.activeChar', 'keem');
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 80000, xp: 0, level: 8, owned: ['fists', 'pistol'], outfits: ['classic', 'varsityB'], cosmetics: [], up: {}, ammo: { light: 80 }, mags: { pistol: 12 }, grenades: 0, meds: 1, armor: null, armors: [], pages: [], items: [], loot: [], cur: 'fists', kills: 0, bites: 0, done: true, ch: 24, maxCh: 24 }));
};

async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const titled = await page.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) {
        const t = (b.textContent || '').trim();
        if (t === 'Skip for now') b.click();
      }
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (titled) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function enterAs(page, look, room, { solo = true } = {}) {
  await page.evaluate(async ({ look, room, solo }) => {
    document.getElementById('title')?.classList.add('hidden');
    document.getElementById('online')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown && window.__mpTown.exit) { try { window.__mpTown.exit(); } catch (e) {} }
    await tw.enterTown({ look, solo, local: true, room, onExit: () => {} });
  }, { look, room, solo });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
  await page.waitForTimeout(600);
}

async function closeUp(page, file, { dist = 1.15, fov = 28, y = 1.48, lookY = 1.28 } = {}) {
  await page.evaluate(({ dist, fov, y, lookY }) => {
    const T = window.__mpTown;
    try { if (T.equipWeapon) T.equipWeapon('fists'); else if (T.bag) { T.bag.pref = 'fists'; T.equipWeapon && T.equipWeapon('fists'); } } catch (e) {}
    document.querySelectorAll('.toast, #toast, [class*="toast"]').forEach(el => { el.style.display = 'none'; });
    window.__atqPhoto = { yaw: T.me.ry, dist, fov, y, lookY };
  }, { dist, fov, y, lookY });
  await page.waitForTimeout(350);
  await page.screenshot({ path: file, timeout: 120000 });
}

const chromeArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: chromeArgs });
const ctx = await b.newContext({
  viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: devices['iPhone 14'].userAgent,
});
await ctx.addInitScript(() => { try { document.documentElement.style.setProperty('--atq-safe-left', '59px'); } catch (e) {} });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok('title', await dismiss(p));

const looks = await p.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const D = () => { const L = Kc.keemDefaultLook(); L.keemCustom = true; return L; };
  const out = {};
  out.default = { exclusive: 'skin.keem_story', name: 'Keem', base: 'mp_m1' };
  out.nohat = (() => { const L = D(); L.acc.hat = null; L.hair = { id: 'messy', c: '#3a2214', c2: '#6a4a28', hl: .4 }; return L; })();
  out.beanie = (() => { const L = D(); L.acc.hat = { id: 'beanie', m: 3, g: 0, c: '#8a1a22', c2: '#efe6cf', p: 0 }; return L; })();
  out.capflat = (() => { const L = D(); L.acc.hat = { id: 'capflat', m: 3, g: 0, c: '#1e3a7a', c2: '#f2f2f0', p: 0 }; return L; })();
  out.earsOn = (() => { const L = D(); L.acc.hat = null; L.hair = { id: 'crew', c: '#0b0806', c2: '#1a1410', hl: .15 }; L.acc.earL = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; L.acc.earR = { ...L.acc.earL }; return L; })();
  out.earsOff = (() => { const L = D(); L.acc.hat = null; L.hair = { id: 'longstr', c: '#0b0806', c2: '#1a1410', hl: .2 }; L.acc.earL = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; L.acc.earR = { ...L.acc.earL }; return L; })();
  out.clothes = (() => { const L = D(); L.worn.top = { id: 'longtee', c: '#1e3a7a', c2: '#ffffff', p: 0 }; L.worn.jacket = { id: 'zip', c: '#2e5a34', c2: '#efe6cf', p: 0 }; L.worn.pants = { id: 'jeans', c: '#1c2a44', c2: '#ffffff', p: 0 }; L.worn.shoes = { id: 'sneaker', c: '#ecebe6', c2: '#17171a', p: 0, sole: '#f2f2f0' }; L.acc.hat = { id: 'capflat', m: 3, g: 0, c: '#16161a', c2: '#f2f2f0', p: 0 }; return L; })();
  return out;
});

const shots = [
  ['default', `${OUT}/121-iphone-default.png`, { dist: 1.25, fov: 30 }],
  ['nohat', `${OUT}/121-iphone-nohat-hair.png`, { dist: 1.1, fov: 28, y: 1.5, lookY: 1.32 }],
  ['beanie', `${OUT}/121-iphone-hat-beanie.png`, { dist: 1.05, fov: 26, y: 1.52, lookY: 1.36 }],
  ['capflat', `${OUT}/121-iphone-hat-capflat.png`, { dist: 1.05, fov: 26, y: 1.52, lookY: 1.36 }],
  ['earsOn', `${OUT}/121-iphone-earrings-shown.png`, { dist: 0.85, fov: 24, y: 1.5, lookY: 1.4 }],
  ['earsOff', `${OUT}/121-iphone-earrings-hidden.png`, { dist: 0.9, fov: 26, y: 1.48, lookY: 1.38 }],
  ['clothes', `${OUT}/121-iphone-clothes.png`, { dist: 1.35, fov: 32, y: 1.4, lookY: 1.2 }],
];

await enterAs(p, looks.default, 'test-keem-121-close');
for (const [key, file, cam] of shots) {
  if (key !== 'default') {
    await p.evaluate(async (look) => { await window.__mpTown.wearLook(look); }, looks[key]);
    await p.waitForTimeout(500);
  }
  await closeUp(p, file, cam);
  console.log('shot', key);
}
await p.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} window.__atqPhoto = null; });
await ctx.close();

// Pixel close-ups
const pix = await b.newContext({
  viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true,
  userAgent: devices['Pixel 7'].userAgent,
});
await pix.addInitScript(INIT);
const pp = await pix.newPage();
await pp.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok('pixel title', await dismiss(pp));
const pLooks = await pp.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const afro = Kc.keemDefaultLook(); afro.keemCustom = true; afro.acc.hat = null; afro.hair = { id: 'afro', c: '#1a0e08', c2: '#3a2214', hl: .25 }; afro.acc.earL = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; afro.acc.earR = { ...afro.acc.earL }; afro.worn.jacket = { id: 'zip', c: '#8a1a22', c2: '#efe6cf', p: 0 };
  const bucket = Kc.keemDefaultLook(); bucket.keemCustom = true; bucket.acc.hat = { id: 'bucket', m: 3, g: 0, c: '#c8b78a', c2: '#7a6a48', p: 0 };
  return { afro, bucket };
});
await enterAs(pp, pLooks.afro, 'test-keem-121-px');
await closeUp(pp, `${OUT}/121-pixel-afro-nohat.png`, { dist: 1.1, fov: 28, y: 1.5, lookY: 1.34 });
await pp.evaluate(async (look) => { await window.__mpTown.wearLook(look); }, pLooks.bucket);
await pp.waitForTimeout(500);
await closeUp(pp, `${OUT}/121-pixel-hat-bucket.png`, { dist: 1.1, fov: 28, y: 1.52, lookY: 1.36 });
await pp.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} window.__atqPhoto = null; });
await pix.close();

// Two pages, SAME context, private test room
const room = 'test-keem-121-sync-' + Date.now().toString(36);
const ctx2 = await b.newContext({
  viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: devices['iPhone 14'].userAgent,
});
await ctx2.addInitScript(INIT);
const A = await ctx2.newPage(), B = await ctx2.newPage();
await A.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await B.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok('A title', await dismiss(A));
ok('B title', await dismiss(B));
const hostLook = await A.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook();
  L.name = 'KeemA'; L.keemCustom = true;
  L.hair = { id: 'mohawk', c: '#d8b040', c2: '#8a6238', hl: .5 };
  L.acc.hat = null;
  L.worn.jacket = { id: 'bomber', c: '#1e3a7a', c2: '#d8b040', p: 0 };
  L.worn.pants = { id: 'cargo', c: '#5a3a22', c2: '#ffffff', p: 0 };
  Kc.saveKeemCustom(L);
  return L;
});
await enterAs(A, hostLook, room, { solo: false });
const joinerLook = { v: 1, name: 'Joiner', base: 'mp_m1', skin: { t: .3, u: .2 }, hair: { id: 'buzz', c: '#15100c', c2: '#3d2a1a', hl: .2 }, worn: { top: { id: 'tee', c: '#ecebe6', c2: '#fff', p: 0 }, jacket: null, pants: { id: 'jeans', c: '#2a2a2e', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, earL: null, earR: null, pierce: [] } };
await enterAs(B, joinerLook, room, { solo: false });
let seen = null;
for (let i = 0; i < 30; i++) {
  seen = await B.evaluate(() => {
    const T = window.__mpTown; if (!T) return null;
    const peers = [...T.net.peers.values()];
    const keem = peers.find(x => x.look && (x.name === 'KeemA' || (x.look.hair && x.look.hair.id === 'mohawk')));
    const r = keem && [...T.remotes.values()].find(r => r.id === keem.id);
    return {
      peerCount: peers.length,
      names: peers.map(x => x.name),
      hair: keem && keem.look && keem.look.hair && keem.look.hair.id,
      jacket: keem && keem.look && keem.look.worn && keem.look.worn.jacket && keem.look.worn.jacket.id,
      keemCustom: !!(keem && keem.look && keem.look.keemCustom),
      remoteHair: r && r.av && r.av.look && r.av.look.hair && r.av.look.hair.id,
      remoteJacket: r && r.av && r.av.look && r.av.look.worn && r.av.look.worn.jacket && r.av.look.worn.jacket.id,
      rx: r && r.x, rz: r && r.z, ry: r && r.ry,
    };
  });
  if (seen && seen.hair === 'mohawk' && seen.jacket === 'bomber' && seen.remoteHair === 'mohawk') break;
  await B.waitForTimeout(400);
}
ok('peer sees Lone Keem mohawk and bomber in private test room', !!(seen && seen.hair === 'mohawk' && seen.jacket === 'bomber' && seen.keemCustom && seen.remoteHair === 'mohawk'), seen);
if (seen && seen.rx != null) {
  await B.evaluate((s) => {
    const T = window.__mpTown;
    window.__atqPhoto = { x: s.rx, z: s.rz, yaw: (s.ry || 0), dist: 1.2, fov: 30, y: 1.48, lookY: 1.3 };
  }, seen);
  await B.waitForTimeout(400);
  await B.screenshot({ path: `${OUT}/121-peer-sees-keem.png`, timeout: 120000 });
}
await A.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await B.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await ctx2.close();
await b.close();
console.log(fails.length ? 'RESULT FAIL' : 'RESULT PASS');
if (fails.length) process.exit(1);
