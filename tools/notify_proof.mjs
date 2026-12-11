// AQG-122 proof: Settings > Notifications row + message toast + daily reminder plan, at phone-landscape sizes.
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.env.ATQ_URL || 'http://127.0.0.1:4192/';
const OUT = process.env.ATQ_PROOF || '/home/box/atq-work/atq-notifications-proof';
fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES || '852x393,915x412,1024x471').split(',').map(s => s.split('x').map(Number));
const fails = []; const ok = (n, p, x) => { if (!p) fails.push(n); console.log(p ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
for (const [W, H] of SIZES) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.grantPermissions(['notifications'], { origin: new URL(BASE).origin });
  await ctx.addInitScript(() => {
    localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 }));
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', music: 0, sfxVol: 0, voiceVol: 0, voices: false, hints: false }));
    window.__ntfShown = []; const N = window.Notification; // record system notifications instead of relying on the headless shade
    if (N) { const R = function (t, o) { window.__ntfShown.push({ t, body: o && o.body }); return { close() {}, set onclick(f) {} }; }; R.permission = 'granted'; R.requestPermission = async () => 'granted'; window.Notification = R; }
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message || e)));
  await p.goto(BASE + '?nodaily', { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction(() => window.__atqNotify && window.__atqNotify.plan && document.getElementById('sNotify'), null, { timeout: 300000 });
  for (let i = 0; i < 6; i++) { const sk = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^\s*skip\s*$/i.test(x.textContent) && x.offsetParent); if (b) b.click(); return !!b; }); if (!sk) break; await p.waitForTimeout(1500); }
  await p.evaluate(() => { for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden'); document.getElementById('settings').classList.remove('hidden'); });
  await p.waitForTimeout(800);
  await p.evaluate(() => window.__atqNotify.render());
  await p.waitForTimeout(400);
  const box = await p.evaluate(() => { const r = document.getElementById('sNotify').getBoundingClientRect(); const pr = document.querySelector('#settings .panel').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, pl: pr.left, pr: pr.right, vh: innerHeight, st: document.getElementById('sNtfSt').textContent, daily: document.getElementById('sNtfDaily').checked, dm: document.getElementById('sNtfDM').checked, done: (() => { const d = document.querySelector('#settings .back').getBoundingClientRect(); return d.bottom <= innerHeight + 1 && d.height > 0; })() }; });
  ok(`${W}x${H} notifications row inside panel & on screen`, box.top >= 0 && box.bottom <= box.vh && box.left >= box.pl - 1 && box.right <= box.pr + 1, box);
  ok(`${W}x${H} status says Enabled`, /^Enabled/.test(box.st), box.st);
  ok(`${W}x${H} toggles default on`, box.daily && box.dm);
  ok(`${W}x${H} Done button still visible`, box.done);
  await p.screenshot({ path: `${OUT}/notify-${W}x${H}-1-settings.png` });
  // simulated incoming DM while the app is open -> toast banner
  const r1 = await p.evaluate(() => { window.dispatchEvent(new CustomEvent('atq:dm-received', { detail: { id: 'm1', fromName: 'Tilly.Bee.Nova', peer: 'u-tilly', text: 'Yo Keem, you coming to the farm tonight? Supply drop by the water tower!' } })); return document.getElementById('ntfToast') && document.getElementById('ntfToast').classList.contains('on'); });
  ok(`${W}x${H} in-app DM shows toast`, r1);
  await p.waitForTimeout(450);
  await p.screenshot({ path: `${OUT}/notify-${W}x${H}-2-dm-toast.png` });
  // background DM -> system notification (not a toast)
  const r2 = await p.evaluate(() => { window.__atqNotify.forceAway(true); const r = window.__atqNotify.dm({ id: 'm2', fromName: 'Rex', peer: 'u-rex', text: 'Clan raid in 5' }); window.__atqNotify.forceAway(null); return { r, shown: window.__ntfShown.slice() }; });
  ok(`${W}x${H} background DM -> system notification`, r2.r === 'system' && r2.shown.some(n => n.t === 'New message from Rex'), r2);
  const r3 = await p.evaluate(() => window.__atqNotify.dm({ id: 'm1', fromName: 'Tilly.Bee.Nova', peer: 'u-tilly', text: 'dup' }));
  ok(`${W}x${H} duplicate DM ignored`, r3 === 'dup');
  // daily reminder plan + scheduling on leave
  const r4 = await p.evaluate(async () => { const s = await window.__atqNotify.schedule(); return { s, st: await window.__atqNotify.status() }; });
  ok(`${W}x${H} daily reminders planned when leaving`, Array.isArray(r4.s) && r4.s.length >= 2, { when: r4.s.map(t => new Date(t).toString().slice(0, 21)), kind: r4.st && r4.st.kind });
  // turning Message Alerts off silences DMs
  await p.click('#sNtfDM'); const r5 = await p.evaluate(() => ({ r: window.__atqNotify.dm({ id: 'm3', fromName: 'X', text: 'hi' }), pref: JSON.parse(localStorage.getItem('atq.notify.v1')) }));
  ok(`${W}x${H} Message Alerts off -> no alert, saved`, r5.r === 'off' && r5.pref.dm === false, r5);
  await p.click('#sNtfDM');
  ok(`${W}x${H} no page errors`, !errs.length, errs.slice(0, 3));
  await ctx.close();
}
await b.close();
console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
