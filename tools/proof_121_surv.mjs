import { chromium, devices } from 'playwright';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4183/';
const OUT = '/workspace/atq-keem-proof';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
  localStorage.setItem('atq3.survBest', '3');
};
const fails = [];
const ok = (name, pass, extra) => { if (!pass) fails.push(name); console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : ''); };
async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const okTitle = await page.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (okTitle) return true;
    await page.waitForTimeout(250);
  }
  return false;
}
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(p);
await p.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook();
  L.keemCustom = true;
  L.hair = { id: 'messy', c: '#5a3a22', c2: '#3d2a1a', hl: .4 };
  L.acc.hat = null;
  L.worn.jacket = { id: 'zip', c: '#1f6b3a', c2: '#0d3a1c', p: 0 };
  L.worn.top = { id: 'longtee', c: '#2a4a8a', c2: '#fff', p: 0 };
  L.worn.pants = { id: 'jeans', c: '#1c1c22', c2: '#fff', p: 0 };
  Kc.saveKeemCustom(L);
});
await p.evaluate(() => { document.getElementById('btnSurvival')?.click(); });
await p.waitForTimeout(400);
const label = await p.evaluate(() => {
  const b = document.getElementById('btnSurvKeem');
  const small = b && b.querySelector('small');
  return { text: b && (b.childNodes[0] && b.childNodes[0].textContent), small: small && small.textContent, html: b && b.innerHTML };
});
ok('Survival picker keeps Play as Keem and says Your look', !!(label.html && label.html.includes('Play as Keem') && label.small === 'Your look'), label);
await p.evaluate(() => { document.getElementById('btnSurvKeem')?.click(); });
const started = await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.running && window.__atq.game.player && window.__atq.game.survival), null, { timeout: 180000 }).then(() => true).catch(() => false);
ok('Survival starts as Keem', started);
const worn = await p.evaluate(() => {
  const g = window.__atq.game;
  const P = g && g.player;
  const look = (P && P.look) || {};
  return {
    survWorn: !!g._survWorn,
    survPick: g.survPick,
    keemCustom: !!look.keemCustom,
    exclusive: look.exclusive,
    hair: look.hair && look.hair.id,
    jacket: look.worn && look.worn.jacket && look.worn.jacket.id,
    pants: look.worn && look.worn.pants && look.worn.pants.id,
    hat: look.acc && look.acc.hat && look.acc.hat.id,
  };
});
ok('Survival Play as Keem wears the saved custom look', worn.survWorn && worn.survPick === 'keem' && worn.keemCustom && worn.hair === 'messy' && worn.jacket === 'zip' && worn.pants === 'jeans' && !worn.hat, worn);
// photo hook is town-only; just take a gameplay frame
await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/121-iphone-survival-custom.png`, timeout: 120000 });
console.log(fails.length ? 'RESULT FAIL' : 'RESULT PASS');
await b.close();
process.exit(fails.length ? 1 : 0);
