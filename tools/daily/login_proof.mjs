// AQG-106 Daily Login Rewards proof (title screen + popup). One Chrome, local only (no supabase, no lobby).
// usage: node tools/daily/login_proof.mjs 852x393 [port]
import { chromium } from 'playwright'; import fs from 'fs';
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = process.argv[3] || 4791;
const OUT = '/workspace/atq-daily-proof/login-' + VP + '-'; fs.mkdirSync('/workspace/atq-daily-proof', { recursive: true });
const log = (...a) => console.log('[' + VP + ']', ...a);
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=ServiceWorker'] });
const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.route(/supabase\.co/, r => r.abort());
await ctx.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false }); // so the real "pop up once on the title" path runs
  if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', 1); localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3 })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 })); }
});
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
await p.waitForFunction(() => { const t = document.getElementById('title'); return t && getComputedStyle(t).display !== 'none' && !t.classList.contains('hidden'); }, null, { timeout: 240000 });
await p.evaluate(() => document.getElementById('gateSkip')?.click());
const bad = []; const chk = (n, c, x) => { if (!c) bad.push(n); log(c ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };
// 1) automatic popup on a fresh install
await p.waitForSelector('#loginRw.on', { timeout: 30000 }).catch(() => {});
chk('popup opens by itself on the title screen', await p.evaluate(() => !!document.querySelector('#loginRw.on')));
await p.waitForTimeout(600); await p.screenshot({ path: OUT + '1-day1-ready.png' });
const snap = () => p.evaluate(() => { const s = window.__atq.save; return { cash: s.cash | 0, meds: s.meds | 0, ammo: Object.assign({}, s.ammo), st: window.__atqLogin.get(), status: window.__atqLogin.status().kind }; });
const DAY = 86400000; const t0 = new Date(2026, 11, 14, 9, 0).getTime();
await p.evaluate(t => window.__atqLogin.setNow(t), t0);
const R = await p.evaluate(() => window.__atqLogin.REWARDS);
let prev = await snap();
for (let d = 1; d <= 7; d++) {
  await p.evaluate(t => window.__atqLogin.setNow(t), t0 + (d - 1) * DAY);
  if (d === 1) { await p.click('#lgClaim'); } else { await p.evaluate(() => window.__atqLogin.claim()); }
  await p.waitForTimeout(300); const now = await snap(); const r = R[d - 1];
  const ammoOk = Object.entries(r.ammo).every(([k, n]) => (now.ammo[k] | 0) - (prev.ammo[k] | 0) === n);
  chk('day ' + d + ' paid $' + r.cash + ' + ammo + meds', now.cash - prev.cash === r.cash && ammoOk && now.meds - prev.meds === r.meds, { dCash: now.cash - prev.cash, dMeds: now.meds - prev.meds });
  if (d === 1) { await p.screenshot({ path: OUT + '2-day1-claimed.png' }); }
  if (d === 3) { await p.evaluate(t => window.__atqLogin.setNow(t), t0 + 3 * DAY); await p.waitForTimeout(200); await p.screenshot({ path: OUT + '3-day4-ready.png' }); }
  if (d === 7) { await p.waitForTimeout(500); await p.screenshot({ path: OUT + '4-day7-claimed-week-complete.png' }); }
  prev = now;
}
const rw = await p.evaluate(() => JSON.parse(localStorage.getItem('atq.rewards.v1') || '{}'));
chk('day 7 unlocked the skin + badge (first week)', (rw.unlocked || []).includes('skin_week7') && (rw.unlocked || []).includes('badge_week7'), rw.stats && rw.stats.loginWeeks);
chk('same day: no second claim', await p.evaluate(() => window.__atqLogin.claim() === null || window.__atqLogin.claim() === undefined));
// 2) second week: Day 7 pays bigger cash, no second cosmetic
for (let d = 8; d <= 14; d++) { await p.evaluate(t => window.__atqLogin.setNow(t), t0 + (d - 1) * DAY); const before = (await snap()).cash; await p.evaluate(() => window.__atqLogin.claim()); const after = (await snap()).cash; if (d === 14) chk('week 2 day 7 pays $1000 cash instead of the cosmetic', after - before === 1000, after - before); }
// 3) miss a day -> back to Day 1
await p.evaluate(t => window.__atqLogin.setNow(t), t0 + 16 * DAY); // skipped day 15 entirely
let st = await p.evaluate(() => window.__atqLogin.status()); chk('missed a day: streak resets to Day 1', st.kind === 'ready' && st.day === 1 && st.broke, st);
await p.evaluate(() => window.__atqLogin.open()); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '5-missed-day-resets.png' });
// 4) clock set back: locked
await p.evaluate(() => window.__atqLogin.claim()); await p.evaluate(t => window.__atqLogin.setNow(t), t0 + 17 * DAY); await p.evaluate(() => window.__atqLogin.claim()); // Day 1 then Day 2 claimed
await p.evaluate(t => window.__atqLogin.setNow(t), t0 + 5 * DAY); await p.waitForTimeout(200); st = await p.evaluate(() => window.__atqLogin.status()); chk('clock set back: claiming locked', st.kind === 'clock', st.kind);
await p.evaluate(() => window.__atqLogin.open()); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '6-clock-set-back-locked.png' });
// 5) after a reload the state persists (same save)
await p.evaluate(() => window.__atqLogin.setNow(null)); const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('atq.login.v1')));
chk('stored in atq.login.v1', kept && kept.streak >= 2 && kept.last, kept);
chk('no page errors', errs.length === 0, errs.slice(0, 3));
// 6) title screen entry point
await p.evaluate(() => { window.__atqLogin.close(); });
await p.evaluate(() => { window.__atqLogin.reset(); const b = [...document.querySelectorAll('#title button')].find(b => /^\s*multiplayer/i.test(b.textContent)); b && b.click(); });
await p.waitForTimeout(500); await p.screenshot({ path: OUT + '7-title-entry.png' });
log('btn present', await p.evaluate(() => !!document.getElementById('btnLogin')));
await br.close(); process.exit(bad.length ? 1 : 0);
