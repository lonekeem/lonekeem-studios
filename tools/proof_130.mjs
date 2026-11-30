// v1.9.130 proofs: mission picker, easy/medium/hard/scary playthroughs (local Practice Alone only),
// wilds set-piece shots, and sedan A-pillar edge check. Never joins the public lobby.
import { chromium } from 'playwright';
import fs from 'fs';
import { URL as LIB_URL, launch, context as makeCtx, page as openPage, enter, frames } from './coop/lib.mjs';

const OUT = process.env.OUT || '/workspace/atq-130-proof';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.COOP_URL || process.env.ATQ_URL || 'http://127.0.0.1:4188/';
const DEVICES = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  { tag: 'pixel', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true },
];
const FLAGSHIP = ['cabins', 'bridge', 'woods', 'ridge'];
const log = [];
const ok = (name, pass, extra) => { log.push({ name, pass: !!pass, extra: extra ?? null }); console.log(pass ? 'OK ' : 'FAIL ', name, extra != null ? JSON.stringify(extra) : ''); };

async function shot(p, name) {
  const path = `${OUT}/${name}.png`;
  await p.screenshot({ path, timeout: 120000 });
  return path;
}

async function launchPage(device, startUrl = BASE) {
  const b = await launch();
  const ctx = await b.newContext({
    viewport: device.viewport,
    deviceScaleFactor: device.deviceScaleFactor,
    hasTouch: device.hasTouch,
    isMobile: device.isMobile,
  });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('atq3.settings')) localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: false, playSubs: false }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1 }));
  });
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage();
  p.errs = []; p.nf = []; p.setDefaultTimeout(180000);
  p.on('pageerror', e => { p.errs.push(String(e.message || e).slice(0, 200)); console.log('ERR', e.message); });
  p.on('response', r => { if (r.status() === 404) p.nf.push(r.url()); });
  await p.goto(startUrl, { waitUntil: 'domcontentloaded' });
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
  return { b, ctx, p };
}

async function proofPicker() {
  for (const dev of DEVICES) {
    const { b, p } = await launchPage(dev);
    try {
      const foot = await p.evaluate(() => (document.getElementById('foot') || {}).textContent || '');
      ok(dev.tag + ' footer is v1.9.130', /v1\.9\.130/.test(foot), foot);
      ok(dev.tag + ' #btnLobby present', await p.evaluate(() => !!document.getElementById('btnLobby')));
      const keem = await p.evaluate(() => /Play as Keem/i.test(document.documentElement.innerHTML));
      ok(dev.tag + ' Play as Keem', keem);
      await p.evaluate(async () => {
        const m = await import('/src/mp/coop/picker.js');
        window.__pickP = m.pickMode({ title: 'Practice Alone', practice: true });
      });
      await p.waitForSelector('#coopPick', { timeout: 15000 });
      await frames(p, 8);
      await shot(p, `130-${dev.tag}-picker`);
      const info = await p.evaluate(() => {
        const ids = [...document.querySelectorAll('#coopPick [data-m]')].map(b => b.dataset.m);
        const diffs = [...document.querySelectorAll('#coopPick .sec')].map(s => s.textContent.trim());
        const names = [...document.querySelectorAll('#coopPick .co b')].map(s => s.textContent.trim());
        return { ids, diffs, names, h: document.querySelector('#coopPick .cl')?.scrollHeight };
      });
      ok(dev.tag + ' picker has Survival + 9 missions', info.ids.filter(Boolean).length === 9 && info.ids.includes(''), info);
      ok(dev.tag + ' picker lists Easy/Medium/Hard/Scary', info.diffs.join(' ') === 'EASY MEDIUM HARD SCARY', info.diffs);
      ok(dev.tag + ' picker has flagship missions', FLAGSHIP.every(id => info.ids.includes(id)), info.ids);
      // Scroll to the scary section so the ridge card is in frame
      await p.evaluate(() => {
        const el = document.querySelector('#coopPick [data-m=ridge]');
        if (el) el.scrollIntoView({ block: 'center' });
        const box = document.querySelector('#coopPick .cl');
        if (box) box.scrollTop = box.scrollHeight;
      });
      await frames(p, 6);
      await shot(p, `130-${dev.tag}-picker-scary`);
      await p.evaluate(() => document.querySelector('#coopPick [data-x="1"]')?.click());
    } finally {
      ok(dev.tag + ' picker 0 page errors', p.errs.length === 0, p.errs);
      ok(dev.tag + ' picker 0 404s', p.nf.length === 0, p.nf);
      await b.close();
    }
  }
}

const go = (p, x, z) => p.evaluate(([x, z]) => window.__mpTown.setPos(x, z), [x, z]);
const face = (p, x, z) => p.evaluate(([x, z]) => { const T = window.__mpTown; const a = Math.atan2(x - T.me.x, z - T.me.z); T.me.ry = a; T.camYaw(a); }, [x, z]);
const stOf = (p) => p.evaluate(() => { const S = window.__coop.S; return { ph: S.ph, st: S.st, prog: S.prog, hold: +((S.hold || 0).toFixed(1)), el: +S.el.toFixed(1), obj: (document.querySelector('#obj') || {}).innerText?.replace(/\n/g, ' | ') || '', cash: window.__mpTown.bag.count('cash'), night: window.__dnP, wx: window.__wx, sv: S.sv && { x: +S.sv.x.toFixed(1), z: +S.sv.z.toFixed(1), hp: Math.round(S.sv.hp), st: S.sv.st } }; });

async function runMission(p, mission, tag) {
  await enter(p, { mission, room: 'practice-' + mission + '-' + Date.now() });
  await p.waitForFunction(() => window.__coop && window.__coop.S, null, { timeout: 30000 });
  await frames(p, 20);
  await shot(p, `${tag}_01_brief`);
  const cash0 = await p.evaluate(() => window.__mpTown.bag.count('cash'));
  const M = await p.evaluate(() => window.__coop.M);
  ok(tag + ' briefing lists every stage', M.stages.length >= 2);
  await p.tap('#coopUI [data-a=start]');
  await frames(p, 24);
  await p.evaluate(() => { window.__mpTown.me.prot = 9999; });
  if (M.night != null) {
    const night = await p.evaluate(() => window.__dnP);
    ok(tag + ' night mood applied', night === M.night, night);
  }
  if (M.weather) {
    const wx = await p.evaluate(() => window.__wx);
    ok(tag + ' weather mood applied', wx === M.weather, wx);
  }
  // Look at the first objective from a short distance
  const tgt = await p.evaluate(() => {
    const c = window.__coop; const S = c.S, st = c.M.stages[S.st];
    if (st.kind === 'collect') { const k = c.crates[0]; return [k.x, k.z]; }
    return st.p || st.to;
  });
  if (tgt) {
    const dx = tgt[0] + (tgt[0] === 0 ? 12 : Math.sign(tgt[0] || 1) * -12);
    const dz = tgt[1] + (Math.abs(tgt[1]) > 20 ? Math.sign(tgt[1]) * -10 : 10);
    await go(p, dx, dz); await face(p, tgt[0], tgt[1]); await frames(p, 24);
    await shot(p, `${tag}_02_approach`);
  }
  for (let si = 0; si < M.stages.length; si++) {
    const s = M.stages[si];
    await p.waitForFunction(si => window.__coop.S.st >= si || window.__coop.S.ph !== 'go', si, { timeout: 20000 }).catch(() => {});
    if (await p.evaluate(() => window.__coop.S.ph !== 'go')) break;
    if (s.kind === 'collect') {
      const cs = await p.evaluate(() => window.__coop.crates.map(c => [c.x, c.z]));
      for (const [x, z] of cs) { await go(p, x + .3, z + .3); await frames(p, 14); }
      await frames(p, 16);
      await shot(p, `${tag}_s${si}_collect`);
    } else if (s.kind === 'goto') {
      await go(p, s.p[0] + .4, s.p[1] + .4); await face(p, s.p[0], s.p[1] + 8); await frames(p, 22);
      if (si === 0 || s.evac || /bridge|lookout|cabin|woods|ridge|bank|span|trail/i.test(s.pin || s.text)) await shot(p, `${tag}_s${si}_goto`);
    } else if (s.kind === 'use') {
      const tries = [[-1.1, 0], [0, 0], [1.2, 0], [0, -1.4], [0, 1.4], [2, 0], [-2, 0]];
      let shown = false;
      for (const [dx, dz] of tries) {
        await go(p, s.p[0] + dx, s.p[1] + dz); await face(p, s.p[0], s.p[1]); await frames(p, 10);
        const on = await p.evaluate(() => !!document.querySelector('#coopUI .chold.on'));
        if (!on) continue;
        await p.keyboard.down('KeyX');
        await p.waitForTimeout(700);
        await frames(p, 5);
        if (!shown) { await shot(p, `${tag}_s${si}_use`); shown = true; }
        for (let k = 0; k < 80 && await p.evaluate(si => window.__coop.S.st === si && window.__coop.S.ph === 'go', si); k++) await frames(p, 5);
        await p.keyboard.up('KeyX');
        await frames(p, 8);
        if (await p.evaluate(si => window.__coop.S.st !== si || window.__coop.S.ph !== 'go', si)) break;
      }
      if (!shown) { await go(p, s.p[0], s.p[1]); await face(p, s.p[0] + 4, s.p[1]); await frames(p, 12); await shot(p, `${tag}_s${si}_use`); }
    } else if (s.kind === 'hold') {
      await go(p, s.p[0], s.p[1]); await frames(p, 30);
      await shot(p, `${tag}_s${si}_hold`);
      await p.evaluate(d => { window.__coop.S.hold = d - 1.4; }, s.dur);
      await frames(p, 50);
    } else if (s.kind === 'kills') {
      await go(p, s.p[0], s.p[1] + 6); await frames(p, 24);
      await shot(p, `${tag}_s${si}_kills`);
      for (let k = 0; k < 50; k++) {
        const done = await p.evaluate(si => window.__coop.S.st !== si || window.__coop.S.ph !== 'go', si);
        if (done) break;
        await p.evaluate(([x, z]) => {
          const T = window.__mpTown;
          const live = T.Z.zombies.filter(q => !q.dead && Math.hypot(q.root.position.x - x, q.root.position.z - z) < 18);
          if (live.length) {
            const q = live[0];
            T.Z.killNear(q.root.position.x, q.root.position.z, .4, 9999, { x: 0, z: 1 });
          } else window.__coop.spawnLocal(x, z, 3, true);
        }, s.p);
        await frames(p, 6);
      }
    } else if (s.kind === 'escort') {
      await frames(p, 16);
      await shot(p, `${tag}_s${si}_escort_start`);
      const from = await p.evaluate(() => [window.__mpTown.me.x, window.__mpTown.me.z]);
      const N = 22;
      for (let k = 1; k <= N; k++) {
        const x = from[0] + (s.to[0] - from[0]) * k / N, z = from[1] + (s.to[1] - from[1]) * k / N;
        await go(p, x, z); await frames(p, 12);
        await p.evaluate(() => {
          const T = window.__mpTown, sv = window.__coop.S.sv;
          for (const q of T.Z.zombies) {
            if (q.dead) continue;
            const pp = q.root.position;
            if (Math.hypot(pp.x - sv.x, pp.z - sv.z) < 7 || Math.hypot(pp.x - T.me.x, pp.z - T.me.z) < 7) T.Z.killNear(pp.x, pp.z, .3, 9999, { x: 0, z: 1 });
          }
        });
        if (k === 11) { await frames(p, 6); await shot(p, `${tag}_s${si}_escort_mid`); }
      }
      await go(p, s.to[0], s.to[1]); await frames(p, 40);
    }
  }
  for (let i = 0; i < 40 && await p.evaluate(() => window.__coop && window.__coop.S && window.__coop.S.ph === 'go'); i++) await frames(p, 8);
  await frames(p, 16);
  const fin = await stOf(p);
  await shot(p, `${tag}_99_result`);
  const paid = fin.cash - cash0;
  ok(tag + ' completed', fin.ph === 'won', fin);
  ok(tag + ' paid mission cash', paid >= (M.reward || 0), { paid, reward: M.reward, cash0, cash: fin.cash });
  return fin;
}

async function proofMissions() {
  const dev = DEVICES[0];
  const { b, p } = await launchPage(dev);
  try {
    for (const id of FLAGSHIP) {
      const tag = `130-iphone-${id}`;
      try {
        await runMission(p, id, tag);
      } catch (e) {
        ok(tag + ' run', false, String(e && e.message || e));
        try { await shot(p, `${tag}_FAIL`); } catch (e2) {}
      }
      try { await p.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
      await p.waitForTimeout(800);
    }
  } finally {
    ok('mission page 0 errors', p.errs.length === 0, p.errs);
    ok('mission page 0 404s', p.nf.filter(u => !/favicon/.test(u)).length === 0, p.nf);
    await b.close();
  }
}

async function pillarInfo(p) {
  return p.evaluate(() => {
    const T = window.__mpTown;
    const cam = T.getCamera && T.getCamera();
    const c = T.me && T.me.drv;
    const ck = c && c.g && c.g.getObjectByName('cockpit');
    if (!ck || !cam) return null;
    const THREE = cam.position.constructor; // Vector3
    const pts = [];
    ck.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.parameters) return;
      const g = o.geometry.parameters;
      if (!(g.height > 0.5 && g.height < 0.7 && (g.width || 0) < 0.05)) return;
      const v = o.getWorldPosition(new THREE());
      v.project(cam);
      pts.push({ lx: +o.position.x.toFixed(3), x: +((v.x * .5 + .5) * innerWidth).toFixed(1), y: +((-v.y * .5 + .5) * innerHeight).toFixed(1), ndc: +v.x.toFixed(3), vis: v.z < 1 && v.x > -1 && v.x < 1 });
    });
    pts.sort((a, b) => a.x - b.x);
    return { w: innerWidth, h: innerHeight, fov: cam.fov, pts };
  });
}

async function proofCockpit() {
  const dev = DEVICES[0];
  const { b, p } = await launchPage(dev);
  try {
    await enter(p, { room: 'c130-pillars', mission: null });
    await p.evaluate(() => {
      const T = window.__mpTown;
      T.setFp(true); T.setPos(-8, 24); T.setLook(Math.PI / 2, 0);
    });
    await p.waitForTimeout(400);
    await p.evaluate(() => {
      const T = window.__mpTown;
      if (T.me && T.me.drv) { try { T.exitCar && T.exitCar(true); } catch (e) {} }
      const list = T.cars() || [];
      const c = list.find(x => x.id === 'c1') || list.find(x => x.kind === 'sedan');
      for (const o of list) {
        if (o === c) continue;
        o.driver = null; o.engine = false;
        o.x = (o.spec && o.spec.x) || 0; o.z = (o.spec && o.spec.z) || 200; o.v = 0;
        o.sync && o.sync();
      }
      c.x = -8; c.z = 24; c.ry = Math.PI / 2; c.v = 0; c.steer = 0.32; c.fuel = Math.max(c.fuel, 30); c.engine = true; c.stalled = false;
      c.sync && c.sync();
      T.enter(c); T.setFp(true); T.setLook(c.ry, 0);
    });
    await p.waitForFunction(() => {
      const T = window.__mpTown;
      const c = T.me && T.me.drv;
      const cam = T.getCamera && T.getCamera();
      const ck = c && c.g && c.g.getObjectByName('cockpit');
      return !!(c && T.getFp && T.getFp() && ck && ck.visible && cam && cam.fov > 60);
    }, null, { timeout: 15000 });
    await frames(p, 20);
    const info = await pillarInfo(p);
    await shot(p, '130-iphone-sedan-cockpit');
    ok('sedan pillars found', !!(info && info.pts && info.pts.length >= 2), info);
    if (info && info.pts && info.pts.length >= 2) {
      const L = info.pts[0], R = info.pts[info.pts.length - 1];
      const leftOk = L.x <= info.w * 0.12;
      const rightOk = R.x >= info.w * 0.88;
      ok('sedan left A-pillar near left edge', leftOk, { x: L.x, w: info.w, pct: +(L.x / info.w * 100).toFixed(1) });
      ok('sedan right A-pillar near right edge', rightOk, { x: R.x, w: info.w, pct: +(R.x / info.w * 100).toFixed(1) });
    }
  } catch (e) {
    ok('cockpit run', false, String(e && e.message || e));
    try { await shot(p, '130-iphone-sedan-FAIL'); } catch (e2) {}
  } finally {
    ok('cockpit 0 page errors', p.errs.length === 0, p.errs);
    await b.close();
  }
}

const ONLY = (process.env.ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
console.log('proof 130 against', BASE, 'out', OUT, 'only', ONLY || 'all');
if (!ONLY.length || ONLY.includes('picker')) await proofPicker();
if (!ONLY.length || ONLY.includes('missions') || FLAGSHIP.some(id => ONLY.includes(id))) {
  const keep = FLAGSHIP.filter(id => !ONLY.length || ONLY.includes('missions') || ONLY.includes(id));
  const real = FLAGSHIP.slice();
  FLAGSHIP.length = 0; FLAGSHIP.push(...keep);
  await proofMissions();
  FLAGSHIP.length = 0; FLAGSHIP.push(...real);
}
if (!ONLY.length || ONLY.includes('cockpit')) await proofCockpit();
const failed = log.filter(x => !x.pass);
fs.writeFileSync(`${OUT}/log.json`, JSON.stringify({ failed: failed.length, log }, null, 2));
console.log('SUMMARY', log.filter(x => x.pass).length + '/' + log.length, 'passed;', failed.length, 'failed');
if (failed.length) process.exitCode = 1;
