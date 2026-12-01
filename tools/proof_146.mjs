// v1.9.146 proofs: shop bags + Keem/character fit, dialogue vs HUD, compact Say wheel, minimap size unchanged.
// Local/test room only — never joins the real lobby.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'proofs', '146');
const URL = process.env.ATQ_URL || 'http://127.0.0.1:5176/';
mkdirSync(OUT, { recursive: true });

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];

const VIEWS = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
];

const HUD_IDS = ['mini', 'hudr2', 'tJump', 'tRoll', 'tReload', 'tAtk', 'tUse', 'tAim', 'wbar', 'btnView', 'btnPause', 'btnGren', 'tRun', 'tCrouch', 'stick', 'obj', 'hpTxt', 'ammoTxt'];
const ONLY = (process.env.PROOF_VIEW || '').split(',').map(s => s.trim()).filter(Boolean);
const SKIP_BAGS = process.env.PROOF_SKIP_BAGS === '1';
const LOCKED = ['stick', 'tRun', 'tCrouch', 'tJump', 'tRoll', 'tReload', 'tAtk', 'tUse', 'tAim', 'lbtns', 'tGas', 'tBrake'];

function hideShell(page) {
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

async function boot(page, { mission = 'harvest' } = {}) {
  await page.addInitScript(() => {
    try {
      const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
      s.qual = 'medium';
      localStorage.setItem('atq3.settings', JSON.stringify(s));
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
      localStorage.setItem('atq.town.tut', '1');
      const save = JSON.parse(localStorage.getItem('atq3_save') || 'null') || { v: 3, cash: 0, owned: ['fists'], items: [], outfits: ['classic'], cosmetics: [], up: {}, ammo: {}, mags: {} };
      save.v = 3; save.cash = 20000; save.bags = ['daypack']; save.bagTier = 'daypack'; save.bagStyle = 'backpack'; save.bagColor = 'olive';
      localStorage.setItem('atq3_save', JSON.stringify(save));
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
  const info = await page.evaluate(async (mission) => {
    document.getElementById('title')?.classList.add('hidden');
    const sv = window.__atq && window.__atq.save;
    if (sv) { sv.cash = 20000; sv.bags = ['daypack']; sv.bagTier = 'daypack'; sv.bagStyle = 'backpack'; sv.bagColor = 'olive'; }
    const look = { exclusive: 'skin.keem_story', name: 'Keem', base: 'mp_m1' };
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look, solo: true, local: true, room: 'proof146-' + Date.now(), mission, onExit: () => {} });
    const T = window.__mpTown;
    return { town: !!T, cap: T && T.bag && T.bag.cap, lookBag: !!(T && T.net && T.net.me && T.net.me.look && T.net.me.look.acc && T.net.me.look.acc.bag), isKeem: !!(T && T.me && T.me.av && T.me.av.isKeem) };
  }, mission);
  await hideShell(page);
  return info;
}

async function waitTown(page) {
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av));
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function waitCoop(page) {
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(() => !!(window.__mpTown && window.__coop && window.__coop.S && window.__coop.M));
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function setupDialogue(page) {
  await page.evaluate(() => {
    const C = window.__coop;
    const start = document.querySelector('#coopUI button[data-a="start"]');
    if (start) start.click();
    if (C && C.S && C.S.ph === 'brief') C.S.bt = 0;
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
      return !!(box && box.classList.contains('on') && box.querySelectorAll('button[data-c]').length >= 2);
    });
    if (on) break;
    await page.waitForTimeout(120);
  }
}

async function checkDlgOverlap(page) {
  return page.evaluate((ids) => {
    const box = document.getElementById('mpDlg');
    if (!box) return { ok: false, reason: 'no #mpDlg' };
    const br = box.getBoundingClientRect();
    const vis = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    };
    const hit = (el) => {
      if (!vis(el)) return false;
      const r = el.getBoundingClientRect();
      return r.left < br.right && r.right > br.left && r.top < br.bottom && r.bottom > br.top;
    };
    const hits = [];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (hit(el)) hits.push(id);
      if (id === 'hudr2' && el) for (const b of el.querySelectorAll('button, .rb')) if (hit(b)) hits.push('hudr2:' + ((b.textContent || '').trim() || b.id || 'btn'));
    }
    const chat = document.querySelector('#mpt .chatui');
    if (hit(chat)) hits.push('chatui');
    const line = (box.querySelector('.line') && box.querySelector('.line').innerText) || '';
    return {
      ok: hits.length === 0,
      hits,
      mpdlg: document.body.classList.contains('mpdlg'),
      box: { x: Math.round(br.x), y: Math.round(br.y), w: Math.round(br.width), h: Math.round(br.height) },
      line: line.slice(0, 220),
      hasHelp: /here to help/i.test(line),
      choices: box.querySelectorAll('button[data-c]').length,
      miniHidden: !vis(document.getElementById('mini')),
    };
  }, HUD_IDS);
}

function expectedMini(view) {
  // Match src/mp/town/ui.js — do NOT shrink. 92 default, 80 if height<=420, 72 if also width<=900.
  if (view.viewport.height <= 420 && view.viewport.width <= 900) return 72;
  if (view.viewport.height <= 420) return 80;
  return 92;
}

async function measureMini(page) {
  return page.evaluate(() => {
    const el = document.getElementById('mini');
    if (!el) return { ok: false, reason: 'no #mini' };
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return { w: Math.round(r.width), h: Math.round(r.height), vis: s.visibility, display: s.display, top: Math.round(r.top), right: Math.round(window.innerWidth - r.right) };
  });
}

async function checkWheelOverlap(page) {
  return page.evaluate((ids) => {
    const wheel = document.querySelector('#mpt .qcwheel.on, body > .qcwheel.on, .qcwheel.on');
    if (!wheel) return { ok: false, reason: 'no open wheel' };
    const br = wheel.getBoundingClientRect();
    const vis = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    };
    const hit = (el) => {
      if (!vis(el)) return false;
      const r = el.getBoundingClientRect();
      return r.left < br.right && r.right > br.left && r.top < br.bottom && r.bottom > br.top;
    };
    const hits = [];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (hit(el)) hits.push(id);
    }
    const slices = wheel.querySelectorAll('.qcslice').length;
    const labels = [...wheel.querySelectorAll('.qclab')].map(e => (e.textContent || '').trim());
    const isReply = wheel.classList.contains('reply');
    const grid = getComputedStyle(wheel).display === 'grid';
    return {
      ok: hits.length === 0,
      hits,
      slices,
      labels,
      isReply,
      isGrid: grid,
      box: { x: Math.round(br.x), y: Math.round(br.y), w: Math.round(br.width), h: Math.round(br.height) },
      round: Math.abs(br.width - br.height) < 2 && (parseFloat(getComputedStyle(wheel).borderTopLeftRadius) >= br.width * 0.45),
    };
  }, LOCKED);
}

async function poseBack(page, { side = false } = {}) {
  await hideShell(page);
  await page.evaluate((side) => {
    const T = window.__mpTown; if (!T) return;
    for (const id of ['hud', 'touch', 'drive', 'mini', 'obj', 'wp', 'wbar']) {
      const e = document.getElementById(id); if (e) e.style.display = 'none';
    }
    const chat = document.querySelector('#mpt .chatui'); if (chat) chat.style.display = 'none';
    const wheel = document.querySelector('.qcwheel'); if (wheel) wheel.classList.remove('on');
    try { T.setFp(false); } catch (e) {}
    const yaw = 0;
    try { if (T.me && T.me.av && T.me.av.root) T.me.av.root.rotation.y = yaw; T.me.ry = yaw; } catch (e) {}
    window.__proofCam = (cam, me) => {
      const root = me && me.av && me.av.root; if (!root || !cam) return;
      const p = root.position;
      const y = p.y + 1.15;
      const dist = side ? 1.35 : 1.2;
      const a = side ? yaw + 0.95 : yaw;
      cam.position.set(p.x - Math.sin(a) * dist, y, p.z - Math.cos(a) * dist);
      cam.lookAt(p.x, p.y + 1.05, p.z);
      cam.updateMatrixWorld(true);
    };
  }, side);
  await page.waitForTimeout(280);
}

async function wear(page, kind) {
  return page.evaluate(async (kind) => {
    const T = window.__mpTown;
    let look;
    if (kind === 'keem') look = { exclusive: 'skin.keem_story', name: 'Keem', base: 'mp_m1' };
    else {
      const K = await import('/src/mp/look.js');
      look = K.defaultLook((kind === 'girl' || kind === 'girlCurve') ? 'mp_f1' : 'mp_m1');
      look.name = (kind === 'girl' || kind === 'girlCurve') ? 'Girl' : 'Guy';
      if (kind === 'guyHeavy') { look.morph = Object.assign({}, look.morph, { muscle: 0.7, weight: 0.45, shoulders: 0.4, chest: 0.35 }); look.name = 'Guy heavy'; }
      if (kind === 'girlCurve') { look.morph = Object.assign({}, look.morph, { hips: 0.6, chest: 0.45, weight: 0.25 }); look.name = 'Girl curve'; }
    }
    await T.wearLook(look);
    if (T.applyShopBag) await T.applyShopBag();
    return { name: look.name, base: look.base, exclusive: look.exclusive || null, isKeem: !!(T.me && T.me.av && T.me.av.isKeem), tpl: !!(T.me && T.me.av && T.me.av.tpl) };
  }, kind);
}

async function restoreHud(page) {
  await page.evaluate(() => {
    window.__proofCam = null;
    for (const id of ['hud', 'touch', 'drive', 'mini', 'obj', 'wp', 'wbar']) {
      const e = document.getElementById(id); if (e) e.style.display = '';
    }
    const chat = document.querySelector('#mpt .chatui'); if (chat) chat.style.display = '';
  });
  await hideShell(page);
}

async function shot(page, name) {
  const path = join(OUT, name);
  await page.screenshot({ path, type: 'png' });
  return path;
}

const report = { boots: {}, dlg: {}, wheel: {}, mini: {}, keem: {}, chars: {}, shop: {}, errors: [] };
const VIEWS_RUN = ONLY.length ? VIEWS.filter(v => ONLY.includes(v.tag)) : VIEWS;
for (const v of VIEWS_RUN) {
  const browser = await chromium.launch({ executablePath: CHROME, args: ARGS });
  try {
    const ctx = await browser.newContext(v);
    const page = await ctx.newPage();
    page.on('pageerror', e => { report.errors.push(v.tag + ':' + String(e)); });
    const bootInfo = await boot(page);
    const ready = await waitTown(page);
    const coop = await waitCoop(page);
    report.boots[v.tag] = { ...bootInfo, ready, coop };
    if (!ready) throw new Error(v.tag + ' town did not boot');

    await hideShell(page);
    if (coop) {
      await setupDialogue(page);
      await hideShell(page);
      await page.waitForTimeout(200);
      const ov = await checkDlgOverlap(page);
      report.dlg[v.tag] = ov;
      await shot(page, `${v.tag}-dlg.png`);
      const boxOn = await page.evaluate(() => !!document.getElementById('mpDlg'));
      if (boxOn) await page.locator('#mpDlg').screenshot({ path: join(OUT, `${v.tag}-dlg-close.png`) }).catch(() => {});
      await page.evaluate(() => { try { window.__coop && window.__coop.dlg && window.__coop.dlg.hide(); } catch (e) {} });
    }

    // Minimap size (must match 145 / locked CSS — do not shrink)
    await restoreHud(page);
    const mini = await measureMini(page);
    const exp = expectedMini(v);
    mini.expected = exp;
    mini.ok = mini.w === exp && mini.h === exp;
    report.mini[v.tag] = mini;

    // Compact Say wheel
    await page.evaluate(() => {
      document.body.classList.remove('mpdlg');
      const chat = document.querySelector('#mpt .chatui');
      if (chat) { chat.style.display = ''; chat.style.visibility = 'visible'; }
      const btn = document.querySelector('.qcbtn');
      if (btn) { btn.style.display = ''; btn.style.visibility = 'visible'; }
      try { window.__qc && window.__qc.openSay(); } catch (e) {}
    });
    await page.waitForTimeout(200);
    const w1 = await checkWheelOverlap(page);
    report.wheel[v.tag] = { page1: w1 };
    await shot(page, `${v.tag}-say-wheel.png`);
    const wheelOn = await page.evaluate(() => !!document.querySelector('.qcwheel.on'));
    if (wheelOn) await page.locator('.qcwheel.on').screenshot({ path: join(OUT, `${v.tag}-say-wheel-close.png`) }).catch(() => {});

    await page.evaluate(() => { try { window.__qc && window.__qc.flip(1); } catch (e) {} });
    await page.waitForTimeout(160);
    const w2 = await checkWheelOverlap(page);
    report.wheel[v.tag].page2 = w2;
    await shot(page, `${v.tag}-say-wheel-p2.png`);
    if (await page.evaluate(() => !!document.querySelector('.qcwheel.on'))) {
      await page.locator('.qcwheel.on').screenshot({ path: join(OUT, `${v.tag}-say-wheel-p2-close.png`) }).catch(() => {});
    }

    await page.evaluate(() => { try { window.__qc && window.__qc.openReply('Tess', 'help'); } catch (e) {} });
    await page.waitForTimeout(160);
    const wr = await checkWheelOverlap(page);
    report.wheel[v.tag].reply = wr;
    await shot(page, `${v.tag}-say-reply.png`);
    if (await page.evaluate(() => !!document.querySelector('.qcwheel.on'))) {
      await page.locator('.qcwheel.on').screenshot({ path: join(OUT, `${v.tag}-say-reply-close.png`) }).catch(() => {});
    }
    await page.evaluate(() => { try { window.__qc && window.__qc.dispose && window.__qc.isOpen() && document.querySelector('.qcwheel') && window.__qc.openSay && (window.__qc.dispose, 0); document.querySelector('.qcwheel')?.classList.remove('on'); } catch (e) {} });
    await page.evaluate(() => { const w = document.querySelector('.qcwheel'); if (w) w.classList.remove('on'); const b = document.querySelector('.qcbtn'); if (b) b.classList.remove('on'); });

    if (v.tag === 'iphone' && !SKIP_BAGS) {
      await page.evaluate(async () => {
        window.__proofCam = null;
        const sv = window.__atq.save;
        sv.bags = ['daypack']; sv.bagTier = 'daypack'; sv.bagStyle = 'backpack'; sv.bagColor = 'olive';
        if (window.__mpTown.applyShopBag) await window.__mpTown.applyShopBag();
      });
      const styles = [['backpack', 'olive'], ['duffel', 'tan'], ['tactical', 'black'], ['hiking', 'navy']];
      for (const [st, col] of styles) {
        await page.evaluate(async ({ st, col }) => {
          const sv = window.__atq.save; sv.bagStyle = st; sv.bagColor = col;
          if (window.__mpTown.applyShopBag) await window.__mpTown.applyShopBag();
        }, { st, col });
        await poseBack(page, { side: false });
        await shot(page, `keem-${st}-back.png`);
        await poseBack(page, { side: true });
        await shot(page, `keem-${st}-side.png`);
      }
      await page.evaluate(async () => {
        const sv = window.__atq.save; sv.bagStyle = 'backpack'; sv.bagColor = 'maroon';
        if (window.__mpTown.applyShopBag) await window.__mpTown.applyShopBag();
      });
      await poseBack(page, { side: false });
      await shot(page, 'keem-backpack-maroon-back.png');
      report.keem.shot = true;

      const chars = ['guy', 'girl', 'guyHeavy', 'girlCurve'];
      for (const ch of chars) {
        const w = await wear(page, ch);
        report.chars[ch] = w;
        await poseBack(page, { side: false });
        await shot(page, `${ch}-backpack-back.png`);
        await poseBack(page, { side: true });
        await shot(page, `${ch}-backpack-side.png`);
      }
      await wear(page, 'keem');

      await restoreHud(page);
      await page.evaluate(() => {
        window.__atq.openTownShop(() => {});
        const tabs = [...document.querySelectorAll('#shopTabs button')];
        const gear = tabs.find(b => (b.textContent || '').trim() === 'Gear');
        if (gear) gear.click();
      });
      await page.waitForTimeout(350);
      await page.evaluate(() => {
        const L = document.getElementById('shopList');
        const n = [...(L ? L.querySelectorAll('b') : [])].find(e => e.textContent === 'Bags');
        if (n) n.scrollIntoView({ block: 'start' });
      });
      await page.waitForTimeout(200);
      await shot(page, 'iphone-shop-gear-bags.png');
      await page.evaluate(() => {
        const L = document.getElementById('shopList');
        const n = [...(L ? L.querySelectorAll('b') : [])].find(e => e.textContent === 'Style');
        if (n) n.scrollIntoView({ block: 'start' });
      });
      await page.waitForTimeout(200);
      await shot(page, 'iphone-shop-gear-styles.png');
      await page.evaluate(() => {
        const L = document.getElementById('shopList');
        const n = [...(L ? L.querySelectorAll('b') : [])].find(e => e.textContent === 'Colour');
        if (n) n.scrollIntoView({ block: 'start' });
      });
      await page.waitForTimeout(200);
      await shot(page, 'iphone-shop-gear-colors.png');
      report.shop.iphone = true;
    }

    await ctx.close();
  } finally {
    await browser.close();
  }
}

writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
const dlgFail = Object.entries(report.dlg).filter(([, r]) => !r.ok || !r.hasHelp || !r.miniHidden);
if (dlgFail.length) { console.error('DIALOGUE OVERLAP FAIL', dlgFail); process.exitCode = 2; }
const wheelFail = Object.entries(report.wheel).filter(([, r]) => {
  const parts = [r.page1, r.page2, r.reply];
  return parts.some(p => !p || !p.ok || p.isGrid || (p === r.page1 && (p.slices < 6 || p.box.w > 200)));
});
if (wheelFail.length) { console.error('WHEEL FAIL', wheelFail); process.exitCode = 2; }
const miniFail = Object.entries(report.mini).filter(([, r]) => !r.ok);
if (miniFail.length) { console.error('MINIMAP SIZE FAIL', miniFail); process.exitCode = 2; }
if (!ONLY.length && !report.keem.shot) process.exitCode = 2;
if (report.errors.length) { console.error('PAGE ERRORS', report.errors); process.exitCode = 2; }
