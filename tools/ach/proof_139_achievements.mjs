// AQG-139 Achievements & Milestone Trophies proof: unlock -> Trophy toast, panel layout, claim pays once, Claim All, reload persistence.
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4323/';
const OUT = process.env.ATQ_PROOF || '/home/box/atq-work/atq-achievements-proof';
fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.ATQ_SIZES || '852x393,915x412').split(',').map(s => s.split('x').map(Number));
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 400) : ''); };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
async function toTitle(p) {
  for (let i = 0; i < 60; i++) {
    const t = await p.evaluate(() => { const sk = document.getElementById('gateSkip') || document.querySelector('.iv-skip'); if (sk) sk.click(); const w = document.getElementById('btnWarn'); if (w && !w.closest('.hidden')) w.click(); const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden')); }).catch(() => false);
    if (t) return true; await p.waitForTimeout(400);
  } return false;
}
const closePopups = p => p.evaluate(() => { for (const s of ['#lgClose', '#wpLater', '#tutSkip']) { const e = document.querySelector(s); if (e && e.offsetParent) e.click(); } });
const st = p => p.evaluate(() => { const a = JSON.parse(localStorage.getItem('atq.ach.v1') || 'null'); const s = JSON.parse(localStorage.getItem('atq3_save') || 'null'); return { ach: a, cash: s ? s.cash | 0 : 0 }; });
const layout = p => p.evaluate(() => {
  const card = document.querySelector('#achPanel .achCard').getBoundingClientRect(); const grid = document.getElementById('achGrid');
  const rows = [...document.querySelectorAll('#achPanel .achRow')]; const bad = [];
  for (const r of rows) { const b = r.getBoundingClientRect(); if (b.left < card.left - 0.5 || b.right > card.right + 0.5) bad.push(r.dataset.id + ':x');
    const nm = r.querySelector('.achTop b'); if (nm.scrollWidth > nm.clientWidth + 1) bad.push(r.dataset.id + ':name'); const me = r.querySelector('.achMeta'); if (me.scrollHeight > me.clientHeight + 1) bad.push(r.dataset.id + ':desc');
    const act = r.querySelector('.achAct').getBoundingClientRect(); if (act.right > b.right + 0.5) bad.push(r.dataset.id + ':btn'); }
  const foot = document.querySelector('#achPanel .achFoot').getBoundingClientRect();
  return { vw: innerWidth, vh: innerHeight, card: { l: card.left, t: card.top, r: card.right, b: card.bottom }, cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length, rows: rows.length, hScroll: grid.scrollWidth - grid.clientWidth, vScroll: grid.scrollHeight - grid.clientHeight, footIn: foot.bottom <= innerHeight && foot.top >= 0, bad,
    count: document.getElementById('achCount').innerText, all: document.getElementById('achClaimAll').innerText };
});
for (const [W, H] of SIZES) {
  const tag = W + 'x' + H;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1');
      localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
      localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.welcome.v1', '1');
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 }));
    }
  });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 400)));
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  ok(tag + ' title reached', await toTitle(p)); await p.waitForTimeout(2500); await closePopups(p); await p.waitForTimeout(400);
  const s0 = await st(p); const cash0 = s0.cash;
  ok(tag + ' fresh: no trophies unlocked', !s0.ach || Object.keys(s0.ach.un || {}).length === 0, s0.ach);
  // Multiplayer hub button
  await p.evaluate(() => document.getElementById('btnOnline').click()); await p.waitForTimeout(500);
  const hub = await p.evaluate(() => { const b = document.getElementById('btnAch'); const r = b && b.getBoundingClientRect(); return { exists: !!b, inPane: !!(b && b.closest('#paneOnline')), txt: b && b.innerText, vis: !!(r && r.width > 0 && r.bottom <= innerHeight + 1) }; });
  ok(tag + ' Achievements button in the Multiplayer hub', hub.exists && hub.inPane, hub);
  await p.screenshot({ path: `${OUT}/ach-${tag}-0-hub-button.png` });
  // 1st kill through the real counter pipeline (weekly bump -> atq:stat)
  await p.evaluate(() => window.__atqWeekly.bump('kills', 1));
  await p.waitForTimeout(700);
  const t1 = await p.evaluate(() => { const t = document.getElementById('achToast'); const r = t && t.getBoundingClientRect(); return { on: !!(t && t.classList.contains('on')), txt: t && t.innerText.replace(/\n+/g, ' | '), r: r && { l: r.left, t: r.top, r: r.right, b: r.bottom }, vw: innerWidth }; });
  ok(tag + ' first kill pops "Trophy Unlocked!" toast for First Blood with $100', t1.on && /Trophy Unlocked!/i.test(t1.txt) && /First Blood/.test(t1.txt) && /\+\$100/.test(t1.txt), t1);
  ok(tag + ' toast fully on screen', t1.r && t1.r.l >= 0 && t1.r.t >= 0 && t1.r.r <= t1.vw, t1.r);
  await p.screenshot({ path: `${OUT}/ach-${tag}-1-trophy-toast.png` });
  const s1 = await st(p); ok(tag + ' unlock does not pay by itself', s1.cash === cash0 && s1.ach.un.first_blood && !s1.ach.cl.first_blood, { cash: s1.cash, ach: s1.ach });
  // more progress: 24 more headshots kills (Sharpshooter), a supply drop event (as supplyDrop.js fires), farm visit
  await p.evaluate(() => { window.__atqWeekly.bump('kills', 29); for (let i = 0; i < 25; i++) window.__atqWeekly.bump('headshots', 1); dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'drops', n: 1 } })); });
  await p.waitForTimeout(4400);
  const t2 = await p.evaluate(() => { const t = document.getElementById('achToast'); return { on: !!(t && t.classList.contains('on')), txt: t && t.innerText.replace(/\n+/g, ' | ') }; });
  ok(tag + ' queued toast shows the next trophy', t2.on && /Sharpshooter|Supply Runner/.test(t2.txt), t2);
  await p.screenshot({ path: `${OUT}/ach-${tag}-2-trophy-toast-next.png` });
  // open panel from the hub button
  await p.evaluate(() => document.getElementById('btnAch').click()); await p.waitForTimeout(500);
  const L1 = await layout(p);
  ok(tag + ' panel inside viewport, footer visible', L1.card.l >= 0 && L1.card.t >= 0 && L1.card.r <= L1.vw && L1.card.b <= L1.vh && L1.footIn, L1);
  ok(tag + ' 12 trophy rows, no horizontal overflow, nothing clipped', L1.rows === 12 && L1.hScroll <= 0 && L1.bad.length === 0, L1);
  ok(tag + ' unlocked count + Claim All total', /3\s*\/ 12/.test(L1.count) && /Claim All \$650/.test(L1.all), { count: L1.count, all: L1.all, cols: L1.cols, vScroll: L1.vScroll });
  const prog = await p.evaluate(() => [...document.querySelectorAll('#achPanel .achRow')].map(r => r.dataset.id + '=' + ((r.querySelector('.achTop span') || {}).innerText || '') + '/' + r.querySelector('.achBar i').style.width));
  ok(tag + ' progress bars (30/100 kills = 30%, 30/500 = 6%)', prog.includes('zombie_slayer=30 / 100/30%') && prog.includes('crowd_control=30 / 500/6%') && prog.includes('first_blood=/100%'), prog);
  await p.screenshot({ path: `${OUT}/ach-${tag}-3-panel-ready.png` });
  // claim one by tapping
  await p.click('#achPanel [data-ach="first_blood"]'); await p.waitForTimeout(300);
  const s3 = await st(p); ok(tag + ' tap Claim pays $100 once', s3.cash === cash0 + 100 && !!s3.ach.cl.first_blood, { cash: s3.cash, cash0 });
  const gone = await p.evaluate(() => !document.querySelector('#achPanel [data-ach="first_blood"]') && /Claimed/.test(document.querySelector('#achPanel .achRow[data-id="first_blood"]').innerText));
  ok(tag + ' First Blood shows ✓ Claimed (no button)', gone);
  await p.evaluate(() => { for (let i = 0; i < 5; i++) window.__atqAch.claim('first_blood'); });
  const s4 = await st(p); ok(tag + ' repeated claim calls pay nothing more', s4.cash === cash0 + 100, s4.cash);
  await p.screenshot({ path: `${OUT}/ach-${tag}-4-claimed-one.png` });
  await p.click('#achClaimAll'); await p.waitForTimeout(400);
  const s5 = await st(p); ok(tag + ' Claim All pays $550 (Sharpshooter $250 + Supply Runner $300)', s5.cash === cash0 + 650 && s5.ach.cl.sharpshooter && s5.ach.cl.supply_runner, { cash: s5.cash });
  await p.evaluate(() => { window.__atqAch.claimAll(); window.__atqAch.claimAll(); window.__atqAch.claim('sharpshooter'); });
  const s6 = await st(p); ok(tag + ' Claim All again pays nothing', s6.cash === cash0 + 650, s6.cash);
  const L2 = await layout(p); ok(tag + ' Claim All disabled when nothing ready', /^Claim All$/.test(L2.all.trim()) && await p.evaluate(() => document.getElementById('achClaimAll').disabled), L2.all);
  await p.screenshot({ path: `${OUT}/ach-${tag}-5-claim-all-done.png` });
  // reload: state persists, no re-pay
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 }); ok(tag + ' title after reload', await toTitle(p)); await p.waitForTimeout(2500); await closePopups(p);
  const s7 = await st(p); ok(tag + ' reload: unlocks/claims/stats + cash persist', s7.cash === cash0 + 650 && s7.ach.st.kills === 30 && s7.ach.st.headshots === 25 && ['first_blood', 'sharpshooter', 'supply_runner'].every(k => s7.ach.un[k] && s7.ach.cl[k]), s7);
  const noToast = await p.evaluate(() => !document.querySelector('#achToast.on')); ok(tag + ' reload: no repeat trophy toast', noToast);
  await p.evaluate(() => { window.__atqAch.claimAll(); window.__atqAch.claim('first_blood'); });
  const s8 = await st(p); ok(tag + ' reload: claims still guarded', s8.cash === cash0 + 650, s8.cash);
  await p.evaluate(() => window.__atqAch.open()); await p.waitForTimeout(400);
  const L3 = await layout(p); ok(tag + ' reload: panel shows 3 / 12, no clipping', /3\s*\/ 12/.test(L3.count) && L3.bad.length === 0, L3);
  await p.screenshot({ path: `${OUT}/ach-${tag}-6-after-reload.png` });
  // Weekly Challenges -> Trophies tab opens it
  await p.evaluate(() => window.__atqAch.close()); await p.evaluate(() => window.__atqWeekly.open('title')); await p.waitForTimeout(300);
  const wk = await p.evaluate(() => { const h = document.querySelector('#weekly .wkHead').getBoundingClientRect(); const t = document.querySelector('#weekly [data-achopen]'); const r = t && t.getBoundingClientRect(); return { has: !!t, inHead: !!(r && r.right <= h.right + 0.5 && r.left >= h.left - 0.5), vw: innerWidth }; });
  ok(tag + ' Weekly Challenges has a Trophies tab inside the header', wk.has && wk.inHead, wk);
  await p.screenshot({ path: `${OUT}/ach-${tag}-7-weekly-trophies-tab.png` });
  await p.click('#weekly [data-achopen]'); await p.waitForTimeout(600);
  ok(tag + ' Trophies tab opens Achievements on top', await p.evaluate(() => !!document.querySelector('#achPanel.on')));
  await p.evaluate(() => { document.getElementById('achBack').click(); }); await p.waitForTimeout(200);
  ok(tag + ' Back returns to Weekly', await p.evaluate(() => !document.querySelector('#achPanel.on') && !!document.querySelector('#weekly.on')));
  ok(tag + ' no page errors', errs.length === 0, errs);
  await ctx.close();
}
await b.close();
console.log(fails.length ? 'FAILED ' + fails.length : 'ALL OK'); process.exit(fails.length ? 1 : 0);
