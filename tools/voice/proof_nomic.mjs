// AQG voice: graceful fallback without a microphone. One private solo client per case (Supabase requests aborted, no lobby, no rows).
// Cases: denied = getUserMedia rejects NotAllowedError (player said no / WebView permission off),
//        nodevice = real Chromium with no capture device at all, unsupported = navigator.mediaDevices missing (old WebView).
// usage: node tools/voice/proof_nomic.mjs 844x390 [port]
import { chromium, devices } from 'playwright';
import fs from 'fs';
const VP = process.argv[2] || '844x390', PORT = +(process.argv[3] || 5933);
const DIR = process.env.OUT || '/tmp/atq-voice-chat-proof/'; fs.mkdirSync(DIR, { recursive: true });
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=ServiceWorker', '--autoplay-policy=no-user-gesture-required'];
const INIT = ({ name, mode }) => { const at = Date.now() - 86400000; if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', 1); localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', music: 0, hudv2: false, ctlRev: 3 })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at })); localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name, createdAt: at, updatedAt: at })); }
  window.__MP_FAKE_AUTH = { email: 'nomic@test.local', id: '33333333-3333-4333-8333-333333333333', name, role: 'player' };
  if (mode === 'denied' && navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  if (mode === 'unsupported') { try { Object.defineProperty(Navigator.prototype, 'mediaDevices', { get: () => undefined, configurable: true }); } catch (e) { /* ignore */ } }
};
const [W, H] = VP.split('x').map(Number); const DESK = W >= 1000; const out = {};
for (const mode of ['denied', 'nodevice', 'unsupported']) {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS });
  const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: !DESK, hasTouch: !DESK, ...(DESK ? {} : { userAgent: devices['Pixel 7'].userAgent }), serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, r => r.abort());
  await ctx.addInitScript(INIT, { name: 'QA NoMic', mode });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/supabase|ERR_FAILED|Failed to load resource/i.test(t)) errs.push('console: ' + t.slice(0, 1500)); });
  await p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => { const t = document.getElementById('title'); return t && getComputedStyle(t).display !== 'none' && !t.classList.contains('hidden'); }, null, { timeout: 240000 }).catch(() => console.log('title wait timed out'));
  await p.waitForTimeout(1500);
  await p.evaluate(async ({ room }) => { document.getElementById('gateSkip')?.click(); document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = 'QA NoMic'; const tw = await import('/src/mp/town/town.js'); tw.enterTown({ look: L, room, onExit: () => {} }); }, { room: 'test-nomic-' + Date.now().toString(36) });
  await p.waitForFunction(() => window.__mpTown && window.__mpTown.VC && window.__mpTown.me.av, null, { timeout: 240000 });
  await p.evaluate(() => { const t = window.__mpTown; t.setDay && t.setDay(.5); t.me.prot = 99; });
  await p.waitForTimeout(1500);
  await p.click('#vcMic'); await p.waitForTimeout(2500);
  const st1 = await p.evaluate(() => ({ mic: window.__mpTown.VC.state().mic, pill: document.querySelector('#vcMic').innerText.trim(), cls: document.querySelector('#vcMic').className, toast: [...document.querySelectorAll('.toast, #toast, .mpt-toast, [class*=toast]')].map(e => e.innerText.trim()).filter(Boolean).slice(-2) }));
  await p.screenshot({ path: DIR + VP + '-5-' + mode + '-mic-blocked.png' });
  await p.click('#vcMic'); await p.waitForTimeout(1500); // tapping again asks again, still graceful
  await p.click('#vcPpl'); await p.waitForTimeout(500);
  const st2 = await p.evaluate(() => ({ mic: window.__mpTown.VC.state().mic, rows: [...document.querySelectorAll('#vcPanel .vcrow')].map(r => r.innerText.replace(/\s+/g, ' ').trim()), btns: [...document.querySelectorAll('#vcPanel button')].map(b => b.textContent.trim()) }));
  if (mode === 'denied') await p.screenshot({ path: DIR + VP + '-5-' + mode + '-drawer.png' });
  out[mode] = { st1, st2, errors: errs.slice(0, 8) }; console.log('[' + VP + ']', mode, JSON.stringify(out[mode]));
  await br.close();
}
fs.writeFileSync(DIR + VP + '-nomic.json', JSON.stringify(out, null, 1)); console.log('[' + VP + '] DONE');
