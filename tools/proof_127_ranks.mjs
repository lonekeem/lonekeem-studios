// AQG-127 Rank Levels & Prestige Badges proof. Local only: Supabase blocked, town = local BroadcastChannel room (test-ranks-local), no real lobby.
import { chromium, devices } from 'playwright';
import fs from 'fs';
const BASE = process.env.ATQ_URL || 'http://127.0.0.1:4627/';
const OUT = process.env.ATQ_PROOF || '/home/box/atq-work/atq-ranks-proof';
const SIZES = (process.env.ATQ_SIZES || '852x393,915x412').split(',').map(s => s.split('x').map(Number));
const STAGES = (process.env.STAGES || 'title,story,town').split(',');
fs.mkdirSync(OUT, { recursive: true });
const fails = []; const ok = (n, p, e) => { if (!p) fails.push(n); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 400) : ''); };
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'];
const SEED = () => { if (sessionStorage.getItem('rkS')) return; sessionStorage.setItem('rkS', 1); if (localStorage.getItem('rkSeeded')) return; localStorage.setItem('rkSeeded', 1);
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: false, gore: true, music: 0, sfxVol: 0, ctlRev: 3, hints: false }));
  localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.welcome.v1', '{"claimed":1}');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1200, xp: 0, level: 3, kills: 0, owned: ['fists', 'pistol'], ammo: { light: 120 }, cur: 'pistol', outfits: ['classic'], welcomePackClaimed: true, meds: 1 })); };
async function toTitle(p) {
  for (let i = 0; i < 90; i++) { const r = await p.evaluate(() => { const s = document.getElementById('gateSkip'); if (s && s.offsetParent) s.click(); const w = document.getElementById('btnWarn'); if (w && w.offsetParent) w.click(); const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden')) && !!window.__atqRank; }).catch(() => false); if (r) return true; await p.waitForTimeout(400); }
  return false;
}
const rank = p => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('atq3_save') || 'null'); return { live: window.__atqRank.myRank(), stored: s && s.rank, cash: s && s.cash, liveCash: window.__atq.save && window.__atq.save.cash }; });
const banner = p => p.evaluate(() => { const e = document.getElementById('rkUp'); if (!e) return null; const r = e.getBoundingClientRect(); return { on: e.classList.contains('on'), text: e.innerText.replace(/\s+/g, ' '), box: [r.left | 0, r.top | 0, r.right | 0, r.bottom | 0], vw: innerWidth }; });
const hudBox = p => p.evaluate(() => { const e = document.getElementById('rkHud'); if (!e || !e.classList.contains('on')) return null; const r = e.getBoundingClientRect(); const hit = []; for (const b of document.querySelectorAll('#touch *')) { const q = b.getBoundingClientRect(); if (!q.width || getComputedStyle(b).visibility === 'hidden' || !b.offsetParent) continue; if (q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) hit.push(b.id || b.className); } const hp = document.getElementById('hpb').getBoundingClientRect(); const mm = document.getElementById('mini'); const m = mm && mm.offsetParent ? mm.getBoundingClientRect() : null; if (m && m.width && m.left < r.right && m.right > r.left && m.top < r.bottom && m.bottom > r.top) hit.push('MINIMAP'); return { box: [r.left | 0, r.top | 0, r.right | 0, r.bottom | 0], text: e.innerText, touchOverlap: hit, hpb: [hp.left | 0, hp.top | 0, hp.right | 0, hp.bottom | 0] }; });
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS });
for (const [W, H] of SIZES) {
  const tag = W + 'x' + H; const ua = W === 852 ? devices['iPhone 14'].userAgent : devices['Pixel 7'].userAgent;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: ua });
  await ctx.addInitScript(SEED); await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(180000); const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto(BASE + '?noprologue=1', { waitUntil: 'domcontentloaded' });
  ok(tag + ' title reached', await toTitle(p)); await p.waitForTimeout(1200);
  if (STAGES.includes('title')) {
    const r0 = await rank(p); ok(tag + ' fresh player = Lv 1 Rookie', r0.live.lv === 1 && r0.live.tier.name === 'Rookie', r0.live);
    // real event funnel: weekly bump() -> rankEvent -> addXP. 15 zombie kills = 150 XP = Lv 2
    await p.evaluate(() => window.__atqWeekly.bump('kills', 15)); await p.waitForTimeout(450);
    const b1 = await banner(p); const r1 = await rank(p);
    ok(tag + ' 15 kills -> Lv 2 + Rank Up toast', r1.live.lv === 2 && b1 && b1.on && /Rank Up!/i.test(b1.text) && /Level 2/.test(b1.text) && /\+\$100/.test(b1.text), { b1, lv: r1.live.lv });
    ok(tag + ' $100 paid into shared wallet', r1.liveCash === 1300 && r1.cash === 1300, r1);
    ok(tag + ' toast inside viewport', b1.box[0] >= 0 && b1.box[2] <= b1.vw && b1.box[1] >= 0, b1.box);
    await p.screenshot({ path: `${OUT}/${tag}-01-rankup-lv2.png` });
    await p.waitForTimeout(3800);
    // tier change: Scout at Lv 5 (840 XP). 6 nights = 720 XP -> 870 XP -> Lv 5; levels 3,4 = $100 each, 5 = $300 (new tier)
    await p.evaluate(() => window.__atqWeekly.bump('nights', 6)); await p.waitForTimeout(450);
    const b2 = await banner(p); const r2 = await rank(p);
    ok(tag + ' new tier Scout Lv 5 + "New Rank!" toast + $500', r2.live.lv === 5 && r2.live.tier.name === 'Scout' && /New Rank!/i.test(b2.text) && /Scout/.test(b2.text) && /\+\$500/.test(b2.text) && r2.liveCash === 1800, { b2, r2 });
    await p.screenshot({ path: `${OUT}/${tag}-02-newtier-scout.png` });
    // persists across reload, no double pay
    await p.waitForTimeout(3000);
    await p.goto(BASE + '?noprologue=1', { waitUntil: 'domcontentloaded' }); await toTitle(p); await p.waitForTimeout(1500);
    const r3 = await rank(p); ok(tag + ' reload: Lv 5 Scout, 870 XP, paid 5, cash unchanged', r3.live.lv === 5 && r3.live.xp === 870 && r3.stored.paid === 5 && r3.liveCash === 1800, r3);
    await p.evaluate(() => window.__atqWeekly.bump('kills', 1)); await p.waitForTimeout(300);
    const r4 = await rank(p); ok(tag + ' reload: more XP without level-up pays nothing', r4.live.xp === 880 && r4.liveCash === 1800, r4);
    // inventory card
    await p.evaluate(() => document.getElementById('btnInvT') && document.getElementById('btnInvT').click()); await p.waitForTimeout(400);
    const inv = await p.evaluate(() => (document.querySelector('#invStats .rkCard') || {}).innerText || ''); ok(tag + ' inventory shows rank card', /Lv 5/.test(inv) && /Scout/.test(inv), inv);
    await p.screenshot({ path: `${OUT}/${tag}-03-inventory-card.png` });
    // lobby (Online panel, localhost ?worldmock = mock rooms/board, never the real lobby)
    const p2 = await ctx.newPage(); await p2.goto(BASE + '?noprologue=1&worldmock=1', { waitUntil: 'domcontentloaded' }); await toTitle(p2);
    await p2.evaluate(async () => { const m = await import('/src/mp/world.js'); await m.openOnline('games'); }); await p2.waitForTimeout(1500);
    const lob = await p2.evaluate(() => ({ prof: (document.querySelector('#wProf .rkCard') || {}).innerText || '', rooms: [...document.querySelectorAll('#online .wroom .rkB')].map(e => e.innerText) }));
    ok(tag + ' lobby: my profile rank card + host badges on rooms', /Lv 5/.test(lob.prof) && lob.rooms.length === 3, lob);
    await p2.screenshot({ path: `${OUT}/${tag}-04-lobby.png` });
    await p2.evaluate(() => { const t = document.querySelector('#wTabs button[data-t="board"]'); t && t.click(); }); await p2.waitForTimeout(1500);
    const brd = await p2.evaluate(() => [...document.querySelectorAll('#wRows .wtr:not(.wth)')].slice(0, 10).map(r => (r.querySelector('.rkB') || {}).innerText + ' ' + (r.querySelector('b') || {}).innerText));
    ok(tag + ' leaderboard rows show rank badges (me = my real level)', brd.filter(x => /Lv \d+/.test(x)).length >= 8 && brd.some(x => /Lv 5 Keem/.test(x)), brd);
    await p2.screenshot({ path: `${OUT}/${tag}-05-leaderboard.png` });
    await p2.close();
  }
  if (STAGES.includes('story')) {
    await p.evaluate(() => { const c = document.querySelector('#inv .back, #invBack, #btnInvBack'); c && c.click(); });
    await p.evaluate(async () => { const S = await import('/src/game/story.js'); window.__atq.play(S.SURVIVAL_STEP, {}); });
    await p.waitForFunction(() => window.__atq.game && window.__atq.game.running && window.__atq.game.zombies && window.__atq.game.zombies.some(z => !z.dead), null, { timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(2500);
    const k = await p.evaluate(async () => { const g = window.__atq.game; const before = window.__atqRank.myRank().xp; const z = (g.zombies || []).find(z => !z.dead); if (!z) return { err: 'no zombie', before }; z.playerHit = true; g.killZ(z, null, { head: true }); await new Promise(r => setTimeout(r, 300)); return { before, after: window.__atqRank.myRank().xp }; });
    ok(tag + ' Survival: real headshot kill = +15 career XP', k.after - k.before === 15, k);
    await p.waitForTimeout(900);
    const hb = await hudBox(p); ok(tag + ' Survival HUD rank chip under health bar, clear of #touch + minimap', hb && /Lv 5/.test(hb.text) && hb.touchOverlap.length === 0 && hb.box[1] >= hb.hpb[3], hb);
    await p.screenshot({ path: `${OUT}/${tag}-06-survival-hud.png` });
    await p.evaluate(() => { try { window.__atq.toTitle ? window.__atq.toTitle() : window.__atq.game.leave(); } catch (e) {} });
    await p.goto(BASE + '?noprologue=1', { waitUntil: 'domcontentloaded' }); await toTitle(p); await p.waitForTimeout(800);
  }
  if (STAGES.includes('town')) {
    const enter = async (pg, name) => { await pg.evaluate(async (name) => {
      const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = name;
      const tw = await import('/src/mp/town/town.js'); document.querySelector('#title').classList.add('hidden');
      await tw.enterTown({ look: L, local: true, room: 'test-ranks-local', onExit: () => {} }); }, name);
      await pg.waitForFunction(() => !!window.__mpTown, null, { timeout: 240000 });
      await pg.evaluate(() => { for (const id of ['title', 'warning', 'loading']) { const e = document.getElementById(id); if (e) { e.classList.add('hidden'); } } const T = window.__mpTown; try { T.ACT && T.ACT.TUT && T.ACT.TUT.skip(); } catch (e) {} try { T.setWeather('clear', true); T.setDay(0.42); } catch (e) {} }); };
    await enter(p, 'Keem');
    // a second player, fed through the real Net.recv() path in this tab (local test room only; never the real lobby / Supabase): Tilly, Veteran Lv 23
    const me = await p.evaluate(() => ({ x: window.__mpTown.me.x, z: window.__mpTown.me.z, ry: window.__mpTown.me.ry, rk: window.__mpTown.net.me.rk }));
    ok(tag + ' town: my hello carries my rank level', me.rk === 5, me);
    await p.evaluate(m => { const T = window.__mpTown; const look = JSON.parse(JSON.stringify(T.net.me.look)); look.name = 'Tilly';
      const px = m.x + Math.sin(m.ry) * 3.4, pz = m.z + Math.cos(m.ry) * 3.4; window.__rkPeer = { rk: 23, px, pz };
      T.net.recv({ k: 'hello', id: 'rkpeer', name: 'Tilly', look, rk: 23 });
      window.__rkPeerIv = setInterval(() => { const P = window.__rkPeer; T.net.recv({ k: 'st', id: 'rkpeer', s: { x: P.px, z: P.pz, ry: m.ry + Math.PI, sp: 0, spd: 0, f: 0 }, ts: performance.timeOrigin + performance.now() }); if ((window.__rkHi = (window.__rkHi || 0) + 1) % 25 === 0) T.net.recv({ k: 'hello', id: 'rkpeer', name: 'Tilly', lk: 1, rk: P.rk }); }, 100); }, me);
    await p.waitForFunction(() => [...window.__mpTown.remotes.values()].some(r => r.tag && r.tag.userData.rk === 23), null, { timeout: 60000 }).catch(() => {});
    const rt = await p.evaluate(() => [...window.__mpTown.remotes.values()].map(r => ({ name: r.name, rk: r.tag && r.tag.userData.rk, vis: r.tag && r.tag.visible })));
    ok(tag + ' town: remote overhead tag has Lv 23 badge', rt.some(r => r.rk === 23), rt);
    await p.evaluate(() => { const T = window.__mpTown; try { T.setCam((T.me.ry || 0) + Math.PI, 0.12, 5.2); } catch (e) {} });
    await p.waitForTimeout(2500);
    const tagPos = () => p.evaluate(() => { const T = window.__mpTown; const r = [...T.remotes.values()].find(r => r.tag); if (!r) return null; const v = r.tag.position.clone().project(T.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, vis: r.tag.visible }; });
    await p.screenshot({ path: `${OUT}/${tag}-07-town-overhead-tag.png` });
    const tb = await tagPos(); console.log('tag at', JSON.stringify(tb));
    if (tb && tb.vis) await p.screenshot({ path: `${OUT}/${tag}-08-town-tag-zoom.png`, clip: { x: Math.max(0, tb.x - 110), y: Math.max(0, tb.y - 45), width: 220, height: 80 } });
    // chat: Tilly says hi (rank from her hello), I say thanks (own rank)
    await p.evaluate(() => window.__mpTown.net.recv({ k: 'ev', id: 'rkpeer', e: { t: 'chat', id: null, name: 'Tilly', text: 'gg nice shot', uid: null } }));
    await p.evaluate(() => { const f = document.querySelector('#mpt .chatform'); f.querySelector('input').value = 'thanks!'; f.requestSubmit(); });
    await p.waitForTimeout(600);
    const ch = await p.evaluate(() => [...document.querySelectorAll('#mpt .chatlog > div')].map(d => d.innerText.replace(/\s+/g, ' ')));
    ok(tag + ' town chat: rank badges next to names', ch.some(x => /Lv 23 Tilly: gg nice shot/.test(x)) && ch.some(x => /Lv 5 Keem: thanks!/.test(x)), ch);
    await p.screenshot({ path: `${OUT}/${tag}-08b-town-chat.png` });
    // real town zombie kill (headshot) -> +15 XP
    const tk = await p.evaluate(async () => { const T = window.__mpTown; await new Promise(r => setTimeout(r, 1000)); const before = window.__atqRank.myRank().xp; const z = T.Z.zombies.filter(z => !z.dead).sort((a, b) => Math.hypot(a.root.position.x - T.me.x, a.root.position.z - T.me.z) - Math.hypot(b.root.position.x - T.me.x, b.root.position.z - T.me.z))[0]; if (!z) return { err: 'no zombie' }; const dir = { x: 0, y: 0, z: 1, clone() { return this; }, setY() { return this; }, lengthSq() { return 1; }, normalize() { return this; } }; T.Z.hurt(z, 9999, dir, { head: true }); await new Promise(r => setTimeout(r, 1500)); return { before, after: window.__atqRank.myRank().xp }; });
    ok(tag + ' town: real headshot zombie kill = +15 career XP', tk.after - tk.before === 15, tk);
    const ev = await p.evaluate(async () => { const x0 = window.__atqRank.myRank().xp; dispatchEvent(new CustomEvent('atq:supply')); const x1 = window.__atqRank.myRank().xp; dispatchEvent(new CustomEvent('atq:pvpkill')); const x2 = window.__atqRank.myRank().xp; dispatchEvent(new CustomEvent('atq:boss')); const x3 = window.__atqRank.myRank().xp; return [x1 - x0, x2 - x1, x3 - x2]; });
    ok(tag + ' supply drop +75, PvP takedown +50, boss +250', ev[0] === 75 && ev[1] === 50 && ev[2] === 250, ev);
    // send budget: hello with rank, no extra messages
    const nb = await p.evaluate(async () => { const N = window.__mpTown.net; const a = N.stats.sent; await new Promise(r => setTimeout(r, 5000)); return { perSec: (N.stats.sent - a) / 5 }; });
    ok(tag + ' net send rate stays under 24 msg/s', nb.perSec < 24, nb);
    // level up inside Quiet Falls: cash goes into the town bag, my hello rank updates
    const bag0 = await p.evaluate(() => window.__mpTown.bag.count('cash'));
    const need = await p.evaluate(() => { const R = window.__atqRank; const r = R.myRank(); return R.totalFor(r.lv + 1) - r.xp; });
    await p.evaluate(n => window.__atqWeekly.bump('jobs', Math.ceil(n / 40)), need); await p.waitForTimeout(500);
    const up = await p.evaluate(() => ({ lv: window.__atqRank.myRank().lv, bag: window.__mpTown.bag.count('cash'), rk: window.__mpTown.net.me.rk, save: window.__atq.save.cash, banner: document.getElementById('rkUp').innerText.replace(/\s+/g, ' ') }));
    ok(tag + ' town level-up: Rank Up toast, +$100 in town bag + save, hello rank updated', up.lv === 6 && up.bag - bag0 === 100 && up.save === up.bag && up.rk === 6 && /Level 6/.test(up.banner), { bag0, ...up });
    const hb = await hudBox(p); ok(tag + ' town HUD rank chip under health bar, clear of #touch + minimap', hb && /Lv 6/.test(hb.text) && hb.touchOverlap.length === 0, hb);
    await p.screenshot({ path: `${OUT}/${tag}-09-town-rankup-hud.png` });
    // Tilly ranks up to Elite Lv 31 -> her next keep-alive hello re-draws only her nametag
    await p.evaluate(() => { window.__rkPeer.rk = 31; });
    await p.waitForFunction(() => [...window.__mpTown.remotes.values()].some(r => r.tag && r.tag.userData.rk === 31), null, { timeout: 15000 }).catch(() => {});
    ok(tag + ' remote rank-up re-tags (Lv 31 Elite) from the keep-alive hello', await p.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.tag && r.tag.userData.rk === 31)));
    await p.waitForTimeout(3800); await p.screenshot({ path: `${OUT}/${tag}-10-town-elite-tag.png` });
    const tb2 = await tagPos(); if (tb2 && tb2.vis) await p.screenshot({ path: `${OUT}/${tag}-11-town-elite-tag-zoom.png`, clip: { x: Math.max(0, tb2.x - 110), y: Math.max(0, tb2.y - 45), width: 220, height: 80 } });
    await p.evaluate(() => clearInterval(window.__rkPeerIv));
  }
  ok(tag + ' no page errors', errs.length === 0, errs);
  await ctx.close();
}
await b.close();
console.log(fails.length ? 'FAILED ' + fails.length + ': ' + fails.join(' | ') : 'ALL OK'); process.exit(fails.length ? 1 : 0);
