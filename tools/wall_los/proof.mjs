// AQG-141 proof: zombies cannot spit / bite through house walls, and crouch stealth vs gunfire noise. Local only: private solo test room,
// Supabase blocked (nothing leaves the box). Needs `npx vite --port 5541` running in this worktree.
//   node tools/wall_los/proof.mjs [852x393] [5541]      -> screenshots + summary.json in $OUT (default /tmp/atq-wall-los-proof/)
import { mkdirSync, writeFileSync } from 'fs';
import { mk, boot, enter, unhide } from '../nightboss/lib.mjs';
const VP = process.argv[2] || '852x393', PORT = process.argv[3] || 5541; const OUT = process.env.OUT || '/tmp/atq-wall-los-proof/'; mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log('[wall-los]', ...a); const brs = []; const A = await mk(VP, null, brs);
const errs = []; A.on('pageerror', e => errs.push('pageerror: ' + e.message)); A.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
const R = { checks: {} }; const ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; log((v ? 'PASS ' : 'FAIL ') + k, JSON.stringify(info)); };
await boot(A, PORT); await enter(A, 'QA Walls', 'test-wall-' + Date.now().toString(36));
await A.waitForFunction(() => window.__mpTown && window.__mpTown.Z && window.__mpTown.me && window.__mpTown.me.av, null, { timeout: 240000 }); log('in town');
await A.waitForTimeout(2500);

// ---- set up: quiet day, no spawns, pick a house, stand just inside its solid back wall ----
const setup = await A.evaluate((ONLY) => {
  const T = window.__mpTown, Z = T.Z, W = T.W, col = W.col; window.__MP_DTCAP = .5; T.setDay(.35);
  Z.setTarget && Z.setTarget(0); Z.mpCap = () => 0; Z.setHorde && Z.setHorde(false);
  for (const z of Z.zombies.slice()) if (!z._keepBody && !z.victim) Z.dropZ(z);
  T.me.hp = 100; T.me.prot = 0; T.me.dead = 0;
  // an enterable house (building.js) with one front door: wall opposite the door is solid
  const cands = W.enterable.filter(b => b.kind === 'house' && b.rect && b.doors && b.doors.length && (!ONLY || b.id === ONLY));
  const pick = [];
  for (const b of cands) { const r = b.rect, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    for (const n of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (b.doors.some(D => (n[0] ? Math.abs(D.x - (n[0] > 0 ? r.x1 : r.x0)) < .4 : Math.abs(D.z - (n[1] > 0 ? r.z1 : r.z0)) < .4))) continue; // a solid wall with no door in it
    const wallC = n[0] ? [n[0] > 0 ? r.x1 : r.x0, cz] : [cx, n[1] > 0 ? r.z1 : r.z0];
    // player 1.0 m inside the outer face, walker .55 m outside, spitter 8 m outside
    const P = [wallC[0] - n[0] * 1.0, wallC[1] - n[1] * 1.0], M = [wallC[0] + n[0] * .55, wallC[1] + n[1] * .55], SP = [wallC[0] + n[0] * 7, wallC[1] + n[1] * 7];
    if (col.hit(P[0], P[1], .35) || col.hit(M[0], M[1], .32) || col.hit(SP[0], SP[1], .4)) continue;
    if (col.los(M[0], M[1], P[0], P[1]) || col.los(SP[0], SP[1], P[0], P[1])) continue; // must really have the wall in between
    const O = [wallC[0] + n[0] * .6, wallC[1] + n[1] * .6]; if (!ONLY && (!col.los(SP[0], SP[1], O[0], O[1]) || T.Z.houseAt(SP[0], SP[1]) || T.Z.houseAt(M[0], M[1]))) continue; // ...and ONLY that wall (open ground behind it)
    pick.push({ id: b.id, n, wallC, P, M, SP, rect: r, doors: b.doors.map(D => [+D.x.toFixed(2), +D.z.toFixed(2)]) }); } if (pick.length > 2) break; }
  return { n: cands.length, pick };
}, process.env.HOUSE || null);
log('setup', JSON.stringify({ n: setup.n, pick: setup.pick[0] }));
const H = setup.pick[0]; if (!H) { console.log('no house found'); process.exit(2); }
R.house = H;

// helpers in page
await A.evaluate((H) => {
  const T = window.__mpTown, Z = T.Z;
  window.__wl = { pins: [], H };
  const loop = () => { const L = window.__wl; for (const z of Z.zombies.slice()) { if (z._keepBody || z.victim || z.dead) continue; if (!z._wlTest) { Z.dropZ(z); continue; } const pin = z._wlPin; if (pin) { z.root.position.x = pin[0]; z.root.position.z = pin[1]; } } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  window.__wlSpawn = (x, z, kind, chase, pin) => { const c = Z.spawnAt(x, z, { kind, force: true, chase }); if (!c) return null; c._wlTest = true; if (pin) c._wlPin = [x, z]; c.cd = 0; return c.sid || true; };
  window.__wlClear = () => { for (const z of Z.zombies.slice()) if (z._wlTest) Z.dropZ(z); };
  window.__wlHP = () => ({ hp: T.me.hp, dead: T.me.dead });
  window.__wlHurts = []; const k0 = T.FX.kick.bind(T.FX); T.FX.kick = (...a) => { window.__wlHurts.push({ t: performance.now() | 0, hp: T.me.hp, st: (new Error().stack || '').split('\n').slice(2, 6).map(l => l.trim().replace(/https?:\/\/[^/]+/, '').slice(0, 90)) }); return k0(...a); };
}, H);

const place = (pos, yaw, pitch, dist) => A.evaluate(([pos, yaw, pitch, dist]) => { const T = window.__mpTown; T.setPos(pos[0], pos[1]); T.me.ry = yaw; T.setCam(yaw, pitch, dist); T.me.hp = 100; T.me.prot = 0; T.me.dead = 0; }, [pos, yaw, pitch, dist]);
const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const outYaw = Math.atan2(H.n[0], H.n[1]); // facing out through the back wall
/** wait (game time runs slower than wall time on the software GPU) until every queued glob was fired and none is still in the air */
async function settleGlobs(minMs = 600, maxMs = 12000) { await A.waitForTimeout(minMs); const t0 = Date.now(); while (Date.now() - t0 < maxMs) { const n = await A.evaluate(() => { const fx = window.__mpTown.scene.userData._zedFx; return (window.__wlPending || 0) + (fx ? fx.globs.filter(g => g.m.visible).length : 0); }); if (!n) return true; await A.waitForTimeout(250); } return false; }
/** a fixed overview render (outside, above the wall, looking down at it and into the house) straight from the game renderer, HUD added on top as text */
async function overview(file, back = 6, up = 7.5, side = 2.5) {
  const url = await A.evaluate(([H, back, up, side]) => { const T = window.__mpTown, n = H.n, lat = [-n[1], n[0]]; const c = T.cam.clone();
    c.position.set(H.wallC[0] + n[0] * back + lat[0] * side, up, H.wallC[1] + n[1] * back + lat[1] * side); c.lookAt(H.P[0] - n[0] * 1.2, 0.6, H.P[1] - n[1] * 1.2); c.updateMatrixWorld(true);
    if (H.roofs === undefined) { H.roofs = []; } const b = T.insideB(T.me.x, T.me.z); const roof = b && b.roof; const rv = roof ? roof.visible : null; if (roof) roof.visible = false;
    T.gl.render(T.scene, c); const u = T.gl.domElement.toDataURL('image/png'); if (roof) roof.visible = rv; return u; }, [H, back, up, side]);
  writeFileSync(OUT + file, Buffer.from(url.split(',')[1], 'base64')); }

// =============== (a) projectiles: 6 acid globs fired straight at the player through the wall (Keem's clip) ===============
await place(H.P, outYaw, -.15, 2.4);
await A.evaluate((H) => window.__wlSpawn(H.SP[0], H.SP[1], 'spitter', true, true), H);
await A.waitForTimeout(800);
const a0 = await A.evaluate(() => Object.assign({}, window.__mpTown.Z.losStats(), window.__wlHP()));
await A.evaluate(async () => { const K = await import('/src/game/zedKinds.js'); const T = window.__mpTown, z = T.Z.zombies.find(q => q._wlTest && q.spitter);
  window.__wlFire = (n) => { window.__wlPending = n; for (let i = 0; i < n; i++) setTimeout(() => { window.__wlPending--; if (!z.dead) (z.root.updateMatrixWorld(true), K.spitAcid(T.scene, z, { x: T.me.x, y: 1.15, z: T.me.z }, null)); }, i * 380); }; window.__wlFire(6); });
await A.waitForTimeout(700); await unhide(A);
// view from outside above the wall so the splats / puddles on the wall are visible
await A.evaluate((H) => { const T = window.__mpTown; T.setCam(Math.atan2(-H.n[0], -H.n[1]) + .6, -.55, 7.5); }, H);
await A.waitForTimeout(900); await overview('01a-spit-in-flight-overview.png', 10.5, 8, 3.5);
await settleGlobs(300); await overview('01b-spit-splatted-on-exterior-wall-overview.png', 10.5, 8, 3.5);
const a1 = await A.evaluate(() => Object.assign({}, window.__mpTown.Z.losStats(), window.__wlHP()));
ok('a_spit_splats_on_exterior_wall', a1.wallSplat - a0.wallSplat >= 6 && a1.globHits === a0.globHits, { splats: a1.wallSplat - a0.wallSplat, globHits: a1.globHits - a0.globHits, lastSplat: a1.lastSplat });
ok('a_spit_zero_damage_inside', a1.hp === 100 && !a1.dead, { hp: a1.hp });
// spitter AI left alone (not pinned) for 6 s behind the wall: it must never wind up a spit through it
await A.evaluate(() => { const z = window.__mpTown.Z.zombies.find(q => q._wlTest && q.spitter); z._wlPin = null; z.cd = 0; });
const visGlobs = () => A.evaluate(() => { const fx = window.__mpTown.scene.userData._zedFx; return fx ? fx.globs.filter(g => g.m.visible).length : 0; });
let aiGlobs = 0; const a2s = await A.evaluate(() => window.__mpTown.Z.losStats());
for (let i = 0; i < 12; i++) { await A.waitForTimeout(500); aiGlobs = Math.max(aiGlobs, await visGlobs()); const sp = await A.evaluate(() => { const T = window.__mpTown, z = T.Z.zombies.find(q => q._wlTest && q.spitter); return z ? { los: T.Z.canReach(z.root.position, T.me), x: z.root.position.x, z: z.root.position.z } : null; }); if (sp && sp.los) { await A.evaluate(() => { const z = window.__mpTown.Z.zombies.find(q => q._wlTest && q.spitter); z._wlPin = [z.root.position.x, z.root.position.z]; }); break; } }
const a2 = await A.evaluate(() => Object.assign({}, window.__mpTown.Z.losStats(), window.__wlHP()));
ok('a_spitter_ai_holds_fire_behind_wall', a2.hp === 100 && a2.globHits === a1.globHits, { hp: a2.hp, seekFrames: a2.spitSeek - a2s.spitSeek, held: a2.spitHeld, visibleGlobsSeen: aiGlobs });
await A.evaluate(() => window.__wlClear());

// =============== (b) melee: walkers / a tank pinned right against the outside of the wall (within bite range) ===============
await place(H.P, outYaw, -.15, 2.4);
const mel = await A.evaluate((H) => { const n = H.n, lat = [-n[1], n[0]]; const out = []; for (const [k, o] of [['walker', 0], ['runner', .7], ['tank', -.8]]) { const x = H.M[0] + lat[0] * o + n[0] * (k === 'tank' ? .15 : 0), z = H.M[1] + lat[1] * o + n[1] * (k === 'tank' ? .15 : 0); out.push([k, window.__wlSpawn(x, z, k, true, true), Math.hypot(x - window.__mpTown.me.x, z - window.__mpTown.me.z).toFixed(2)]); } return out; }, H);
log('melee spawned', JSON.stringify(mel));
await A.evaluate(() => { window.__wlHurts.length = 0; });
await A.waitForTimeout(800); await unhide(A);
await A.evaluate((H) => { const T = window.__mpTown; T.setCam(Math.atan2(-H.n[0], -H.n[1]) + .6, -.55, 7.5); }, H);
await A.waitForTimeout(1200); await overview('02-melee-zombies-blocked-by-wall-overview.png', 4.5, 6.5, 2.5);
await A.waitForTimeout(5400);
const b1 = await A.evaluate(() => { const T = window.__mpTown; return Object.assign({}, T.Z.losStats(), window.__wlHP(), { zs: T.Z.zombies.filter(q => q._wlTest).map(q => ({ k: q.kind, d: +Math.hypot(q.root.position.x - T.me.x, q.root.position.z - T.me.z).toFixed(2), st: q.st, anim: q.curName })) }); });
R.hurtsB = await A.evaluate(() => window.__wlHurts.slice(-6)); await A.evaluate(() => { window.__wlHurts.length = 0; });
ok('b_melee_zero_damage_through_wall', b1.hp === 100 && !b1.dead, { hp: b1.hp, zombies: b1.zs, meleeBlocked: b1.meleeBlocked });
await A.evaluate(() => { const T = window.__mpTown; T.setCam(T.me.ry, -.15, 2.4); }); await A.waitForTimeout(400);
await A.screenshot({ path: OUT + '03-player-safe-inside-hud.png' });
await A.evaluate(() => window.__wlClear());

// =============== control: the same walker / spit in the open DOES hurt (the test is not passing trivially) ===============
const openP = [H.SP[0] + H.n[0] * 4, H.SP[1] + H.n[1] * 4];
const ctl = await A.evaluate(async ([P, n]) => { const T = window.__mpTown, col = T.W.col; let best = null; for (let r = 0; r < 40 && !best; r++) for (let a = 0; a < 12 && !best; a++) { const x = P[0] + Math.cos(a * .52) * r, z = P[1] + Math.sin(a * .52) * r; if (col.hit(x, z, 1.2) || col.hit(x, z + .9, .5) || col.hit(x, z + 8, .6) || col.hit(x, z + 6, .6) || T.Z.houseAt(x, z) || T.Z.houseAt(x, z + 8)) continue; if (col.los(x, z, x, z + 8.5)) best = [x, z]; } return best; }, [openP, H.n]);
await place(ctl, 0, -.2, 3);
await A.evaluate((P) => window.__wlSpawn(P[0], P[1] + .9, 'walker', true, true), ctl);
await A.waitForTimeout(3500);
const c1 = await A.evaluate(() => window.__wlHP());
await A.evaluate(() => window.__wlClear()); await place(ctl, 0, -.2, 3);
await A.evaluate((P) => window.__wlSpawn(P[0], P[1] + 8, 'spitter', true, true), ctl); await A.waitForTimeout(1000);
const c2s = await A.evaluate(() => window.__mpTown.Z.losStats());
await A.evaluate(async () => { const K = await import('/src/game/zedKinds.js'); const T = window.__mpTown, z = T.Z.zombies.find(q => q._wlTest && q.spitter); z.cd = 99; window.__wlPending = 3; for (let i = 0; i < 3; i++) setTimeout(() => { window.__wlPending--; z.root.updateMatrixWorld(true); K.spitAcid(T.scene, z, { x: T.me.x, y: 1.15, z: T.me.z }, null); }, i * 400); });
const trace = A.evaluate(() => new Promise(res => { const T = window.__mpTown, fx = T.scene.userData._zedFx, L = []; const t0 = performance.now(); const f = () => { const v = fx.globs.filter(g => g.m.visible).map(g => [+g.m.position.x.toFixed(2), +g.m.position.y.toFixed(2), +g.m.position.z.toFixed(2)]); if (v.length) L.push(v[0]); if (performance.now() - t0 < 1200) requestAnimationFrame(f); else res({ L: L.filter((_, i) => i % 3 === 0).slice(0, 30), me: [T.me.x, T.me.z, T.me.hp, T.me.prot, T.S.roll] }); }; requestAnimationFrame(f); }));
await settleGlobs(400); R.ctlTrace = await trace;
R.ctlSpitStats = { before: c2s, after: await A.evaluate(() => window.__mpTown.Z.losStats()) };
const c2 = await A.evaluate(() => window.__wlHP());
ok('control_open_ground_melee_and_spit_do_hurt', c1.hp < 100 && c2.hp < 100, { meleeHp: c1.hp, spitHp: c2.hp, at: ctl });
await A.evaluate(() => window.__wlClear());

// =============== (c) crouch stealth vs gunfire ===============
// a wandering walker 3.2 m outside the wall (inside the old "< 5 m always notices" radius), player inside, crouched and still
await place(H.P, outYaw, -.15, 2.4);
await A.evaluate(() => { const T = window.__mpTown; T.shim.state.crouch = true; T.bag.give('pistol', 1); T.bag.add('ammo_light', 30); T.equipWeapon('pistol'); });
const wpos = [H.wallC[0] + H.n[0] * 2.2, H.wallC[1] + H.n[1] * 2.2];
await A.evaluate((P) => window.__wlSpawn(P[0], P[1], 'walker', false, true), wpos);
const sts = []; for (let i = 0; i < 10; i++) { await A.waitForTimeout(400); sts.push(await A.evaluate(() => { const z = window.__mpTown.Z.zombies.find(q => q._wlTest); return z ? z.st : null; })); }
await unhide(A); await A.screenshot({ path: OUT + '04-crouched-hidden-inside.png' });
const crouchUi = await A.evaluate(() => { const b = document.querySelector('#tCrouch'); return { crouch: window.__mpTown.shim.state.crouch, btnOn: !!(b && b.classList.contains('on')), noise: window.__mpTown.Z.noiseR({ crouch: true, spd: 3 }), walkNoise: window.__mpTown.Z.noiseR({ spd: 3 }), runNoise: window.__mpTown.Z.noiseR({ spd: 5 }) }; });
ok('c_crouched_stays_silent', sts.every(s => s === 'wander'), { states: sts, crouchUi, dist: +Math.hypot(wpos[0] - H.P[0], wpos[1] - H.P[1]).toFixed(2) });
// now fire the pistol (46 m gunshot noise): the walker must come to investigate
await A.evaluate(() => { const T = window.__mpTown; T.GS.cd = 0; T.GS.rl = 0; T.fireGun(); });
await A.waitForTimeout(400);
const afterShot = await A.evaluate(() => { const z = window.__mpTown.Z.zombies.find(q => q._wlTest); return z ? { st: z.st, look: z.look } : null; });
ok('c_gunshot_alerts_nearby_zombie', afterShot && (afterShot.st === 'look' || afterShot.st === 'chase'), afterShot);
await A.evaluate(() => window.__wlClear());
// fairness: crouched in the open with a clear line, a walker 6 m away still spots you
await place(ctl, 0, -.2, 3); await A.evaluate(() => { window.__mpTown.shim.state.crouch = true; });
await A.evaluate((P) => window.__wlSpawn(P[0], P[1] + 6, 'walker', false, true), ctl);
let seen = null; for (let i = 0; i < 8 && seen !== 'chase'; i++) { await A.waitForTimeout(300); seen = await A.evaluate(() => { const z = window.__mpTown.Z.zombies.find(q => q._wlTest); return z ? z.st : null; }); }
ok('c_direct_line_of_sight_still_spots_crouched', seen === 'chase', { st: seen });
await A.screenshot({ path: OUT + '05-crouched-open-spotted.png' });
await A.evaluate(() => { window.__wlClear(); window.__mpTown.shim.state.crouch = false; });

R.pass = Object.values(R.checks).every(c => c.pass); R.errs = errs.slice(0, 12);
writeFileSync(OUT + 'summary.json', JSON.stringify(R, null, 2));
log('RESULT', R.pass ? 'ALL PASS' : 'FAIL', 'errs', JSON.stringify(R.errs));
await Promise.all(brs.map(b => b.close())); process.exit(R.pass ? 0 : 1);
