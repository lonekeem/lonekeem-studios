// AQG-86 in-game bag colour proofs. Local solo town only — never joins the real lobby.
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const PORT = process.env.PORT || 4486;
const OUT = process.env.OUT || '/workspace/atq-aqg86-proof';
const [VW, VH] = (process.env.VP || '852x393').split('x').map(Number);
const tag = process.env.TAG || 'iphone';
mkdirSync(OUT, { recursive: true });

const LOOKS = [
  { file: '10_ingame_maroon', color: 'maroon', accent: 'tan', mat: 'leather', style: 'backpack' },
  { file: '11_ingame_navy', color: 'navy', accent: 'tan', mat: 'canvas', style: 'backpack' },
  { file: '12_ingame_rust_orange', color: 'rust', accent: 'tan', mat: 'nylon', style: 'backpack' },
];

const seed = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', gore: false, vol: 0, music: 0, sfxVol: 0, voiceVol: 0, voices: false, playSubs: false, fp: false }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Zuri', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({
    v: 3, step: 3, cash: 5000, xp: 0, level: 5,
    owned: ['fists'], outfits: ['classic'], cosmetics: [],
    bags: ['daypack'], bagTier: 'daypack', bagStyle: 'backpack', bagColor: 'maroon', bagAccent: 'tan', bagMat: 'leather',
    ammo: { light: 0, shell: 0, rifle: 0, bolt: 0, fuel: 0, gl: 0 }, mags: {},
    grenades: 0, meds: 1, armor: null, armors: [], pages: [], items: [], loot: [],
    cur: 'fists', kills: 0, bites: 0, done: true, ch: 24, maxCh: 24, done2: false, played: true
  }));
  localStorage.setItem('atq3.look', JSON.stringify({
    outfit: 'classic', hair: 'crop', hairColor: '#0b0806', face: 'keem', beard: 'none',
    skin: '#6a4430', eyes: '#2a1608', pack: false, glasses: false, build: 1, base: 'mp_m1', parts: {}
  }));
};

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
});
const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(seed);
await ctx.route(/supabase\.co/, r => r.abort());
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e.message || e)));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('dialog', d => d.accept());

await p.goto(`http://127.0.0.1:${PORT}/?step=0&god&noprologue=1`, { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(800);

const boot = await p.evaluate(async () => {
  for (const id of ['warning', 'title', 'gate', 'pages', 'ident', 'logo', 'load', 'loading']) {
    const e = document.getElementById(id);
    if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
  }
  document.body.classList.add('mptown');
  const tw = await import('/src/mp/town/town.js');
  const K = await import('/src/mp/look.js');
  const B = await import('/src/game/bags.js');
  const look = K.defaultLook('mp_m1');
  look.name = 'Zuri';
  const sv = (window.__atq && window.__atq.save) || JSON.parse(localStorage.getItem('atq3_save') || 'null') || {};
  if (!sv.bags || !sv.bags.length) { sv.bags = ['daypack']; sv.bagTier = 'daypack'; sv.bagStyle = sv.bagStyle || 'backpack'; sv.bagColor = sv.bagColor || 'maroon'; sv.bagAccent = sv.bagAccent || 'tan'; sv.bagMat = sv.bagMat || 'leather'; }
  B.withShopBag(look, sv);
  if (!look.acc || !look.acc.bag) {
    const forced = B.shopBagAcc(sv, { preview: true });
    if (forced) { look.acc = Object.assign({}, look.acc || {}, { bag: forced }); }
  }
  await tw.enterTown({ look, solo: true, local: true, room: 'aqg86-local-proof', onExit: () => {} });
  const T = window.__mpTown;
  const bag = look && look.acc && look.acc.bag;
  return { ok: !!(T && T.me), bounds: T && T.W && T.W.bounds, bagC: bag && bag.c, bagId: bag && bag.id, bags: sv.bags, bagColor: sv.bagColor, hasAtq: !!(window.__atq && window.__atq.save) };
});
console.log(tag, 'boot', boot);
if (!boot.ok) throw new Error('town boot failed ' + JSON.stringify(boot));
await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av), null, { timeout: 180000 });
await p.evaluate(() => {
  const stage = document.getElementById('stage');
  if (stage) { stage.classList.remove('hidden'); stage.style.display = ''; stage.style.zIndex = '6'; }
  const mpt = document.getElementById('mpt');
  if (mpt) mpt.style.zIndex = '6';
  for (const id of ['title', 'warning', 'pages', 'ident', 'logo', 'gate']) {
    const e = document.getElementById(id);
    if (e) { e.classList.add('hidden'); e.style.display = 'none'; }
  }
});

async function poseBehind() {
  await p.evaluate(() => {
    const T = window.__mpTown;
    try { T.setDay(0.55); } catch (e) {}
    try { T.setWeather('clear', true); } catch (e) {}
    try { T.setFp(false); } catch (e) {}
    // Open field used by the wildlife proofs — not inside a building
    const x = 40, z = 250;
    try { T.setPos(x, z); } catch (e) { T.me.x = x; T.me.z = z; }
    const yaw = 0.35;
    T.me.ry = yaw;
    try { T.camYaw(yaw); } catch (e) {}
    try { T.setLook(yaw, 0.08); } catch (e) {}
    try { T.setCam(yaw, 0.12, 2.2); } catch (e) {}
    for (const el of document.querySelectorAll('.toast, #toast, #mpt .toast, #mpt .chatui')) {
      if (el) { el.style.display = 'none'; el.classList.add('hidden'); }
    }
    if (!T.__bagCam) {
      T.__or = T.renderer.render.bind(T.renderer);
      T.renderer.render = (sc, cm) => {
        const me = T.me;
        const y = yaw;
        const dist = 2.15;
        const hx = me.x, hz = me.z, hy = (me.y || 0) + 1.42;
        cm.position.set(hx - Math.sin(y) * dist, hy + 0.22, hz - Math.cos(y) * dist);
        cm.lookAt(hx, hy - 0.05, hz);
        cm.updateMatrixWorld();
        T.__or(sc, cm);
      };
      T.__bagCam = true;
    }
    try { T.renderer.render(T.scene, T.getCamera()); } catch (e) {}
  });
  await p.waitForTimeout(700);
}

async function wear(color, accent, mat, style) {
  const info = await p.evaluate(async ({ color, accent, mat, style }) => {
    const ls = JSON.parse(localStorage.getItem('atq3_save') || '{}');
    ls.bagColor = color; ls.bagAccent = accent; ls.bagMat = mat; ls.bagStyle = style;
    delete ls.bagColorHex; delete ls.bagAccentHex; ls.bagMatchOutfit = false;
    localStorage.setItem('atq3_save', JSON.stringify(ls));
    try { if (window.__atq && window.__atq.save) Object.assign(window.__atq.save, ls); } catch (e) {}
    const T = window.__mpTown;
    if (T && T.applyShopBag) await T.applyShopBag();
    const av = T && T.me && T.me.av;
    const bag = av && av.look && av.look.acc && av.look.acc.bag;
    const cols = [];
    const meshes = (av && av.acc && av.acc.bag) || (av && av._shopBag && av._shopBag.children) || [];
    const list = Array.isArray(meshes) ? meshes : [];
    for (const m of list) {
      const mat = m && m.material;
      if (mat && mat.color) cols.push('#' + mat.color.getHexString());
    }
    return { bagC: bag && bag.c, bagC2: bag && bag.c2, bagMat: bag && bag.mat, cols, n: list.length };
  }, { color, accent, mat, style });
  return info;
}

const shots = [];
for (const L of LOOKS) {
  const info = await wear(L.color, L.accent, L.mat, L.style);
  console.log(tag, 'ingame', L.color, info);
  await poseBehind();
  await p.waitForTimeout(800);
  await poseBehind();
  const path = `${OUT}/${tag}_${L.file}.png`;
  await p.screenshot({ path, fullPage: false });
  shots.push(path);
}

const cleanErrs = errs.filter(e => !/supabase|realtime|websocket|Failed to load resource|AbortError/i.test(e));
console.log(tag, 'ingame shots', shots);
console.log(tag, 'ingame errors', cleanErrs.slice(0, 8));
try { await p.evaluate(() => window.__mpTown && window.__mpTown.exit && window.__mpTown.exit()); } catch (e) {}
await b.close();
if (!shots.length) throw new Error('no in-game shots');
