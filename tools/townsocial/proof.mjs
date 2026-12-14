// Two-browser proof of Town Trade + Crews. Local BroadcastChannel only. Never signs in, never writes Supabase.
// Screenshots: trade window, accept states, finished trade, crew window. Viewport 844x390.
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:5199/';
const OUT = process.env.ATQ_OUT || '/opt/cursor/artifacts/town-social';
mkdirSync(OUT, { recursive: true });

const INIT = (name) => () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'auto', voices: false, music: 0, sfxVol: 0, voiceVol: 0, hudv2: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name, createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 500, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
  localStorage.removeItem('atq.tt.tip');
  localStorage.removeItem('atq.crew.tip');
  localStorage.removeItem('atq.tt.escrow');
  localStorage.removeItem('atq.tt.done');
};

const look = (name, base, top) => ({ v: 1, name, base, skin: { t: .3, u: .2 }, hair: { id: base === 'mp_m1' ? 'mohawk' : 'long', c: '#1a1a1a', c2: '#3a2a1a', hl: .3 }, worn: { top: { id: 'tee', c: top, c2: '#fff', p: 0 }, jacket: null, pants: { id: 'cargo', c: '#3a3a3a', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } });

async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) return;
    await page.waitForTimeout(200);
  }
}

const errs = [];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.route('**/*', route => {
  const u = route.request().url();
  if (!u.includes('supabase.co')) return route.continue();
  if (u.includes('/rpc/crew_week_board')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rows: [{ rank: 1, tag: 'QF', name: 'Quiet Falls', kills: 12, cash: 400, me: false }], week_start: '2026-12-08' }) });
  if (u.includes('/rpc/crew_week_add') || u.includes('/rpc/town_trade')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify('open') });
  return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
});
const A = await ctx.newPage();
const Bpage = await ctx.newPage();
await ctx.addInitScript(INIT('Ada'));
// B needs its own name. addInitScript already ran for the context; set B's name after goto via evaluate before enter.
for (const p of [A, Bpage]) {
  p.on('pageerror', e => errs.push('PAGE ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CON ' + m.text()); });
}
await A.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await Bpage.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(A); await dismiss(Bpage);
await Bpage.evaluate(() => { const p = JSON.parse(localStorage.getItem('atq.profile.v1')); p.name = 'Bea'; localStorage.setItem('atq.profile.v1', JSON.stringify(p)); });

const room = 'test-tt-' + Date.now().toString(36);
async function enter(page, lk) {
  await page.evaluate(async ({ lk, room }) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    await tw.enterTown({ look: lk, solo: false, local: true, room, onExit: () => {} });
  }, { lk, room });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
}
await enter(A, look('Ada', 'mp_m1', '#1e3a7a'));
await enter(Bpage, look('Bea', 'mp_f1', '#c45a4a'));

let peers = {};
for (let i = 0; i < 50; i++) {
  peers = { a: await A.evaluate(() => window.__mpTown.peers()), b: await Bpage.evaluate(() => window.__mpTown.peers()) };
  if (peers.a >= 1 && peers.b >= 1) break;
  await A.waitForTimeout(200);
}
console.log('peers', JSON.stringify(peers));
await A.evaluate(() => { const t = window.__mpTown; t.bag.items.medkit = 2; t.bag.items.cash = 800; t.setPos(0, 21.5); });
await Bpage.evaluate(() => { const t = window.__mpTown; t.bag.items.cash = 50; delete t.bag.items.medkit; t.setPos(1.2, 21.5); });

let near = 999;
for (let i = 0; i < 40; i++) {
  near = await A.evaluate(() => {
    const t = window.__mpTown; const id = [...t.net.peers.keys()][0]; const r = id && t.remotes.get(id); return r ? Math.hypot(r.x - t.me.x, r.z - t.me.z) : 999;
  });
  if (near < 3.2) break;
  await A.waitForTimeout(250);
}
console.log('near', near);

const shot = (page, name) => page.screenshot({ path: OUT + '/' + name, timeout: 60000 });
await A.locator('#hudr2 button', { hasText: 'Bag' }).click();
await A.waitForTimeout(300);
await shot(A, '01-bag-safe-trade.png');
await A.locator('button[data-tr="open"]').click();
await Bpage.waitForSelector('#ttAsk.on', { timeout: 8000 });
await shot(Bpage, '02-trade-ask.png');
await Bpage.locator('#ttAsk button.yes').click();
await A.waitForSelector('#ttWin.on', { timeout: 8000 });
await Bpage.waitForSelector('#ttWin.on', { timeout: 8000 });
await shot(A, '03-trade-window-tip.png');
const tip = A.locator('#ttWin button[data-k="tip"]');
if (await tip.count()) await tip.click();
const tipB = Bpage.locator('#ttWin button[data-k="tip"]');
if (await tipB.count()) await tipB.click();
await A.locator('#ttWin button[data-id="medkit"]').click();
await A.locator('#ttWin button[data-d="100"]').click();
await A.locator('#ttWin button[data-d="100"]').click();
await A.waitForTimeout(250);
await shot(A, '03-trade-window.png');
await shot(Bpage, '03b-trade-window-bea.png');
await A.locator('#ttWin button.yes').click();
await A.waitForTimeout(400);
await shot(A, '04-accept-waiting.png');
await shot(Bpage, '05-accept-other.png');
await Bpage.locator('#ttWin button.yes').click();
await A.waitForSelector('#ttWin .done', { timeout: 8000 });
await Bpage.waitForSelector('#ttWin .done', { timeout: 8000 });
await Promise.all([shot(Bpage, '06-trade-done-bea.png'), shot(A, '06-trade-done-ada.png')]);
const bags = {
  a: await A.evaluate(() => ({ med: window.__mpTown.bag.count('medkit'), cash: window.__mpTown.bag.count('cash') })),
  b: await Bpage.evaluate(() => ({ med: window.__mpTown.bag.count('medkit'), cash: window.__mpTown.bag.count('cash') })),
};
console.log('bags', JSON.stringify(bags));
await A.waitForTimeout(1800);
await A.locator('#hudr2 button', { hasText: 'Crew' }).click();
await A.waitForSelector('#crewWin.on', { timeout: 8000 });
await A.waitForTimeout(600);
await shot(A, '07-crew-window.png');
const crewText = await A.locator('#crewWin').innerText();
console.log('crew', crewText.replace(/\s+/g, ' ').slice(0, 240));
const bad = errs.filter(e => !/favicon|net::ERR|Failed to load resource/i.test(e));
console.log('consoleErrors', bad.length);
bad.slice(0, 20).forEach(e => console.log('ERR', e.slice(0, 300)));
const pass = bags.b.med === 1 && bags.b.cash === 250 && bags.a.med === 1 && bags.a.cash === 600 && bad.length === 0;
console.log(pass ? 'PROOF OK' : 'PROOF FAIL');
await b.close();
process.exit(pass ? 0 : 1);
