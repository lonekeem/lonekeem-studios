// v1.9.117: 10+ min memory soak at Medium quality on an iPhone-sized profile.
// Modes: Story, Survival, MP Practice Alone. Records renderer.info + JS heap.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-carhit-proof';
const SOAK_MS = +(process.env.ATQ_SOAK_MS || 10 * 60 * 1000 + 30 * 1000);
const TICK_MS = +(process.env.ATQ_SOAK_TICK || 30 * 1000);
const QUAL = process.env.ATQ_QUAL || 'med';
const MODE_CAP = +(process.env.ATQ_MODE_CAP || (SOAK_MS + 3 * 60 * 1000)); // start+warmup+soak hard cap
fs.mkdirSync(OUT, { recursive: true });

function mb(n) { return n == null ? null : +(n / 1048576).toFixed(2); }
function delta(a, b, k) { if (a == null || b == null || a[k] == null || b[k] == null) return null; return b[k] - a[k]; }

async function boot() {
  const b = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required',
      '--enable-precise-memory-info',
    ],
  });
  const ctx = await b.newContext({
    viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: devices['iPhone 14'].userAgent,
  });
  await ctx.addInitScript((qual) => {
    const at = Date.now() - 86400000;
    localStorage.setItem('atq3.settings', JSON.stringify({
      qual, gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0.2, voiceVol: 0,
      hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0.2, showFps: true,
    }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
  }, QUAL);
  ctx.setDefaultTimeout(60000);
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  const errs = [], nf = [], logs = [];
  p.on('pageerror', e => errs.push(String((e && e.stack) || e.message || e).slice(0, 500)));
  p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) nf.push(r.url()); });
  p.on('console', m => { const t = m.type(); if (t === 'error' || t === 'warning') logs.push(t + ': ' + m.text().slice(0, 240)); });
  return { b, ctx, p, errs, nf, logs };
}

async function toTitle(p) {
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 50; i++) {
    const titled = await p.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden'));
    }).catch(() => false);
    if (titled) return true;
    await p.waitForTimeout(400);
  }
  return false;
}

async function snap(p, mode) {
  return p.evaluate((mode) => {
    const g = window.__atq && window.__atq.game;
    const T = window.__mpTown;
    let s = null;
    try { if (mode === 'town' && T && T.memSnap) s = T.memSnap(); else if (g && g.memSnap) s = g.memSnap(); } catch (e) {}
    const titled = !!(document.getElementById('title') && !document.getElementById('title').classList.contains('hidden'));
    const boot = (() => { try { return localStorage.getItem('atq_boot_pending'); } catch (e) { return null; } })();
    const glLost = !!(g && g._glLost) || !!(T && T._glLost);
    const prompt = !!document.getElementById('atqGlRecover');
    return Object.assign({ mode, titled, boot, glLost, prompt, running: !!(g && g.running) || !!(T && T.me) }, s || {});
  }, mode);
}

async function poke(p, mode, i) {
  await p.evaluate(({ mode, i }) => {
    const g = window.__atq && window.__atq.game;
    const T = window.__mpTown;
    if (mode === 'town' && T) {
      try {
        if (i % 2 === 0) {
          const car = (T.cars || []).find(c => c.kind === 'suv') || (T.cars || [])[0];
          if (car && !(T.me && T.me.drv)) T.enter(car);
          if (T.setDrive) T.setDrive({ gas: 1, brake: 0, l: i % 4 === 0 ? 0.4 : 0, r: i % 4 === 2 ? 0.4 : 0 });
        } else {
          if (T.setDrive) T.setDrive({ gas: 0, brake: 1 });
          try { if (T.me && T.me.drv && T.exitCar) T.exitCar(); } catch (e) {}
        }
      } catch (e) { /* ignore */ }
      return;
    }
    if (g && g.input) {
      try {
        g.paused = false;
        g.input.move.set((i % 3) - 1, 1);
        g.input.run = i % 2 === 0;
        if (g.look) g.look.x = (g.look.x || 0) + 0.15;
      } catch (e) { /* ignore */ }
    }
  }, { mode, i }).catch(() => {});
}

async function withCap(promise, ms, label) {
  let t;
  const cap = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(label + ' timed out after ' + ms + 'ms')), ms); });
  try { return await Promise.race([promise, cap]); } finally { clearTimeout(t); }
}

async function soakMode(name, startFn) {
  const { b, p, errs, nf, logs } = await boot();
  const snaps = [];
  const t0 = Date.now();
  const run = async () => {
  try {
    const titled = await toTitle(p);
    const started = await startFn(p);
    await p.waitForTimeout(4000); // warmup past first-load allocations
    const first = await snap(p, name === 'town' ? 'town' : 'game');
    snaps.push(Object.assign({ sec: 0, phase: 'start' }, first));
    const end = Date.now() + SOAK_MS;
    let i = 0;
    while (Date.now() < end) {
      await poke(p, name === 'town' ? 'town' : 'game', i);
      const wait = Math.min(TICK_MS, end - Date.now());
      if (wait > 0) await p.waitForTimeout(wait);
      i++;
      const s = await snap(p, name === 'town' ? 'town' : 'game');
      const sec = +((Date.now() - t0) / 1000).toFixed(1);
      snaps.push(Object.assign({ sec, phase: 'tick' }, s));
      if (i === 1 || i % 2 === 0) console.log('  tick', name, 'i=' + i, 't=' + sec, 'geo=' + s.geo, 'heapMb=' + (s.heap != null ? +(s.heap / 1048576).toFixed(1) : null), 'titled=' + !!s.titled);
      if (s.titled && i > 1) break; // bounced to title mid-soak
    }
    await p.screenshot({ path: `${OUT}/117-soak-${name}.png`, timeout: 120000 }).catch(() => {});
    const last = snaps[snaps.length - 1];
    const mid = snaps[Math.floor(snaps.length / 2)] || first;
    const report = {
      name, qual: QUAL, soakMs: SOAK_MS, started, titledOk: titled,
      start: first, mid, end: last,
      dGeo: delta(first, last, 'geo'),
      dTex: delta(first, last, 'tex'),
      dProg: delta(first, last, 'prog'),
      dHeapMb: first.heap != null && last.heap != null ? +((last.heap - first.heap) / 1048576).toFixed(2) : null,
      startHeapMb: mb(first.heap), endHeapMb: mb(last.heap), peakHeapMb: mb(Math.max(...snaps.map(s => s.heap || 0))),
      bouncedToTitle: !!(last && last.titled),
      glLost: snaps.some(s => s.glLost || s.prompt),
      bootPendingAtEnd: !!(last && last.boot),
      errors: errs.slice(), notFound: nf.slice(), warnN: logs.length,
      snaps,
    };
    return report;
  } catch (e) {
    return { name, qual: QUAL, error: String(e && e.stack || e).slice(0, 800), snaps, errors: errs, notFound: nf };
  } finally {
    try { await Promise.race([b.close(), new Promise((res) => setTimeout(res, 15000))]); } catch (e) { try { b.process() && b.process().kill(); } catch (x) {} }
  }
  };
  try { return await withCap(run(), MODE_CAP, name + ' soak'); }
  catch (e) {
    try { await Promise.race([b.close(), new Promise((res) => setTimeout(res, 8000))]); } catch (x) {}
    return { name, qual: QUAL, error: String(e && e.stack || e).slice(0, 800), snaps, errors: errs, notFound: nf };
  }
}

async function startStory(p) {
  await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.player), null, { timeout: 180000 });
  return p.evaluate(async () => {
    const g = window.__atq.game;
    await g.start(0, { overlay: false });
    document.getElementById('title')?.classList.add('hidden');
    document.getElementById('stage')?.classList.remove('hidden');
    document.getElementById('hud')?.classList.remove('hidden');
    const Q = g.Q || {};
    return { ok: !!g.running, step: g.step, qual: Q.name, pr: g.pr, mem: g.memSnap && g.memSnap() };
  });
}

async function startSurvival(p) {
  await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.player), null, { timeout: 180000 });
  return p.evaluate(async () => {
    const g = window.__atq.game;
    const { STORY } = await import('/src/game/story.js');
    const sid = Object.keys(STORY).map(Number).find(i => STORY[i] && STORY[i].survival);
    await g.start(sid, { overlay: false });
    document.getElementById('title')?.classList.add('hidden');
    document.getElementById('stage')?.classList.remove('hidden');
    document.getElementById('hud')?.classList.remove('hidden');
    const Q = g.Q || {};
    return { ok: !!g.running && !!g.survival, step: g.step, survival: !!g.survival, qual: Q.name, pr: g.pr };
  });
}

async function startTown(p) {
  await p.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    document.getElementById('online')?.classList.add('hidden');
    const chars = await import('/src/mp/chars.js');
    chars.setActiveId(chars.KEEM_ID);
    const tw = await import('/src/mp/town/town.js');
    const look = chars.getPlayLook(chars.KEEM_ID);
    await tw.enterTown({ look: Object.assign({}, look, { name: 'Keem' }), solo: true, onExit: () => {} });
  });
  await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.cars && window.__mpTown.cars.length), null, { timeout: 180000 });
  await p.waitForTimeout(1500);
  return p.evaluate(() => {
    for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip') b.click();
    document.getElementById('online')?.classList.add('hidden');
    const T = window.__mpTown;
    const s = T.memSnap && T.memSnap();
    return { ok: !!(T && T.me), cars: (T.cars || []).length, mem: s };
  });
}

const reports = [];
console.log('SOAK start', { QUAL, SOAK_MS, TICK_MS, URL });
for (const [name, fn] of [['story', startStory], ['survival', startSurvival], ['town', startTown]]) {
  console.log('--- soak', name, '---');
  const r = await soakMode(name, fn);
  reports.push(r);
  const line = {
    name: r.name, ok: r.started && r.started.ok, qual: (r.started && r.started.qual) || r.qual,
    dGeo: r.dGeo, dTex: r.dTex, dProg: r.dProg, dHeapMb: r.dHeapMb,
    startHeapMb: r.startHeapMb, endHeapMb: r.endHeapMb, peakHeapMb: r.peakHeapMb,
    bouncedToTitle: r.bouncedToTitle, errors: (r.errors || []).length, error: r.error || null,
    snaps: (r.snaps || []).length,
  };
  console.log(JSON.stringify(line));
}

const out = { when: new Date().toISOString(), qual: QUAL, soakMs: SOAK_MS, reports };
const outFile = process.env.ATQ_SOAK_OUT || `${OUT}/117-soak.json`;
fs.writeFileSync(outFile, JSON.stringify(out, null, 2));
console.log('wrote', outFile);

const bad = reports.filter(r => r.error || r.bouncedToTitle || (r.errors && r.errors.length) || (r.dGeo != null && r.dGeo > 80) || (r.dTex != null && r.dTex > 40) || (r.dHeapMb != null && r.dHeapMb > 80));
if (bad.length) {
  console.log('SOAK FLAGS', bad.map(r => r.name + (r.error ? ' error' : '') + (r.bouncedToTitle ? ' title-bounce' : '') + ` dGeo=${r.dGeo} dTex=${r.dTex} dHeapMb=${r.dHeapMb}`).join('; '));
  process.exit(2);
}
console.log('SOAK CLEAN');
