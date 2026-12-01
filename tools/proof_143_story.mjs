// Playwright proofs for v1.9.143: story mission NPC fight, dialogue choices, quick-chat wheel.
// Local/test room only — never joins the real lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'proofs', '143');
const URL = process.env.ATQ_URL || 'http://127.0.0.1:5173/';
mkdirSync(OUT, { recursive: true });

const VIEWS = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
];

function hideShell(page) {
  return page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate', 'gateAge', 'gateAgree', 'gateKids']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
    const hud = document.getElementById('hud'); if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
    document.body.classList.add('mptown'); document.body.classList.remove('cine', 'photo', 'atq-gating');
  });
}

async function boot(page) {
  await page.addInitScript(() => {
    try {
      const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
      s.qual = 'high'; s.voices = true; s.voiceVol = 1; s.qcVoice = 'female';
      localStorage.setItem('atq3.settings', JSON.stringify(s));
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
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
    await page.waitForTimeout(250);
  }
  const info = await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({
      look: L, solo: true, local: true,
      room: 'proof143-' + Date.now(),
      mission: 'harvest',
      onExit: () => {},
    });
    return { town: !!window.__mpTown, coop: !!window.__coop };
  });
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

async function shot(page, name, sel) {
  const path = join(OUT, name);
  if (sel) {
    const loc = page.locator(sel).first();
    const vis = await loc.isVisible().catch(() => false);
    if (vis) {
      try { await loc.screenshot({ path, timeout: 4000 }); return path; }
      catch (e) { /* fall through to page shot */ }
    }
  }
  await page.screenshot({ path, fullPage: false });
  return path;
}

async function setupDialogue(page) {
  await page.evaluate(() => {
    const C = window.__coop;
    const start = document.querySelector('#coopUI button[data-a="start"]');
    if (start) start.click();
    if (C.S && C.S.ph === 'brief') C.S.bt = 0;
  });
  for (let i = 0; i < 40; i++) {
    const ph = await page.evaluate(() => window.__coop && window.__coop.S && window.__coop.S.ph);
    if (ph === 'go') break;
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => {
    const C = window.__coop, T = window.__mpTown;
    document.body.classList.remove('coopcard');
    const st = C.M.stages.find(s => s.id === 'tess_meet');
    C.enter('tess_meet');
    const p = st.p;
    T.setPos(p[0], p[1] + 1.2);
    T.setFp(false);
    T.setCam(Math.PI, 0.12, 4.4);
    T.setLook(Math.PI, 0.1);
    C.S.talk = { id: st.id, open: 1, pick: null, by: '', reply: '', next: '', t: 0 };
    try { C.dlg.show(st, C.S.talk, { npcName: (C.M.npc && C.M.npc.name) || 'Tess' }); } catch (e) { console.warn('dlg.show', e); }
  });
  for (let i = 0; i < 30; i++) {
    const on = await page.evaluate(() => {
      const box = document.getElementById('mpDlg');
      if (!box) return false;
      return box.classList.contains('on') && box.querySelectorAll('button[data-c]').length >= 2;
    });
    if (on) break;
    await page.waitForTimeout(120);
  }
}

function hideToasts(page) {
  return page.evaluate(() => {
    const e = document.getElementById('toast');
    if (e) { e.classList.remove('on'); e.style.display = 'none'; e.textContent = ''; }
  });
}

async function setupFight(page) {
  // Barn occupies x 489-503, z 425-435. Stage the fight in the open yard just south of it,
  // close enough that Tess and the zombies fill the frame.
  const info = await page.evaluate(() => {
    const C = window.__coop, T = window.__mpTown;
    document.body.classList.remove('coopcard');
    try { C.dlg && C.dlg.hide && C.dlg.hide(); } catch (e) {}
    const e = document.getElementById('toast');
    if (e) { e.classList.remove('on'); e.style.display = 'none'; e.textContent = ''; }
    C.enter('yard_clear');
    const tx = 488, tz = 444;
    if (C.S.sv) { C.S.sv.st = 'follow'; C.S.sv.fight = 1; C.S.sv.x = tx; C.S.sv.z = tz; C.S.sv.hp = 100; }
    if (C.sv) {
      C.sv.x = tx; C.sv.z = tz;
      if (C.sv.c && C.sv.c.root) C.sv.c.root.position.set(tx, 0, tz);
    }
    const px = 484, pz = 452.5;
    const yaw = Math.atan2(tx - px, tz - pz);
    if (C.S.sv) C.S.sv.ry = yaw + Math.PI;
    if (C.sv) C.sv.ry = yaw + Math.PI;
    T.setPos(px, pz);
    T.setFp(false);
    T.setCam(yaw, 0.18, 6.4);
    T.setLook(yaw, 0.18);
    const Z = T.Z;
    const spots = [[490, 442], [486, 441.5], [492, 443], [489, 440.8]];
    let spawned = 0;
    if (Z && Z.spawnAt) {
      for (const [x, z] of spots) {
        const zed = Z.spawnAt(x, z, { mission: true, chase: true, force: true });
        if (zed) spawned++;
      }
    }
    return { yaw, spawned, tess: !!(C.sv && C.sv.c), zAlive: Z && Z.stats ? Z.stats().alive : (Z && Z.zombies ? Z.zombies.filter(z => z && !z.dead).length : 0) };
  });
  console.log('fight setup', info);
  await page.waitForTimeout(1200);
  // Re-pin Tess if the follow tick wandered, and frame the camera on her + a zombie.
  await page.evaluate(() => {
    const C = window.__coop, T = window.__mpTown;
    const tx = 488, tz = 444;
    if (C.S && C.S.sv) { C.S.sv.x = tx; C.S.sv.z = tz; C.S.sv.fight = 1; C.S.sv.st = 'follow'; }
    if (C.sv) {
      C.sv.x = tx; C.sv.z = tz;
      if (C.sv.c && C.sv.c.root) C.sv.c.root.position.set(tx, 0, tz);
    }
    const px = 484, pz = 452.5;
    const yaw = Math.atan2(tx - px, tz - pz);
    T.setPos(px, pz);
    T.setFp(false);
    T.setCam(yaw, 0.18, 6.4);
    T.setLook(yaw, 0.18);
  });
  await page.waitForTimeout(700);
}

async function setupWheel(page) {
  await page.evaluate(() => {
    const C = window.__coop;
    try { C.dlg && C.dlg.hide && C.dlg.hide(); } catch (e) {}
    document.body.classList.remove('coopcard');
    const chat = document.querySelector('#mpt .chatui');
    if (chat) { chat.style.visibility = 'visible'; chat.style.pointerEvents = 'auto'; chat.style.display = ''; }
  });
  const btn = page.locator('#mpt .chatui .qcbtn');
  await btn.click({ force: true });
  for (let i = 0; i < 20; i++) {
    const on = await page.evaluate(() => document.querySelector('#mpt .qcwheel.on'));
    if (on) break;
    await page.waitForTimeout(150);
  }
}


function visBox(el) {
  if (!el) return null;
  const s = getComputedStyle(el);
  if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), l: r.left, t: r.top, r: r.right, b: r.bottom };
}

async function miniOverlap(page, tag) {
  return page.evaluate((tag) => {
    const mini = document.getElementById('mini');
    const mr = mini && mini.getBoundingClientRect();
    if (!mr || mr.width < 2) return { tag, ok: false, reason: 'no mini', hits: [] };
    const vis = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    };
    const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    const sels = [
      '#tUse', '#tJump', '#tRoll', '#tAtk', '#tReload', '#tAim',
      '#btnView', '#btnPause', '#btnGren', '#btnSwap',
      '#hudr2 button',
      '#drive .dbtn', '#drive .gas',
      '#mpt .chatui .qcbtn', '#mpt .chatform input',
    ];
    const hits = [];
    for (const sel of sels) {
      for (const el of document.querySelectorAll(sel)) {
        if (!vis(el)) continue;
        const r = el.getBoundingClientRect();
        if (overlap(mr, r)) {
          hits.push({
            sel: el.id ? '#' + el.id : sel,
            text: (el.textContent || '').trim().slice(0, 24),
            btn: { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
          });
        }
      }
    }
    const obj = document.getElementById('obj');
    let objHit = false;
    if (obj && vis(obj)) objHit = overlap(mr, obj.getBoundingClientRect());
    return {
      tag,
      ok: hits.length === 0,
      hits,
      objHit,
      driving: document.body.classList.contains('driving'),
      mini: { x: +mr.x.toFixed(1), y: +mr.y.toFixed(1), w: +mr.width.toFixed(1), h: +mr.height.toFixed(1) },
    };
  }, tag);
}

async function setupDrive(page) {
  const info = await page.evaluate(() => {
    const T = window.__mpTown;
    const list = (T.cars && (typeof T.cars === 'function' ? T.cars() : T.cars)) || [];
    const me = T.me || {};
    let best = null, bd = 1e9;
    for (const c of list) {
      if (!c || c.driver) continue;
      const d = Math.hypot((c.x || 0) - (me.x || 0), (c.z || 0) - (me.z || 0));
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) return { ok: false, reason: 'no car', n: list.length };
    // hop in without walking into the barn wall
    try { T.enter(best); } catch (e) { return { ok: false, reason: String(e) }; }
    return { ok: true, kind: best.kind || best.name || 'car', d: Math.round(bd), driving: document.body.classList.contains('driving') };
  });
  await page.waitForTimeout(800);
  const on = await page.evaluate(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.drv));
  return { ...info, on };
}


async function inspect(page, tag) {
  return page.evaluate((tag) => {
    const box = document.getElementById('mpDlg');
    const wheel = document.querySelector('#mpt .qcwheel');
    const btn = document.querySelector('#mpt .chatui .qcbtn');
    const C = window.__coop, T = window.__mpTown;
    const zs = (T && T.Z && (T.Z.list ? T.Z.list() : T.Z.zombies)) || [];
    // Z may not be on api — try coop spawn count via S
    let zed = 0, fight = 0, tess = null;
    try {
      const Z = C && window.__mpTown && (window.__mpTown.zedSync && window.__mpTown.zedSync());
    } catch (e) {}
    try {
      const sv = C && C.sv;
      tess = sv ? { name: (C.M && C.M.npc && C.M.npc.name) || 'Tess', fight: !!(C.S && C.S.sv && C.S.sv.fight), x: C.S.sv.x, z: C.S.sv.z } : null;
    } catch (e) {}
    const choices = box ? Array.from(box.querySelectorAll('button')).map(b => (b.textContent || '').trim()) : [];
    const lines = wheel ? Array.from(wheel.querySelectorAll('button')).map(b => (b.textContent || '').trim()) : [];
    const touch = document.getElementById('touch');
    return {
      tag,
      ver: window.ATQ_VER || document.getElementById('foot')?.textContent,
      dlgOn: !!(box && getComputedStyle(box).display !== 'none' && (box.offsetHeight > 20)),
      dlgText: box ? (box.innerText || '').slice(0, 400) : '',
      choices,
      wheelOn: !!(wheel && wheel.classList.contains('on')),
      qcBtn: btn ? btn.textContent : null,
      lines,
      tess,
      st: C && C.S && C.S.st,
      ph: C && C.S && C.S.ph,
      mission: C && C.M && C.M.id,
      lobby: !!document.getElementById('btnLobby'),
    };
  }, tag);
}

const report = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--autoplay-policy=no-user-gesture-required','--disable-features=ServiceWorker'] });
try {
  for (const v of VIEWS) {
    const ctx = await browser.newContext({
      viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor,
      isMobile: v.isMobile, hasTouch: v.hasTouch,
      userAgent: v.userAgent, serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(180000);
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    const info = await boot(page);
    const ready = await waitCoop(page);
    console.log(v.tag, 'boot', info, 'coop', ready);

    await setupDialogue(page);
    await hideToasts(page);
    await page.waitForTimeout(200);
    const dlgPath = await shot(page, `${v.tag}-dlg.png`);
    const dlgClose = await shot(page, `${v.tag}-dlg-close.png`, '#mpDlg');
    const dlgInfo = await inspect(page, v.tag + '-dlg');

    await setupFight(page);
    await hideToasts(page);
    const fightPath = await shot(page, `${v.tag}-fight.png`);
    const footMini = await miniOverlap(page, v.tag + '-foot');
    console.log('mini foot', JSON.stringify(footMini));

    const driveInfo = await setupDrive(page);
    await hideToasts(page);
    const drivePath = await shot(page, `${v.tag}-drive-mini.png`);
    const driveMini = await miniOverlap(page, v.tag + '-drive');
    console.log('mini drive', JSON.stringify({ driveInfo, driveMini }));
    // leave the car so the on-foot Say wheel is unobstructed
    await page.evaluate(() => { try { window.__mpTown && window.__mpTown.exitCar && window.__mpTown.exitCar(); } catch (e) {} document.body.classList.remove('driving'); });
    await page.waitForTimeout(300);

    await setupWheel(page);
    const qcPath = await shot(page, `${v.tag}-qc.png`);
    const qcClose = await shot(page, `${v.tag}-qc-close.png`, '#mpt .qcwheel');
    const qcInfo = await inspect(page, v.tag + '-qc');

    const row = { view: v.tag, boot: info, ready, dlg: dlgInfo, qc: qcInfo, footMini, driveMini, driveInfo, errs: errs.slice(0, 8), files: { dlgPath, dlgClose, fightPath, drivePath, qcPath, qcClose } };
    report.push(row);
    console.log(JSON.stringify({ view: v.tag, dlgOn: dlgInfo.dlgOn, choices: dlgInfo.choices, wheelOn: qcInfo.wheelOn, lines: qcInfo.lines.length, ph: dlgInfo.ph, footMiniOk: footMini && footMini.ok, driveMiniOk: driveMini && driveMini.ok, errs: errs.length }, null, 0));
    await ctx.close();
  }
} finally {
  await browser.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log('wrote', join(OUT, 'report.json'));
