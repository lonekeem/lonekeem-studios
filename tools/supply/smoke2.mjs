import { mkClients, boot, enter } from './lib.mjs';
const PORT = 4827, OUT = '/workspace/atq-supplydrop-proof/s2-';
const { pages: [p], close } = await mkClients(1, 852, 393);
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || /supply/i.test(m.text())) errs.push('c: ' + m.text().slice(0, 200)); });
await p.addInitScript(() => { const o = WebGL2RenderingContext.prototype.texSubImage2D; window.__texErr = []; WebGL2RenderingContext.prototype.texSubImage2D = function () { try { return o.apply(this, arguments); } catch (e) { const a = arguments[arguments.length - 1]; window.__texErr.push({ n: arguments.length, src: a && a.constructor && a.constructor.name, w: a && (a.width || a.videoWidth), h: a && a.height, msg: String(e.message).slice(0, 80) }); throw e; } }; });
await boot(p, PORT); await enter(p, 'test-sd2-' + Date.now().toString(36), 'Solo Host', null);
await p.waitForFunction(() => window.__mpTown && window.__mpTown.SD, null, { timeout: 240000 });
await p.evaluate(() => { const t = window.__mpTown; t.setDay(.5); window.__MP_DTCAP = .5; setInterval(() => { t.me.hp = 100; for (const z of t.Z.zombies) { z.hp = 0; z.dead = true; z.root.visible = false; } }, 300); t.setPos(-40, 45); t.me.ry = 0; t.setCam(0, .03, 10); });
await p.waitForTimeout(3000);
const shot = async n => { await p.screenshot({ path: OUT + n + '.png' }); };
const age = () => p.evaluate(() => { const S = window.__mpTown.SD; const c = [...S.live.values()][0]; return c ? +((performance.now() - c.t0) / 1000).toFixed(1) : -1; });
await p.evaluate(() => window.__mpTown.SD.spawn(1));
const t0 = Date.now(); const waitAge = async a => { while ((await age()) < a) await p.waitForTimeout(400); };
for (const a of [5, 12, 15.2, 16.3, 17.2]) { await waitAge(a); await shot('fall-' + a); console.log('shot at', await age()); }
for (const a of [20.5, 24, 34]) { await waitAge(a); await shot('land-' + a); console.log('shot at', await age()); }
await p.evaluate(() => { const t = window.__mpTown; t.setPos(-40, 36); t.setCam(0, .1, 10); }); await p.waitForTimeout(3000); await shot('flare-near');
await p.evaluate(() => { const t = window.__mpTown; t.setPos(-40, 10); t.setCam(0, .1, 10); }); await p.waitForTimeout(3000); await shot('flare-mid');
console.log('texErr', JSON.stringify(await p.evaluate(() => window.__texErr.slice(0, 6))));
console.log('errs', JSON.stringify(errs.slice(0, 8)));
await close();
