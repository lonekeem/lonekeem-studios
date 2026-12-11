// AQG-142 proof (Story / Survival): equip the Med kit from the bottom weapon bar (case visible in hand), heal while running,
// world med kit pickups + kill-drop + Survival med supply drop, and #touch untouched.   node tools/medkits/proof_story.mjs 844x390 [port]
import fs from 'fs'; import { chromium, devices } from 'playwright';
const VP = process.argv[2] || '844x390', PORT = process.argv[3] || 5847; const [VW, VH] = VP.split('x').map(Number); const mobile = VW < 1000;
const DIR = process.env.OUT || '/tmp/atq-medkits-proof/'; fs.mkdirSync(DIR, { recursive: true }); const OUT = DIR + 'story-' + VP + '-';
const log = (...a) => console.log('[story ' + VP + ']', ...a); let fails = 0; const R = {}; const ok = (n, v, d) => { if (!v) fails++; log(v ? 'OK  ' : 'FAIL', n, d !== undefined ? JSON.stringify(d).slice(0, 600) : ''); };
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const ctx = await br.newContext(mobile ? { viewport: { width: VW, height: VH }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent } : { viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
await ctx.route(/supabase\.co/, r => r.abort());
await ctx.addInitScript(() => { const at = Date.now() - 86400000; localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, hints: false })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at })); });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/texSubImage2D|Failed to load resource|net::ERR|supabase/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
const TOUCH_SEL = ['#tAtk', '#tJump', '#tRun', '#tCrouch', '#tUse', '#tReload', '#tRoll', '#btnGren', '#tSwap', '#stickBase'];
const touchRects = () => p.evaluate((sels) => Object.fromEntries(sels.map(s => { const e = document.querySelector(s); if (!e) return [s, null]; const r = e.getBoundingClientRect(); return [s, [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), getComputedStyle(e).display]]; })), TOUCH_SEL);
const loadStep = async (step) => { await p.goto(`http://127.0.0.1:${PORT}/?step=${step}&god&noprologue=1`, { waitUntil: 'domcontentloaded', timeout: 180000 }); await p.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running && window.__atq.game.player, null, { timeout: 240000 }); await p.waitForTimeout(2500);
  await p.evaluate(() => { const g = window.__atq.game; for (let i = 0; i < 60; i++) try { g.skipLine && g.skipLine(); } catch (e) { /* */ } g.cut = null; document.getElementById('dlg')?.classList.remove('on'); document.body.classList.remove('cine'); }); await p.waitForTimeout(800); };
await loadStep(0);
const touch0 = await touchRects(); R.touch0 = touch0;
// ---------- a) equip the Med kit from the bottom weapon bar ----------
await p.evaluate(() => { const g = window.__atq.game; g.save.meds = 3; g.hp = 35; g.paused = false; });
await p.waitForFunction(() => /x3/.test(document.querySelector('#wbar .wslot[data-id="medkit"]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
const slot = await p.evaluate(() => { const b = document.querySelector('#wbar .wslot[data-id="medkit"]'); return b ? { owned: !b.disabled, txt: b.textContent } : null; });
ok('weapon bar has a Med kit slot showing the count', slot && slot.owned && /Med kit/.test(slot.txt) && /x3/.test(slot.txt), slot);
// open the bar (toggle) then tap the Med kit slot — the same taps a player makes
const click = async (sel) => { const r = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView && e.scrollIntoView({ inline: 'center', block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel); if (!r) return false; if (mobile) await p.touchscreen.tap(r[0], r[1]); else await p.mouse.click(r[0], r[1]); await p.waitForTimeout(350); return true; };
await click('#wbarToggle'); await click('#wbar .wslot[data-id="medkit"]');
await p.waitForTimeout(700);
const eq = await p.evaluate(() => { const g = window.__atq.game; const m = g.hand && g.hand.children[0]; let wp = null; if (m) { const v = new (m.position.constructor)(); m.getWorldPosition(v); wp = [v.x, v.y, v.z].map(n => +n.toFixed(2)); } const pr = g.player.root.position; const vm = g.vm && g.vm.userData; return { held: !!g.medHeld, inHand: !!(m && m.userData && m.userData.medkit), handVis: !!(g.hand && g.hand.visible && m && m.visible), worldPos: wp, root: [pr.x, pr.y, pr.z].map(n => +n.toFixed(2)), vmId: vm && vm.id, slotEq: !!document.querySelector('#wbar .wslot.eq[data-id="medkit"]'), ammo: document.getElementById('ammoTxt')?.textContent }; });
R.equip = eq; ok('tapping the Med kit slot puts the first-aid case in the right hand (3rd person + viewmodel) and marks the slot', eq.held && eq.inHand && eq.handVis && eq.vmId === 'medkit' && eq.slotEq, eq);
ok('held case sits by the hand (0.4-1.6 m above the feet, < 0.8 m from the body)', eq.worldPos && eq.worldPos[1] - eq.root[1] > .4 && eq.worldPos[1] - eq.root[1] < 1.6 && Math.hypot(eq.worldPos[0] - eq.root[0], eq.worldPos[2] - eq.root[2]) < .8, eq);
// close-up camera on the hand for a proof shot (render loop keeps running)
await p.screenshot({ path: OUT + '1-medkit-equipped.png' });
// close-up: freeze the loop one frame, put the camera beside the right hand, render once, screenshot, resume
const shotClose = async (name) => { await p.evaluate(() => { const g = window.__atq.game; g._r0 = g.render; g.render = function () { const m = g.hand.children[0]; const V = m.position.constructor; const h = new V(); m.getWorldPosition(h); const P = g.player.root; const f = new V(Math.sin(P.rotation.y), 0, Math.cos(P.rotation.y)); const r = new V(f.z, 0, -f.x); const cam = g.camera; cam.position.copy(h).addScaledVector(f, .8).addScaledVector(r, -0.7); cam.position.y = h.y + .3; cam.lookAt(h.x, h.y + .05, h.z); cam.updateMatrixWorld(); g.renderer.render(g.scene, cam); }; }); await p.waitForTimeout(1500); await p.screenshot({ path: OUT + name }); await p.evaluate(() => { const g = window.__atq.game; g.render = g._r0; }); await p.waitForTimeout(300); };
await shotClose('1b-medkit-in-hand-closeup.png');
// ---------- b) heal while running ----------
const s0 = await p.evaluate(() => { const g = window.__atq.game, P = g.player.root.position; return { hp: g.hp, meds: g.save.meds, x: P.x, z: P.z }; });
await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft'); await p.waitForTimeout(400); let dirKey = 'KeyW';
// HIT: real touch tap on the attack button on phones, left mouse button on desktop
if (mobile) { await click('#tAtk'); } else { const c = await p.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.mouse.move(c[0], c[1]); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); }
const samples = []; for (let i = 0; i < 160; i++) { await p.waitForTimeout(250); if (i % 6 === 5) { await p.keyboard.up(dirKey); dirKey = dirKey === 'KeyW' ? 'KeyS' : 'KeyW'; await p.keyboard.down(dirKey); } if (i > 2 && await p.evaluate(() => !window.__atq.game.medCh)) break; samples.push(await p.evaluate(() => { const g = window.__atq.game, P = g.player.root.position; const ui = document.getElementById('medHeal'); return { t: performance.now() | 0, hp: +g.hp.toFixed(1), x: +P.x.toFixed(2), z: +P.z.toFixed(2), spd: +((g.state && g.state.spd) || 0).toFixed(2), bar: ui && ui.classList.contains('on') ? ui.textContent : '' }; })); if (i === 3) await p.screenshot({ path: OUT + '2-healing-while-running.png' }); }
await p.keyboard.up('ShiftLeft'); await p.keyboard.up(dirKey); await p.waitForTimeout(600);
await p.waitForFunction(() => !window.__atq.game.medCh, null, { timeout: 180000 }).catch(() => log('heal still running after 180 s')); /* swiftshader at 1280x800 runs the game clock slowly */
const s1 = await p.evaluate(() => { const g = window.__atq.game, P = g.player.root.position; return { hp: g.hp, meds: g.save.meds, x: P.x, z: P.z, held: !!g.medHeld }; });
R.heal = { s0, samples, s1 }; log('samples', JSON.stringify(samples));
const mid = samples.filter(s => s.bar); let moved = 0; for (let i = 1; i < samples.length; i++) moved += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
ok('HIT with the case in hand uses 1 med kit and heals +50 (35 -> 85)', s1.meds === s0.meds - 1 && Math.abs(s1.hp - Math.min(100, s0.hp + 50)) < .6, { s0, s1 });
ok('health climbs step by step DURING the heal while the player keeps moving (never frozen)', mid.length >= 3 && mid.some((s, i) => i > 0 && s.hp > mid[0].hp + 5 && Math.hypot(s.x - mid[0].x, s.z - mid[0].z) > .8) && moved > 3 && mid.every(s => s.spd > 1), { moved: +moved.toFixed(2), mid: mid.map(s => [s.hp, s.x, s.z, s.spd]) });
await shotClose('1c-medkit-closeup-after-heal.png');
ok('heal bar shows "Healing · NN%" during the heal', mid.some(s => /Healing · \d+%/.test(s.bar)), mid.map(s => s.bar));
const full = await p.evaluate(() => { const g = window.__atq.game; g.hp = g.maxHp; const before = g.save.meds; g.input.edge.atk = true; return before; }); await p.waitForFunction(() => /full/i.test(document.getElementById('toast')?.textContent || ''), null, { timeout: 20000 }).catch(() => {});
const fullAfter = await p.evaluate(() => ({ meds: window.__atq.game.save.meds, toast: document.getElementById('toast')?.textContent }));
ok('full health: HIT does not waste a med kit', fullAfter.meds === full && /full/i.test(fullAfter.toast || ''), fullAfter);
// ---------- c) world pickups ----------
const pk = await p.evaluate(async () => { const g = window.__atq.game; const P = g.player.root.position; const m0 = g.save.meds; g.addPickup({ kind: 'med', pos: [P.x + 2, .25, P.z] }); const pk = g.pickups[g.pickups.length - 1]; return { m0, kind: pk.l.kind, hasCase: !!pk.m }; });
await p.waitForTimeout(300); await p.evaluate(() => { const g = window.__atq.game; const pk = g.pickups[g.pickups.length - 1]; g.player.root.position.x = pk.mesh.position.x; g.player.root.position.z = pk.mesh.position.z; }); await p.waitForFunction((m0) => window.__atq.game.save.meds > m0, pk.m0, { timeout: 30000 }).catch(() => {});
const pk1 = await p.evaluate(() => window.__atq.game.save.meds);
ok('walking over a world med kit adds +1 (and the hotbar count follows)', pk1 === pk.m0 + 1, { before: pk.m0, after: pk1 });
const lootMeds = await p.evaluate(() => { const L = window.__atq.story ? null : null; return null; });
const storyMeds = await p.evaluate(async () => { const m = await import('/src/game/story.js'); return m.LOOT.filter(l => l.kind === 'med').length; });
ok('story chapters carry scavengeable med kits (LOOT kind med)', storyMeds >= 20, storyMeds);
// kill drops: force the 3.5% med roll
const kd = await p.evaluate(() => { const g = window.__atq.game; const r0 = Math.random; Math.random = () => .18; const before = g.pickups.length; try { g.dropLoot({ root: g.player.root }); } finally { Math.random = r0; } const pk = g.pickups[g.pickups.length - 1]; return { added: g.pickups.length - before, kind: pk && pk.l.kind }; });
ok('zombie kill drop can be a med kit', kd.added === 1 && kd.kind === 'med', kd);
// switch back to a gun from the bar: the case leaves the hand
await p.evaluate(() => window.__atq.game.equip('rifle')); await p.waitForTimeout(400);
const back = await p.evaluate(() => { const g = window.__atq.game; const m = g.hand && g.hand.children[0]; return { held: !!g.medHeld, cur: g.save.cur, medInHand: !!(m && m.userData && m.userData.medkit) }; });
ok('picking a weapon puts the case away', !back.held && back.cur === 'rifle' && !back.medInHand, back);
const touch1 = await touchRects(); R.touch1 = touch1;
ok('#touch buttons did not move / change (same rects before and after)', JSON.stringify(touch0) === JSON.stringify(touch1), { touch0, touch1 });
// ---------- Survival: med kits on Main Street + med supply drop after every 2nd cleared wave ----------
const sIdx = await p.evaluate(() => window.__atq.story.findIndex(s => s.survival)); await loadStep(sIdx);
const sv = await p.evaluate(() => { const g = window.__atq.game; return { meds: g.pickups.filter(pk => pk.l.kind === 'med' && pk.l.survMed).length, survival: !!(g.stepData && 'wave' in g.stepData) }; });
ok('Survival scatters med kits around Main Street', sv.survival && sv.meds >= 4, sv);
const drop = await p.evaluate(() => { const g = window.__atq.game; const D = g.stepData; D.wave = 2; D.left = 0; D.clear = false; for (const z of g.alive()) { z.hp = 0; z.dead = true; } const n0 = g.pickups.filter(pk => pk.l.medDrop).length; return { n0 }; });
await p.waitForTimeout(1200);
const drop1 = await p.evaluate(() => { const g = window.__atq.game; const d = g.pickups.filter(pk => pk.l.medDrop); return { n: d.length, amount: d[0] && d[0].l.n, toast: document.getElementById('toast')?.textContent }; });
ok('clearing wave 2 lands a Med supply drop (2 med kits) near the player', drop1.n === drop.n0 + 1 && drop1.amount === 2, drop1);
await p.evaluate(() => { const g = window.__atq.game; const pk = g.pickups.find(x => x.l.medDrop); g._m0 = g.save.meds; g.player.root.position.x = pk.mesh.position.x; g.player.root.position.z = pk.mesh.position.z; }); await p.waitForTimeout(700);
const drop2 = await p.evaluate(() => ({ m0: window.__atq.game._m0, m1: window.__atq.game.save.meds }));
ok('taking the med drop adds +2 med kits', drop2.m1 === drop2.m0 + 2, drop2);
await p.screenshot({ path: OUT + '3-survival-med-drop.png' });
ok('no page errors', errs.length === 0, errs.slice(0, 6));
fs.writeFileSync(OUT + 'results.json', JSON.stringify({ R, errs: errs.slice(0, 10), fails }, null, 1)); log(fails ? fails + ' FAILED' : 'ALL OK'); await br.close(); process.exit(fails ? 1 : 0);
