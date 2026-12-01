// Proofs: gender-filtered voice picker + categorized Say wheel.
// One Chrome at a time. Does not join the real lobby. No WebGL town boot (memory-safe).
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.ATQ_PROOF || join(ROOT, 'proofs', 'sayvoices');
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
mkdirSync(OUT, { recursive: true });

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'];

const VIEWS = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
];
const ONLY = (process.env.PROOF_VIEW || '').split(',').map(s => s.trim()).filter(Boolean);
const LOCKED = ['stick', 'tRun', 'tCrouch', 'tJump', 'tRoll', 'tReload', 'tAtk', 'tUse', 'tAim'];

const report = { views: {}, jamal: {}, errors: [] };

function hid(page) {
  return page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate', 'gateAge', 'gateAgree', 'gateKids', 'studio', 'tut']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage');
    if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
    const hud = document.getElementById('hud'); if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
    const touch = document.getElementById('touch'); if (touch) { touch.classList.remove('hidden'); touch.style.display = ''; }
    document.body.classList.add('mptown'); document.body.classList.remove('cine', 'photo', 'atq-gating');
    for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
  });
}

async function bootShell(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', voices: true, music: 0, sfxVol: 0, voiceVol: 1, qcVoice: 'male' }));
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
      localStorage.setItem('atq.town.tut', '1');
      localStorage.setItem('atq_prologue_seen', '1');
    } catch (e) { /* ignore */ }
  });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 60; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) break;
    await page.waitForTimeout(200);
  }
  await hid(page);
}

async function mountUi(page) {
  return page.evaluate(async () => {
    const voices = await import('/src/mp/voices.js');
    const qc = await import('/src/mp/town/quickchat.js');
    const el = (t, p = {}, ...kids) => {
      const e = document.createElement(t);
      for (const k in p) {
        if (k === 'cls') e.className = p[k];
        else if (k === 'style') e.setAttribute('style', p[k]);
        else if (k === 'on') for (const ev in p.on) e.addEventListener(ev, p.on[ev]);
        else if (k === 'disabled') { if (p[k]) e.disabled = true; }
        else e[k] = p[k];
      }
      for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
      return e;
    };
    if (!document.getElementById('vp-css')) {
      document.head.append(Object.assign(document.createElement('style'), { id: 'vp-css', textContent: voices.VOICE_PICKER_CSS + `
        #mpc{position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;background:radial-gradient(120% 90% at 50% 30%,#3b4252 0%,#1c2029 70%);color:#eef0f4;font-family:system-ui,sans-serif}
        #mpc .hd{display:flex;align-items:center;gap:6px;padding:8px 10px;background:#12151bcc}
        #mpc .hd b{flex:1;font-size:15px}
        #mpc .pn{flex:1;overflow:auto;padding:10px 12px 18px;background:#161a22}
        #mpc h4{margin:0 0 8px;font-size:12px;letter-spacing:.8px;text-transform:uppercase;color:#d98a2b}
        #mpc .vrow.soon{opacity:.58}#mpc .vrow.soon .vpick{border-color:#2a303c;background:#12151b;color:#9aa89e;cursor:default}
        #mpc .vrow.soon .vblurb{color:#f0a947;opacity:.95}
        #mpt{position:fixed;left:0;right:0;bottom:0;z-index:30;pointer-events:auto}
        #mpt .chatui{position:absolute;left:8px;bottom:8px;width:min(280px,42vw);pointer-events:auto}
        #mpt .chatform{display:flex;gap:4px}
        #mpt .chatform input{flex:1;min-height:36px;border-radius:8px;border:1px solid #fff3;background:#12151bcc;color:#fff}
      ` }));
    }
    let mpt = document.getElementById('mpt');
    if (!mpt) {
      mpt = el('div', { id: 'mpt' });
      mpt.innerHTML = `<div class="chatui"><form class="chatform" action="#"><input placeholder="Chat" /></form></div>`;
      (document.getElementById('stage') || document.body).append(mpt);
    } else if (!mpt.querySelector('.chatui')) {
      mpt.insertAdjacentHTML('beforeend', `<div class="chatui"><form class="chatform" action="#"><input placeholder="Chat" /></form></div>`);
    }
    document.body.classList.add('mptown');
    if (window.__qc && window.__qc.dispose) try { window.__qc.dispose(); } catch (e) {}
    const me = { x: 0, z: 0, look: { base: 'mp_m1', voice: 'miles', exclusive: '' } };
    const net = { id: 'me', onEvt: null, evt() {} };
    qc.attachQuickChat({ pushChat() {}, me }, { net, me, aud: null, root: mpt, myName: () => 'Keem' });
    window.__proofVoices = voices;
    window.__proofMe = me;
    return { pages: qc.qcPages().map(p => ({ label: p.label, n: p.lines.length, part: p.part, parts: p.parts })), lines: qc.QC_LINES.length };
  });
}

function mountPicker(kind) {
  return `(() => {
    const kind = ${JSON.stringify(kind)};
    const voices = window.__proofVoices;
    const el = (t, p = {}, ...kids) => {
      const e = document.createElement(t);
      for (const k in p) {
        if (k === 'cls') e.className = p[k];
        else if (k === 'style') e.setAttribute('style', p[k]);
        else if (k === 'on') for (const ev in p.on) e.addEventListener(ev, p.on[ev]);
        else if (k === 'disabled') { if (p[k]) e.disabled = true; }
        else e[k] = p[k];
      }
      for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
      return e;
    };
    document.getElementById('mpc')?.remove();
    const look = kind === 'keem'
      ? { base: 'mp_m1', exclusive: 'skin.keem_story', voice: 'jamal', name: 'Keem' }
      : kind === 'female'
        ? { base: 'mp_f1', voice: 'sia', name: 'Maya' }
        : { base: 'mp_m1', voice: 'miles', name: 'Miles' };
    const box = el('div', { id: 'mpc' });
    const title = kind === 'keem' ? 'Change look · Voice' : (kind === 'female' ? 'Create character · Voice (girl)' : 'Create character · Voice (guy)');
    box.append(el('div', { cls: 'hd' }, el('b', {}, title)));
    const pn = el('div', { cls: 'pn' }, el('h4', {}, 'Your voice'));
    pn.append(voices.voicePickerEl(el, look, { locked: kind === 'keem' }));
    box.append(pn);
    document.body.append(box);
    const rows = [...box.querySelectorAll('.vrow')].map(r => ({
      name: (r.querySelector('b') || {}).textContent || '',
      blurb: (r.querySelector('.vblurb') || {}).textContent || '',
      soon: r.classList.contains('soon'),
      on: r.classList.contains('on'),
      disabled: !!(r.querySelector('.vpick') && r.querySelector('.vpick').disabled),
    }));
    return { rows, lockedNote: /Play as Keem always uses the Jamal voice/.test(box.innerText || '') };
  })()`;
}

async function shotPicker(page, tag, kind) {
  const info = await page.evaluate(mountPicker(kind));
  await page.waitForTimeout(80);
  await page.screenshot({ path: join(OUT, `${tag}-picker-${kind}.png`), fullPage: false });
  const panel = page.locator('#mpc .pn');
  if (await panel.count()) await panel.screenshot({ path: join(OUT, `${tag}-picker-${kind}-close.png`) }).catch(() => {});
  return info;
}

async function shotWheel(page, tag) {
  const pages = [];
  await page.evaluate(() => { try { window.__qc.openSay(); } catch (e) {} });
  const total = await page.evaluate(() => {
    try { window.__qc.openSay(); } catch (e) {}
    return 8;
  });
  for (let i = 0; i < total; i++) {
    if (i) await page.evaluate(() => { try { window.__qc.flip(1); } catch (e) {} });
    await page.waitForTimeout(60);
    const meta = await page.evaluate(() => {
      const w = document.querySelector('.qcwheel');
      const title = (document.querySelector('.qctitle') || {}).textContent || '';
      const labels = [...document.querySelectorAll('.qclab')].map(e => e.textContent);
      const on = !!(w && w.classList.contains('on'));
      const r = w ? w.getBoundingClientRect() : null;
      return { title, labels, on, page: window.__qc.pageOf(), rect: r && { x: r.x, y: r.y, w: r.width, h: r.height } };
    });
    pages.push(meta);
    if (meta.on) {
      await page.screenshot({ path: join(OUT, `${tag}-say-${i}.png`), fullPage: false });
      await page.locator('.qcwheel.on').screenshot({ path: join(OUT, `${tag}-say-${i}-close.png`) }).catch(() => {});
    }
  }
  const overlap = await page.evaluate((ids) => {
    const w = document.querySelector('.qcwheel.on');
    if (!w) return { ok: false, reason: 'wheel not open' };
    const br = w.getBoundingClientRect();
    const hits = [];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.left < br.right && r.right > br.left && r.top < br.bottom && r.bottom > br.top) hits.push(id);
    }
    return { ok: hits.length === 0, hits, wheel: { x: br.x, y: br.y, w: br.width, h: br.height } };
  }, LOCKED);
  await page.evaluate(() => { try { document.querySelector('.qcwheel')?.classList.remove('on'); document.getElementById('mpc')?.remove(); } catch (e) {} });
  return { pages, overlap };
}

async function jamalCheck(page) {
  return page.evaluate(async () => {
    const V = window.__proofVoices;
    const look = { exclusive: 'skin.keem_story', base: 'mp_m1', voice: 'sia' };
    const id = V.resolveVoice(look);
    const clip = V.clipName(id, 'behind');
    const urls = ['behind', 'yes', 'hi', 'waypoint'].map(line => './sfx/' + V.clipName('jamal', line) + '.mp3');
    const statuses = [];
    for (const u of urls) {
      const r = await fetch(u, { method: 'GET' }).catch(() => null);
      statuses.push({ u, ok: !!(r && r.ok), type: r && r.headers.get('content-type') });
    }
    return { resolve: id, clip, statuses, ready: V.READY_VOICES.slice(), fallbackKayla: V.clipName('kayla', 'yes') };
  });
}

const views = ONLY.length ? VIEWS.filter(v => ONLY.includes(v.tag)) : VIEWS;

for (const v of views) {
  const browser = await chromium.launch({ executablePath: CHROME, args: ARGS });
  const errs = [];
  try {
    const ctx = await browser.newContext({
      viewport: v.viewport,
      deviceScaleFactor: v.deviceScaleFactor,
      isMobile: v.isMobile,
      hasTouch: v.hasTouch,
      userAgent: v.userAgent,
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message || e)));
    await bootShell(page);
    const mounted = await mountUi(page);
    const male = await shotPicker(page, v.tag, 'male');
    const female = await shotPicker(page, v.tag, 'female');
    const keem = await shotPicker(page, v.tag, 'keem');
    await page.evaluate(() => document.getElementById('mpc')?.remove());
    const wheel = await shotWheel(page, v.tag);
    if (!report.jamal.resolve) report.jamal = await jamalCheck(page);
    report.views[v.tag] = { mounted, male, female, keem, wheel, pageErrors: errs.slice() };
  } catch (e) {
    report.errors.push(v.tag + ': ' + (e && e.stack || e));
    report.views[v.tag] = { error: String(e), pageErrors: errs.slice() };
  } finally {
    await browser.close();
  }
}

writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
const bad = [];
for (const [tag, r] of Object.entries(report.views)) {
  if (r.error) bad.push(tag + ' crashed');
  const maleSel = (r.male && r.male.rows || []).filter(x => !x.soon).map(x => x.name);
  const femaleSel = (r.female && r.female.rows || []).filter(x => !x.soon).map(x => x.name);
  if (maleSel.join() !== 'Jamal,Miles' && maleSel.join() !== 'Miles,Jamal') bad.push(tag + ' male selectable ' + maleSel);
  if (femaleSel.join() !== 'Sia') bad.push(tag + ' female selectable ' + femaleSel);
  const soonM = (r.male && r.male.rows || []).filter(x => x.soon);
  const soonF = (r.female && r.female.rows || []).filter(x => x.soon);
  if (soonM.some(x => !/coming soon/i.test(x.blurb) || !x.disabled)) bad.push(tag + ' male coming soon');
  if (soonF.some(x => !/coming soon/i.test(x.blurb) || !x.disabled)) bad.push(tag + ' female coming soon');
  if ((r.male && r.male.rows || []).filter(x => !x.soon).some(x => x.disabled)) bad.push(tag + ' ready male disabled');
  if ((r.female && r.female.rows || []).filter(x => !x.soon).some(x => x.disabled)) bad.push(tag + ' ready female disabled');
  if (r.male && r.male.lockedNote) bad.push(tag + ' male list should not show Keem lock note');
  if (r.keem && r.keem.rows && r.keem.rows.some(x => x.name !== 'Jamal')) bad.push(tag + ' keem picker not jamal-only');

  if (r.keem && !r.keem.lockedNote) bad.push(tag + ' keem lock note missing');
  if (r.wheel && r.wheel.overlap && !r.wheel.overlap.ok) bad.push(tag + ' wheel overlap ' + JSON.stringify(r.wheel.overlap.hits));
  if (r.wheel && r.wheel.pages && r.wheel.pages.length < 6) bad.push(tag + ' wheel pages ' + (r.wheel.pages || []).length);
  if (r.pageErrors && r.pageErrors.length) bad.push(tag + ' page errors ' + r.pageErrors.length);
}
if (report.jamal.resolve !== 'jamal') bad.push('keem resolve not jamal: ' + report.jamal.resolve);
if (report.jamal.fallbackKayla !== 'qc/sia_yes') bad.push('kayla fallback ' + report.jamal.fallbackKayla);
if ((report.jamal.statuses || []).some(s => !s.ok)) bad.push('jamal clips missing ' + JSON.stringify(report.jamal.statuses));
if (report.errors.length) bad.push(...report.errors);
if (bad.length) { console.error('PROOF FAIL', bad); process.exit(1); }
console.log('PROOF OK', OUT);
