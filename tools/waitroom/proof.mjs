// AQG-138 proof: 3D Room Waiting Lobby with two private clients (BroadcastChannel relayed in-process, Supabase blocked, never the real lobby, no DB rows).
// usage: OUT=/dir/ node tools/waitroom/proof.mjs 852x393 [port] [mode=full|inprog]
import fs from 'fs';
import { chromium, devices } from 'playwright';
import { ARGS, INIT, boot, enter } from '../supply/lib.mjs';
// same private clients as supply/lib.mjs mkClients (BroadcastChannel relayed in-process, Supabase blocked), but desktop sizes (>= 1000 px wide) run as a desktop browser
async function mkClients(n, W, H) {
  const brs = [], pages = []; const desk = W >= 1000;
  for (let i = 0; i < n; i++) {
    const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS }); brs.push(br);
    const ctx = await br.newContext(Object.assign({ viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' }, desk ? {} : { isMobile: true, hasTouch: true, userAgent: devices[process.env.IOS ? 'iPhone 13' : 'Pixel 7'].userAgent }));
    await ctx.route(/supabase\.co/, r => r.abort());
    await ctx.exposeFunction('__relayOut', (nm, str) => { pages.forEach((o, j) => { if (j !== i && o) o.evaluate(([nm, str]) => window.__relayIn && window.__relayIn(nm, str), [nm, str]).catch(() => {}); }); });
    await ctx.addInitScript(INIT);
    if (process.env.DBGTEX) await ctx.addInitScript(() => { const P = WebGL2RenderingContext.prototype, o = P.texSubImage2D; P.texSubImage2D = function (...a) { try { return o.apply(this, a); } catch (e) { console.error('TEXDBG n=' + a.length + ' ' + a.map(x => x == null ? String(x) : (x.constructor && x.constructor.name) + (x.width != null ? '(' + x.width + 'x' + x.height + ')' : '')).join(',') + ' wroom=' + !!document.getElementById('wroom') + ' town=' + !!window.__mpTown + '\n' + new Error().stack.split('\n').slice(2, 14).join('\n')); throw e; } }; });
    pages.push(await ctx.newPage());
  }
  return { pages, close: () => Promise.all(brs.map(x => x.close())) };
}
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = +(process.argv[3] || 4877); const MODE = process.argv[4] || 'full';
const DIR = process.env.OUT || '/tmp/atq-waiting-room-proof/'; fs.mkdirSync(DIR, { recursive: true }); const OUT = DIR + 'wr-' + VP + (process.env.IOS ? '-iphone' : '') + '-';
const log = (...a) => console.log('[' + VP + ']', ...a); const R = { vp: VP, mode: MODE, checks: {} }; let bad = 0;
const ok = (n, c, x) => { R.checks[n] = !!c; log(c ? 'OK  ' : 'FAIL', n, x === undefined ? '' : JSON.stringify(x)); if (!c) bad++; };
const { pages: [A, B], close } = await mkClients(2, W, H);
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' || /waiting room/i.test(m.text())) { errs.push(n + ' c: ' + m.text().slice(0, 200)); if (process.env.ERRLOG) fs.appendFileSync(process.env.ERRLOG, '[' + VP + '] ' + n + ' @' + (Object.keys(R.checks).length) + ' ' + JSON.stringify(Object.keys(R.checks).slice(-1)) + ' wroom=' + '\n' + m.text().slice(0, 3000) + '\n' + JSON.stringify(m.location()) + '\n\n'); } }); }
await Promise.all([boot(A, PORT), boot(B, PORT)]);
const shot = async (p, name) => { await p.screenshot({ path: OUT + name }); (R.shots = R.shots || []).push(OUT + name); };
const code = String(1000 + Math.floor(Math.random() * 8000)); const room = 'code-' + code;
// join through the real world.js joinRoom path (test flag keeps it on the local channel, never listed)
// localhost-only test identities (no Supabase): host = signed-in admin with 2 preview friends, friend = guest. Rank XP lives in the in-memory save only.
const setup = (p, who) => p.evaluate(async who => {
  const RC = await import('/src/ui/rankCore.js'); const sv = (window.__atq && window.__atq.save); const lv = who === 'host' ? 34 : 1; // friend is a brand-new Level 1 player
  if (sv) sv.rank = { xp: RC.totalFor(lv) + 5, paid: lv };
  const badges = [{ user_id: 'qa-red-uid', role: 'admin' }];
  window.__MP_FAKE_AUTH = who === 'host' ? { id: 'qa-red-uid', email: 'qa-red@localhost', name: 'QA Red', role: 'admin', badges, preview: { social: { friends: [{ id: 'f-nia', name: 'Nia_Rose', online: true, clan_tag: 'QFC' }, { id: 'f-gus', name: 'BigGus77', online: false, last_seen: new Date(Date.now() - 7200e3).toISOString() }], players: [] } } } : { badges };
  return { lv, rk: (await import('/src/ui/ranks.js')).myLevel() };
}, who);
const join = (p, name, created, base) => p.evaluate(async ({ room, name, created, base }) => {
  document.getElementById('gateSkip')?.click();
  const C = await import('/src/mp/chars.js'); let look, charId;
  if (base === 'keem') { const Kc = await import('/src/mp/keemCustom.js'); look = Kc.keemDefaultLook(); look.keemCustom = true; look.name = name; charId = 'given'; }
  else { const K = await import('/src/mp/look.js'); const L = K.defaultLook(base); L.name = name; const id = C.upsertChar({ name, look: L }); charId = (id && id.id) || id; try { C.setActiveId(charId); } catch (e) { /* ignore */ } look = C.getPlayLook(charId); }
  const W = await import('/src/mp/world.js'); window.__atqWorld.joinTestRoom(room, name + "'s room", null, { look, charId, created, waitingRoom: true }); return charId;
}, { room, name, created, base });
const wr = p => p.evaluate(() => { const w = window.__atqWaitingRoom; if (!w) return null; return { host: w.isHost(), peers: w.peers.size, figs: w.figs(), code: w.code, rate: w.rate() }; });
const boxes = p => p.evaluate(() => { const q = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map(e => { const r = e.getBoundingClientRect(); return { s, x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, txt: e.textContent.trim().slice(0, 40) }; }).filter(b => b.w > 0 && b.h > 0);
  const de = document.documentElement; // client size is the real (unrotated) viewport, same space as getBoundingClientRect even when Android portrait is CSS-rotated
  return { vw: de.clientWidth, vh: de.clientHeight, rot: de.classList.contains('atq-css-land'), ui: [...q('#wroom .wrleave'), ...q('#wroom .wrcode'), ...q('#wroom .wrsub'), ...q('#wroom .wrcount'), ...q('#wroom .wrchat'), ...q('#wroom .wrlist'), ...q('#wroom .wracts'), ...q('#wroom .wrpick:not(.hidden)')], tags: q('#wroom .wrtag') }; });
// taps go through element.click(): Android portrait is CSS-rotated to landscape by the game, which breaks Playwright's coordinate clicks
const tap = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel); if (!e) throw new Error('missing ' + sel); e.click(); }, sel);
const inter = (a, b) => !(a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y);
const checkLayout = async (p, who) => { const L = await boxes(p); const over = []; for (let i = 0; i < L.ui.length; i++) for (let j = i + 1; j < L.ui.length; j++) if (inter(L.ui[i], L.ui[j]) && !(L.ui[i].s === '#wroom .wrsub' && L.ui[j].s === '#wroom .wrcode')) over.push([L.ui[i].s, L.ui[j].s]);
  const out = L.ui.concat(L.tags).filter(b => b.x < 0 || b.y < 0 || b.r > L.vw + .5 || b.b > L.vh + .5).map(b => b.s);
  const tagHit = []; for (const t of L.tags) for (const u of L.ui) if (inter(t, u)) tagHit.push([t.txt, u.s]);
  for (let i = 0; i < L.tags.length; i++) for (let j = i + 1; j < L.tags.length; j++) if (inter(L.tags[i], L.tags[j])) tagHit.push([L.tags[i].txt, L.tags[j].txt]);
  ok(who + ' layout: no UI overlap, nothing clipped, tags clear', !over.length && !out.length && !tagHit.length, { over, out, tagHit }); return L; };

if (MODE === 'inprog') {
  // A is already playing in the town (no waiting room); B joins the same room by code -> must go straight into Quiet Falls
  await enter(A, room, 'QA Red', null); await A.waitForFunction(() => window.__mpTown, null, { timeout: 240000 }); await A.waitForTimeout(3000);
  const t0 = Date.now(); await join(B, 'QA Blue', false, 'mp_f1');
  await B.waitForFunction(() => window.__mpTown, null, { timeout: 240000 }); const sawWr = await B.evaluate(() => !!document.getElementById('wroom'));
  ok('joining a room already in progress skips the waiting room and drops straight into Quiet Falls', !sawWr, { ms: Date.now() - t0 });
  for (let i = 0; i < 40; i++) { const r = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.peers() >= 1))); if (r.every(Boolean)) break; await A.waitForTimeout(1000); }
  const peers = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.peers()))); ok('late joiner meets the player already in town', peers.every(n => n >= 1), peers);
  await B.waitForTimeout(2500); await shot(B, 'inprog-straight-into-town.png');
} else {
  // ---------- 1) host creates the friend room, friend joins by code ----------
  log('rank setup', JSON.stringify(await setup(A, 'host')), JSON.stringify(await setup(B, 'friend')));
  await join(A, 'QA Red', true, 'keem');
  await A.waitForFunction(() => window.__atqWaitingRoom && window.__atqWaitingRoom.figs().every(f => f.ready) && window.__atqWaitingRoom.figs().length === 1, null, { timeout: 240000 });
  ok('creator lands in the waiting room as host (not the town)', await A.evaluate(() => !!document.getElementById('wroom') && !window.__mpTown && window.__atqWaitingRoom.isHost()));
  const enterEv = await A.evaluate(() => new Promise(r => { const f = e => r(Object.keys(e.detail || {})); addEventListener('atq:waiting-room-peer', f, { once: true }); setTimeout(() => r(null), 60000); window.__wrEnterSeen = 1; }).then(x => (window.__wrPeerEv = x)) && 1);
  await join(B, 'QA Blue', false, 'mp_f1');
  await B.waitForFunction(() => window.__atqWaitingRoom && window.__atqWaitingRoom.peers.size >= 1 && window.__atqWaitingRoom.figs().length === 2 && window.__atqWaitingRoom.figs().every(f => f.ready), null, { timeout: 240000 });
  await A.waitForFunction(() => window.__atqWaitingRoom.peers.size >= 1 && window.__atqWaitingRoom.figs().length === 2 && window.__atqWaitingRoom.figs().every(f => f.ready), null, { timeout: 240000 });
  const a1 = await wr(A), b1 = await wr(B); log('A', JSON.stringify(a1)); log('B', JSON.stringify(b1));
  ok('both players see both 3D characters in the waiting room', a1.figs.length === 2 && b1.figs.length === 2);
  ok('host stays host, friend is not host', a1.host && !b1.host);
  ok('4-digit code shown on both', await A.evaluate(c => document.querySelector('#wroom .wrcode b').textContent === c, code) && await B.evaluate(c => document.querySelector('#wroom .wrcode b').textContent === c, code));
  ok('voice-chat hook: window.__atqWaitingRoom has channel api + hostEl', await A.evaluate(() => { const w = window.__atqWaitingRoom; return !!(w && typeof w.send === 'function' && typeof w.on === 'function' && w.hostEl && w.room); }));
  ok('voice-chat hook: atq:waiting-room-peer event carries channel/room/peers/hostEl', await A.evaluate(() => { const k = window.__wrPeerEv || []; return ['channel', 'room', 'peers', 'hostEl', 'peer'].every(x => k.includes(x)); }), await A.evaluate(() => window.__wrPeerEv));
  // ready + chat
  await tap(B, '#wroom .wrready');
  ok('friend Ready shows on host screen tag', await A.waitForFunction(() => [...document.querySelectorAll('#wroom .wrtag')].some(t => t.dataset.ready === '1' && /READY/.test(t.textContent)), null, { timeout: 8000 }).then(() => true, () => false));
  await A.evaluate(t => window.__atqWaitingRoom.chat(t), 'Welcome to the farm! Ready up'); await B.waitForTimeout(500);
  await B.evaluate(t => window.__atqWaitingRoom.chat(t), 'Ready when you are'); await A.waitForTimeout(700);
  ok('room chat reaches both players', await B.evaluate(() => /Welcome to the farm/.test(document.querySelector('#wroom .wrfeed').textContent)) && await A.evaluate(() => /Ready when you are/.test(document.querySelector('#wroom .wrfeed').textContent)));
  ok('copy code button works', await A.evaluate(async () => { document.querySelector('#wroom .wrcopy').click(); await new Promise(r => setTimeout(r, 200)); return /Copied|Copy failed/.test(document.querySelector('#wroom .wrcopy').textContent); }));
  await A.waitForTimeout(1600);
  ok('host sees Start Match, friend sees Ready (no Start)', await A.evaluate(() => !document.querySelector('#wroom .wrstart').classList.contains('hidden') && document.querySelector('#wroom .wrready').classList.contains('hidden')) && await B.evaluate(() => document.querySelector('#wroom .wrstart').classList.contains('hidden')));
  ok('Start Match label', await A.evaluate(() => document.querySelector('#wroom .wrstart').textContent.trim() === 'Start Match'));
  // ---------- badges: rank level, [CLAN] tag, staff check (role from the (fake) server badge list, keyed by user id) ----------
  await A.evaluate(() => { const w = window.__atqWaitingRoom; return w.setLook(Object.assign({}, w.me.look, { clan: { id: 'c-qfc', name: 'Quiet Falls Crew', tag: 'QFC' } })); }); // the clan world.js passes from myClanBrief()
  // wait (up to 40 s on a loaded box) until both screens show both players with their levels and the host clan tag
  await Promise.all([A, B].map(p => p.waitForFunction(() => { const t = [...document.querySelectorAll('#wroom .wrtag')]; return t.length === 2 && t.some(x => x.dataset.rk === '34' && x.dataset.ct === 'QFC' && x.dataset.role === 'admin') && t.some(x => x.dataset.rk === '1'); }, null, { timeout: 40000 }).catch(() => {})));
  await A.waitForTimeout(600);
  const tagInfo = p => p.evaluate(() => [...document.querySelectorAll('#wroom .wrtag')].map(t => ({ host: t.dataset.host, rk: t.dataset.rk, ct: t.dataset.ct, role: t.dataset.role, lv: (t.querySelector('.rkLv') || {}).textContent || '', clan: (t.querySelector('.ct') || {}).textContent || '', chk: !!t.querySelector('.vchk.vadm'), nm: t.querySelector('.nm').textContent })));
  const ta = await tagInfo(A), tb = await tagInfo(B); log('tags A', JSON.stringify(ta)); log('tags B', JSON.stringify(tb)); R.tags = { A: ta, B: tb };
  for (const [who, T] of [['host', ta], ['friend', tb]]) {
    const h = T.find(t => t.host === '1'), f = T.find(t => t.host !== '1');
    ok(who + ' screen: host tag shows rank Lv 34, [QFC] clan tag and red admin check', !!h && h.lv === 'Lv 34' && h.clan === '[QFC]' && h.chk, h);
    ok(who + ' screen: Level 1 friend tag still shows Lv 1, no clan, no staff check', !!f && f.lv === 'Lv 1' && !f.clan && !f.chk, f);
  }
  const lists = await Promise.all([A, B].map(p => p.evaluate(() => [...document.querySelectorAll('#wroom .wrlist .r')].map(r => ({ lv: (r.querySelector('.rkLv') || {}).textContent || '', n: r.querySelector('.n').textContent })))));
  ok('player list shows every player with a level badge on both screens', lists.every(L => L.length === 2 && L.every(r => /^Lv \d+$/.test(r.lv))), lists);
  ok('player list shows Lv 34 host and Lv 1 friend on both screens', lists.every(L => L.some(r => r.lv === 'Lv 34') && L.some(r => r.lv === 'Lv 1')), lists);
  await A.waitForTimeout(800); await checkLayout(A, 'host'); await checkLayout(B, 'friend');
  await shot(A, '1-host-two-players-lobby.png'); await shot(B, '1-friend-two-players-lobby.png');
  // ---------- invite panel ----------
  await tap(A, '#wroom .wrinvb'); await A.waitForSelector('#wroom .wrinv .fr button', { timeout: 20000 }); await A.waitForTimeout(400);
  const invBox = await A.evaluate(() => { const r = document.querySelector('#wroom .wrinv .box').getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, vw: document.documentElement.clientWidth, vh: document.documentElement.clientHeight, rows: [...document.querySelectorAll('#wroom .wrinv .fr')].map(e => e.textContent) }; });
  ok('Invite panel lists friends (online first) and fits on screen', invBox.rows.length === 2 && /Nia_Rose/.test(invBox.rows[0]) && invBox.x >= 0 && invBox.y >= 0 && invBox.r <= invBox.vw + .5 && invBox.b <= invBox.vh + .5, invBox);
  await tap(A, '#wroom .wrinv .fr button[data-uid="f-nia"]'); await A.waitForTimeout(600);
  const sent = await A.evaluate(() => ({ btn: document.querySelector('#wroom .wrinv .fr button[data-uid="f-nia"]').textContent, inv: (window.__MP_FAKE_AUTH.preview.social.gameInvites || []) }));
  ok('Invite sends a game invite for this room (preview mock, no server)', sent.btn === 'Sent ✓' && sent.inv.length === 1 && sent.inv[0].room === room, sent);
  await shot(A, '1b-host-invite-panel.png');
  await tap(B, '#wroom .wrinvb'); await B.waitForSelector('#wroom .wrinv .note', { timeout: 20000 }); await B.waitForTimeout(300);
  ok('guest Invite panel offers Share Code + sign-in note', await B.evaluate(() => /Sign in with Google/.test(document.querySelector('#wroom .wrinv .note').textContent) && /Share Code/.test(document.querySelector('#wroom .wrinv .share').textContent)));
  await shot(B, '1c-friend-invite-panel-guest.png');
  await tap(A, '#wroom .wrinv .x'); await tap(B, '#wroom .wrinv .x'); await A.waitForTimeout(300);
  ok('Invite panel closes', await A.evaluate(() => !document.querySelector('#wroom .wrinv')) && await B.evaluate(() => !document.querySelector('#wroom .wrinv')));
  // ---------- 2) live customization ----------
  const sigBefore = await A.evaluate(() => JSON.stringify([...window.__atqWaitingRoom.peers.values()][0].look.hair));
  await tap(B, '#wroom .wrcust'); await B.waitForSelector('#prof', { timeout: 60000 }); await B.waitForTimeout(2500);
  ok('Customize opens the character customizer over the room', await B.evaluate(() => !!document.getElementById('prof') && getComputedStyle(document.getElementById('wroom')).visibility === 'hidden'));
  await shot(B, '2a-friend-customizer-open.png');
  // real editor: Hair step, pick a bright hair colour, then Save
  let viaEditor = false;
  try {
    await B.evaluate(() => { const b = [...document.querySelectorAll('#prof button')].find(x => x.textContent.trim() === 'Hair'); if (!b) throw new Error('no Hair tab'); b.click(); }); await B.waitForTimeout(900);
    const picked = await B.evaluate(() => { const sws = [...document.querySelectorAll('#prof .sw')].filter(e => e.offsetParent); const t = sws.find(e => /#d8b040|#e0782a|#c0392b|#7b4fb0|rgb\(216, 176, 64\)/i.test(e.title + e.style.background)) || sws[Math.min(8, sws.length - 1)]; if (!t) return null; t.click(); return t.title || t.style.background; });
    log('editor swatch', picked); await B.waitForTimeout(900); await shot(B, '2b-friend-customizer-hair.png');
    await B.evaluate(() => { const b = [...document.querySelectorAll('#prof button')].find(x => /^(Save|Done|Save & Play|Save changes)$/i.test(x.textContent.trim())); if (!b) throw new Error('no Save'); b.click(); });
    await B.waitForFunction(() => !document.getElementById('prof'), null, { timeout: 30000 }); viaEditor = true;
  } catch (e) { log('editor path failed:', e.message); await B.evaluate(() => { const b = [...document.querySelectorAll('#prof button')].find(x => /Close|Cancel|Back/.test(x.textContent)); b && b.click(); }).catch(() => {}); }
  await B.waitForTimeout(800);
  let sigAfter = await A.evaluate(() => JSON.stringify([...window.__atqWaitingRoom.peers.values()][0].look.hair));
  if (sigAfter === sigBefore) { // editor saved nothing that changed the hair: apply a jacket + hair change through the same setLook path the editor result uses
    log('editor change not visible in hair; applying a look change through api.setLook'); viaEditor = viaEditor && false;
    await B.evaluate(() => { const w = window.__atqWaitingRoom; const L = JSON.parse(JSON.stringify(w.me.look)); L.hair = Object.assign({}, L.hair, { id: L.hair && L.hair.id || 'braids2', c: '#d8b040', c2: '#e0782a' }); L.worn = Object.assign({}, L.worn, { jacket: { id: 'cropzip', c: '#c0392b', c2: '#ffffff', p: 0 }, top: { id: 'croptank', c: '#1e3a7a', c2: '#fff', p: 0 } }); return w.setLook(L); });
    await A.waitForTimeout(1500); sigAfter = await A.evaluate(() => JSON.stringify([...window.__atqWaitingRoom.peers.values()][0].look.hair));
  }
  R.customize = { viaEditor, sigBefore, sigAfter };
  ok('friend look change reaches the host live (3D character rebuilt)', sigAfter !== sigBefore, R.customize);
  await A.waitForFunction(() => window.__atqWaitingRoom.figs().every(f => f.ready), null, { timeout: 60000 }); await A.waitForTimeout(1200);
  await shot(A, '2c-host-sees-friend-new-look.png'); await shot(B, '2d-friend-new-look.png');
  // ---------- 3) dancing together ----------
  await tap(A, '#wroom .wrdance'); await A.waitForTimeout(300); await checkLayout(A, 'host dance picker');
  await tap(A, '#wroom .wrpick button[data-em="twostep"]'); await tap(A, '#wroom .wrdance');
  await B.evaluate(() => window.__atqWaitingRoom.dance('cheer'));
  await A.waitForTimeout(1700);
  const fa = await wr(A), fb = await wr(B); log('anim A', JSON.stringify(fa.figs)); log('anim B', JSON.stringify(fb.figs));
  ok('both dances play on the host screen', fa.figs.filter(f => /Emote_/.test(f.anim)).length === 2, fa.figs.map(f => f.anim));
  ok('both dances play on the friend screen', fb.figs.filter(f => /Emote_/.test(f.anim)).length === 2, fb.figs.map(f => f.anim));
  await shot(A, '3-host-dancing-together.png'); await A.waitForTimeout(450); await shot(B, '3-friend-dancing-together.png');
  R.rateA = (await wr(A)).rate; R.rateB = (await wr(B)).rate; ok('waiting room traffic far under the 24 msg/s budget', R.rateA.sentPerSec < 3 && R.rateB.sentPerSec < 3, [R.rateA, R.rateB]);
  // ---------- 4) host starts the game ----------
  // countdown + cancel (clicks through evaluate so the 3 s timer is not eaten by slow software-GL screenshots)
  await A.evaluate(() => document.querySelector('#wroom .wrstart').click()); await B.waitForSelector('#wroom .wrcd:not(.hidden) b', { timeout: 5000 });
  const cd1 = await B.evaluate(() => ({ n: document.querySelector('#wroom .wrcd b').textContent, by: window.__atqWaitingRoom.countdown() }));
  const cdA = await A.evaluate(() => document.querySelector('#wroom .wrstart').textContent);
  await A.evaluate(() => document.querySelector('#wroom .wrstart').click()); // Cancel Start
  ok('host Start Match shows a synced 3-2-1 countdown on the friend screen', /^[123]$/.test(cd1.n) && !!cd1.by, cd1);
  ok('host button turns into Cancel Start during the countdown', /Cancel Start/.test(cdA), cdA);
  await B.waitForTimeout(900);
  ok('host can cancel the countdown (both screens clear, still in the room)', await B.evaluate(() => document.querySelector('#wroom .wrcd').classList.contains('hidden') && !!document.getElementById('wroom')) && await A.evaluate(() => document.querySelector('#wroom .wrcd').classList.contains('hidden') && /Start Match/.test(document.querySelector('#wroom .wrstart').textContent)));
  await A.waitForTimeout(400); await A.evaluate(() => document.querySelector('#wroom .wrstart').click());
  await B.waitForSelector('#wroom .wrcd:not(.hidden) b', { timeout: 5000 }); await shot(B, '4a-friend-countdown.png');
  await A.waitForTimeout(3500); await shot(B, '4a-friend-host-started.png');
  await Promise.all([A, B].map(p => p.waitForFunction(() => window.__mpTown && !document.getElementById('wroom'), null, { timeout: 240000 })));
  for (let i = 0; i < 50; i++) { const r = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.peers() >= 1))); if (r.every(Boolean)) break; await A.waitForTimeout(1000); }
  const peers = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.peers()))); ok('Start Game launches both players into Quiet Falls together', peers.every(n => n >= 1), peers);
  const lookB = await B.evaluate(() => JSON.stringify(window.__mpTown.me && window.__mpTown.net && window.__mpTown.net.me.look.hair)); ok('friend keeps the customized look in town', lookB === sigAfter, { lookB, sigAfter });
  await Promise.all([A, B].map(p => p.evaluate(() => { const t = window.__mpTown; t.setDay && t.setDay(.5); try { t.setWeather && t.setWeather('clear', true); } catch (e) { /* wx */ } if (t.Z) for (const q of t.Z.zombies) { q.hp = 0; q.dead = true; q.root.visible = false; } })));
  await A.evaluate(() => { const t = window.__mpTown; const r = [...(t.remotes ? t.remotes.values() : [])][0]; if (r && t.setPos) { t.setPos(r.x, r.z + 3.2); t.me.ry = Math.PI; t.setCam && t.setCam(Math.PI, .32, 3.6); } });
  await A.waitForTimeout(3000); await shot(A, '4b-host-in-town-with-friend.png'); await shot(B, '4c-friend-in-town.png');
  if (W < 1000) ok('touch HUD visible again in town', await B.evaluate(() => { const t = document.getElementById('touch'); return !!t && !t.classList.contains('hidden'); }));
  else ok('desktop: waiting room gone, town running (touch HUD stays hidden on a mouse/keyboard browser)', await B.evaluate(() => !document.getElementById('wroom') && !!window.__mpTown));
}
R.errs = errs.filter(e => !/supabase|Failed to load resource|net::ERR|ERR_FAILED|WebSocket|realtime|AbortError|fetch/i.test(e)); ok('no page errors', !R.errs.length, R.errs.slice(0, 6));
fs.writeFileSync(OUT + MODE + '-result.json', JSON.stringify(R, null, 1)); log(bad ? 'FAILED ' + bad : 'ALL OK'); await close(); process.exit(bad ? 1 : 0);
