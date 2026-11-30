// Memory snapshot for town + wilds (Practice Alone only). No real lobby.
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4188/';
const OUT = process.argv[2] || '/workspace/atq-132-mem';
const LABEL = process.argv[3] || 'snap';
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => {
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1995, agreedVersion: 1, accepted: 1, year: 1995, v: 1 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', vol: 0.2, music: 0.2, voices: false, gore: false }));
  localStorage.setItem('atq.tut.seen', '1');
});
await ctx.route(/supabase\.co/, route => route.abort());
const p = await ctx.newPage();
p.setDefaultTimeout(180000);
const errs = [];
p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
if (await p.locator('#btnWarn').count()) await p.click('#btnWarn').catch(() => {});
await p.locator('#studio').click({ timeout: 4000 }).catch(() => {});
const t0 = Date.now();
while (Date.now() - t0 < 25000) {
  const titleOn = await p.locator('#title:not(.hidden)').isVisible().catch(() => false);
  if (titleOn) break;
  const skip = p.locator('#gateSkip, .iv-skip');
  if (await skip.count() && await skip.first().isVisible().catch(() => false)) {
    await skip.first().click({ timeout: 3000 }).catch(() => {});
  }
  await p.waitForTimeout(300);
}
await p.waitForSelector('#title:not(.hidden)', { timeout: 20000 });
console.log('title visible');

const snap = async (tag) => p.evaluate((tag) => {
  const town = window.__mpTown;
  const r = town && (town.renderer || town.R);
  const info = r && r.info;
  const mem = (performance && performance.memory) || {};
  const W = town && (town.W || town.world);
  const wilds = (W && W.wilds) || [];
  const zones = wilds.map(w => ({
    id: w.id, vis: !!(w.group && w.group.visible), built: w.built !== false && !!(w.group && w.group.children && w.group.children.length),
    kids: w.group ? w.group.children.length : 0, always: !!w.always,
  }));
  let zCount = 0;
  try { zCount = town.Z && town.Z.stats ? town.Z.stats().alive : (town.Z && town.Z.zombies || []).filter(z => z && !z.dead).length; } catch (e) {}
  return {
    tag, t: Date.now(),
    heap: mem.usedJSHeapSize || null, heapTotal: mem.totalJSHeapSize || null, heapLimit: mem.jsHeapSizeLimit || null,
    geo: info && info.memory ? info.memory.geometries : null,
    tex: info && info.memory ? info.memory.textures : null,
    prog: info && info.programs ? info.programs.length : null,
    calls: info && info.render ? info.render.calls : null,
    tris: info && info.render ? info.render.triangles : null,
    zones, zCount,
    pos: town && town.me ? { x: +town.me.x.toFixed(1), z: +town.me.z.toFixed(1) } : null,
  };
}, tag);

// Enter Practice Alone (Free Roam)
const entered = await Promise.race([
  p.evaluate(async () => {
    try {
      const tw = await import('/src/mp/town/town.js');
      await tw.enterTown({ solo: true, local: true, look: { name: 'Keem' } });
      return { ok: true, has: !!window.__mpTown };
    } catch (e) { return { ok: false, err: String(e && e.message || e).slice(0, 200) }; }
  }),
  new Promise(resolve => setTimeout(() => resolve({ ok: false, err: 'enterTown timeout 180s' }), 180000)),
]);
console.log('entered', entered);
if (!entered.ok) {
  fs.writeFileSync(`${OUT}/${LABEL}.json`, JSON.stringify({ entered, errs }, null, 2));
  console.log('ENTER FAIL', entered);
  await b.close();
  process.exit(1);
}
await p.waitForTimeout(2000);
const start = await snap('town-spawn');

async function go(x, z, tag) {
  await p.evaluate(([x, z]) => {
    const t = window.__mpTown;
    if (t && t.me) { t.me.x = x; t.me.z = z; if (t.me.setPos) t.me.setPos(x, z); }
    if (t && t.W && t.W.streamWilds) t.W.streamWilds(x, z);
    if (t && t.streamWilds) t.streamWilds(x, z);
  }, [x, z]);
  await p.waitForTimeout(900);
  return snap(tag);
}

const ridge = await go(0, 300, 'ridge');
const cabins = await go(-280, 10, 'cabins');
const river = await go(280, 24, 'river');
const woods = await go(0, -290, 'southwoods');
const back = await go(0, 0, 'back-town');

const out = { label: LABEL, entered, start, ridge, cabins, river, woods, back, errs };
fs.writeFileSync(`${OUT}/${LABEL}.json`, JSON.stringify(out, null, 2));
const brief = [start, ridge, cabins, river, woods, back].map(s => ({
  tag: s.tag, heapMB: s.heap ? +(s.heap / 1048576).toFixed(1) : null, geo: s.geo, tex: s.tex, tris: s.tris, zCount: s.zCount,
  zones: (s.zones || []).map(z => z.id + ':' + (z.built ? 'built' : 'empty') + (z.vis ? ':vis' : '')).join(','),
}));
console.log(JSON.stringify({ label: LABEL, brief, errs }, null, 2));
await p.screenshot({ path: `${OUT}/${LABEL}-town.png` }).catch(() => {});
await b.close();
process.exit(errs.length ? 0 : 0);
