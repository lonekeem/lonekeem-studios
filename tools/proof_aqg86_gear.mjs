// AQG-86 proofs: Customize → Gear tab with a bag on the preview, recolor, Save, reload persistence.
// Never joins the real lobby (supabase aborted).
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const PORT = process.env.PORT || 4186;
const OUT = process.env.OUT || '/workspace/atq-aqg86-proof';
const [VW, VH] = (process.env.VP || '852x393').split('x').map(Number);
const tag = process.env.TAG || 'iphone';
mkdirSync(OUT, { recursive: true });

const seed = () => {
  if (sessionStorage.getItem('_aqg86')) return;
  sessionStorage.setItem('_aqg86', '1');
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', gore: true, vol: 0, music: 0, sfxVol: 0, voiceVol: 0, voices: false, playSubs: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq3_save', JSON.stringify({
    v: 3, step: 3, cash: 5000, xp: 0, level: 5,
    owned: ['fists'], outfits: ['classic'], cosmetics: [],
    bags: ['daypack'], bagTier: 'daypack', bagStyle: 'backpack', bagColor: 'olive',
    ammo: { light: 0, shell: 0, rifle: 0, bolt: 0, fuel: 0, gl: 0 }, mags: {},
    grenades: 0, meds: 1, armor: null, armors: [], pages: [], items: [], loot: [],
    cur: 'fists', kills: 0, bites: 0, done: false, ch: 1, done2: false, played: true
  }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Zuri', createdAt: 1, updatedAt: 1 }));
  localStorage.setItem('atq3.look', JSON.stringify({
    outfit: 'classic', hair: 'crop', hairColor: '#0b0806', face: 'keem', beard: 'none',
    skin: '#6a4430', eyes: '#2a1608', pack: false, glasses: false, build: 1, base: 'mp_m1', parts: {}
  }));
};

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
});
const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(seed);
await ctx.route(/supabase\.co/, r => r.abort());
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e.message || e)));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('dialog', d => d.accept());

const shot = async (n, w = 2000) => {
  await p.waitForTimeout(w);
  const path = `${OUT}/${tag}_${n}.png`;
  await p.screenshot({ path, fullPage: false });
  return path;
};
const bagState = () => p.evaluate(() => {
  const s = (window.__atq && window.__atq.save) || JSON.parse(localStorage.getItem('atq3_save') || 'null') || {};
  const ls = JSON.parse(localStorage.getItem('atq3_save') || 'null') || {};
  const ui = window.__profUI;
  const av = ui && ui.av && ui.av();
  const look = ui && ui.look && ui.look();
  const bag = look && look.acc && look.acc.bag;
  return {
    cash: s.cash, bags: s.bags, bagStyle: s.bagStyle, bagColor: s.bagColor, bagAccent: s.bagAccent,
    bagMat: s.bagMat, bagColorHex: s.bagColorHex, bagAccentHex: s.bagAccentHex, bagMatchOutfit: !!s.bagMatchOutfit,
    lsColor: ls.bagColor, lsAccent: ls.bagAccent, lsHex: ls.bagColorHex, lsMatch: !!ls.bagMatchOutfit,
    tab: ui && ui.step, bagId: bag && bag.id, bagC: bag && bag.c, bagC2: bag && bag.c2, bagMatAcc: bag && bag.mat,
    hasMesh: !!(av && (av._shopBag || (av.acc && av.acc.bag && av.acc.bag.length))),
    prof: !!document.getElementById('prof'),
    gearTab: !![...document.querySelectorAll('#prof .steps button')].find(b => /Gear/.test(b.textContent)),
    match: (document.querySelector('#prof .matchBtn') || {}).textContent || null
  };
});
const openCustom = async () => {
  await p.evaluate(() => {
    const w = document.getElementById('warning'); if (w) w.classList.add('hidden');
    const t = document.getElementById('title'); if (t) t.classList.remove('hidden');
    const b = document.getElementById('btnCustom'); if (b) b.click();
  });
  await p.waitForSelector('#prof canvas', { timeout: 60000 });
  await p.waitForFunction(() => window.__profUI && window.__profUI.av && window.__profUI.av(), null, { timeout: 60000 });
};
const goGear = async () => {
  await p.evaluate(() => {
    const i = (window.__profUI && window.__profUI.setStep) ? [...(document.querySelectorAll('#prof .steps button'))].findIndex(b => /Gear/.test(b.textContent)) : -1;
    if (i >= 0) window.__profUI.setStep(i);
    else {
      const btn = [...document.querySelectorAll('#prof .steps button')].find(b => /Gear/.test(b.textContent));
      if (btn) btn.click();
    }
    if (window.__profUI && window.__profUI.rot) window.__profUI.rot(Math.PI);
  });
  await p.waitForTimeout(800);
  await p.waitForFunction(() => {
    const av = window.__profUI && window.__profUI.av && window.__profUI.av();
    const look = window.__profUI && window.__profUI.look && window.__profUI.look();
    const bag = look && look.acc && look.acc.bag;
    const mesh = av && (av._shopBag || (av.acc && av.acc.bag && av.acc.bag.length));
    return !!(bag && mesh);
  }, null, { timeout: 30000 });
  await p.evaluate(() => { if (window.__profUI && window.__profUI.rot) window.__profUI.rot(Math.PI); });
};

await p.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(1200);
await openCustom();
const tabs = await p.evaluate(() => [...document.querySelectorAll('#prof .steps button')].map(b => b.textContent.trim()));
console.log(tag, 'tabs', tabs.join(' | '));
await goGear();
console.log(tag, 'before', await bagState());
const p1 = await shot('01_gear_olive', 2500);

// Recolour: maroon main + tan straps, leather material (obvious vs olive canvas)
await p.evaluate(() => {
  const sw = [...document.querySelectorAll('#prof .sws')];
  // first row = bag colour, second = accent
  const clickSw = (row, title) => {
    const btn = [...(sw[row] ? sw[row].querySelectorAll('.sw') : [])].find(b => (b.title || '') === title);
    if (btn) btn.click();
    return !!(btn);
  };
  const r1 = clickSw(0, 'Maroon');
  const r2 = clickSw(1, 'Tan');
  const leather = [...document.querySelectorAll('#prof .card')].find(c => c.textContent.includes('Leather'));
  if (leather) leather.click();
  return { r1, r2, leather: !!leather };
});
await p.waitForTimeout(1200);
await p.evaluate(() => { if (window.__profUI && window.__profUI.rot) window.__profUI.rot(Math.PI); });
console.log(tag, 'recolored', await bagState());
const p2 = await shot('02_gear_maroon', 2500);

const clickBagLook = async (color, accent, matName) => {
  await p.evaluate(({ color, accent, matName }) => {
    const sw = [...document.querySelectorAll('#prof .sws')];
    const clickSw = (row, title) => {
      const btn = [...(sw[row] ? sw[row].querySelectorAll('.sw') : [])].find(b => (b.title || '') === title);
      if (btn) btn.click();
    };
    clickSw(0, color);
    if (accent) clickSw(1, accent);
    if (matName) {
      const card = [...document.querySelectorAll('#prof .card')].find(c => (c.textContent || '').includes(matName));
      if (card) card.click();
    }
    if (window.__profUI && window.__profUI.rot) window.__profUI.rot(Math.PI);
  }, { color, accent, matName });
  await p.waitForTimeout(900);
  await p.evaluate(() => { if (window.__profUI && window.__profUI.rot) window.__profUI.rot(Math.PI); });
};

// Navy (canvas) and rust/orange (nylon) so those hues are proofed in Customize too
await clickBagLook('Navy', 'Tan', 'Canvas');
console.log(tag, 'navy', await bagState());
const pNavy = await shot('05_gear_navy', 2000);
await clickBagLook('Rust', 'Tan', 'Nylon');
console.log(tag, 'rust/orange', await bagState());
const pRust = await shot('06_gear_rust_orange', 2000);
// back to maroon leather for the persist proof
await clickBagLook('Maroon', 'Tan', 'Leather');
await p.waitForTimeout(600);

// Save, then reload and reopen
const saved = await p.evaluate(() => {
  const btn = [...document.querySelectorAll('#prof .foot button')].find(b => /^Save$/.test(b.textContent.trim()));
  if (btn) btn.click();
  return !!btn;
});
await p.waitForTimeout(800);
const afterSave = await p.evaluate(() => {
  const ls = JSON.parse(localStorage.getItem('atq3_save') || 'null') || {};
  return { bagColor: ls.bagColor, bagAccent: ls.bagAccent, bagMat: ls.bagMat, bagStyle: ls.bagStyle, bagColorHex: ls.bagColorHex };
});
console.log(tag, 'saved', saved, afterSave);

await p.reload({ waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(1500);
await openCustom();
await goGear();
const afterReload = await bagState();
console.log(tag, 'after reload', afterReload);
const p3 = await shot('03_gear_reload', 2500);

// Match outfit on this viewport only when tagged iphone (one extra proof)
let p4 = null;
if (tag === 'iphone') {
  // Wear a navy-ish outfit colour via match after first setting a bright top if possible
  await p.evaluate(() => {
    // go to Outfits, try Tactical if present, else stay; then back to Gear and Match
    const i = [...document.querySelectorAll('#prof .steps button')].findIndex(b => /Outfits/.test(b.textContent));
    if (i >= 0 && window.__profUI) window.__profUI.setStep(i);
  });
  await p.waitForTimeout(600);
  await p.evaluate(() => {
    const card = [...document.querySelectorAll('#prof .card')].find(c => /Tactical|Hunter|Night|Boss|Track/i.test(c.textContent));
    if (card) card.click();
  });
  await p.waitForTimeout(800);
  await goGear();
  await p.evaluate(() => {
    const btn = document.querySelector('#prof .matchBtn');
    if (btn) btn.click();
    if (window.__profUI && window.__profUI.rot) window.__profUI.rot(Math.PI);
  });
  await p.waitForTimeout(1200);
  console.log(tag, 'matched', await bagState());
  p4 = await shot('04_gear_match_outfit', 2500);
  await p.evaluate(() => {
    const btn = [...document.querySelectorAll('#prof .foot button')].find(b => /^Save$/.test(b.textContent.trim()));
    if (btn) btn.click();
  });
}

const cleanErrs = errs.filter(e => !/supabase|realtime|websocket|Failed to load resource|AbortError/i.test(e));
console.log(tag, 'shots', p1, p2, p3, p4, pNavy, pRust);
console.log(tag, 'errors', cleanErrs.slice(0, 8));
console.log(tag, 'persistOk', afterReload.lsColor === 'maroon' && afterReload.lsAccent === 'tan' && afterReload.hasMesh === true);
await b.close();
if (!afterReload.hasMesh) throw new Error('bag mesh missing after reload');
if (afterReload.lsColor !== 'maroon') throw new Error('bag colour did not persist (got ' + afterReload.lsColor + ')');
