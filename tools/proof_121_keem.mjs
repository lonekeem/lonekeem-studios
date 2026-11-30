// AQG-67: Lone Keem full creator. Default stays exact v1.9.70 story mesh.
// Custom hair / hats / earrings / clothes are real swaps, persist, and show to a
// second tab in a private test room (never the live lobby).
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4181/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-keem-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 700) : ''); };

const chromeArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'];

const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', uid: null, createdAt: at, updatedAt: at }));
  localStorage.setItem('atq.mp.activeChar', 'keem');
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 80000, xp: 0, level: 8, owned: ['fists', 'pistol'], outfits: ['classic', 'varsityB'], cosmetics: [], up: {}, ammo: { light: 80 }, mags: { pistol: 12 }, grenades: 0, meds: 1, armor: null, armors: [], pages: [], items: [], loot: [], cur: 'pistol', kills: 0, bites: 0, done: true, ch: 24, maxCh: 24 }));
};

async function dismiss(page) {
  for (let i = 0; i < 50; i++) {
    const titled = await page.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) {
        const t = (b.textContent || '').trim();
        if (t === 'Skip' || t === 'Skip for now') b.click();
      }
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (titled) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function frameMe(page, dist = 2.4, pitch = 0.18) {
  await page.evaluate(({ dist, pitch }) => {
    const T = window.__mpTown; if (!T) return;
    const yaw = (T.me && T.me.ry) || 0;
    const x = T.me.x, z = T.me.z;
    const camYaw = yaw + Math.PI;
    if (T.setPos) T.setPos(x, z);
    if (T.setCam) T.setCam(camYaw, pitch, dist);
    if (T.setLook) T.setLook(camYaw, pitch * 0.6);
  }, { dist, pitch });
  await page.waitForTimeout(400);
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
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip') b.click();
    document.getElementById('online')?.classList.add('hidden');
  });
}

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: chromeArgs });
const iphone = await b.newContext({
  viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: devices['iPhone 14'].userAgent,
});
await iphone.addInitScript(() => {
  try { document.documentElement.style.setProperty('--atq-safe-left', '59px'); } catch (e) {}
});
await iphone.addInitScript(INIT);
const p = await iphone.newPage();
const errs = [], nf = [];
p.on('pageerror', e => errs.push(String(e.message || e)));
p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) nf.push(r.url()); });
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok('reached title', await dismiss(p));

// --- default Play as Keem is the story mesh ---
const def = await p.evaluate(async () => {
  const chars = await import('/src/mp/chars.js');
  const Kc = await import('/src/mp/keemCustom.js');
  chars.setActiveId(chars.KEEM_ID);
  const look = chars.getPlayLook(chars.KEEM_ID);
  return {
    keemId: chars.KEEM_ID,
    exclusive: look && look.exclusive,
    name: look && look.name,
    keemCustom: !!(look && look.keemCustom),
    isCustom: Kc.isKeemCustomLook(look),
    playText: (document.body.innerText || '').includes('Play as Keem') || !!document.getElementById('btnSurvKeem'),
    lobby: !!document.getElementById('btnLobby'),
  };
});
ok('default getPlayLook is Story Keem, not custom', def.exclusive === 'skin.keem_story' && def.name === 'Keem' && def.keemCustom === false && def.isCustom === false, def);
ok('#btnLobby kept', !!def.lobby, def);
ok('Play as Keem text present', !!def.playText, def);

await enterAs(p, def && { exclusive: 'skin.keem_story', name: 'Keem', base: 'mp_m1' }, 'test-keem-121-default');
const defTown = await p.evaluate(() => {
  const T = window.__mpTown, av = T.me && T.me.av;
  return { isKeem: !!(av && av.isKeem), exclusive: T.net && T.net.me && T.net.me.look && T.net.me.look.exclusive, hasWorn: !!(av && av.look && av.look.worn), motionIsSelf: !!(av && av.motion === av) };
});
ok('default town uses Story Keem mesh (isKeem, no modular worn)', !!defTown.isKeem && defTown.exclusive === 'skin.keem_story' && defTown.motionIsSelf && !defTown.hasWorn, defTown);
await frameMe(p, 2.35, 0.16);
await p.screenshot({ path: `${OUT}/121-iphone-default.png`, timeout: 120000 });

// --- creator UI ---
await p.evaluate(() => { try { window.__mpTown && window.__mpTown.exit && window.__mpTown.exit(); } catch (e) {} });
await p.waitForTimeout(400);
const creator = await p.evaluate(async () => {
  const { openProfile } = await import('/src/mp/profileui.js');
  const uiP = openProfile({ mode: 'edit', slotId: 'keem' });
  window.__keemCreatorDone = uiP;
  await new Promise(r => setTimeout(r, 800));
  const root = document.getElementById('prof');
  const title = root && root.querySelector('h2') && root.querySelector('h2').textContent;
  const reset = !!document.getElementById('btnKeemReset');
  const steps = [...(root ? root.querySelectorAll('.steps button') : [])].map(b => b.textContent.trim());
  return { title, reset, steps, open: !!root };
});
ok('creator opens for Lone Keem', creator.open && /Lone Keem/i.test(creator.title || ''), creator);
ok('Reset to original is available', !!creator.reset, creator);
ok('creator has hair, face, clothes, accessories', ['Hair', 'Face', 'Clothes', 'Accessories'].every(s => (creator.steps || []).some(t => t.includes(s))), creator);
await p.screenshot({ path: `${OUT}/121-iphone-creator.png`, timeout: 120000 });
await p.evaluate(() => { const x = document.querySelector('#prof .x, #prof button'); if (x) { /* close via finish null */ const ev = new Event('click'); } try { document.getElementById('prof') && document.querySelector('#prof .x').click(); } catch (e) {} });
await p.waitForTimeout(400);

// --- apply combos via saved look and screenshot ---
const combos = [
  { file: '121-iphone-nohat-hair.png', label: 'no hat, short hair visible', look: (D, piece) => { const L = D(); L.acc.hat = null; L.hair = { id: 'messy', c: '#3a2214', c2: '#6a4a28', hl: .4 }; L.keemCustom = true; return L; }, check: L => L.acc.hat == null && L.hair.id === 'messy' },
  { file: '121-iphone-hat-beanie.png', label: 'beanie on', look: (D) => { const L = D(); L.acc.hat = { id: 'beanie', m: 3, g: 0, c: '#8a1a22', c2: '#efe6cf', p: 0 }; L.keemCustom = true; return L; }, check: L => L.acc.hat && L.acc.hat.id === 'beanie' },
  { file: '121-iphone-hat-capflat.png', label: 'forward cap', look: (D) => { const L = D(); L.acc.hat = { id: 'capflat', m: 3, g: 0, c: '#1e3a7a', c2: '#f2f2f0', p: 0 }; L.keemCustom = true; return L; }, check: L => L.acc.hat && L.acc.hat.id === 'capflat' },
  { file: '121-iphone-earrings-shown.png', label: 'earrings visible with short hair', look: (D) => { const L = D(); L.acc.hat = null; L.hair = { id: 'crew', c: '#0b0806', c2: '#1a1410', hl: .15 }; L.acc.earL = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; L.acc.earR = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; L.keemCustom = true; return L; }, check: L => L.acc.earL && L.acc.earL.id === 'hoopMedium' },
  { file: '121-iphone-earrings-hidden.png', label: 'earrings hidden under long hair', look: (D) => { const L = D(); L.acc.hat = null; L.hair = { id: 'longstr', c: '#0b0806', c2: '#1a1410', hl: .2 }; L.acc.earL = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; L.acc.earR = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; L.keemCustom = true; return L; }, check: L => L.hair.id === 'longstr' },
  { file: '121-iphone-clothes.png', label: 'real clothing swap', look: (D) => { const L = D(); L.worn.top = { id: 'longtee', c: '#1e3a7a', c2: '#ffffff', p: 0 }; L.worn.jacket = { id: 'zip', c: '#2e5a34', c2: '#efe6cf', p: 0 }; L.worn.pants = { id: 'jeans', c: '#1c2a44', c2: '#ffffff', p: 0 }; L.worn.shoes = { id: 'sneaker', c: '#ecebe6', c2: '#17171a', p: 0, sole: '#f2f2f0' }; L.acc.hat = { id: 'capflat', m: 3, g: 0, c: '#16161a', c2: '#f2f2f0', p: 0 }; L.keemCustom = true; return L; }, check: L => L.worn.jacket && L.worn.jacket.id === 'zip' && L.worn.pants.id === 'jeans' },
];

async function applyCombo(page, combo) {
  const built = await page.evaluate(async ({ label }) => {
    const Kc = await import('/src/mp/keemCustom.js');
    return { ok: typeof Kc.keemDefaultLook === 'function' };
  }, { label: combo.label });
  const look = await page.evaluate(async ({ key }) => {
    const Kc = await import('/src/mp/keemCustom.js');
    const chars = await import('/src/mp/chars.js');
    const D = () => { const L = Kc.keemDefaultLook(); L.keemCustom = true; return L; };
    const fns = window.__keemComboFns;
    const L = fns[key](D);
    if (L.acc && L.acc.hat && L.acc.hat.id === 'hijab') L.acc.hat = null;
    Kc.saveKeemCustom(L);
    chars.setActiveId(chars.KEEM_ID);
    return chars.getPlayLook(chars.KEEM_ID);
  }, { key: combo.file });
  return look;
}

// inject combo builders into the page once
await p.evaluate(() => {
  window.__keemComboFns = {
    '121-iphone-nohat-hair.png': (D) => { const L = D(); L.acc.hat = null; L.hair = { id: 'messy', c: '#3a2214', c2: '#6a4a28', hl: .4 }; L.keemCustom = true; return L; },
    '121-iphone-hat-beanie.png': (D) => { const L = D(); L.acc.hat = { id: 'beanie', m: 3, g: 0, c: '#8a1a22', c2: '#efe6cf', p: 0 }; L.keemCustom = true; return L; },
    '121-iphone-hat-capflat.png': (D) => { const L = D(); L.acc.hat = { id: 'capflat', m: 3, g: 0, c: '#1e3a7a', c2: '#f2f2f0', p: 0 }; L.keemCustom = true; return L; },
    '121-iphone-earrings-shown.png': (D) => { const L = D(); L.acc.hat = null; L.hair = { id: 'crew', c: '#0b0806', c2: '#1a1410', hl: .15 }; L.acc.earL = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; L.acc.earR = { ...L.acc.earL }; L.keemCustom = true; return L; },
    '121-iphone-earrings-hidden.png': (D) => { const L = D(); L.acc.hat = null; L.hair = { id: 'longstr', c: '#0b0806', c2: '#1a1410', hl: .2 }; L.acc.earL = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 }; L.acc.earR = { ...L.acc.earL }; L.keemCustom = true; return L; },
    '121-iphone-clothes.png': (D) => { const L = D(); L.worn.top = { id: 'longtee', c: '#1e3a7a', c2: '#ffffff', p: 0 }; L.worn.jacket = { id: 'zip', c: '#2e5a34', c2: '#efe6cf', p: 0 }; L.worn.pants = { id: 'jeans', c: '#1c2a44', c2: '#ffffff', p: 0 }; L.worn.shoes = { id: 'sneaker', c: '#ecebe6', c2: '#17171a', p: 0, sole: '#f2f2f0' }; L.acc.hat = { id: 'capflat', m: 3, g: 0, c: '#16161a', c2: '#f2f2f0', p: 0 }; L.keemCustom = true; return L; },
  };
});

let lastLook = null;
for (const combo of combos) {
  const look = await p.evaluate(async (key) => {
    const Kc = await import('/src/mp/keemCustom.js');
    const chars = await import('/src/mp/chars.js');
    const L = window.__keemComboFns[key](() => { const x = Kc.keemDefaultLook(); x.keemCustom = true; return x; });
    Kc.saveKeemCustom(L);
    chars.setActiveId('keem');
    return chars.getPlayLook('keem');
  }, combo.file);
  lastLook = look;
  ok(`saved ${combo.label}`, combo.check(look) && look.keemCustom === true && look.exclusive === 'skin.keem_story', { hair: look.hair && look.hair.id, hat: look.acc && look.acc.hat && look.acc.hat.id, jacket: look.worn && look.worn.jacket && look.worn.jacket.id, ears: !!(look.acc && look.acc.earL) });
  await enterAs(p, look, 'test-keem-121-' + combo.file.replace(/[^a-z]/g, '').slice(-8));
  const town = await p.evaluate(() => {
    const T = window.__mpTown, av = T.me && T.me.av;
    const earL = !!(av && av.acc && av.acc.earL && av.acc.earL.length);
    const earR = !!(av && av.acc && av.acc.earR && av.acc.earR.length);
    return {
      isKeem: !!(av && av.isKeem),
      isCharSelf: !!(av && av.motion === av),
      hair: av && av.look && av.look.hair && av.look.hair.id,
      hat: av && av.look && av.look.acc && av.look.acc.hat && av.look.acc.hat.id,
      jacket: av && av.look && av.look.worn && av.look.worn.jacket && av.look.worn.jacket.id,
      earMeshes: earL || earR,
    };
  });
  const expectStory = false;
  ok(`${combo.label} uses modular Avatar (not baked story mesh)`, town.isKeem && !town.isCharSelf, town);
  if (combo.file.includes('earrings-shown')) ok('short-hair earrings are drawn', !!town.earMeshes, town);
  if (combo.file.includes('earrings-hidden')) ok('long-hair earrings are hidden', town.earMeshes === false, town);
  await frameMe(p, combo.file.includes('earrings') ? 1.7 : 2.35, combo.file.includes('earrings') ? 0.28 : 0.16);
  await p.screenshot({ path: `${OUT}/${combo.file}`, timeout: 120000 });
  await p.evaluate(() => { try { window.__mpTown && window.__mpTown.exit && window.__mpTown.exit(); } catch (e) {} });
  await p.waitForTimeout(200);
}

// --- persist after reload ---
await p.reload({ waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(p);
const afterReload = await p.evaluate(async () => {
  const chars = await import('/src/mp/chars.js');
  const L = chars.getPlayLook('keem');
  return { keemCustom: !!(L && L.keemCustom), exclusive: L && L.exclusive, jacket: L && L.worn && L.worn.jacket && L.worn.jacket.id, hat: L && L.acc && L.acc.hat && L.acc.hat.id, pants: L && L.worn && L.worn.pants && L.worn.pants.id };
});
ok('custom look persists after reload', afterReload.keemCustom && afterReload.jacket === 'zip' && afterReload.pants === 'jeans' && afterReload.hat === 'capflat', afterReload);

// --- Story mode Keem unchanged ---
await p.goto(URL + '?step=0&god', { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(p);
await p.evaluate(() => {
  const n = document.getElementById('btnNew') || document.getElementById('btnStory') || document.getElementById('btnContinue');
  if (n) n.click();
});
const storyOk = await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.running && window.__atq.game.player), null, { timeout: 120000 }).then(() => true).catch(() => false);
ok('story mode starts', storyOk);
const story = await p.evaluate(() => {
  const g = window.__atq.game;
  const P = g && g.player;
  return {
    running: !!(g && g.running),
    survWorn: !!g._survWorn,
    isKeemRig: !!(P && (P.look && (P.look.rig === 'keem' || P.look.outfit === 'varsityB') || P.skin)),
    exclusive: P && P.look && P.look.exclusive,
    keemCustom: !!(P && P.look && P.look.keemCustom),
    jacketMod: P && P.look && P.look.worn && P.look.worn.jacket && P.look.worn.jacket.id,
  };
});
ok('Story Keem is still the canon story mesh, not the custom MP look', story.running && !story.survWorn && !story.keemCustom && story.jacketMod !== 'zip', story);

await iphone.close();

// --- Pixel 7 a couple of combos ---
const pixel = await b.newContext({
  viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true,
  userAgent: devices['Pixel 7'].userAgent,
});
await pixel.addInitScript(INIT);
const pp = await pixel.newPage();
pp.on('pageerror', e => errs.push('pixel ' + String(e.message || e)));
pp.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) nf.push(r.url()); });
await pp.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok('Pixel reached title', await dismiss(pp));
await pp.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook();
  L.acc.hat = null;
  L.hair = { id: 'afro', c: '#1a0e08', c2: '#3a2214', hl: .25 };
  L.acc.earL = { id: 'hoopMedium', m: 0, g: 0, c: '#d9b44a', c2: '#fff', p: 0 };
  L.acc.earR = { ...L.acc.earL };
  L.worn.jacket = { id: 'zip', c: '#8a1a22', c2: '#efe6cf', p: 0 };
  L.keemCustom = true;
  Kc.saveKeemCustom(L);
});
const pLook = await pp.evaluate(async () => (await import('/src/mp/chars.js')).getPlayLook('keem'));
await enterAs(pp, pLook, 'test-keem-121-pixel');
const pixelTown = await pp.evaluate(() => {
  const av = window.__mpTown.me.av;
  const ear = !!(av.acc && ((av.acc.earL && av.acc.earL.length) || (av.acc.earR && av.acc.earR.length)));
  return { hair: av.look && av.look.hair && av.look.hair.id, jacket: av.look && av.look.worn && av.look.worn.jacket && av.look.worn.jacket.id, ear, isCharSelf: av.motion === av };
});
ok('Pixel afro covers ears so hoops stay hidden', pixelTown.hair === 'afro' && pixelTown.ear === false && !pixelTown.isCharSelf, pixelTown);
await frameMe(pp, 2.2, 0.16);
await pp.screenshot({ path: `${OUT}/121-pixel-afro-nohat.png`, timeout: 120000 });
await pp.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook();
  L.acc.hat = { id: 'bucket', m: 3, g: 0, c: '#c8b78a', c2: '#7a6a48', p: 0 };
  L.keemCustom = true;
  Kc.saveKeemCustom(L);
  await window.__mpTown.wearLook(Kc.loadKeemCustom());
});
await pp.waitForTimeout(800);
await frameMe(pp, 2.2, 0.16);
await pp.screenshot({ path: `${OUT}/121-pixel-hat-bucket.png`, timeout: 120000 });
await pp.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await pixel.close();

// --- two-tab private room: peer sees the same custom look ---
const room = 'test-keem-121-sync-' + Date.now().toString(36);
const ctxA = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
const ctxB = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctxA.addInitScript(INIT);
await ctxB.addInitScript(INIT);
const A = await ctxA.newPage(), B = await ctxB.newPage();
A.on('pageerror', e => errs.push('A ' + String(e.message || e)));
B.on('pageerror', e => errs.push('B ' + String(e.message || e)));
await A.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await B.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok('A title', await dismiss(A));
ok('B title', await dismiss(B));
const hostLook = await A.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook();
  L.name = 'Keem';
  L.hair = { id: 'mohawk', c: '#d8b040', c2: '#8a6238', hl: .5 };
  L.acc.hat = null;
  L.worn.jacket = { id: 'bomber', c: '#1e3a7a', c2: '#d8b040', p: 0 };
  L.worn.pants = { id: 'cargo', c: '#5a3a22', c2: '#ffffff', p: 0 };
  L.keemCustom = true;
  Kc.saveKeemCustom(L);
  return (await import('/src/mp/chars.js')).getPlayLook('keem');
});
ok('host look is customized mohawk / bomber', hostLook.keemCustom && hostLook.hair.id === 'mohawk' && hostLook.worn.jacket.id === 'bomber', { hair: hostLook.hair && hostLook.hair.id, jacket: hostLook.worn && hostLook.worn.jacket && hostLook.worn.jacket.id });
await enterAs(A, Object.assign({}, hostLook, { name: 'KeemA' }), room, { solo: false });
const joinerLook = { v: 1, name: 'Joiner', base: 'mp_m1', skin: { t: .3, u: .2 }, hair: { id: 'buzz', c: '#15100c', c2: '#3d2a1a', hl: .2 }, worn: { top: { id: 'tee', c: '#ecebe6', c2: '#fff', p: 0 }, jacket: null, pants: { id: 'jeans', c: '#2a2a2e', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, earL: null, earR: null, pierce: [] } };
await enterAs(B, joinerLook, room, { solo: false });
let seen = null;
for (let i = 0; i < 25; i++) {
  seen = await B.evaluate(() => {
    const T = window.__mpTown; if (!T) return null;
    const peers = [...T.net.peers.values()];
    const keem = peers.find(x => x.look && (x.look.exclusive === 'skin.keem_story' || x.name === 'KeemA' || (x.look.hair && x.look.hair.id === 'mohawk')));
    const r = keem && T.remotes && [...T.remotes.values()].find(r => r.id === keem.id);
    return {
      peerCount: peers.length,
      names: peers.map(x => x.name),
      hair: keem && keem.look && keem.look.hair && keem.look.hair.id,
      jacket: keem && keem.look && keem.look.worn && keem.look.worn.jacket && keem.look.worn.jacket.id,
      exclusive: keem && keem.look && keem.look.exclusive,
      keemCustom: !!(keem && keem.look && keem.look.keemCustom),
      remoteHair: r && r.av && r.av.look && r.av.look.hair && r.av.look.hair.id,
      remoteJacket: r && r.av && r.av.look && r.av.look.worn && r.av.look.worn.jacket && r.av.look.worn.jacket.id,
    };
  });
  if (seen && seen.hair === 'mohawk' && seen.jacket === 'bomber') break;
  await B.waitForTimeout(400);
}
ok('peer in private test room sees Lone Keem hair and clothes', !!(seen && seen.hair === 'mohawk' && seen.jacket === 'bomber' && seen.keemCustom && seen.remoteHair === 'mohawk'), seen);
// frame joiner looking at host
await B.evaluate(() => {
  const T = window.__mpTown;
  const peers = [...T.net.peers.values()];
  const keem = peers.find(x => x.look && x.look.hair && x.look.hair.id === 'mohawk');
  const r = keem && [...T.remotes.values()].find(r => r.id === keem.id);
  if (!r) return;
  T.setPos(r.x + 1.6, r.z + 1.2);
  const yaw = Math.atan2((r.x) - (T.me.x), (r.z) - (T.me.z));
  T.setCam(yaw, 0.2, 2.4);
  T.setLook(yaw, 0.12);
});
await B.waitForTimeout(500);
await B.screenshot({ path: `${OUT}/121-peer-sees-keem.png`, timeout: 120000 });
await A.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await B.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await ctxA.close(); await ctxB.close();

const unexpected = nf.filter(u => !/favicon|apple-touch|\.map$/i.test(u));
ok('0 page errors', errs.length === 0, errs.slice(0, 8));
ok('0 unexpected 404s', unexpected.length === 0, unexpected.slice(0, 8));

await b.close();
fs.writeFileSync(`${OUT}/121-keem.json`, JSON.stringify({ fails: fails.map(f => f.n), def, defTown, creator, afterReload, story, pixelTown, seen }, null, 2));
console.log(fails.length ? 'RESULT FAIL' : 'RESULT PASS');
if (fails.length) { console.log(fails.map(f => f.n).join('\n')); process.exit(1); }
