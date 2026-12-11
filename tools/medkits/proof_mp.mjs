// AQG-142 proof (online Quiet Falls): two clients in one PRIVATE test room (BroadcastChannel relayed between two local Chromes;
// Supabase blocked; never the real lobby). Med kit in the hotbar + in hand (seen by the other player too), "Heal NAME" prompt,
// synced teammate heal, self-heal while moving, glowing world med kits, air-drop med loot, #touch untouched.
//   node tools/medkits/proof_mp.mjs 844x390 [port]
import fs from 'fs'; import { mk, enter, unhide, boot } from '../nightboss/lib.mjs';
const VP = process.argv[2] || '844x390', PORT = process.argv[3] || 5847;
const DIR = process.env.OUT || '/tmp/atq-medkits-proof/'; fs.mkdirSync(DIR, { recursive: true }); const OUT = DIR + 'mp-' + VP + '-';
const log = (...a) => console.log('[mp ' + VP + ']', ...a); const brs = []; let A = null, B = null; A = await mk(VP, () => B, brs); B = await mk(VP, () => A, brs);
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/texSubImage2D|Failed to load resource|net::ERR|supabase/i.test(m.text())) errs.push(n + ' console: ' + m.text().slice(0, 200)); }); }
let fails = 0; const ok = (n, v, d) => { if (!v) fails++; log(v ? 'OK  ' : 'FAIL', n, d !== undefined ? JSON.stringify(d).slice(0, 600) : ''); }; const R = {};
const TOUCH_SEL = ['#tAtk', '#tJump', '#tRun', '#tCrouch', '#tUse', '#tReload', '#tRoll', '#btnGren', '#stickBase'];
const touchRects = p => p.evaluate((sels) => Object.fromEntries(sels.map(s => { const e = document.querySelector(s); if (!e) return [s, null]; const r = e.getBoundingClientRect(); return [s, [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), getComputedStyle(e).display]]; })), TOUCH_SEL);
const tap = async (p, sel) => { const r = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView && e.scrollIntoView({ inline: 'center', block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel); if (!r) return false; await p.touchscreen.tap(r[0], r[1]); await p.waitForTimeout(350); return true; };
await Promise.all([boot(A, PORT), boot(B, PORT)]); const room = 'test-mk142-' + Date.now().toString(36);
await enter(A, 'QA Red', room); await A.waitForFunction(() => window.__mpTown && window.__mpTown.MK && window.__mpTown.me.av, null, { timeout: 240000 });
await enter(B, 'QA Blue', room); await B.waitForFunction(() => window.__mpTown && window.__mpTown.MK && window.__mpTown.me.av, null, { timeout: 240000 });
for (let i = 0; i < 60; i++) { const a = await A.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.av)), b = await B.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.av)); if (a && b) break; if (i === 59) log('peers never met'); await A.waitForTimeout(1500); }
await unhide(A); await unhide(B);
const touch0 = await touchRects(A);
// park both players side by side on open ground near spawn
await B.evaluate(() => { const t = window.__mpTown; t.me.hp = 40; t.me.prot = 900; /* proof only: no stray zombie bites skewing the HP numbers */ });
await A.evaluate(() => { const t = window.__mpTown; const have = t.bag.count('medkit'); if (have < 3) t.bag.give('medkit', 3 - have); else if (have > 3) t.bag.remove('medkit', have - 3); t.syncBagToSave && t.syncBagToSave(); t.me.hp = 100; t.me.prot = 900; });
await A.waitForTimeout(800);
// ---------- a) hotbar slot -> case in hand ----------
await tap(A, '#wbarToggle'); await tap(A, '#wbar .wslot[data-id="medkit"]'); await A.waitForTimeout(900);
const eqA = await A.evaluate(() => { const t = window.__mpTown; const m = t.GS.mesh && t.GS.mesh.children[0]; return { held: t.MK.isHeld(), shown: t.GS.shown, inHand: !!(m && m.userData && m.userData.medkit), slotEq: !!document.querySelector('#wbar .wslot.eq[data-id="medkit"]'), slotTxt: document.querySelector('#wbar .wslot[data-id="medkit"]')?.textContent, ammo: document.getElementById('ammoTxt')?.textContent, atk: document.getElementById('tAtk')?.textContent }; });
R.equipA = eqA; ok('Quiet Falls: tapping the Med kit slot puts the case in hand (GS.shown medkit, slot marked, "Med kit · x3" label)', eqA.held && eqA.shown === 'medkit' && eqA.inHand && eqA.slotEq && /x3/.test(eqA.slotTxt || '') && /Med kit/.test(eqA.ammo || ''), eqA);
await A.screenshot({ path: OUT + '1-medkit-equipped-hotbar.png' });
let seenByB = null; for (let i = 0; i < 20; i++) { seenByB = await B.evaluate(() => { const r = [...window.__mpTown.remotes.values()][0]; const m = r && r.gm && r.gm.children[0]; return { g: r && r.g, medInHand: !!(m && m.userData && m.userData.medkit) }; }); if (seenByB.g === 'medkit' && seenByB.medInHand) break; await B.waitForTimeout(500); }
ok('the other player sees the med kit in your hand (held id rides the 10 Hz state)', seenByB.g === 'medkit' && seenByB.medInHand, seenByB);
// ---------- d) teammate heal ----------
await A.evaluate(async () => { const t = window.__mpTown; });
const bPos = await B.evaluate(() => { const m = window.__mpTown.me; return { x: m.x, z: m.z }; });
await A.evaluate((b) => { const t = window.__mpTown; t.me.x = b.x + 1.6; t.me.z = b.z; }, bPos);
let seenHp = null; for (let i = 0; i < 30; i++) { seenHp = await A.evaluate(() => { const t = window.__mpTown; const [id, p] = [...t.net.peers.entries()][0]; const r = t.remotes.get(id); return { hp: p && p.s && p.s.hp, d: r ? Math.hypot(r.x - t.me.x, r.z - t.me.z) : null }; }); if (seenHp.hp === 40 && seenHp.d != null && seenHp.d < 2.6) break; await A.waitForTimeout(500); }
ok('wounded teammate health arrives over the net (state hp = 40) and they are within reach', seenHp.hp === 40 && seenHp.d < 2.8, seenHp);
await A.waitForTimeout(700);
const prompt = await A.evaluate(() => { const t = window.__mpTown; return { acts: t.gather().map(a => a.label), prompt: document.getElementById('prompt')?.textContent, target: t.MK.target && t.MK.target.name }; });
R.prompt = prompt; ok('"Heal QA Blue" prompt shows next to the wounded teammate', prompt.acts.includes('Heal QA Blue') && /Heal QA Blue/.test(prompt.prompt || '') && prompt.target === 'QA Blue', prompt);
await A.screenshot({ path: OUT + '2-heal-teammate-prompt.png' });
const b0 = await B.evaluate(() => window.__mpTown.me.hp);
await tap(A, '#tAtk');
let mid = null; for (let i = 0; i < 12; i++) { mid = await A.evaluate(() => { const t = window.__mpTown; const ui = document.getElementById('medHeal'); return { h: t.MK.healing && t.MK.healing.mate, bar: ui && ui.classList.contains('on') ? ui.textContent : '' }; }); if (/Healing QA Blue · [1-9]/.test(mid.bar)) break; await A.waitForTimeout(250); }
await A.screenshot({ path: OUT + '3-healing-teammate.png' });
ok('HIT next to them starts "Healing QA Blue · NN%"', !!mid.h && /Healing QA Blue/.test(mid.bar), mid);
let bAfter = null; for (let i = 0; i < 60; i++) { bAfter = await B.evaluate(() => ({ hp: window.__mpTown.me.hp, toast: document.getElementById('toast')?.textContent })); if (bAfter.hp > 80) break; await B.waitForTimeout(400); }
await B.screenshot({ path: OUT + '4-teammate-healed-guest.png' });
const aAfter = await A.evaluate(() => ({ meds: window.__mpTown.bag.count('medkit'), toast: document.getElementById('toast')?.textContent }));
R.mate = { b0, bAfter, aAfter }; ok('teammate heal syncs: their HP 40 -> 90 on their phone, "QA Red healed you +50 HP", 1 med kit used', b0 === 40 && Math.abs(bAfter.hp - 90) < .5 && /QA Red healed you \+50 HP/.test(bAfter.toast || '') && aAfter.meds === 2, R.mate);
ok('healer sees "You healed QA Blue +50 HP"', /You healed QA Blue \+50 HP/.test(aAfter.toast || ''), aAfter);
await A.screenshot({ path: OUT + '5-teammate-healed-host.png' });
await B.waitForTimeout(1200); const dup = await B.evaluate(() => window.__mpTown.me.hp); ok('the twice-sent heal event is applied once (no double heal)', Math.abs(dup - 90) < .5, dup);
// ---------- b) self heal while moving (QA Blue far away) ----------
await A.evaluate(() => { const t = window.__mpTown; t.me.x += 25; t.me.hp = 40; }); await A.waitForTimeout(1200);
await A.keyboard.down('KeyW'); await A.waitForTimeout(300); await tap(A, '#tAtk'); let key = 'KeyW';
const smp = []; for (let i = 0; i < 80; i++) { await A.waitForTimeout(250); if (i % 6 === 5) { await A.keyboard.up(key); key = key === 'KeyW' ? 'KeyS' : 'KeyW'; await A.keyboard.down(key); } const s = await A.evaluate(() => { const t = window.__mpTown; const ui = document.getElementById('medHeal'); return { hp: +t.me.hp.toFixed(1), x: +t.me.x.toFixed(2), z: +t.me.z.toFixed(2), sp: +(t.me.sp || 0).toFixed(2), bar: ui && ui.classList.contains('on') ? ui.textContent : '', heal: !!t.MK.healing }; }); smp.push(s); if (i === 3) await A.screenshot({ path: OUT + '6-self-heal-while-moving.png' }); if (i > 2 && !s.heal) break; }
await A.keyboard.up(key);
const during = smp.filter(s => s.bar); let path = 0; for (let i = 1; i < during.length; i++) path += Math.hypot(during[i].x - during[i - 1].x, during[i].z - during[i - 1].z);
R.self = { smp }; ok('self-heal: HP climbs 40 -> 90 while the player keeps walking (moved > 1.5 m during the heal)', Math.abs(smp[smp.length - 1].hp - 90) < .6 && during.length >= 2 && during[during.length - 1].hp > during[0].hp && path > 1.5, { path: +path.toFixed(2), during: during.map(s => [s.hp, s.x, s.z]) });
// ---------- c) world med kit pickups ----------
const sp = await A.evaluate(() => { const t = window.__mpTown; const S = t.MK.spots; return { n: S.length, hosp: S.filter(s => s.hosp).length, inside: S.filter(s => s.inside).length, first: S[0] && { id: S[0].id, x: S[0].x, z: S[0].z, y: S[0].y } }; });
R.spots = sp; ok('glowing world med kits are placed (hospital + houses / stores)', sp.n >= 10 && sp.hosp >= 1 && sp.inside >= 6, sp);
await A.evaluate((s) => { const t = window.__mpTown; t.me.x = s.x + 2.2; t.me.z = s.z + .4; }, sp.first); await A.waitForTimeout(2500);
const vis = await A.evaluate((id) => { const s = window.__mpTown.MK.spots.find(q => q.id === id); return { mesh: !!s.mesh, vis: !!(s.mesh && s.mesh.visible) }; }, sp.first.id);
ok('the world med kit is drawn (glowing case) when you are near', vis.mesh && vis.vis, vis);
// proof camera: look at the glowing case from 1.8 m for one screenshot (the game's own camera can sit behind an interior wall here)
await A.evaluate((s) => { const t = window.__mpTown; const gl = t.gl; gl._r0 = gl.render; gl.render = function (sc, c) { if (c === t.cam) { c.position.set(s.x + 1.5, s.y + 1.1, s.z + 1.0); c.lookAt(s.x, s.y + .2, s.z); c.updateMatrixWorld(); } return gl._r0.call(gl, sc, c); }; }, sp.first); await A.waitForTimeout(1500);
await A.screenshot({ path: OUT + '7-world-medkit-pickup.png' }); await A.evaluate(() => { const gl = window.__mpTown.gl; gl.render = gl._r0; });
const m0 = await A.evaluate(() => window.__mpTown.bag.count('medkit'));
await A.evaluate((s) => { const t = window.__mpTown; t.me.x = s.x; t.me.z = s.z; }, sp.first); await A.waitForTimeout(1500);
const m1 = await A.evaluate((id) => { const t = window.__mpTown; const s = t.MK.spots.find(q => q.id === id); return { n: t.bag.count('medkit'), gone: s.gone, vis: !!(s.mesh && s.mesh.visible), toast: document.getElementById('toast')?.textContent }; }, sp.first.id);
ok('walking onto it: +1 first-aid kit, it hides and respawns in ~2 min', m1.n === m0 + 1 && m1.gone > 100 && !m1.vis, { m0, m1 });
// ---------- c2) air drop med loot ----------
const roll = await A.evaluate(async () => { const m = await import('/src/mp/town/supplyDrop.js'); const L = m.rollLoot('test-crate', []); return L.items.filter(([id]) => id === 'medkit' || id === 'bandage'); });
ok('every air drop crate rolls 2 med kits + 3 bandages', JSON.stringify(roll) === JSON.stringify([['medkit', 2], ['bandage', 3]]), roll);
const before = await A.evaluate(() => ({ mk: window.__mpTown.bag.count('medkit'), bd: window.__mpTown.bag.count('bandage') }));
const cid = await A.evaluate(() => { const t = window.__mpTown; const SD = t.SD; if (!SD) return null; const isH = SD.isHost(); let id = null; if (isH) id = SD.spawn(0, { fall: 1 }); return { id, host: isH }; });
let crate = cid; if (cid && !cid.host) { const id = await B.evaluate(() => window.__mpTown.SD.spawn(0, { fall: 1 })); crate = { id, host: false }; }
await A.waitForTimeout(4000);
const opened = await A.evaluate((id) => { const t = window.__mpTown; const C = t.SD.live.get(id); if (!C) return { err: 'no crate', ids: [...t.SD.live.keys()] }; t.me.x = C.x + .8; t.me.z = C.z; t.SD.request(C); return { ok: 1 }; }, crate && crate.id);
for (let i = 0; i < 20; i++) { await A.waitForTimeout(500); const n = await A.evaluate(() => window.__mpTown.bag.count('medkit')); if (n > before.mk) break; }
const after = await A.evaluate(() => ({ mk: window.__mpTown.bag.count('medkit'), bd: window.__mpTown.bag.count('bandage'), toast: document.getElementById('toast')?.textContent }));
R.drop = { before, after, opened, crate }; ok('opening an air drop adds +2 med kits and +3 bandages', after.mk === before.mk + 2 && after.bd === before.bd + 3, R.drop);
await A.screenshot({ path: OUT + '8-airdrop-meds.png' });
const touch1 = await touchRects(A); ok('#touch buttons unchanged (same rects before / after all med kit actions)', JSON.stringify(touch0) === JSON.stringify(touch1), { touch0, touch1 });
log('errors', JSON.stringify(errs.slice(0, 8))); ok('no page / console errors', errs.length === 0, errs.slice(0, 6));
fs.writeFileSync(OUT + 'results.json', JSON.stringify({ R, errs: errs.slice(0, 10), fails }, null, 1)); log(fails ? fails + ' FAILED' : 'ALL OK'); await Promise.all(brs.map(b => b.close())); process.exit(fails ? 1 : 0);
