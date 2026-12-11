// What's New update screen proof: existing player on an older lastSeen -> card auto-opens once (webdriver masked so the real auto path runs),
// waits behind the Tutorial offer / Daily Rewards, "Got it" closes it, reload does NOT reopen it, Settings -> What's New opens it anytime,
// brand-new players and test URLs never get it, ?whatsnew=1 forces it. All Supabase traffic is blocked (no production rows).
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4295/';
const OUT = process.env.ATQ_PROOF || '/home/box/atq-work/atq-whatsnew-join-proof';
fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.ATQ_SIZES || '852x393,915x412').split(',').map(s => s.split('x').map(Number));
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 400) : ''); };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
async function toTitle(p) {
  for (let i = 0; i < 60; i++) {
    const t = await p.evaluate(() => { const sk = document.getElementById('gateSkip') || document.querySelector('.iv-skip'); if (sk) sk.click(); const w = document.getElementById('btnWarn'); if (w && !w.closest('.hidden')) w.click(); const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden')); }).catch(() => false);
    if (t) return true; await p.waitForTimeout(400);
  } return false;
}
const SETTINGS = JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false });
async function ctxFor(W, H, seed) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/supabase\.co/, r => r.abort());
  await ctx.addInitScript(([seed, SETTINGS]) => {
    if (seed.webdriver === false) Object.defineProperty(navigator, 'webdriver', { get: () => false });
    if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1');
      localStorage.setItem('atq3.settings', SETTINGS); localStorage.setItem('atq_prologue_seen', '1');
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 }));
      for (const [k, v] of Object.entries(seed.ls || {})) localStorage.setItem(k, v); }
  }, [seed, SETTINGS]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 300)));
  return { ctx, p, errs };
}
const EXISTING = { 'atq.welcome.v1': JSON.stringify({ claimed: 1, at: Date.now() - 86400000 }), 'atq.whatsNew.lastSeen': '1.9.205' };
const isOn = p => p.evaluate(() => !!document.querySelector('#whatsNew.on'));
const measure = p => p.evaluate(() => { const c = document.querySelector('#whatsNew .wnCard'); const r = c && c.getBoundingClientRect(); const g = document.querySelector('#wnGotIt'); const gr = g && g.getBoundingClientRect();
  return { r: r && { l: r.left, t: r.top, r: r.right, b: r.bottom }, vw: innerWidth, vh: innerHeight, scroll: c && c.scrollHeight - c.clientHeight, ver: (document.querySelector('#wnVer') || {}).textContent, atq: window.ATQ_VER, by: (document.querySelector('#whatsNew .wnBy') || {}).textContent, items: [...document.querySelectorAll('#whatsNew .wnList li')].map(l => l.innerText.replace(/\n+/g, ' | ')), got: gr && { w: gr.width, h: gr.height, txt: g.textContent } }; });
for (const [W, H] of SIZES) {
  const tag = W + 'x' + H;
  // 1) existing player on an older version, tutorial NOT seen yet -> tutorial offer first, What's New after it
  {
    const { ctx, p, errs } = await ctxFor(W, H, { webdriver: false, ls: EXISTING });
    await p.goto(URL + '?nodaily', { waitUntil: 'domcontentloaded', timeout: 120000 }); ok(tag + ' title reached', await toTitle(p));
    await p.waitForTimeout(5000);
    const tut = await p.evaluate(() => !!document.querySelector('#tutOffer:not(.hidden)'));
    if (tut) { ok(tag + ' waits behind the Tutorial offer (not stacked)', !(await isOn(p))); await p.screenshot({ path: `${OUT}/whatsnew-${tag}-0-tutorial-first.png` }); await p.click('#tutSkip'); }
    await p.waitForFunction(() => document.querySelector('#whatsNew.on'), null, { timeout: 12000 }).catch(() => {});
    ok(tag + ' What\'s New auto-opens on a new version', await isOn(p));
    const m = await measure(p);
    ok(tag + ' card inside viewport, no scroll', m.r && m.r.l >= 0 && m.r.t >= 0 && m.r.r <= m.vw && m.r.b <= m.vh && m.scroll <= 1, m);
    ok(tag + ' version badge = current version', m.ver === 'v' + m.atq, m);
    ok(tag + ' Lone Keem Studios credit', /Lone Keem Studios/.test(m.by || ''), m.by);
    ok(tag + ' 6 highlights incl. 1-Tap Join Friend', m.items.length === 6 && /1-Tap Join Friend/.test(m.items[0]), m.items);
    ok(tag + ' Got it button >= 44px', m.got && m.got.h >= 44 && /Got it/.test(m.got.txt), m.got);
    await p.screenshot({ path: `${OUT}/whatsnew-${tag}-1-auto.png` });
    await p.click('#wnGotIt'); await p.waitForTimeout(300);
    const ls = await p.evaluate(() => localStorage.getItem('atq.whatsNew.lastSeen'));
    ok(tag + ' Got it closes + remembers this version', !(await isOn(p)) && ls === (await p.evaluate(() => window.ATQ_VER)), ls);
    await p.goto(URL + '?nodaily', { waitUntil: 'domcontentloaded', timeout: 120000 }); await toTitle(p); await p.waitForTimeout(6500);
    ok(tag + ' reload: does NOT reopen', !(await isOn(p)));
    // Settings -> What's New
    await p.evaluate(() => document.getElementById('btnSettings').click()); await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/whatsnew-${tag}-2-settings.png` });
    const sb = await p.evaluate(() => { const e = document.getElementById('btnWhatsNew'); const r = e && e.getBoundingClientRect(); return e && { txt: e.textContent, vis: r.width > 0 && r.height > 0 && r.bottom <= innerHeight + 1 }; });
    ok(tag + ' Settings has a visible What\'s New button', sb && sb.vis && /What.s New/.test(sb.txt), sb);
    await p.click('#btnWhatsNew'); await p.waitForTimeout(300);
    ok(tag + ' Settings -> What\'s New opens the card', await isOn(p));
    await p.screenshot({ path: `${OUT}/whatsnew-${tag}-3-from-settings.png` });
    await p.click('#wnGotIt'); await p.waitForTimeout(250);
    ok(tag + ' closes back to Settings', !(await isOn(p)) && await p.evaluate(() => !document.getElementById('settings').classList.contains('hidden')));
    ok(tag + ' no page errors', errs.length === 0, errs);
    await ctx.close();
  }
  // 2) Daily Rewards ready -> it goes first, What's New only after it closes
  {
    const { ctx, p, errs } = await ctxFor(W, H, { webdriver: false, ls: Object.assign({ 'atq.tut.seen': '1' }, EXISTING) });
    await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 }); await toTitle(p);
    await p.waitForFunction(() => document.querySelector('#loginRw.on') || document.querySelector('#whatsNew.on'), null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(3500);
    const st = await p.evaluate(() => ({ daily: !!document.querySelector('#loginRw.on'), wn: !!document.querySelector('#whatsNew.on') }));
    ok(tag + ' never stacked with Daily Rewards', !(st.daily && st.wn), st);
    if (st.daily) { await p.evaluate(() => document.getElementById('lgClose').click()); await p.waitForFunction(() => document.querySelector('#whatsNew.on'), null, { timeout: 10000 }).catch(() => {}); }
    ok(tag + ' shows after Daily Rewards closes', await isOn(p), st);
    ok(tag + ' no page errors (daily)', errs.length === 0, errs);
    await ctx.close();
  }
}
// 3) brand-new player: Starter Pack only, What's New silently marked seen
{
  const { ctx, p } = await ctxFor(852, 393, { webdriver: false, ls: {} });
  await p.goto(URL + '?nodaily', { waitUntil: 'domcontentloaded', timeout: 120000 }); await toTitle(p); await p.waitForTimeout(7000);
  const st = await p.evaluate(() => ({ wn: !!document.querySelector('#whatsNew.on'), wp: !!document.querySelector('#welcomePack.on'), ls: localStorage.getItem('atq.whatsNew.lastSeen'), v: window.ATQ_VER }));
  ok('brand-new player: no What\'s New over the Starter Pack, version recorded', !st.wn && st.wp && st.ls === st.v, st);
  await ctx.close();
}
// 4) test URLs never show it; ?whatsnew=1 forces it even under automation
{
  const { ctx, p } = await ctxFor(852, 393, { ls: Object.assign({ 'atq.tut.seen': '1' }, EXISTING) });
  await p.goto(URL + '?step=0&god&noprologue=1', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForTimeout(7000);
  ok('?step=0&god&noprologue=1 never shows it', !(await isOn(p)));
  await p.goto(URL + '?whatsnew=1&nodaily', { waitUntil: 'domcontentloaded', timeout: 120000 }); await toTitle(p);
  await p.waitForFunction(() => document.querySelector('#whatsNew.on'), null, { timeout: 15000 }).catch(() => {});
  ok('?whatsnew=1 forces it (webdriver on)', await isOn(p));
  await ctx.close();
}
await b.close();
console.log(fails.length ? 'FAILED ' + fails.length : 'ALL OK'); process.exit(fails.length ? 1 : 0);
