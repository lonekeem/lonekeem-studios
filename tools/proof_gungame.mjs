// Headless proof: Gun Game menu box, a solo match with bots, a kill that advances the ladder, and the results screen.
// Screenshots are 844x390. Run against a local preview:
//   ATQ_URL="http://127.0.0.1:4178/?nostudio=1&noload=1&gglocal=1" node tools/proof_gungame.mjs
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4178/?nostudio=1&noload=1&gglocal=1';
const OUT = process.env.ATQ_GG_OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '');
};

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => {
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'explicit', music: 0, sfxVol: 0, voiceVol: 0, hints: false, hudv2: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: Date.now() - 86400000, updatedAt: Date.now() }));
  localStorage.setItem('atq.mp.activeChar', 'keem');
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e.message || e)));
page.on('console', msg => { if (msg.type() === 'error') errs.push(msg.text()); });

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForSelector('#btnGunGameMenu', { timeout: 60000 });
await page.waitForFunction(() => {
  const t = document.getElementById('title');
  const b = document.getElementById('btnGunGameMenu');
  return t && !t.classList.contains('hidden') && b && b.offsetWidth > 40;
}, null, { timeout: 60000 });

const menu = await page.evaluate(() => {
  const b = document.getElementById('btnGunGameMenu');
  const r = b.getBoundingClientRect();
  const chip = b.querySelector('.ggNewChip');
  const ph = document.getElementById('btnPropHuntMenu');
  return {
    text: (b.textContent || '').replace(/\s+/g, ' ').trim(),
    chip: chip && chip.textContent,
    w: Math.round(r.width), h: Math.round(r.height),
    afterProp: !!(ph && b.compareDocumentPosition(ph) & Node.DOCUMENT_POSITION_PRECEDING),
  };
});
ok('menu box says GUN GAME', /GUN GAME/i.test(menu.text), menu.text);
ok('NEW badge', menu.chip === 'NEW', menu.chip);
ok('box is visible', menu.w > 80 && menu.h > 30, menu);
ok('box is after Prop Hunt', menu.afterProp, menu);
await page.screenshot({ path: path.join(OUT, 'gungame-menu.png') });

await page.click('#btnGunGameMenu');
await page.waitForFunction(() => {
  const g = window.__mpTown && window.__mpTown.GG;
  return g && g.active && g.active() && g.stats && g.stats().bots >= 1 && g.stats().cols > 0 && (g.phase() === 'live' || g.phase() === 'arm');
}, null, { timeout: 180000 });
await page.waitForFunction(() => window.__mpTown.GG.phase() === 'live', null, { timeout: 30000 });
await page.waitForTimeout(400);

const match = await page.evaluate(() => {
  const s = window.__mpTown.GG.stats();
  const you = (document.getElementById('ggYou') || {}).textContent || '';
  const jobs = [...document.querySelectorAll('#hudr2 button')].map(b => b.textContent.trim());
  const hudr2 = document.getElementById('hudr2');
  const shown = hudr2 && getComputedStyle(hudr2).display !== 'none';
  return { s, you, jobs, hudShown: !!shown, body: document.body.classList.contains('mpgg') };
});
ok('solo match has bots', match.s.bots >= 1, match.s);
ok('arena colliders registered', match.s.cols > 8, match.s.cols);
ok('starts on gun 1', match.s.tier === 1 && /1\/12/.test(match.you), match);
ok('town Jobs/Bag/Shop/Doors hidden', match.body && !match.hudShown, match);
await page.screenshot({ path: path.join(OUT, 'gungame-match.png') });

const kill = await page.evaluate(async () => {
  const GG = window.__mpTown.GG;
  const lined = GG.debugLineUp();
  let last = null;
  for (let i = 0; i < 6 && GG.stats().tier < 2; i++) last = GG.debugShootNearest();
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { lined, last, tier: GG.stats().tier, you: (document.getElementById('ggYou') || {}).textContent || '', weapon: GG.stats().weapon };
});
ok('a kill advances the gun tier', kill.tier >= 2 && /2\/12/.test(kill.you), kill);
await page.screenshot({ path: path.join(OUT, 'gungame-tier.png') });

await page.evaluate(() => window.__mpTown.GG.debugExpire());
await page.waitForFunction(() => {
  const el = document.getElementById('ggRes');
  return el && getComputedStyle(el).display !== 'none' && document.getElementById('ggPay');
}, null, { timeout: 15000 });
await page.waitForTimeout(300);
const res = await page.evaluate(() => {
  const pay = (document.getElementById('ggPay') || {}).textContent || '';
  const mvp = (document.getElementById('ggMvp') || {}).textContent || '';
  const cos = (document.getElementById('ggCos') || {}).textContent || '';
  const unlock = (document.getElementById('ggUnlock') || {}).textContent || '';
  return { pay, mvp, cos, unlock };
});
ok('results name an MVP', /MVP/i.test(res.mvp), res.mvp);
ok('results grant XP and cash', /\+\d+ XP/.test(res.pay) && /\$\d+/.test(res.pay), res.pay);
ok('results show the win and MVP bonus', /win bonus/i.test(res.pay) && /MVP bonus/i.test(res.pay), res.pay);
ok('results show the three cosmetics', /Gun Game Gold/.test(res.cos) && /Gun Runner/.test(res.cos) && /Ladder Badge/.test(res.cos), res.cos);
ok('winning unlocks the Gun Runner title', /Gun Runner/.test(res.unlock), res.unlock);
await page.screenshot({ path: path.join(OUT, 'gungame-results.png') });

const bad = errs.filter(e => /gungame|gunGame|grantMatchRewards|is not defined|SyntaxError/i.test(e));
ok('no gun game page errors', bad.length === 0, bad.slice(0, 6));

await browser.close();
if (fails.length) {
  console.log('FAILED', fails.length);
  process.exit(1);
}
console.log('GUN GAME PROOF OK');
