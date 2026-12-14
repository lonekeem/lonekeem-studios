// TOWN-EVENTS proof: two private clients (BroadcastChannel relayed in-process, Supabase blocked, never the real lobby).
// Forces every event with the debug URL flag ?townev=horde,boss,bounty and checks sync + rewards on both phones.
// usage: node tools/townev/e2e.mjs [port]   (OUT=/tmp/atq-proof-town-events/)
import { mkClients } from '../supply/lib.mjs';
const PORT = +(process.argv[2] || 4701); const W = +(process.env.W || 844), H = +(process.env.H || 390); const OUT = process.env.OUT || '/tmp/atq-proof-town-events/';
const log = (...a) => console.log('[tev]', ...a); const R = { ok: [], bad: [] }; const check = (n, c, x) => { (c ? R.ok : R.bad).push(n); log((c ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
const { pages: [A, B], close } = await mkClients(2, W, H);
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(n + ' c: ' + m.text().slice(0, 240)); if (/townev|bounty/i.test(m.text())) log(n, m.text().slice(0, 200)); }); }
const boot = async (p) => { await p.goto('http://127.0.0.1:' + PORT + '/?townev=horde,boss,bounty', { waitUntil: 'domcontentloaded', timeout: 240000 }); await p.waitForFunction(() => { const t = document.getElementById('title'); return t && getComputedStyle(t).display !== 'none' && !t.classList.contains('hidden'); }, null, { timeout: 300000 }).catch(() => log('title wait timed out')); await p.waitForTimeout(2500); };
const enter = (p, room, name) => p.evaluate(async ({ room, name }) => { document.getElementById('gateSkip')?.click(); document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = name; const tw = await import('/src/mp/town/town.js'); tw.enterTown({ look: L, room, clan: null, onExit: () => {} }); }, { room, name });
await Promise.all([boot(A), boot(B)]);
const room = 'test-tev-' + Date.now().toString(36);
await enter(A, room, 'QA Red'); await A.waitForFunction(() => window.__mpTown && window.__atqTEV, null, { timeout: 300000 });
await enter(B, room, 'QA Blue'); await B.waitForFunction(() => window.__mpTown && window.__atqTEV, null, { timeout: 300000 });
for (let i = 0; i < 90; i++) { const ok = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.peers() >= 1))); if (ok.every(Boolean)) break; if (i === 89) { log('peers never met', errs); await close(); process.exit(1); } await A.waitForTimeout(1000); }
await A.waitForTimeout(3000);
const auth = await Promise.all([A, B].map(p => p.evaluate(() => !!window.__mpTown.Z.authority))); const HP = auth[0] ? A : B, GP = HP === A ? B : A; log('host', HP === A ? 'A' : 'B', auth);
check('exactly one zombie host', auth.filter(Boolean).length === 1, auth);
const unhide = p => p.evaluate(() => { document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); });
const shot = async (p, n) => { await unhide(p); await p.screenshot({ path: OUT + n + '.png' }); };
const dismissTip = async (p, n) => { const on = await p.evaluate(() => !!(document.getElementById('tevTips') && document.getElementById('tevTips').classList.contains('on') && getComputedStyle(document.getElementById('tevTips')).visibility !== 'hidden')); if (!on) return false; if (n) await shot(p, n); await p.evaluate(() => document.querySelector('#tevTips button')?.click()); await p.waitForTimeout(250); return true; };
const setup = ([x, z]) => { const t = window.__mpTown; t.setDay && t.setDay(.4); window.__MP_DTCAP = .5; t.setPos(x, z); t.me.hp = 100; t.me.prot = 0; return true; };
const face = ([x, z]) => { const t = window.__mpTown; const dx = x - t.me.x, dz = z - t.me.z; t.me.ry = Math.atan2(dx, dz); t.setCam && t.setCam(Math.atan2(dx, dz), .12); };
const cash = p => p.evaluate(() => window.__mpTown.bag.count('cash'));
const gid = await GP.evaluate(() => window.__mpTown.net.id), hid = await HP.evaluate(() => window.__mpTown.net.id);

// ---------------- 1) SIREN HORDE (auto-started by ?townev=horde) ----------------
await HP.evaluate(setup, [-70, 2]); await GP.evaluate(setup, [-74, 6]);
await GP.waitForFunction(() => window.__atqTEV.state.mode === 1, null, { timeout: 90000 }).catch(() => {});
const hw = await Promise.all([HP, GP].map(p => p.evaluate(() => ({ mode: window.__atqTEV.state.mode, banner: document.querySelector('#tevBanner .tt')?.textContent, pill: document.getElementById('tevPill')?.textContent }))));
check('horde warning on both phones', hw.every(x => x.mode === 1), hw);
await GP.evaluate(face, [-84, 2]); await GP.waitForTimeout(1500); await shot(GP, '01-horde-warning-guest');
await dismissTip(GP, '01b-horde-tips-guest'); await dismissTip(HP, '01c-horde-tips-host');
await HP.evaluate(() => { const Z = window.__mpTown.Z; for (const q of Z.zombies) if (!q.dead && !q.boss && !q.wboss) { q.hp = 0; q.dead = true; if (q.root) q.root.visible = false; } });
await HP.evaluate(() => window.__atqTEV.debug.skipWarn());
await GP.waitForFunction(() => window.__atqTEV.state.mode === 2, null, { timeout: 30000 }).catch(() => {});
await HP.waitForTimeout(14000);
const hz = await HP.evaluate(() => ({ alive: window.__mpTown.Z.hordeAlive(), spawned: window.__atqTEV.state.spawned, total: window.__atqTEV.state.total, horde: window.__mpTown.Z.hordeOn }));
const gz = await GP.evaluate(() => ({ mode: window.__atqTEV.state.mode, zs: window.__mpTown.Z.zombies.filter(z => !z.dead).length, pill: document.getElementById('tevPill')?.textContent, hordeOn: window.__mpTown.Z.hordeOn }));
check('horde wave spawns on host (pooled, capped)', hz.spawned > 0 && hz.alive <= 40, hz); check('guest follows the wave + sees zombies', gz.mode === 2 && gz.zs > 0, gz);
await shot(GP, '02-horde-wave-guest'); await shot(HP, '03-horde-wave-host');
await HP.evaluate(() => window.__atqTEV.debug.addKill(7)); await GP.evaluate(() => window.__atqTEV.debug.addKill(4));
const c0 = [await cash(HP), await cash(GP)];
await HP.evaluate(() => window.__atqTEV.debug.endWave());
await GP.waitForFunction(() => document.getElementById('tevCard')?.classList.contains('on'), null, { timeout: 20000 }).catch(() => {});
await HP.waitForTimeout(1200);
const cards = await Promise.all([HP, GP].map(p => p.evaluate(() => ({ on: document.getElementById('tevCard')?.classList.contains('on'), txt: document.getElementById('tevCard')?.innerText.replace(/\s+/g, ' ') }))));
const c1 = [await cash(HP), await cash(GP)];
check('results card on both with both players kills', cards.every(c => c.on && /QA Red/.test(c.txt) && /QA Blue/.test(c.txt) && /11 infected/.test(c.txt)), cards);
const dh = c1[0] - c0[0], dg = c1[1] - c0[1]; check('both survivors paid the same share', dh > 0 && dg > 0 && Math.abs(dh - dg) % 100 === 0, { host: dh, guest: dg });
await shot(GP, '04-horde-results-guest'); await shot(HP, '05-horde-results-host');
await Promise.all([HP, GP].map(p => p.evaluate(() => document.querySelector('#tevCard button')?.click())));
await HP.waitForFunction(() => window.__atqTEV.state.mode === 0, null, { timeout: 20000 }).catch(() => {});

// ---------------- 2) WORLD BOSS + CHARGE (forced via ?townev=boss) ----------------
await HP.evaluate(setup, [-40, 20]); await GP.evaluate(setup, [-40, 40]);
const started = await HP.evaluate(() => { const t = window.__mpTown; for (const q of t.Z.zombies) if (!q.dead && !q.boss && !q.wboss) { q.hp = 0; q.dead = true; q.root.visible = false; } const wb = t.WB; if (wb.engaged()) return true; return wb.debug.start({ at: [-40, 55] }); });
await GP.waitForFunction(() => window.__mpTown.WB.active(), null, { timeout: 30000 }).catch(() => {});
await dismissTip(GP, '05b-boss-tips-guest'); await dismissTip(HP, '05c-boss-tips-host');
await GP.evaluate(face, [-40, 55]); await HP.evaluate(face, [-40, 55]);
let seen = null; for (let i = 0; i < 40 && !seen; i++) { seen = await GP.evaluate(() => window.__atqTEV.debug.chargeState()); if (!seen) await GP.waitForTimeout(250); if (i === 12) await HP.evaluate(() => window.__atqTEV.debug.charge()); }
await shot(GP, '06-boss-charge-lane-guest');
check('World Boss up on both + charge lane telegraphed on guest', started && !!seen, seen);
const hp0 = await GP.evaluate(() => window.__mpTown.me.hp);
await GP.waitForTimeout(2600); const hp1 = await GP.evaluate(() => window.__mpTown.me.hp);
log('guest hp', hp0, '->', hp1);
await shot(GP, '07-boss-after-charge-guest');
const hudG = await GP.evaluate(() => ({ on: document.getElementById('wbHud')?.classList.contains('on'), txt: document.getElementById('wbHud')?.innerText.replace(/\s+/g, ' ') }));
check('boss HP bar visible on guest', hudG.on, hudG);
const b0 = [await cash(HP), await cash(GP)];
await HP.evaluate((gid) => { const t = window.__mpTown; const z = t.WB.boss(); z.dmgBy = { me: 1500, [gid]: 500 }; z.hp = 0; z.dead = true; t.WB.debug.finish(z); }, gid);
await GP.waitForTimeout(3000);
const b1 = [await cash(HP), await cash(GP)]; const bh = b1[0] - b0[0], bg = b1[1] - b0[1];
check('boss reward split by damage (host 75% dmg > guest 25%), pot = 600*2+250', bh > bg && bg > 0 && bh + bg === 1450, { host: bh, guest: bg });
await shot(GP, '08-boss-defeated-guest');

// ---------------- 3) BOUNTY BOARD (?townev=bounty) ----------------
const board = await HP.evaluate(() => window.__atqTEV.bounty.board);
await HP.evaluate(setup, [board[0], board[1] - 2.2]); await GP.evaluate(setup, [board[0] + 3, board[1] - 5]);
await HP.evaluate(face, board); await GP.evaluate(face, board); await HP.waitForTimeout(3000);
const slotsG = await GP.evaluate(() => window.__atqTEV.bounty.slots.map(s => [s.k, s.ti, s.st, s.prog, s.need]));
const slotsH = await HP.evaluate(() => window.__atqTEV.bounty.slots.map(s => [s.k, s.ti, s.st, s.prog, s.need]));
check('3 bounties, same on both phones', slotsH.length === 3 && JSON.stringify(slotsH) === JSON.stringify(slotsG), { slotsH, slotsG });
const actsH = await HP.evaluate(() => window.__mpTown.acts()); check('board prompt', Array.isArray(actsH) && actsH.some(l => /Bounty Board/.test(String(l))), actsH);
await shot(GP, '09-bounty-board-guest');
await HP.evaluate(() => window.__atqTEV.bounty.openPanel()); await HP.waitForTimeout(400);
await dismissTip(HP, '10a-bounty-tips-host'); await HP.waitForTimeout(400); await shot(HP, '10-bounty-panel-host');
await HP.evaluate(() => document.querySelector('#bbPanel button.bbx')?.click());
const mini = await GP.$('#mini'); if (mini) await mini.screenshot({ path: OUT + '11-minimap-guest.png' });
// crates: guest + host pick them up (requests go to the host)
const spots = await GP.evaluate(() => { const B = window.__atqTEV.bounty; const s = B.slots.find(s => s.k === 'crates'); return B.crateSpots(s); });
const k0 = [await cash(HP), await cash(GP)];
await GP.evaluate(setup, [spots[0][0] + 3, spots[0][1] + 3]); await GP.evaluate(face, spots[0]); await GP.waitForTimeout(1500); await shot(GP, '12-bounty-crate-guest');
for (let i = 0; i < spots.length; i++) { const P = i % 2 ? HP : GP; const ran = await P.evaluate((spot) => { const T = window.__mpTown, B = window.__atqTEV.bounty; const grab = (x, z) => { T.setPos(x, z); const a = (B.acts(x, z) || []).find(a => /Grab crate/.test(a.label) && !a.dur); return a || null; }; let a = grab(spot[0] + .5, spot[1]); for (let k = 0; k < 12 && !a; k++) { const ang = k / 12 * Math.PI * 2; a = grab(spot[0] + Math.cos(ang) * 1.3, spot[1] + Math.sin(ang) * 1.3); } if (a) a.run(); return a ? a.label : null; }, spots[i]); log('crate', i, ran); await P.waitForTimeout(1100); }
await HP.waitForTimeout(4000);
const k1 = [await cash(HP), await cash(GP)]; const cs = await GP.evaluate(() => { const s = window.__atqTEV.bounty.slots.find(s => s.k === 'crates'); return [s.st, s.prog, s.need]; });
check('crates bounty completes for both helpers', cs[0] === 2 && k1[0] - k0[0] === 280 && k1[1] - k0[1] === 280, { cs, host: k1[0] - k0[0], guest: k1[1] - k0[1] });
// rescue: guest escorts the survivor
const sv = await GP.evaluate(() => { const v = window.__atqTEV.bounty.survivor(); return [v.x, v.z]; });
await GP.evaluate(setup, [sv[0] + 2, sv[1] + 1]); await GP.evaluate(face, sv); await GP.waitForTimeout(1500); await shot(GP, '13-bounty-survivor-guest');
const esc = await GP.evaluate(() => { const T = window.__mpTown, B = window.__atqTEV.bounty; const a = (B.acts(T.me.x, T.me.z) || []).find(a => /Save survivor/.test(a.label) && !a.dur); if (a) a.run(); return a ? a.label : null; });
await GP.waitForTimeout(1500);
const svMode = await HP.evaluate(() => window.__atqTEV.bounty.survivor().mode); check('escort accepted by host', !!esc && svMode === 1, { esc, svMode });
for (let i = 1; i <= 8; i++) { await GP.evaluate(([x, z]) => window.__mpTown.setPos(x, z), [sv[0] + 2 + i * 1.2, sv[1] + 1]); await GP.waitForTimeout(350); }
await GP.waitForTimeout(2500);
const svAfter = await GP.evaluate(() => { const v = window.__atqTEV.bounty.survivor(); return [v.x, v.z, v.mode]; });
check('survivor follows (moved on the guest view)', Math.hypot(svAfter[0] - sv[0], svAfter[1] - sv[1]) > 3, { sv, svAfter });
await GP.evaluate(face, [svAfter[0], svAfter[1]]); await GP.waitForTimeout(400); await shot(GP, '14-bounty-escort-guest');
const r0 = [await cash(HP), await cash(GP)];
await GP.evaluate(setup, [board[0] + 2, board[1] - 3]); await HP.evaluate((b) => window.__atqTEV.bounty.debug.setSurvivor(b[0] + 9, b[1] - 3), board);
await GP.evaluate(([x, z]) => window.__mpTown.setPos(x, z), [board[0] + 1, board[1] - 3]); await HP.waitForTimeout(8000);
const r1 = [await cash(HP), await cash(GP)]; const rs = await GP.evaluate(() => window.__atqTEV.bounty.slots.find(s => s.k === 'rescue').st);
check('rescue completes + escort gets paid', rs === 2 && r1[1] - r0[1] === 350, { rs, guest: r1[1] - r0[1], host: r1[0] - r0[0] });
await GP.evaluate(face, board); await GP.waitForTimeout(400); await shot(GP, '15-bounty-rescued-guest');
// clear: host walks to the hot spot, zombies spawn, they go down
const cl = await HP.evaluate(() => { const B = window.__atqTEV.bounty; const s = B.slots.find(s => s.k === 'clear'); return B.debug.tpl(s).at; });
await HP.evaluate(setup, [cl[0] + 25, cl[1]]); await GP.evaluate(setup, [cl[0] + 27, cl[1] + 2]); await HP.waitForTimeout(4000);
const sids = await HP.evaluate(() => window.__atqTEV.bounty.slots.find(s => s.k === 'clear').sids.length);
await GP.evaluate(face, cl); await GP.waitForTimeout(600); await shot(GP, '16-bounty-clear-guest');
check('clear spot wakes up with infected', sids > 0, { sids });
const q0 = [await cash(HP), await cash(GP)];
for (let i = 0; i < 12; i++) { const st = await HP.evaluate(() => { const B = window.__atqTEV.bounty; const s = B.slots.find(s => s.k === 'clear'); for (const sid of s.sids) { const z = window.__mpTown.Z.bySid(sid); if (z && !z.dead) { z.hp = 0; z.dead = true; } } return [s.st, s.prog, s.need]; }); if (st[0] === 2) break; await HP.waitForTimeout(1200); }
await HP.waitForTimeout(4000);
const q1 = [await cash(HP), await cash(GP)]; const cst = await GP.evaluate(() => { const s = window.__atqTEV.bounty.slots.find(s => s.k === 'clear'); return [s.st, s.prog, s.need]; });
const qh = q1[0] - q0[0], qg = q1[1] - q0[1]; check('clear bounty completes for both (nearby)', cst[0] === 2 && qh >= 300 && qg >= 300 && Math.abs(qh - qg) % 100 === 0, { cst, host: qh, guest: qg });
// exit disposes
const left = await HP.evaluate(() => { const before = !!document.getElementById('bbPanel'); window.__atqTEV.dispose(); return { before, after: !!document.getElementById('bbPanel') || !!document.getElementById('tevBanner'), api: !!window.__atqTEV }; });
check('dispose removes DOM + api', left.before && !left.after && !left.api, left);
const realErrs = errs.filter(e => !/supabase|Failed to load resource|ERR_FAILED|net::/i.test(e));
check('0 console errors', realErrs.length === 0, realErrs.slice(0, 8)); log('all console errors (incl. blocked network)', errs.length);
log('RESULT', R.ok.length, 'pass', R.bad.length, 'fail', R.bad);
await close(); process.exit(R.bad.length ? 1 : 0);
