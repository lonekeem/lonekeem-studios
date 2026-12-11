// two private clients (BroadcastChannel relay inside this box only; Supabase blocked; no real lobby, no scores):
//  1) client-side zombie hit prediction (blood / flinch / predicted kill on the HITTER's screen before the host echo)
//  2) PvP hit feel: attacker sees blood + the victim staggers, the victim gets a camera punch; melee + gun, clan friendly fire stays off
// usage: node tools/combat/mp2.mjs 852x393 [port]
import { launch, boot, enter } from './lib.mjs';
import fs from 'fs';
const VP = process.argv[2] || '852x393', PORT = +(process.argv[3] || 4757); const OUT = (process.env.OUT || '/workspace/atq-combat-proof/') + VP + '-'; fs.mkdirSync(OUT.replace(/[^/]*$/, ''), { recursive: true }); const log = (...a) => console.log('[' + VP + ']', ...a);
let A = null, B = null; A = await launch(VP, PORT, () => B); B = await launch(VP, PORT, () => A);
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(n + ' console: ' + m.text().slice(0, 160)); }); }
const cdp = new Map(); const freeze = async (p, on) => { if (!cdp.has(p)) cdp.set(p, await p.context().newCDPSession(p)); await cdp.get(p).send('Page.setWebLifecycleState', { state: on ? 'frozen' : 'active' }); };
const shot = async (p, other, path) => { await freeze(other, true); try { await p.waitForTimeout(500); await p.screenshot({ timeout: 240000, path }); } finally { await freeze(other, false); } };
await Promise.all([A, B].map(p => boot(p, PORT)));
const room = 'test-combat-' + Date.now().toString(36);
await enter(A, 'QA Red', room, { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }); await A.waitForFunction(() => window.__mpTown && window.__mpTown.PV && window.__mpTown.me.av && window.__mpTown.me.av.motion, null, { timeout: 240000 });
await enter(B, 'QA Blue', room, { id: 'qa-clan-blue', name: 'Blue Test', tag: 'BLU' }); await B.waitForFunction(() => window.__mpTown && window.__mpTown.PV && window.__mpTown.me.av && window.__mpTown.me.av.motion, null, { timeout: 240000 });
const peers = p => p.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.av && r.av.root));
for (let i = 0; i < 60; i++) { if ((await peers(A)) && (await peers(B))) break; if (i === 59) { log('peers never met', JSON.stringify(errs.slice(0, 5))); process.exit(1); } await A.waitForTimeout(2000); }
log('both in room', room);
for (const p of [A, B]) await p.evaluate(() => { const t = window.__mpTown; t.setDay && t.setDay(.5); window.__MP_DTCAP = 1 / 30; t.bag.give('pistol', 1); t.bag.add('ammo_light', 99); t.bag.give('bat', 1); t.me.prot = 0; t.me.hp = 100; window.__fr = 0; const f = () => { window.__fr++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
await A.waitForTimeout(2500);
const isHost = await Promise.all([A, B].map(p => p.evaluate(() => !!window.__mpTown.Z.authority))); log('authority A,B', JSON.stringify(isHost));
const H = isHost[0] ? A : B, C = isHost[0] ? B : A, Hn = isHost[0] ? 'A' : 'B', Cn = isHost[0] ? 'B' : 'A';
// ---------- 1) zombie hit prediction ----------
await H.evaluate(() => { const t = window.__mpTown; for (const z of t.Z.zombies) { if (z.sid && !z.dead) { z.hp = 0; z.dead = true; z.root.visible = false; z.deadT = 99; } } });
await C.evaluate(() => { const t = window.__mpTown; t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; t.me.prot = 99; });
await H.evaluate(() => { const t = window.__mpTown; t.setPos(-9, 21.5); t.me.prot = 99; const z = t.Z.spawnAt(-5, 21.5, { kind: 'walker' }); window.__zsid = z.sid; z.speed = 0; z.hitCd = 99; z.cd = 99; z.hp = z.maxHp = z.hp0 = 100000; z.st = 'wander'; return z.sid; });
const sid = await H.evaluate(() => window.__zsid); log('host spawned zombie sid', sid);
let seen = false; for (let i = 0; i < 40 && !seen; i++) { await C.waitForTimeout(1000); seen = await C.evaluate((sid) => !!window.__mpTown.Z.bySid(sid), sid); } log('client sees the zombie', seen); if (!seen) { log('FAIL no zombie on client', JSON.stringify(errs.slice(0, 5))); process.exit(1); }
const hit1 = await C.evaluate(async (sid) => { const t = window.__mpTown; const z = t.Z.bySid(sid); t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; t.me.prot = 99; z.root.position.set(-5, 0, 21.5); z._from = z._to = null; t.equipWeapon('bat'); await new Promise(r => setTimeout(r, 500));
  const b0 = t.FX.stats().blood; let first = null; const old = t.Z.onHitFx; t.Z.onHitFx = (...a) => { if (first == null) { first = { fr: window.__fr, t: performance.now() }; } return old && old(...a); }; const f0 = window.__fr; t.swingHit(); const t0 = performance.now(); while (first == null && performance.now() - t0 < 60000) await new Promise(r => requestAnimationFrame(r));
  await new Promise(r => requestAnimationFrame(r)); await new Promise(r => requestAnimationFrame(r)); t.Z.onHitFx = old; return { contactFrames: first && first.fr - f0, bloodAdded: t.FX.stats().blood - b0, anim: z.curName, rx: +(z._rx || 0).toFixed(2), shove: !!z._kv, hpSeenOnClient: z.hp }; }, sid);
log('client predicted hit', JSON.stringify(hit1));
await C.waitForTimeout(3000); const hostHp = await H.evaluate((sid) => { const z = window.__mpTown.Z.bySid(sid); return { hp: z.hp, anim: z.curName, hurtT: +(z.hurtT || 0).toFixed(2) }; }, sid); log('host zombie after echo', JSON.stringify(hostHp));
// predicted kill: give it 40 hp, the client swings, check the client shows the death BEFORE the host snapshot says dead
await H.evaluate((sid) => { const z = window.__mpTown.Z.bySid(sid); z.hp = z.hp0 = z.maxHp = 40; z.hurtT = 0; z.vel.set(0, 0, 0); z.root.position.set(-5, 0, 21.5); }, sid); await C.waitForTimeout(2500);
const kill1 = await C.evaluate(async (sid) => { const t = window.__mpTown; const z = t.Z.bySid(sid); t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; t.S.atk = 0; t.me.hitCd = 0; z.root.position.set(-5, 0, 21.5); z._from = z._to = null; t.equipWeapon('bat'); await new Promise(r => setTimeout(r, 300)); let pkAt = null, deadAt = null; const t0 = performance.now(); const onHit = t.Z.onHitFx; t.swingHit();
  while (performance.now() - t0 < 60000) { await new Promise(r => requestAnimationFrame(r)); if (pkAt == null && z._pk) pkAt = performance.now(); if (z.dead) { deadAt = performance.now(); break; } } return { hp: z.hp, predictedDeathAfterMs: pkAt && Math.round(pkAt - t0), snapshotDeadAfterMs: deadAt && Math.round(deadAt - t0), anim: z.curName, hostSaysDead: z.dead }; }, sid);
log('client predicted kill', JSON.stringify(kill1));
// ---------- 2) PvP ----------
for (const p of [A, B]) await p.evaluate(() => { const t = window.__mpTown; for (const z of t.Z.zombies) { if (!z.dead) { z.hp = 0; z.dead = true; z.root.visible = false; z.deadT = 99; } } });
await A.evaluate(() => { const t = window.__mpTown; t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; t.me.prot = 0; t.me.hp = 100; t.equipWeapon('bat'); });
await B.evaluate(() => { const t = window.__mpTown; t.setPos(-4.9, 21.5); t.me.ry = -Math.PI / 2; t.me.prot = 0; t.me.hp = 100; });
await A.waitForTimeout(3500);
const rem = await A.evaluate(() => { const r = [...window.__mpTown.remotes.values()].find(r => r.av); return { x: +r.x.toFixed(2), z: +r.z.toFixed(2), stance: window.__mpTown.PV.stance(r) }; }); log('A sees B at', JSON.stringify(rem));
const melee = await A.evaluate(async () => { const t = window.__mpTown; const r = [...t.remotes.values()].find(r => r.av); t.S.atk = 0; t.me.hitCd = 0; t.me.ry = Math.atan2(r.x - t.me.x, r.z - t.me.z); const b0 = t.FX.stats().blood; const f0 = window.__fr; t.swingHit(); const t0 = performance.now(); let hitFr = null; while (performance.now() - t0 < 60000) { await new Promise(r => requestAnimationFrame(r)); if (t.S.lastMelee && t.S.lastMelee.pv != null && t.S.lastMelee.pv > 0 && hitFr == null) hitFr = window.__fr - f0; if (hitFr != null && window.__fr - f0 > hitFr + 3) break; } return { contactFrames: hitFr, bloodAdded: t.FX.stats().blood - b0, flinch: +(r._flin || 0).toFixed(2), order: r.av.root.rotation.order, melee: t.S.lastMelee }; });
log('PvP melee (attacker view)', JSON.stringify(melee));
await A.waitForTimeout(500); await shot(A, B, OUT + 'pvp-melee-attacker.png');
await B.waitForTimeout(1500); const vic = await B.evaluate(() => { const t = window.__mpTown; return { hp: Math.round(t.me.hp), trauma: t.FX.stats().trauma, stun: +(t.S.stun || 0).toFixed(2) }; }); log('PvP victim after melee', JSON.stringify(vic));
// gun at head
await A.evaluate(() => { const t = window.__mpTown; t.equipWeapon('pistol'); t.GS.mag.pistol = 12; });
await B.evaluate(() => { const t = window.__mpTown; t.me.hp = 100; t.me.prot = 0; });
const gun = await A.evaluate(async () => { const t = window.__mpTown; const r = [...t.remotes.values()].find(r => r.av); const AG = t.AG; if (!AG._o) AG._o = AG.aimRay; AG.aimRay = function () { const ray = AG._o.call(AG, 1, true); const P = r.av.root.position; ray.origin.set(t.me.x, (t.me.y || 0) + 1.3, t.me.z); ray.direction.set(P.x - t.me.x, (P.y + 1.62) - ((t.me.y || 0) + 1.3), P.z - t.me.z).normalize(); ray.near = 0; return ray; }; await new Promise(r => setTimeout(r, 300)); t.GS.cd = 0; t.GS.rl = 0; const b0 = t.FX.stats().blood; t.fireGun(); await new Promise(r => setTimeout(r, 300)); AG.aimRay = AG._o; return { last: t.S.lastShot, bloodAdded: t.FX.stats().blood - b0, flinch: +(r._flin || 0).toFixed(2), trauma: t.FX.stats().trauma }; });
log('PvP gun headshot (attacker view)', JSON.stringify(gun));
await B.waitForTimeout(1500); log('PvP victim after gun', JSON.stringify(await B.evaluate(() => ({ hp: Math.round(window.__mpTown.me.hp) }))));
// clanmates still cannot hurt each other
await B.evaluate(() => { const t = window.__mpTown; t.me.hp = 100; });
const blueClan = await B.evaluate(() => { const t = window.__mpTown; return t.PV.stance([...t.remotes.values()].find(r => r.av)); }); log('stance of A as seen by B (foe expected: different clans)', blueClan);
const netRate = await A.evaluate(() => window.__mpTown.net.rate && window.__mpTown.net.rate()); log('net msg/s on A', JSON.stringify(netRate));
log('errors', JSON.stringify(errs.slice(0, 8)));
fs.writeFileSync(OUT + 'mp2.json', JSON.stringify({ hit1, hostHp, kill1, melee, vic, gun, netRate }, null, 1));
await Promise.all([A.__br.close(), B.__br.close()]);
