// Real MP town boot (local solo only; Supabase blocked). Proofs the Dance/Emote
// wheel and mid-move dances from the follow camera on iPhone / Pixel 7 / 1024x471.
// One viewport at a time. Never joins the real lobby.
import { chromium, devices } from 'playwright';
import fs from 'fs';
import { execFileSync } from 'child_process';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4508/?noprologue=1';
const OUT = process.env.OUT || '/workspace/atq-fn-dances/proofs/dance';
const QUAL = process.env.ATQ_QUAL || 'low';
const ONLY = process.env.PROOF_VIEW || '';
const DSF = Math.max(1, +(process.env.ATQ_DSF || 1));
const PAGE_FROM = Math.max(0, +(process.env.ATQ_PAGE_FROM || 0));
const PAGE_TO = process.env.ATQ_PAGE_TO === undefined || process.env.ATQ_PAGE_TO === '' ? Infinity : +process.env.ATQ_PAGE_TO;
const SKIP_PAGES = process.env.ATQ_SKIP_PAGES === '1';

const VIEWS = [
  { name: 'iphone', width: 852, height: 393, dsf: DSF, ua: devices['iPhone 14'].userAgent },
  { name: 'pixel7', width: 915, height: 412, dsf: DSF, ua: devices['Pixel 7'].userAgent },
  { name: 'wide471', width: 1024, height: 471, dsf: Math.min(DSF, 1), ua: devices['Pixel 7'].userAgent },
].filter(v => !ONLY || v.name === ONLY);

fs.mkdirSync(OUT, { recursive: true });

const HUD_SELS = [
  '#mpt .chatui', '#mpt .chatui .qcbtn', '#mpt .chatlog', '#mpt .chatform',
  '#mpt .stick', '#mpt .btns', '#mpt .infbar',
  '#mpt .top', '#mpt .bars', '#mpt .mini', '#mini',
  '#hpTxt', '#ammoTxt', '#obj', '#hudTop',
  '#stick', '#stickBase', '#tRun', '#tCrouch', '#tJump', '#tRoll',
  '#tReload', '#tAtk', '#tUse', '#tAim', '#lbtns', '#tGas', '#tBrake',
  '#tHorn', '#hudr2', '#wbar',
];

function blackish(path) {
  try {
    const script = [
      'from PIL import Image',
      'import warnings',
      'warnings.filterwarnings("ignore")',
      'im=Image.open(' + JSON.stringify(path) + ').convert("RGB")',
      'px=list(im.getdata())',
      'n=len(px)',
      'dark=sum(1 for r,g,b in px if r+g+b < 40)',
      'mean=sum(r+g+b for r,g,b in px)/(n*3)',
      'print("%.3f %.1f" % (dark/n, mean))',
    ].join('\n');
    const out = execFileSync('python3', ['-c', script], { encoding: 'utf8' }).trim().split();
    const darkFrac = +out[0], mean = +out[1];
    return { darkFrac, mean, black: darkFrac > 0.82 && mean < 18 };
  } catch (e) {
    return { darkFrac: -1, mean: -1, black: false, err: String(e).slice(0, 200) };
  }
}

function cropClose(src, dest, box, view, pad = 28) {
  if (!box) return;
  const script = [
    'from PIL import Image',
    'im=Image.open(' + JSON.stringify(src) + ')',
    'w,h=im.size',
    'sx,sy=' + view.width + ',' + view.height,
    'scale=w/sx',
    'r=' + JSON.stringify(box),
    'pad=' + pad,
    "l=max(0,int((r['left']-pad)*scale)); t=max(0,int((r['top']-pad)*scale))",
    "ri=min(w,int((r['right']+pad)*scale)); b=min(h,int((r['bottom']+pad)*scale))",
    'if ri<=l or b<=t: raise SystemExit("empty crop")',
    'im.crop((l,t,ri,b)).save(' + JSON.stringify(dest) + ')',
  ].join('\n');
  execFileSync('python3', ['-c', script]);
}

async function toTitle(p) {
  for (let i = 0; i < 40; i++) {
    const ready = await p.evaluate(() => {
      const skip = document.getElementById('gateSkip');
      if (skip && skip.offsetParent) { skip.click(); return 'skip'; }
      const t = document.getElementById('title');
      if (t && !t.classList.contains('hidden')) return 'title';
      const w = document.getElementById('btnWarn');
      if (w && w.offsetParent) { w.click(); return 'warn'; }
      return '';
    });
    if (ready === 'title') break;
    await p.waitForTimeout(250);
  }
  await p.waitForSelector('#title:not(.hidden)', { timeout: 90000 });
  await p.waitForTimeout(200);
}

async function enterTown(p, name, room) {
  await p.evaluate(async ({ name, room }) => {
    try { const regs = await navigator.serviceWorker.getRegistrations(); for (const r of regs) await r.unregister(); } catch (e) {}
    const Kc = await import('/src/mp/keemCustom.js');
    const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = name || 'Keem'; Kc.saveKeemCustom(L);
    const tw = await import('/src/mp/town/town.js');
    document.querySelector('#title') && document.querySelector('#title').classList.add('hidden');
    window.__exited = 0;
    await tw.enterTown({
      look: L,
      solo: true,
      local: true,
      room,
      onExit: () => { window.__exited = 1; },
    });
    return !!window.__mpTown;
  }, { name, room });
  await p.waitForFunction(() => !!window.__mpTown, null, { timeout: 240000 });
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    for (const id of ['title', 'warning', 'pages', 'load', 'loading', 'ident', 'logo', 'gate', 'gateAge', 'gateAgree', 'gateKids', 'studio']) {
      const e = document.getElementById(id); if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
    }
    const stage = document.getElementById('stage'); if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; }
    const hud = document.getElementById('hud'); if (hud) { hud.classList.remove('hidden'); hud.style.display = ''; }
    const touch = document.getElementById('touch'); if (touch) { touch.classList.remove('hidden'); touch.style.display = ''; }
    document.body.classList.add('mptown'); document.body.classList.remove('cine', 'photo', 'atq-gating');
    const T = window.__mpTown;
    try { T.ACT && T.ACT.TUT && T.ACT.TUT.skip && T.ACT.TUT.skip(); } catch (e) {}
    try { T.setWeather && T.setWeather('clear', true); } catch (e) {}
    try { T.setDay && T.setDay(0.42); } catch (e) {}
    const toast = document.getElementById('toast');
    if (toast) { toast.classList.remove('on'); toast.style.display = 'none'; toast.textContent = ''; }
    try {
      const me = T.me;
      if (me) T.setCam && T.setCam((me.ry || 0) + 0.55, 0.28, 3.6);
    } catch (e) {}
  });
  await p.evaluate(() => new Promise(r => {
    let k = 0;
    const f = () => { if (++k >= 24) r(); else requestAnimationFrame(f); };
    requestAnimationFrame(f);
    setTimeout(r, 4000);
  }));
}

function measureFn(hudSels) {
  const vis = (sel) => {
    const nodes = [...document.querySelectorAll(sel)];
    const out = [];
    for (const n of nodes) {
      const r = n.getBoundingClientRect();
      const cs = getComputedStyle(n);
      if (r.width < 2 || r.height < 2) continue;
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      const text = (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      out.push({
        sel, id: n.id || '', cls: String(n.className || ''),
        left: +r.left.toFixed(1), top: +r.top.toFixed(1),
        right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1),
        w: +r.width.toFixed(1), h: +r.height.toFixed(1), text,
      });
    }
    return out;
  };
  const overlap = (a, b, pad = 0) => a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;
  const wheel = document.querySelector('.emwheel.on, .qcwheel.emwheel.on');
  const wr = wheel ? wheel.getBoundingClientRect() : null;
  const title = document.querySelector('.emwheel.on .qctitle, .qcwheel.emwheel.on .qctitle');
  const tr = title ? title.getBoundingClientRect() : null;
  const danceBtn = document.querySelector('#mpt .qcbtn.dance');
  const sayBtn = [...document.querySelectorAll('#mpt .qcbtn')].find(b => (b.textContent || '').trim() === 'Say');
  const hits = [];
  const hud = {};
  for (const s of hudSels || []) hud[s] = vis(s);
  if (wr) {
    const wbox = { left: wr.left, top: wr.top, right: wr.right, bottom: Math.max(wr.bottom, tr ? tr.bottom : wr.bottom) };
    const mustClear = [
      '#stick', '#stickBase', '#tRun', '#tCrouch', '#tJump', '#tRoll',
      '#tReload', '#tAtk', '#tUse', '#tAim', '#lbtns', '#tGas', '#tBrake', '#tHorn',
    ];
    for (const s of mustClear) {
      for (const r of (hud[s] || [])) {
        if (overlap(wbox, r, 2)) hits.push({ sel: s, id: r.id, text: r.text, rect: r });
      }
    }
  }
  const canvas = document.querySelector('#mpt canvas, #gl canvas, canvas');
  return {
    vw: innerWidth, vh: innerHeight,
    wheel: wr && { left: +wr.left.toFixed(1), top: +wr.top.toFixed(1), right: +wr.right.toFixed(1), bottom: +wr.bottom.toFixed(1), w: +wr.width.toFixed(1), h: +wr.height.toFixed(1) },
    title: tr && { text: (title.textContent || '').trim(), left: +tr.left.toFixed(1), top: +tr.top.toFixed(1), right: +tr.right.toFixed(1), bottom: +tr.bottom.toFixed(1) },
    dance: danceBtn && (() => { const r = danceBtn.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: danceBtn.textContent }; })(),
    say: sayBtn && (() => { const r = sayBtn.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: sayBtn.textContent }; })(),
    hits,
    canvas: !!canvas,
    body: (window.__dance && window.__dance.current && window.__dance.current()) || (window.__mpTown && window.__mpTown.me && window.__mpTown.me.emote) || 0,
    clip: (() => { const P = window.__mpTown && window.__mpTown.me && window.__mpTown.me.av && window.__mpTown.me.av.motion; return P && P.curName; })(),
    btnLobby: !!document.getElementById('btnLobby'),
  };
}

async function poseMid(p, phase = 0.35) {
  await p.evaluate((ph) => {
    const toast = document.getElementById('toast');
    if (toast) { toast.classList.remove('on'); toast.style.display = 'none'; toast.textContent = ''; }
    const T = window.__mpTown;
    const P = T && T.me && T.me.av && T.me.av.motion;
    if (P && P.cur && P.cur.getClip) {
      const d = P.cur.getClip().duration || 1;
      P.cur.paused = false;
      P.cur.time = d * ph;
      try { P.mixer.update(0); } catch (e) {}
    }
    try {
      const me = T.me;
      if (me) T.setCam && T.setCam((me.ry || 0) - 0.9, 0.26, 3.15);
    } catch (e) {}
  }, phase);
  await p.evaluate(() => new Promise(r => {
    let k = 0; const f = () => { if (++k >= 8) r(); else requestAnimationFrame(f); };
    requestAnimationFrame(f); setTimeout(r, 400);
  }));
}

const report = { views: {}, errors: [] };
try {
  const prev = JSON.parse(fs.readFileSync(`${OUT}/report.json`, 'utf8'));
  if (prev && prev.views) Object.assign(report.views, prev.views);
  if (prev && Array.isArray(prev.errors)) report.errors.push(...prev.errors);
} catch (e) { /* fresh */ }
// A failed view should not keep a stale error after a later successful retry.
report.errors = (report.errors || []).filter(e => !String(e).startsWith((ONLY || '') + ':'));


for (const view of VIEWS) {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage'],
  });
  const ctx = await b.newContext({
    viewport: { width: view.width, height: view.height },
    deviceScaleFactor: view.dsf || 1,
    hasTouch: true,
    isMobile: true,
    userAgent: view.ua,
  });
  await ctx.addInitScript((q) => {
    try { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())); } catch (e) {}
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: q, voices: false, playSubs: false, gore: true, music: 0, sfxVol: 0, ctlRev: 3 }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
  }, QUAL);
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(180000);
  const pageErrors = [];
  const page404 = [];
  p.on('pageerror', e => pageErrors.push(String(e.message || e).slice(0, 240)));
  p.on('response', res => { if (res.status() === 404) page404.push(res.url()); });
  try {
    await p.goto(URL, { waitUntil: 'domcontentloaded' });
    await toTitle(p);
    const titleBits = await p.evaluate(() => {
      const lobby = document.getElementById('btnLobby');
      const txt = (document.body.innerText || '');
      return { btnLobby: !!lobby, playAsKeem: /Play as Keem/i.test(document.documentElement.innerHTML + txt) };
    });
    await enterTown(p, 'Keem', 'test-dance-local');
    const rec = { titleBits, pages: [], dances: [], errors: pageErrors.slice(), notFound: page404.slice() };

    // Wheel pages: all Dances and Emotes pages
    await p.evaluate(() => { if (window.__dance) window.__dance.open(); });
    await p.waitForTimeout(200);
    const nPages = SKIP_PAGES ? 0 : await p.evaluate(() => (window.__dance && window.__dance.pages && window.__dance.pages().length) || 5);
    for (let i = 0; i < nPages; i++) {
      if (i > 0) {
        await p.evaluate(() => { if (window.__dance) window.__dance.flip(1); });
        await p.waitForTimeout(80);
      }
      if (i < PAGE_FROM || i > PAGE_TO) continue;
      const meas = await p.evaluate(measureFn, HUD_SELS);
      const shot = `${OUT}/${view.name}-wheel-${i}.png`;
      await p.screenshot({ path: shot });
      const close = `${OUT}/${view.name}-wheel-${i}-close.png`;
      try { cropClose(shot, close, meas.wheel, view); } catch (e) {}
      rec.pages.push({ i, title: meas.title && meas.title.text, hits: meas.hits, wheel: meas.wheel, dance: meas.dance, say: meas.say, shot, close, black: blackish(shot) });
    }
    await p.evaluate(() => { if (window.__dance) window.__dance.close(); });

    const want = (process.env.ATQ_MOVES || 'blockrock,backswing,gotchahop,cinderpump,handshigh,sundaystep').split(',').map(s => s.trim()).filter(Boolean);
    const allMoves = [
      { id: 'blockrock', phase: 0.35, name: 'blockrock' },
      { id: 'backswing', phase: 0.3, name: 'backswing' },
      { id: 'gotchahop', phase: 0.35, name: 'gotchahop' },
      { id: 'cinderpump', phase: 0.4, name: 'cinderpump' },
      { id: 'sparkstep', phase: 0.4, name: 'sparkstep' },
      { id: 'handshigh', phase: 0.35, name: 'handshigh' },
      { id: 'allout', phase: 0.3, name: 'allout' },
      { id: 'sundaystep', phase: 0.4, name: 'sundaystep' },
      { id: 'trailride', phase: 0.35, name: 'trailride' },
      { id: 'dockreel', phase: 0.45, name: 'dockreel' },
    ];
    const moves = allMoves.filter(m => want.includes(m.id) || want.includes(m.name));
    for (const mv of moves) {
      await p.evaluate((id) => { const d = window.__dance; if (d) { d.close(); d.play(id); } }, mv.id);
      await poseMid(p, mv.phase);
      const meas = await p.evaluate(measureFn, HUD_SELS);
      const shot = `${OUT}/${view.name}-${mv.name}.png`;
      await p.screenshot({ path: shot });
      // close crop around the player (center of the view, mid-lower)
      const bodyBox = { left: view.width * 0.28, top: view.height * 0.08, right: view.width * 0.72, bottom: view.height * 0.95 };
      const close = `${OUT}/${view.name}-${mv.name}-close.png`;
      try { cropClose(shot, close, bodyBox, view, 8); } catch (e) {}
      rec.dances.push({ id: mv.id, clip: meas.clip, body: meas.body, shot, close, black: blackish(shot) });
    }
    await p.evaluate(() => { if (window.__dance) window.__dance.stop(); });

    rec.errors = pageErrors.slice();
    rec.notFound = page404.slice();
    report.views[view.name] = rec;
    fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
    console.log('view', view.name, 'pages', rec.pages.map(x => x.title), 'hits', rec.pages.map(x => x.hits.length), 'errors', rec.errors.length, '404', rec.notFound.length);
  } catch (e) {
    report.errors.push(view.name + ': ' + String(e).slice(0, 400));
    console.error(view.name, e);
    fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
  } finally {
    try { await ctx.close(); } catch (e) {}
    try { await b.close(); } catch (e) {}
  }
}

fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log('done', OUT);
const bad = [];
for (const [k, v] of Object.entries(report.views)) {
  for (const pg of v.pages || []) {
    if (pg.hits && pg.hits.length) bad.push(k + ' wheel hits ' + JSON.stringify(pg.hits));
    if (pg.black && pg.black.black) bad.push(k + ' black wheel ' + pg.shot);
  }
  for (const d of v.dances || []) {
    if (d.black && d.black.black) bad.push(k + ' black dance ' + d.shot);
    if (!d.body && !d.clip) bad.push(k + ' no emote ' + d.id);
  }
  if (v.errors && v.errors.length) bad.push(k + ' errors ' + v.errors.join(' | '));
}
if (bad.length) {
  console.error('PROOF ISSUES\n' + bad.join('\n'));
  process.exitCode = 1;
}
