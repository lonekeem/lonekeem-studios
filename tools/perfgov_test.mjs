// AQG-103: deterministic check of the perf governor (fake clock, no browser).
import { createGov, fpsCapFor, LEVELS } from '../src/game/perfGov.js';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const realNow = performance.now.bind(performance); let T = 100000; performance.now = () => T;
// caps
ok(fpsCapFor({ name: 'low' }) === 30, 'Low caps at 30 fps');
ok(fpsCapFor({ name: 'med', _phone: true }) === 60, 'phone Medium caps at 60 fps');
ok(fpsCapFor({ name: 'high', _phone: true }) === 60, 'phone High caps at 60 fps');
ok(fpsCapFor({ name: 'high' }) === 0, 'desktop High follows vsync');
// frame cap: feed 120 Hz ticks, count drawn
const run = (g, hz, secs, ms) => { const dtv = 1000 / hz; let drawn = 0; for (let t = 0; t < secs * 1000; t += dtv) { T = 100000 + t; if (g.tick(T, false)) { drawn++; } } return drawn / secs; };
{ const g = createGov({ Q: { name: 'low' }, auto: false }); const f = run(g, 120, 10); ok(f > 27 && f < 31, 'Low on a 120 Hz panel draws ~30 fps (got ' + f.toFixed(1) + ')'); }
{ const g = createGov({ Q: { name: 'med', _phone: true }, auto: false }); const f = run(g, 120, 10); ok(f > 55 && f < 61, 'phone Medium on 120 Hz draws ~60 fps (got ' + f.toFixed(1) + ')'); }
{ const g = createGov({ Q: { name: 'med', _phone: true }, auto: false }); let drawn = 0; for (let t = 0; t < 5000; t += 1000 / 120) { T = 100000 + t; if (g.tick(T, true)) drawn++; } ok(drawn / 5 < 22, 'menus/pause draw <= 20 fps (got ' + (drawn / 5).toFixed(1) + ')'); }
// auto drop: frames take 40 ms (25 fps) on a 60 fps target
const slow = (g, ms, secs, start) => { for (let t = 0; t < secs * 1000; t += ms) { T = start + t; g.tick(T, false); } return start + secs * 1000; };
{ T = 100000; const applied = []; const g = createGov({ Q: { name: 'med', _phone: true }, auto: true, apply: (lv) => applied.push(lv) });
  let t = 100000; t = slow(g, 40, 120, t);
  ok(g.level === LEVELS.length - 1, 'Auto walks down to the last level when frames stay slow (level ' + g.level + ', applied ' + applied.join(',') + ')');
  ok(applied.every((v, i) => i === 0 || v === applied[i - 1] + 1), 'drops one step at a time');
  ok(g.effCap(false) === 30, 'last level caps at 30 fps');
  t = slow(g, 33.3, 400, t); ok(g.level === LEVELS.length - 1, '30 fps level is sticky (stays cool) even when frames are smooth');
}
{ T = 100000; const g = createGov({ Q: { name: 'med', _phone: true }, auto: true, apply: () => {} }); let t = 100000; t = slow(g, 16.7, 240, t); ok(g.level === 0, 'Auto stays at full when frames are smooth'); }
{ T = 100000; const g = createGov({ Q: { name: 'med', _phone: true }, auto: true, apply: () => {} }); let t = 100000; t = slow(g, 40, 30, t); const lv = g.level; ok(lv > 0 && lv < LEVELS.length - 1, 'mid-level reached after a short slow stretch (level ' + lv + ')'); t = slow(g, 16.7, 300, t); ok(g.level < lv, 'recovers one level after a long smooth stretch (level ' + g.level + ')'); }
{ const g = createGov({ Q: { name: 'med', _phone: true }, auto: false, apply: () => {} }); let t = 100000; slow(g, 40, 120, t); ok(g.level === 0, 'fixed presets never auto-drop'); }
{ const g = createGov({ Q: { name: 'med', _phone: true }, auto: true, apply: () => {} }); slow(g, 40, 60, 100000); g.reset({ name: 'high', _phone: true }, true); ok(g.level === 0, 'picking a preset resets to level 0'); }
performance.now = realNow; console.log(fail ? 'FAILED ' + fail : 'ALL PASS'); process.exit(fail ? 1 : 0);
