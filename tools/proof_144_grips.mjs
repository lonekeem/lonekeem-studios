// Official v1.9.144 third-person hold proofs.
// Usage:
//   ATQ_URL=http://127.0.0.1:5285/ ATQ_OUT=/workspace/atq-grips-proof/v144 node tools/proof_144_grips.mjs
// Optional: ATQ_BEFORE=http://127.0.0.1:5173/ also captures a chainsaw before/after on the same framing.
// Local/test only — never joins the real lobby.
import { chromium, devices } from 'playwright';
import { execFileSync } from 'child_process';
import fs from 'fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = process.env.ATQ_OUT || '/workspace/atq-grips-proof/v144';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:5285/';
const BEFORE = process.env.ATQ_BEFORE || '';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(join(OUT, 'crops'), { recursive: true });

const VIEWS = [
  { tag: 'iphone', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  { tag: 'wide471', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
];

const WPNS = ['chainsaw', 'bat', 'machete', 'pistol', 'rifle', 'shotgun', 'grenade'];
const TAGS = ['idle', 'walk', 'attack'];
const GUNS = new Set(['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper', 'saw', 'lever', 'auto12', 'handcannon', 'harpoon', 'minigun', 'crossbow', 'flamer', 'launcher']);

const chromeArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];

function attackClip(id) { return GUNS.has(id) ? 'Pistol_Shoot' : 'Sword_Attack'; }

async function bootStory(page, url) {
  await page.addInitScript(() => {
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'medium', gore: true, fp: false, voices: false, music: 0, sfxVol: 0 }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
  });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'step=0&god&noprologue=1', { waitUntil: 'domcontentloaded', timeout: 120000 });
  for (let i = 0; i < 90; i++) {
    const ok = await page.evaluate(() => !!(window.__atq && window.__atq.game && window.__atq.game.running)).catch(() => false);
    if (ok) break;
    if (i === 89) throw new Error('story boot failed: ' + errs.slice(0, 6).join(' | '));
    await page.waitForTimeout(1000);
  }
  await page.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate', 'touch', 'hud', 'dlg', 'prompt', 'wp', 'obj']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; }
  });
  return errs;
}

async function poseStory(page, { who, wpn, tag, atk }) {
  return page.evaluate(async ({ who, wpn, tag, atk }) => {
    const g = window.__atq.game;
    g.god = true; g.paused = true; g.cut = null; g.cam.fp = false; g.dlgQ = []; g.dlgCur = null;
    if (g.zombies) g.zombies.forEach(z => { if (z.root) z.root.position.set(900, 0, 900); });
    let P = g.player;
    const hideOthers = (keep) => {
      if (g.player && g.player.root) g.player.root.visible = keep === g.player;
      if (g.npcs) for (const k in g.npcs) { const n = g.npcs[k]; if (n && n.root) n.root.visible = n === keep; }
    };
    if (who === 'nia' || who === 'dad') {
      const key = 'proof_' + who;
      if (g.npcs && g.npcs[key]) P = g.npcs[key];
      else {
        const look = who === 'nia' ? 'nia' : 'marcus';
        const sc = who === 'nia' ? 0.62 : 0.98;
        P = g.npc(key, look, 16, 42.6, 0, 'Idle_Loop', sc);
      }
      hideOthers(P);
      P.root.visible = true;
      try {
        const { mountHeld } = await import('/src/game/hands.js');
        const { weaponMesh } = await import('/src/game/chars.js');
        if (P._proofHold && P._proofHold.parent) P._proofHold.parent.remove(P._proofHold);
        const mesh = (wpn && wpn !== 'fists') ? (weaponMesh(wpn) || (window.__atqBuildWeapon && window.__atqBuildWeapon(wpn))) : null;
        if (mesh) {
          const wrap = g.hand ? g.hand.clone(false) : P.root.clone(false);
          wrap.clear(); wrap.add(mesh);
          mountHeld(P, wrap, wpn);
          P._proofHold = wrap;
        }
      } catch (e) { return { err: 'npc mount ' + e }; }
    } else {
      hideOthers(g.player);
      const S = g.save;
      if (wpn === 'grenade') {
        try {
          const { mountHeld } = await import('/src/game/hands.js');
          const { weaponMesh } = await import('/src/game/chars.js');
          const mesh = weaponMesh('grenade') || (window.__atqBuildWeapon && window.__atqBuildWeapon('grenade'));
          if (!mesh || !g.hand) return { err: 'grenade mesh' };
          g.hand.clear(); g.hand.add(mesh);
          mountHeld(g.player, g.hand, 'grenade');
        } catch (e) { return { err: 'grenade ' + e }; }
      } else if (S) {
        if (!S.owned.includes(wpn)) S.owned.push(wpn);
        try { g.equip(wpn, true); } catch (e) { return { err: 'equip ' + e }; }
      }
      P = g.player;
    }
    P.root.position.set(16, 0, 42.6); P.root.rotation.y = 0.35;
    const dt = 1 / 60;
    if (tag === 'walk') {
      P.play('Walk_Loop', { force: true, fade: 0 });
      for (let i = 0; i < 24; i++) {
        if (P.locomote) P.locomote(1.2, 1, dt, 6.4, 1.2);
        P.mixer.update(dt);
        if (P.syncSkin) P.syncSkin();
      }
    } else if (tag === 'attack') {
      const nm = atk || 'Sword_Attack';
      P.play(nm, { force: true, fade: 0, once: true });
      const a = P.actions[nm] || P.cur;
      if (a && a.getClip) a.time = a.getClip().duration * 0.34;
      P.mixer.update(0);
      if (P.syncSkin) P.syncSkin();
    } else {
      const idle = (window.__atqHoldIdleClip && window.__atqHoldIdleClip(wpn)) || 'Idle_Loop';
      P.play((idle && P.act(idle)) ? idle : 'Idle_Loop', { force: true, fade: 0 });
      for (let i = 0; i < 20; i++) { P.mixer.update(dt); if (P.syncSkin) P.syncSkin(); }
    }
    P.root.updateMatrixWorld(true);
    const arms = window.__atqArms ? {
      tpose: !!window.__atqArms.isTPoseArms(P),
      L: +window.__atqArms.armAbduction(P, 'L').toFixed(3),
      R: +window.__atqArms.armAbduction(P, 'R').toFixed(3),
    } : null;
    const chest = P.root.position.clone(); chest.y = (who === 'nia' ? 0.95 : 1.15);
    const V = chest.constructor;
    const cam = new V(chest.x + 1.35, chest.y + 0.4, chest.z + 1.15);
    const look = new V(chest.x, chest.y, chest.z);
    g.cut = { anim: tag, cam, look, flash: true, fov: 40, snap: true, noFace: true };
    g.camera.fov = 40; g.camera.updateProjectionMatrix();
    g.camera.position.copy(cam); g.camera.lookAt(look);
    if (!g.__hl) { g.__hl = new g.faceL.constructor('#fff4e0', 4.2, 10, 1.2); g.scene.add(g.__hl); }
    g.__hl.position.copy(cam);
    if (g.render) g.render(dt);
    return { holdId: P._holdId, kind: P._hold && P._hold.kind, curName: P.curName, holdPosed: !!P._holdPosed, arms };
  }, { who, wpn, tag, atk });
}

function cropTorso(src, dest) {
  const py = `
from PIL import Image
im=Image.open("${src}").convert("RGB")
w,h=im.size
# character is slightly right of center in these 3/4 frames
x0=int(w*0.22); y0=int(h*0.08); x1=int(w*0.82); y1=int(h*0.98)
im.crop((x0,y0,x1,y1)).save("${dest}")
`;
  execFileSync('python3', ['-c', py]);
}

function sheet(files, out, cols = 3, scale = 0.55) {
  if (!files.length) return;
  const py = `
from PIL import Image, ImageDraw
files=${JSON.stringify(files)}
out="${out}"; cols=${cols}; sc=${scale}
ims=[Image.open(f).convert("RGB") for f in files]
w,h=ims[0].size; w2,h2=int(w*sc),int(h*sc)
rows=(len(ims)+cols-1)//cols
S=Image.new("RGB",(cols*w2,rows*h2),(12,12,12)); d=ImageDraw.Draw(S)
for i,im in enumerate(ims):
    S.paste(im.resize((w2,h2),Image.LANCZOS),((i%cols)*w2,(i//cols)*h2))
    d.text(((i%cols)*w2+8,(i//cols)*h2+6), files[i].rsplit("/",1)[-1].replace(".png",""), fill=(255,255,255))
S.save(out)
`;
  execFileSync('python3', ['-c', py]);
}

async function withBrowser(view, fn) {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: chromeArgs });
  const ctx = await b.newContext({ ...view, locale: 'en-US' });
  const page = await ctx.newPage();
  try { return await fn(page); } finally { await b.close(); }
}

const stats = [];
const errsAll = [];

// ---- Before (live 1.9.143) chainsaw on iPhone, if a before URL is given ----
if (BEFORE) {
  await withBrowser(VIEWS[0], async (page) => {
    const errs = await bootStory(page, BEFORE);
    errsAll.push(...errs.map(e => 'before:' + e));
    for (const tag of ['idle', 'walk', 'attack']) {
      const info = await poseStory(page, { who: 'keem', wpn: 'chainsaw', tag, atk: 'Sword_Attack' });
      const name = `before-keem-chainsaw-${tag}`;
      const path = join(OUT, name + '.png');
      await page.waitForTimeout(80);
      await page.screenshot({ path, timeout: 120000 });
      cropTorso(path, join(OUT, 'crops', name + '.png'));
      stats.push({ name, ...info });
      console.log(name, JSON.stringify(info));
    }
  });
}

// ---- After: Keem + Nia + Dad, all weapon types, iPhone framing ----
await withBrowser(VIEWS[0], async (page) => {
  const errs = await bootStory(page, URL);
  errsAll.push(...errs.map(e => 'story:' + e));
  for (const who of ['keem', 'nia', 'dad']) {
    for (const wpn of WPNS) {
      for (const tag of TAGS) {
        const info = await poseStory(page, { who, wpn, tag, atk: attackClip(wpn) });
        const name = `${who}-${wpn}-${tag}`;
        const path = join(OUT, name + '.png');
        await page.waitForTimeout(60);
        await page.screenshot({ path, timeout: 120000 });
        cropTorso(path, join(OUT, 'crops', name + '.png'));
        stats.push({ name, ...info });
        console.log(name, JSON.stringify(info));
      }
    }
  }
});

// after/before side-by-side for chainsaw idle
try {
  const before = join(OUT, 'before-keem-chainsaw-idle.png');
  const after = join(OUT, 'keem-chainsaw-idle.png');
  if (fs.existsSync(before) && fs.existsSync(after)) {
    execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw, ImageFont
a=Image.open("${before}").convert("RGB")
b=Image.open("${after}").convert("RGB")
h=min(a.size[1], b.size[1]); wa=int(a.size[0]*h/a.size[1]); wb=int(b.size[0]*h/b.size[1])
a=a.resize((wa,h)); b=b.resize((wb,h))
S=Image.new("RGB",(wa+wb,h+36),(0,0,0)); d=ImageDraw.Draw(S)
S.paste(a,(0,36)); S.paste(b,(wa,36))
d.text((12,8),"BEFORE v1.9.143",fill=(255,220,180))
d.text((wa+12,8),"AFTER v1.9.144",fill=(180,255,200))
S.save("${join(OUT, 'before-after-chainsaw-idle.png')}")
`]);
    console.log('wrote before-after-chainsaw-idle.png');
  }
} catch (e) { console.warn('sheet before/after', e.message); }

// contact sheets
const keemFiles = WPNS.flatMap(w => TAGS.map(t => join(OUT, `keem-${w}-${t}.png`))).filter(f => fs.existsSync(f));
if (keemFiles.length) sheet(keemFiles, join(OUT, 'sheet-keem.jpg'), 3, 0.42);
const cropFiles = fs.readdirSync(join(OUT, 'crops')).filter(f => f.startsWith('keem-') || f.startsWith('nia-') || f.startsWith('dad-')).map(f => join(OUT, 'crops', f));
if (cropFiles.length) sheet(cropFiles, join(OUT, 'sheet-crops.jpg'), 3, 0.5);

// ---- MP town: minimap overlap on 3 viewports + Keem chainsaw in town ----
const miniResults = [];
for (const view of VIEWS) {
  await withBrowser(view, async (page) => {
    await page.addInitScript(() => {
      localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'medium', gore: true, fp: false, voices: false, music: 0, sfxVol: 0 }));
      localStorage.setItem('atq_prologue_seen', '1');
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
    });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e.message || e)));
    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
    for (let i = 0; i < 40; i++) {
      await page.evaluate(() => {
        document.getElementById('gateSkip')?.click();
        const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
        for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      }).catch(() => {});
      const title = await page.evaluate(() => {
        const t = document.getElementById('title');
        return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
      }).catch(() => false);
      if (title) break;
      await page.waitForTimeout(250);
    }
    const info = await page.evaluate(async () => {
      document.getElementById('title')?.classList.add('hidden');
      const Kc = await import('/src/mp/keemCustom.js');
      const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
      const tw = await import('/src/mp/town/town.js');
      await tw.enterTown({ look: L, solo: true, local: true, room: 'proof144-' + Date.now(), onExit: () => {} });
      return { town: !!window.__mpTown };
    });
    await page.evaluate(() => {
      for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate']) {
        const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
      }
      const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
      const hud = document.getElementById('hud'); if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
      const touch = document.getElementById('touch'); if (touch) { touch.classList.remove('hidden'); touch.style.display = ''; }
      document.body.classList.add('mptown'); document.body.classList.remove('cine', 'photo', 'atq-gating');
    });
    for (let i = 0; i < 40; i++) {
      const ok = await page.evaluate(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av));
      if (ok) break;
      await page.waitForTimeout(250);
    }
    // give chainsaw and equip
    await page.evaluate(() => {
      const T = window.__mpTown;
      try {
        const { ensureWeaponItem } = window; // may not exist
      } catch (e) {}
      try {
        if (T.bag) {
          T.bag.add && T.bag.add('chainsaw', 1);
          if (T.bag.give) T.bag.give('chainsaw', 1);
          T.bag.pref = 'chainsaw';
          T.equipWeapon && T.equipWeapon('chainsaw');
        }
        const me = T.me; if (me && me.av && me.av.root) {
          me.av.root.rotation.y = 0.4;
          window.__atqPhoto = { dist: 1.8, y: 1.5, lookY: 1.15, fov: 42, yaw: me.ry + 0.9 };
        }
      } catch (e) { console.warn('equip', e); }
    });
    await page.waitForTimeout(800);
    const shot = join(OUT, `mp-${view.tag}-chainsaw.png`);
    await page.screenshot({ path: shot, timeout: 120000 });
    const ov = await page.evaluate((tag) => {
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
        '#mpt .chatui', '#mpt .chatui .qcbtn', '#mpt .chatform input', '#mpt .chatui input',
      ];
      const hits = [];
      for (const sel of sels) {
        for (const el of document.querySelectorAll(sel)) {
          if (!vis(el)) continue;
          const r = el.getBoundingClientRect();
          if (overlap(mr, r)) hits.push({ sel: el.id ? '#' + el.id : sel, text: (el.textContent || '').trim().slice(0, 24) });
        }
      }
      return { tag, ok: hits.length === 0, hits, mini: { x: +mr.x.toFixed(1), y: +mr.y.toFixed(1), w: +mr.width.toFixed(1), h: +mr.height.toFixed(1) }, errs: 0 };
    }, view.tag);
    ov.pageErrors = errs.slice(0, 8);
    miniResults.push(ov);
    console.log('mini', JSON.stringify(ov));
  });
}

fs.writeFileSync(join(OUT, 'stats.json'), JSON.stringify({ stats, miniResults, errs: errsAll.slice(0, 40) }, null, 2));
const tpose = stats.filter(s => s.arms && s.arms.tpose);
console.log('T-POSE count', tpose.length, tpose.map(s => s.name));
console.log('mini all ok', miniResults.every(m => m.ok), miniResults.map(m => [m.tag, m.ok, m.hits]));
console.log('errors', errsAll.slice(0, 12));
