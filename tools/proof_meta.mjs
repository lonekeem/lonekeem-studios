// AQG-META proof: daily popup, streak across a faked clock, Season Pass XP + claims,
// season rollover, achievement toast. Local only. Supabase is mocked. Never the real lobby.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const PORT = process.env.PORT || '4178';
const URL = process.env.ATQ_URL || `http://127.0.0.1:${PORT}/?nostudio=1&noprologue=1&metatest=1&noload=1`;
const OUT = process.env.OUT || '/opt/cursor/artifacts/meta-proof';
const ONLY = process.env.PROOF_VIEW || '';
const VIEWS = [
  { name: 'iphone852', width: 852, height: 393 },
  { name: 'iphone844', width: 844, height: 390 },
].filter(v => !ONLY || v.name === ONLY);
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (view, name, pass, extra) => {
  if (!pass) fails.push(view + ' ' + name);
  console.log(pass ? 'OK  ' : 'FAIL', view, name, extra != null ? JSON.stringify(extra).slice(0, 400) : '');
};

function nextSeasonMs(from) {
  const d = new Date(from);
  const m = d.getMonth();
  let y = d.getFullYear();
  let nm;
  if (m === 11 || m <= 1) { nm = 2; if (m === 11) y += 1; }
  else if (m <= 4) nm = 5;
  else if (m <= 7) nm = 8;
  else nm = 11;
  return new Date(y, nm, 15, 12, 0, 0).getTime();
}

async function boot(p) {
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('#title:not(.hidden)', { timeout: 90000 });
  await p.waitForFunction(() => window.__atqMetaTest && window.__atqLogin && window.__atqMeta, null, { timeout: 30000 });
  await p.waitForTimeout(400);
}

const chrome = fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined;

for (const view of VIEWS) {
  const b = await chromium.launch({
    executablePath: chrome,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage'],
  });
  const ctx = await b.newContext({
    viewport: { width: view.width, height: view.height },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
    userAgent: devices['iPhone 14'].userAgent,
  });
  await ctx.addInitScript(() => {
    window.__metaBase = Date.now() + 5000;
    window.__atqMetaClock = () => window.__metaBase;
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: false, playSubs: false, gore: false, music: 0, sfxVol: 0, voiceVol: 0, hints: false }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now(), birthSetAt: Date.now() }));
    localStorage.setItem('atq.welcome.v1', JSON.stringify({ claimed: 1, at: Date.now() }));
    localStorage.setItem('atq.whatsNew.lastSeen', '1.9.239');
    localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 500, xp: 0, level: 1, owned: ['fists'], ammo: { light: 30 }, cur: 'fists', outfits: ['classic'], maxCh: 1, ch: 1, kills: 0, pages: [] }));
    localStorage.removeItem('atq.spass.v1');
    localStorage.removeItem('atq.ach.v1');
    localStorage.removeItem('atq.login.v1');
    localStorage.removeItem('atq.spass.tip');
  });
  await ctx.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  const errs = [];
  p.on('pageerror', e => errs.push('page:' + String(e.message || e).slice(0, 240)));
  p.on('console', msg => { if (msg.type() === 'error') errs.push('console:' + msg.text().slice(0, 240)); });
  const shot = name => p.screenshot({ path: `${OUT}/${view.name}-${name}.png` });
  try {
    await boot(p);
    await p.evaluate(() => { window.__atqLogin.reset(); window.__atqMetaTest.setClock(() => window.__metaBase); });
    await p.waitForFunction(() => { const el = document.getElementById('loginRw'); return el && el.classList.contains('on'); }, null, { timeout: 15000 }).catch(() => {});
    const opened = await p.evaluate(() => {
      if (!window.__atqLogin.status || window.__atqLogin.status().kind !== 'ready') window.__atqLogin.reset();
      if (!document.getElementById('loginRw') || !document.getElementById('loginRw').classList.contains('on')) window.__atqLogin.open();
      return document.getElementById('loginRw').classList.contains('on');
    });
    await p.waitForTimeout(250);
    await shot('01-daily');
    const dailyBox = await p.evaluate(() => {
      const panel = document.querySelector('#loginRw .lgPanel');
      const r = panel ? panel.getBoundingClientRect() : null;
      const btns = [...document.querySelectorAll('#loginRw button')].filter(el => getComputedStyle(el).display !== 'none').map(el => {
        const b = el.getBoundingClientRect();
        return { id: el.id, w: Math.round(b.width), h: Math.round(b.height), t: (el.textContent || '').trim().slice(0, 24) };
      });
      return { open: document.getElementById('loginRw').classList.contains('on'), text: (document.getElementById('lgSub') || {}).textContent, btns, panel: r && { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }, vh: innerHeight, vw: innerWidth };
    });
    ok(view.name, 'daily popup open', opened && dailyBox.open, dailyBox.text);
    ok(view.name, 'daily buttons >= 54', dailyBox.btns.length >= 1 && dailyBox.btns.every(b => b.w >= 54 && b.h >= 54), dailyBox.btns);
    ok(view.name, 'daily panel inside the screen', dailyBox.panel && dailyBox.panel.top >= -2 && dailyBox.panel.bottom <= dailyBox.vh + 2 && dailyBox.panel.left >= -2 && dailyBox.panel.right <= dailyBox.vw + 2, dailyBox.panel);

    const day1 = await p.evaluate(() => { document.getElementById('lgClaim').click(); return { streak: window.__atqLogin.get().streak, cash: window.__atq.save.cash, xp: window.__atqMeta.passSummary().xp }; });
    ok(view.name, 'day 1 claim streak 1', day1.streak === 1 && day1.cash === 600, day1);
    await p.evaluate(() => { window.__metaBase += 86400000; window.__atqMetaTest.setClock(() => window.__metaBase); window.__atqLogin.open(); });
    await p.waitForTimeout(200);
    const day2 = await p.evaluate(() => { const st = window.__atqLogin.status(); document.getElementById('lgClaim').click(); return { before: st, streak: window.__atqLogin.get().streak, day: window.__atqLogin.status().day, cash: window.__atq.save.cash }; });
    ok(view.name, 'next day streak 2', day2.before.kind === 'ready' && day2.before.day === 2 && day2.streak === 2 && day2.cash === 750, day2);
    await shot('02-streak');
    await p.evaluate(() => { window.__metaBase += 2 * 86400000; window.__atqMetaTest.setClock(() => window.__metaBase); window.__atqLogin.open(); });
    await p.waitForTimeout(200);
    const missed = await p.evaluate(() => {
      const st = window.__atqLogin.status();
      const msg = document.getElementById('lgMsg').textContent;
      document.getElementById('lgClaim').click();
      return { st, msg, streak: window.__atqLogin.get().streak, cash: window.__atq.save.cash };
    });
    ok(view.name, 'missed day restarts at day 1', missed.st.kind === 'ready' && missed.st.broke && missed.st.day === 1 && missed.streak === 1 && /missed a day/i.test(missed.msg) && missed.cash === 850, missed);
    await shot('03-missed');
    await p.evaluate(() => window.__atqLogin.close());

    await p.waitForTimeout(300);
    const launcher = await p.evaluate(() => {
      const el = document.getElementById('btnSeasonPass');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), t: Math.round(r.top), l: Math.round(r.left), b: Math.round(r.bottom), rgt: Math.round(r.right), text: el.innerText };
    });
    ok(view.name, 'season button >= 54 and on screen', launcher && launcher.w >= 54 && launcher.h >= 54 && launcher.t >= -2 && launcher.l >= -2 && launcher.b <= view.height + 2 && launcher.rgt <= view.width + 2, launcher);
    await shot('04-title');
    await p.click('#btnSeasonPass');
    await p.waitForTimeout(250);
    const tip = await p.evaluate(() => {
      const el = document.getElementById('smTip');
      const btn = document.getElementById('smTipOk');
      const r = btn ? btn.getBoundingClientRect() : null;
      return { on: !!(el && el.isConnected), text: el ? el.innerText : '', w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0 };
    });
    ok(view.name, 'first-time tip', tip.on && /free/i.test(tip.text) && /Claim/i.test(tip.text) && tip.w >= 54 && tip.h >= 54, tip.text.slice(0, 180));
    await shot('05-tip');
    await p.click('#smTipOk');
    await p.waitForTimeout(200);

    const xp = await p.evaluate(() => {
      const before = window.__atqMeta.passSummary();
      const gained = window.__atqMeta.onGrantMatchRewards({ mode: 'story', won: true, kills: 10, mvp: true });
      window.__atqMeta.addPassXP(800, 'town');
      const after = window.__atqMeta.passSummary();
      return { before: before.xp, gained, tier: after.tier, xp: after.xp, ready: after.ready, trophies: window.__atqMetaTest.achievementList().length };
    });
    ok(view.name, '43 trophies', xp.trophies === 43, xp.trophies);
    ok(view.name, 'match hook adds 450 XP', xp.gained === 450, xp);
    ok(view.name, 'pass reached a claimable tier', xp.tier >= 5 && xp.ready.includes(1) && xp.ready.includes(2), xp);
    await p.waitForTimeout(200);
    const passFit = await p.evaluate(() => {
      const card = document.querySelector('#seasonPass .smCard').getBoundingClientRect();
      const btns = [...document.querySelectorAll('#seasonPass button')].map(el => {
        const b = el.getBoundingClientRect();
        const see = b.width > 0 && b.bottom > 0 && b.top < innerHeight && b.left < innerWidth && b.right > 0;
        return { id: el.id || el.className, w: Math.round(b.width), h: Math.round(b.height), see };
      }).filter(x => x.see);
      const foot = document.getElementById('smBack').getBoundingClientRect();
      return { card: { top: Math.round(card.top), bottom: Math.round(card.bottom), left: Math.round(card.left), right: Math.round(card.right) }, vh: innerHeight, vw: innerWidth, btns, foot: { b: Math.round(foot.bottom), h: Math.round(foot.height) } };
    });
    ok(view.name, 'pass card inside the screen', passFit.card.top >= -2 && passFit.card.bottom <= passFit.vh + 2 && passFit.card.right <= passFit.vw + 2, passFit.card);
    ok(view.name, 'pass buttons >= 54', passFit.btns.every(b => b.w >= 54 && b.h >= 54) && passFit.foot.h >= 54 && passFit.foot.b <= view.height + 2, passFit.btns);
    await shot('06-pass');
    const claimed = await p.evaluate(() => {
      const cash0 = window.__atq.save.cash;
      const r = window.__atqMetaTest.claimTier(1);
      return { cash0, cash: window.__atq.save.cash, paid: r && r.cash, tiers: r && r.tiers };
    });
    ok(view.name, 'tier 1 pays $150 once', claimed.paid === 150 && claimed.cash === claimed.cash0 + 150 && claimed.cash === 1000, claimed);
    await p.waitForTimeout(200);
    await shot('07-claimed');

    const seasonBefore = await p.evaluate(() => window.__atqMeta.passSummary().season.id);
    await p.evaluate(ms => { window.__metaBase = ms; window.__atqMetaTest.setClock(() => window.__metaBase); }, nextSeasonMs(await p.evaluate(() => window.__metaBase)));
    await p.waitForTimeout(250);
    const rolled = await p.evaluate(() => {
      const s = window.__atqMeta.passSummary();
      const owned = window.__atqMeta.getSeasonCosmetics();
      const note = (document.getElementById('smNote') || {}).textContent || '';
      return { id: s.season.id, name: s.season.name, tier: s.tier, xp: s.xp, colors: owned.colors.length, patterns: owned.patterns.length, badges: owned.badges.length, note };
    });
    ok(view.name, 'season rolled forward', rolled.id !== seasonBefore && rolled.xp === 0 && rolled.tier === 0, { from: seasonBefore, to: rolled.id, name: rolled.name });
    ok(view.name, 'unclaimed cosmetics kept', rolled.colors >= 1 && rolled.badges >= 1 && rolled.patterns >= 1, rolled);
    await shot('08-rollover');
    await p.click('#smProfile');
    await p.waitForTimeout(300);
    const prof = await p.evaluate(() => {
      const card = document.querySelector('#metaProfile .mpCard').getBoundingClientRect();
      const btns = [...document.querySelectorAll('#metaProfile button')].map(el => {
        const b = el.getBoundingClientRect();
        const see = b.width > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
        return { id: el.id || '', w: Math.round(b.width), h: Math.round(b.height), see };
      }).filter(x => x.see);
      const count = document.getElementById('mpBadgeCount').textContent;
      return { card: { top: Math.round(card.top), bottom: Math.round(card.bottom), left: Math.round(card.left), right: Math.round(card.right) }, vh: innerHeight, vw: innerWidth, btns, count, name: document.getElementById('mpName').textContent };
    });
    ok(view.name, 'profile inside the screen', prof.card.top >= -2 && prof.card.bottom <= prof.vh + 2 && prof.card.right <= prof.vw + 2, prof.card);
    ok(view.name, 'profile buttons >= 54', prof.btns.length >= 3 && prof.btns.every(b => b.w >= 54 && b.h >= 54), prof.btns);
    await shot('09-profile');
    await p.evaluate(() => window.__atqMetaTest.closeProfile());
    await p.evaluate(() => window.__atqMetaTest.closePass());
    await p.evaluate(() => window.__atqMeta.unlockAchievement('ch_1'));
    await p.waitForFunction(() => { const t = document.getElementById('achToast'); return t && t.classList.contains('on') && /Trophy Unlocked/i.test(t.innerText); }, null, { timeout: 8000 });
    await p.waitForTimeout(200);
    await shot('10-toast');
    const toast = await p.evaluate(() => document.getElementById('achToast').innerText);
    ok(view.name, 'achievement toast', /Out of the Quiet/i.test(toast), toast.slice(0, 160));
    await p.evaluate(() => window.__atqAch.open());
    await p.waitForTimeout(250);
    const achFit = await p.evaluate(() => {
      const card = document.querySelector('#achPanel .achCard').getBoundingClientRect();
      const claim = document.querySelector('#achPanel .achClaim');
      const back = document.getElementById('achBack');
      const box = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom) }; };
      return { card: { top: Math.round(card.top), bottom: Math.round(card.bottom), right: Math.round(card.right) }, vh: innerHeight, vw: innerWidth, claim: box(claim), back: box(back), count: document.getElementById('achCount').innerText };
    });
    ok(view.name, 'achievements panel shows 43', /\/\s*43/.test(achFit.count), achFit.count);
    ok(view.name, 'achievement buttons >= 54', achFit.claim && achFit.claim.w >= 54 && achFit.claim.h >= 54 && achFit.back && achFit.back.h >= 54 && achFit.back.b <= achFit.vh + 2, achFit);
    ok(view.name, 'achievements panel inside the screen', achFit.card.top >= -2 && achFit.card.bottom <= achFit.vh + 2 && achFit.card.right <= achFit.vw + 2, achFit.card);
    await shot('11-achievements');
  } catch (e) {
    ok(view.name, 'flow', false, String(e).slice(0, 500));
    try { await shot('err'); } catch (e2) { /* shot */ }
  }
  const mine = errs.filter(e => !/favicon|Download the React DevTools|supabase/i.test(e));
  ok(view.name, '0 console errors', mine.length === 0, mine.slice(0, 6));
  await b.close();
}

fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ fails, url: URL }, null, 2));
if (fails.length) {
  console.log('FAIL', fails.length);
  process.exit(1);
}
console.log('ALL OK');
