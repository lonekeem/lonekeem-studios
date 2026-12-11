// AQG voice chat proof: two private local clients (BroadcastChannel relay inside this box; Supabase blocked except a MOCKED mp_report;
// no real lobby, no rows written). Chromium fake mic (--use-fake-device-for-media-stream + a looping test tone) for real WebRTC audio.
// usage: node tools/voice/proof_voice.mjs 844x390 [port]   (1280x800 runs as a desktop mouse/keyboard client)
import { chromium, devices } from 'playwright';
import fs from 'fs';
const VP = process.argv[2] || '852x393', PORT = +(process.argv[3] || 5933);
const DIR = process.env.OUT || '/tmp/atq-voice-chat-proof/'; fs.mkdirSync(DIR, { recursive: true }); const OUT = DIR + VP + '-';
const WAV = process.env.WAV || '/home/box/atq-work/atq-voice-chat-proof/voice.wav';
const log = (...a) => console.log('[' + VP + ']', ...a);
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=ServiceWorker,WebRtcHideLocalIpsWithMdns', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-audio-capture=' + WAV];
const INIT = (auth) => { const at = Date.now() - 86400000; if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', 1); localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', music: 0, hudv2: false, ctlRev: 3 })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at })); localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: auth.name, createdAt: at, updatedAt: at })); localStorage.removeItem('atq.blocked.v1'); }
  if (auth.novc) window.__NOVC = 1;
  if (auth.dbgtex) { const P = WebGL2RenderingContext.prototype, o = P.texSubImage2D; P.texSubImage2D = function (...a) { try { return o.apply(this, a); } catch (e) { const im = a[a.length - 1]; console.warn('[dbgtex]', a.length, Object.prototype.toString.call(im), im && im.constructor && im.constructor.name, im && JSON.stringify(Object.keys(im)).slice(0, 200), im && (im.width + 'x' + im.height), im && im.src && String(im.src).slice(0, 120), new Error().stack.split('\n').slice(2, 14).join(' | ')); throw e; } }; }
  window.__MP_FAKE_AUTH = { email: auth.email, id: auth.id, name: auth.name, role: 'player' };
  const bcs = []; window.BroadcastChannel = class { constructor(n) { this.name = String(n); this.onmessage = null; this._l = []; bcs.push(this); } postMessage(d) { if (!this.closed && window.__relayOut) window.__relayOut(this.name, JSON.stringify(d)); } close() { this.closed = true; } addEventListener(t, f) { if (t === 'message') this._l.push(f); } removeEventListener(t, f) { this._l = this._l.filter(x => x !== f); } };
  window.__relayIn = (n, str) => { const d = JSON.parse(str); for (const c of bcs) if (!c.closed && c.name === n) { const ev = { data: d }; try { c.onmessage && c.onmessage(ev); } catch (e) { console.error(e); } for (const f of c._l) try { f(ev); } catch (e) { console.error(e); } } };
};
const reports = []; let relayN = 0, vcN = 0;
async function launch(otherOf, auth) {
  const [W, H] = VP.split('x').map(Number);
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS });
  const DESK = W >= 1000; const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: !DESK, hasTouch: !DESK, ...(DESK ? {} : { userAgent: devices['Pixel 7'].userAgent }), serviceWorkers: 'block', permissions: ['microphone'] });
  await ctx.route(/supabase\.co/, r => { const u = r.request().url(); if (/\/rpc\/mp_report/.test(u)) { let body = null; try { body = JSON.parse(r.request().postData() || 'null'); } catch (e) { /* ignore */ } reports.push({ from: auth.name, url: u.replace(/^https:\/\/[^/]+/, ''), body }); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, id: '00000000-0000-4000-8000-00000000mock' }) }); } return r.abort(); });
  await ctx.exposeFunction('__relayOut', (n, str) => { relayN++; if (str.includes('"vc_')) vcN++; const o = otherOf && otherOf(); if (o) o.evaluate(([n, str]) => window.__relayIn && window.__relayIn(n, str), [n, str]).catch(() => {}); });
  await ctx.addInitScript(INIT, auth);
  const p = await ctx.newPage(); p.__br = br; return p;
}
async function boot(p) {
  await p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => { const t = document.getElementById('title'); return t && getComputedStyle(t).display !== 'none' && !t.classList.contains('hidden'); }, null, { timeout: 240000 }).catch(() => console.log('title wait timed out'));
  await p.waitForTimeout(2000);
}
const enter = (p, name, room) => p.evaluate(async ({ room, name }) => { document.getElementById('gateSkip')?.click(); document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = name; const tw = await import('/src/mp/town/town.js'); tw.enterTown({ look: L, room, onExit: () => {} }); }, { room, name });
const NOVC = !!process.env.NOVC; const UA = { name: 'QA Red', email: 'red@test.local', id: '11111111-1111-4111-8111-111111111111', novc: NOVC, dbgtex: !!process.env.DBGTEX }, UB = { name: 'QA Blue', email: 'blue@test.local', id: '22222222-2222-4222-8222-222222222222', novc: NOVC, dbgtex: !!process.env.DBGTEX };
let A = null, B = null; A = await launch(() => B, UA); B = await launch(() => A, UB);
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/supabase|ERR_FAILED|Failed to load resource/i.test(t)) errs.push(n + ' console: ' + t.slice(0, 1200)); if (/\[voice\]|\[dbgtex\]/.test(t)) errs.push(n + ' ' + t.slice(0, 160)); }); }
const cdp = new Map(); const freeze = async (p, on) => { if (!cdp.has(p)) cdp.set(p, await p.context().newCDPSession(p)); await cdp.get(p).send('Page.setWebLifecycleState', { state: on ? 'frozen' : 'active' }); };
const shot = async (p, other, path) => { await freeze(other, true); try { await p.waitForTimeout(400); await p.screenshot({ timeout: 240000, path }); log('shot', path); } finally { await freeze(other, false); } };
await Promise.all([A, B].map(p => boot(p)));
const room = 'test-voice-' + Date.now().toString(36);
await enter(A, UA.name, room); await A.waitForFunction(() => window.__mpTown && (window.__mpTown.VC || window.__NOVC) && window.__mpTown.me.av, null, { timeout: 240000 });
await enter(B, UB.name, room); await B.waitForFunction(() => window.__mpTown && (window.__mpTown.VC || window.__NOVC) && window.__mpTown.me.av, null, { timeout: 240000 });
const met = p => p.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.av && r.av.root && r.uid));
for (let i = 0; i < 60; i++) { if ((await met(A)) && (await met(B))) break; if (i === 59) { log('peers never met', JSON.stringify(errs.slice(0, 5))); process.exit(1); } await A.waitForTimeout(2000); }
log('both in room', room);
if (process.env.QUICK) { for (const [n, p] of [['A', A], ['B', B]]) console.log(n, JSON.stringify(await p.evaluate(() => ({ bar: !!document.getElementById('vcBar'), mic: !!document.getElementById('vcMic'), vc: !!window.__mpTown.VC, hudTop: !!document.getElementById('hudTop'), par: document.getElementById('vcBar') && document.getElementById('vcBar').parentElement.id, nbars: document.querySelectorAll('#vcBar').length })))); await A.waitForTimeout(25000); for (const [n, p] of [['A', A], ['B', B]]) console.log(n, JSON.stringify(await p.evaluate(() => ({ bar: !!document.getElementById('vcBar'), mic: !!document.getElementById('vcMic'), par: document.getElementById('vcBar') && document.getElementById('vcBar').parentElement && document.getElementById('vcBar').parentElement.id, conn: document.getElementById('vcBar') && document.getElementById('vcBar').isConnected })))); console.log(JSON.stringify(errs, null, 1)); await Promise.all([A.__br.close(), B.__br.close()]); process.exit(0); }
for (const p of [A, B]) await p.evaluate(() => { const t = window.__mpTown; t.setDay && t.setDay(.5); t.me.prot = 99; for (const z of (t.Z && t.Z.zombies) || []) { if (!z.dead) { z.hp = 0; z.dead = true; z.root.visible = false; z.deadT = 99; } } });
await A.evaluate(() => { const t = window.__mpTown; t.setPos(-8, 21.5); t.me.ry = Math.PI / 2; });
await B.evaluate(() => { const t = window.__mpTown; t.setPos(-3.5, 21.5); t.me.ry = -Math.PI / 2; });
await A.waitForTimeout(3000);
const R = {};
// layout: #vcBar vs every visible #touch control
const layout = async p => p.evaluate(([VW, VH]) => { const r = e => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; }; const bar = document.getElementById('vcBar'); const br = r(bar); const hits = []; const vis = e => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0 && b.width > 2 && b.height > 2; };
  for (const e of document.querySelectorAll('#touch *, button, [role=button], #mpt .minimap, #mpt .chatui *, #hudTop > *, .hud *, #hud *, #wbar, #wbar *')) { if (!vis(e) || bar.contains(e) || e.contains(bar) || e.closest('#vcPanel,#vcReport')) continue; const q = r(e); if (q.l < br.r && q.r > br.l && q.t < br.b && q.b > br.t) hits.push((e.id || e.className || e.tagName) + JSON.stringify(q)); }
  const touch = document.getElementById('touch'); const inView = br.l >= 0 && br.t >= 0 && br.r <= VW && br.b <= VH; const parent = bar.parentElement && bar.parentElement.id; const btns = [...bar.querySelectorAll('button')].map(b => { const q = r(b); return { id: b.id, w: q.r - q.l, clipped: b.scrollWidth > b.clientWidth + 1 }; }); return { bar: br, parent, inView, btns, overlaps: hits.slice(0, 10), touchVisible: !!(touch && vis(touch)), vw: VW, vh: VH }; }, VP.split('x').map(Number));
R.layoutA = await layout(A); log('layout', JSON.stringify(R.layoutA));
R.state0 = await A.evaluate(() => window.__mpTown.VC.state()); log('default state (muted by default)', JSON.stringify({ mic: R.state0.mic, peers: R.state0.peers.length }));
await shot(A, B, OUT + '1-hud-mic-off.png');
// mic on (both)
await A.click('#vcMic'); await B.click('#vcMic');
let live = false; for (let i = 0; i < 40 && !live; i++) { await A.waitForTimeout(1000); const s = await A.evaluate(() => window.__mpTown.VC.state()); live = s.peers.some(p => p.hasAudio); }
R.iceNote = 'box Chrome managed policy WebRtcIPHandling=disable_non_proxied_udp: zero ICE candidates, so pc stays new/connecting here; offer/answer + remote track are real'; R.liveA = await A.evaluate(() => window.__mpTown.VC.state()); R.liveB = await B.evaluate(() => window.__mpTown.VC.state()); log('A voice', JSON.stringify(R.liveA)); log('B voice', JSON.stringify(R.liveB));
// incoming audio stats (bytes / audio level) on A
R.rtpA = await A.evaluate(async () => { const out = []; for (const a of document.querySelectorAll('#vcAudio audio')) out.push({ muted: a.muted, paused: a.paused, tracks: a.srcObject ? a.srcObject.getAudioTracks().length : 0 }); return out; }); log('A audio elements', JSON.stringify(R.rtpA));
let sp = false; for (let i = 0; i < 40 && !sp; i++) { await A.waitForTimeout(250); sp = await A.evaluate(() => window.__mpTown.VC.state().peers.some(p => p.sp) && window.__mpTown.VC.state().sp); }
R.speaking = await A.evaluate(() => window.__mpTown.VC.state()); log('speaking seen on A (peer + self)', sp, JSON.stringify(R.speaking.peers.map(p => ({ sp: p.sp, lvl: p.lvl, icon: p.icon }))), 'self lvl', R.speaking.lvl);
await shot(A, B, OUT + '2a-hud-mic-on-speaking.png');
await A.click('#vcPpl'); await A.waitForTimeout(400);
for (let i = 0; i < 20; i++) { const ok = await A.evaluate(() => !!document.querySelector('#vcPanel .vcrow .ic.sp') && window.__mpTown.VC.state().peers.some(p => p.icon)); if (ok) break; await A.waitForTimeout(250); }
R.drawer = await A.evaluate(() => ({ rows: [...document.querySelectorAll('#vcPanel .vcrow')].map(r => r.innerText.replace(/\s+/g, ' ').trim()), btns: [...document.querySelectorAll('#vcPanel button')].map(b => b.textContent.trim()), spIcon: !!document.querySelector('#vcPanel .vcrow .ic.sp') })); log('drawer', JSON.stringify(R.drawer));
await shot(A, B, OUT + '2b-drawer-mute-block-report.png');
// Mute B locally
await A.click('#vcPanel [data-a="mute"]'); await A.waitForTimeout(800);
R.muted = await A.evaluate(() => window.__mpTown.VC.state().peers.map(p => ({ mute: p.mute, audioMuted: p.audioMuted, sp: p.sp }))); log('after Mute', JSON.stringify(R.muted));
await shot(A, B, OUT + '3a-muted.png');
await A.click('#vcPanel [data-a="mute"]'); await A.waitForTimeout(500);
// Mute all
await A.click('#vcpAll'); await A.waitForTimeout(400); R.muteAll = await A.evaluate(() => ({ s: window.__mpTown.VC.state().muteAll, a: [...document.querySelectorAll('#vcAudio audio')].map(a => a.muted) })); await A.click('#vcpAll'); await A.waitForTimeout(300); R.muteAllOff = await A.evaluate(() => [...document.querySelectorAll('#vcAudio audio')].map(a => a.muted)); log('mute all', JSON.stringify(R.muteAll), 'off', JSON.stringify(R.muteAllOff));
// Report (mocked mp_report)
await A.click('#vcPanel [data-a="report"]'); await A.waitForTimeout(400);
R.picker = await A.evaluate(() => [...document.querySelectorAll('#vcReport .grid button')].map(b => b.textContent)); log('report picker', JSON.stringify(R.picker));
await shot(A, B, OUT + '3b-report-picker.png');
await A.click('#vcReport [data-r="voice_harassment"]'); await A.waitForTimeout(1500);
R.reportDone = await A.evaluate(() => document.querySelector('#vcReport .box').innerText.replace(/\s+/g, ' ')); log('report result', R.reportDone, 'mock calls', JSON.stringify(reports));
await shot(A, B, OUT + '3c-report-sent.png');
await A.click('#vcReport .cancel'); await A.waitForTimeout(300);
// chat from B, then block B on A
await B.evaluate(() => window.__mpChat.send('hello from blue'));
await A.waitForTimeout(1500); R.chatBefore = await A.evaluate(() => window.__mpChat.log().map(m => m.name + ': ' + m.text)); log('A chat before block', JSON.stringify(R.chatBefore));
await A.click('#vcPanel [data-a="block"]'); await A.waitForTimeout(800);
await B.evaluate(() => window.__mpChat.send('second message after block'));
await A.waitForTimeout(1800);
R.chatAfter = await A.evaluate(() => window.__mpChat.log().map(m => m.name + ': ' + m.text)); R.afterBlock = await A.evaluate(() => ({ st: window.__mpTown.VC.state(), ls: localStorage.getItem('atq.blocked.v1'), audio: document.querySelectorAll('#vcAudio audio').length, rows: [...document.querySelectorAll('#vcPanel .vcrow')].map(r => r.innerText.replace(/\s+/g, ' ').trim()) }));
log('A chat after block', JSON.stringify(R.chatAfter)); log('after block', JSON.stringify(R.afterBlock));
await shot(A, B, OUT + '3d-blocked-chat-hidden.png');
// unblock: voice reconnects
await A.click('#vcPanel [data-a="unblock"]'); let back = false; for (let i = 0; i < 40 && !back; i++) { await A.waitForTimeout(1000); back = await A.evaluate(() => window.__mpTown.VC.state().peers.some(p => !p.blocked && (p.state === 'live' || p.state === 'connecting' || p.pc) && p.hasAudio)); } R.unblocked = back; R.unblockedState = await A.evaluate(() => window.__mpTown.VC.state().peers); log('unblocked -> voice re-negotiated (offer/answer + remote track again)', back, JSON.stringify(R.unblockedState));
// push-to-talk: drawer toggle, hold the mic pill (pointer) and V (keyboard) to transmit
if (!(await A.evaluate(() => document.querySelector('#vcPanel.on')))) await A.click('#vcPpl');
await A.click('#vcpPtt'); await A.waitForTimeout(400);
R.pttOn = await A.evaluate(() => { const s = window.__mpTown.VC.state(); return { ptt: s.ptt, held: s.held, tx: s.tx, mic: s.mic, pill: document.querySelector('#vcMic').innerText.trim(), ls: localStorage.getItem('atq.vc.ptt') }; }); log('ptt on (idle)', JSON.stringify(R.pttOn));
await shot(A, B, OUT + '4a-drawer-push-to-talk-on.png');
await A.click('#vcPanel .x'); await A.waitForTimeout(300);
await shot(A, B, OUT + '4b-hud-hold-to-talk.png');
{ const bb = await A.locator('#vcMic').boundingBox(); await A.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await A.mouse.down(); await A.waitForTimeout(700);
  R.pttHeld = await A.evaluate(() => { const s = window.__mpTown.VC.state(); return { held: s.held, tx: s.tx, mic: s.mic, pill: document.querySelector('#vcMic').innerText.trim() }; }); log('ptt held', JSON.stringify(R.pttHeld));
  await shot(A, B, OUT + '4c-hud-ptt-held-talking.png');
  await A.mouse.up(); await A.waitForTimeout(400);
  R.pttReleased = await A.evaluate(() => { const s = window.__mpTown.VC.state(); return { held: s.held, tx: s.tx, mic: s.mic, pill: document.querySelector('#vcMic').innerText.trim() }; }); log('ptt released', JSON.stringify(R.pttReleased)); }
await A.keyboard.down('v'); await A.waitForTimeout(300); R.pttKey = await A.evaluate(() => window.__mpTown.VC.state().tx); await A.keyboard.up('v'); await A.waitForTimeout(200); R.pttKeyUp = await A.evaluate(() => window.__mpTown.VC.state().tx); log('V key tx', R.pttKey, 'after release', R.pttKeyUp);
await A.click('#vcPpl'); await A.click('#vcpPtt'); await A.waitForTimeout(300); R.pttOff = await A.evaluate(() => { const s = window.__mpTown.VC.state(); return { ptt: s.ptt, tx: s.tx, mic: s.mic }; }); log('ptt off', JSON.stringify(R.pttOff));
// mic off releases the mic
await A.click('#vcPanel .x'); await A.click('#vcMic'); await A.waitForTimeout(500); R.micOff = await A.evaluate(() => window.__mpTown.VC.state().mic); log('mic after tap', R.micOff);
R.netRate = { A: await A.evaluate(() => window.__mpTown.net.rate()), B: await B.evaluate(() => window.__mpTown.net.rate()), vcMsgsA: await A.evaluate(() => window.__mpTown.VC.state().sent), vcMsgsB: await B.evaluate(() => window.__mpTown.VC.state().sent), relayTotal: relayN, relayVc: vcN };
log('net', JSON.stringify(R.netRate));
// leave cleanup: exit the town on B -> A drops the peer connection + audio element
R.beforeLeave = await A.evaluate(() => ({ peers: window.__mpTown.VC.state().peers.length, audio: document.querySelectorAll('#vcAudio audio').length }));
await B.evaluate(() => { try { window.__mpTown.exit && window.__mpTown.exit(); } catch (e) { console.error(e); } });
let gone = false; for (let i = 0; i < 30 && !gone; i++) { await A.waitForTimeout(1000); gone = await A.evaluate(() => window.__mpTown.VC.state().peers.length === 0 && document.querySelectorAll('#vcAudio audio').length === 0); }
R.afterLeave = { gone, B: await B.evaluate(() => ({ bar: !!document.getElementById('vcBar'), panel: !!document.getElementById('vcPanel') })) }; log('leave cleanup', JSON.stringify(R.beforeLeave), JSON.stringify(R.afterLeave));
R.reports = reports; const KNOWN = /texSubImage2D.*Overload resolution failed/; R.knownMainErrors = errs.filter(e => KNOWN.test(e)).length; R.errors = errs.filter(e => !KNOWN.test(e)).slice(0, 12); R.allErrorCount = errs.length; log('errors (excluding pre-existing main THREE texSubImage2D, count ' + R.knownMainErrors + ')', JSON.stringify(R.errors));
fs.writeFileSync(OUT + 'voice.json', JSON.stringify(R, null, 1));
await Promise.all([A.__br.close(), B.__br.close()]);
log('DONE');
