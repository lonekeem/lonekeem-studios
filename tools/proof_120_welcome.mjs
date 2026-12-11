// AQG-120: New Player Welcome Starter Pack proof. Fresh phone profile -> popup (real auto path, webdriver masked) -> Claim -> state -> reload (no popup).
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4290/';
const OUT = process.env.ATQ_PROOF || '/home/box/atq-work/atq-welcome-gift-proof';
fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.ATQ_SIZES || '852x393,915x412,1024x471').split(',').map(s => s.split('x').map(Number));
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 500) : ''); };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
async function toTitle(p) {
  for (let i = 0; i < 60; i++) {
    const t = await p.evaluate(() => { const sk = document.getElementById('gateSkip') || document.querySelector('.iv-skip'); if (sk) sk.click(); const w = document.getElementById('btnWarn'); if (w && !w.closest('.hidden')) w.click(); const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden')); }).catch(() => false);
    if (t) return true; await p.waitForTimeout(400);
  } return false;
}
const snap = p => p.evaluate(() => { const sv = JSON.parse(localStorage.getItem('atq3_save') || 'null'); const wk = JSON.parse(localStorage.getItem('atq.weekly.v1') || 'null'); return { save: sv && { cash: sv.cash, owned: sv.owned, ammo: sv.ammo, mags: sv.mags, meds: sv.meds, cur: sv.cur, flag: sv.welcomePackClaimed }, ls: localStorage.getItem('atq.welcome.v1'), title: wk && wk.pt && { unlocked: wk.pt.unlocked, equipped: wk.pt.equipped } }; });
for (const [W, H] of SIZES) {
  const tag = W + 'x' + H;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false }); // real auto-open path (automation normally skips it)
    if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1');
      localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
      localStorage.setItem('atq_prologue_seen', '1');
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 })); }
  });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 400)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  ok(tag + ' title reached', await toTitle(p));
  await p.waitForFunction(() => document.querySelector('#welcomePack.on'), null, { timeout: 15000 }).catch(() => {});
  const m = await p.evaluate(() => { const c = document.querySelector('#welcomePack .wpCard'); const r = c && c.getBoundingClientRect(); const tiles = [...document.querySelectorAll('#welcomePack .wpTile')].map(t => t.innerText.replace(/\n+/g, ' | ')); const btn = document.querySelector('#wpClaim'); const br = btn && btn.getBoundingClientRect();
    return { on: !!document.querySelector('#welcomePack.on'), r: r && { l: r.left, t: r.top, r: r.right, b: r.bottom }, scroll: c && c.scrollHeight - c.clientHeight, title: (document.querySelector('#welcomePack h2') || {}).innerText, tiles, btn: br && { w: br.width, h: br.height }, tut: !!document.querySelector('#tutOffer:not(.hidden)'), vw: innerWidth, vh: innerHeight }; });
  ok(tag + ' welcome popup auto-opens for a brand-new player', m.on, m);
  ok(tag + ' card inside viewport, no scrolling', m.r && m.r.l >= 0 && m.r.t >= 0 && m.r.r <= m.vw && m.r.b <= m.vh && m.scroll <= 1, m);
  ok(tag + ' shows all 4 rewards', m.tiles.length === 4 && /\$500 Cash/.test(m.tiles[0]) && /9mm Pistol/.test(m.tiles[1]) && /Medkit/.test(m.tiles[2]) && /Day One Survivor/.test(m.tiles[3]), m.tiles);
  ok(tag + ' prominent claim button (>=44px tall)', m.btn && m.btn.h >= 44, m.btn);
  const before = await snap(p); ok(tag + ' nothing granted before claim', !before.save || (before.save.cash | 0) === 0 && !before.save.flag, before);
  await p.screenshot({ path: `${OUT}/welcome-${tag}-1-offer.png` });
  await p.click('#wpClaim'); await p.waitForTimeout(500);
  const after = await snap(p);
  ok(tag + ' $500 credited', after.save && after.save.cash === 500, after.save);
  ok(tag + ' pistol owned + equipped, 48 rounds, full mag, medkit +1', after.save && after.save.owned.includes('pistol') && after.save.cur === 'pistol' && after.save.ammo.light === 48 && after.save.mags.pistol === 12 && after.save.meds === 2, after.save);
  ok(tag + ' claimed flags (save + localStorage)', after.save.flag === true && !!after.ls, after);
  ok(tag + ' Day One Survivor unlocked + equipped', after.title && after.title.unlocked.includes('day_one') && after.title.equipped === 'day_one', after.title);
  const m2 = await p.evaluate(() => ({ msg: document.querySelector('#wpMsg').innerText, toast: (document.getElementById('wpToast') || {}).innerText, ticks: document.querySelectorAll('#welcomePack .wpTick').length }));
  ok(tag + ' confirmation state + toast', /claimed/i.test(m2.msg) && /Starter Pack claimed/.test(m2.toast || '') && m2.ticks === 4, m2);
  await p.screenshot({ path: `${OUT}/welcome-${tag}-2-claimed.png` });
  await p.evaluate(() => { for (let i = 0; i < 3; i++) window.__atqWelcome && window.__atqWelcome.claim(); });
  const dbl = await snap(p); ok(tag + ' extra claim calls pay nothing more', dbl.save.cash === 500 && dbl.save.ammo.light === 48 && dbl.save.meds === 2, dbl.save);
  await p.click('#wpDone'); await p.waitForTimeout(300);
  ok(tag + ' tutorial offer is behind the popup, shown after', await p.evaluate(() => !!document.querySelector('#tutOffer:not(.hidden)')));
  await p.screenshot({ path: `${OUT}/welcome-${tag}-3-after-close.png` });
  // inventory (title screen) shows the gun + supplies; weekly Titles tab shows the title
  await p.evaluate(() => { document.querySelector('#tutSkip') && document.querySelector('#tutSkip').click(); });
  await p.evaluate(() => document.getElementById('btnInvT').click()); await p.waitForTimeout(400);
  const inv = await p.evaluate(() => (document.getElementById('invList') || {}).innerText);
  ok(tag + ' inventory lists 9mm Pistol + ammo + med kits', /9mm Pistol[\s\S]*Mag 12 · Reserve 48 light/.test(inv) && /Med kits 2/.test(inv), inv);
  await p.screenshot({ path: `${OUT}/welcome-${tag}-4-inventory.png` });
  // reload: popup must NOT reappear
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 }); ok(tag + ' title again after reload', await toTitle(p)); await p.waitForTimeout(3500);
  ok(tag + ' reload: popup does NOT reappear', await p.evaluate(() => !document.querySelector('#welcomePack.on')));
  const re = await snap(p); ok(tag + ' reload: no second payout', re.save.cash === 500 && re.save.ammo.light === 48, re.save);
  // weekly Titles tab
  await p.evaluate(() => { const c = document.getElementById('lgClose'); c && c.click(); window.__atqWeekly && window.__atqWeekly.open('title'); });
  await p.waitForTimeout(300); await p.evaluate(() => { const t = document.querySelector('#weekly [data-tab="ti"]'); t && t.click(); }); await p.waitForTimeout(300);
  const tt = await p.evaluate(() => (document.getElementById('wkTitles') || {}).innerText); ok(tag + ' Titles tab lists Day One Survivor', /Day One Survivor/.test(tt), tt && tt.slice(0, 300));
  await p.screenshot({ path: `${OUT}/welcome-${tag}-5-titles.png` });
  // clearing only the save (New Game style) keeps the device flag
  await p.evaluate(() => { localStorage.removeItem('atq3_save'); localStorage.removeItem('atq3_save.bak'); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 }); await toTitle(p); await p.waitForTimeout(3000);
  ok(tag + ' wiped save: still no re-claim (device flag)', await p.evaluate(() => !document.querySelector('#welcomePack.on')));
  ok(tag + ' no page errors', errs.length === 0, errs);
  await ctx.close();
}
// test URLs never get the popup
{
  const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 })); localStorage.setItem('atq_prologue_seen', '1'); });
  const p = await ctx.newPage(); await p.goto(URL + '?step=0&god&noprologue=1', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForTimeout(6000);
  ok('?step=0&god&noprologue=1 never shows the popup', await p.evaluate(() => !document.querySelector('#welcomePack.on')));
  await ctx.close();
}
await b.close();
console.log(fails.length ? 'FAILED ' + fails.length : 'ALL OK'); process.exit(fails.length ? 1 : 0);
