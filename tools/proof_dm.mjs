// AQG-121 proofs: Messages button + unread badge on the main page, Private Messages modal, Edit Profile Photo.
// Local mocks only (window.__MP_FAKE_AUTH preview.dm; all Supabase traffic is blocked) -> no real lobby joined, no rows/files written.
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.argv[2] || 'http://127.0.0.1:4931/';
const OUT = process.argv[3] || '/home/box/atq-work/atq-dm-avatar-proof';
const IMG = OUT; fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const rec = (n, ok, d) => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, d != null ? JSON.stringify(d).slice(0, 300) : ''); return ok; };
const du = f => 'data:image/jpeg;base64,' + fs.readFileSync(`${IMG}/${f}`).toString('base64');
const ME = '11111111-1111-4111-8111-111111111111';
const now = Date.now(), iso = ms => new Date(now - ms).toISOString(), M = 60e3, H = 3600e3;
const players = [
  { user_id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Coco', avatar: du('girl.jpg') },
  { user_id: 'aaaaaaaa-0000-4000-8000-000000000002', name: 'Kai', avatar: du('kid.jpg') },
  { user_id: 'aaaaaaaa-0000-4000-8000-000000000003', name: 'BigGus77', avatar: null },
  { user_id: 'aaaaaaaa-0000-4000-8000-000000000004', name: 'Nova', avatar: du('man.jpg') },
  { user_id: 'aaaaaaaa-0000-4000-8000-000000000005', name: 'Nia_Rose', avatar: null },
];
const msg = (from, to, body, ago, read = true) => ({ id: 'x' + Math.random().toString(36).slice(2), sender_id: from, recipient_id: to, body, created_at: iso(ago), read_at: read ? iso(ago - 1000) : null });
const [C, K, G, N] = players.map(p => p.user_id);
const threads = {
  [C]: [msg(ME, C, 'yo you still at the farm?', 3 * H), msg(C, ME, 'yeah holding the barn, night horde soon', 2.9 * H), msg(ME, C, 'bet, bringing the medkits', 2.8 * H), msg(C, ME, 'clan revive me if I go down 😅', 9 * M, false), msg(C, ME, 'supply drop landing by the gas station!', 4 * M, false)],
  [K]: [msg(K, ME, 'gg on wave 30', 26 * H), msg(ME, K, 'gg! run it back tonight?', 25 * H)],
  [G]: [msg(G, ME, 'room code 4821 if you want in', 50 * M, false)],
  [N]: [msg(ME, N, 'thanks for the ammo', 3 * 24 * H)],
};
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const sizes = (process.env.SIZES || '852x393,915x412,1024x471').split(',').map(s => s.split('x').map(Number));
for (const [w, h] of sizes) {
  const tag = `${w}x${h}`;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  let sbHits = 0;
  await ctx.route(/supabase\.co/, r => { sbHits++; return r.abort(); });
  await ctx.routeWebSocket(/supabase\.co/, ws => { sbHits++; ws.close(); });
  await ctx.addInitScript(([ME, players, threads]) => {
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low' })); localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1 })); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', uid: ME, email: 'proof@example.com', avatarUrl: null, createdAt: Date.now() }));
    localStorage.setItem('atq.profile.owner', ME);
    window.__MP_FAKE_AUTH = { id: ME, email: 'proof@example.com', name: 'Keem', role: 'player', preview: { dm: { players, threads } } };
  }, [ME, players, threads]);
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  const errs = []; p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  const shot = n => p.screenshot({ path: `${OUT}/${tag}-${n}.png` });
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 100; i++) {
    const r = await p.evaluate(() => { for (const id of ['gateSkip', 'tutSkip', 'btnWarn']) { const e = document.getElementById(id); if (e && e.offsetParent) { e.click(); return ''; } } const t = document.getElementById('title'), l = document.getElementById('loading'); return t && !t.classList.contains('hidden') && (!l || l.classList.contains('hidden')) ? 'ok' : ''; });
    if (r === 'ok') break; await p.waitForTimeout(400);
  }
  await p.waitForSelector('#title:not(.hidden)');
  // close any first-launch popups (daily login / welcome gift) so the main page is visible
  for (let i = 0; i < 6; i++) { const c = await p.evaluate(() => { const b = [...document.querySelectorAll('#lgClose, #loginRw.on button, .wgClose, #welcomeGift button')].find(e => e.offsetParent); if (b) { b.click(); return true; } return false; }); if (!c) break; await p.waitForTimeout(400); }
  await p.waitForFunction(() => { const s = document.querySelector('#btnMessages .dmBadge'); return s && !s.hidden; }, null, { timeout: 20000 }).catch(() => {});
  const lay = await p.evaluate(() => {
    const r = e => { const b = e && e.getBoundingClientRect(); return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.right), b: Math.round(b.bottom) } : null; };
    const ov = (a, b) => a && b && a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
    const msgB = r(document.querySelector('#btnMessages')), menu = r(document.querySelector('#title .menu.mm'));
    const hits = []; const scan = st => document.querySelectorAll('#title .menu button, #title .tboard').forEach(e => { if (e.offsetParent && ov(msgB, r(e))) hits.push(st + ':' + (e.id || e.className)); });
    scan('closed');
    for (const id of ['btnOnline', 'btnStory', 'btnSurvival']) { const t = document.getElementById(id); t.click(); scan(id); if (id === 'btnSurvival') { const k = document.querySelector('#btnSurvKeem'); if (k && k.offsetParent && ov(msgB, r(k))) hits.push('keem'); } t.click(); }
    document.querySelector('#btnOnline').click(); const lobby = r(document.querySelector('#btnLobby')); document.querySelector('#btnOnline').click();
    return { msgB, menu, lobby, hits, overMenu: ov(msgB, menu), overLobby: ov(msgB, lobby), overKeem: hits.includes('keem'), inView: msgB && msgB.x >= 0 && msgB.r <= innerWidth && msgB.y >= 0, badge: document.querySelector('#btnMessages .dmBadge').textContent, touch: !!document.querySelector('#touch') };
  });
  rec(`${tag} Messages button on main page with unread badge 3`, lay.msgB && lay.inView && lay.badge === '3', lay);
  rec(`${tag} Messages button clear of every menu button in all panes / #btnLobby / Play as Keem`, !lay.overMenu && !lay.overLobby && !lay.overKeem && lay.hits.length === 0, lay);
  await p.evaluate(() => { const o = document.querySelector('#btnOnline'); if (o.classList.contains('open')) o.click(); const s = document.querySelector('#title .mpane.on'); if (s) s.classList.remove('on'); });
  await p.waitForTimeout(300); await shot('01-main-messages-button');
  await p.click('#btnOnline'); await p.waitForTimeout(250); await shot('01b-main-multiplayer-pane'); await p.click('#btnOnline'); await p.waitForTimeout(200);
  // open Messages
  await p.click('#btnMessages'); await p.waitForSelector('#dmModal:not(.hidden) .dmRow'); await p.waitForTimeout(600);
  const inbox = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#dmList .dmRow')].map(r => r.querySelector('b').textContent + (r.querySelector('.dmPill') ? '(' + r.querySelector('.dmPill').textContent + ')' : '')), bubbles: document.querySelectorAll('#dmMsgs .dmMsg').length, imgs: document.querySelectorAll('#dmList img.dmav').length, badge: document.querySelector('#btnMessages .dmBadge').textContent }));
  rec(`${tag} inbox lists conversations with photos, opens newest thread and marks it read`, inbox.rows.length === 4 && inbox.rows[0] === 'Coco' && inbox.bubbles === 5 && inbox.imgs >= 3 && inbox.badge === '1', inbox);
  // send + receive live
  await p.fill('#dmText', 'on my way, 2 mins'); await p.click('#dmSend'); await p.waitForTimeout(400);
  const got = await p.evaluate(([K]) => new Promise(res => { let ev = null; window.addEventListener('atq:dm-received', e => { ev = e.detail; }, { once: true }); window.__atqDm.onIncoming({ id: 'live1', sender_id: K, recipient_id: '11111111-1111-4111-8111-111111111111', body: 'you on tonight?', created_at: new Date().toISOString(), read_at: null }); setTimeout(() => res({ ev, badge: document.querySelector('#btnMessages .dmBadge').textContent, last: [...document.querySelectorAll('#dmMsgs .dmMsg.me .dmBub')].pop().textContent }), 700); }), [K]);
  rec(`${tag} send shows my bubble; incoming DM fires atq:dm-received + bumps badge`, got.last === 'on my way, 2 mins' && got.ev && got.ev.name === 'Kai' && got.ev.body === 'you on tonight?' && got.badge === '2', got);
  await shot('02-messages-inbox-thread');
  const hook = await p.evaluate(async ([C, K]) => { const t = document.querySelector('#ntfToast'); const toast = t ? { on: t.classList.contains('on'), text: t.textContent } : null; const active = window.__atqMessages.activePeer(); await window.__atqMessages.open(K); await new Promise(r => setTimeout(r, 500)); const head = document.querySelector('#dmTHead b').textContent; const active2 = window.__atqMessages.activePeer(); await window.__atqMessages.open(C); await new Promise(r => setTimeout(r, 400)); return { toast, active: active === C, head, active2: active2 === K }; }, [C, K]);
  rec(`${tag} AQG-122 hooks: message alert toast for Kai, __atqMessages.activePeer/open`, hook.toast && /Kai/.test(hook.toast.text) && hook.active && hook.head === 'Kai' && hook.active2, hook);
  const fit = await p.evaluate(() => { const pn = document.querySelector('#dmModal .dmPanel').getBoundingClientRect(), f = document.querySelector('#dmForm').getBoundingClientRect(); return { panelBottom: Math.round(pn.bottom), formBottom: Math.round(f.bottom), vh: innerHeight, vw: innerWidth, panelRight: Math.round(pn.right) }; });
  rec(`${tag} Messages modal fits the screen (input bar visible)`, fit.formBottom <= fit.vh && fit.panelRight <= fit.vw, fit);
  // search to start a new DM
  await p.fill('#dmQ', 'ni'); await p.waitForTimeout(600);
  const sr = await p.evaluate(() => [...document.querySelectorAll('#dmList .dmRow b')].map(b => b.textContent));
  rec(`${tag} New Message search finds players`, sr.includes('Nia_Rose'), sr);
  if (w === 915) await shot('03-new-message-search');
  await p.click('#dmList .dmRow'); await p.waitForTimeout(400);
  const nt = await p.evaluate(() => document.querySelector('#dmTHead b').textContent + ' | ' + document.querySelector('#dmMsgs').textContent.trim().slice(0, 40));
  rec(`${tag} picking a player opens an empty private chat`, /^Nia_Rose \| Say hi/.test(nt), nt);
  // Edit Profile Photo
  await p.click('#dmEditPhoto'); await p.waitForSelector('#dmPhoto:not(.hidden)');
  await p.setInputFiles('#dmFile', `${IMG}/upload-photo.jpg`); await p.waitForSelector('#dmPhoto.has'); await p.waitForTimeout(200);
  await p.evaluate(() => { const z = document.querySelector('#dmZoom'); z.value = '1.35'; z.dispatchEvent(new Event('input')); });
  await p.waitForTimeout(200); await shot('04-edit-photo-crop');
  await p.click('#dmPSave'); await p.waitForSelector('#dmPhoto.hidden', { state: 'attached' }); await p.waitForTimeout(500);
  const ph = await p.evaluate(async () => { const pr = JSON.parse(localStorage.getItem('atq.profile.v1')); const img = document.querySelector('#dmMe img.dmav'); let dim = null; if (img) { await img.decode().catch(() => {}); dim = [img.naturalWidth, img.naturalHeight]; } return { saved: (pr.avatarUrl || '').slice(0, 22), header: !!img, dim }; });
  rec(`${tag} new 256x256 photo saved and shown in Messages header`, /^data:image\/(webp|jpeg)/.test(ph.saved) && ph.header && ph.dim && ph.dim[0] === 256 && ph.dim[1] === 256, ph);
  await p.click('#dmList .dmRow'); await p.waitForTimeout(300);
  await shot('05-messages-new-photo');
  // lobby profile card shows the new photo + Messages button
  await p.click('#dmModal .dmback'); await p.waitForTimeout(200);
  await p.click('#btnOnline'); await p.waitForTimeout(200); await p.click('#btnLobby'); await p.waitForSelector('#online:not(.hidden)'); await p.waitForSelector('#wMsg', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(800);
  const lob = await p.evaluate(() => ({ photo: !!document.querySelector('#wProf #wPhoto img.wav'), msg: !!document.querySelector('#wMsg'), badge: (document.querySelector('#wMsg .dmBadge') || {}).textContent, prof: document.querySelector('#wProf').textContent.slice(0, 90) }));
  rec(`${tag} lobby profile card: custom photo (Edit Photo) + Messages button with badge`, lob.photo && lob.msg && lob.badge === '1', lob);
  await shot('06-lobby-profile-photo');
  if (w === 852) {
    await p.click('#wMsg'); await p.waitForSelector('#dmModal:not(.hidden)'); await p.waitForTimeout(400);
    rec(`${tag} lobby Messages button opens the modal`, true);
    await p.click('#dmModal .dmback'); await p.waitForTimeout(200);
    await p.evaluate(() => { window.__MP_FAKE_AUTH = {}; window.__atqDmUi.openMessages(); }); await p.waitForSelector('#dmSignedOut:not(.hidden)'); await p.waitForTimeout(300);
    rec(`${tag} signed-out prompt to sign in with Google`, await p.evaluate(() => /Sign in with Google/.test(document.querySelector('#dmSignedOut').textContent)));
    await shot('07-signed-out');
  }
  rec(`${tag} no page errors`, errs.length === 0, errs);
  console.log(tag, 'supabase requests blocked:', sbHits);
  await ctx.close();
}
await b.close();
console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
process.exit(fails ? 1 : 0);
