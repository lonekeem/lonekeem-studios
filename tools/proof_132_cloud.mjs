// Two simulated devices: Device A uploads a mid-story save; Device B is a fresh install
// that signs in and must restore A's progress (not start over). Then both change and
// merge keeps max progress. Uses a mocked Supabase (no real lobby, no real accounts).
import { chromium } from 'playwright';
import fs from 'fs';
import { createServer } from 'http';
import { spawn } from 'child_process';

const VITE = process.env.ATQ_URL || 'http://127.0.0.1:4188/';
const OUT = process.argv[2] || '/workspace/atq-132-cloud';
fs.mkdirSync(OUT, { recursive: true });

const KEEM = { v: 3, step: 26, ch: 5, maxCh: 5, cash: 4854, level: 10, xp: 1318, kills: 504, done: true, done2: true, played: true, cur: 'chainsaw', owned: ['fists', 'pistol', 'bat', 'pan', 'rifle', 'axe', 'chainsaw', 'auto12'], outfits: ['classic', 'biker'], items: ['backpack'], pages: ['pg_1'] };

const DB = { row: null };
function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
function guard(oldD, newD) {
  if (newD && newD.reset) { const d = JSON.parse(JSON.stringify(newD)); delete d.reset; return d; }
  if (!newD || !newD.save) return newD;
  const n = JSON.parse(JSON.stringify(newD));
  const o = (oldD && oldD.save) || {};
  const s = n.save;
  for (const k of ['maxCh', 'kills', 'cash', 'ch', 'step']) if (num(o[k]) > num(s[k])) s[k] = o[k];
  if (num(o.level) > num(s.level) || (num(o.level) === num(s.level) && num(o.xp) > num(s.xp))) { s.level = o.level; s.xp = o.xp; }
  for (const k of ['done', 'done2', 'played']) if (o[k] === true) s[k] = true;
  for (const k of ['owned', 'outfits', 'items', 'pages']) s[k] = [...new Set([...(s[k] || []), ...(o[k] || [])])];
  n.survBest = Math.max(num(n.survBest), num(oldD && oldD.survBest));
  if (oldD && oldD.keemLook && !n.keemLook) n.keemLook = oldD.keemLook;
  return n;
}

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const rec = [];
const ok = (n, pass, d) => { rec.push({ n, pass: !!pass, d }); console.log(pass ? 'PASS' : 'FAIL', n, d ? JSON.stringify(d).slice(0, 240) : ''); };

async function makeDevice(label, seed) {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route('**/*', async route => {
    const u = route.request().url();
    if (u.includes('/rest/v1/rpc/profile_load')) {
      const r = DB.row;
      return route.fulfill({ json: r ? { exists: true, name: 'Lone Keem', data: r.data, rev: r.rev, updated_at: new Date(r.at).toISOString() } : { exists: false } });
    }
    if (u.includes('/rest/v1/rpc/profile_save')) {
      const raw = route.request().postData() || '{}';
      let a = {};
      try { a = JSON.parse(raw); } catch (e) { console.log('SAVE raw', raw.slice(0, 200)); }
      console.log('SAVE', { step: a.p_data && a.p_data.save && a.p_data.save.step, cash: a.p_data && a.p_data.save && a.p_data.save.cash, kills: a.p_data && a.p_data.save && a.p_data.save.kills, rev: a.p_rev });
      if (DB.row && (a.p_rev || 0) < DB.row.rev) return route.fulfill({ json: { conflict: true, rev: DB.row.rev, data: DB.row.data, updated_at: new Date(DB.row.at).toISOString() } });
      const d = guard(DB.row && DB.row.data, a.p_data);
      DB.row = { data: d, rev: (DB.row ? DB.row.rev : 0) + 1, at: Date.now() };
      const adj = JSON.stringify(d) !== JSON.stringify(a.p_data);
      return route.fulfill({ json: { conflict: false, rev: DB.row.rev, adjusted: adj, data: adj ? d : null } });
    }
    if (/supabase\.co/.test(u)) return route.abort();
    return route.continue();
  });
  await ctx.addInitScript(([seed, label]) => {
    localStorage.setItem('atq.gate', JSON.stringify({ accepted: 1, year: 1995, v: 1 }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', vol: 1, music: 0.2, voices: true }));
    if (seed && seed.save) {
      localStorage.setItem('atq3_save', JSON.stringify(seed.save));
      localStorage.setItem('atq3_save.bak', JSON.stringify(seed.save));
    }
    if (seed && seed.keemLook) localStorage.setItem('atq.mp.keemLook', JSON.stringify(seed.keemLook));
    if (seed && seed.profile) localStorage.setItem('atq.profile.v1', JSON.stringify(seed.profile));
    window.__MP_FAKE_AUTH = { id: 'u-keem-test', email: 'k@test', name: 'Lone Keem' };
  }, [seed, label]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  await page.goto(VITE, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const warn = page.locator('#btnWarn');
  if (await warn.count()) { await warn.click().catch(() => {}); }
  await page.locator('#studio').click({ timeout: 8000 }).catch(() => {});
  await page.waitForFunction(() => window.__atq, null, { timeout: 180000 });
  await page.waitForSelector('#title:not(.hidden)', { timeout: 20000 }).catch(() => {});
  return { ctx, page, errs, label };
}

// ----- Device A: existing signed-in phone with mid-story progress, uploads -----
const A = await makeDevice('A', { save: KEEM, keemLook: { v: 1, cap: true }, profile: { v: 1, name: 'Lone Keem', uid: 'u-keem-test', email: 'k@test' } });
await A.page.evaluate(async () => {
  const PR = await import('/src/mp/profile.js');
  const C = await import('/src/mp/cloud.js');
  const p = PR.getProfile() || PR.saveProfile({ name: 'Lone Keem', uid: 'u-keem-test', email: 'k@test' });
  await C.flushCloudSave();
  window.__rA = { step: JSON.parse(localStorage.getItem('atq3_save')).step, cash: JSON.parse(localStorage.getItem('atq3_save')).cash };
});
await A.page.waitForTimeout(1500);
ok('Device A uploaded a mid-story save', DB.row && DB.row.data && DB.row.data.save && DB.row.data.save.step === 26 && DB.row.data.save.cash === 4854, DB.row && DB.row.data && DB.row.data.save);
await A.ctx.close();

// ----- Device B: fresh install, signs in, must restore -----
const B = await makeDevice('B', { save: { v: 3, step: 0, ch: 1, cash: 0, level: 1, owned: ['fists'], outfits: ['classic'] } });
const b1 = await B.page.evaluate(async () => {
  const PR = await import('/src/mp/profile.js');
  const got = await PR.pullProfile({ id: 'u-keem-test', email: 'k@test', user_metadata: { name: 'Lone Keem' } });
  try { window.__atq.reloadSave && window.__atq.reloadSave(); } catch (e) {}
  const s = JSON.parse(localStorage.getItem('atq3_save'));
  const look = localStorage.getItem('atq.mp.keemLook');
  const btn = document.querySelector('#btnContinue');
  return { name: got && got.name, step: s.step, ch: s.ch, maxCh: s.maxCh, cash: s.cash, level: s.level, owned: s.owned, played: s.played, done: s.done, keemLook: !!look, continueHidden: !!(btn && btn.classList.contains('hidden')), continueText: btn ? btn.textContent : '' };
});
ok('Device B restored chapter 5 / step 26', b1.step === 26 && b1.ch === 5 && b1.maxCh === 5, b1);
ok('Device B restored cash $4854, level 10, weapons', b1.cash === 4854 && b1.level === 10 && Array.isArray(b1.owned) && b1.owned.includes('auto12'), b1);
ok('Device B restored keemLook', b1.keemLook === true, b1);
await B.page.evaluate(() => { try { window.__atq.reloadSave && window.__atq.reloadSave(); } catch (e) {} });
await B.page.waitForTimeout(600);
const b2 = await B.page.evaluate(() => {
  const btn = document.querySelector('#btnContinue');
  return { hidden: !!(btn && btn.classList.contains('hidden')), text: btn ? btn.textContent : '', saveStep: window.__atq && window.__atq.save && window.__atq.save.step };
});
ok('Device B Continue is available for the restored chapter', b2.hidden === false && b2.saveStep === 26, b2);

// ----- Conflict: B plays further (step 28, cash 5000); A still has 26 / 4854 but more kills -----
const bPush = await B.page.evaluate(async () => {
  const s = JSON.parse(localStorage.getItem('atq3_save'));
  s.step = 28; s.cash = 5000; s.kills = 504;
  localStorage.setItem('atq3_save', JSON.stringify(s));
  localStorage.setItem('atq3_save.bak', JSON.stringify(s));
  if (window.__atq && window.__atq.save) Object.assign(window.__atq.save, s);
  const PR = await import('/src/mp/profile.js');
  const p = PR.getProfile();
  const C = await import('/src/mp/cloud.js');
  const r = await C.flushCloudSave();
  return { uid: p && p.uid, step: s.step, flushed: r !== undefined };
});
console.log('B push', bPush);
await B.page.waitForTimeout(1500);
await B.ctx.close();
const A2 = await makeDevice('A2', { save: Object.assign({}, KEEM, { kills: 600 }), keemLook: { v: 1, cap: true }, profile: { v: 1, name: 'Lone Keem', uid: 'u-keem-test', email: 'k@test' } });
const aPush = await A2.page.evaluate(async () => {
  const PR = await import('/src/mp/profile.js');
  const got = await PR.pullProfile({ id: 'u-keem-test', email: 'k@test', user_metadata: { name: 'Lone Keem' } });
  const s = JSON.parse(localStorage.getItem('atq3_save'));
  return { name: got && got.name, step: s.step, cash: s.cash, kills: s.kills };
});
console.log('A2 merge after pull', aPush);
await A2.ctx.close();
const merged = DB.row && DB.row.data && DB.row.data.save;
ok('Conflict merge kept max step (28) and max cash (5000) and max kills (600)', (aPush.step === 28 && aPush.cash === 5000 && aPush.kills === 600) || (merged && merged.step === 28 && merged.cash === 5000 && merged.kills === 600), { aPush, merged });

const all = rec.every(r => r.pass);
const summary = { all, rec, cloud: DB.row && DB.row.data && DB.row.data.save, b1, b2, errs: [...A.errs, ...B.errs] };
fs.writeFileSync(OUT + '/results.json', JSON.stringify(summary, null, 2));
console.log(all ? 'ALL PASS' : 'SOME FAILED');
await b.close();
process.exit(all ? 0 : 1);
