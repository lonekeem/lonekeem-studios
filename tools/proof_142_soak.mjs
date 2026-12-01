import { chromium, devices } from 'playwright';
import { writeFileSync } from 'fs';
const URL = 'http://127.0.0.1:4420/';
const OUT = '/workspace/atq-142-proof';
const PATH = [
  { n: 'start', x: 480, z: 80, yaw: 0 },
  { n: 'mid-north', x: 480, z: 300, yaw: 0 },
  { n: 'farm', x: 480, z: 420, yaw: Math.PI / 2 },
  { n: 'east-loop', x: 700, z: 200, yaw: Math.PI },
  { n: 'gas', x: 650, z: 24, yaw: -Math.PI / 2 },
  { n: 'back', x: 480, z: 80, yaw: 0 },
];
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true }));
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
async function run(tag, device) {
  const ctx = await b.newContext({ ...device, serviceWorkers: 'block' });
  await ctx.addInitScript(INIT);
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
    await tw.enterTown({ look: L, solo: true, local: true, room: 'soak142-'+Date.now(), onExit: () => {} });
  });
  await hide(page);
  const rows = [];
  for (const s of PATH) {
    await page.evaluate((s) => {
      const T = window.__mpTown;
      T.setFp(false); if (T.setDriveFp) T.setDriveFp(false);
      let c = T.me.drv || T.cars().find(k => k.id === 'r3b') || T.cars()[0];
      c.x = s.x; c.z = s.z; c.ry = s.yaw; c.engine = true; c.fuel = Math.max(c.fuel, 0.5); c.sync();
      if (T.W.streamWilds) T.W.streamWilds(s.x, s.z, 220);
      T.setPos(s.x, s.z); T.me.ry = s.yaw; T.setLook(s.yaw, 0.06);
      if (T.me.drv !== c) try { T.enter(c); } catch (e) {}
      T.setDrive({ gas: 1 });
    }, s);
    await page.waitForTimeout(1600);
    const snap = await page.evaluate((s) => {
      const T = window.__mpTown;
      const mem = T.memSnap ? T.memSnap() : {};
      const settings = JSON.parse(localStorage.getItem('atq3.settings')||'{}');
      const q = (window.__atq && window.__atq.qualityOf && window.__atq.qualityOf()) || {};
      return { n: s.n, driveFp: T.getDriveFp && T.getDriveFp(), drv: !!(T.me.drv),
        geo: mem.geo, tex: mem.tex, heap: mem.heap, calls: mem.calls,
        qual: q.name || q.qual || settings.qual, persisted: settings.qual,
        built: (T.W.wilds||[]).filter(w=>w.built).map(w=>w.id) };
    }, s);
    rows.push(snap);
    console.log(tag, snap.n, 'geo', snap.geo, 'tex', snap.tex, 'heapMB', snap.heap && Math.round(snap.heap/1048576), 'qual', snap.qual, 'fp', snap.driveFp, 'built', (snap.built||[]).join(','));
  }
  try { await page.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
  await page.close(); await ctx.close();
  return { tag, errs, rows };
}
const out = {};
out['iphone-high'] = await run('iphone', { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
out['pixel-high'] = await run('pixel7', { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent });
writeFileSync(`${OUT}/soak.json`, JSON.stringify(out, null, 2));
await b.close();
console.log('SOAK DONE', Object.entries(out).map(([k,v]) => {
  const r=v.rows; const a=r[0], z=r[r.length-1];
  return `${k} geo ${a.geo}->${z.geo} tex ${a.tex}->${z.tex} heap ${Math.round((a.heap||0)/1048576)}->${Math.round((z.heap||0)/1048576)}MB qual ${z.qual} driveFp ${z.driveFp} errs ${v.errs.length}`;
}).join(' | '));
