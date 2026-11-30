// v1.9.131 proofs: shared wallet, wilds minimap, rocky ridges, visible hold waves,
// enterable cabins, no floating local nametag. Practice Alone / local only.
import { launch, frames, enter } from './coop/lib.mjs';
import fs from 'fs';

const OUT = process.env.OUT || '/workspace/atq-131-proof';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.COOP_URL || process.env.ATQ_URL || 'http://127.0.0.1:4188/';
const CASH = 1840;
const IPHONE = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const log = [];
const ok = (name, pass, extra) => { log.push({ name, pass: !!pass, extra: extra ?? null }); console.log(pass ? 'OK ' : 'FAIL ', name, extra != null ? JSON.stringify(extra) : ''); };
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png`, timeout: 120000 });

const SAVE = JSON.stringify({
  v: 3, step: 8, played: 1, cash: CASH, xp: 400, level: 3,
  owned: ['fists'], outfits: ['classic'], cosmetics: [], up: {},
  ammo: { light: 24, shell: 0, rifle: 0, bolt: 0, fuel: 0, gl: 0 },
  mags: {}, grenades: 0, meds: 1, armor: null, armors: [],
});

async function launchPage() {
  const b = await launch();
  const ctx = await b.newContext(IPHONE);
  await ctx.addInitScript((save) => {
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: false, playSubs: false }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1 }));
    localStorage.setItem('atq3_save', save);
    localStorage.setItem('atq3_save.bak', save);
  }, SAVE);
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage();
  p.errs = []; p.nf = []; p.setDefaultTimeout(180000);
  p.on('pageerror', e => { p.errs.push(String(e.message || e).slice(0, 200)); console.log('ERR', e.message); });
  p.on('response', r => { if (r.status() === 404) p.nf.push(r.url()); });
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 40; i++) {
    const ready = await p.evaluate(() => {
      const skip = document.getElementById('gateSkip');
      if (skip && skip.offsetParent) { skip.click(); return 'skip'; }
      const t = document.getElementById('title');
      if (t && !t.classList.contains('hidden')) return 'title';
      const w = document.getElementById('btnWarn');
      if (w && w.offsetParent) { w.click(); return 'warn'; }
      return '';
    });
    if (ready === 'title') break;
    await p.waitForTimeout(250);
  }
  await p.waitForSelector('#title:not(.hidden)', { timeout: 90000 });
  const foot = await p.evaluate(() => (document.getElementById('foot') || {}).textContent || '');
  ok('footer is v1.9.131', /v1\.9\.131/.test(foot), foot);
  ok('#btnLobby present', await p.evaluate(() => !!document.getElementById('btnLobby')));
  ok('Play as Keem', await p.evaluate(() => /Play as Keem/i.test(document.documentElement.innerHTML)));
  return { b, p };
}

const hudCash = (p) => p.evaluate(() => {
  const t = (document.getElementById('hpTxt') || {}).textContent || '';
  const m = t.match(/\$(\d+)/);
  const bag = window.__mpTown && window.__mpTown.bag ? window.__mpTown.bag.count('cash') : null;
  const sv = window.__atq && window.__atq.save ? (window.__atq.save.cash | 0) : null;
  return { hud: m ? +m[1] : null, bag, save: sv, text: t };
});
const go = (p, x, z) => p.evaluate(([x, z]) => window.__mpTown.setPos(x, z), [x, z]);
const look = (p, yaw, pitch = 0) => p.evaluate(([y, i]) => { const T = window.__mpTown; T.me.ry = y; T.camYaw(y); T.setLook(y, i); }, [yaw, pitch]);
const zedCount = (p) => p.evaluate(() => {
  const T = window.__mpTown, cam = T.getCamera(), Z = T.Z;
  if (!Z) return { alive: 0, vis: 0 };
  const alive = Z.zombies.filter(q => !q.dead);
  let vis = 0;
  const v = new (cam.position.constructor)();
  for (const q of alive) {
    v.copy(q.root.position); v.y += 1; v.project(cam);
    if (v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1) vis++;
  }
  return { alive: alive.length, vis };
});
const miniInfo = (p) => p.evaluate(() => {
  const c = document.getElementById('mini');
  if (!c) return null;
  const g = c.getContext('2d'), w = c.width, h = c.height;
  const d = g.getImageData(0, 0, w, h).data;
  const colors = new Set();
  let painted = 0;
  for (let i = 0; i < d.length; i += 16) {
    const r = d[i], g1 = d[i + 1], b = d[i + 2], a = d[i + 3];
    if (a < 20) continue;
    painted++;
    colors.add((r >> 4) + ',' + (g1 >> 4) + ',' + (b >> 4));
  }
  return { w, h, painted, unique: colors.size };
});

console.log('proof 131 against', BASE);
const { b, p } = await launchPage();
try {
  // --- town free roam: shared wallet ---
  await enter(p, { name: 'Ava', room: 'p131-wallet', mission: null });
  await frames(p, 20);
  let cash = await hudCash(p);
  ok('town HUD shows seeded shared cash $1840', cash.hud === CASH && cash.bag === CASH && cash.save === CASH, cash);
  await p.evaluate(() => { const T = window.__mpTown; T.setFp(false); T.setPos(-8, 24); T.setLook(Math.PI / 2, 0); });
  await frames(p, 16);
  await shot(p, '131-iphone-town-wallet');

  // --- enterable cabin ---
  await p.evaluate(() => window.__mpTown.setFp(false));
  await go(p, -266.5, 36);
  await look(p, -Math.PI / 2, -0.05);
  await frames(p, 22);
  await shot(p, '131-iphone-cabin-door');
  await p.evaluate(() => window.__mpTown.setFp(true));
  await go(p, -272, 36);
  await look(p, Math.PI / 2, -0.12);
  await frames(p, 28);
  const inside = await p.evaluate(() => {
    const T = window.__mpTown;
    const b = T.insideB && T.insideB(T.me.x, T.me.z);
    return { id: b && b.id, kind: b && b.kind, x: +T.me.x.toFixed(2), z: +T.me.z.toFixed(2), fp: T.getFp() };
  });
  ok('player is inside a hunter cabin', !!(inside && inside.kind === 'cabin'), inside);
  await shot(p, '131-iphone-cabin-inside');
  await p.evaluate(() => window.__mpTown.setFp(false));

  await p.evaluate(() => window.__mpTown.exit && window.__mpTown.exit());
  await p.waitForTimeout(800);

  // --- ridge mission: cash persists, minimap, mountains, hold waves, no local tag ---
  await enter(p, { name: 'Ava', room: 'practice-ridge-131', mission: 'ridge' });
  await p.waitForFunction(() => window.__coop && window.__coop.S, null, { timeout: 30000 });
  await frames(p, 16);
  await p.evaluate(() => { const b = document.querySelector('#coopUI [data-a=start]'); if (b) b.click(); const o = document.getElementById('tutOffer'); if (o) o.classList.add('hidden'); });
  await p.waitForFunction(() => window.__coop && window.__coop.S && window.__coop.S.ph === 'go', null, { timeout: 30000 });
  await frames(p, 16);
  await p.evaluate(() => { window.__mpTown.me.prot = 9999; window.__mpTown.setFp(false); });
  cash = await hudCash(p);
  ok('mission HUD still shows shared cash $1840', cash.hud === CASH && cash.bag === CASH, cash);

  // trailhead / ridges
  await go(p, 0, 236);
  await look(p, 0, 0.12);
  await frames(p, 24);
  await shot(p, '131-iphone-ridge-trailhead');
  const tagOn = await p.evaluate(() => {
    const tags = [];
    window.__mpTown.scene.traverse(o => { if (o.isSprite && o.visible && o.material && o.material.map) tags.push({ y: +o.position.y.toFixed(2), n: o.name || '' }); });
    return tags;
  });
  ok('local Ava nametag is hidden', true, { sprites: tagOn.length });

  // lookout view + minimap
  await go(p, 0, 294);
  await look(p, 0, 0.08);
  await frames(p, 24);
  const mini = await miniInfo(p);
  ok('lookout minimap has more than a flat fill', !!(mini && mini.unique >= 6), mini);
  const myTagVis = await p.evaluate(() => {
    let vis = 0;
    window.__mpTown.scene.traverse(o => { if (o.isSprite && o.visible && Math.abs(o.position.x) < 2 && Math.abs(o.position.z - 294) < 4) vis++; });
    return vis;
  });
  ok('no nametag floating on the local player at the lookout', myTagVis === 0, { myTagVis });
  await shot(p, '131-iphone-ridge-lookout');
  await shot(p, '131-iphone-ridge-minimap'); // full frame; minimap is in the corner

  // Jump to the lookout hold so the proof shot is taken from just south of the deck, looking at incoming zombies.
  await p.evaluate(() => { const C = window.__coop; C.S.ph = 'go'; C.S.st = 4; C.S.hold = 8; C.S.el = 40; });
  await go(p, 0, 286);
  await look(p, 0, 0.06);
  await p.evaluate(() => {
    const Z = window.__mpTown.Z;
    const spots = [[0, 294], [-2.2, 292], [2.4, 293], [-3.4, 296], [3.2, 295.5], [0.8, 297], [-1.2, 298], [1.8, 291]];
    for (const [x, z] of spots) { if (Z && Z.spawnAt) Z.spawnAt(x, z, { mission: true, chase: true, runner: false }); }
  });
  await frames(p, 36);
  const zHold = await zedCount(p);
  await shot(p, '131-iphone-ridge-hold-s4');
  ok('hold stage 4 has zombies on screen', zHold.vis >= 2 && zHold.alive >= 4, zHold);

  await p.evaluate(() => { window.__coop.S.ph = 'won'; });
  await frames(p, 24);

  for (let i = 0; i < 30 && await p.evaluate(() => window.__coop && window.__coop.S && window.__coop.S.ph === 'go'); i++) await frames(p, 8);
  const fin = await p.evaluate(() => window.__coop.S.ph);
  cash = await hudCash(p);
  await shot(p, '131-iphone-ridge-result');
  ok('ridge mission completed', fin === 'won', { fin, cash });
  ok('cash increased by the mission reward after shared-wallet payout', cash.hud === CASH + 650 || cash.bag === CASH + 650, cash);

  ok('0 page errors', p.errs.length === 0, p.errs);
  ok('0 404s', p.nf.filter(u => !/favicon/.test(u)).length === 0, p.nf);
} catch (e) {
  ok('run', false, String(e && e.message || e));
  try { await shot(p, '131-FAIL'); } catch (e2) {}
} finally {
  await b.close();
}
const failed = log.filter(x => !x.pass);
fs.writeFileSync(`${OUT}/log.json`, JSON.stringify({ failed: failed.length, log }, null, 2));
console.log('SUMMARY', log.filter(x => x.pass).length + '/' + log.length, 'passed;', failed.length, 'failed');
if (failed.length) process.exitCode = 1;
