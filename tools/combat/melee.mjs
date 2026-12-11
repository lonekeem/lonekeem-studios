// combat-feel proof (solo private test room, Supabase blocked): melee windup -> contact timing, reach / facing / soft lock, gun hit FX, shot kick.
// usage: node tools/combat/melee.mjs 852x393 [port]
import { launch, boot, enter } from './lib.mjs';
const VP = process.argv[2] || '852x393', PORT = +(process.argv[3] || 4757); const OUT = (process.env.OUT || '/workspace/atq-combat-proof/') + VP + '-'; const log = (...a) => console.log('[' + VP + ']', ...a);
import fs from 'fs'; fs.mkdirSync(OUT.replace(/[^/]*$/, ''), { recursive: true });
const p = await launch(VP, PORT); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
await boot(p, PORT); await enter(p, 'QA Melee', 'test-melee-' + Date.now().toString(36));
await p.waitForFunction(() => window.__mpTown && window.__mpTown.me && window.__mpTown.me.av && window.__mpTown.me.av.motion && window.__mpTown.Z, null, { timeout: 240000 });
await p.evaluate(() => { const t = window.__mpTown; t.setDay && t.setDay(.5); window.__MP_DTCAP = 1 / 60; for (const z of t.Z.zombies) { z.hp = 0; z.dead = true; z.root.visible = false; } t.me.prot = 99; t.me.hp = 100; t.bag.give('bat', 1); t.bag.give('machete', 1); t.bag.give('axe', 1); t.bag.give('pistol', 1); t.bag.add('ammo_light', 99); });
await p.waitForTimeout(1500);
// a frame-exact clock: game seconds = frames * (1/60) because __MP_DTCAP caps dt on this slow software-GL box
await p.evaluate(() => { window.__fr = 0; const f = () => { window.__fr++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const place = (dx, dz, ry) => p.evaluate(({ dx, dz, ry }) => { const t = window.__mpTown; for (const z of t.Z.zombies) if (z.__qa) { z.hp = 0; z.dead = true; z.root.visible = false; z.deadT = 99; z.__qa = 0; } t.setPos(-6, 21.5); t.me.ry = ry; t.me.prot = 99; t.S.atk = 0; t.me.hitCd = 0; const z = t.Z.spawnAt(-6 + dx, 21.5 + dz, { kind: 'walker' }); z.__qa = 1; z.speed = 0; z.hitCd = 99; z.hitAt = 0; z.st = 'wander'; z.hp = z.maxHp = z.hp0 = 100000; z.cd = 99; return true; }, { dx, dz, ry });
const swing = (wid, ms = 12000) => p.evaluate(async ({ wid }) => { const t = window.__mpTown; t.equipWeapon(wid); await new Promise(r => setTimeout(r, 400)); const z = t.Z.zombies.find(q => q.__qa); const hp0 = z.hp; const rows = []; let hitFrame = null, hand = null; const old = t.Z.onHitFx; t.Z.onHitFx = (zz, d, dir, o, l) => { if (zz === z && hitFrame == null) { hitFrame = window.__fr; try { const P = t.me.av.motion; const a = new P.root.position.constructor(), r0 = new P.root.position.constructor(); P.root.getWorldPosition(r0); const fx = Math.sin(P.root.rotation.y), fz = Math.cos(P.root.rotation.y); let best = -9; for (const n of ['DEF-hand.R', 'DEF-hand.L']) { P.worldOf(n, a); best = Math.max(best, (a.x - r0.x) * fx + (a.z - r0.z) * fz); } hand = +best.toFixed(3); } catch (e) { hand = String(e); } } return old && old(zz, d, dir, o, l); };
  const f0 = window.__fr; t.swingHit(); let early = 0; const tc = t.S.lastSwingTc; const t0 = performance.now(); const hpBefore = []; while (window.__fr - f0 < 90 && performance.now() - t0 < 40000) { await new Promise(r => requestAnimationFrame(r)); const fr = window.__fr - f0; if (hitFrame == null && z.hp < hp0 - .01) early++; hpBefore.push([fr, Math.round(z.hp)]); if (hitFrame != null && fr > hitFrame - f0 + 4) break; }
  t.Z.onHitFx = old; return { wid, tc, contactAfterFrames: hitFrame == null ? null : hitFrame - f0, contactAfterS: hitFrame == null ? null : +((hitFrame - f0) / 60).toFixed(3), handFwdAtContact: hand, hpLoss: Math.round(hp0 - z.hp), damagedBeforeContact: early, kb: z.vel ? [+z.vel.x.toFixed(2), +z.vel.z.toFixed(2)] : null, anim: z.curName, hurtT: +(z.hurtT || 0).toFixed(2), melee: t.S.lastMelee }; }, { wid });
const out = { timing: [], reach: [] };
await place(1.0, 0, Math.PI / 2);
for (const w of ['fists', 'bat', 'machete', 'axe']) { await place(1.0, 0, Math.PI / 2); const r = await swing(w); log('timing', JSON.stringify(r)); out.timing.push(r); }
// reach / facing: fists at 2.6 m (old code hit this), 1.4 m, behind, and 60 degrees off (soft lock)
for (const [name, dx, dz, ry] of [['far 2.6m', 2.6, 0, Math.PI / 2], ['near 1.0m', 1.0, 0, Math.PI / 2], ['behind 1.0m', -1.0, 0, Math.PI / 2], ['60deg off 1.1m (soft lock turns, then hits)', 1.1 * Math.cos(Math.PI / 3), 1.1 * Math.sin(Math.PI / 3), Math.PI / 2], ['120deg off 1.0m', -.5, .87, Math.PI / 2]]) { await place(dx, dz, ry); const r = await swing('fists'); const ryAfter = await p.evaluate(() => +window.__mpTown.me.ry.toFixed(2)); const row = { name, hit: r.contactAfterFrames != null, ryAfter, ...r }; log('reach', name, JSON.stringify({ hit: row.hit, f: row.contactAfterFrames })); out.reach.push(row); }
fs.writeFileSync(OUT + 'melee.json', JSON.stringify(out, null, 1));
// blood burst + impact screenshot: bat on a zombie, freeze game time a few frames after contact and capture
await place(1.0, 0, Math.PI / 2);
await p.evaluate(() => { const t = window.__mpTown; t.equipWeapon('bat'); t.setCam && t.setCam(Math.PI / 2 + 1.45, .1, 3.2); window.__shotFr = null; });
await p.waitForTimeout(800);
await p.evaluate(async () => { const t = window.__mpTown; const z = t.Z.zombies.find(q => q.__qa); const old = t.Z.onHitFx; let fr0 = null; t.Z.onHitFx = (...a) => { if (fr0 == null) fr0 = window.__fr; return old && old(...a); }; t.swingHit(); const t0 = performance.now(); while (performance.now() - t0 < 60000) { await new Promise(r => requestAnimationFrame(r)); if (fr0 != null && window.__fr - fr0 >= 8) break; } window.__MP_DTCAP = 1e-6; t.Z.onHitFx = old; });
await p.waitForTimeout(1200); log('fx', JSON.stringify(await p.evaluate(() => window.__mpTown.FX.stats()))); await p.screenshot({ path: OUT + 'melee-bat-contact.png', timeout: 120000 });
await p.evaluate(() => { window.__MP_DTCAP = 1 / 60; });
// gun: pistol body + head, wall sparks, kick
await place(7, 0, Math.PI / 2);
const gun = await p.evaluate(async () => { const t = window.__mpTown; t.equipWeapon('pistol'); t.GS.mag.pistol = 12; await new Promise(r => setTimeout(r, 400)); const z = t.Z.zombies.find(q => q.__qa); const AG = t.AG; const P0 = AG.cam.pitch; if (!AG._o) AG._o = AG.aimRay; const aimAt = (y) => { AG.aimRay = function () { const ray = AG._o.call(AG, 1, true); ray.origin.set(t.me.x, 1.3, t.me.z); ray.direction.set(z.root.position.x - t.me.x, y - 1.3, z.root.position.z - t.me.z).normalize(); ray.near = 0; return ray; }; };
  const fire = async () => { t.GS.cd = 0; t.GS.rl = 0; t.GS.mag.pistol = 12; const b0 = t.FX.stats().blood; const pit = AG.cam.pitch; t.fireGun(); return { shot: t.S.lastShot, blood: t.FX.stats().blood - b0, pitchKick: +(AG.cam.pitch - pit).toFixed(4), trauma: t.FX.stats().trauma }; };
  aimAt(1.1); const body = await fire(); await new Promise(r => setTimeout(r, 500)); aimAt(1.62); const head = await fire(); await new Promise(r => setTimeout(r, 300));
  // wall: shoot at the building beside the road
  AG.aimRay = function () { const ray = AG._o.call(AG, 1, true); ray.origin.set(t.me.x, 1.3, t.me.z); ray.direction.set(0, 0, -1); ray.near = 0; return ray; }; const s0 = t.FX.stats().sparks; t.GS.cd = 0; t.fireGun(); const wall = { sparks: t.FX.stats().sparks - s0, end: t.S.lastShot };
  AG.aimRay = AG._o; return { body, head, wall, zhp: z.hp }; });
log('gun', JSON.stringify(gun)); out.gun = gun; fs.writeFileSync(OUT + 'melee.json', JSON.stringify(out, null, 1));
log('errors', JSON.stringify(errs.slice(0, 6)));
await p.__br.close();
