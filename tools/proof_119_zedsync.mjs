// v1.9.119: two local clients in a private test room must see the same host-authoritative
// zombies, stay within position tolerance, and a kill on one must remove it on the other.
// Never joins the live lobby (room test-zedsync-*, local: true).
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4178/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-zedsync-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 900) : ''); };

const ROOM = 'test-zedsync-' + Math.random().toString(36).slice(2, 8);
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({
  viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: devices['iPhone 14'].userAgent,
});
await ctx.addInitScript(() => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
});

async function openPage(name) {
  const p = await ctx.newPage();
  const errs = [];
  const bad = [];
  p.on('pageerror', e => errs.push(String((e && e.stack) || e.message || e).slice(0, 400)));
  p.on('response', r => { if (r.status() === 404) bad.push(r.url()); });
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
    if (titled) break;
    await p.waitForTimeout(400);
  }
  await p.evaluate(async ({ name, room }) => {
    document.getElementById('title')?.classList.add('hidden');
    document.getElementById('online')?.classList.add('hidden');
    const chars = await import('/src/mp/chars.js');
    chars.setActiveId(chars.KEEM_ID);
    const tw = await import('/src/mp/town/town.js');
    const look = Object.assign({}, chars.getPlayLook ? chars.getPlayLook() : { name }, { name });
    await tw.enterTown({ look, room, local: true, onExit: () => {} });
  }, { name, room: ROOM });
  await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.Z && window.__mpTown.zedSync), null, { timeout: 180000 });
  return { p, name, errs, bad };
}

function snap(h) {
  return h.p.evaluate(() => {
    const T = window.__mpTown;
    const Z = T.Z;
    const S = T.zedSync && T.zedSync();
    const live = (Z.list() || []).filter(z => !z.dead);
    return {
      peers: T.peers(),
      authority: !!(S && S.authority),
      hostId: S && S.hostId,
      netId: T.net && T.net.id,
      bw: S && S.bw ? S.bw() : 0,
      seq: S && S.seq,
      n: live.length,
      nAll: (Z.list() || []).length,
      list: live.map(z => ({ id: z.id, x: +z.x.toFixed(2), z: +z.z.toFixed(2), hp: z.hp, kind: z.kind })),
    };
  });
}

function compare(a, b) {
  const A = Object.fromEntries(a.list.map(z => [z.id, z]));
  const B = Object.fromEntries(b.list.map(z => [z.id, z]));
  const idsA = Object.keys(A).map(Number).sort((x, y) => x - y);
  const idsB = Object.keys(B).map(Number).sort((x, y) => x - y);
  const sameIds = idsA.length === idsB.length && idsA.every((id, i) => id === idsB[i]);
  let maxD = 0, n = 0;
  for (const id of idsA) {
    if (!B[id]) continue;
    const d = Math.hypot(A[id].x - B[id].x, A[id].z - B[id].z);
    if (d > maxD) maxD = d;
    n++;
  }
  return { sameIds, n, maxD: +maxD.toFixed(3), idsA: idsA.length, idsB: idsB.length, ids: idsA };
}

console.log('room', ROOM);
const A = await openPage('HostA');
const B = await openPage('ClientB');
console.log('both towns ready');

// wait until they see each other and share a zombie list
let a, b, cmp, shared = false;
for (let i = 0; i < 40; i++) {
  a = await snap(A); b = await snap(B);
  cmp = compare(a, b);
  if (a.peers >= 1 && b.peers >= 1 && cmp.sameIds && cmp.n >= 3) { shared = true; break; }
  await A.p.waitForTimeout(250);
}
ok('two local clients peered', a.peers >= 1 && b.peers >= 1, { a: a.peers, b: b.peers, room: ROOM });
ok('exactly one host', (a.authority ? 1 : 0) + (b.authority ? 1 : 0) === 1, { a: { auth: a.authority, host: a.hostId, me: a.netId }, b: { auth: b.authority, host: b.hostId, me: b.netId } });
ok('same zombie ids on both', cmp.sameIds && cmp.n >= 3, cmp);
ok('positions within 2 m', cmp.maxD <= 2, cmp);

// park both near a shared zombie for a close-up, then shoot/kill from the client
const victim = cmp.ids && cmp.ids[0];
const host = a.authority ? A : B;
const client = a.authority ? B : A;
if (victim) {
  const pos = a.list.find(z => z.id === victim) || b.list.find(z => z.id === victim);
  await Promise.all([A, B].map(h => h.p.evaluate(({ x, z }) => {
    const T = window.__mpTown;
    T.setPos(x + 2.4, z + 1.2);
    T.setCam(Math.PI * .15, 0.18, 6);
  }, pos)));
  await A.p.waitForTimeout(600);
  await A.p.screenshot({ path: OUT + '/119-zedsync-both-see.png' });
  await B.p.screenshot({ path: OUT + '/119-zedsync-client.png' });

  // kill on the non-host so the hit must travel to the host and come back
  const killed = await client.p.evaluate((id) => {
    const T = window.__mpTown, z = T.Z.bySid(id);
    if (!z) return { ok: false, why: 'missing' };
    const n = T.Z.killNear(z.root.position.x, z.root.position.z, .8, 999, { x: 1, z: 0 });
    return { ok: n > 0, n, auth: T.Z.authority };
  }, victim);
  ok('client reported a kill', !!(killed && killed.ok), killed);

  let gone = false, after;
  for (let i = 0; i < 24; i++) {
    const ha = await snap(A), hb = await snap(B);
    const liveA = ha.list.some(z => z.id === victim);
    const liveB = hb.list.some(z => z.id === victim);
    after = { liveA, liveB, a: ha.n, b: hb.n, maxD: compare(ha, hb).maxD, same: compare(ha, hb).sameIds };
    if (!liveA && !liveB) { gone = true; break; }
    await A.p.waitForTimeout(150);
  }
  ok('kill removed the zombie on both clients', gone, after);
  await A.p.waitForTimeout(400);
  await client.p.screenshot({ path: OUT + '/119-zedsync-after-kill.png' });
} else {
  ok('client reported a kill', false, 'no shared victim');
  ok('kill removed the zombie on both clients', false, 'no shared victim');
}

// host leave / migration
const hostSnap = await snap(host);
const leftId = hostSnap.netId;
await host.p.close();
let migrated = null;
for (let i = 0; i < 50; i++) {
  migrated = await snap(client);
  if (migrated.authority && migrated.n >= 1) break;
  await client.p.waitForTimeout(200);
}
ok('remaining peer becomes host after host leaves', !!(migrated && migrated.authority), { left: leftId, now: migrated });
ok('zombies survive host migration', !!(migrated && migrated.n >= 1), migrated);

// reopen a third client against the new host
const C = await openPage('JoinC');
let c, ccmp, joined = false;
for (let i = 0; i < 40; i++) {
  const left = await snap(client);
  c = await snap(C);
  ccmp = compare(left, c);
  if (c.peers >= 1 && ccmp.sameIds && ccmp.n >= 1 && ccmp.maxD <= 2) { joined = true; break; }
  await C.p.waitForTimeout(250);
}
ok('new joiner sees the same zombies', joined && ccmp.sameIds, ccmp);
ok('joiner positions within 2 m', ccmp && ccmp.maxD <= 2, ccmp);
await C.p.screenshot({ path: OUT + '/119-zedsync-joiner.png' });

const bw = Math.max((await snap(client)).bw || 0, (await snap(C)).bw || 0);
ok('bandwidth stays phone-safe (< 12 KB/s)', bw < 12000, { bw });

const errs = [...A.errs, ...B.errs, ...C.errs];
const not404 = [...A.bad, ...B.bad, ...C.bad].filter(u => !/favicon|sw\.js/.test(u));
ok('0 page errors', errs.length === 0, errs);
ok('0 unexpected 404s', not404.length === 0, not404);

const report = { room: ROOM, fails, a: await (async () => { try { return await snap(client); } catch (e) { return String(e); } })(), c, cmp, ccmp, bw, errs };
fs.writeFileSync(OUT + '/119-zedsync.json', JSON.stringify(report, null, 2));
console.log('RESULT', fails.length ? 'FAIL ' + fails.length : 'PASS', 'bw=' + bw);
await browser.close();
process.exit(fails.length ? 1 : 0);
