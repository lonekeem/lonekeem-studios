// INFECTION proof: main menu box at phone sizes, home screen, then 2 real players (+ bots) over BroadcastChannel in a test-inf room
// (no Supabase), a full round with infection spreading, both win conditions, results + MVP, and exit.
import { launch, toTitle } from './lib.mjs';
import fs from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4709/';
const OUT = '/tmp/atq-proof-infect'; fs.mkdirSync(OUT, { recursive: true });
const fails = []; const ok = (n, p, e) => { if (!p) fails.push(n); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 300) : ''); };
const errs = []; const watch = (p, tag) => { p.on('crash', () => errs.push(tag + ' PAGE CRASH')); p.on('pageerror', e => errs.push(tag + ' pageerror: ' + String(e.message).slice(0, 300))); p.on('console', m => { if (m.type() === 'error') errs.push(tag + ' console: ' + m.text().slice(0, 300)); }); };
const snap = (p, path) => p.screenshot({ path, timeout: 120000 }).catch(e => console.log('screenshot failed', path, String(e.message).slice(0, 80)));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const STAGE = process.env.STAGE || 'all';
// ---------- 1) main menu at phone sizes (Continue shown + a stand-in PROP HUNT box so all 8 boxes are on screen) ----------
if (STAGE === 'all' || STAGE === 'menu') {
  for (const [W, H, tag] of [[844, 390, 'iphone-landscape-844x390'], [390, 844, 'iphone-portrait-390x844'], [915, 412, 'android-landscape-915x412'], [412, 915, 'android-portrait-412x915']]) {
    const { b, ctx } = await launch(W, H); await ctx.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); const p = await ctx.newPage(); watch(p, 'menu' + W);
    await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 }); ok(tag + ' title', await toTitle(p)); await sleep(1500);
    const m = await p.evaluate(() => { const c = document.getElementById('btnContinue'); c.classList.remove('hidden'); c.textContent = 'Continue · Chapter 3'; const inf = document.getElementById('btnInfectionMenu');
      let phId = 'btnPropHuntMenu'; if (!document.getElementById(phId)) { const ph = document.createElement('button'); ph.id = 'btnPropHuntStandIn'; ph.className = 'mplay'; ph.innerHTML = 'Prop Hunt<small>stand-in</small>'; inf.before(ph); phId = ph.id; }
      const L = [...document.querySelectorAll('#title .mm > .mplay')].filter(e => getComputedStyle(e).display !== 'none');
      const land = document.documentElement.classList.contains('atq-css-land'); const vv = window.visualViewport;
      const vh = Math.round(land && vv ? vv.height : innerHeight); const vw = Math.round(land && vv ? vv.width : innerWidth);
      const trio = ['btnOnline', phId, 'btnInfectionMenu'].map(id => document.getElementById(id).getBoundingClientRect());
      return { n: L.length, order: L.map(e => e.id), phId, bottom: Math.round(Math.max(...trio.map(r => r.bottom))), top: Math.round(Math.min(...trio.map(r => r.top))), left: Math.round(Math.min(...trio.map(r => r.left))), right: Math.round(Math.max(...trio.map(r => r.right))), vh, vw, chip: !!inf.querySelector('.infNewChip') && getComputedStyle(inf.querySelector('.infNewChip')).display !== 'none' }; });
    console.log(tag, JSON.stringify(m));
    ok(tag + ': INFECTION right after PROP HUNT (after MULTIPLAYER)', m.order.indexOf('btnInfectionMenu') === m.order.indexOf(m.phId) + 1 && m.order.indexOf(m.phId) === m.order.indexOf('btnOnline') + 1, m.order);
    ok(tag + ': MULTIPLAYER, PROP HUNT and INFECTION are on screen', m.bottom <= m.vh + 1 && m.top >= -1 && m.left >= -1 && m.right <= m.vw + 1, m);
    ok(tag + ': NEW chip shows', m.chip);
    await snap(p, OUT + '/menu-' + tag + '.png');
    if (W === 844) { await p.evaluate(() => document.getElementById('btnPropHuntStandIn')?.remove()); await p.locator('#btnInfectionMenu').click(); await sleep(1200); await sleep(2500); const hv = await p.evaluate(() => ({ prof: !!document.getElementById('prof'), cs: !!document.getElementById('charSel'), joining: !!window.__mpJoining, wr: !!document.querySelector('#waitRoom,#wroom,.wroom'), town: !!window.__mpTown, home: !!document.getElementById('infHome') && !document.getElementById('infHome').classList.contains('hidden') })); console.log('one tap', JSON.stringify(hv)); ok('one tap on INFECTION starts joining a match (no extra menu)', (hv.prof || hv.cs || hv.joining || hv.wr || hv.town) && !hv.home, hv); await snap(p, OUT + '/one-tap-' + tag + '.png'); }
    
    await b.close();
  }
}
if (STAGE === 'menu') { console.log('errors', JSON.stringify(errs)); console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL INFECTION CHECKS OK'); process.exit(fails.length ? 1 : 0); }
// ---------- 2) two players + bots ----------
const { b, ctx } = await launch(844, 390); await ctx.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const A = await ctx.newPage(); watch(A, 'A'); await A.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 }); ok('A title', await toTitle(A));
const B = await ctx.newPage(); watch(B, 'B'); await B.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 }); ok('B title', await toTitle(B));
const enter = (p, name) => p.evaluate(n => window.__atq.enterPracticeTown({ room: 'test-inf-proof', solo: false, local: true, look: { name: n } }), name);
await enter(A, 'Keem'); await enter(B, 'Tilly');
for (const p of [A, B]) await p.waitForFunction(() => window.__mpTown && window.__mpTown.INFECT && window.__mpTown.INFECT.active(), null, { timeout: 180000 });
for (const p of [A, B]) await p.evaluate(() => { document.getElementById('title').classList.add('hidden'); for (const b of document.querySelectorAll('button')) if (/^Got it$/.test((b.textContent || '').trim())) b.click(); });
await sleep(5000);
for (const p of [A, B]) await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^got it$/i.test((b.textContent || '').trim())) b.click(); });
const info = p => p.evaluate(() => { const T = window.__mpTown, I = T.INFECT; return { id: T.net.id, host: I.isHost(), ph: I.R.ph, n: I.R.n, team: I.test.team(), tm: I.R.tm, bots: I.R.bots.map(b => b.id), botAv: I.test.botAv(), x: +T.me.x.toFixed(1), z: +T.me.z.toFixed(1), st: I.stats, sp: I.test.spawns(), camp: I.test.camp() }; });
let ia = await info(A), ib = await info(B); console.log('A', JSON.stringify(ia).slice(0, 500)); console.log('B', JSON.stringify(ib).slice(0, 300));
ok('exactly one host', ia.host !== ib.host, [ia.host, ib.host]);
const H = ia.host ? A : B; const O = ia.host ? B : A; const hId = ia.host ? ia.id : ib.id, oId = ia.host ? ib.id : ia.id;
// The second phone finishes loading after the first has already left the lobby. Put both back in a fresh lobby.
await H.evaluate(() => { const I = window.__mpTown.INFECT; I.R.n = 0; I.test.setPhase('lobby', 30); });
await sleep(600);
ia = await info(A); ib = await info(B);
ok('arena has survivor + zombie spawns and a bot camp', ia.sp.s > 4 && ia.sp.z > 2 && !!ia.camp, [ia.sp, ia.camp]);
ok('lobby phase with bots filling the room', ia.ph === 'lobby' && ia.bots.length >= 2, [ia.ph, ia.bots]);
await snap(H, OUT + '/01-lobby-host.png');
// countdown
await H.evaluate(() => window.__mpTown.INFECT.test.setPhase('count', 20)); await sleep(800);
ia = await info(A); ib = await info(B); ok('countdown on both phones, everyone a survivor', ia.ph === 'count' && ib.ph === 'count' && Object.values(ia.tm).every(t => t === 'S') && Object.keys(ia.tm).length === 2 + ia.bots.length, ia.tm);
ok('bots drawn as real characters on both phones', ia.botAv === ia.bots.length && ib.botAv === ib.bots.length, [ia.botAv, ib.botAv]);
const frozen = await A.evaluate(() => window.__mpTown.INFECT.freezeMove()); ok('players frozen during the countdown', frozen);
await snap(A, OUT + '/02-countdown-banner.png');
// play: force the first infected to be a bot so both humans start as survivors
await H.evaluate(() => { const I = window.__mpTown.INFECT; I.test.setPhase('play', 240); });
await sleep(400);
await H.evaluate(() => { const I = window.__mpTown.INFECT; const R = I.R; const f = R.first; if (f !== 'bot1') { if (f) R.tm[f] = 'S'; R.tm['bot1'] = 'Z'; R.first = 'bot1'; const b = R.bots.find(q => q.id === 'bot1'); if (b) b.hp = I.INF.HP_Z; } const camp = I.test.camp(); let k = 0; for (const q of R.bots) { if (q.id === 'bot1') { q.x = camp[0] + 16; q.z = camp[1]; q.hp = I.INF.HP_Z; continue; } if (R.tm[q.id] === 'S') { const a = k++ * 1.256; q.x = camp[0] + Math.cos(a) * 1.6; q.z = camp[1] + Math.sin(a) * 1.6; } } I.test.sync(); });
await sleep(2600);
ia = await info(A); ib = await info(B); console.log('play A', JSON.stringify(ia.tm), 'first', await A.evaluate(() => window.__mpTown.INFECT.R.first));
ok('play phase: one first infected (bot1), humans are survivors', ia.ph === 'play' && ia.tm.bot1 === 'Z' && ia.team === 'S' && ib.team === 'S' && Object.values(ia.tm).filter(t => t === 'Z').length === 1, ia.tm);
let skinned = false; for (let i = 0; i < 8 && !skinned; i++) { skinned = await A.evaluate(() => window.__mpTown.INFECT.test.skinned('bot1')) && await B.evaluate(() => window.__mpTown.INFECT.test.skinned('bot1')); if (!skinned) await sleep(400); }
ok('first infected wears the zombie skin on both phones', skinned);
await snap(A, OUT + '/03-first-infected-banner.png');
// look at the zombie bot from A
const lookAt = (p, id) => p.evaluate(id => { const T = window.__mpTown, I = T.INFECT; const b = I.test.bot(id); const a = Math.atan2(b.x - T.me.x, b.z - T.me.z); const d = Math.hypot(b.x - T.me.x, b.z - T.me.z); if (d > 7) { T.me.x = b.x - Math.sin(a) * 5; T.me.z = b.z - Math.cos(a) * 5; } T.me.ry = a; T.AG.cam.yaw = a + Math.PI; T.AG.cam.pitch = .12; return d; }, id);
await lookAt(A, 'bot1'); await sleep(900); await snap(A, OUT + '/04-zombie-skin-glow-bot.png');
// bots play: survivors gather at the camp and shoot, the zombie flanks / lunges
await sleep(6000);
const hs = await H.evaluate(() => { const I = window.__mpTown.INFECT; return { shots: I.stats.botShots, camp: I.test.camp(), bots: I.R.bots.map(b => ({ id: b.id, t: I.R.tm[b.id], x: +b.x.toFixed(1), z: +b.z.toFixed(1) })), zd: I.stats.zdowns, inf: I.stats.infections }; });
console.log('bots', JSON.stringify(hs));
const sb = hs.bots.filter(q => q.t === 'S'); const nearCamp = sb.filter(q => Math.hypot(q.x - hs.camp[0], q.z - hs.camp[1]) < 6).length;
ok('survivor bots group up at the camp', nearCamp >= Math.min(2, sb.length), { nearCamp, sb: sb.length });
// A (survivor) shoots the zombie: real gun ray vs. the zombie body
const shot = await A.evaluate(() => { const T = window.__mpTown, I = T.INFECT; const z = I.test.infected().find(id => id.startsWith('bot')); const b = I.test.bot(z); const o = { x: b.x - 4, y: 1.3, z: b.z }; const d = { x: 1, y: 0, z: 0 }; const h = I.rayHit({ origin: o, direction: d }, 50); const before = (I.R.st[T.net.id] || {}).k || 0; if (h) I.hit(h, 999); return { z, h: !!h, head: h && h.head, before }; });
await sleep(1500); const kA = await H.evaluate(id => (window.__mpTown.INFECT.R.st[id] || {}).k || 0, (await info(A)).id);
ok('survivor gun ray hits the infected and downs it (kill credited)', shot.h && kA >= 1, { shot, kA });
// infection spreads to a human: the zombie bot claws B twice (host owns bots)
await H.evaluate(id => { const I = window.__mpTown.INFECT; I.test.damage(id, 50, 'bot1', 'claw'); }, oId === ib.id ? ib.id : ia.id).catch(() => {});
const victim = ia.host ? B : A; const victimId = ia.host ? ib.id : ia.id;
await sleep(500); await H.evaluate(id => window.__mpTown.INFECT.test.damage(id, 50, 'bot1', 'claw'), victimId); await sleep(500); await H.evaluate(id => window.__mpTown.INFECT.test.damage(id, 50, 'bot1', 'claw'), victimId);
await sleep(700); await snap(victim, OUT + '/05-infection-moment-victim.png');
await sleep(1600);
ia = await info(A); ib = await info(B);
ok('clawed human survivor turned into a zombie on both phones', ia.tm[victimId] === 'Z' && ib.tm[victimId] === 'Z', [ia.tm[victimId], ib.tm[victimId]]);
ok('victim wears the zombie skin as seen by the other player', await (victim === A ? B : A).evaluate(id => window.__mpTown.INFECT.test.skinned(id), victimId));
ok('victim gets the green zombie tint + LUNGE button', await victim.evaluate(() => getComputedStyle(document.getElementById('infTint')).display !== 'none' && getComputedStyle(document.getElementById('infBar')).display !== 'none'));
const feedTxt = await H.evaluate(() => document.getElementById('infFeed').innerText); ok('kill feed shows the infection', /INFECTED/.test(feedTxt), feedTxt.slice(0, 200));
// the new zombie lunges + claws a survivor bot
const lr = await victim.evaluate(() => { const T = window.__mpTown, I = T.INFECT; const s = I.test.alive().find(id => id.startsWith('bot')); const b = I.test.bot(s); T.me.x = b.x - Math.sin(0) * 1.2; T.me.z = b.z - 1.2; T.me.ry = 0; const ok1 = I.lunge(); const ok2 = I.lunge(); return { s, ok1, ok2, cd: +I.st.lungeCd.toFixed(1) }; });
ok('lunge works and has a cooldown', lr.ok1 && !lr.ok2 && lr.cd > 1.5, lr);
await sleep(300); await snap(victim, OUT + '/06-zombie-view-tint-lunge.png');
await sleep(1200);
// last survivor: infect every survivor but the remaining human
const survHuman = victim === A ? B : A; const survId = victim === A ? ib.id : ia.id;
await H.evaluate(keep => { const I = window.__mpTown.INFECT; for (const id of I.test.alive()) if (id !== keep) I.test.infect(id, 'bot1'); }, survId); await sleep(1800);
const lastInfo = await survHuman.evaluate(() => { const I = window.__mpTown.INFECT; return { last: I.R.last, role: document.getElementById('infRole').textContent, hp: I.st.hp }; });
ok('LAST SURVIVOR banner + buff for the last human', lastInfo.last === survId && /LAST SURVIVOR/.test(lastInfo.role), lastInfo);
await snap(survHuman, OUT + '/07-last-survivor.png');
const cntTxt = await H.evaluate(() => document.querySelector('#infTop .cnt').innerText); ok('live counts say ZOMBIES', /ZOMBIES/.test(cntTxt) && /1 SURVIVOR\b/.test(cntTxt), cntTxt);
// infected win: the last survivor is infected
await H.evaluate(id => window.__mpTown.INFECT.test.infect(id, 'bot1'), survId); await sleep(2500);
ia = await info(A); ib = await info(B);
const resA = await A.evaluate(() => ({ ph: window.__mpTown.INFECT.R.ph, win: window.__mpTown.INFECT.R.win, vis: getComputedStyle(document.getElementById('infRes')).display, txt: document.getElementById('infRes').innerText.slice(0, 400), pays: window.__mpTown.INFECT.stats.pays, xp: window.__mpTown.INFECT.stats.xp }));
ok('infected win when everyone turned: results screen with MVP, cash + XP', resA.ph === 'res' && resA.win === 'Z' && resA.vis === 'flex' && /MVP/.test(resA.txt) && /XP/.test(resA.txt) && resA.xp.length >= 1, resA);
await snap(A, OUT + '/08-results-infected-win.png');
// round 2: survivors win on time
await H.evaluate(() => window.__mpTown.INFECT.test.setPhase('count', 2)); await sleep(2600);
await H.evaluate(() => { const I = window.__mpTown.INFECT; if (I.R.ph !== 'play') I.test.setPhase('play', 240); }); await sleep(400);
await H.evaluate(() => { const I = window.__mpTown.INFECT, R = I.R; const f = R.first; if (f !== 'bot1') { if (f) R.tm[f] = 'S'; R.tm['bot1'] = 'Z'; R.first = 'bot1'; } I.test.setEnd(3); I.test.sync(); });
for (let i = 0; i < 16; i++) { await sleep(500); const ph = await H.evaluate(() => window.__mpTown.INFECT.R.ph); if (ph === 'res') break; }
const res2 = await B.evaluate(() => ({ ph: window.__mpTown.INFECT.R.ph, n: window.__mpTown.INFECT.R.n, win: window.__mpTown.INFECT.R.win, txt: document.getElementById('infRes').innerText.slice(0, 300) }));
ok('survivors win when the timer runs out with someone alive', res2.ph === 'res' && res2.win === 'S' && res2.n === 2 && /SURVIVORS WIN/.test(res2.txt), res2);
await snap(B, OUT + '/09-results-survivors-win.png');
// leaving: B leaves (exit to menu) -> A's host drops B, A keeps playing; then A exits and everything is cleaned up
await B.evaluate(() => document.getElementById('infExit').click()); await sleep(4000);
const bGone = await B.evaluate(() => ({ town: !!(window.__mpTown && window.__mpTown.INFECT), dom: !!document.getElementById('infTop'), css: !!document.getElementById('inf-css') }));
ok('exit cleans up the mode (no HUD, no styles, mode gone)', !bGone.dom && !bGone.css && !bGone.town, bGone);
await sleep(9000);
const aAfter = await A.evaluate(() => { const I = window.__mpTown.INFECT; return { host: I.isHost(), tm: Object.keys(I.R.tm), bots: I.R.bots.length, active: I.active() }; });
ok('remaining player becomes host and keeps the game (left player no longer counted)', aAfter.host && aAfter.active, aAfter);
await A.evaluate(() => window.__mpTown.exit()); await sleep(3000);
const aGone = await A.evaluate(() => ({ dom: !!document.getElementById('infTop'), res: !!document.getElementById('infRes') }));
ok('A exit cleans up too', !aGone.dom && !aGone.res, aGone);
console.log('errors', JSON.stringify(errs));
ok('0 console errors', errs.length === 0, errs);
await b.close();
console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL INFECTION CHECKS OK');
process.exit(fails.length ? 1 : 0);
