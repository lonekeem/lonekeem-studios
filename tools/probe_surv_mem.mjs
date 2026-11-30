import { chromium, devices } from 'playwright';
import { writeFileSync } from 'node:fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4400/';
const OUT = process.env.ATQ_OUT || '/workspace/atq-139-proof/surv-mem-baseline.json';
const WAVES = +(process.env.ATQ_WAVES || 20);
const DEVICE = process.env.ATQ_DEVICE || 'iphone';
const QUAL = process.env.ATQ_QUAL || 'high';

const DEV = {
  iphone: { ...devices['iPhone 14'], viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  pixel7: { userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
};

const INIT = (qual) => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual, voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: true, hints: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
  localStorage.setItem('atq3.survBest', '3');
  localStorage.setItem('atq3.survPlayed', '1');
};

async function dismiss(page) {
  for (let i = 0; i < 50; i++) {
    const okTitle = await page.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) {
        const t = (b.textContent || '').trim();
        if (t === 'Skip for now' || t === 'Skip') b.click();
      }
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (okTitle) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

function snapFn() {
  const g = window.__atq && window.__atq.game;
  if (!g) return { err: 'no game' };
  const r = g.renderer;
  const info = r && r.info;
  const mem = (typeof performance !== 'undefined' && performance.memory) || {};
  let sceneGeos = 0, mats = 0, shadows = 0, meshes = 0;
  if (g.scene) g.scene.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh || o.isLine || o.isPoints || o.isSprite) meshes++;
    if (o.geometry) sceneGeos++;
    const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    mats += ms.length;
    if (o.castShadow) shadows++;
  });
  const Z = g.zombies || [];
  const zones = {};
  const zs = (g.world && g.world.zones) || {};
  for (const k of Object.keys(zs)) {
    const z = zs[k];
    if (!z || !z.isObject3D) continue;
    let geos = 0, sh = 0, vis = 0;
    z.traverse(o => {
      if (o.geometry) geos++;
      if (o.castShadow) sh++;
      if ((o.isMesh || o.isSkinnedMesh) && o.visible && o.parent && o.parent.visible !== false) vis++;
    });
    zones[k] = { geos, shadows: sh, visible: !!z.visible, children: z.children.length };
  }
  return {
    t: Date.now(),
    wave: g.stepData && g.stepData.wave,
    left: g.stepData && g.stepData.left,
    clear: !!(g.stepData && g.stepData.clear),
    live: Z.filter(z => !z.dead).length,
    dead: Z.filter(z => z.dead).length,
    totalZ: Z.length,
    geo: info && info.memory ? info.memory.geometries : null,
    tex: info && info.memory ? info.memory.textures : null,
    prog: info && info.programs ? info.programs.length : null,
    tris: info && info.render ? info.render.triangles : null,
    heap: mem.usedJSHeapSize || null,
    heapTotal: mem.totalJSHeapSize || null,
    sceneGeos, mats, shadows, meshes,
    pr: r && r.getPixelRatio && r.getPixelRatio(),
    qual: g.Q && g.Q.name,
    shadowMap: g.Q && g.Q.shadowMap,
    maxZ: g.Q && g.Q.maxZ,
    rain: g.Q && g.Q.rain,
    zones,
  };
}

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'],
});
const ctx = await b.newContext(DEV[DEVICE] || DEV.iphone);
await ctx.addInitScript(INIT, QUAL);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const url = URL + (URL.includes('?') ? '&' : '?') + 'nostudio=1&god&noprologue=1';
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
if (!await dismiss(page)) { console.log('FAIL no title'); await b.close(); process.exit(1); }
await page.evaluate(async () => {
  const api = window.__atq;
  const step = (api.story || []).findIndex(s => s && s.survival);
  await api.play(step, { survPick: 'keem', overlay: true });
});
if (!await page.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.running && window.__atq.game.survival && window.__atq.game.player), null, { timeout: 180000 }).then(() => true).catch(() => false)) {
  console.log('FAIL survival did not start'); await b.close(); process.exit(1);
}
await page.waitForTimeout(600);
const samples = [];
const push = async (tag) => {
  const s = await page.evaluate(snapFn);
  s.tag = tag;
  samples.push(s);
  const mb = s.heap != null ? (s.heap / 1048576).toFixed(1) + 'MB' : 'n/a';
  const zsum = s.zones ? Object.entries(s.zones).map(([k, v]) => k + (v.visible ? '*' : '') + ':' + v.geos).join(',') : '';
  console.log(tag, 'wave', s.wave, 'left', s.left, 'live', s.live, 'dead', s.dead, 'totalZ', s.totalZ, 'geo', s.geo, 'tex', s.tex, 'sceneGeos', s.sceneGeos, 'shadows', s.shadows, 'heap', mb, 'qual', s.qual, 'pr', s.pr);
  if (tag === 'boot') console.log('  zones', zsum);
};

await push('boot');

// Stay in day so wave sizes are predictable (5 + 3*wave)
await page.evaluate(() => {
  const g = window.__atq.game;
  g.god = true;
  g.dnNight = false;
  if (g.stepData) g.stepData.forceDay = true;
});

for (let w = 1; w <= WAVES; w++) {
  // Wait until this wave has started (left > 0 or wave === w with zombies)
  const began = await page.waitForFunction((want) => {
    const g = window.__atq.game, D = g.stepData || {};
    g.god = true;
    g.dnNight = false;
    if (D.wave < want && D.gap > 0) D.gap = 0.01;
    return D.wave >= want && (D.left > 0 || g.zombies.some(z => !z.dead) || (D.wave > want));
  }, w, { timeout: 20000 }).then(() => true).catch(() => false);
  if (!began) { console.log('FAIL wave', w, 'did not start'); break; }

  // Let the remainder spawn quickly, but do not zero left. Kill as they appear so the cap doesn't block later spawns.
  const spawned = await page.waitForFunction(() => {
    const g = window.__atq.game, D = g.stepData || {};
    D.sp = 0;
    g.dnNight = false;
    for (const z of g.zombies) {
      if (!z.dead) {
        try { g.killZ(z, { x: 0, y: 0, z: 1, clone() { return this; } }, { head: true }); } catch (e) { z.dead = true; z.deadT = 1; z.hp = 0; }
      }
    }
    return D.left <= 0 && g.alive().length === 0 && D.wave > 0;
  }, null, { timeout: 30000 }).then(() => true).catch(() => false);
  await push(spawned ? ('cleared-' + w) : ('timeout-' + w));

  // Age corpses past the 20s hold and step the 2.5s sink/fade so leftover memory is after dispose.
  await page.evaluate(() => {
    const g = window.__atq.game, D = g.stepData;
    if (D && D.gap > 0) D.gap = 0.05;
    for (const z of g.zombies) if (z.dead) z.deadT = 21;
    for (let i = 0; i < 60; i++) { try { g.trimCorpses(0.05); } catch (e) {} }
    try { (g.pickups || []).slice().forEach(p => { if (p && p.l && p.l.drop) g.killPickup(p); }); } catch (e) {}
    try { g.renderer.render(g.scene, g.camera); } catch (e) {}
    try { if (typeof gc === 'function') gc(); } catch (e) {}
  });
  await page.waitForTimeout(80);
  await push('afterfilter-' + w);
}

await push('end');
const first = samples.find(s => s.tag === 'boot') || samples[0];
const last = samples[samples.length - 1];
const cleared = samples.filter(s => String(s.tag).startsWith('cleared-'));
const after = samples.filter(s => String(s.tag).startsWith('afterfilter-'));
const summary = {
  device: DEVICE, qual: QUAL, waves: WAVES, errors: errors.slice(0, 8),
  boot: first, end: last,
  delta: first && last ? {
    geo: (last.geo ?? 0) - (first.geo ?? 0),
    tex: (last.tex ?? 0) - (first.tex ?? 0),
    heap: (last.heap ?? 0) - (first.heap ?? 0),
    sceneGeos: (last.sceneGeos ?? 0) - (first.sceneGeos ?? 0),
    totalZ: (last.totalZ ?? 0) - (first.totalZ ?? 0),
  } : null,
  cleared, after, samples,
};
writeFileSync(OUT, JSON.stringify(summary, null, 2));
console.log('SUMMARY delta', summary.delta);
console.log('per-wave geos after filter:', after.map(s => s.geo).join(' -> '));
console.log('per-wave tex after filter:', after.map(s => s.tex).join(' -> '));
console.log('per-wave totalZ after filter:', after.map(s => s.totalZ).join(' -> '));
console.log('per-wave heap MB after filter:', after.map(s => (s.heap / 1048576).toFixed(1)).join(' -> '));
await b.close();
process.exit(0);
