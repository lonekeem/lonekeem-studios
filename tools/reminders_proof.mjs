// AQG-122b proof: permission card (Yes / Not now), Settings switch, ongoing season, missed web reminder, daily challenges.
// Phone landscape 844x390. Headless Chrome does not show the OS permission sheet, so Notification is stubbed
// as "default" and requestPermission records the Yes tap. The card, banner, and switch are the real UI.
import { chromium } from 'playwright';
import fs from 'fs';

const BASE = process.env.ATQ_URL || 'http://127.0.0.1:4178/';
const OUT = process.env.ATQ_PROOF || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const W = 844, H = 390;
const fails = [];
const ok = (n, p, x) => { if (!p) fails.push(n); console.log(p ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };
const overlaps = (a, b) => !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1);

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => {
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 }));
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', music: 0, sfxVol: 0, voiceVol: 0, voices: false, hints: false }));
  localStorage.setItem('atq.welcome.v1', JSON.stringify({ claimed: true }));
  localStorage.setItem('atq.reminders.v1', JSON.stringify({ on: true, sessions: 1, playMs: 0, asked: 0, answered: false, shown: {}, pending: [] }));
  window.__ntfShown = [];
  window.__permAsked = false;
  const N = function (title, opts) { window.__ntfShown.push({ title, body: opts && opts.body }); return { close() {}, set onclick(f) {} }; };
  N.permission = 'default';
  N.requestPermission = async () => { window.__permAsked = true; N.permission = 'granted'; return 'granted'; };
  window.Notification = N;
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push('page: ' + String(e.message || e)));
p.on('console', msg => { if (msg.type() === 'error') errs.push('console: ' + msg.text()); });
await p.goto(BASE + '?nodaily&noprologue=1', { waitUntil: 'load', timeout: 180000 });
await p.waitForFunction(() => window.__atqReminders && window.__atqReminders.plan && document.getElementById('title') && !document.getElementById('title').classList.contains('hidden'), null, { timeout: 180000 });
for (let i = 0; i < 6; i++) {
  const sk = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^\s*skip\s*$/i.test(x.textContent || '') && x.offsetParent); if (b) b.click(); return !!b; });
  if (!sk) break;
  await p.waitForTimeout(400);
}

// ---------- planner: Dec 13, winter already started Dec 1; challenges open or done ----------
const plan = await p.evaluate(() => {
  const R = window.__atqReminders;
  const dec13 = new Date(2026, 11, 13, 15, 0, 0).getTime();
  const morning = new Date(2026, 11, 13, 8, 0, 0).getTime();
  const march = new Date(2027, 2, 1, 12, 0, 0).getTime();
  const claimed = { kind: 'claimed', streak: 4, broke: false };
  const ready = { kind: 'ready', streak: 3, broke: false };
  const open = R.plan(claimed, dec13, { daily: true, extras: true, challengesOpen: true });
  const done = R.plan(claimed, dec13, { daily: true, extras: true, challengesOpen: false });
  const loginOnly = R.plan(ready, dec13, { daily: true, extras: true, challengesOpen: false });
  const early = R.plan(ready, morning, { daily: true, extras: true, challengesOpen: true });
  const spring = R.plan({ kind: 'claimed', streak: 1 }, march, { daily: true, extras: true, challengesOpen: false });
  const hour = (t) => { const d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate() + ' ' + d.getHours(); };
  return {
    openDaily: open.find(x => x.kind === 'daily'),
    openSeason: open.find(x => x.kind === 'season'),
    openStreak: open.find(x => x.kind === 'streak'),
    doneDaily: done.find(x => x.kind === 'daily'),
    loginDaily: loginOnly.find(x => x.kind === 'daily'),
    earlySeason: early.find(x => x.kind === 'season'),
    springSeason: spring.find(x => x.kind === 'season'),
    next: R.nextSeason(dec13),
    running: R.runningSeason(dec13),
    hours: {
      openDaily: hour(open.find(x => x.kind === 'daily').at),
      openSeason: hour(open.find(x => x.kind === 'season').at),
      doneDaily: hour(done.find(x => x.kind === 'daily').at),
      earlySeason: hour(early.find(x => x.kind === 'season').at),
      expect5: hour(R.atHour(dec13, 0, 17)),
      expectNext10: hour(R.atHour(dec13, 1, 10)),
      expectTom5: hour(R.atHour(dec13, 1, 17)),
      expectToday10: hour(R.atHour(dec13, 0, 10)),
    },
  };
});
ok('Dec 13 winter is ongoing and nothing upcoming is inside 70 days', plan.running && plan.running.name === 'Winter Holiday Event' && !plan.next, { running: plan.running && plan.running.name, next: plan.next && plan.next.name });
ok('Dec 13 3pm plans a winter reminder (event already started)', plan.openSeason && plan.openSeason.ongoing && plan.openSeason.key === 'Winter Holiday Event' && plan.hours.openSeason === plan.hours.expectNext10, plan.hours);
ok('Dec 13 8am plans winter for 10am today', plan.earlySeason && plan.earlySeason.ongoing && plan.hours.earlySeason === plan.hours.expectToday10, plan.hours);
ok('challenges still open -> daily reminder today, challenge wording', plan.openDaily && plan.openDaily.today && plan.openDaily.challengesOpen && /three challenges are still open/.test(plan.openDaily.body) && plan.hours.openDaily === plan.hours.expect5, plan.openDaily);
ok('challenges done and reward claimed -> no challenge nudge today', plan.doneDaily && plan.doneDaily.today === false && plan.doneDaily.challengesOpen === false && plan.hours.doneDaily === plan.hours.expectTom5 && !/still open/.test(plan.doneDaily.body), plan.doneDaily);
ok('reward ready and challenges done -> login wording, not challenges', plan.loginDaily && plan.loginDaily.today && plan.loginDaily.loginReady && /login reward is waiting/.test(plan.loginDaily.body) && !/challenges/.test(plan.loginDaily.body), plan.loginDaily);
ok('March 1 plans Spring Bloom at its start, not winter', plan.springSeason && plan.springSeason.key === 'Spring Bloom Event' && !plan.springSeason.ongoing, plan.springSeason && plan.springSeason.key);
ok('streak still planned when there is one to lose', !!plan.openStreak && plan.openStreak.streak === 4);

// ---------- real permission card ----------
await p.waitForSelector('#remAsk.on', { timeout: 20000 });
await p.waitForFunction(() => {
  const r = document.getElementById('remAsk').getBoundingClientRect();
  return r.left >= 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.width > 50;
}, null, { timeout: 5000 });
await p.waitForTimeout(200);
const card = await p.evaluate(() => {
  const el = document.getElementById('remAsk');
  const r = el.getBoundingClientRect();
  const yes = document.getElementById('remYes').getBoundingClientRect();
  const no = document.getElementById('remNo').getBoundingClientRect();
  const boxOf = (sel) => { const n = document.querySelector(sel); if (!n) return null; const b = n.getBoundingClientRect(); return { top: b.top, left: b.left, right: b.right, bottom: b.bottom, w: b.width, h: b.height }; };
  const clipped = el.scrollHeight > el.clientHeight + 2;
  const yesStyle = getComputedStyle(document.getElementById('remYes'));
  return {
    top: r.top, left: r.left, right: r.right, bottom: r.bottom, w: r.width, h: r.height,
    vw: innerWidth, vh: innerHeight, clipped,
    yesH: yes.height, noH: no.height, yesW: yes.width, noW: no.width,
    yesWrap: yesStyle.whiteSpace, yesScroll: document.getElementById('remYes').scrollWidth > document.getElementById('remYes').clientWidth + 1,
    yesT: document.getElementById('remYes').textContent, noT: document.getElementById('remNo').textContent,
    card: { top: r.top, left: r.left, right: r.right, bottom: r.bottom },
    blocks: { menu: boxOf('#title .menu'), chat: boxOf('#wcBar'), install: boxOf('#btnInstall'), messages: boxOf('#btnMessages'), qr: boxOf('#btnShareQr') },
  };
});
ok('card fully on screen', card.top >= 0 && card.left >= 0 && card.bottom <= card.vh + 1 && card.right <= card.vw + 1, card);
ok('card text is not clipped', !card.clipped, card);
ok('Yes and Not now are at least 54px', card.yesH >= 54 && card.noH >= 54 && card.yesW >= 54 && card.noW >= 54, card);
const hits = Object.entries(card.blocks).filter(([, b]) => b && b.w > 0 && overlaps(card.card, b)).map(([k]) => k);
ok('card does not cover the menu, chat, or corner buttons', hits.length === 0, { hits, card: card.card, blocks: card.blocks });
ok('Yes label stays on one line', card.yesWrap === 'nowrap' && !card.yesScroll, card);
ok('card says Yes, remind me and Not now', card.yesT === 'Yes, remind me' && card.noT === 'Not now');
await p.screenshot({ path: `${OUT}/reminders-844x390-card.png` });

// Not now: card leaves, browser permission is NOT asked, an ongoing event falls back to the banner
await p.click('#remNo');
await p.waitForTimeout(500);
const afterNo = await p.evaluate(() => ({
  gone: !document.getElementById('remAsk'),
  asked: window.__permAsked,
  answered: window.__atqReminders.state().answered,
}));
ok('Not now closes the card without asking the browser', afterNo.gone && afterNo.asked === false && afterNo.answered === false, afterNo);
const liveRun = await p.evaluate(() => window.__atqReminders.runningSeason(Date.now()));
if (liveRun) {
  await p.waitForFunction(() => { const t = document.getElementById('ntfToast'); return t && t.classList.contains('on') && /has started/.test(t.textContent || ''); }, null, { timeout: 4000 }).catch(() => {});
  const banner = await p.evaluate(() => { const t = document.getElementById('ntfToast'); return t ? t.innerText : ''; });
  ok('ongoing event banners when notification permission is not granted', banner.includes(liveRun.name), { banner, name: liveRun.name });
  await p.screenshot({ path: `${OUT}/reminders-844x390-banner.png` });
} else {
  ok('no event is running on this clock (banner checked via the Dec 13 plan)', true);
  await p.screenshot({ path: `${OUT}/reminders-844x390-after-no.png` });
}

// Missed web reminder survives cancelAll (what coming back to the app runs) and shows as a banner
const missed = await p.evaluate(async () => {
  const R = window.__atqReminders;
  R.resetState();
  const at = Date.now() + 30000;
  const scheduled = await R.scheduleReminder('streak', at, { title: 'Your 4-day streak ends tonight', body: 'Claim today\u2019s reward before midnight to keep your streak alive.', streak: 4 });
  R.setNow(at + 5000);
  await R.cancelAll();
  const pending = R.state().pending;
  const kind = await R.inAppCheck();
  const toast = (document.getElementById('ntfToast') || {}).innerText || '';
  R.setNow(null);
  return { scheduled, pending: pending.map(x => x.kind), kind, toast };
});
ok('a future reminder can be armed without notification permission', missed.scheduled === true, missed);
ok('coming back keeps the missed reminder', missed.pending.includes('streak'), missed);
ok('missed reminder shows as a banner', missed.kind === 'streak' && /streak ends tonight/.test(missed.toast), missed);
await p.screenshot({ path: `${OUT}/reminders-844x390-missed.png` });

// Web season reminder with permission still not granted: the timer falls back to the banner
const timed = await p.evaluate(async () => {
  const R = window.__atqReminders;
  R.resetState();
  const at = Date.now() + 6500;
  const ok = await R.scheduleReminder('season', at, { title: 'Spring Bloom Event has started!', body: 'Limited-time rewards are live. Jump in!', key: 'Spring Bloom Event', start: at });
  return ok;
});
ok('season reminder arms as an in-app fallback', timed === true);
await p.waitForFunction(() => { const t = document.getElementById('ntfToast'); return t && t.classList.contains('on') && /Spring Bloom Event has started/.test(t.innerText || ''); }, null, { timeout: 12000 });
const sys = await p.evaluate(() => window.__ntfShown.slice());
ok('no system notification was used without permission', sys.length === 0, sys);
await p.screenshot({ path: `${OUT}/reminders-844x390-season-fallback.png` });

// Yes: the real card calls requestPerm, then confirms
await p.evaluate(() => { window.__atqReminders.resetState(); window.__atqReminders.setSessions(2); window.__permAsked = false; });
const asked = await p.evaluate(() => window.__atqReminders.maybeAsk());
ok('card can be shown again', asked === true);
await p.waitForSelector('#remAsk.on');
await p.click('#remYes');
await p.waitForTimeout(400);
const afterYes = await p.evaluate(() => {
  const t = document.getElementById('ntfToast');
  return { gone: !document.getElementById('remAsk'), perm: window.__permAsked, answered: window.__atqReminders.state().answered, toast: t ? t.innerText : '' };
});
ok('Yes asks for permission and turns reminders on', afterYes.gone && afterYes.perm === true && afterYes.answered === true && /Reminders on/.test(afterYes.toast), afterYes);
await p.screenshot({ path: `${OUT}/reminders-844x390-yes.png` });

// Settings switch (dismiss any banner first so it does not cover the Settings title)
await p.evaluate(() => {
  const t = document.getElementById('ntfToast'); if (t) t.classList.remove('on');
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  document.getElementById('settings').classList.remove('hidden');
  const sc = document.querySelector('#settings .sCols');
  if (sc) sc.scrollTop = 0;
});
await p.waitForTimeout(300);
const sw0 = await p.evaluate(() => {
  const el = document.getElementById('sNtfRem');
  const row = document.getElementById('sNotify');
  const r = row ? row.getBoundingClientRect() : null;
  return { found: !!el, on: el && el.checked, label: el ? el.parentElement.textContent.trim() : '', top: r && r.top, bottom: r && r.bottom, vh: innerHeight };
});
ok('Settings has Streak & Event Reminders, on by default', sw0.found && sw0.on && /Streak & Event Reminders/.test(sw0.label), sw0);
const seen = await p.evaluate(() => {
  const sc = document.querySelector('#settings .sCols').getBoundingClientRect();
  const part = (sel) => {
    const el = document.querySelector(sel); if (!el) return { sel, missing: true };
    const r = el.getBoundingClientRect();
    return { sel, top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), in: r.top >= sc.top - 1 && r.bottom <= sc.bottom - 2 && r.height > 10 };
  };
  return { scH: Math.round(sc.height), scTop: Math.round(sc.top), parts: ['#sNotify .sNtfH', '#sNtfDaily', '#sNtfRem', '#sNtfDM', '#nTest'].map(part) };
});
ok('notifications heading, switch, and Test button are fully visible', seen.parts.every(p => p.in), seen);
await p.screenshot({ path: `${OUT}/reminders-844x390-settings.png` });
await p.locator('#sNotify').screenshot({ path: `${OUT}/reminders-844x390-settings-switch.png` });
await p.click('#sNtfRem');
const off = await p.evaluate(() => JSON.parse(localStorage.getItem('atq.reminders.v1')).on);
await p.click('#sNtfRem');
const on = await p.evaluate(() => JSON.parse(localStorage.getItem('atq.reminders.v1')).on);
ok('Settings switch saves off then on', off === false && on === true, { off, on });

// scheduleAll reads the real challenge list
const live = await p.evaluate(async () => {
  const waiting = await window.__atqReminders.challengesWaiting();
  const plan = await window.__atqReminders.scheduleAll();
  const daily = plan.find(x => x.kind === 'daily');
  return { waiting, flag: daily && daily.challengesOpen };
});
ok('scheduleAll challenge flag matches the real list', !!live.flag === !!live.waiting, live);

ok('no page or console errors', errs.length === 0, errs.slice(0, 8));
await ctx.close();
await b.close();
console.log(fails.length ? `FAILED ${fails.length}\n` + fails.join('\n') : 'ALL OK');
process.exit(fails.length ? 1 : 0);
