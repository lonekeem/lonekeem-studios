import { chromium, devices } from 'playwright';
const URL = process.env.ATQ_URL || 'http://127.0.0.1:4183/';
const OUT = '/workspace/atq-keem-proof';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'high', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
};
async function dismiss(page) {
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden') && getComputedStyle(t).display !== 'none');
    }).catch(() => false);
    if (ok) return true;
    await page.waitForTimeout(250);
  }
  return false;
}
async function enterAs(page, look, room) {
  await page.evaluate(async ({ look, room }) => {
    document.getElementById('title')?.classList.add('hidden');
    const tw = await import('/src/mp/town/town.js');
    if (window.__mpTown) try { window.__mpTown.exit(); } catch (e) {}
    await tw.enterTown({ look, solo: false, local: true, room, onExit: () => {} });
  }, { look, room });
  await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
  await page.waitForTimeout(500);
}
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const A = await ctx.newPage(), B = await ctx.newPage();
await A.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await B.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
await dismiss(A); await dismiss(B);
const hostLook = await A.evaluate(async () => {
  const Kc = await import('/src/mp/keemCustom.js');
  const L = Kc.keemDefaultLook();
  L.name = 'KeemA'; L.keemCustom = true;
  L.hair = { id: 'mohawk', c: '#d8b040', c2: '#8a6238', hl: .5 };
  L.acc.hat = null;
  L.worn.jacket = { id: 'bomber', c: '#1e3a7a', c2: '#d8b040', p: 0 };
  L.worn.pants = { id: 'cargo', c: '#5a3a22', c2: '#ffffff', p: 0 };
  return L;
});
const room = 'test-keem-121-peer3-' + Date.now().toString(36);
await enterAs(A, hostLook, room);
const joinerLook = { v: 1, name: 'Joiner', base: 'mp_m1', skin: { t: .3, u: .2 }, hair: { id: 'buzz', c: '#15100c', c2: '#3d2a1a', hl: .2 }, worn: { top: { id: 'tee', c: '#ecebe6', c2: '#fff', p: 0 }, jacket: null, pants: { id: 'jeans', c: '#2a2a2e', c2: '#fff', p: 0 }, shoes: { id: 'sneaker', c: '#17171a', c2: '#222', p: 0, sole: '#111' }, gloves: null }, acc: { hat: null, glasses: null, pierce: [] } };
await enterAs(B, joinerLook, room);
// Park KeemA on the open east-west street, facing +x, so a front shot looks along the road, not at a house.
await A.evaluate(() => {
  const T = window.__mpTown;
  T.setPos(-6, 21.5);
  T.me.ry = Math.PI / 2;
  if (T.me.av && T.me.av.root) T.me.av.root.rotation.y = Math.PI / 2;
});
let seen = null;
for (let i = 0; i < 40; i++) {
  seen = await B.evaluate(() => {
    const T = window.__mpTown;
    const peers = [...T.net.peers.values()];
    const keem = peers.find(x => x.name === 'KeemA' || (x.look && x.look.hair && x.look.hair.id === 'mohawk'));
    const r = keem && [...T.remotes.values()].find(rr => rr.id === keem.id);
    if (!r || !r.av || !r.av.root) return { peerCount: peers.length, hasRemote: !!r, hasAv: !!(r && r.av) };
    const p = r.av.root.position;
    return {
      hair: keem.look && keem.look.hair && keem.look.hair.id,
      jacket: keem.look && keem.look.worn && keem.look.worn.jacket && keem.look.worn.jacket.id,
      rx: r.x, rz: r.z, ry: r.ry,
      ax: p.x, az: p.z, vis: r.av.root.visible,
      child: r.av.root.children.length,
    };
  });
  if (seen && seen.hair === 'mohawk' && seen.vis && Math.hypot((seen.ax || 0) + 6, (seen.az || 0) - 21.5) < 1.5) break;
  await B.waitForTimeout(250);
}
console.log('seen', JSON.stringify(seen));
if (!seen || seen.hair !== 'mohawk' || !seen.vis) { console.log('FAIL no peer look'); process.exit(1); }

await B.evaluate(() => {
  const T = window.__mpTown;
  const peers = [...T.net.peers.values()];
  const keem = peers.find(x => x.name === 'KeemA' || (x.look && x.look.hair && x.look.hair.id === 'mohawk'));
  const r = [...T.remotes.values()].find(rr => rr.id === keem.id);
  const p = r.av.root.position;
  // Stand the joiner back down the street so they stay out of the frame.
  T.setPos(p.x - 6, p.z);
  T.me.ry = Math.PI / 2;
  T.scene.traverse(o => { if (o.isSprite) o.visible = false; });
  // Front close-up: camera east of Keem, looking west along the street. Backdrop is the road, not a house wall.
  window.__atqPhoto = { x: p.x, z: p.z, yaw: Math.PI / 2, dist: 1.55, fov: 36, y: 1.5, lookY: 1.32 };
});
await B.waitForTimeout(400);
await B.screenshot({ path: `${OUT}/121-peer-sees-keem.png`, timeout: 120000 });
// Also a slightly wider safety shot for inspection
await B.evaluate(() => {
  const P = window.__atqPhoto;
  if (P) { P.dist = 2.2; P.fov = 44; }
});
await B.waitForTimeout(250);
await B.screenshot({ path: `${OUT}/121-peer-sees-keem-wide.png`, timeout: 120000 });
console.log('PEER SHOT OK');
await A.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await B.evaluate(() => { try { window.__mpTown.exit(); } catch (e) {} });
await b.close();
