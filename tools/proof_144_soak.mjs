import { chromium, devices } from 'playwright';
import { writeFileSync, mkdirSync } from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4414/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-144-proof';
mkdirSync(OUT, { recursive: true });
const PATH = [
  { n: 'spawn', x: 8, z: 24 },
  { n: 'river-gas', x: 650, z: 14 },
  { n: 'heron-bridge', x: 900, z: 24 },
  { n: 'heron-dock', x: 1020, z: 24 },
  { n: 'heron-gas', x: 1100, z: 40 },
  { n: 'heron-light', x: 1260, z: 170 },
  { n: 'gull-bridge', x: 0, z: 840 },
  { n: 'gull-dock', x: 0, z: 940 },
  { n: 'gull-gas', x: 24, z: 980 },
  { n: 'beacon', x: 80, z: 1080 },
  { n: 'otter-bridge', x: -900, z: 24 },
  { n: 'otter-dock', x: -1000, z: 24 },
  { n: 'otter-gas', x: -1100, z: 40 },
  { n: 'fish-camp', x: -1180, z: 80 },
  { n: 'cinder-bridge', x: 0, z: -850 },
  { n: 'ferry', x: 0, z: -960 },
  { n: 'cinder-gas', x: 24, z: -1000 },
  { n: 'works', x: 80, z: -1080 },
  { n: 'pine-gas', x: -580, z: 40 },
  { n: 'south-gas', x: 40, z: -436 },
  { n: 'ridge-gas', x: 120, z: 436 },
  { n: 'quarry-gas', x: -460, z: -436 },
  { n: 'woods-gas', x: -480, z: 436 },
  { n: 'back-spawn', x: 8, z: 24 },
];
const INIT = (qual) => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual, voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
};
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-features=ServiceWorker'] });
async function hide(page) {
  await page.evaluate(() => {
    for (const id of ['title','warning','pages','load','loading']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display='none'; }
    }
    const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.zIndex='6'; }
    document.body.classList.add('mptown');
  });
}
async function run(tag, qual, device) {
  const ctx = await b.newContext({ ...device, serviceWorkers: 'block' });
  await ctx.addInitScript(INIT, qual);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e.message||e)));
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i=0;i<40;i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent||'').trim()==='Skip for now') b.click();
      const t=document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display!=='none');
    });
    if (ok) break; await page.waitForTimeout(200);
  }
  await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look: L, solo: true, local: true, room: 'soak144-'+Date.now(), onExit: () => {} });
  });
  await hide(page);
  const rows = [];
  for (const s of PATH) {
    await page.evaluate((s) => {
      const T = window.__mpTown;
      T.setPos(s.x, s.z);
      if (T.W.streamWilds) T.W.streamWilds(s.x, s.z, 220);
    }, s);
    await page.waitForTimeout(1600);
    const snap = await page.evaluate((s) => {
      const T = window.__mpTown;
      const mem = T.memSnap ? T.memSnap() : {};
      const q = (window.__atq && window.__atq.qualityOf && window.__atq.qualityOf()) || {};
      const settings = JSON.parse(localStorage.getItem('atq3.settings')||'{}');
      return {
        n: s.n, me: { x:+T.me.x.toFixed(1), y:+(T.me.y||0).toFixed(2), z:+T.me.z.toFixed(1) },
        geo: mem.geo, tex: mem.tex, prog: mem.prog, heap: mem.heap, heapTotal: mem.heapTotal,
        calls: mem.calls, tris: mem.tris,
        qual: q.qual || q.name || settings.qual, persisted: settings.qual,
        built: (T.W.wilds||[]).filter(w=>w.built).map(w=>w.id),
        pumps: (T.W.pumps||[]).length,
      };
    }, s);
    rows.push(snap);
    console.log(tag, qual, snap.n, 'geo', snap.geo, 'tex', snap.tex, 'heapMB', snap.heap && Math.round(snap.heap/1048576), 'qual', snap.qual, 'y', snap.me.y, 'built', (snap.built||[]).join(','));
  }
  try { await page.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
  await page.close(); await ctx.close();
  return { tag, qual, errs, rows };
}
const JOBS = {
  'iphone-high': () => run('iphone', 'high', { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent }),
  'iphone-med': () => run('iphone', 'med', { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent }),
  'pixel-high': () => run('pixel7', 'high', { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent }),
  'pixel-med': () => run('pixel7', 'med', { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent }),
};
const only = (process.env.ATQ_ONLY || '').split(',').filter(Boolean);
const out = {};
for (const k of Object.keys(JOBS)) {
  if (only.length && !only.includes(k)) continue;
  out[k] = await JOBS[k]();
}
writeFileSync(`${OUT}/soak.json`, JSON.stringify(out, null, 2));
await b.close();
console.log('SOAK DONE', Object.entries(out).map(([k,v]) => {
  const r=v.rows; const a=r[0], z=r[r.length-1];
  const geos = r.map(x=>x.geo).filter(x=>x!=null);
  const texs = r.map(x=>x.tex).filter(x=>x!=null);
  const heaps = r.map(x=>x.heap).filter(x=>x!=null);
  return `${k} geo ${a.geo}->${z.geo} (max ${Math.max(...geos)}) tex ${a.tex}->${z.tex} (max ${Math.max(...texs)}) heap ${Math.round((a.heap||0)/1048576)}->${Math.round((z.heap||0)/1048576)}MB (max ${Math.round(Math.max(...heaps)/1048576)}) qual ${z.qual} errs ${v.errs.length}`;
}).join(' | '));
