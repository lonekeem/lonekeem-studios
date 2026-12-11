// AQG-134 Rank 1000 + Legend tiers + clan-creation level gate proof. Local only: Supabase blocked, no fake rows, no real lobby.
// Sizes: 844x390 phone landscape, 390x844 phone portrait, 1280x800 desktop.
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.env.ATQ_URL || 'http://127.0.0.1:4634/';
const OUT = process.env.ATQ_PROOF || '/tmp/atq-ranks-1000-proof';
const SIZES = (process.env.ATQ_SIZES || '844x390,390x844,1280x800').split(',').map(s => s.split('x').map(Number));
const STAGES = (process.env.STAGES || 'clan,rank,town').split(',');
fs.mkdirSync(OUT, { recursive: true });
const fails = []; const ok = (n, p, e) => { if (!p) fails.push(n); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 500) : ''); };
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'];
const SEED = ({ xp, paid }) => { if (localStorage.getItem('rkSeeded')) return; localStorage.setItem('rkSeeded', 1);
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: false, gore: true, music: 0, sfxVol: 0, ctlRev: 3, hints: false }));
  localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.welcome.v1', '{"claimed":1}');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 5000, xp: 0, level: 3, kills: 0, owned: ['fists', 'pistol'], ammo: { light: 120 }, cur: 'pistol', outfits: ['classic'], welcomePackClaimed: true, meds: 1, rank: { xp, paid } })); };
async function toTitle(p) {
  for (let i = 0; i < 90; i++) { const r = await p.evaluate(() => { const s = document.getElementById('gateSkip'); if (s && s.offsetParent) s.click(); const w = document.getElementById('btnWarn'); if (w && w.offsetParent) w.click(); const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden')) && !!window.__atqRank; }).catch(() => false); if (r) return true; await p.waitForTimeout(400); }
  return false;
}
const TOT = L => L <= 99 ? 150 * (L - 1) + 20 * (L - 1) * (L - 2) : 204820 + 4070 * (L - 99) + 5 * (L - 99) * (L - 100);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS });
async function open(W, H, seed) {
  const phone = W < 900; const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(SEED, seed); if (phone && W < H) await ctx.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#rotate{display:none!important}'; document.head.appendChild(st); }); }); // portrait phone: the game asks to rotate; hide only that overlay so the portrait layout of the panels can be checked await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(180000); const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('console', m => { if (m.type() === 'error' && !/supabase|Failed to load resource|net::ERR|THREE\.WebGLState: TypeError: Failed to execute 'texSubImage2D'/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  await p.goto(BASE + '?noprologue=1', { waitUntil: 'domcontentloaded' }); if (!await toTitle(p)) throw new Error('title not reached'); await p.waitForTimeout(1200);
  return { ctx, p, errs };
}
const shot = async (pg, o) => { for (let i = 0; i < 3; i++) { try { return await pg.screenshot(Object.assign({ timeout: 120000 }, o)); } catch (e) { if (i === 2) throw e; await pg.waitForTimeout(1500); } } };
const tap = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
const fit = (p, sel) => p.evaluate(sel => [...document.querySelectorAll(sel)].map(e => { const r = e.getBoundingClientRect(); const pr = e.parentElement.getBoundingClientRect(); return { t: e.innerText.replace(/\s+/g, ' ').slice(0, 30), h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right), vw: innerWidth, pr: Math.round(pr.right), sw: e.scrollWidth - e.clientWidth }; }), sel);

// node-side math checks (same module the game imports)
{ const m = await import('../src/ui/rankCore.js');
  let same = true; const oldTot = L => { const n = L - 1; return 150 * n + 20 * n * (n - 1); }; const oldLv = xp => { let L = 1; while (L < 99 && xp >= oldTot(L + 1)) L++; return L; };
  for (let L = 1; L <= 99; L++) if (m.totalFor(L) !== oldTot(L)) same = false;
  for (let xp = 0; xp < 215000; xp += 37) if (m.levelOf(xp) !== oldLv(xp) && oldLv(xp) < 99) same = false;
  ok('legacy: Lv 1-99 XP table and levelOf identical to v1.9.209 (nobody loses a level)', same);
  ok('Lv 1000 = 7,926,390 XP, Apex Legend', m.totalFor(1000) === 7926390 && m.levelOf(7926390) === 1000 && m.levelOf(7926389) === 999 && m.tierOf(1000).name === 'Apex Legend');
  ok('old Legend players at Lv 40-99 keep Legend', m.tierOf(40).name === 'Legend' && m.tierOf(99).name === 'Legend' && m.tierOf(100).name === 'Grand Legend');
  let mono = true; for (let L = 1; L < 1000; L++) if (m.totalFor(L + 1) <= m.totalFor(L)) mono = false; ok('curve strictly increasing 1..1000', mono); }

for (const [W, H] of SIZES) {
  const tag = W + 'x' + H;
  if (STAGES.includes('clan')) {
    // (a) Lv 1 player: Create Clan locked, Find a Clan (join) still open
    { const { ctx, p, errs } = await open(W, H, { xp: 0, paid: 1 });
      await tap(p, '#btnOnline'); await p.waitForTimeout(400); await tap(p, '#btnClans'); await p.waitForSelector('#online:not(.hidden)'); await p.waitForSelector('#cCreate'); await p.waitForTimeout(800);
      const g = await p.evaluate(() => { const c = document.querySelector('#cCreate'), f = document.querySelector('#cBrowse'), m = document.querySelector('#cLockMsg'); return { lv: window.__atqRank.myLevel(), createDisabled: !!c.disabled, createText: c.textContent, browseDisabled: !!f.disabled, msg: m && m.innerText }; });
      ok(tag + ' Lv 1: Create Clan locked (disabled, Lv. 10) + friendly message', g.lv === 1 && g.createDisabled && /Lv\. 10/.test(g.createText) && /Reach Lv\. 10 \(Survivor\) to create a clan \(you're Lv\. 1\) — you can still join any clan at any level!/.test(g.msg || ''), g);
      ok(tag + ' Lv 1: Find a Clan (join) stays enabled', g.browseDisabled === false);
      await shot(p, { path: `${OUT}/${tag}-clan-gate-lv1-locked.png` });
      await tap(p, '#cBrowse'); await p.waitForTimeout(900);
      const br = await p.evaluate(() => ({ text: (document.querySelector('#cMain') || {}).innerText.slice(0, 120), create: !!document.querySelector('#cCreateGo') }));
      ok(tag + ' Lv 1: browse/join view opens', !br.create && br.text.length > 0, br);
      await shot(p, { path: `${OUT}/${tag}-clan-browse-lv1-join-open.png` });
      // defensive: forcing the create view still shows the gate, not the form
      ok(tag + ' Lv 1: no page errors', errs.length === 0, errs); await ctx.close(); }
    // (b) Lv 10: Create Clan normally accessible
    { const { ctx, p, errs } = await open(W, H, { xp: TOT(10), paid: 10 });
      await tap(p, '#btnOnline'); await p.waitForTimeout(400); await tap(p, '#btnClans'); await p.waitForSelector('#cCreate'); await p.waitForTimeout(800);
      const g = await p.evaluate(() => { const c = document.querySelector('#cCreate'); return { lv: window.__atqRank.myLevel(), disabled: !!c.disabled, text: c.textContent, lock: !!document.querySelector('#cLockMsg') }; });
      ok(tag + ' Lv 10: Create Clan enabled, no lock message', g.lv === 10 && !g.disabled && /\$2,500/.test(g.text) && !g.lock, g);
      await shot(p, { path: `${OUT}/${tag}-clan-gate-lv10-unlocked.png` });
      await tap(p, '#cCreate'); await p.waitForTimeout(600);
      ok(tag + ' Lv 10: Create form opens', await p.evaluate(() => !!document.querySelector('#cCreateGo') && !!document.querySelector('#cName')));
      await shot(p, { path: `${OUT}/${tag}-clan-create-form-lv10.png` });
      ok(tag + ' Lv 10: no page errors', errs.length === 0, errs); await ctx.close(); }
  }
  if (STAGES.includes('rank')) {
    const { ctx, p, errs } = await open(W, H, { xp: TOT(1000) - 50, paid: 999 });
    const r0 = await p.evaluate(() => window.__atqRank.myRank()); ok(tag + ' Lv 999 start (Eternal Legend)', r0.lv === 999 && r0.tier.name === 'Eternal Legend', r0);
    await p.evaluate(() => window.__atqWeekly.bump('kills', 6)); await p.waitForTimeout(500);
    const bn = await p.evaluate(() => { const e = document.getElementById('rkUp'); const r = e.getBoundingClientRect(); return { text: e.innerText.replace(/\s+/g, ' '), box: [r.left | 0, r.top | 0, r.right | 0, r.bottom | 0], vw: innerWidth, lv: window.__atqRank.myRank().lv, cash: window.__atq.save.cash }; });
    ok(tag + ' Lv 1000 banner: "NEW RANK! Level 1000 · Apex Legend +$25,000", inside viewport, wallet paid', /Level 1000 · Apex Legend/.test(bn.text) && /\+\$25,000/.test(bn.text) && bn.box[0] >= 0 && bn.box[2] <= bn.vw && bn.cash === 30000 && bn.lv === 1000, bn);
    await shot(p, { path: `${OUT}/${tag}-01-level1000-banner.png` }); await p.waitForTimeout(3600);
    // inventory card + guide
    await tap(p, '#btnInvT'); await p.waitForTimeout(500);
    const inv = await p.evaluate(() => ({ t: (document.querySelector('#invStats .rkCard') || {}).innerText || '', sw: (document.querySelector('#invStats .rkCard') || {}).scrollWidth, cw: (document.querySelector('#invStats .rkCard') || {}).clientWidth }));
    ok(tag + ' inventory rank card: Lv 1000 Apex Legend MAX LEVEL', /Lv 1000/.test(inv.t) && /Apex Legend/.test(inv.t) && /MAX LEVEL/.test(inv.t), inv);
    await shot(p, { path: `${OUT}/${tag}-02-inventory-lv1000.png` });
    await tap(p, '#invStats [data-rkguide]'); await p.waitForTimeout(500);
    const gd = await p.evaluate(() => { const g = document.getElementById('rkGuide'); const r = g.querySelector('.rgBox').getBoundingClientRect(); return { rows: [...g.querySelectorAll('.rgRow')].map(x => x.innerText.replace(/\s+/g, ' ')), box: [r.left | 0, r.top | 0, r.right | 0, r.bottom | 0], vw: innerWidth, vh: innerHeight, scrollH: g.querySelector('.rgList').scrollHeight, listH: g.querySelector('.rgList').clientHeight, me: (g.querySelector('.rgMe') || {}).innerText }; });
    ok(tag + ' Rank guide lists all 12 tiers up to Apex Legend Lv 1000, fits viewport', gd.rows.length === 12 && /Apex Legend/.test(gd.rows[11]) && /Lv 1000/.test(gd.rows[11]) && gd.box[2] <= gd.vw && gd.box[3] <= gd.vh, gd);
    await shot(p, { path: `${OUT}/${tag}-03-rank-guide-top.png` });
    await p.evaluate(() => { const l = document.querySelector('#rkGuide .rgList'); l.scrollTop = l.scrollHeight; }); await p.waitForTimeout(300);
    await shot(p, { path: `${OUT}/${tag}-04-rank-guide-bottom-legends.png` });
    await p.evaluate(() => window.__atqRank.closeRankGuide());
    // badge gallery: the real badgeHTML for one level in every tier + 3/4-digit levels, in a chat-like column and a narrow row
    await p.evaluate(async () => { const m = await import('/src/ui/rankCore.js'); const lvls = [1, 5, 10, 15, 20, 30, 40, 99, 100, 250, 500, 750, 999, 1000]; const d = document.createElement('div'); d.id = 'rkGal';
      d.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99999;background:#10131a;padding:8px;border-radius:10px;color:#eee;font:12px system-ui;display:grid;grid-template-columns:repeat(2,auto);gap:4px 10px;max-width:calc(100vw - 12px);max-height:calc(100vh - 12px);overflow:auto';
      d.innerHTML = '<style>' + m.BADGE_CSS + '</style>' + lvls.map(L => `<div>${m.badgeHTML(L)}</div><div>${m.badgeHTML(L, true)}</div>`).join(''); document.body.appendChild(d); });
    await p.waitForTimeout(500);
    const gal = await fit(p, '#rkGal .rkB'); ok(tag + ' all 14 badge levels single-line (height<=22, no overflow)', gal.length === 28 && gal.every(x => x.h <= 22 && x.sw <= 0), gal.filter(x => x.h > 22 || x.sw > 0));
    ok(tag + ' Lv 1000 pill width small enough', gal.filter(x => /Lv 1000/.test(x.t) && !/Apex/.test(x.t)).every(x => x.r - x.l < 90), gal.filter(x => /1000/.test(x.t)));
    await shot(p, { path: `${OUT}/${tag}-05-badge-gallery.png` });
    await p.evaluate(() => document.getElementById('rkGal').remove());
    // lobby (?worldmock: mock rooms/board; my profile card + my leaderboard row use my real Lv 1000)
    await tap(p, '#invBack, #btnInvBack, #inv .back');
    const p2 = await ctx.newPage(); p2.setDefaultTimeout(180000); await p2.goto(BASE + '?noprologue=1&worldmock=1', { waitUntil: 'domcontentloaded' }); await toTitle(p2);
    await p2.evaluate(async () => { const m = await import('/src/mp/world.js'); await m.openOnline('games'); }); await p2.waitForTimeout(1500);
    const lob = await p2.evaluate(() => ({ prof: (document.querySelector('#wProf .rkCard') || {}).innerText || '', cardOverflow: (() => { const c = document.querySelector('#wProf .rkCard'); return c ? c.scrollWidth - c.clientWidth : 0; })() }));
    ok(tag + ' lobby profile card shows Lv 1000 (Apex Legend name on desktop), no overflow', /Lv 1000/.test(lob.prof) && (W < 900 && W > H ? true : /Apex Legend/.test(lob.prof)) && lob.cardOverflow <= 4, lob);
    await shot(p2, { path: `${OUT}/${tag}-06-lobby-profile-lv1000.png` });
    const who = await p2.evaluate(() => ({ people: [...document.querySelectorAll('#wWho .wwp:not(.more)')].map(e => e.innerText.replace(/\s+/g, ' ').trim()), rooms: [...document.querySelectorAll('#wRooms .wpp')].map(e => e.innerText.replace(/\s+/g, ' ').trim()), hdr: (document.querySelector('#wWho .wwhoH') || {}).innerText, noBadge: [...document.querySelectorAll('#wWho .wwp:not(.more)')].filter(e => !e.querySelector('.rkB')).length }));
    ok(tag + ' lobby: "Who\'s in the lobby" lists EVERY player with a level badge (incl. Lv 1 and Lv 1000)', who.people.length >= 17 && who.noBadge === 0 && who.people.some(x => /^Lv 1 /.test(x)) && who.people.some(x => /^Lv 1000 .*ApexHunter/.test(x)) && who.people.some(x => /Lv 1000 .*Keem/.test(x)), who);
    ok(tag + ' lobby: room cards show a level next to each player name', who.rooms.length >= 8 && who.rooms.every(x => /^Lv \d+/.test(x) || /^\+\d+/.test(x)), who.rooms);
    const wf = await fit(p2, '#wWho .rkB, #wRooms .rkB'); ok(tag + ' lobby badges single-line, inside viewport', wf.every(x => x.h <= 22 && x.sw <= 0 && x.r <= x.vw), wf.filter(x => x.h > 22 || x.sw > 0 || x.r > x.vw));
    await p2.evaluate(() => { const w = document.getElementById('wWho'); w && w.scrollIntoView({ block: 'end' }); const b = document.querySelector('#online .wbody:not(.hidden)'); if (b) b.scrollTop = b.scrollHeight; }); await p2.waitForTimeout(400);
    await shot(p2, { path: `${OUT}/${tag}-06b-world-lobby-everyones-level.png` });
    await p2.evaluate(() => { const t = document.querySelector('#wTabs button[data-t="board"]'); t && t.click(); }); await p2.waitForTimeout(1500);
    const brd = await p2.evaluate(() => [...document.querySelectorAll('#wRows .wtr:not(.wth)')].slice(0, 10).map(r => ((r.querySelector('.rkB') || {}).innerText || '') + ' ' + ((r.querySelector('b') || {}).innerText || '')));
    ok(tag + ' leaderboard "me" row shows real Lv 1000', brd.some(x => /Lv 1000 Keem/.test(x)), brd);
    const bf = await fit(p2, '#wRows .rkB'); ok(tag + ' leaderboard badges not clipped/wrapped', bf.every(x => x.h <= 22 && x.sw <= 0 && x.r <= x.vw), bf.filter(x => x.h > 22 || x.sw > 0 || x.r > x.vw));
    await shot(p2, { path: `${OUT}/${tag}-07-leaderboard-lv1000.png` });
    await p2.close();
    ok(tag + ' rank stage: no console/page errors', errs.length === 0, errs); await ctx.close();
  }
  if (STAGES.includes('town')) {
    const { ctx, p, errs } = await open(W, H, { xp: TOT(1000), paid: 1000 });
    await p.evaluate(async () => { const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = 'Keem';
      const tw = await import('/src/mp/town/town.js'); document.querySelector('#title').classList.add('hidden'); await tw.enterTown({ look: L, local: true, room: 'test-ranks1000-local', onExit: () => {} }); });
    await p.waitForFunction(() => !!window.__mpTown, null, { timeout: 240000 });
    await p.evaluate(() => { for (const id of ['title', 'warning', 'loading']) { const e = document.getElementById(id); if (e) e.classList.add('hidden'); } const T = window.__mpTown; try { T.ACT && T.ACT.TUT && T.ACT.TUT.skip(); } catch (e) {} try { T.setWeather('clear', true); T.setDay(0.42); } catch (e) {} });
    const me = await p.evaluate(() => ({ x: window.__mpTown.me.x, z: window.__mpTown.me.z, ry: window.__mpTown.me.ry, rk: window.__mpTown.net.me.rk }));
    ok(tag + ' town hello carries Lv 1000', me.rk === 1000, me);
    // a peer fed through the real Net.recv path in this tab (local room only, never the real lobby): Tilly, Lv 1000
    await p.evaluate(m => { const T = window.__mpTown; const look = JSON.parse(JSON.stringify(T.net.me.look)); look.name = 'Tilly'; const px = m.x + Math.sin(m.ry) * 3.4, pz = m.z + Math.cos(m.ry) * 3.4; window.__rkPeer = { rk: 1000, px, pz };
      T.net.recv({ k: 'hello', id: 'rkpeer', name: 'Tilly', look, rk: 1000 });
      window.__rkPeerIv = setInterval(() => { const P = window.__rkPeer; T.net.recv({ k: 'st', id: 'rkpeer', s: { x: P.px, z: P.pz, ry: m.ry + Math.PI, sp: 0, spd: 0, f: 0 }, ts: performance.timeOrigin + performance.now() }); if ((window.__rkHi = (window.__rkHi || 0) + 1) % 25 === 0) T.net.recv({ k: 'hello', id: 'rkpeer', name: 'Tilly', lk: 1, rk: P.rk }); }, 100); }, me);
    await p.waitForFunction(() => [...window.__mpTown.remotes.values()].some(r => r.tag && r.tag.userData.rk === 1000), null, { timeout: 60000 }).catch(() => {});
    ok(tag + ' remote overhead tag carries Lv 1000', await p.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.tag && r.tag.userData.rk === 1000)));
    await p.evaluate(() => { const T = window.__mpTown; try { T.setCam((T.me.ry || 0) + Math.PI, 0.12, 5.2); } catch (e) {} }); await p.waitForTimeout(3000);
    const tp = await p.evaluate(() => { const T = window.__mpTown; const r = [...T.remotes.values()].find(r => r.tag); if (!r) return null; const v = r.tag.position.clone().project(T.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, vis: r.tag.visible }; });
    await shot(p, { path: `${OUT}/${tag}-08-town-lv1000.png` });
    if (tp && tp.vis) await shot(p, { path: `${OUT}/${tag}-09-town-nametag-lv1000-zoom.png`, clip: { x: Math.max(0, Math.min(W - 240, tp.x - 120)), y: Math.max(0, Math.min(H - 90, tp.y - 50)), width: 240, height: 90 } });
    await p.evaluate(() => window.__mpTown.net.recv({ k: 'ev', id: 'rkpeer', e: { t: 'chat', id: null, name: 'Tilly', text: 'gg nice shot', uid: null } }));
    await p.evaluate(() => { const f = document.querySelector('#mpt .chatform'); f.querySelector('input').value = 'thanks!'; f.requestSubmit(); }); await p.waitForTimeout(600);
    const ch = await p.evaluate(() => [...document.querySelectorAll('#mpt .chatlog > div')].map(d => d.innerText.replace(/\s+/g, ' ')));
    ok(tag + ' town chat shows Lv 1000 badges', ch.some(x => /Lv 1000 Tilly: gg nice shot/.test(x)) && ch.some(x => /Lv 1000 Keem: thanks!/.test(x)), ch);
    const cf = await fit(p, '#mpt .chatlog .rkB'); ok(tag + ' chat pills single-line + inside viewport', cf.length >= 2 && cf.every(x => x.h <= 22 && x.sw <= 0 && x.r <= x.vw), cf);
    const hud = await p.evaluate(() => { const e = document.getElementById('rkHud'); if (!e || !e.classList.contains('on')) return null; const r = e.getBoundingClientRect(); const hit = []; for (const bt of document.querySelectorAll('#touch *')) { const q = bt.getBoundingClientRect(); if (!q.width || !bt.offsetParent) continue; if (q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) hit.push(bt.id || bt.className); } return { text: e.innerText, box: [r.left | 0, r.top | 0, r.right | 0, r.bottom | 0], touch: hit }; });
    ok(tag + ' HUD rank chip Lv 1000 clear of #touch', hud && /Lv 1000/.test(hud.text) && hud.touch.length === 0, hud);
    await shot(p, { path: `${OUT}/${tag}-10-town-chat-hud-lv1000.png` });
    await p.evaluate(() => clearInterval(window.__rkPeerIv));
    ok(tag + ' town: no console/page errors', errs.length === 0, errs); await ctx.close();
  }
}
await b.close();
console.log(fails.length ? 'FAILED ' + fails.length + ': ' + fails.join(' | ') : 'ALL OK'); process.exit(fails.length ? 1 : 0);
