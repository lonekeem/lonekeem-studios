// AQG-119 proofs: admin Players & Testers roster vs. non-admin. Local mocks only (all Supabase traffic is blocked),
// so no real lobby is joined and no rows are written.
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.argv[2] || 'http://127.0.0.1:4919/';
const OUT = process.argv[3] || '/workspace/atq-admin-roster-proof';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const rec = (n, ok, d) => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, d != null ? JSON.stringify(d).slice(0, 300) : ''); return ok; };
const H = 3600e3, D = 24 * H, now = Date.now(), iso = ms => new Date(now - ms).toISOString();
const rows = [
  { id: 'a1', user_id: 'a1', name: 'Lone Keem', role: 'admin', kind: 'google', platform: 'android', platforms: ['android', 'web'], app_version: '1.9.205', channel: 'debug', auto_tester: true, tester_flag: null, is_tester: true, first_seen: iso(20 * D), last_seen: iso(0.1 * H), sessions: 141, devices: 2 },
  { id: 'u2', user_id: 'u2', name: 'Coco', role: 'player', kind: 'google', platform: 'android', platforms: ['android'], app_version: '1.9.204', channel: 'debug', auto_tester: true, tester_flag: null, is_tester: true, first_seen: iso(17 * D), last_seen: iso(3 * H), sessions: 22, devices: 1 },
  { id: 'u3', user_id: 'u3', name: 'Kai', role: 'moderator', kind: 'google', platform: 'web', platforms: ['web'], app_version: '1.9.203', channel: 'web', auto_tester: false, tester_flag: true, is_tester: true, first_seen: iso(6 * D), last_seen: iso(30 * H), sessions: 9, devices: 1 },
  { id: 'g4', user_id: null, name: 'Survivor3154', role: 'guest', kind: 'guest', platform: 'web', platforms: ['web'], app_version: '1.9.205', channel: 'web', auto_tester: false, tester_flag: null, is_tester: false, first_seen: iso(1 * D), last_seen: iso(5 * H), sessions: 3, devices: 1 },
  { id: 'u5', user_id: 'u5', name: 'Nova', role: 'player', kind: 'google', platform: 'ios', platforms: ['ios'], app_version: '1.9.201', channel: 'web', auto_tester: false, tester_flag: null, is_tester: false, first_seen: iso(9 * D), last_seen: iso(4 * D), sessions: 5, devices: 1 },
  { id: 'g6', user_id: null, name: 'Survivor7306', role: 'guest', kind: 'guest', platform: null, platforms: [], app_version: null, channel: null, auto_tester: false, tester_flag: null, is_tester: false, first_seen: iso(17 * D), last_seen: iso(17 * D), sessions: 1, devices: 0 },
  { id: 'u7', user_id: 'u7', name: 'Survivor', role: 'player', kind: 'google', platform: null, platforms: [], app_version: null, channel: null, auto_tester: false, tester_flag: null, is_tester: false, first_seen: iso(21 * D), last_seen: iso(21 * D), sessions: 0, devices: 0 },
];
const roster = { summary: { total: 7, testers: 3, regular: 4, active24: 3, active7: 4, signed_in: 5, android: 2, ios: 1, web: 3 }, rows, at: new Date().toISOString() };

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const sizes = (process.env.SIZES || '852x393,915x412,1024x471').split(',').map(s => s.split('x').map(Number));
for (const [w, h] of sizes) {
  const tag = `${w}x${h}`;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  let sbHits = 0;
  await ctx.route(/supabase\.co/, r => { sbHits++; return r.abort(); });
  await ctx.routeWebSocket(/supabase\.co/, ws => { sbHits++; ws.close(); });
  await ctx.addInitScript(() => {
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low' })); localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1 })); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'ZzRosterProof', uid: 'proof-user', createdAt: Date.now() }));
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  const errs = []; p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  const shot = n => p.screenshot({ path: `${OUT}/${tag}-${n}.png` });
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 80; i++) {
    const r = await p.evaluate(() => { for (const id of ['gateSkip', 'tutSkip', 'btnWarn']) { const e = document.getElementById(id); if (e && e.offsetParent) { e.click(); return ''; } } const t = document.getElementById('title'), l = document.getElementById('loading'); return t && !t.classList.contains('hidden') && (!l || l.classList.contains('hidden')) ? 'ok' : ''; });
    if (r === 'ok') break; await p.waitForTimeout(400);
  }
  await p.waitForSelector('#title:not(.hidden)'); await p.waitForTimeout(300);
  rec(`${tag} title keeps #btnLobby`, await p.evaluate(() => !!document.querySelector('#btnLobby')));
  // ping payload + local skip (no real write from tests)
  const ping = await p.evaluate(async () => { const m = await import('/src/mp/installs.js'); return { args: await m.pingArgs(), res: await m.pingInstall('test') }; });
  rec(`${tag} check-in payload (platform/version/channel/tester) and local run skipped`, ping.res.skipped === 'local' && ping.args.p_platform === 'web' && /^\d+\.\d+\.\d+$/.test(ping.args.p_version) && ping.args.p_channel === 'dev' && ping.args.p_tester === true && ping.args.p_secret.length >= 32, { ...ping, args: { ...ping.args, p_secret: '…' } });
  await p.click('#btnOnline'); await p.waitForTimeout(200); await p.click('#btnLobby');
  await p.waitForSelector('#online:not(.hidden)'); await p.waitForTimeout(600);
  const staffState = () => p.evaluate(() => { const t = document.querySelector('#wStaffTab'), r = document.querySelector('#stRosterTab'), body = document.querySelector('#wStaff'); const vis = e => !!(e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none' && e.getClientRects().length); return { staffTab: vis(t), rosterBtn: vis(r), staffBody: vis(body), rosterRows: document.querySelectorAll('#online .rsrow').length }; });
  const refresh = () => p.evaluate(async () => { const ui = window.__atqWorld && window.__atqWorld.ui; if (ui && ui._staff) await ui._staff.refresh(); });
  // non-admin player
  await p.evaluate(rs => { window.__MP_FAKE_AUTH = { id: 'u2', email: 'coco@example.com', name: 'Coco', role: 'player', preview: { roster: rs } }; }, roster);
  await refresh(); await p.waitForTimeout(400);
  let s = await staffState();
  rec(`${tag} non-admin: no Staff tab, no Players & Testers, no rows`, !s.staffTab && !s.rosterBtn && !s.staffBody && s.rosterRows === 0, s);
  await shot('01-nonadmin-hidden');
  // moderator: Staff tab but no roster
  await p.evaluate(rs => { window.__MP_FAKE_AUTH = { id: 'u3', email: 'kai@example.com', name: 'Kai', role: 'moderator', preview: { roster: rs, reports: [] } }; }, roster);
  await refresh(); await p.waitForTimeout(300); await p.click('#wStaffTab'); await p.waitForTimeout(400);
  s = await staffState();
  rec(`${tag} moderator: roster button hidden`, s.staffTab && !s.rosterBtn && s.rosterRows === 0, s);
  // admin
  await p.evaluate(rs => { window.__MP_FAKE_AUTH = { id: 'a1', email: 'admin@localhost', name: 'Lone Keem', role: 'admin', preview: { roster: rs, reports: [], staff: [], audit: [] } }; }, roster);
  await refresh(); await p.waitForTimeout(300); await p.click('#wStaffTab'); await p.waitForTimeout(300);
  if (!(await p.evaluate(() => document.querySelector('#stRosterTab.sel')))) await p.click('#stRosterTab');
  await p.waitForSelector('#online .rsrow'); await p.waitForTimeout(300);
  s = await staffState();
  const info = await p.evaluate(() => ({ stats: [...document.querySelectorAll('#rsStats .rsstat')].map(e => e.innerText.replace(/\s+/g, ' ')), rows: document.querySelectorAll('.rsrow').length, testerBadges: document.querySelectorAll('.rsrow .sttest').length, admin: document.querySelectorAll('.rsrow .stadmin').length, first: document.querySelector('.rsrow')?.innerText.replace(/\s+/g, ' ') }));
  rec(`${tag} admin: roster opens by default with 7 users, 3 testers, ADMIN badge`, s.rosterBtn && info.rows === 7 && info.testerBadges === 3 && info.admin === 1 && /7 Total/i.test(info.stats[0]) && /3 Testers/i.test(info.stats[1]), info);
  // overlap check: buttons inside the roster must not overlap each other and must sit inside the viewport
  const lay = await p.evaluate(() => { const bs = [...document.querySelectorAll('#stViews button:not(.hidden), #rsTools button, #rsTools input, .rsrow .rstog')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return { t: (e.innerText || e.placeholder || '').trim().slice(0, 18), x: r.x, y: r.y, w: r.width, h: r.height }; }); const bad = []; for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i], c = bs[j]; if (a.x < c.x + c.w - 1 && c.x < a.x + a.w - 1 && a.y < c.y + c.h - 1 && c.y < a.y + a.h - 1) bad.push([a.t, c.t]); } const out = bs.filter(r => r.x < 0 || r.x + r.w > innerWidth + 1); const st = document.querySelector('#stMain'); return { bad, out: out.map(o => o.t), scroll: st.scrollHeight > st.clientHeight, sh: st.scrollHeight, ch: st.clientHeight, labelFits: (() => { const r = document.querySelector('#stRosterTab'); return r.scrollWidth <= r.clientWidth + 1; })() }; });
  rec(`${tag} no overlapping buttons, all inside screen, tab label fits`, !lay.bad.length && !lay.out.length && lay.labelFits, lay);
  await shot('02-admin-roster-all');
  await p.click('#rsPills button[data-rf="testers"]'); await p.waitForTimeout(250);
  const t = await p.evaluate(() => ({ rows: [...document.querySelectorAll('.rsrow')].map(r => r.querySelector('.rsnm b').textContent), allTester: [...document.querySelectorAll('.rsrow')].every(r => r.querySelector('.sttest')), sel: document.querySelector('#rsPills .sel')?.innerText }));
  rec(`${tag} Testers filter shows only testers`, t.rows.length === 3 && t.allTester && /Testers/.test(t.sel), t);
  await shot('03-admin-testers-filter');
  // toggle: unmark Coco, she leaves the Testers tab, counts drop to 2
  await p.click('.rsrow[data-id="u2"] .rstog'); await p.waitForTimeout(300);
  const t2 = await p.evaluate(() => ({ rows: document.querySelectorAll('.rsrow').length, stat: document.querySelectorAll('#rsStats .rsstat')[1].innerText.replace(/\s+/g, ' '), flash: document.querySelector('#wFlash')?.innerText }));
  rec(`${tag} one-tap unmark tester updates list + count`, t2.rows === 2 && /2 Testers/i.test(t2.stat), t2);
  await p.click('#rsPills button[data-rf="regular"]'); await p.waitForTimeout(200);
  await p.click('.rsrow[data-id="g4"] .rstog'); await p.waitForTimeout(300);
  const t3 = await p.evaluate(() => ({ regular: document.querySelectorAll('.rsrow').length, stat: document.querySelectorAll('#rsStats .rsstat')[1].innerText.replace(/\s+/g, ' ') }));
  rec(`${tag} one-tap mark tester from Regular`, /3 Testers/i.test(t3.stat) && t3.regular === 4, t3);
  await p.click('#rsPills button[data-rf="all"]'); await p.fill('#rsSearch', 'nova'); await p.waitForTimeout(200);
  const t4 = await p.evaluate(() => [...document.querySelectorAll('.rsrow .rsnm b')].map(e => e.textContent));
  rec(`${tag} search by name`, t4.length === 1 && t4[0] === 'Nova', t4);
  await p.fill('#rsSearch', ''); await p.waitForTimeout(150);
  await p.evaluate(() => { const m = document.querySelector('#stMain'); m.scrollTop = m.scrollHeight; }); await p.waitForTimeout(150);
  await shot('04-admin-roster-scrolled');
  await p.evaluate(() => { document.querySelector('#stMain').scrollTop = 0; });
  // close-up crop of the top rows
  const box = await p.evaluate(() => { const r = document.querySelector('#stMain').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, 260) }; });
  await p.screenshot({ path: `${OUT}/${tag}-05-closeup.png`, clip: box });
  rec(`${tag} no page errors`, errs.length === 0, errs.slice(0, 4));
  console.log(tag, 'supabase requests blocked:', sbHits);
  await ctx.close();
}
await b.close();
console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
process.exit(fails ? 1 : 0);
