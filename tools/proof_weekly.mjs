// v1.9.164 Weekly Challenges proof: title button, panel, claim -> shared wallet, no double claim,
// real town kill -> progress toast, town pause entry + claim into the town bag. Local solo only; Supabase blocked.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4585/?noprologue=1';
const OUT = process.env.OUT || '/workspace/atq-aqg85-proof';
const ONLY = process.env.PROOF_VIEW || '';
const VIEWS = [
  { name: 'iphone', width: 852, height: 393, dsf: +(process.env.DSF || 2), ua: devices['iPhone 14'].userAgent },
  { name: 'pixel7', width: 915, height: 412, dsf: +(process.env.DSF || 2), ua: devices['Pixel 7'].userAgent },
  { name: 'wide471', width: 1024, height: 471, dsf: 1, ua: devices['Pixel 7'].userAgent },
].filter(v => !ONLY || v.name === ONLY);
fs.mkdirSync(OUT, { recursive: true });
const report = {};

async function toTitle(p) {
  for (let i = 0; i < 60; i++) {
    const r = await p.evaluate(() => {
      const skip = document.getElementById('gateSkip'); if (skip && skip.offsetParent) { skip.click(); return 'skip'; }
      const t = document.getElementById('title'); if (t && !t.classList.contains('hidden')) return 'title';
      const w = document.getElementById('btnWarn'); if (w && w.offsetParent) { w.click(); return 'warn'; }
      return '';
    }).catch(() => '');
    if (r === 'title') break; await p.waitForTimeout(300);
  }
  await p.waitForSelector('#title:not(.hidden)', { timeout: 90000 });
  await p.waitForFunction(() => !!window.__atqWeekly, null, { timeout: 30000 });
}
const frames = (p, n = 20) => p.evaluate((n) => new Promise(r => { let k = 0; const f = () => { if (++k >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(r, 5000); }), n);

for (const view of VIEWS) {
  const R = report[view.name] = {};
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage'] });
  const ctx = await b.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: view.dsf, hasTouch: true, isMobile: true, userAgent: view.ua });
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('wkSeeded')) return; sessionStorage.setItem('wkSeeded', '1');
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: false, playSubs: false, gore: true, music: 0, sfxVol: 0, ctlRev: 3 }));
    localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
    localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1200, xp: 0, level: 3, owned: ['fists', 'pistol'], ammo: { light: 60 }, cur: 'pistol', outfits: ['classic'] }));
    localStorage.removeItem('atq.weekly.v1');
  });
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(180000);
  const errs = []; p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  try {
    await p.goto(URL, { waitUntil: 'domcontentloaded' });
    await toTitle(p);
    // seed progress through the real bump() path
    R.seed = await p.evaluate(() => {
      const W = window.__atqWeekly; W.reset(); const d = W.get(); const def = id => W.POOL.find(x => x.id === id);
      const out = { week: d.week, items: d.items.map(i => i.id) };
      const kills = d.items.find(i => def(i.id).type === 'kills'); W.bump('kills', def(kills.id).need * 0.74 | 0);
      const others = d.items.filter(i => i !== kills); let k = 0;
      for (const it of others) { const df = def(it.id); const f = [1, 1, 0.62, 0.3, 0.12][k++] ?? 0.2; if (df.type === 'wave') W.bump('wave', 0, { max: Math.round(df.need * f) }); else if (df.type === 'cleanDrive' || df.type === 'islands') W.bump(df.type, 0, { max: df.need * f }); else W.bump(df.type, df.need * f); }
      W.toast('x'); document.getElementById('wkToast').className = '';
      return Object.assign(out, { after: W.get().items.map(i => [i.id, Math.round(i.have), i.done]) });
    });
    R.titleBits = await p.evaluate(() => ({ btnLobby: !!document.getElementById('btnLobby'), playAsKeem: /Play as Keem/.test(document.body.innerHTML) }));
    await p.click('#btnOnline'); await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/${view.name}-01-title-pane.png` });
    const bw = await p.$('#btnWeekly'); R.btnWeekly = bw ? await bw.boundingBox() : null;
    await p.click('#btnWeekly'); await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/${view.name}-02-panel.png` });
    const cash0 = await p.evaluate(() => window.__atq.save.cash);
    const claimBtns = await p.$$('#weekly .wkClaim'); R.claimable = claimBtns.length;
    await claimBtns[0].click(); await p.waitForTimeout(400);
    const cash1 = await p.evaluate(() => window.__atq.save.cash);
    const again = await p.evaluate(() => { const d = window.__atqWeekly.get(); const it = d.items.find(i => i.claimed); return window.__atqWeekly.claim(it.id); });
    const cash2 = await p.evaluate(() => window.__atq.save.cash);
    const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('atq3_save')).cash);
    R.claim = { cash0, cash1, doubleClaimPaid: again, cash2, stored };
    await p.screenshot({ path: `${OUT}/${view.name}-03-claimed.png` });
    R.panelBox = await p.evaluate(() => { const r = document.querySelector('#weekly .wkPanel').getBoundingClientRect(); const L = document.querySelector('#wkList'); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, listScroll: L.scrollHeight > L.clientHeight + 2 }; });
    await p.click('#wkBack'); await p.waitForTimeout(200);
    // story pause has the button too
    R.pauseBtn = await p.evaluate(() => !!document.querySelector('#pause #btnPWeekly'));
    await p.evaluate(() => { document.getElementById('title').classList.add('hidden'); document.getElementById('pause').classList.remove('hidden'); });
    await p.waitForTimeout(250); await p.screenshot({ path: `${OUT}/${view.name}-03b-story-pause.png` });
    await p.evaluate(() => { document.getElementById('pause').classList.add('hidden'); document.getElementById('title').classList.remove('hidden'); });
    // town
    await p.evaluate(async () => {
      const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = 'Keem'; Kc.saveKeemCustom(L);
      const tw = await import('/src/mp/town/town.js'); document.querySelector('#title').classList.add('hidden');
      await tw.enterTown({ look: L, solo: true, local: true, room: 'test-weekly-local', onExit: () => {} });
    });
    await p.waitForFunction(() => !!window.__mpTown, null, { timeout: 240000 });
    await p.evaluate(() => {
      for (const id of ['title', 'warning', 'loading', 'gate']) { const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; } }
      const T = window.__mpTown; try { T.ACT && T.ACT.TUT && T.ACT.TUT.skip(); } catch (e) {} try { T.setWeather('clear', true); T.setDay(0.42); } catch (e) {}
      const t = document.getElementById('toast'); if (t) { t.classList.remove('on'); }
      try { T.setCam((T.me.ry || 0) + 0.55, 0.28, 3.6); } catch (e) {}
    });
    await frames(p, 30); await p.waitForTimeout(1500);
    // a real zombie kill with a headshot through the town's own zombie API
    R.kill = await p.evaluate(async () => {
      const T = window.__mpTown; const W = window.__atqWeekly; const def = id => W.POOL.find(x => x.id === id);
      const kv = () => { const it = W.get().items.find(i => def(i.id).type === 'kills'); return it.have; };
      const before = kv(); const k0 = T.Z.stats().killed;
      await new Promise(r => setTimeout(r, 900)); // wrap installs on the next poll
      const z = T.Z.zombies.filter(z => !z.dead).sort((a, b) => Math.hypot(a.root.position.x - T.me.x, a.root.position.z - T.me.z) - Math.hypot(b.root.position.x - T.me.x, b.root.position.z - T.me.z))[0];
      if (!z) return { err: 'no zombie' };
      const dir = { x: 0, y: 0, z: 1, clone() { return this; }, setY() { return this; }, lengthSq() { return 1; }, normalize() { return this; } };
      T.Z.hurt(z, 9999, dir, { head: true });
      await new Promise(r => setTimeout(r, 1000));
      return { before, after: kv(), killed: T.Z.stats().killed - k0, toast: document.getElementById('wkToast')?.textContent, on: document.getElementById('wkToast')?.className };
    });
    await p.waitForTimeout(150);
    await p.screenshot({ path: `${OUT}/${view.name}-04-town-toast.png` });
    R.hud = await p.evaluate(() => { const box = s => { const e = document.querySelector(s); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return r.width ? { l: r.left | 0, t: r.top | 0, r: r.right | 0, b: r.bottom | 0 } : null; }; return { toast: box('#wkToast'), obj: box('#obj'), mini: box('#mini') || box('#mpt .mini'), hudTop: box('#hudTop'), touch: box('#touch'), pause: box('#btnPause') }; });
    // town pause -> Weekly challenges -> claim into the bag
    await p.evaluate(() => window.__mpTown.openPause()); await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/${view.name}-05-town-pause.png` });
    const wb = await p.$('xpath=//div[contains(@class,"pausep")]//button[contains(.,"Weekly challenges")]'); R.townPauseBtn = !!wb;
    if (wb) { await wb.click(); await p.waitForFunction(() => document.querySelector('#weekly.on'), null, { timeout: 8000 }); }
    await p.waitForTimeout(300);
    const bag0 = await p.evaluate(() => window.__mpTown.bag.count('cash'));
    const tb = await p.$('#weekly .wkClaim'); if (tb) { await tb.click(); await p.waitForTimeout(900); }
    const bag1 = await p.evaluate(() => window.__mpTown.bag.count('cash'));
    const sv = await p.evaluate(() => ({ live: window.__atq.save.cash, stored: JSON.parse(localStorage.getItem('atq3_save')).cash }));
    R.townClaim = { bag0, bag1, ...sv };
    await p.screenshot({ path: `${OUT}/${view.name}-06-town-claimed.png` });
    R.final = await p.evaluate(() => window.__atqWeekly.get().items.map(i => [i.id, Math.round(i.have), i.done, i.claimed]));
  } catch (e) { R.err = String(e).slice(0, 400); }
  R.pageErrors = errs;
  await b.close();
  fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
}
console.log(JSON.stringify(report, null, 1));
