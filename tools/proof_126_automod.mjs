// AQG-126 proofs: Auto-Mod block + auto-kick in town chat, Staff report badge/banner/review, one-tap Make/Remove Mod,
// red (Admin) / blue (Moderator) checks. Local mocks only: every Supabase request is blocked, no lobby joined, no rows written.
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.argv[2] || 'http://127.0.0.1:4926/';
const OUT = process.argv[3] || '/home/box/atq-work/atq-automod-proof';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const rec = (n, ok, d) => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, d != null ? JSON.stringify(d).slice(0, 400) : ''); return ok; };
const H = 3600e3, D = 24 * H, now = Date.now(), iso = ms => new Date(now - ms).toISOString();
const ROWS = () => [
  { id: 'a1', user_id: 'a1', name: 'Lone Keem', role: 'admin', kind: 'google', platform: 'android', platforms: ['android'], app_version: '1.9.207', channel: 'debug', auto_tester: true, tester_flag: null, is_tester: true, first_seen: iso(20 * D), last_seen: iso(0.1 * H), sessions: 141, devices: 2 },
  { id: 'u2', user_id: 'u2', name: 'Coco', role: 'player', kind: 'google', platform: 'android', platforms: ['android'], app_version: '1.9.206', channel: 'debug', auto_tester: true, tester_flag: null, is_tester: true, first_seen: iso(17 * D), last_seen: iso(3 * H), sessions: 22, devices: 1 },
  { id: 'u3', user_id: 'u3', name: 'Kai', role: 'moderator', kind: 'google', platform: 'web', platforms: ['web'], app_version: '1.9.206', channel: 'web', auto_tester: false, tester_flag: null, is_tester: false, first_seen: iso(6 * D), last_seen: iso(30 * H), sessions: 9, devices: 1 },
  { id: 'g4', user_id: null, name: 'Survivor3154', role: 'guest', kind: 'guest', platform: 'web', platforms: ['web'], app_version: '1.9.205', channel: 'web', auto_tester: false, tester_flag: null, is_tester: false, first_seen: iso(1 * D), last_seen: iso(5 * H), sessions: 3, devices: 1 },
  { id: 'u5', user_id: 'u5', name: 'Nova', role: 'player', kind: 'google', platform: 'ios', platforms: ['ios'], app_version: '1.9.201', channel: 'web', auto_tester: false, tester_flag: null, is_tester: false, first_seen: iso(9 * D), last_seen: iso(4 * D), sessions: 5, devices: 1 },
];
const PLAYER_REPORT = { id: 'pr1', type: 'chat', reason: 'chat', detail: '', status: 'open', at: iso(40 * 60e3), source: 'reports', automod: false, reporter: 'Nova', target_user: 'u5', target_name: 'Nova', target_role: 'player', target_chat: 'c1', chat: { id: 'c1', text: 'camping the gas station again lol', name: 'Nova', deleted: false } };
const LOOK = { v: 1, name: 'Coco', base: 'mp_m1', skin: { t: .3, u: .2 }, hair: { id: 'buzz', c: '#15100c', c2: '#3d2a1a', hl: .2 }, worn: { top: { id: 'tee', c: '#ecebe6', c2: '#fff', p: 0 }, jacket: null, pants: { id: 'jeans', c: '#2a2a2e', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } };

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const sizes = (process.env.SIZES || '852x393,915x412,1024x471').split(',').map(s => s.split('x').map(Number));
for (const [w, h] of sizes) {
  const tag = `${w}x${h}`;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  let sbHits = 0;
  await ctx.route(/supabase\.co/, r => { sbHits++; return r.abort(); });
  await ctx.routeWebSocket(/supabase\.co/, ws => { sbHits++; ws.close(); });
  await ctx.addInitScript(() => {
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low' })); localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1 })); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.welcome.v1', '1');
    localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Coco', uid: 'u2', createdAt: Date.now() }));
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(120000);
  const errs = []; p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  // the cloud-profile error banner only appears because this test blocks Supabase; hide it so it does not cover the buttons
  const shot = async (n, clip) => { await p.evaluate(() => { const f = document.getElementById('wFlash'); if (f && /cloud profile/i.test(f.innerText)) f.classList.add('hidden'); }); return p.screenshot({ path: `${OUT}/${tag}-${n}.png`, clip }); };
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 80; i++) {
    const r = await p.evaluate(() => { for (const id of ['gateSkip', 'tutSkip', 'btnWarn', 'wpDone']) { const e = document.getElementById(id); if (e && e.offsetParent) { e.click(); return ''; } } const t = document.getElementById('title'), l = document.getElementById('loading'); return t && !t.classList.contains('hidden') && (!l || l.classList.contains('hidden')) ? 'ok' : ''; });
    if (r === 'ok') break; await p.waitForTimeout(400);
  }
  await p.waitForSelector('#title:not(.hidden)');
  const setFake = (who, extra = {}) => p.evaluate(([who, rows, pr, extra]) => {
    const keep = window.__MP_FAKE_AUTH && window.__MP_FAKE_AUTH.preview;
    const pv = keep || { roster: { summary: { total: rows.length, active24: 3, active7: 4, signed_in: 4, android: 2, ios: 1, web: 2 }, rows, at: new Date().toISOString() }, reports: [pr], staff: [{ user_id: 'a1', name: 'Lone Keem', role: 'admin' }, { user_id: 'u3', name: 'Kai', role: 'moderator' }], players: rows.filter(r => r.user_id).map(r => ({ user_id: r.user_id, name: r.name, role: r.role, banned: false, muted: false })), audit: [] };
    const P = { admin: { id: 'a1', email: 'admin@localhost', name: 'Lone Keem', role: 'admin' }, mod: { id: 'u3', email: 'kai@example.com', name: 'Kai', role: 'moderator' }, player: { id: 'u2', email: 'coco@example.com', name: 'Coco', role: 'player' } }[who];
    window.__MP_FAKE_AUTH = Object.assign({}, P, { preview: pv, badges: [{ user_id: 'a1', role: 'admin' }, { user_id: 'u3', role: 'moderator' }] }, extra);
  }, [who, ROWS(), PLAYER_REPORT, extra]);
  const refresh = () => p.evaluate(async () => { const ui = window.__atqWorld && window.__atqWorld.ui; if (ui && ui._staff) { await ui._staff.refresh(); await ui._staff.pollReports(); } });
  const openOnline = async () => { await p.evaluate(() => { document.getElementById('btnOnline')?.click(); }); await p.waitForTimeout(200); await p.evaluate(() => document.getElementById('btnLobby')?.click()); await p.waitForSelector('#online:not(.hidden)'); await p.waitForTimeout(500); };
  async function enterTown(name) {
    await p.evaluate(async ([look, name]) => {
      document.getElementById('title')?.classList.add('hidden'); document.getElementById('online')?.classList.add('hidden');
      const tw = await import('/src/mp/town/town.js');
      if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
      window.__townExited = false;
      let base = look; try { base = (await import('/src/mp/chars.js')).getPlayLook() || look; } catch (e) { /* default */ }
      tw.enterTown({ look: Object.assign({}, base, { name }), solo: false, local: true, room: 'test-automod-' + Date.now().toString(36), onExit: () => { window.__townExited = true; document.getElementById('title')?.classList.remove('hidden'); } });
    }, [LOOK, name]);
    await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.Z), null, { timeout: 240000 });
    await p.waitForTimeout(2500);
  }

  // ---------- 1) regular player in Quiet Falls: Auto-Mod blocks, then auto-kicks ----------
  await setFake('player');
  // the UI must exist so the shared preview report list is the same one staff read later
  await openOnline(); await p.evaluate(() => document.getElementById('online').classList.add('hidden'));
  await enterTown('Coco');
  await p.evaluate(() => window.__mpTown.sendChat('good game everyone')); await p.waitForTimeout(500);
  await p.evaluate(() => window.__mpTown.sendChat('you are a b!tch')); await p.waitForTimeout(500);
  const blk = await p.evaluate(() => ({ log: window.__mpChat.log().map(m => m.text), toast: document.getElementById('toast')?.innerText, exited: window.__townExited, reps: window.__MP_FAKE_AUTH.preview.reports.filter(r => r.automod).length }));
  rec(`${tag} clean line posts, flagged line is blocked (never in chat) + strike-1 warning`, blk.log.includes('good game everyone') && !blk.log.some(t => /b!tch/.test(t)) && /Auto-Mod/.test(blk.toast || '') && !blk.exited && blk.reps === 1, blk);
  await shot('01-automod-blocked');
  await p.evaluate(() => window.__mpTown.sendChat('kys loser')); await p.waitForTimeout(350);
  const kn = await p.evaluate(() => ({ notice: document.querySelector('.amkick')?.innerText, kicked: window.__MP_FAKE_AUTH.kicked, reason: window.__MP_FAKE_AUTH.kick_reason }));
  rec(`${tag} severe line auto-kicks with "Removed for inappropriate chat"`, /Removed for inappropriate chat/.test(kn.notice || '') && kn.kicked && kn.reason === 'Removed for inappropriate chat', kn);
  await shot('02-autokick-notice');
  await p.waitForFunction(() => window.__townExited === true, null, { timeout: 15000 }).catch(() => {});
  rec(`${tag} kicked out of the room back to the menu`, await p.evaluate(() => window.__townExited === true));
  // ---------- 2) admin: badge + banner + Reports review ----------
  await p.evaluate(() => document.querySelectorAll('.amkick').forEach(e => e.remove())); // the kicked player's notice, not the admin's screen
  await setFake('admin', { kicked: false });
  await openOnline(); await refresh(); await p.waitForTimeout(400);
  const bd = await p.evaluate(() => ({ tab: document.querySelector('#wStaffTab .stbadge')?.innerText, alert: document.getElementById('stAlert')?.innerText }));
  rec(`${tag} admin sees Staff badge (3 open) + new-report banner`, bd.tab === '3' && /Auto-Mod flag/.test(bd.alert || ''), bd);
  await shot('03-admin-staff-badge-banner');
  await p.click('#wStaffTab'); await p.waitForTimeout(200); await p.click('#stViews button[data-v="reports"]'); await p.waitForSelector('#online .strep'); await p.waitForTimeout(300);
  const rp = await p.evaluate(() => { const reps = [...document.querySelectorAll('#online .strep')]; return { n: reps.length, auto: reps.filter(r => r.querySelector('.stauto')).length, prep: reps.filter(r => r.querySelector('.stprep')).length, kicked: reps.filter(r => r.querySelector('.stkicked')).length, warned: reps.filter(r => r.querySelector('.stnotk')).length, quote: reps[0]?.querySelector('.stquote')?.innerText, btns: [...(reps[0]?.querySelectorAll('.stacts button') || [])].map(b => b.innerText), pbtns: [...(reps.find(r => r.querySelector('.stprep'))?.querySelectorAll('.stacts button') || [])].map(b => b.innerText), badge: document.querySelector('#stViews button[data-v="reports"] .stbadge')?.innerText }; });
  rec(`${tag} Reports: AUTO-MOD x2 (1 auto-kicked, 1 warned) + PLAYER REPORT, exact text, one-tap Kick/Mute/Ban/Resolve/Dismiss`, rp.n === 3 && rp.auto === 2 && rp.prep === 1 && rp.kicked === 1 && rp.warned === 1 && /kys loser/.test(rp.quote || '') && ['Kick', 'Mute 1h', 'Ban 24h', 'Resolve', 'Dismiss'].every(x => rp.btns.includes(x)) && rp.pbtns.includes('Delete Chat') && rp.badge === '3', rp);
  const lay = await p.evaluate(() => { const bs = [...document.querySelectorAll('#online .strep .stacts button')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height }; }); return { out: bs.filter(r => r.x < 0 || r.x + r.w > innerWidth + 1).length, small: bs.filter(r => r.h < 30).length }; });
  rec(`${tag} report buttons inside screen and tappable`, !lay.out && !lay.small, lay);
  await shot('04-admin-reports-automod');
  { const r = await p.evaluate(() => { const e = document.querySelector('#stMain').getBoundingClientRect(); return { x: e.x, y: e.y, width: e.width, height: Math.min(e.height, 300) }; }); await shot('05-reports-closeup', r); }
  // dismiss one -> count drops
  await p.click('#online .strep .stacts button[data-act="dismiss"]'); await p.waitForTimeout(600);
  const d2 = await p.evaluate(() => ({ n: document.querySelectorAll('#online .strep').length, badge: document.querySelector('#wStaffTab .stbadge')?.innerText }));
  rec(`${tag} Dismiss removes it and the badge drops to 2`, d2.n === 2 && d2.badge === '2', d2);
  // ---------- 3) admin one-tap Make Mod / Remove Mod ----------
  await p.click('#stRosterTab'); await p.waitForSelector('#online .rsrow'); await p.waitForTimeout(300);
  const ro = await p.evaluate(() => ({ make: [...document.querySelectorAll('.rsrow')].filter(r => r.querySelector('button[data-act="promote"]')).map(r => r.querySelector('.rsnm b').textContent), remove: [...document.querySelectorAll('.rsrow')].filter(r => r.querySelector('button[data-act="demote"]')).map(r => r.querySelector('.rsnm b').textContent), red: document.querySelectorAll('.rsrow .vchk.vadm').length, blue: document.querySelectorAll('.rsrow .vchk.vmod').length }));
  rec(`${tag} Players & Testers: Make Mod on signed-in players, Remove Mod on Kai, none on admin / guests, red+blue checks`, ro.make.join() === 'Coco,Nova' && ro.remove.join() === 'Kai' && ro.red === 1 && ro.blue === 1, ro);
  await p.click('.rsrow[data-id="u2"] button[data-act="promote"]'); await p.waitForTimeout(400);
  const ro2 = await p.evaluate(() => ({ coco: document.querySelector('.rsrow[data-id="u2"]')?.innerText.replace(/\s+/g, ' '), blue: !!document.querySelector('.rsrow[data-id="u2"] .vchk.vmod') }));
  rec(`${tag} one tap: Coco becomes a moderator (blue check + Remove Mod)`, /Remove Mod/.test(ro2.coco) && ro2.blue, ro2);
  await shot('06-admin-roster-makemod');
  { const r = await p.evaluate(() => { const e = document.querySelector('#rsList').getBoundingClientRect(); return { x: e.x, y: e.y, width: e.width, height: Math.min(e.height, 250) }; }); await shot('07-roster-closeup', r); }
  await p.click('.rsrow[data-id="u2"] button[data-act="demote"]'); await p.waitForTimeout(400);
  rec(`${tag} one tap Remove Mod puts Coco back`, await p.evaluate(() => !!document.querySelector('.rsrow[data-id="u2"] button[data-act="promote"]')));
  await p.click('#stModsTab'); await p.waitForTimeout(500);
  const md = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#stStaff .strow')].map(r => r.innerText.replace(/\s+/g, ' ')), red: document.querySelectorAll('#stStaff .vchk.vadm').length, blue: document.querySelectorAll('#stStaff .vchk.vmod').length }));
  rec(`${tag} Moderators tab lists staff with Remove Mod + checks`, md.rows.some(r => /Kai.*Remove Mod/.test(r)) && md.red === 1 && md.blue === 1, md);
  await shot('08-admin-moderators');
  // ---------- 4) moderator: can review reports, never sees Make Mod ----------
  await setFake('mod');
  await refresh(); await p.waitForTimeout(300);
  await p.click('#stViews button[data-v="reports"]'); await p.waitForTimeout(500);
  const mv = await p.evaluate(() => ({ reps: document.querySelectorAll('#online .strep').length, kick: document.querySelectorAll('#online .strep button[data-act="kick"]').length, make: document.querySelectorAll('#online .stmodbtn, button[data-act="promote"]').length, roster: !document.querySelector('#stRosterTab').classList.contains('hidden'), mods: !document.querySelector('#stModsTab').classList.contains('hidden'), title: document.querySelector('#stTitle')?.innerText }));
  await p.click('#stViews button[data-v="players"]'); await p.waitForTimeout(200);
  await p.fill('#stSearch input', 'o'); await p.click('#stSearch button'); await p.waitForTimeout(400);
  const mv2 = await p.evaluate(() => ({ rows: document.querySelectorAll('#stResults .strow').length, make: document.querySelectorAll('#stResults button[data-act="promote"], #stResults button[data-act="demote"]').length, kick: document.querySelectorAll('#stResults button[data-act="kick"]').length }));
  rec(`${tag} moderator: reviews reports (Kick etc.) but no Make Mod anywhere, no roster / Moderators tabs`, mv.reps === 2 && mv.kick >= 1 && mv.make === 0 && !mv.roster && !mv.mods && mv.title === 'Moderator' && mv2.rows > 0 && mv2.make === 0 && mv2.kick > 0, { mv, mv2 });
  await shot('09-moderator-players-no-makemod');
  // regular player: no Staff tab, no badge
  await setFake('player'); await refresh(); await p.waitForTimeout(300);
  const pv = await p.evaluate(() => ({ tab: !document.querySelector('#wStaffTab').classList.contains('hidden'), badge: !!document.querySelector('#wStaffTab .stbadge'), alert: !!document.getElementById('stAlert') }));
  rec(`${tag} regular player: no Staff tab, badge or banner`, !pv.tab && !pv.badge && !pv.alert, pv);
  // ---------- 5) red / blue checks in chat + overhead name tags ----------
  await setFake('admin', { kicked: false });
  await p.evaluate(() => document.getElementById('online').classList.add('hidden'));
  await enterTown('Lone Keem');
  await p.evaluate(() => { window.__mpTown._chatTest('Nova', 'need ammo', null); window.__mpTown.sendChat('Welcome to Quiet Falls'); }); await p.waitForTimeout(500);
  await p.evaluate(() => window.__mpTown._chatTest('Kai', 'On my way to the farm', 'moderator')); await p.waitForTimeout(400);
  const ch = await p.evaluate(() => ({ role: window.__mpTown.myRole(), red: document.querySelectorAll('.chatlog .vchk.vadm').length, blue: document.querySelectorAll('.chatlog .vchk.vmod').length, lines: [...document.querySelectorAll('.chatlog > div')].map(d => d.innerText) }));
  rec(`${tag} chat: red check on Admin line, blue check on Moderator line, none on players`, ch.role === 'admin' && ch.red === 1 && ch.blue === 1, ch);
  // overhead tag close-ups drawn with the same canvas code the 3D sprites use
  await p.evaluate(async () => {
    const m = await import('/src/mp/clanBanner.js');
    const wrap = document.createElement('div'); wrap.id = 'tagProof'; wrap.style.cssText = 'position:fixed;right:8px;top:56px;z-index:100001;display:flex;flex-direction:column;gap:6px;background:#2b3a2a;padding:8px;border-radius:12px';
    for (const [n, c, r] of [['Lone Keem', null, 'admin'], ['Kai', { tag: 'KFF', banner: null }, 'moderator'], ['Nova', null, null]]) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = c || r ? 80 : 64; cv.style.width = '192px'; m.drawNameTag(cv.getContext('2d'), 256, cv.height, n, c, r); wrap.append(cv); }
    document.body.append(wrap);
  });
  await p.waitForTimeout(300);
  await shot('10-checks-chat-nametags');
  { const r = await p.evaluate(() => { const a = document.querySelector('.chatlog').getBoundingClientRect(); return { x: Math.max(0, a.x - 4), y: Math.max(0, a.y - 4), width: Math.min(innerWidth - a.x, Math.max(a.width, 320)) + 8, height: a.height + 8 }; }); await shot('11-chat-checks-closeup', r); }
  { const r = await p.evaluate(() => { const a = document.getElementById('tagProof').getBoundingClientRect(); return { x: a.x, y: a.y, width: a.width, height: a.height }; }); await shot('12-nametag-checks-closeup', r); }
  const myTagRole = await p.evaluate(() => { let r = null; window.__mpTown.scene?.traverse?.(o => { if (o.isSprite && o.userData && o.userData.role) r = o.userData.role; }); return r; });
  console.log(tag, 'own 3D name tag role:', myTagRole);
  rec(`${tag} no page errors`, errs.length === 0, errs.slice(0, 4));
  console.log(tag, 'supabase requests blocked:', sbHits);
  await p.evaluate(() => { try { window.__mpTown && window.__mpTown.exit(); } catch (e) {} });
  await ctx.close();
}
await b.close();
console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
process.exit(fails ? 1 : 0);
