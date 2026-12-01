// In-game proofs for island story missions: talk, one choice, a fight.
// One viewport / one mission per run. Local/test room only — never joins the real lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.ATQ_PROOF || '/workspace/atq-146-proof';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4414/?step=0&god&noprologue=1';
const ONLY = process.env.ATQ_ONLY || 'iphone';
const WANT = (process.env.ATQ_MISSION || 'salt').split(',').filter(Boolean);
const QUAL = process.env.ATQ_QUAL || 'low';
mkdirSync(OUT, { recursive: true });

const VIEWS = {
  iphone: { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  pixel7: { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  wide471: { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
};

const ISLANDS = [
  { id: 'salt', talk: 'reyes_meet', fight: 'market_clear', pick: 'join', name: 'Reyes', p: [1180, 24] },
  { id: 'tide', talk: 'wren_meet', fight: 'camp_hold', pick: 'join', name: 'Wren', p: [-1180, 80] },
  { id: 'beacon', talk: 'dube_meet', fight: 'hold_tower', pick: 'join', name: 'Dube', p: [80, 1080] },
  { id: 'furnace', talk: 'sable_meet', fight: 'works_hold', pick: 'join', name: 'Sable', p: [80, -1080] },
];

function hideShell(page) {
  return page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate', 'gateAge', 'gateAgree', 'gateKids']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
    const hud = document.getElementById('hud'); if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
    document.body.classList.add('mptown'); document.body.classList.remove('cine', 'photo', 'atq-gating', 'coopcard');
    const e = document.getElementById('toast');
    if (e) { e.classList.remove('on'); e.style.display = 'none'; e.textContent = ''; }
  });
}

async function boot(page, mission) {
  await page.addInitScript(({ voice, qual }) => {
    try {
      const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
      s.qual = qual || 'low'; s.voices = true; s.voiceVol = 1; s.qcVoice = voice || 'female';
      s.music = 0; s.sfxVol = 0.2; s.ctlRev = 3;
      localStorage.setItem('atq3.settings', JSON.stringify(s));
      localStorage.setItem('atq_prologue_seen', '1');
      localStorage.setItem('atq.tut.seen', '1');
      localStorage.setItem('atq.town.tut', '1');
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
    } catch (e) { /* ignore */ }
  }, { voice: 'female', qual: QUAL === 'medium' ? 'med' : QUAL });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) break;
    await page.waitForTimeout(250);
  }
  const info = await page.evaluate(async (mission) => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({
      look: L, solo: true, local: true,
      room: 'proof148-' + Date.now(),
      mission,
      onExit: () => {},
    });
    return { town: !!window.__mpTown, coop: !!window.__coop };
  }, mission);
  await hideShell(page);
  return info;
}

async function waitCoop(page) {
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(() => !!(window.__mpTown && window.__coop && window.__coop.S && window.__coop.M));
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function startGo(page) {
  await page.evaluate(() => {
    const C = window.__coop;
    const start = document.querySelector('#coopUI button[data-a="start"]');
    if (start) start.click();
    if (C.S && C.S.ph === 'brief') C.S.bt = 0;
  });
  for (let i = 0; i < 50; i++) {
    const ph = await page.evaluate(() => window.__coop && window.__coop.S && window.__coop.S.ph);
    if (ph === 'go') return true;
    await page.waitForTimeout(100);
  }
  return false;
}

async function openTalk(page, mis) {
  await page.evaluate((mis) => {
    const C = window.__coop, T = window.__mpTown;
    document.body.classList.remove('coopcard');
    const toast = document.getElementById('toast');
    if (toast) { toast.classList.remove('on'); toast.style.display = 'none'; toast.textContent = ''; }
    C.enter(mis.talk);
    const st = C.M.stages.find(s => s.id === mis.talk);
    const p = st.p;
    T.setPos(p[0], p[1] + 1.2);
    T.setFp(false);
    T.setCam(Math.PI, 0.14, 4.6);
    T.setLook(Math.PI, 0.1);
    C.S.talk = { id: st.id, open: 1, pick: null, by: '', reply: '', next: '', t: 0 };
    try { C.dlg.show(st, C.S.talk, { npcName: (C.M.npc && C.M.npc.name) || mis.name }); } catch (e) { console.warn('dlg.show', e); }
  }, mis);
  for (let i = 0; i < 40; i++) {
    const on = await page.evaluate(() => {
      const box = document.getElementById('mpDlg');
      return !!(box && box.classList.contains('on') && box.querySelectorAll('button[data-c]').length >= 2);
    });
    if (on) return true;
    await page.waitForTimeout(120);
  }
  return false;
}

async function inspectDlg(page, tag) {
  return page.evaluate((tag) => {
    const vis = (el) => {
      if (!el) return null;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), l: r.left, t: r.top, r: r.right, b: r.bottom };
    };
    const overlap = (a, b) => a && b && !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
    const dlg = vis(document.getElementById('mpDlg'));
    const hits = [];
    for (const sel of ['#mini', '#tUse', '#tJump', '#tRoll', '#tAtk', '#tReload', '#tAim', '#btnView', '#btnPause', '#hudr2 button', '#mpt .chatui .qcbtn', '#obj']) {
      for (const el of document.querySelectorAll(sel)) {
        const r = vis(el);
        if (r && overlap(dlg, r)) hits.push({ sel: el.id ? '#' + el.id : sel, btn: r });
      }
    }
    const inView = dlg && dlg.l >= -2 && dlg.t >= -2 && dlg.r <= innerWidth + 2 && dlg.b <= innerHeight + 2;
    const choices = [...document.querySelectorAll('#mpDlg button[data-c]')].map(b => ({ id: b.getAttribute('data-c'), text: b.textContent.trim() }));
    return {
      tag, dlgOn: !!dlg, dlg, inView: !!inView, covered: hits.length > 0, hits, choices,
      mpdlg: document.body.classList.contains('mpdlg'),
      who: (document.querySelector('#mpDlg .who') || {}).textContent || '',
      line: (document.querySelector('#mpDlg .line') || {}).textContent || '',
      vw: innerWidth, vh: innerHeight,
    };
  }, tag);
}

async function shot(page, name, sel) {
  const path = join(OUT, name);
  if (sel) {
    const loc = page.locator(sel).first();
    if (await loc.isVisible().catch(() => false)) {
      try { await loc.screenshot({ path, timeout: 4000 }); return path; } catch (e) { /* fall through */ }
    }
  }
  await page.screenshot({ path, fullPage: false });
  return path;
}

async function setupFight(page, mis) {
  return page.evaluate((mis) => {
    const C = window.__coop, T = window.__mpTown;
    try { C.dlg && C.dlg.hide && C.dlg.hide(); } catch (e) {}
    document.body.classList.remove('coopcard', 'mpdlg');
    const toast = document.getElementById('toast');
    if (toast) { toast.classList.remove('on'); toast.style.display = 'none'; toast.textContent = ''; }
    C.enter(mis.fight);
    const tx = mis.p[0], tz = mis.p[1];
    if (C.S.sv) { C.S.sv.st = 'follow'; C.S.sv.fight = 1; C.S.sv.x = tx; C.S.sv.z = tz; C.S.sv.hp = 100; }
    if (C.sv) { C.sv.x = tx; C.sv.z = tz; if (C.sv.c && C.sv.c.root) C.sv.c.root.position.set(tx, 0, tz); }
    const px = tx - 6, pz = tz + 8;
    const yaw = Math.atan2(tx - px, tz - pz);
    T.setPos(px, pz); T.setFp(false); T.setCam(yaw, 0.18, 6.4); T.setLook(yaw, 0.18);
    let spawned = 0;
    const Z = T.Z;
    if (Z && Z.spawnAt) {
      for (const [x, z] of [[tx + 4, tz - 2], [tx + 2, tz - 4], [tx + 6, tz + 1], [tx - 1, tz - 5]]) {
        if (Z.spawnAt(x, z, { mission: true, chase: true, force: true })) spawned++;
      }
    }
    return { spawned, npc: !!(C.sv && C.sv.c), fight: C.S.sv && C.S.sv.fight, stage: C.M.stages[C.S.st] && C.M.stages[C.S.st].id };
  }, mis);
}

const v = VIEWS[ONLY];
if (!v) { console.error('unknown ATQ_ONLY', ONLY); process.exit(2); }
const missions = ISLANDS.filter(m => WANT.includes(m.id));
if (!missions.length) { console.error('no missions', WANT); process.exit(2); }

const report = [];
let browser;
try {
  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=ServiceWorker', '--disable-dev-shm-usage'],
  });
  for (const mis of missions) {
    const ctx = await browser.newContext({ ...v, locale: 'en-US' });
    const page = await ctx.newPage();
    await page.setViewportSize(v.viewport);
    page.setDefaultTimeout(30000);
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    let row = { view: v.tag, mission: mis.id, qual: QUAL };
    try {
      console.log('boot', v.tag, mis.id, QUAL);
      const info = await boot(page, mis.id);
      const ready = await waitCoop(page);
      const started = await startGo(page);
      row.boot = { info, ready, started };
      console.log('booted', JSON.stringify(row.boot));
      const opened = await openTalk(page, mis);
      await hideShell(page);
      await page.waitForTimeout(400);
      const dlgPath = await shot(page, `${v.tag}-${mis.id}-dlg.png`);
      const dlgClose = await shot(page, `${v.tag}-${mis.id}-dlg-close.png`, '#mpDlg');
      const insp = await inspectDlg(page, `${v.tag}-${mis.id}-dlg`);
      row.talk = { opened, insp, files: { dlgPath, dlgClose } };
      console.log('talk', JSON.stringify({ opened, covered: insp.covered, inView: insp.inView, hits: insp.hits, who: insp.who, choices: insp.choices.map(c => c.id), vw: insp.vw, vh: insp.vh, mpdlg: insp.mpdlg }));

      const clicked = await page.evaluate((pick) => {
        const b = document.querySelector(`#mpDlg button[data-c="${pick}"]`);
        if (!b) return false;
        b.click();
        return true;
      }, mis.pick);
      await page.waitForTimeout(800);
      const after = await inspectDlg(page, `${v.tag}-${mis.id}-pick`);
      const pickPath = await shot(page, `${v.tag}-${mis.id}-pick.png`);
      row.choice = { clicked, pick: mis.pick, line: after.line, who: after.who, file: pickPath };
      console.log('choice', JSON.stringify({ clicked, pick: mis.pick, line: (after.line || '').slice(0, 80) }));

      const fight = await setupFight(page, mis);
      await page.waitForTimeout(1200);
      await hideShell(page);
      const fightPath = await shot(page, `${v.tag}-${mis.id}-fight.png`);
      row.fight = { ...fight, file: fightPath };
      console.log('fight', JSON.stringify(fight));
      row.ok = !!(opened && insp.dlgOn && insp.inView && !insp.covered && clicked && fight.npc);
    } catch (e) {
      row.ok = false;
      row.error = String(e);
      console.log('FAIL', v.tag, mis.id, String(e));
    }
    row.errs = errs.slice(0, 8);
    report.push(row);
    await ctx.close().catch(() => {});
  }
} finally {
  if (browser) await browser.close().catch(() => {});
}

const out = join(OUT, `report-${ONLY}-${WANT.join('_')}.json`);
writeFileSync(out, JSON.stringify(report, null, 2));
const allOk = report.length && report.every(r => r.ok);
console.log('SUMMARY', JSON.stringify({ allOk, n: report.length, fails: report.filter(r => !r.ok).map(r => r.mission + ':' + (r.error || 'soft')), out }));
process.exit(allOk ? 0 : 1);
