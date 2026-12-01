// AQG-84 proofs: Maine roadside props, Welcome to Riverside sign, mile markers, deer + moose, a zombie feeding on a deer,
// hunting (harvest venison) and cooking at a campfire. Local solo room, Supabase blocked, never the live lobby.
//   ATQ_URL=http://127.0.0.1:4484/ ATQ_PROOF=/workspace/atq-aqg84-proof ATQ_ONLY=iphone node tools/proof_aqg84.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4484/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-aqg84-proof';
mkdirSync(OUT, { recursive: true });
const INIT = (qual) => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual, voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3, gore: false, fp: false }));
  localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 2000, owned: ['fists', 'pistol', 'rifle'], outfits: ['classic'], cur: 'rifle', done: true, ch: 24, maxCh: 24, mags: { pistol: 12, rifle: 30 }, ammo: { light: 80, rifle: 90 } }));
};
async function dismiss(page) { for (let i = 0; i < 40; i++) { const ok = await page.evaluate(() => { document.getElementById('gateSkip')?.click(); const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click(); for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click(); const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none'); }).catch(() => false); if (ok) return true; await page.waitForTimeout(200); } return false; }
function hideShell(page) { return page.evaluate(() => { for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate']) { const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; } } const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; } const hud = document.getElementById('hud'); if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; } document.body.classList.add('mptown'); }); }
async function enterTown(page, room) {
  const boot = await page.evaluate(async (room) => { document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L); const tw = await import('/src/mp/town/town.js'); await tw.enterTown({ look: L, solo: true, local: true, room, onExit: () => {} }); const T = window.__mpTown; return { ver: window.ATQ_VER, ok: !!(T && T.W) }; }, room);
  if (!boot.ok) throw new Error('town boot failed');
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 180000 });
  await hideShell(page); return boot;
}
// place me, look at (lx, lz) from a third-person camera
async function view(page, s) {
  await page.evaluate((s) => { const T = window.__mpTown; T.setDay(s.day ?? .45); try { T.setWeather('clear', true); } catch (e) {} T.setFp(false); T.setPos(s.x, s.z); const yaw = Math.atan2(s.lx - s.x, s.lz - s.z) + (s.yo ?? .32); T.setLook(yaw, s.pitch ?? .05); T.camYaw(yaw); T.setCam(yaw, s.pitch ?? .05, s.dist ?? 5); }, s);
}
async function shot(page, name, ms = 1500) { await page.waitForTimeout(ms); await hideShell(page); const p = `${OUT}/${name}.png`; await page.screenshot({ path: p, timeout: 120000 }); console.log('shot', p); return p; }
const views = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent, qual: 'high' },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, qual: 'high' },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, qual: 'med' },
];
const only = process.env.ATQ_ONLY, SH = (process.env.ATQ_SHOTS || '').split(',').filter(Boolean), want = n => !SH.length || SH.includes(n);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=ServiceWorker'] });
const report = {};
for (const v of views) {
  if (only && v.tag !== only) continue;
  const ctx = await b.newContext({ viewport: v.viewport, deviceScaleFactor: Number(process.env.ATQ_DSF || v.deviceScaleFactor), isMobile: v.isMobile, hasTouch: v.hasTouch, userAgent: v.userAgent, serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, r => r.abort());
  await ctx.addInitScript(INIT, v.qual);
  const page = await ctx.newPage(); const errs = [], nf = [];
  page.on('pageerror', e => errs.push(String(e.message || e))); page.on('response', r => { if (r.status() === 404) nf.push(r.url()); });
  page.on('console', m => { if (m.type() === 'warning' && /roadside|wildlife/.test(m.text())) errs.push('warn: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 }); await dismiss(page);
  const boot = await enterTown(page, 'aqg84-' + v.tag + '-' + Date.now());
  const R = report[v.tag] = { ver: boot.ver, errs, nf, info: {} };
  const T = 'window.__mpTown';
  // 1) welcome sign on the east road, seen by a driver heading west into town
  if (want('welcome')) { await view(page, { x: 238, z: 20, lx: 228, lz: 15.2, dist: 3.2, pitch: .02, yo: .3 }); await shot(page, v.tag + '-welcome', 4500); }
  // 2) roadside along the east road toward Cedar River + River Gas
  const findItem = async (zone, kind, near) => page.evaluate(([zone, kind, near]) => { const W = window.__mpTown.W || window.__mpTown.getW?.(); const P = W && W._roadside && W._roadside[zone]; if (!P) return null; let best = null, bd = 1e9; for (const it of P.items) if (it.k === kind) { const d = near ? Math.hypot(it.x - near[0], it.z - near[1]) : 0; if (d < bd) { bd = d; best = it; } } return best; }, [zone, kind, near || null]);
  const goSee = async (name, zone, kind, sx, sz, dist = 6, back = 9, side = 0) => {
    await view(page, { x: sx, z: sz, lx: sx + 1, lz: sz }); await page.waitForTimeout(2200);
    const it = await findItem(zone, kind, [sx, sz]); R.info[name] = it; if (!it) { console.log('no', kind, 'in', zone); return null; }
    const fx = Math.sin(it.ry), fz = Math.cos(it.ry); const px = it.x + fx * back + fz * side, pz = it.z + fz * back - fx * side;
    await view(page, { x: px, z: pz, lx: it.x, lz: it.z, dist, pitch: .1 }); return shot(page, v.tag + '-' + name, 2600);
  };
  if (want('mile')) await goSee('mile', 'river', 'mile', 300, 24, 2.2, 2.6, .4);
  if (want('crossing')) await goSee('crossing', 'river', 'deer', 300, 24, 3.5, 5, 1.5);
  if (want('mailbox')) await goSee('mailbox', 'ridge', 'mailbox', 0, 250, 4, 6, 2);
  if (want('store')) await goSee('store', 'river', 'store', 330, 24, 7, 18, 3) || await goSee('store', 'wext', 'store', -600, 24, 7, 18, 3);
  if (want('stand')) await goSee('stand', 'ne', 'stand', 450, 420, 6, 9, 3);
  if (want('shack')) await goSee('shack', 'heron', 'shack', 1100, 40, 7, 14, 4);
  if (want('wall')) await goSee('wall', 'ne', 'wall', 480, 300, 6, 9, 0);
  // 3) deer herd: spawn a small herd in front of me, grazing
  if (want('deer') || want('zombie') || want('hunt')) {
    R.info.deerSpot = await page.evaluate(() => { const T = window.__mpTown; T.setPos(40, 250); const WL = T.wildlife(); for (const a of WL.animals.slice()) { /* keep */ } return { x: 40, z: 250 }; });
    await page.waitForTimeout(1500);
  }
  if (want('deer')) {
    await page.evaluate(() => { const T = window.__mpTown, WL = T.wildlife(); window.__herd = [WL.spawnAt(48, 262, { st: 'graze', ry: 2.2 }), WL.spawnAt(50.5, 259.5, { st: 'graze', ry: .4, buck: true }), WL.spawnAt(45, 258, { st: 'walk', ry: 1.3 }), WL.spawnAt(53, 265, { moose: true, st: 'graze', ry: -1.2 })]; for (const a of window.__herd) { a.st = a.st || 'graze'; a.stT = 60; a.scanT = 99; } });
    await view(page, { x: 41, z: 254, lx: 49, lz: 261, dist: 3.5, pitch: .06 }); await shot(page, v.tag + '-deer', 2500);
    await view(page, { x: 46, z: 256, lx: 50, lz: 260.5, dist: 2.2, pitch: .05 }); await shot(page, v.tag + '-deer-close', 1500);
    R.info.deerStats = await page.evaluate(() => window.__mpTown.wildlife().stats());
  }
  // 4) zombie catches a grazing deer and feeds; deer goes down
  if (want('zombie')) {
    const fed = await page.evaluate(async () => {
      const T = window.__mpTown, WL = T.wildlife(); const Z = T.zombiesApi ? T.zombiesApi() : null; if (!Z) return 'noZ';
      for (const a of WL.animals.slice()) if (Math.hypot(a.x - 70, a.z - 290) < 30) WL.animals.splice(WL.animals.indexOf(a), 1);
      const d = WL.spawnAt(70, 292, { st: 'graze', ry: 1.0 }); d.stT = 99; d.scanT = 99;
      const z = Z.spawnAt(70 + 14, 292 - 3, { runner: true, chase: false, force: true }); if (!z) return 'nospawn'; z.st = 'wander'; z.preyT = 0;
      T.setPos(52, 268);
      for (let i = 0; i < 600; i++) { await new Promise(r => setTimeout(r, 30)); if (z.st === 'feed') break; }
      return { st: z.st, eat: !!z.eat, carcs: WL.carcs.length, x: z.root.position.x, z: z.root.position.z };
    });
    R.info.feed = fed; console.log('feed', JSON.stringify(fed));
    if (fed && fed.st === 'feed') {
      // proof-only camera: the player stays ~25 m away (a player inside 14 m makes the zombie stop eating and attack)
      const cams = [[-3.2, 1.7, -2.6], [2.6, 1.3, -2.2], [1.6, 1.0, 1.8]];
      for (let k = 0; k < cams.length; k++) {
        await page.evaluate(([c, fx, fz]) => { const T = window.__mpTown; if (!T.__or) { T.__or = T.renderer.render.bind(T.renderer); } const cam = T.getCamera(); T.renderer.render = (sc, cm) => { cm.position.set(fx + c[0], heightOf() + c[1], fz + c[2]); cm.lookAt(fx, .45, fz); cm.updateMatrixWorld(); T.__or(sc, cm); }; function heightOf() { return 0; } }, [cams[k], fed.x, fed.z]);
        await page.waitForTimeout(k ? 1500 : 3000); await hideShell(page);
        const p = `${OUT}/${v.tag}-zombie-feed-${k}.png`; await page.screenshot({ path: p }); console.log('shot', p);
      }
      R.info.feedAfter = await page.evaluate(() => { const T = window.__mpTown; T.renderer.render = T.__or; const Z = T.zombiesApi(); return Z.zombies.filter(q => q.st === 'feed' || q._kneelRe || q.preyCool).map(z => ({ st: z.st, anim: z.curName, t: z.cur && +z.cur.time.toFixed(2), re: z._kneelRe, why: z._kneelWhy, feedT: z.feedT && +z.feedT.toFixed(1), cool: z.preyCool })); });
      console.log('feedAfter', JSON.stringify(R.info.feedAfter));
    }
  }
  // 5) hunting: shoot a deer with the rifle, harvest, then cook at the campfire near spawn
  if (want('hunt')) {
    const h = await page.evaluate(async () => {
      const T = window.__mpTown, WL = T.wildlife(); const tgt = WL.spawnAt(30, 270, { st: 'graze', ry: 1.6 }); tgt.stT = 99; tgt.scanT = 99;
      WL.hurt(tgt, 999, { x: 1, z: 0 });
      await new Promise(r => setTimeout(r, 1500)); const c = WL.carcs.find(q => q.id === tgt.id); if (!c) return 'nocarc';
      T.setPos(c.x - 1.6, c.z - .4); await new Promise(r => setTimeout(r, 400));
      return { cx: c.x, cz: c.z, meat: c.meat };
    });
    R.info.hunt = h; console.log('hunt', JSON.stringify(h));
    if (h && h.cx != null) {
      await view(page, { x: h.cx - 1.6, z: h.cz - .5, lx: h.cx, lz: h.cz, dist: 3, pitch: .18 }); await shot(page, v.tag + '-hunt-harvest-prompt', 1500);
      const hv = await page.evaluate(async () => { const T = window.__mpTown; T.use(); await new Promise(r => setTimeout(r, 2800)); const lab = document.querySelector('#prompt')?.textContent; return { bag: Object.assign({}, T.bag.items), prompt: lab, toast: document.querySelector('#toast')?.textContent }; });
      R.info.harvest = hv; console.log('harvest', JSON.stringify(hv));
      await shot(page, v.tag + '-hunt-harvested', 300);
      const fire = await page.evaluate(async () => { const T = window.__mpTown, WL = T.wildlife(); T.setPos(-14, 40); let f = null; for (let i = 0; i < 40 && !f; i++) { await new Promise(r => setTimeout(r, 400)); f = WL.fires.find(q => q.placed && Math.hypot(q.x + 14, q.z - 46) < 40); } return f ? { x: f.x, z: f.z } : { dbg: WL.fires.slice(0,3).map(q => ({x:q.x,z:q.z,placed:q.placed,bad:q.bad})), wl: WL.stats() }; });
      R.info.fire = fire; console.log('fire', JSON.stringify(fire));
      if (fire && fire.x != null) {
        await view(page, { x: fire.x - 2.1, z: fire.z - 1.2, lx: fire.x, lz: fire.z, dist: 3.4, pitch: .2, day: .9 }); await shot(page, v.tag + '-campfire-cook-prompt', 1800);
        const ck = await page.evaluate(async () => { const T = window.__mpTown; T.use(); await new Promise(r => setTimeout(r, 3400)); return { toast: document.querySelector('#toast')?.textContent, stats: T.wildlife().stats() }; });
        R.info.cook = ck; console.log('cook', JSON.stringify(ck)); await shot(page, v.tag + '-campfire-cooked', 200);
      }
    }
  }
  // 6) drive-by: perf stats along the east road with roadside loaded
  if (want('perf')) {
    R.info.perf = await page.evaluate(async () => { const T = window.__mpTown; const out = []; for (const [x, z] of [[-6, 21], [300, 24], [500, 24], [650, 24], [0, 300], [1100, 30]]) { T.setPos(x, z); await new Promise(r => setTimeout(r, 1800)); const st = T.stats(); out.push({ x, z, calls: st.calls, tris: st.tris, wl: T.wildlife().stats(), roadside: T.W && T.W._roadsideStats ? Object.keys(T.W._roadsideStats).length : 0 }); } return { out, rs: T.W && T.W._roadsideStats, mem: T.memSnap ? T.memSnap() : null }; });
  }
  R.hits = await page.evaluate(() => { const out = []; const T = document.getElementById('touch'); return T ? T.querySelectorAll('*').length : -1; });
  try { await page.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
  await page.close(); await ctx.close();
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
}
await b.close();
console.log('AQG84 PROOF DONE', JSON.stringify(Object.fromEntries(Object.entries(report).map(([k, r]) => [k, { ver: r.ver, errs: r.errs.length, nf: r.nf.length }]))));
