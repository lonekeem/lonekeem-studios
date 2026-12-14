// Free-for-all (online). Lone Keem Studios.
// Up to 8 players, bots fill empty slots. First to 30 kills, or the most kills after 10 minutes.
// A few zombies roam and attack everyone; only player kills score. Respawn is about 2 seconds
// with spawn protection, away from enemies. Guns, ammo and reloads are the town's.
// Host (lowest player id) owns scores, bots and zombies. Room prefix: w-ffa.
// Phone: shared geometries and materials, no PointLights, dispose on exit, CanvasTextures keep their CPU copy.
import * as THREE from 'three';
import { pickMap } from './maps.js';
import { createFfaSfx } from './sfx.js';
import { DEFAULT_GUN, loadoutList } from './loadout.js';
import { grantMatchRewards } from './rewards.js';
import { createBotCrowd } from '../botChars.js';

export const RULES = { MAX: 8, KILLS: 30, TIME: 600, RESPAWN: 2, PROT: 2.5, ZEDS: 5 };
export const isFfaRoom = room => /^(w-ffa|test-ffa|w-test-ffa)/i.test(String(room || ''));

const FAST = () => { try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /(?:\?|&)ffaFast=1(?:&|$)/.test(location.search); } catch (e) { return false; } };
const BOT_NAMES = ['Ace', 'Nova', 'Brick', 'Lux', 'Vex', 'Juno', 'Pike'];
const BOT_GUNS = ['rifle', 'pistol', 'smg', 'shotgun', 'rifle', 'revolver', 'smg'];
const BOT_COLORS = ['#3d7dff', '#ff5a3c', '#ffd23a', '#3dcc7a', '#c56bff', '#ff8a1e', '#4ad4d4'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = s => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

let G = null;
function shared() {
  if (G) return G;
  const geo = {
    body: new THREE.CapsuleGeometry(0.28, 0.72, 4, 8),
    head: new THREE.SphereGeometry(0.16, 10, 8),
    arm: new THREE.CapsuleGeometry(0.07, 0.32, 3, 6),
    pod: new THREE.BoxGeometry(1.15, 1, 1.15),
    zbody: new THREE.CapsuleGeometry(0.26, 0.5, 4, 8),
  };
  const mat = {
    bot: BOT_COLORS.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05 })),
    skin: new THREE.MeshStandardMaterial({ color: '#e6d2b5', roughness: 0.7 }),
    z: new THREE.MeshStandardMaterial({ color: '#6d8f45', roughness: 0.82 }),
    zh: new THREE.MeshStandardMaterial({ color: '#c5c0b0', roughness: 0.75 }),
    eye: new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.4 }),
    pod: [
      new THREE.MeshStandardMaterial({ color: '#e6c14a', metalness: 0.35, roughness: 0.42 }),
      new THREE.MeshStandardMaterial({ color: '#d5d8e0', metalness: 0.4, roughness: 0.45 }),
      new THREE.MeshStandardMaterial({ color: '#c4844a', metalness: 0.28, roughness: 0.5 }),
    ],
  };
  G = { geo, mat };
  return G;
}
function freeShared() {
  if (!G) return;
  for (const g of Object.values(G.geo)) g.dispose();
  for (const m of Object.values(G.mat)) { if (Array.isArray(m)) m.forEach(x => x.dispose()); else m.dispose(); }
  G = null;
}
function mesh(geo, mat, x, y, z) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = false; return m; }

const CSS = `
#ffaTop{position:absolute;left:50%;top:4px;transform:translateX(-50%);z-index:31;pointer-events:none;text-align:center;color:#fff;font:800 14px/1.25 system-ui,sans-serif;text-shadow:0 2px 4px #000}
#ffaTop b{font:900 20px/1 system-ui,sans-serif;letter-spacing:.04em}
#ffaFeed{position:absolute;right:8px;top:78px;z-index:31;display:flex;flex-direction:column;gap:3px;align-items:flex-end;pointer-events:none;max-width:240px}
#ffaFeed div{background:#000b;color:#fff;font:600 11px system-ui;padding:3px 8px;border-radius:8px}
#ffaHit{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;z-index:29;pointer-events:none;display:none}
#ffaHit:before,#ffaHit:after{content:'';position:absolute;background:#fff;box-shadow:0 0 2px #000}
#ffaHit:before{left:8px;top:0;width:2px;height:18px}#ffaHit:after{top:8px;left:0;height:2px;width:18px}
#ffaHit.head:before,#ffaHit.head:after{background:#ff4040}
#ffaExit{position:absolute;left:8px;top:6px;z-index:33;padding:6px 10px;border-radius:10px;border:1px solid #fff5;background:#24143acc;color:#fff;font:800 11px system-ui}
#ffaLoad,#ffaRes{position:fixed;inset:0;z-index:280;display:none;align-items:center;justify-content:center;background:#12081ccc;font-family:system-ui,sans-serif;color:#fff}
#ffaLoad .card,#ffaRes .card{width:min(520px,94vw);max-height:88vh;overflow:auto;background:linear-gradient(#2a1848,#140c22);border:2px solid #b57bff;border-radius:16px;padding:12px 14px;box-shadow:0 0 28px #6a2cff55}
#ffaLoad h2,#ffaRes h2{margin:0 0 4px;text-align:center;font:900 22px system-ui;letter-spacing:.08em;color:#f3e6ff}
#ffaLoad p,#ffaRes p{margin:0 0 8px;text-align:center;font:600 13px system-ui;opacity:.9}
#ffaGuns{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#ffaGuns button{min-height:42px;border-radius:10px;border:2px solid #fff3;background:#1b1030;color:#fff;font:700 12px system-ui;text-align:left;padding:6px 8px}
#ffaGuns button.on{border-color:#e6c14a;background:#3a2460}
#ffaLoad .go,#ffaRes button{display:block;margin:10px auto 0;min-width:160px;min-height:44px;border-radius:12px;border:0;background:#7a3cff;color:#fff;font:900 16px system-ui;letter-spacing:.06em}
#ffaRes .pay{text-align:center;font:900 18px system-ui;color:#b6ff9a;margin:6px 0}
#ffaRes .cos{font:600 12px system-ui;margin:2px 0;padding:4px 6px;border-radius:8px;background:#0005}
#ffaRes .cos.new{color:#ffe08a}
#ffaRes .row{display:flex;gap:8px;justify-content:center}
body.mpffa #obj,body.mpffa #mini,body.mpffa #hudr2,body.mpffa #mpt .chatui,body.mpffa #prompt,body.mpffa #mpt .infbar,body.mpffa .actTut,body.mpffa #townTutRing{display:none!important}
body.ffa-ceremony #xhair,body.ffa-ceremony #wbar,body.ffa-ceremony #toast{display:none!important}
`;

export function attachFfa(ctx) {
  const { scene, net, me, remotes, col, toast, aud } = ctx;
  const mount = ctx.root;
  const SFX = createFfaSfx(() => aud && aud.ctx);
  const fast = FAST();
  const killLimit = fast ? 1 : RULES.KILLS;
  const matchLen = fast ? 90 : RULES.TIME;
  const myId = () => net.id;
  const send = e => { try { net.evt(e); } catch (err) { /* net */ } };
  const humans = () => [myId(), ...[...((net.peers && net.peers.keys()) || [])]].filter((id, i, a) => id && a.indexOf(id) === i).sort();
  const isHost = () => humans()[0] === myId();

  let on = false, built = false, phase = 'off', gun = DEFAULT_GUN, endsAt = 0, podiumAt = 0, loadAt = 0;
  let map = null, cols = [], spawns = [], podiumPos = null;
  const bots = [], zeds = [], plates = [], pods = [];
  const scores = {}, reached = {};
  const died = new Set();
  let lastHitBy = null, downSent = false, hitT = 0, paid = false, lastRewards = null, matchN = 0, snap = null;
  const addedGuns = [];
  let crowd = null; // realistic bots: creator characters holding real guns (botChars.js)
  const crowdOn = () => { if (!crowd) crowd = createBotCrowd({ scene, aud, salt: 4242 + matchN, gun: 'rifle' }); return crowd; };
  const hiddenTown = [], offCols = [], hiddenInst = [];
  const _m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Sphere(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

  if (!document.getElementById('ffa-css')) { const s = document.createElement('style'); s.id = 'ffa-css'; s.textContent = CSS; document.head.append(s); }
  const D = {};
  const div = (id, html) => { const e = document.createElement('div'); e.id = id; if (html) e.innerHTML = html; mount.append(e); D[id] = e; return e; };
  div('ffaTop', '<b>FREE-FOR-ALL</b><div class="s"></div>');
  div('ffaFeed');
  div('ffaHit');
  const exitBtn = document.createElement('button'); exitBtn.id = 'ffaExit'; exitBtn.type = 'button'; exitBtn.textContent = 'Exit'; mount.append(exitBtn); D.ffaExit = exitBtn;
  div('ffaLoad'); div('ffaRes');
  exitBtn.addEventListener('click', e => { e.stopPropagation(); ctx.exitTown && ctx.exitTown(); });
  for (const k of ['ffaLoad', 'ffaRes', 'ffaExit']) D[k].addEventListener('pointerdown', e => e.stopPropagation());

  const nameOf = id => {
    if (id === myId()) return ctx.myName() || 'You';
    const b = bots.find(q => q.id === id); if (b) return b.name;
    const r = remotes.get(id); if (r && r.name) return r.name;
    const p = net.peers && net.peers.get(id); return (p && p.name) || 'Player';
  };
  const feed = html => { const d = document.createElement('div'); d.innerHTML = html; D.ffaFeed.prepend(d); while (D.ffaFeed.children.length > 5) D.ffaFeed.lastChild.remove(); setTimeout(() => { try { d.remove(); } catch (e) { /* gone */ } }, 6000); };
  const flashHit = head => { D.ffaHit.classList.toggle('head', !!head); D.ffaHit.style.display = 'block'; hitT = 0.12; SFX.hit(); };

  function inArena(x, z, pad = 0.6) {
    if (!map) return false;
    return Math.abs(x - map.origin.x) < map.half + pad && Math.abs(z - map.origin.z) < map.half + pad;
  }
  function blocks(c) { return c && c.active !== false && c.h == null; }
  function solid(x, z, r = 0.3) {
    if (!map) return false;
    return map.arena.colliders.some(c => blocks(c) && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r);
  }
  function tryMove(ent, dx, dz, r = 0.34) {
    const H = map.half - 1.4, ox = map.origin.x, oz = map.origin.z;
    if (!solid(ent.x + dx, ent.z, r)) ent.x += dx;
    if (!solid(ent.x, ent.z + dz, r)) ent.z += dz;
    ent.x = Math.max(ox - H, Math.min(ox + H, ent.x));
    ent.z = Math.max(oz - H, Math.min(oz + H, ent.z));
  }
  function living() {
    const L = [];
    if (me.dead <= 0) L.push({ id: myId(), x: me.x, z: me.z, prot: me.prot > 0 });
    for (const r of remotes.values()) if (r && r.av && !(r.dead > 0)) L.push({ id: r.id, x: r.x, z: r.z, prot: !!(r.prot > 0) });
    for (const b of bots) if (!b.dead && b.hp > 0) L.push({ id: b.id, x: b.x, z: b.z, prot: b.prot > 0, bot: true });
    return L;
  }
  function pickSpawn(selfId) {
    const foes = living().filter(p => p.id !== selfId && !p.prot);
    let best = spawns[0], bd = -1;
    for (const s of spawns) {
      let d = foes.length ? 1e9 : 50;
      for (const f of foes) d = Math.min(d, Math.hypot(f.x - s.x, f.z - s.z));
      if (d > bd) { bd = d; best = s; }
    }
    return best || { x: map.origin.x, z: map.origin.z };
  }

  function hideTown() {
    const skip = new Set();
    try { if (me.av && me.av.root) skip.add(me.av.root); for (const r of remotes.values()) if (r.av && r.av.root) skip.add(r.av.root); if (map && map.arena.group) skip.add(map.arena.group); } catch (e) { /* av */ }
    const walk = o => {
      if (skip.has(o) || o.isCamera || o.isLight) return;
      if ((o.isMesh || o.isInstancedMesh) && o.visible && o.geometry && !o.isSkinnedMesh) {
        const g = o.geometry; if (!g.boundingSphere) try { g.computeBoundingSphere(); } catch (err) { /* geo */ }
        if (o.isInstancedMesh) {
          let n = 0;
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, _m4); _p.setFromMatrixPosition(_m4).applyMatrix4(o.matrixWorld);
            if (_p.y < 8 && inArena(_p.x, _p.z)) { hiddenInst.push([o, i, _m4.clone()]); o.setMatrixAt(i, ZERO); n++; }
          }
          if (n) o.instanceMatrix.needsUpdate = true;
        } else if (g.boundingSphere) {
          _s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
          if (_s.radius < 24 && _s.center.y < 8 && inArena(_s.center.x, _s.center.z)) { o.visible = false; hiddenTown.push(o); }
        }
      }
      for (const c of o.children) walk(c);
    };
    for (const c of scene.children) walk(c);
    try {
      for (const c of col.list) {
        if (!c.active || c.tag === 'ph') continue;
        const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
        if (inArena(cx, cz, -0.2) && (c.x1 - c.x0) < 30 && (c.z1 - c.z0) < 30) { col.set(c, false); offCols.push(c); }
      }
    } catch (e) { /* col */ }
  }
  function restoreTown() {
    for (const o of hiddenTown) o.visible = true;
    const touched = new Set();
    for (const [o, i, m] of hiddenInst) { o.setMatrixAt(i, m); touched.add(o); }
    for (const o of touched) o.instanceMatrix.needsUpdate = true;
    for (const c of offCols) try { col.set(c, true); } catch (e) { /* col */ }
    hiddenTown.length = 0; hiddenInst.length = 0; offCols.length = 0;
  }

  function buildWorld() {
    if (built) return;
    built = true; shared();
    const spec = pickMap('studio');
    map = spec.build(scene);
    try { const hs = spec.register(col, map.arena); for (const h of hs) if (h) cols.push(h); } catch (e) { console.warn('[ffa] colliders', e); }
    try { map.arena.openGate(); } catch (e) { /* gate */ }
    hideTown();
    try { ctx.grassScan && ctx.grassScan(map.arena.group); } catch (e) { /* grass */ }
    const A = map.arena;
    spawns = (A.hiderSpawns || []).map(v => ({ x: v.x, z: v.z }));
    if (!spawns.length) spawns = [{ x: A.center.x, z: A.center.z }];
    podiumPos = { x: map.origin.x, z: map.origin.z + 14, y: map.origin.y };
    const { geo, mat } = G;
    for (let i = 0; i < 3; i++) {
      const p = mesh(geo.pod, mat.pod[i], 0, 0.2 + i * 0.02, 0); p.visible = false; p.scale.y = 0.28 + (2 - i) * 0.16; scene.add(p); pods.push(p);
    }
  }
  function fighter(colorIdx, zombie) {
    const { geo, mat } = shared();
    const root = new THREE.Group();
    if (zombie) {
      root.add(mesh(geo.zbody, mat.z, 0, 0.7, 0));
      root.add(mesh(geo.head, mat.zh, 0, 1.22, 0.04));
      root.add(mesh(geo.head, mat.eye, 0.06, 1.26, 0.16).scale.setScalar(0.28));
      root.add(mesh(geo.head, mat.eye, -0.06, 1.26, 0.16).scale.setScalar(0.28));
    } else {
      root.add(mesh(geo.body, mat.bot[colorIdx % mat.bot.length], 0, 0.85, 0));
      root.add(mesh(geo.head, mat.skin, 0, 1.5, 0));
      const aL = mesh(geo.arm, mat.bot[colorIdx % mat.bot.length], 0.32, 1.05, 0); aL.rotation.z = 0.5; root.add(aL);
      const aR = mesh(geo.arm, mat.bot[colorIdx % mat.bot.length], -0.32, 1.05, 0); aR.rotation.z = -0.5; root.add(aR);
    }
    scene.add(root);
    return root;
  }
  function plate(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 10, 256, 44);
    g.fillStyle = '#fff'; g.font = '700 28px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(text).slice(0, 16), 128, 32);
    const tex = new THREE.CanvasTexture(c); tex.userData.keepCpu = true; tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(1.5, 0.38, 1); scene.add(sp);
    const rec = { sp, tex }; plates.push(rec); return rec;
  }

  function ensureBots() {
    const need = Math.max(0, RULES.MAX - humans().length);
    while (bots.length < need) {
      const i = bots.length;
      const b = { id: 'bot' + (i + 1), name: 'Bot ' + BOT_NAMES[i % BOT_NAMES.length], hp: 100, dead: false, prot: RULES.PROT, x: 0, z: 0, ry: 0, mag: 12, cd: 0.4 + i * 0.05, reload: 0, root: null, tag: null, sh: 0 };
      b.root = crowdOn().get(b.id, { slot: i, gun: BOT_GUNS[i % BOT_GUNS.length], fallback: () => fighter(i, false) }).root;
      const s = spawns[(i + 1) % spawns.length]; b.x = s.x; b.z = s.z; bots.push(b);
    }
    while (bots.length > need) { const b = bots.pop(); if (crowd) crowd.drop(b.id); else if (b.root) scene.remove(b.root); }
  }
  function ensureZeds() {
    const want = fast ? 5 : (4 + (matchN % 3));
    while (zeds.length < Math.min(6, Math.max(4, want))) {
      const i = zeds.length;
      const s = spawns[(spawns.length - 1 - i) % spawns.length];
      zeds.push({ id: 'z' + (i + 1), hp: 70, alive: true, x: s.x, z: s.z, ry: 0, cd: 0.6, root: fighter(0, true) });
    }
  }

  function ranked() {
    const ids = [...humans(), ...bots.map(b => b.id)];
    ids.sort((a, b) => (scores[b] || 0) - (scores[a] || 0) || (reached[a] || 1e15) - (reached[b] || 1e15) || nameOf(a).localeCompare(nameOf(b)));
    return ids;
  }
  function timeLeft() { return phase === 'live' ? Math.max(0, (endsAt - performance.now()) / 1000) : (phase === 'loadout' ? matchLen : 0); }

  function award(by, who) {
    if (phase !== 'live' || !by || by === who || died.has(who)) return;
    died.add(who);
    scores[by] = (scores[by] || 0) + 1;
    reached[by] = performance.now();
    const mine = by === myId();
    feed('<b>' + esc(nameOf(by)) + '</b> eliminated ' + esc(nameOf(who)));
    if (mine) SFX.kill();
    if (who === myId()) SFX.down();
    const top = scores[by];
    if (top >= killLimit || timeLeft() <= 0) finish('kills');
  }
  function finish(why) {
    if (phase !== 'live') return;
    phase = 'podium'; podiumAt = performance.now() + (fast ? 6000 : 6500);
    const order = ranked();
    const p = podiumPos || { x: me.x, z: me.z, y: 0 };
    const heights = [0.62, 0.38, 0.22];
    pods.forEach((m, i) => {
      const id = order[i]; m.visible = !!id;
      if (!id) return;
      const side = i === 0 ? 0 : (i === 1 ? -1.8 : 1.8);
      const h = heights[i];
      const x = p.x + side, z = p.z + (i === 0 ? 0 : 0.15);
      m.scale.set(1.15, h, 1.15);
      m.position.set(x, (p.y || 0) + h * 0.5, z);
      m.userData.slot = { id, x, z, y: (p.y || 0) + h };
    });
    for (const b of bots) b.root.visible = order.slice(0, 3).includes(b.id);
    for (const z of zeds) z.root.visible = false;
    try { ctx.setFp && ctx.setFp(false); } catch (e) { /* cam */ }
    for (const rec of plates) { try { scene.remove(rec.sp); rec.tex.dispose(); rec.sp.material.dispose(); } catch (e) { /* gl */ } }
    plates.length = 0;
    order.slice(0, 3).forEach((id, i) => {
      const slot = pods[i] && pods[i].userData.slot; if (!slot) return;
      const rec = plate((i === 0 ? '1st ' : i === 1 ? '2nd ' : '3rd ') + nameOf(id));
      rec.sp.position.set(slot.x, slot.y + 2.05, slot.z);
    });
    try { const P = me.av && me.av.motion; if (P && P.play) P.play('Idle_Loop', { force: true, fade: 0 }); } catch (e) { /* pose */ }
    toast(why === 'time' ? 'Time. Top kills win.' : (nameOf(order[0]) + ' wins'), 2.4);
    SFX.win();
    placeActors();
  }
  function showResults() {
    phase = 'results';
    const order = ranked();
    const meI = Math.max(0, order.indexOf(myId()));
    const place = meI + 1;
    const mvp = place === 1;
    if (!paid) {
      paid = true;
      try {
        lastRewards = grantMatchRewards({ mode: 'ffa', won: mvp, kills: scores[myId()] || 0, mvp, place, matchId: (ctx.room || '') + ':' + matchN });
      } catch (e) { console.warn('[ffa] rewards', e); lastRewards = { cash: 0, xp: 0, unlocks: [], track: [], place, kills: scores[myId()] || 0 }; }
    }
    const R = lastRewards || { cash: 0, xp: 0, unlocks: [], track: [], place, kills: scores[myId()] || 0 };
    const rows = order.slice(0, 8).map((id, i) => '<div>' + (i + 1) + '. <b>' + esc(nameOf(id)) + '</b> · ' + (scores[id] || 0) + ' kills' + (id === myId() ? ' (you)' : '') + '</div>').join('');
    const fresh = new Set((R.unlocks || []).map(u => u.id));
    const cos = (R.track || []).map(c => '<div class="cos' + (fresh.has(c.id) ? ' new' : '') + '">' + (c.unlocked ? 'Unlocked' : (c.have + '/' + c.need)) + ' · ' + esc(c.name) + ' · ' + esc(c.blurb) + (fresh.has(c.id) ? ' · NEW' : '') + '</div>').join('');
    D.ffaRes.innerHTML = '<div class="card"><h2>' + (mvp ? 'YOU WIN' : ('PLACE ' + place)) + '</h2><p>' + esc(nameOf(order[0])) + ' takes the pit</p>' + rows
      + '<div class="pay">+$' + (R.cash | 0) + ' cash · +' + (R.xp | 0) + ' XP</div>' + cos
      + '<div class="row"><button type="button" id="ffaAgain">Play again</button><button type="button" id="ffaLeave">Exit</button></div></div>';
    D.ffaRes.style.display = 'flex';
    const again = D.ffaRes.querySelector('#ffaAgain'), leave = D.ffaRes.querySelector('#ffaLeave');
    again.addEventListener('click', e => { e.stopPropagation(); D.ffaRes.style.display = 'none'; beginRound(); });
    leave.addEventListener('click', e => { e.stopPropagation(); ctx.exitTown && ctx.exitTown(); });
  }

  function beginRound() {
    matchN++; paid = false; lastRewards = null; downSent = false; lastHitBy = null; died.clear();
    for (const k of Object.keys(scores)) delete scores[k];
    for (const k of Object.keys(reached)) delete reached[k];
    ensureBots(); ensureZeds();
    for (const b of bots) { b.hp = 100; b.dead = false; b.prot = RULES.PROT; b.mag = 12; b.reload = 0; const i = bots.indexOf(b); const s = spawns.length > 1 ? spawns[(i + 1 + matchN) % spawns.length] : pickSpawn(b.id); b.x = s.x; b.z = s.z; b.root.visible = true; } /* each bot starts on its own spawn (they used to stack on one) */
    if (fast && bots[0] && spawns[0]) {
      let x = spawns[0].x + 6, z = spawns[0].z;
      if (solid(x, z, 0.4)) { x = spawns[0].x; z = spawns[0].z + 6; }
      bots[0].x = x; bots[0].z = z; bots[0].prot = 0;
    }
    for (const z of zeds) { z.hp = 70; z.alive = true; const s = spawns[(spawns.length - 1 - zeds.indexOf(z)) % spawns.length]; z.x = s.x; z.z = s.z; z.root.visible = true; }
    for (const p of pods) p.visible = false;
    phase = 'loadout'; loadAt = performance.now() + (fast ? 1200 : 5000);
    renderLoadout();
    const s = pickSpawn(myId());
    me.x = s.x; me.z = s.z; me.hp = 100; me.dead = 0; me.prot = fast ? 0.4 : RULES.PROT;
    try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ }
    try { ctx.refill && ctx.refill(gun); } catch (e) { /* mag */ }
  }
  function renderLoadout() {
    const guns = loadoutList();
    D.ffaLoad.innerHTML = '<div class="card"><h2>FREE-FOR-ALL</h2><p>First to ' + killLimit + ' kills · ' + fmt(matchLen) + ' · bots fill the lobby. Patrol Rifle is ready if you skip this.</p><div id="ffaGuns"></div><button type="button" class="go" id="ffaPlay">PLAY</button></div>';
    D.ffaLoad.style.display = 'flex';
    const box = D.ffaLoad.querySelector('#ffaGuns');
    for (const g of guns) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.gun = g.id;
      b.innerHTML = '<b>' + esc(g.name) + '</b><br>' + g.dmg + ' dmg · ' + g.mag + ' mag';
      if (g.id === gun) b.className = 'on';
      b.addEventListener('click', e => { e.stopPropagation(); gun = g.id; try { ctx.equipLoadout && ctx.equipLoadout(g.id); } catch (err) { /* gun */ } renderLoadout(); });
      box.append(b);
    }
    D.ffaLoad.querySelector('#ffaPlay').addEventListener('click', e => { e.stopPropagation(); startLive(); });
  }
  function startLive() {
    if (phase !== 'loadout') return;
    phase = 'live'; endsAt = performance.now() + matchLen * 1000;
    D.ffaLoad.style.display = 'none';
    try { const info = ctx.equipLoadout && ctx.equipLoadout(gun); if (info && info.added && !addedGuns.includes(info.id)) addedGuns.push(info.id); } catch (e) { /* gun */ }
    try { ctx.refill && ctx.refill(gun); } catch (e) { /* mag */ }
    toast('First to ' + killLimit + ' · ' + fmt(matchLen), 2.2);
  }

  function rayHit(ray, maxT) {
    let best = null;
    const test = (id, x, z, baseY, h, kind, alive) => {
      if (!alive) return;
      const o = ray.origin, d = ray.direction;
      const ox = o.x - x, oz = o.z - z, a = d.x * d.x + d.z * d.z;
      if (a < 1e-8) return;
      const b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - 0.42 * 0.42, disc = b * b - 4 * a * c;
      if (disc < 0) return;
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t < (ray.near || 0) + 0.05 || t > maxT) return;
      const y = o.y + d.y * t;
      if (y < baseY || y > baseY + h) return;
      if (!best || t < best.t) best = { t, id, kind, head: y > baseY + h * 0.72 };
    };
    const y0 = map ? map.origin.y : 0;
    for (const b of bots) if (!b.dead && b.prot <= 0) test(b.id, b.x, b.z, y0, 1.7, 'bot', true);
    for (const z of zeds) if (z.alive) test(z.id, z.x, z.z, y0, 1.55, 'z', true);
    for (const r of remotes.values()) if (r && r.av && !(r.dead > 0) && !(r.prot > 0)) test(r.id, r.x, r.z, y0, 1.75, 'p', true);
    return best;
  }
  function hitTarget(hit, dmg) {
    if (!hit || phase !== 'live') return false;
    dmg = Math.max(1, Math.round(dmg));
    if (hit.kind === 'z') {
      const z = zeds.find(q => q.id === hit.id); if (!z || !z.alive) return false;
      if (isHost()) hurtZed(z, dmg); else send({ t: 'ffahit', to: z.id, dmg, by: myId(), kind: 'z' });
      flashHit(false); return true;
    }
    if (hit.kind === 'bot') {
      const b = bots.find(q => q.id === hit.id); if (!b || b.dead || b.prot > 0) return false;
      if (isHost()) hurtBot(b, dmg, myId()); else send({ t: 'ffahit', to: b.id, dmg, by: myId(), kind: 'bot' });
      flashHit(hit.head); return true;
    }
    send({ t: 'ffahit', to: hit.id, dmg, head: hit.head ? 1 : 0, by: myId(), kind: 'p' });
    flashHit(hit.head); return true;
  }
  function hurtBot(b, dmg, by) {
    if (!b || b.dead || b.prot > 0 || phase !== 'live') return;
    b.hp -= dmg;
    if (b.hp <= 0) { b.hp = 0; b.dead = true; b.respawn = performance.now() + RULES.RESPAWN * 1000; b.root.visible = false; award(by, b.id); }
  }
  function hurtZed(z, dmg) {
    if (!z || !z.alive) return;
    z.hp -= dmg;
    if (z.hp <= 0) { z.alive = false; z.root.visible = false; z.respawn = performance.now() + 3000; }
  }
  function onBoom(x, z) {
    if (phase !== 'live' || !isHost()) return;
    for (const b of bots) if (!b.dead && Math.hypot(b.x - x, b.z - z) < 6) hurtBot(b, 50, myId());
    for (const z of zeds) if (z.alive && Math.hypot(z.x - x, z.z - z) < 6) hurtZed(z, 80);
  }

  function botTick(dt) {
    if (!isHost() || phase !== 'live') return;
    const now = performance.now();
    for (const b of bots) {
      if (b.dead) { if (now >= (b.respawn || 0)) { b.dead = false; b.hp = 100; b.prot = RULES.PROT; b.mag = 12; died.delete(b.id); const s = pickSpawn(b.id); b.x = s.x; b.z = s.z; b.root.visible = true; } continue; }
      b.prot = Math.max(0, b.prot - dt);
      if (fast) { b.root.position.set(b.x, map.origin.y, b.z); continue; }
      let tgt = null, td = 1e9;
      for (const p of living()) { if (p.id === b.id || p.prot) continue; const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < td) { td = d; tgt = p; } }
      if (tgt) {
        b.ry = Math.atan2(tgt.x - b.x, tgt.z - b.z);
        const sp = td > 8 ? 4.2 : td > 2.6 ? 2.4 : 0; /* stop at arm's length: bodies never walk into each other */
        if (sp) tryMove(b, Math.sin(b.ry) * sp * dt, Math.cos(b.ry) * sp * dt);
        for (const o of bots) { if (o === b || o.dead) continue; const ox = b.x - o.x, oz = b.z - o.z, od = Math.hypot(ox, oz); if (od < 0.9) { const k = od > 1e-3 ? (0.9 - od) / od * 0.5 : 0.45; tryMove(b, od > 1e-3 ? ox * k : Math.sin(b.ry + 1.57) * k, od > 1e-3 ? oz * k : Math.cos(b.ry + 1.57) * k); } }
        if (b.reload > 0) b.reload -= dt;
        else if (b.mag <= 0) { b.reload = 1.4; b.mag = 12; }
        else { b.cd -= dt; if (b.cd <= 0 && td < 28 && !solidMid(b.x, b.z, tgt.x, tgt.z)) { b.cd = 0.48; b.mag--; const hit = Math.random() < 0.38; botShotFx(b, tgt.x, tgt.z, hit); if (hit) shootAt(b, tgt); } }
      }
      b.root.position.set(b.x, map.origin.y, b.z); b.root.rotation.y = b.ry;
    }
  }
  /** everyone sees the bot shoot: muzzle flash, recoil, tracer, gunshot (non-hosts replay it from the synced shot counter) */
  function botShotFx(b, tx, tz, hit) {
    b.sh = (b.sh || 0) + 1; if (!crowd || !map) return;
    const y = map.origin.y + (hit ? 1.2 : 0.6 + Math.random() * 1.4); const mx = hit ? 0 : (Math.random() - .5) * 1.6;
    crowd.shoot(b.id, tx + mx, y, tz + mx);
  }
  function solidMid(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz), n = Math.ceil(d / 0.9);
    for (let i = 1; i < n; i++) if (solid(x0 + dx * i / n, z0 + dz * i / n, 0.15)) return true;
    return false;
  }
  function shootAt(b, tgt) {
    if (tgt.bot) { const o = bots.find(q => q.id === tgt.id); if (o) hurtBot(o, 16, b.id); return; }
    if (tgt.id === myId()) { lastHitBy = b.id; try { ctx.hurt(16); } catch (e) { /* hurt */ } return; }
    send({ t: 'ffahit', to: tgt.id, dmg: 16, by: b.id, kind: 'p' });
  }
  function zedTick(dt) {
    if (!isHost() || phase !== 'live') return;
    const now = performance.now();
    for (const z of zeds) {
      if (!z.alive) { if (phase === 'live' && now >= (z.respawn || 0) && zeds.filter(q => q.alive).length < 6) { z.alive = true; z.hp = 70; const s = pickSpawn(z.id); z.x = s.x; z.z = s.z; z.root.visible = true; } continue; }
      let tgt = null, td = 1e9;
      for (const p of living()) { const d = Math.hypot(p.x - z.x, p.z - z.z); if (d < td) { td = d; tgt = p; } }
      if (tgt) {
        z.ry = Math.atan2(tgt.x - z.x, tgt.z - z.z);
        tryMove(z, Math.sin(z.ry) * 2.3 * dt, Math.cos(z.ry) * 2.3 * dt, 0.3);
        if (!fast && td < 1.35) { z.cd -= dt; if (z.cd <= 0) { z.cd = 0.9; if (tgt.id === myId()) { lastHitBy = null; try { ctx.hurt(14); } catch (e) { /* bite */ } } else if (tgt.bot) hurtBot(bots.find(b => b.id === tgt.id), 14, null); else send({ t: 'ffahit', to: tgt.id, dmg: 14, by: '', kind: 'bite' }); } }
      }
      z.root.position.set(z.x, map.origin.y, z.z); z.root.rotation.y = z.ry;
    }
  }
  function placeActors() {
    const showPod = phase === 'podium' || phase === 'results';
    for (const b of bots) {
      if (!showPod) { b.root.visible = !b.dead && (phase === 'live' || phase === 'loadout'); b.root.position.set(b.x, map.origin.y, b.z); b.root.rotation.y = b.ry; continue; }
      const slot = pods.map(p => p.userData.slot).find(s => s && s.id === b.id);
      b.root.visible = !!slot; if (slot) { b.root.position.set(slot.x, slot.y, slot.z); b.root.rotation.y = Math.PI; }
    }
    if (showPod && me.av && me.av.root) {
      const slot = pods.map(p => p.userData.slot).find(s => s && s.id === myId());
      if (slot) { me.x = slot.x; me.z = slot.z; me.ry = Math.PI; me.av.root.visible = true; me.av.root.position.set(slot.x, slot.y, slot.z); me.av.root.rotation.y = Math.PI; }
    }
    for (const r of remotes.values()) {
      if (!showPod || !r.av || !r.av.root) continue;
      const slot = pods.map(p => p.userData.slot).find(s => s && s.id === r.id);
      if (slot) { r.av.root.visible = true; r.av.root.position.set(slot.x, slot.y, slot.z); }
    }
  }
  function hud() {
    const mine = scores[myId()] || 0;
    const order = ranked();
    const lead = order[0];
    const lk = scores[lead] || 0;
    const line = mine >= lk && mine > 0 ? ('YOU ' + mine + ' · LEAD') : ('YOU ' + mine + ' · LEADER ' + lk + ' ' + (lead ? nameOf(lead) : ''));
    D.ffaTop.querySelector('b').textContent = 'FREE-FOR-ALL';
    D.ffaTop.querySelector('.s').textContent = line + ' · ' + fmt(timeLeft());
    if (hitT > 0) { hitT -= 0.016; if (hitT <= 0) D.ffaHit.style.display = 'none'; }
  }
  function sweepTownZeds() {
    try {
      const Z = ctx.getZ && ctx.getZ(); if (!Z || !Z.zombies) return;
      for (const z of Z.zombies) {
        if (z.dead) continue;
        const p = z.root.position;
        if (Math.hypot(p.x - map.origin.x, p.z - map.origin.z) < map.half + 8) { z.root.visible = false; try { Z.hurt(z, 99999, new THREE.Vector3(1, 0, 0), {}); } catch (e) { /* z */ } }
      }
    } catch (e) { /* z */ }
  }

  let sendT = 0;
  function update(dt) {
    if (!on) return;
    if (phase === 'loadout' && performance.now() >= loadAt) startLive();
    if (phase === 'live' && isHost() && timeLeft() <= 0) finish('time');
    if (phase === 'podium' && performance.now() >= podiumAt) showResults();
    botTick(dt); zedTick(dt); placeActors(); hud(); sweepTownZeds();
    if (crowd) { try { crowd.update(dt, me); } catch (e) { /* bots */ } }
    if (isHost() && (phase === 'live' || phase === 'loadout')) {
      sendT -= dt;
      if (sendT <= 0) {
        sendT = 0.35;
        send({ t: 'ffastate', ph: phase, left: Math.round(timeLeft() * 1000), sc: scores, rc: reached, n: matchN,
          b: bots.map(b => ({ id: b.id, name: b.name, x: +b.x.toFixed(2), z: +b.z.toFixed(2), ry: +b.ry.toFixed(2), hp: b.hp | 0, dead: b.dead ? 1 : 0, s: b.sh | 0 })),
          z: zeds.map(z => ({ id: z.id, x: +z.x.toFixed(2), z: +z.z.toFixed(2), ry: +z.ry.toFixed(2), alive: z.alive ? 1 : 0 })) });
      }
    }
  }
  function camHook(cam) {
    document.body.classList.toggle('ffa-ceremony', phase === 'podium' || phase === 'results');
    if (phase !== 'podium' && phase !== 'results') return;
    const p = podiumPos; if (!p || !cam) return;
    cam.position.set(p.x, (p.y || 0) + 1.9, p.z + 5.2);
    cam.lookAt(p.x, (p.y || 0) + 1.45, p.z);
    cam.updateMatrixWorld();
  }
  function onEvt(e) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('ffa')) return false;
    if (!on) return true;
    if (e.t === 'ffahit') {
      if (e.to === myId() && phase === 'live' && me.dead <= 0 && me.prot <= 0 && e.kind !== 'z') {
        lastHitBy = e.by || null;
        try { ctx.hurt(e.dmg || 10); } catch (err) { /* hurt */ }
      } else if (isHost()) {
        if (e.kind === 'bot') hurtBot(bots.find(b => b.id === e.to), e.dmg || 10, e.by);
        else if (e.kind === 'z') hurtZed(zeds.find(z => z.id === e.to), e.dmg || 10);
      }
      return true;
    }
    if (e.t === 'ffadie' && isHost()) { award(e.by, e.who || e.from); return true; }
    if (e.t === 'ffalive') { died.delete(e.who); return true; }
    if (e.t === 'ffastate' && !isHost()) {
      if (e.n && e.n !== matchN && phase === 'off') return true;
      if (phase === 'live' || phase === 'loadout') {
        Object.assign(scores, e.sc || {}); Object.assign(reached, e.rc || {});
        for (const q of e.b || []) { const b = bots.find(x => x.id === q.id); if (b) { b.x = q.x; b.z = q.z; b.ry = q.ry; b.hp = q.hp; b.dead = !!q.dead; if (q.name) b.name = q.name; if (q.s != null) { const n = q.s | 0; if (n > (b.sh | 0) && (b.sh | 0) > 0 && !b.dead && crowd && map) { const a = b.ry || 0; crowd.shoot(b.id, b.x + Math.sin(a) * 14, map.origin.y + 1.1, b.z + Math.cos(a) * 14); } b.sh = n; } } }
        for (const q of e.z || []) { const z = zeds.find(x => x.id === q.id); if (z) { z.x = q.x; z.z = q.z; z.ry = q.ry; z.alive = !!q.alive; } }
        if (e.ph === 'podium' && phase === 'live') finish('sync');
        else if (phase === 'live') endsAt = performance.now() + (+e.left || 0);
      }
      return true;
    }
    return true;
  }

  function start() {
    if (on) return;
    on = true; document.body.classList.add('mpffa');
    buildWorld();
    try { if (!snap && ctx.snapAmmo) snap = ctx.snapAmmo(); } catch (e) { /* ammo */ }
    const dead = ctx.deadEl;
    if (dead && dead.children[0]) dead.children[0].textContent = 'Down';
    if (dead && dead.children[2]) dead.children[2].textContent = 'Back in 2 seconds';
    beginRound();
  }
  function dispose() {
    if (!on && !built) return;
    on = false; phase = 'off';
    document.body.classList.remove('mpffa');
    document.body.classList.remove('ffa-ceremony');
    try { ctx.restoreAmmo && ctx.restoreAmmo(snap, addedGuns); } catch (e) { /* ammo */ }
    if (crowd) { try { crowd.dispose(); } catch (e) { /* bots */ } crowd = null; } else for (const b of bots) if (b.root) scene.remove(b.root);
    for (const z of zeds) if (z.root) scene.remove(z.root);
    bots.length = 0; zeds.length = 0;
    for (const p of pods) { scene.remove(p); }
    pods.length = 0;
    for (const rec of plates) { try { scene.remove(rec.sp); rec.tex.dispose(); rec.sp.material.dispose(); } catch (e) { /* gl */ } }
    plates.length = 0;
    for (const k of Object.keys(D)) { try { D[k].remove(); } catch (e) { /* dom */ } delete D[k]; }
    try { ctx.grassUnscan && ctx.grassUnscan(map && map.arena.group); } catch (e) { /* grass */ }
    for (const c of cols) try { col.set(c, false); } catch (e) { /* col */ }
    cols = [];
    restoreTown();
    try { map && map.arena && map.arena.dispose(); } catch (e) { /* arena */ }
    map = null; built = false; freeShared();
  }

  if (ctx.autoStart) start();

  return {
    active: () => on,
    dispose, update, camHook, onEvt, rayHit, hitTarget, onBoom,
    blockFire: () => on && phase !== 'live',
    freezeMove: () => on && phase !== 'live',
    holdDead: () => on && (phase === 'podium' || phase === 'results'),
    takeSpawn: () => {
      if (!on || phase !== 'live') return null;
      downSent = false; lastHitBy = null; died.delete(myId());
      if (!isHost()) send({ t: 'ffalive', who: myId() });
      try { ctx.refill && ctx.refill(gun); } catch (e) { /* mag */ }
      const s = pickSpawn(myId());
      return { x: s.x, z: s.z };
    },
    noteDown: () => {
      if (!on || phase !== 'live' || downSent) return;
      downSent = true;
      const by = lastHitBy; lastHitBy = null;
      if (!by) { feed('A zombie got you'); SFX.down(); return; }
      if (isHost()) award(by, myId());
      else send({ t: 'ffadie', by, who: myId() });
    },
    debugKill() { if (!fast) return false; const b = bots.find(x => !x.dead); if (!b) return false; hurtBot(b, 500, myId()); return true; },
    state: () => ({
      ph: phase, myKills: scores[myId()] || 0, fast,
      leader: (() => { const id = ranked()[0]; return { id, k: scores[id] || 0, name: id ? nameOf(id) : '' }; })(),
      bots: bots.map(b => ({ id: b.id, name: b.name, x: b.x, z: b.z, alive: !b.dead && b.hp > 0, hp: b.hp })),
      zombies: zeds.filter(z => z.alive).length,
      me: { x: me.x, z: me.z, hp: me.hp, prot: me.prot },
      podium: phase === 'podium' || phase === 'results',
      results: phase === 'results',
      rewards: lastRewards,
      gun,
    }),
  };
}
