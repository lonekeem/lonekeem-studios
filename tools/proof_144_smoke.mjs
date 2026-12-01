import { chromium, devices } from 'playwright';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4414/';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: true }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
};
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-features=ServiceWorker'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent, serviceWorkers: 'block' });
await ctx.addInitScript(INIT);
const page = await ctx.newPage();
const errs = [], notFounds = [];
page.on('pageerror', e => { errs.push(String(e.message || e)); console.log('PAGEERROR', e.message); });
page.on('console', m => { if (m.type() === 'error') console.log('CONSERR', m.text()); });
page.on('response', r => { if (r.status() === 404) notFounds.push(r.url()); });
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i = 0; i < 40; i++) {
  const ok = await page.evaluate(() => {
    document.getElementById('gateSkip')?.click();
    const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
    for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
    const t = document.getElementById('title');
    return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
  });
  if (ok) break; await page.waitForTimeout(200);
}
const boot = await page.evaluate(async () => {
  document.getElementById('title')?.classList.add('hidden');
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
  const tw = await import('/src/mp/town/town.js');
  await tw.enterTown({ look: L, solo: true, local: true, room: 'smoke144-' + Date.now(), onExit: () => {} });
  const T = window.__mpTown;
  return {
    ver: window.ATQ_VER,
    bounds: T && T.W && T.W.bounds,
    zones: (T.W.zones || []).map(z => z.id),
    wr: (T.W.wildRoads || []).length,
    waters: (T.W.waters || []).length,
    pumps: (T.W.pumps || []).length,
    pumpSt: [...new Set((T.W.pumps || []).map(p => p.station).filter(Boolean))],
    marks: (T.W.wildMarks || []).filter(m => m.kind === 'gas').map(m => m.label),
    hills: (T.W.hills || []).length,
    built: (T.W.wilds || []).filter(w => w.built).map(w => w.id),
  };
});
console.log('BOOT', JSON.stringify(boot, null, 2));
await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });

async function visit(name, x, z) {
  const row = await page.evaluate(({ x, z }) => {
    const T = window.__mpTown;
    T.setPos(x, z);
    if (T.W.streamWilds) T.W.streamWilds(x, z, 280);
    return {
      me: { x: +T.me.x.toFixed(1), y: +(T.me.y || 0).toFixed(2), z: +T.me.z.toFixed(1) },
      built: (T.W.wilds || []).filter(w => w.built).map(w => w.id),
      pumps: (T.W.pumps || []).length,
      pumpSt: [...new Set((T.W.pumps || []).map(p => p.station).filter(Boolean))],
      marks: (T.W.wildMarks || []).filter(m => m.label).map(m => m.label),
      nearPump: (T.W.pumps || []).some(p => Math.hypot(p.x - x, p.z - z) < 8),
    };
  }, { x, z });
  await page.waitForTimeout(800);
  console.log('VISIT', name, JSON.stringify(row));
  return row;
}

await visit('river-gas', 650, 14);
await visit('heron-dock', 1020, 24);
await visit('heron-bridge', 900, 24);
await visit('heron-gas', 1100, 40);
await visit('gull-dock', 0, 940);
await visit('otter-dock', -1000, 24);
await visit('cinder-ferry', 0, -960);
await visit('pine-gas', -580, 40);

const map = await page.evaluate(() => {
  const T = window.__mpTown;
  T.openMap();
  const el = document.getElementById('worldmap');
  const places = (T.places && T.places()) || [];
  const gas = (T.gasStations && T.gasStations()) || [];
  T.setWaypoint({ x: 1020, z: 24, name: 'Heron Dock' });
  const wp = T.getWaypoint && T.getWaypoint();
  return {
    open: !!(el && el.classList.contains('on')),
    places: places.map(p => p.name),
    gas: gas.map(g => g.name),
    wp: wp && { name: wp.name, dist: wp.dist && +wp.dist.toFixed(0), pts: wp.path && wp.path.length },
  };
});
console.log('MAP', JSON.stringify(map, null, 2));
console.log('ERRS', errs);
console.log('404s', notFounds);
try { await page.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
await b.close();
if (errs.length) process.exit(2);
if (!boot.bounds || boot.bounds.x < 1400) process.exit(3);
