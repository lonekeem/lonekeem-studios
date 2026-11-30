import { chromium, devices } from 'playwright';
import { writeFileSync } from 'node:fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4400/';
const OUT = process.env.ATQ_OUT || '/workspace/atq-140-proof/load-and-switch.json';
const DEVICE = process.env.ATQ_DEVICE || 'iphone';
const QUAL = process.env.ATQ_QUAL || 'high';
const DEV = {
  iphone: { ...devices['iPhone 14'], viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  pixel7: { userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
};
const INIT = (qual) => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual, voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: true, hints: false }));
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
  localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq3.survBest', '3'); localStorage.setItem('atq3.survPlayed', '1');
};
function snapFn() {
  const g = window.__atq && window.__atq.game;
  if (!g) return { err: 'no game' };
  const mem = (typeof performance !== 'undefined' && performance.memory) || {};
  const zs = (g.world && g.world.zones) || {};
  const zoneKeys = Object.keys(zs).filter(k => zs[k] && zs[k].isObject3D);
  let unused = 0;
  for (const k of zoneKeys) {
    let geos = 0; zs[k].traverse(o => { if (o.geometry) geos++; });
    unused += geos;
  }
  return {
    t: Date.now(),
    step: g.step, ch: g.world && (g.stepData && null),
    survival: !!g.survival,
    storyCh: (window.__atq.story && window.__atq.story[g.step] && window.__atq.story[g.step].ch) || null,
    geo: g.renderer.info.memory.geometries,
    tex: g.renderer.info.memory.textures,
    prog: g.renderer.info.programs && g.renderer.info.programs.length,
    heap: mem.usedJSHeapSize || null,
    pr: g.renderer.getPixelRatio(),
    qual: g.Q && g.Q.name,
    shadowMap: g.Q && g.Q.shadowMap,
    maxZ: g.Q && g.Q.maxZ,
    zoneKeys,
    zoneGeos: unused,
  };
}

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await b.newContext(DEV[DEVICE] || DEV.iphone);
await ctx.addInitScript(INIT, QUAL);
const page = await ctx.newPage();
const peaks = [];
const url = URL + (URL.includes('?') ? '&' : '?') + 'nostudio=1&god&noprologue=1';
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i = 0; i < 50; i++) {
  const ok = await page.evaluate(() => {
    const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip'); if (skip) skip.click();
    const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
    for (const b of document.querySelectorAll('button')) { const t = (b.textContent || '').trim(); if (t === 'Skip for now' || t === 'Skip') b.click(); }
    const t = document.getElementById('title');
    return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
  }).catch(() => false);
  if (ok) break;
  await page.waitForTimeout(200);
}

const playAndWatch = async (label, fn) => {
  const local = [];
  const iv = setInterval(async () => {
    try {
      const s = await page.evaluate(snapFn);
      if (!s.err) { s.tag = label + '-tick'; local.push(s); }
    } catch (e) { /* ignore */ }
  }, 200);
  const t0 = Date.now();
  await fn();
  clearInterval(iv);
  const ready = await page.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.running), null, { timeout: 180000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(400);
  const boot = await page.evaluate(snapFn);
  boot.tag = label + '-ready';
  boot.loadMs = Date.now() - t0;
  const peakHeap = local.concat(boot).reduce((m, s) => Math.max(m, s.heap || 0), 0);
  const peakGeo = local.concat(boot).reduce((m, s) => Math.max(m, s.geo || 0), 0);
  const peakTex = local.concat(boot).reduce((m, s) => Math.max(m, s.tex || 0), 0);
  console.log(label, 'ready', ready, 'geo', boot.geo, 'tex', boot.tex, 'zones', boot.zoneKeys, 'zoneGeos', boot.zoneGeos, 'heapMB', boot.heap && (boot.heap/1048576).toFixed(1), 'peakHeapMB', (peakHeap/1048576).toFixed(1), 'peakGeo', peakGeo, 'peakTex', peakTex, 'pr', boot.pr, 'sm', boot.shadowMap, 'ms', boot.loadMs);
  return { ready, boot, peakHeap, peakGeo, peakTex, samples: local };
};

const surv = await playAndWatch('survival', async () => {
  await page.evaluate(async () => {
    const api = window.__atq;
    const step = (api.story || []).findIndex(s => s && s.survival);
    await api.play(step, { survPick: 'keem', overlay: true });
  });
});

const ch5 = await playAndWatch('ch5', async () => {
  await page.evaluate(async () => {
    const api = window.__atq;
    const step = (api.story || []).findIndex(s => s && s.ch === 5 && !s.survival);
    await api.play(step, { overlay: true });
  });
});

const surv2 = await playAndWatch('survival2', async () => {
  await page.evaluate(async () => {
    const api = window.__atq;
    const step = (api.story || []).findIndex(s => s && s.survival);
    await api.play(step, { survPick: 'keem', overlay: true });
  });
});

const out = { device: DEVICE, qual: QUAL, surv, ch5, surv2 };
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log('ch5 has zone 5?', !!(ch5.boot && ch5.boot.zoneKeys && ch5.boot.zoneKeys.includes('5')));
console.log('surv2 zones empty?', surv2.boot && (surv2.boot.zoneKeys || []).filter(k => !k.startsWith('_')));
await b.close();
