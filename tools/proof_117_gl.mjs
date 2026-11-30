// v1.9.117: webglcontextlost must recover in place, not reload to the title.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-carhit-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 700) : ''); };

async function boot() {
  const b = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await b.newContext({
    viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: devices['iPhone 14'].userAgent,
  });
  await ctx.addInitScript(() => {
    const at = Date.now() - 86400000;
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String((e && e.stack) || e.message || e).slice(0, 400)));
  return { b, p, errs };
}

async function toTitle(p) {
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 50; i++) {
    const titled = await p.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden'));
    }).catch(() => false);
    if (titled) return true;
    await p.waitForTimeout(400);
  }
  return false;
}

function rendererOf(mode) {
  return mode === 'town'
    ? `(() => { const t = window.__mpTown; const r = t && (t.renderer || t.r); return r || null; })()`
    : `(() => { const g = window.__atq && window.__atq.game; return g && g.renderer; })()`;
}

async function loseRestore(p, mode) {
  return p.evaluate((mode) => {
    const r = mode === 'town'
      ? (window.__mpTown && (window.__mpTown.renderer || window.__mpTown.r))
      : (window.__atq && window.__atq.game && window.__atq.game.renderer);
    const gl = r && r.getContext && r.getContext();
    const ext = gl && gl.getExtension('WEBGL_lose_context');
    if (!ext) return { ok: false, why: 'no WEBGL_lose_context', hasR: !!r };
    window.__atqLoseExt = ext;
    ext.loseContext();
    return { ok: true, href0: location.href, lost: true };
  }, mode);
}

async function restore(p) {
  return p.evaluate(() => {
    const ext = window.__atqLoseExt;
    if (ext) ext.restoreContext();
    return { href: location.href, had: !!ext };
  });
}

// Story
{
  const { b, p, errs } = await boot();
  try {
    ok('story title', await toTitle(p));
    await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.player), null, { timeout: 180000 });
    await p.evaluate(async () => {
      const g = window.__atq.game;
      await g.start(0, { overlay: false });
      document.getElementById('title')?.classList.add('hidden');
      document.getElementById('stage')?.classList.remove('hidden');
    });
    await p.waitForTimeout(1200);
    const lost = await loseRestore(p, 'story');
    ok('story loseContext fired', !!(lost && lost.ok), lost);
    await p.waitForTimeout(6500);
    const mid = await p.evaluate(() => ({
      titled: !!(document.getElementById('title') && !document.getElementById('title').classList.contains('hidden')),
      prompt: !!document.getElementById('atqGlRecover'),
      promptText: (document.getElementById('atqGlRecover') || {}).innerText || '',
      reloadBtn: !![...document.querySelectorAll('button')].find(b => /reload/i.test(b.textContent || '')),
      glLost: !!(window.__atq.game && window.__atq.game._glLost),
      href: location.href,
      boot: localStorage.getItem('atq_boot_pending'),
    }));
    ok('story context loss does not bounce to title', mid.titled === false, mid);
    ok('story shows stay-here prompt, not Reload', mid.prompt && !mid.reloadBtn, mid);
    await restore(p);
    await p.waitForTimeout(1500);
    const after = await p.evaluate(() => ({
      titled: !!(document.getElementById('title') && !document.getElementById('title').classList.contains('hidden')),
      prompt: !!document.getElementById('atqGlRecover'),
      glLost: !!(window.__atq.game && window.__atq.game._glLost),
      running: !!(window.__atq.game && window.__atq.game.running),
      href: location.href,
    }));
    await p.screenshot({ path: `${OUT}/117-gl-story-restored.png`, timeout: 60000 }).catch(() => {});
    ok('story restored in place, still running, no title', after.titled === false && after.running && after.glLost === false && !after.prompt, after);
    ok('story 0 page errors', errs.length === 0, errs);
  } catch (e) { ok('story gl flow', false, e.message.split('\n')[0]); }
  finally { await b.close(); }
}

// Practice Alone
{
  const { b, p, errs } = await boot();
  try {
    ok('town title', await toTitle(p));
    await p.evaluate(async () => {
      document.getElementById('title')?.classList.add('hidden');
      document.getElementById('online')?.classList.add('hidden');
      const chars = await import('/src/mp/chars.js');
      chars.setActiveId(chars.KEEM_ID);
      const tw = await import('/src/mp/town/town.js');
      const look = chars.getPlayLook(chars.KEEM_ID);
      await tw.enterTown({ look: Object.assign({}, look, { name: 'Keem' }), solo: true, onExit: () => {} });
    });
    await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.cars && window.__mpTown.cars.length), null, { timeout: 180000 });
    await p.waitForTimeout(1500);
    await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip') b.click(); });
    const lost = await loseRestore(p, 'town');
    ok('town loseContext fired', !!(lost && lost.ok), lost);
    await p.waitForTimeout(6500);
    const mid = await p.evaluate(() => ({
      titled: !!(document.getElementById('title') && !document.getElementById('title').classList.contains('hidden')),
      prompt: !!document.getElementById('atqGlRecover'),
      reloadBtn: !![...document.querySelectorAll('button')].find(b => /reload/i.test(b.textContent || '')),
      href: location.href,
    }));
    ok('town context loss does not bounce to title', mid.titled === false, mid);
    ok('town context loss has no Reload button and does not sit on the title', mid.titled === false && !mid.reloadBtn, mid);
    if (!mid.prompt) console.log('note: town prompt not up yet (context may have restored early)', mid);
    await restore(p);
    await p.waitForTimeout(1500);
    const after = await p.evaluate(() => ({
      titled: !!(document.getElementById('title') && !document.getElementById('title').classList.contains('hidden')),
      prompt: !!document.getElementById('atqGlRecover'),
      town: !!window.__mpTown,
      href: location.href,
    }));
    await p.screenshot({ path: `${OUT}/117-gl-town-restored.png`, timeout: 60000 }).catch(() => {});
    ok('town restored in place, still in town, no title', after.titled === false && after.town && !after.prompt, after);
    ok('town 0 page errors', errs.length === 0, errs);
  } catch (e) { ok('town gl flow', false, e.message.split('\n')[0]); }
  finally { await b.close(); }
}

console.log('==== GL PROOF', fails.length, 'fails ====');
if (fails.length) { console.log(fails.map(f => f.n).join('\n')); process.exit(1); }
