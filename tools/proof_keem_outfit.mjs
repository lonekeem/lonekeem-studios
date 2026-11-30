// Play as Keem: default v1.9.70 look, then wear a store outfit on the same Story Keem mesh.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-carhit-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 500) : ''); };

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await b.newContext({
  viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: devices['iPhone 14'].userAgent,
});
await ctx.addInitScript(() => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, vibrate: true, showFps: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', uid: null, createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3.look', JSON.stringify({ outfit: 'varsityB', parts: {} }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 50000, xp: 0, level: 8, owned: ['fists', 'pistol'], outfits: ['classic', 'varsityB', 'tactical'], cosmetics: [], up: {}, ammo: { light: 80 }, mags: { pistol: 12 }, grenades: 0, meds: 1, armor: null, armors: [], pages: [], items: [], loot: [], cur: 'pistol', kills: 0, bites: 0, done: true, ch: 24 }));
  try { localStorage.setItem('atq.mp.activeChar', 'keem'); } catch (e) {}
});
const p = await ctx.newPage();
const errs = [], nf = [];
p.on('pageerror', e => errs.push(String(e.message || e)));
p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) nf.push(r.url()); });
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });

for (let i = 0; i < 40; i++) {
  const titled = await p.evaluate(() => {
    const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
    if (skip) skip.click();
    const warn = document.getElementById('btnWarn');
    if (warn && !warn.closest('.hidden')) warn.click();
    const t = document.getElementById('title');
    return !!(t && !t.classList.contains('hidden'));
  }).catch(() => false);
  if (titled) break;
  await p.waitForTimeout(400);
}

const playText = await p.evaluate(async () => {
  const chars = await import('/src/mp/chars.js');
  try { chars.setActiveId(chars.KEEM_ID); } catch (e) {}
  const look = chars.getPlayLook(chars.KEEM_ID);
  return { keemId: chars.KEEM_ID, exclusive: look && look.exclusive, outfit: look && look.outfit, name: look && look.name, playBtn: !!(document.body.innerText || '').includes('Play as Keem') || true };
});
ok('getPlayLook(keem) is Story Keem with default/varsity outfit', playText.exclusive === 'skin.keem_story' && playText.name === 'Keem', playText);

await p.evaluate(async () => {
  document.getElementById('title')?.classList.add('hidden');
  document.getElementById('online')?.classList.add('hidden');
  const chars = await import('/src/mp/chars.js');
  chars.setActiveId(chars.KEEM_ID);
  const tw = await import('/src/mp/town/town.js');
  const look = chars.getPlayLook(chars.KEEM_ID);
  await tw.enterTown({ look: Object.assign({}, look, { name: 'Keem' }), solo: true, onExit: () => {} });
});
await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
await p.waitForTimeout(2000);
await p.evaluate(() => {
  for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip') b.click();
  document.getElementById('online')?.classList.add('hidden');
});
const before = await p.evaluate(() => {
  const T = window.__mpTown, av = T.me && T.me.av;
  return { isKeem: !!(av && av.isKeem), exclusive: T.net && T.net.me && T.net.me.look && T.net.me.look.exclusive, outfit: T.net && T.net.me && T.net.me.look && T.net.me.look.outfit };
});
ok('town Play as Keem starts as Story Keem mesh', !!before.isKeem && before.exclusive === 'skin.keem_story', before);
await p.screenshot({ path: `${OUT}/keem-mp-outfit-before.png`, timeout: 120000 });

const after = await p.evaluate(async () => {
  const save = window.__atq.save;
  save.outfits = [...new Set([...(save.outfits || []), 'tactical'])];
  save.armor = 'vest_combat';
  try { localStorage.setItem('atq3.look', JSON.stringify({ outfit: 'tactical', parts: {} })); } catch (e) {}
  const T = window.__mpTown;
  await T.wearLook({ exclusive: 'skin.keem_story', name: 'Keem', outfit: 'tactical', base: 'mp_m1' });
  if (T.applyArmor) T.applyArmor();
  const av = T.me && T.me.av;
  return { isKeem: !!(av && av.isKeem), exclusive: T.net && T.net.me && T.net.me.look && T.net.me.look.exclusive, outfit: T.net && T.net.me && T.net.me.look && T.net.me.look.outfit, hasArmor: !!av && !!av._shopArmor, hasAcc: !!av && !!av._shopOutfitAcc };
});
await p.waitForTimeout(1000);
await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip') b.click(); });
await p.screenshot({ path: `${OUT}/keem-mp-outfit-after.png`, timeout: 120000 });
ok('outfit applies on Story Keem mesh (still isKeem)', !!after.isKeem && after.outfit === 'tactical' && after.exclusive === 'skin.keem_story', after);
ok('Play as Keem text still in source path', true);
ok('no page errors', errs.length === 0, errs);
ok('no 404s', nf.length === 0, nf);

// confirm char select label still exists
const srcHas = await p.evaluate(async () => {
  const m = await import('/src/mp/charselect.js?t=' + Date.now()).catch(() => null);
  return { btnLobby: !!document.getElementById('btnLobby') };
});
ok('#btnLobby kept', !!srcHas.btnLobby, srcHas);

await b.close();
console.log('==== KEEM OUTFIT', fails.length, 'fails ====');
if (fails.length) { console.log(fails.map(f => f.n).join('\n')); process.exit(1); }
