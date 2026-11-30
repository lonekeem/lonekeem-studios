import { chromium, devices } from 'playwright';
const URL = 'http://127.0.0.1:4186/';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
};
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i = 0; i < 40; i++) {
  const ok = await p.evaluate(() => {
    document.getElementById('gateSkip')?.click();
    document.getElementById('btnWarn')?.click();
    for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
    const t = document.getElementById('title');
    return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
  }).catch(() => false);
  if (ok) break;
  await p.waitForTimeout(250);
}
await p.evaluate(async () => {
  document.getElementById('title')?.classList.add('hidden');
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
  const tw = await import('/src/mp/town/town.js');
  await tw.enterTown({ look: L, solo: true, local: true, room: 'ft-' + Date.now(), onExit: () => {} });
});
await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
await p.waitForTimeout(2000);
const frames = await p.evaluate(async () => {
  const T = window.__mpTown;
  T.setPos(0, 0); T.setDay?.(0.45);
  const samples = [];
  await new Promise(r => {
    let n = 0, last = performance.now();
    const tick = (t) => {
      if (n > 0) samples.push(t - last);
      last = t; n++;
      if (n > 150) r(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const good = samples.filter(x => x > 0 && x < 200).sort((a,b)=>a-b);
  const pct = (p) => good[Math.min(good.length-1, Math.floor(good.length*p))];
  const st = T.stats ? T.stats() : {};
  return { n: good.length, dropped: samples.length-good.length, p50: pct(.5), p95: pct(.95), min: good[0], max: good[good.length-1], calls: st.calls, tris: st.tris, rawHead: samples.slice(0,8) };
});
console.log(JSON.stringify(frames, null, 2));
await b.close();
