// v1.9.137: measure JS heap + framebuffer budget at Low/Med/High on phone viewports.
import { chromium } from 'playwright';
import fs from 'fs';

const URL = (process.env.ATQ_URL || 'http://127.0.0.1:4199/').replace(/\/?$/, '/');
const OUT = process.env.ATQ_PROOF || '/workspace/atq-137-proof';
fs.mkdirSync(OUT, { recursive: true });

const devices = [
  { label: 'iphone', viewport: { width: 852, height: 393 }, dpr: 3 },
  { label: 'pixel7', viewport: { width: 915, height: 412 }, dpr: 2.625 },
];
const tiers = ['low', 'med', 'high'];

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--no-sandbox',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

const rows = [];

for (const dev of devices) {
  for (const qual of tiers) {
    const ctx = await browser.newContext({
      viewport: dev.viewport,
      deviceScaleFactor: dev.dpr,
      isMobile: true,
      hasTouch: true,
    });
    await ctx.addInitScript((qual) => {
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() }));
      localStorage.setItem('atq_prologue_seen', '1');
      localStorage.setItem('atq.tut.seen', '1');
      const s = { qual, music: 0, sfxVol: 0, voiceVol: 0, voices: false, hints: false };
      localStorage.setItem('atq3.settings', JSON.stringify(s));
    }, qual);
    const page = await ctx.newPage();
    const q = `${URL}?nostudio=1&noprologue=1&step=0&god&q=${qual}`;
    await page.goto(q, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, { timeout: 180000 });
    await page.waitForTimeout(1500);
    const snap = await page.evaluate(() => {
      const g = window.__atq.game;
      const Q = g && g.Q;
      const r = g && g.renderer;
      const el = r && r.domElement;
      const mem = (performance && performance.memory) || {};
      const cssW = innerWidth, cssH = innerHeight;
      const pr = (Q && Q._pr) || (r && r.getPixelRatio && r.getPixelRatio()) || 1;
      const bw = Math.round(cssW * pr), bh = Math.round(cssH * pr);
      return {
        qual: (Q && Q.name) || null,
        pr,
        shadowMap: Q && Q.shadowMap,
        samples: Q && Q.samples,
        post: !!(Q && Q.post),
        ao: !!(Q && Q.ao),
        trees: Q && Q.trees,
        grass: Q && Q.grass,
        cssW, cssH,
        backingW: bw, backingH: bh,
        backingPx: bw * bh,
        estFbMB: +(bw * bh * 4 * 3 / 1048576).toFixed(2), // color+depth+one extra
        usedJSHeapMB: mem.usedJSHeapSize != null ? +(mem.usedJSHeapSize / 1048576).toFixed(2) : null,
        totalJSHeapMB: mem.totalJSHeapSize != null ? +(mem.totalJSHeapSize / 1048576).toFixed(2) : null,
        jsHeapLimitMB: mem.jsHeapSizeLimit != null ? +(mem.jsHeapSizeLimit / 1048576).toFixed(2) : null,
      };
    });
    const row = { device: dev.label, requested: qual, ...snap };
    rows.push(row);
    console.log(JSON.stringify(row));
    await ctx.close();
  }
}

await browser.close();
fs.writeFileSync(`${OUT}/heap-after.json`, JSON.stringify(rows, null, 2));
console.log('WROTE', `${OUT}/heap-after.json`);
