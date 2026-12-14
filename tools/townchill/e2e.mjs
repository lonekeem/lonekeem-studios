// Street races + fishing + cooking proof. Two private clients (BroadcastChannel relay, Supabase blocked).
// usage: node tools/townchill/e2e.mjs [port]
// Needs the Vite dev server (the town is imported from /src). Never writes to production Supabase.
import fs from 'fs';
import { mkClients, boot, enter } from '../supply/lib.mjs';

const PORT = +(process.argv[2] || process.env.PORT || 5199);
const OUT = process.env.OUT || '/opt/cursor/artifacts/townchill/';
fs.mkdirSync(OUT, { recursive: true });
const W = 844, H = 390;
const log = (...a) => console.log('[townchill]', ...a);
const fails = [];
const fail = (m) => { fails.push(m); log('FAIL', m); };
const { pages: [A, B], close } = await mkClients(2, W, H);
const errs = [];
for (const [n, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', e => errs.push(n + ' page: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(n + ' console: ' + m.text().slice(0, 300)); });
}
const shot = async (p, name) => { await p.evaluate(() => { document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); }).catch(() => {}); await p.screenshot({ path: OUT + name + '.png' }); log('shot', name); };
const dismiss = async (p) => { const b = p.locator('[data-tc="tipok"]'); if (await b.count()) { await b.first().click().catch(() => {}); await p.waitForTimeout(200); } };

await Promise.all([boot(A, PORT), boot(B, PORT)]);
const room = 'test-chill-' + Date.now().toString(36);
await enter(A, room, 'QA Red', null);
await A.waitForFunction(() => window.__mpTown && window.__mpTown.CHILL, null, { timeout: 240000 });
log('A in town');

const prep = () => {
  const t = window.__mpTown;
  window.__atq = window.__atq || {};
  if (!window.__atq.save) window.__atq.save = { v: 3, cash: 0, cosmetics: [], rank: { xp: 0, paid: 1 }, ammo: {}, grenades: 0, meds: 0 };
  t.setDay && t.setDay(.42);
  try { for (const q of (t.Z && t.Z.zombies) || []) { q.hp = 0; q.dead = true; if (q.root) q.root.visible = false; } } catch (e) { /* z */ }
  window.__MP_DTCAP = .05;
  t.me.hp = 100; t.me.prot = 0; t.me.dead = 0;
  return true;
};
await A.evaluate(prep);

async function look(p, x, z, fx, fz, pitch = .22, dist = 16) {
  await p.evaluate(({ x, z, fx, fz, pitch, dist }) => {
    const t = window.__mpTown;
    if (t.me.drv) t.exitCar();
    t.setPos(fx, fz);
    const ry = Math.atan2(x - fx, z - fz);
    t.me.ry = ry;
    t.setCam && t.setCam(ry, pitch, dist);
    if (t.W && t.W.streamWilds) t.W.streamWilds(x, z, 220);
    if (t.W && t.W.buildWildZone) t.W.buildWildZone('river');
  }, { x, z, fx, fz, pitch, dist });
  await p.waitForTimeout(900);
}

// ---- placement: start arch, then the river camp ----
await look(A, -60, 24, -46, 22, .16, 16);
await shot(A, '01-race-arch');
await look(A, -60, 24, -74, 26, .2, 16);
await shot(A, '02-race-arch-west');
await look(A, 262, 52, 251, 58, .22, 16);
await shot(A, '03-river-camp');
await look(A, 264, 52, 252, 52, .12, 12);
await shot(A, '04-river-dock');

async function park(p, index, x, z) {
  return p.evaluate(({ index, x, z }) => {
    const t = window.__mpTown;
    if (t.me.drv) t.exitCar();
    const list = t.cars().filter(c => !c.heavy && !c.driver);
    const c = list[index] || list[0];
    if (!c) return null;
    c.x = x; c.z = z; c.v = 0; c.ry = -Math.PI / 2;
    if (c._T) { c._T.v = 0; c._T.head = c.ry; }
    try { c.sync && c.sync(); } catch (e) { /* sync */ }
    t.setPos(x + 1.5, z);
    t.enterCar(c);
    return { id: c.id, drv: !!t.me.drv };
  }, { index, x, z });
}

// ---- solo time trial (no peers yet, so quickStart goes straight to the countdown) ----
const parked = await park(A, 0, -52, 24);
log('solo park', JSON.stringify(parked));
if (!parked || !parked.drv) fail('could not enter a car for the time trial');
const peersBefore = await A.evaluate(() => window.__mpTown.peers());
if (peersBefore !== 0) fail('solo trial expected 0 peers, got ' + peersBefore);
const cash0 = await A.evaluate(() => window.__mpTown.bag.count('cash'));
await A.evaluate(() => window.__mpTown.CHILL.RC.quickStart());
await A.waitForTimeout(400);
await shot(A, '05-solo-tip');
await dismiss(A);
const sawCount = await A.waitForFunction(() => {
  const el = document.querySelector('.tcCount');
  const txt = el && el.style.display !== 'none' ? el.textContent : '';
  return txt === '3' || txt === '2' || txt === '1' || txt === 'GO!';
}, null, { timeout: 15000 }).then(() => true).catch(() => false);
if (!sawCount) fail('solo countdown never showed');
await shot(A, '06-solo-countdown');
await A.evaluate(() => { const R = window.__mpTown.CHILL.RC.R; if (R.mode === 'count') R.count = .5; });
await A.waitForFunction(() => window.__mpTown.CHILL.RC.R.mode === 'race', null, { timeout: 20000 }).catch(() => fail('solo race did not start'));
await A.evaluate(() => {
  const t = window.__mpTown, c = t.me.drv;
  if (c) { c.x = -88; c.z = 24; c.v = 0; if (c._T) c._T.v = 0; try { c.sync && c.sync(); } catch (e) {} t.me.x = c.x; t.me.z = c.z; }
  t.setCam && t.setCam(-Math.PI / 2, .22, 12);
});
await A.waitForTimeout(600);
await shot(A, '07-solo-gate');
async function finishCourse(page, tag) {
  for (let i = 0; i < 50; i++) {
    const st = await page.evaluate(() => {
      const t = window.__mpTown, R = t.CHILL.RC.R, c = t.me.drv;
      if (R.mode === 'done') return { mode: 'done', cp: R.cp };
      if (R.mode !== 'race' || !c || !R.route) return { mode: R.mode, cp: R.cp };
      const p = R.route.pts[Math.min(R.cp, R.route.pts.length - 1)];
      c.x = p[0]; c.z = p[1]; c.v = 0; if (c._T) c._T.v = 0; try { c.sync && c.sync(); } catch (e) {}
      t.me.x = c.x; t.me.z = c.z;
      return { mode: R.mode, cp: R.cp, n: R.route.pts.length };
    });
    if (st.mode === 'done') { log(tag, 'finished', JSON.stringify(st)); return st; }
    if (i % 4 === 0) log(tag, 'cp', JSON.stringify(st));
    await page.waitForTimeout(100);
  }
  return page.evaluate(() => { const R = window.__mpTown.CHILL.RC.R; return { mode: R.mode, cp: R.cp }; });
}
await finishCourse(A, 'solo');
const solo = await A.evaluate(() => {
  const R = window.__mpTown.CHILL.RC.R;
  const panel = document.querySelector('[data-tc="results"]');
  return { mode: R.mode, solo: R.solo, cash: window.__mpTown.bag.count('cash'), text: panel ? panel.innerText : '', prize: R.res && R.res.prize, xp: R.res && R.res.xp };
});
log('solo result', JSON.stringify(solo));
await shot(A, '08-solo-results');
if (solo.mode !== 'done' || !solo.solo) fail('solo time trial did not finish (mode ' + solo.mode + ')');
if (!(solo.prize >= 50) || !(solo.cash >= cash0 + 50)) fail('solo prize missing (prize ' + solo.prize + ' cash ' + solo.cash + ')');
if (!/XP/.test(solo.text) || !/Tactical Cap/.test(solo.text)) fail('solo results missing XP or cosmetic: ' + (solo.text || '').slice(0, 180));

// ---- two-player lobby ----
await enter(B, room, 'QA Blue', null);
await B.waitForFunction(() => window.__mpTown && window.__mpTown.CHILL, null, { timeout: 240000 });
await B.evaluate(prep);
for (let i = 0; i < 40; i++) {
  const n = await A.evaluate(() => window.__mpTown.peers());
  if (n >= 1) break;
  if (i === 39) fail('peers never met');
  await A.waitForTimeout(500);
}
log('peers', await A.evaluate(() => window.__mpTown.peers()));
await A.evaluate(() => { const p = document.querySelector('[data-tc="results"]'); if (p) p.remove(); });
const pa = await park(A, 0, -52, 24);
const pb = await park(B, 1, -52, 27);
log('lobby park', JSON.stringify(pa), JSON.stringify(pb));
if (!pa || !pa.drv || !pb || !pb.drv) fail('both racers need a car');
await A.evaluate(() => window.__mpTown.CHILL.RC.quickStart());
await B.waitForFunction(() => window.__mpTown.CHILL.RC.lobbies.size > 0, null, { timeout: 8000 }).catch(() => fail('B never saw the lobby'));
await B.evaluate(() => {
  const t = window.__mpTown;
  const L = [...t.CHILL.RC.lobbies.values()][0];
  if (L) t.CHILL.RC.join(L);
});
await A.waitForFunction(() => { const L = window.__mpTown.CHILL.RC.myLob(); return L && L.joined && L.joined.size >= 2; }, null, { timeout: 8000 }).catch(() => {});
const lobby = await A.evaluate(() => {
  const L = window.__mpTown.CHILL.RC.myLob();
  const hud = document.querySelector('.tcHud');
  return { n: L ? L.joined.size : 0, hud: hud ? hud.innerText : '', mode: window.__mpTown.CHILL.RC.R.mode };
});
log('lobby', JSON.stringify(lobby));
await shot(A, '09-lobby');
if (lobby.n < 2) fail('lobby did not reach 2 racers (' + lobby.n + ')');
await A.evaluate(() => { const L = window.__mpTown.CHILL.RC.myLob(); if (L) L.until = performance.now() + 700; });
const sawGo = await A.waitForFunction(() => {
  const el = document.querySelector('.tcCount');
  return el && el.style.display !== 'none' && (el.textContent === '3' || el.textContent === 'GO!');
}, null, { timeout: 12000 }).then(() => true).catch(() => false);
if (!sawGo) fail('multi countdown never showed');
await shot(A, '10-multi-countdown');
await dismiss(A); await dismiss(B);
const bothRacing = await Promise.all([A, B].map(p => p.evaluate(() => { const m = window.__mpTown.CHILL.RC.R.mode; return m === 'count' || m === 'race' || m === 'lobby'; })));
log('both in race flow', JSON.stringify(bothRacing));
await A.evaluate(() => { const R = window.__mpTown.CHILL.RC.R; if (R.mode === 'count') R.count = .5; });
await A.waitForFunction(() => window.__mpTown.CHILL.RC.R.mode === 'race', null, { timeout: 20000 }).catch(() => fail('multi race did not start'));
const bMode = await B.evaluate(() => window.__mpTown.CHILL.RC.R.mode);
log('B mode at go', bMode);
if (bMode !== 'race' && bMode !== 'count' && bMode !== 'done') fail('guest never left the lobby (mode ' + bMode + ')');
await A.evaluate(() => {
  const t = window.__mpTown, c = t.me.drv;
  if (c) { c.x = -88; c.z = 24; c.v = 0; try { c.sync && c.sync(); } catch (e) {} t.me.x = c.x; t.me.z = c.z; }
  t.setCam && t.setCam(-Math.PI / 2, .2, 12);
});
await A.waitForTimeout(500);
await shot(A, '11-multi-gate');
const cashBeforeWin = await A.evaluate(() => window.__mpTown.bag.count('cash'));
await finishCourse(A, 'multi');
const multi = await A.evaluate(() => {
  const R = window.__mpTown.CHILL.RC.R;
  const panel = document.querySelector('[data-tc="results"]');
  return { mode: R.mode, solo: R.solo, place: R.res && R.res.place, prize: R.res && R.res.prize, cash: window.__mpTown.bag.count('cash'), text: panel ? panel.innerText : '' };
});
log('multi result', JSON.stringify(multi));
await shot(A, '12-multi-results');
if (multi.solo) fail('two-player race ran as a solo trial');
if (multi.place !== 1 || !(multi.prize >= 300)) fail('winner prize missing (place ' + multi.place + ' prize ' + multi.prize + ')');
if (!(multi.cash >= cashBeforeWin + 300)) fail('winner cash did not increase by the prize');

// ---- fishing: cast, then one CATCH tap ----
await A.evaluate(() => { const t = window.__mpTown; if (t.me.drv) t.exitCar(); const s = t.CHILL.FS.SPOTS[0]; t.setPos(s.x, s.z); const ry = Math.atan2(s.wx - s.x, s.wz - s.z); t.me.ry = ry; t.setCam && t.setCam(ry, .35, 7); if (t.W && t.W.streamWilds) t.W.streamWilds(s.x, s.z, 220); if (t.W.buildWildZone) t.W.buildWildZone('river'); });
await A.waitForTimeout(700);
const fished = await A.evaluate(() => { const a = window.__mpTown.gather().find(x => x.tc === 'fish'); if (a) a.run(); return !!a; });
if (!fished) fail('no Fish action at the dock');
await A.waitForTimeout(300);
await shot(A, '13-fish-tip');
await dismiss(A);
await A.locator('[data-tc="ftap"]').click();
await A.waitForTimeout(250);
await shot(A, '14-fish-cast');
await A.evaluate(() => { const F = window.__mpTown.CHILL.FS.F; if (F && (F.st === 'cast' || F.st === 'wait')) F.wait = 0.2; });
const bite = await A.waitForFunction(() => { const b = document.querySelector('[data-tc="ftap"]'); return b && /CATCH/.test(b.textContent || ''); }, null, { timeout: 8000 }).then(() => true).catch(() => false);
if (!bite) fail('the CATCH button never appeared');
await A.locator('[data-tc="ftap"]').click({ force: true, timeout: 3000 });
await A.waitForTimeout(350);
await shot(A, '15-fish-catch');
const caught = await A.evaluate(() => {
  const t = window.__mpTown;
  const fish = Object.keys(t.bag.items).filter(id => id.startsWith('fish_') && t.bag.count(id) > 0);
  const card = document.querySelector('.tcFish .msg');
  return { fish, msg: card ? card.innerText : '', st: t.CHILL.FS.F.st };
});
log('catch', JSON.stringify(caught));
if (!caught.fish.length) fail('cast/catch did not put a fish in the bag');

// ---- sell that fish ----
const cashSell0 = await A.evaluate(() => window.__mpTown.bag.count('cash'));
await A.evaluate(() => { const t = window.__mpTown; t.CHILL.FS.stopFishing(true); const s = t.CHILL.FS.STAND; t.setPos(s.x - 1.6, s.z); });
await A.waitForTimeout(300);
const soldOpen = await A.evaluate(() => { const a = window.__mpTown.gather().find(x => x.tc === 'sell'); if (a) a.run(); return !!a; });
if (!soldOpen) fail('no Sell action at the stand');
await A.waitForTimeout(200);
await shot(A, '17-sell-stand');
const sellBtn = A.locator('[data-tc^="sell-fish_"]').first();
if (await sellBtn.count()) await sellBtn.click();
else fail('sell button missing');
await A.waitForTimeout(300);
const sold = await A.evaluate(() => ({ cash: window.__mpTown.bag.count('cash'), fish: Object.keys(window.__mpTown.bag.items).filter(id => id.startsWith('fish_') && window.__mpTown.bag.count(id) > 0) }));
log('sold', JSON.stringify(sold), 'from', cashSell0);
if (!(sold.cash > cashSell0)) fail('selling a fish did not pay cash');

// ---- cook fish tacos and take the Tough buff ----
await A.evaluate(() => {
  const t = window.__mpTown;
  t.CHILL.FS.closePanel();
  t.bag.give('fish_bass', 2); t.bag.give('food', 1);
  const g = t.CHILL.FS.GRILL;
  t.setPos(g.x - 1.4, g.z);
});
await A.waitForTimeout(250);
const cookedOpen = await A.evaluate(() => { const a = window.__mpTown.gather().find(x => x.tc === 'cook' && !x.alt); if (a) a.run(); return !!a; });
if (!cookedOpen) fail('no Cook action at the grill');
await dismiss(A);
await shot(A, '18-cook-menu');
await A.evaluate(() => { const b = document.querySelector('[data-tc="cook-meal_tacos"]'); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); } });
await A.waitForFunction(() => { const c = window.__mpTown.CHILL.FS.cook; return !!(c && c.meal) || !!document.querySelector('[data-tc="cooked"]'); }, null, { timeout: 4000 }).catch(() => {});
await A.evaluate(() => { const c = window.__mpTown.CHILL.FS.cook; if (c && c.meal) c.t = c.meal.cook - .05; });
await A.waitForFunction(() => !!document.querySelector('[data-tc="cooked"]'), null, { timeout: 8000 }).catch(() => fail('cooked meal card did not show'));
await shot(A, '19-cooked');
const cookedTxt = await A.evaluate(() => { const p = document.querySelector('[data-tc="cooked"]'); return p ? p.innerText : ''; });
if (!/Tough/.test(cookedTxt) || !/XP/.test(cookedTxt)) fail('cook results missing the buff or XP: ' + cookedTxt.slice(0, 180));
await A.evaluate(() => {
  const t = window.__mpTown;
  t.CHILL.FS.closePanel();
  t.me.hp = 60; t.me.prot = 0;
  for (const id of Object.keys(t.bag.items)) if (id.startsWith('fish_') || id === 'food' || id === 'water') t.bag.remove(id, t.bag.count(id));
  t.togglePanel('bag');
});
await A.waitForTimeout(200);
const ateClick = await A.evaluate(() => {
  const row = [...document.querySelectorAll('#mpt .panel .row, #mpt .rows .row')].find(r => /Fish tacos/.test(r.textContent || ''));
  const b = row && [...row.querySelectorAll('button')].find(x => x.textContent === 'Eat');
  if (b) b.click();
  return !!b;
});
await A.waitForFunction(() => window.__mpTown.CHILL.dmgMul() === .75 && !!document.querySelector('[data-buff="tough"]'), null, { timeout: 4000 }).catch(() => {});
const ate = await A.evaluate(() => ({ ate: true, mul: window.__mpTown.CHILL.dmgMul(), buff: !!document.querySelector('[data-buff="tough"]'), hp: window.__mpTown.me.hp }));
ate.ate = ateClick;
log('ate', JSON.stringify(ate));
await shot(A, '20-buff');
if (!ate.ate || ate.mul !== .75 || !ate.buff) fail('fish tacos did not apply the Tough buff ' + JSON.stringify(ate));

// ---- fish survive a leave and a rejoin ----
await A.evaluate(() => { window.__mpTown.bag.give('fish_trout', 2); window.__mpTown.CHILL.FS.closePanel(); });
const saved = await A.evaluate(() => { try { return JSON.parse(localStorage.getItem('atq.town.chillBag') || 'null'); } catch (e) { return null; } });
log('saved bag', JSON.stringify(saved));
if (!saved || saved.fish_trout !== 2) fail('fish were not saved for the next session');
await A.evaluate(() => window.__mpTown.exit());
await A.waitForFunction(() => !window.__mpTown, null, { timeout: 60000 }).catch(() => {});
await enter(A, room + '-b', 'QA Red', null);
await A.waitForFunction(() => window.__mpTown && window.__mpTown.CHILL, null, { timeout: 240000 });
const kept = await A.evaluate(() => window.__mpTown.bag.count('fish_trout'));
log('kept trout', kept);
if (kept !== 2) fail('fish did not come back after re-entering town (' + kept + ')');

const bad = errs.filter(e => !/favicon|net::ERR_ABORTED|Failed to load resource|texSubImage2D|WebGLState/i.test(e));
if (bad.length) { log('console errors', JSON.stringify(bad.slice(0, 12))); fail(bad.length + ' console/page error(s), first: ' + bad[0]); }
fs.writeFileSync(OUT + 'result.json', JSON.stringify({ fails, solo, multi, caught, sold, ate, kept, errs: bad.slice(0, 20) }, null, 1));
await close();
if (fails.length) { log('FAILED', fails.length); process.exit(1); }
log('ALL OK');
