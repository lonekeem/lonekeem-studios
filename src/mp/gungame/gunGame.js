// Gun Game — free-for-all, up to 8 players, bots fill empty slots.
// Host (lowest id) owns tiers, kills and the clock. Everyone else renders that state.
// The map comes from the registry (maps.js). Walls are the arena colliders registered
// on the town grid, so players cannot walk through them.
// Phone budget: one shared capsule + a handful of shared materials, no PointLights,
// nothing cloned into userData, everything disposed on exit.
import * as THREE from 'three';
import { WEAPONS } from '../../game/data.js';
import { LADDER, GG, weaponAt, tierLabel, onKill, pickWinner, mvpOf } from './rules.js';
import { mapById } from './maps.js';
import { createGgSfx } from './sfx.js';
import { createBotCrowd, turnToward, engageBand, personalSpace } from '../botChars.js';
import { grantMatchRewards } from './rewards.js';

export { isGgRoom } from './rules.js';

const BOT_NAMES = ['Ace', 'Nova', 'Rico', 'Mira', 'Jax', 'Quinn', 'Bolt'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = s => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const devHost = () => { try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname); } catch (e) { return false; } };
const fastArm = () => devHost() && /[?&]gglocal=1/.test(location.search);

const CSS = `
#ggTop{position:absolute;left:50%;top:max(6px,env(safe-area-inset-top));transform:translateX(-50%);z-index:31;text-align:center;pointer-events:none;font-family:system-ui,sans-serif;color:#fff;text-shadow:0 2px 4px #000a;min-width:220px}
#ggTop .tm{font:900 28px/1 system-ui,sans-serif;letter-spacing:1px}
#ggTop .you{font:800 14px/1.25 system-ui,sans-serif;color:#ffe08a;margin-top:2px}
#ggTop .ld{font:700 12px/1.3 system-ui,sans-serif;opacity:.95}
#ggFeed{position:absolute;left:max(10px,env(safe-area-inset-left));top:78px;z-index:31;display:flex;flex-direction:column;gap:3px;align-items:flex-start;pointer-events:none;max-width:240px}
#ggFeed div{background:#000a;color:#fff;font:600 12px system-ui;padding:3px 8px;border-radius:8px}
#ggFeed b{color:#ffe08a}
#ggBar{position:absolute;left:calc(50% + 78px);bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:32;display:flex;gap:6px}
#ggBar button{min-width:54px;height:50px;border-radius:14px;border:2px solid #ffe08a;background:#3a2a08cc;color:#fff;font:800 11px/1.05 system-ui;padding:0 8px;touch-action:manipulation}
#ggBoard{position:absolute;left:50%;top:74px;transform:translateX(-50%);z-index:33;display:none;background:#14110acc;color:#fff;border:1px solid #ffe08a88;border-radius:12px;padding:8px 10px;min-width:240px;font:700 12px system-ui;pointer-events:auto}
#ggBoard .me{color:#ffe08a}
#ggRes{position:fixed;inset:0;z-index:9800;display:none;align-items:center;justify-content:center;background:#120e06e8;font-family:system-ui,sans-serif;color:#fff}
#ggRes .card{background:linear-gradient(#2a2418,#16130e);border:2px solid #f5a524;border-radius:18px;padding:14px 16px;min-width:min(440px,92vw);max-width:92vw;max-height:88vh;overflow:auto;text-align:center}
#ggRes h2{margin:0 0 4px;font:900 22px system-ui;color:#ffe08a;letter-spacing:.04em}
#ggRes .mvp{font:800 16px system-ui;margin:4px 0 8px}
#ggRes table{width:100%;border-collapse:collapse;font:600 12px system-ui;text-align:left}
#ggRes td{padding:3px 6px;border-bottom:1px solid #fff1}
#ggRes .me td{color:#ffe08a}
#ggRes .pay{font:900 18px system-ui;color:#b6f5a8;margin:8px 0 2px}
#ggRes .cos{font:700 12px/1.45 system-ui;color:#ffe08a;margin:4px 0}
#ggRes .cos i{font-style:normal;color:#fff}
#ggRes button{margin-top:8px;padding:10px 16px;border-radius:12px;border:2px solid #ffe08a;background:#3a2a08;color:#fff;font:800 14px system-ui}
body.mpgg #wbar,body.mpgg #hudr2,body.mpgg #mini,body.mpgg .actTut,body.mpgg #townTutRing{display:none!important}
@media (max-height:430px){#ggRes .card{display:grid;grid-template-columns:1.15fr .9fr;gap:6px 16px;align-items:center;text-align:left;padding:8px 14px;max-height:94vh}#ggRes .prize{text-align:center}#ggRes h2{font-size:18px;margin:0}#ggRes .mvp{font-size:14px;margin:2px 0 4px}#ggRes .winline{font-size:12px;margin-bottom:4px}#ggRes table{font-size:11px}#ggRes td{padding:1px 4px}#ggRes .pay{font-size:15px;margin:2px 0}#ggRes .cos{font-size:11px;margin:2px 0}#ggRes .hint{font-size:11px;opacity:.8}#ggRes button{margin-top:6px;padding:8px 12px}}
`;

export function attachGunGame(ctx) {
  const { scene, net, me, remotes, col, toast } = ctx;
  const mount = ctx.root;
  const map = mapById('film-studio');
  const SFX = createGgSfx(() => ctx.aud && ctx.aud.ctx);
  const now = () => performance.now();
  const myId = () => net.id;
  const ARM = fastArm() ? 0.4 : GG.ARM_S;

  let on = false, built = false, disposed = false;
  let arena = null;
  const cols = [];
  const spawns = [];
  const scores = new Map();
  const bots = [];
  const vis = new Map();
  const R = { ph: 'off', end: 0, win: null, n: 0, paid: false, grant: null, seq: 0, shownSeq: 0, lastKill: null };
  let armed = '', botSend = 0, stateSend = 0, deadTxt = false;
  const hiddenTown = [], offCols = [], hiddenInst = [];
  const _s = new THREE.Sphere(), _m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

  const send = e => { try { net.evt(e); } catch (err) { /* net */ } };
  const humans = () => {
    const ids = [];
    const mine = myId();
    if (mine) ids.push(mine);
    try { if (net.peers) for (const id of net.peers.keys()) if (id && id !== mine) ids.push(id); } catch (e) { /* peers */ }
    ids.sort();
    return ids;
  };
  const isHost = () => humans()[0] === myId();
  const row = id => {
    let r = scores.get(id);
    if (!r) { r = { id, name: 'Player', tier: 0, kills: 0, deaths: 0, hums: 0 }; scores.set(id, r); }
    return r;
  };
  const myTier = () => row(myId()).tier | 0;
  const nameOf = id => {
    if (id === myId()) return ctx.myName() || 'You';
    const b = bots.find(q => q.id === id); if (b) return b.name;
    const r = scores.get(id); if (r && r.name) return r.name;
    const p = remotes && remotes.get(id); if (p && p.name) return p.name;
    const n = net.peers && net.peers.get(id); return (n && n.name) || 'Player';
  };
  const allRows = () => [...scores.values()];
  const gunName = id => (WEAPONS[id] && WEAPONS[id].name) || id;
  const meleeId = id => !!(WEAPONS[id] && WEAPONS[id].type === 'melee');

  if (!document.getElementById('gg-css')) { const s = document.createElement('style'); s.id = 'gg-css'; s.textContent = CSS; document.head.appendChild(s); }
  const D = {};
  const div = (id, html, parent) => { const e = document.createElement('div'); e.id = id; if (html) e.innerHTML = html; e.style.display = 'none'; (parent || mount).appendChild(e); D[id] = e; return e; };
  div('ggTop', '<div class="tm" id="ggTime">00:00</div><div class="you" id="ggYou">1/12</div><div class="ld" id="ggLead"></div>');
  const feedEl = div('ggFeed'); feedEl.style.display = 'flex';
  div('ggBar'); div('ggBoard');
  // Results sit on document.body so they paint above the rank-up banner and toasts (those live outside #mpt).
  div('ggRes', '', document.body);
  const stop = e => { e.stopPropagation(); };
  for (const k of ['ggBar', 'ggBoard', 'ggRes']) { D[k].addEventListener('pointerdown', stop); D[k].addEventListener('touchstart', stop, { passive: true }); }
  const bar = D.ggBar; bar.style.display = 'flex';
  const boardBtn = document.createElement('button'); boardBtn.type = 'button'; boardBtn.id = 'ggBoardBtn'; boardBtn.textContent = 'Board';
  boardBtn.addEventListener('click', e => { e.stopPropagation(); const open = D.ggBoard.style.display === 'block'; D.ggBoard.style.display = open ? 'none' : 'block'; if (!open) paintBoard(); });
  bar.appendChild(boardBtn);

  function feed(html) {
    const d = document.createElement('div'); d.innerHTML = html; feedEl.prepend(d);
    while (feedEl.children.length > 5) feedEl.lastChild.remove();
    setTimeout(() => { try { d.remove(); } catch (e) { /* gone */ } }, 6000);
  }
  function paintBoard() {
    const rows = allRows().slice().sort((a, b) => (b.tier - a.tier) || ((b.kills | 0) - (a.kills | 0)));
    D.ggBoard.innerHTML = rows.map(r => '<div class="' + (r.id === myId() ? 'me' : '') + '">' + esc(r.name) + ' · ' + tierLabel(r.tier) + ' · ' + (r.kills | 0) + ' kills</div>').join('') || 'Warming up…';
  }
  function paintHud() {
    const left = (R.end - now()) / 1000;
    const you = row(myId());
    const lead = allRows().slice().sort((a, b) => (b.tier - a.tier) || ((b.kills | 0) - (a.kills | 0)))[0];
    const tm = D.ggTop.querySelector('#ggTime');
    const yu = D.ggTop.querySelector('#ggYou');
    const ld = D.ggTop.querySelector('#ggLead');
    if (R.ph === 'arm') { if (tm) tm.textContent = fmt(left); if (yu) yu.textContent = 'GET READY · ' + gunName(weaponAt(0)); if (ld) ld.textContent = 'Same guns. One kill, next gun.'; }
    else if (R.ph === 'live') {
      if (tm) tm.textContent = fmt(left);
      if (yu) yu.textContent = 'You ' + tierLabel(you.tier) + ' · ' + gunName(weaponAt(you.tier));
      if (ld) ld.textContent = lead ? ('Leader ' + lead.name + ' · ' + tierLabel(lead.tier)) : '';
    }
    if (D.ggBoard.style.display === 'block') paintBoard();
  }

  const half = map.half || 30;
  const inA = (x, z, pad = 0.6) => Math.abs(x - map.origin.x) < half + pad && Math.abs(z - map.origin.z) < half + pad;
  function clearTownInside(mine) {
    const skip = new Set([mine]);
    try { if (me.av && me.av.root) skip.add(me.av.root); for (const r of remotes.values()) if (r.av && r.av.root) skip.add(r.av.root); } catch (e) { /* avatars */ }
    scene.updateMatrixWorld(true);
    const walk = o => {
      if (!o || skip.has(o) || o.isCamera || o.isLight) return;
      if ((o.isMesh || o.isInstancedMesh) && o.visible && o.geometry && !o.isSkinnedMesh) {
        const g = o.geometry; if (!g.boundingSphere) try { g.computeBoundingSphere(); } catch (e) { /* geo */ }
        if (o.isInstancedMesh) {
          let n = 0;
          for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _m4); _p.setFromMatrixPosition(_m4).applyMatrix4(o.matrixWorld); if (_p.y < 7 && inA(_p.x, _p.z)) { hiddenInst.push([o, i, _m4.clone()]); o.setMatrixAt(i, ZERO); n++; } }
          if (n) o.instanceMatrix.needsUpdate = true;
        } else if (g.boundingSphere) { _s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (_s.radius < 24 && _s.center.y < 7 && inA(_s.center.x, _s.center.z)) { o.visible = false; hiddenTown.push(o); } }
      }
      for (const c of o.children) walk(c);
    };
    for (const c of scene.children) walk(c);
    try {
      for (const c of col.list) {
        if (!c.active || c.tag === 'gg') continue;
        const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
        if (inA(cx, cz, -0.2) && (c.x1 - c.x0) < 30 && (c.z1 - c.z0) < 30) { col.set(c, false); offCols.push(c); }
      }
    } catch (e) { /* col */ }
  }
  function restoreTown() {
    for (const o of hiddenTown) o.visible = true;
    const touched = new Set();
    for (const [o, i, m] of hiddenInst) { try { o.setMatrixAt(i, m); touched.add(o); } catch (e) { /* gl */ } }
    for (const o of touched) o.instanceMatrix.needsUpdate = true;
    for (const c of offCols) try { col.set(c, true); } catch (e) { /* col */ }
    hiddenTown.length = 0; hiddenInst.length = 0; offCols.length = 0;
  }
  function arenaQuality() {
    try {
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      return ios || Math.min(innerWidth, innerHeight) < 500 || (navigator.deviceMemory || 8) <= 4 ? 'low' : 'auto';
    } catch (e) { return 'low'; }
  }
  function buildArena() {
    if (built) return;
    built = true;
    arena = map.build(scene, arenaQuality());
    clearTownInside(arena.group);
    try { const hs = map.register(col, arena); for (const h of hs) if (h) cols.push(h); } catch (e) { console.warn('[gungame] colliders', e); }
    try { arena.openGate && arena.openGate(); } catch (e) { /* gate */ }
    try { ctx.grassScan && ctx.grassScan(arena.group); } catch (e) { /* grass */ }
    const list = map.spawns(arena);
    spawns.push(...(list.length ? list : [{ x: map.origin.x, z: map.origin.z }]));
  }
  function freeArena() {
    if (!built) return;
    built = false;
    restoreTown();
    try { ctx.grassUnscan && ctx.grassUnscan(arena && arena.group); } catch (e) { /* grass */ }
    for (const c of cols) try { col.set(c, false); } catch (e) { /* col */ }
    cols.length = 0;
    try { arena && arena.dispose && arena.dispose(); } catch (e) { /* gl */ }
    arena = null; spawns.length = 0;
  }

  /* realistic bots: creator characters (men + women, random looks) holding their current ladder gun (botChars.js) */
  let crowd = null;
  function ensureVis(b) {
    let v = vis.get(b.id);
    if (v) return v;
    if (!crowd) crowd = createBotCrowd({ scene, aud: ctx.aud, salt: 9001, gun: weaponAt(0) });
    const idx = Math.max(0, bots.indexOf(b));
    const F = crowd.get(b.id, { slot: idx, gun: weaponAt((scores.get(b.id) || {}).tier | 0) }); /* no placeholder body: the bot appears once its character is ready */
    const mesh = F.root; mesh.position.y = (map.origin && map.origin.y) || 0;
    v = { mesh };
    vis.set(b.id, v);
    return v;
  }
  function dropVis(id) {
    const v = vis.get(id); if (!v) return;
    if (crowd) crowd.drop(id);
    try { scene.remove(v.mesh); } catch (e) { /* gl */ }
    vis.delete(id);
  }
  function placeBot(b, x, z) { b.x = x; b.z = z; b.tx = x; b.tz = z; }

  function spawnFor(id) {
    const ids = [...humans(), ...bots.map(b => b.id)];
    const i = Math.max(0, ids.indexOf(id));
    return spawns[i % spawns.length] || { x: map.origin.x, z: map.origin.z };
  }
  function fillBots() {
    const hs = humans();
    for (const id of hs) { const r = row(id); r.name = nameOf(id); }
    const need = Math.max(0, GG.MAX - hs.length);
    while (bots.length > need) { const b = bots.pop(); scores.delete(b.id); dropVis(b.id); }
    while (bots.length < need) {
      const i = bots.length;
      const id = 'ggb' + (i + 1);
      const name = 'Bot ' + BOT_NAMES[i % BOT_NAMES.length];
      const s = spawns[(hs.length + i) % Math.max(1, spawns.length)] || { x: map.origin.x, z: map.origin.z };
      const b = { id, name, x: s.x, z: s.z, ry: 0, hp: GG.BOT_HP, dead: 0, prot: GG.PROT_S, tx: s.x, tz: s.z, shot: 6 + i * 0.15, think: 0 };
      bots.push(b);
      const r = row(id); r.name = name; r.tier = 0;
      placeBot(b, s.x, s.z);
    }
  }
  function syncWeapon() {
    if (!on || R.ph === 'res' || R.ph === 'off') return;
    const id = weaponAt(myTier());
    if (id !== armed) {
      const demote = armed && LADDER.indexOf(id) < LADDER.indexOf(armed);
      if (armed && R.ph === 'live') { if (demote) SFX.hum(); else SFX.tier(); }
      armed = id;
      try { ctx.arm(id); } catch (e) { /* bag */ }
    }
  }

  function broadcast() {
    if (!isHost()) return;
    stateSend = now();
    const rows = allRows().map(r => ({ id: r.id, name: r.name, tier: r.tier | 0, k: r.kills | 0, d: r.deaths | 0, h: r.hums | 0 }));
    send({ t: 'ggs', ph: R.ph, left: Math.max(0, Math.round(R.end - now())), win: R.win, seq: R.seq, kill: R.lastKill, rows, bots: bots.map(b => ({ id: b.id, name: b.name })) });
  }
  function broadcastBots() {
    if (!isHost()) return;
    send({ t: 'ggb', b: bots.map(b => ({ id: b.id, x: +b.x.toFixed(1), z: +b.z.toFixed(1), ry: +((b.ry || 0).toFixed(2)), dead: b.dead > 0 ? 1 : 0, s: b.sh | 0 })) });
  }

  function showKill(k) {
    if (!k || k.seq === R.shownSeq) return;
    R.shownSeq = k.seq;
    const tag = k.win ? 'WINS' : (k.melee ? 'KNIFE' : 'KILL');
    feed('<b>' + esc(k.a) + '</b> ' + tag + ' <b>' + esc(k.b) + '</b>' + (k.melee && !k.win ? ' · set back' : ''));
  }
  function award(killerId, victimId, melee) {
    if (!isHost() || R.ph !== 'live') return;
    const K = killerId && scores.get(killerId);
    const V = victimId && scores.get(victimId);
    if (V && (!K || killerId === victimId)) { V.deaths = (V.deaths | 0) + 1; broadcast(); return; }
    if (!K || !V) return;
    const next = onKill(K, V, !!melee);
    K.tier = next.killer.tier; K.kills = next.killer.kills; K.deaths = next.killer.deaths; K.hums = next.killer.hums;
    V.tier = next.victim.tier; V.kills = next.victim.kills; V.deaths = next.victim.deaths; V.hums = next.victim.hums;
    R.seq += 1;
    R.lastKill = { seq: R.seq, a: K.name, b: V.name, melee: !!melee, win: !!next.win };
    showKill(R.lastKill);
    if (next.win) endMatch('knife', killerId);
    else broadcast();
  }

  function hurtBot(id, dmg, by, melee) {
    const b = bots.find(q => q.id === id);
    if (!b || b.dead > 0 || b.prot > 0 || R.ph !== 'live') return false;
    b.hp -= dmg;
    if (b.hp <= 0) {
      b.hp = 0; b.dead = GG.RESPAWN_S;
      award(by, id, melee);
      return true;
    }
    return false;
  }

  function rayCapsule(ray, x, z, maxT) {
    const o = ray.origin, d = ray.direction;
    const ox = o.x - x, oz = o.z - z;
    const a = d.x * d.x + d.z * d.z;
    let t = a > 1e-6 ? -(ox * d.x + oz * d.z) / a : 0;
    const near = ray.near || 0;
    t = Math.max(near, Math.min(maxT, t));
    const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
    if (Math.hypot(px - x, pz - z) > 0.42 || py < 0.05 || py > 1.75) return null;
    try { if (col.los && !col.los(o.x, o.z, x, z)) return null; } catch (e) { /* los */ }
    return { t, head: py > 1.45 };
  }
  function rayHit(ray, maxT) {
    if (!on || R.ph !== 'live' || me.dead > 0) return null;
    let best = null;
    const consider = (id, x, z, kind) => {
      if (id === myId()) return;
      const sc = scores.get(id);
      if (sc && kind === 'pl') { const r = remotes && remotes.get(id); if (r && r.dead > 0) return; }
      const h = rayCapsule(ray, x, z, maxT);
      if (!h) return;
      if (!best || h.t < best.t) best = { id, kind, t: h.t, head: h.head, melee: false };
    };
    for (const b of bots) if (b.dead <= 0) consider(b.id, b.x, b.z, 'bot');
    try {
      for (const r of remotes.values()) {
        if (!r || r.dead > 0) continue;
        const x = r.av && r.av.root ? r.av.root.position.x : r.x;
        const z = r.av && r.av.root ? r.av.root.position.z : r.z;
        consider(r.id, x, z, 'pl');
      }
    } catch (e) { /* remotes */ }
    return best;
  }
  function confirmHit(hit, dmg) {
    if (!hit || R.ph !== 'live' || !(dmg > 0)) return false;
    SFX.hit();
    if (hit.kind === 'bot') {
      if (isHost()) hurtBot(hit.id, dmg, myId(), !!hit.melee);
      else send({ t: 'ggbot', id: hit.id, dmg: Math.round(dmg), melee: hit.melee ? 1 : 0 });
      return true;
    }
    if (hit.kind === 'pl') { send({ t: 'gghit', to: hit.id, dmg: Math.round(dmg), melee: hit.melee ? 1 : 0 }); return true; }
    return false;
  }
  function melee(x, z, fx, fz, reach, dmg) {
    if (R.ph !== 'live' || me.dead > 0) return 0;
    if (!meleeId(weaponAt(myTier()))) return 0;
    let n = 0;
    const swing = (id, px, pz, kind) => {
      if (n >= 3) return;
      const dx = px - x, dz = pz - z, dist = Math.hypot(dx, dz);
      if (dist > reach + 0.45 || dist < 0.05) return;
      if ((dx * fx + dz * fz) < dist * 0.2) return;
      try { if (col.los && !col.los(x, z, px, pz)) return; } catch (e) { /* los */ }
      if (confirmHit({ id, kind, t: dist, head: false, melee: true }, dmg)) n++;
    };
    for (const b of bots) if (b.dead <= 0) swing(b.id, b.x, b.z, 'bot');
    try { for (const r of remotes.values()) if (r && !(r.dead > 0)) swing(r.id, r.x, r.z, 'pl'); } catch (e) { /* remotes */ }
    return n;
  }

  function endMatch(why, winnerId) {
    if (R.paid && R.ph === 'res') { paintRes(); return; }
    if (R.ph !== 'res') {
      R.ph = 'res';
      const w = winnerId || (pickWinner(allRows()) || {}).id || null;
      R.win = w;
      if (isHost()) broadcast();
    }
    if (R.paid) { paintRes(); return; }
    R.paid = true;
    SFX.win();
    const meRow = row(myId());
    const mvp = mvpOf(allRows(), R.win);
    let grant = null;
    try {
      grant = grantMatchRewards({
        mode: 'gungame',
        won: R.win === myId(),
        kills: meRow.kills | 0,
        mvp: !!(mvp && mvp.id === myId()),
        hums: meRow.hums | 0,
        payCash: (n, whyCash) => ctx.payCash(n, whyCash),
      });
    } catch (e) { console.warn('[gungame] rewards', e); }
    R.grant = grant;
    paintRes();
  }
  function paintRes() {
    const g = R.grant || { xp: 0, cash: 0, winXp: 0, mvpXp: 0, winCash: 0, mvpCash: 0, unlocked: [], cosmetics: [] };
    const rows = allRows().slice().sort((a, b) => (b.tier - a.tier) || ((b.kills | 0) - (a.kills | 0)));
    const mvp = mvpOf(rows, R.win);
    const win = scores.get(R.win);
    const lines = rows.map(r => '<tr class="' + (r.id === myId() ? 'me' : '') + '"><td>' + esc(r.name) + (r.id === R.win ? ' · WIN' : '') + (mvp && r.id === mvp.id ? ' · MVP' : '') + '</td><td>' + tierLabel(r.tier) + '</td><td>' + (r.kills | 0) + '</td></tr>').join('');
    const bits = ['+' + (g.xp | 0) + ' XP', '+$' + (g.cash | 0)];
    if (g.winXp) bits.push('win bonus');
    if (g.mvpXp) bits.push('MVP bonus');
    const unlocked = (g.unlocked || []).map(u => u.name).join(', ');
    const cos = (g.cosmetics || []).map(c => '<div>' + esc(c.name) + ' <i>' + (c.have | 0) + '/' + (c.need | 0) + (c.fresh ? ' · NEW' : '') + '</i></div>').join('');
    D.ggRes.style.display = 'flex';
    D.ggRes.innerHTML = '<div class="card"><div class="stand"><h2>GUN GAME</h2><div class="mvp" id="ggMvp">MVP · ' + esc(mvp ? mvp.name : (win && win.name) || '—') + '</div><div class="winline">' + esc(win ? (win.name + ' wins') : 'Match over') + '</div><table><tr><td>Player</td><td>Gun</td><td>Kills</td></tr>' + lines + '</table></div><div class="prize"><div class="pay" id="ggPay">' + esc(bits.join(' · ')) + '</div>' + (unlocked ? '<div class="cos" id="ggUnlock">Unlocked: ' + esc(unlocked) + '</div>' : '<div class="cos" id="ggUnlock"></div>') + '<div class="cos" id="ggCos">' + cos + '</div><div class="hint">Equip new looks in Rewards.</div><button type="button" id="ggExit">Exit to Menu</button></div></div>';
    const btn = D.ggRes.querySelector('#ggExit');
    if (btn) btn.addEventListener('click', e => { e.stopPropagation(); try { ctx.exitTown(); } catch (err) { /* exit */ } });
  }

  function applyNetState(e) {
    if (!e || e.t !== 'ggs') return;
    const was = R.ph;
    if (e.ph) R.ph = e.ph;
    if (e.left != null && !isHost()) R.end = now() + (+e.left || 0);
    if (e.win) R.win = e.win;
    if (e.kill) { R.lastKill = e.kill; showKill(e.kill); }
    const keep = new Set();
    for (const r of e.rows || []) {
      keep.add(r.id);
      const row0 = row(r.id);
      row0.name = r.name || row0.name;
      row0.tier = r.tier | 0; row0.kills = r.k | 0; row0.deaths = r.d | 0; row0.hums = r.h | 0;
    }
    for (const b of e.bots || []) { keep.add(b.id); const row0 = row(b.id); row0.name = b.name || row0.name; if (!bots.some(q => q.id === b.id) && !isHost()) bots.push({ id: b.id, name: b.name, x: map.origin.x, z: map.origin.z, ry: 0, hp: GG.BOT_HP, dead: 0, prot: 0, tx: map.origin.x, tz: map.origin.z, shot: 2, think: 0 }); }
    if (!isHost()) { for (const b of bots.slice()) if (!keep.has(b.id) && !(e.bots || []).some(q => q.id === b.id)) { /* keep until list arrives */ } }
    if (R.ph === 'res' && was !== 'res') endMatch('net', R.win);
  }

  let downOnce = false;
  function noteDown() {
    if (R.ph !== 'live' || downOnce) return;
    downOnce = true;
    const by = me._ggBy || '';
    const melee = !!me._ggMelee;
    if (isHost()) award(by, myId(), melee);
    else send({ t: 'ggdown', by, melee: melee ? 1 : 0 });
  }
  function takeRespawn() {
    downOnce = false; me._ggBy = ''; deadTxt = false;
    const s = spawnFor(myId());
    const ry = Math.atan2(map.origin.x - s.x, map.origin.z - s.z);
    armed = '';
    return { x: s.x, z: s.z, ry };
  }

  function pickWander(b) {
    const s = spawns[(Math.random() * spawns.length) | 0] || { x: b.x, z: b.z };
    b.tx = s.x; b.tz = s.z;
  }
  function nearestEnemy(b) {
    let best = null, bd = 1e9;
    const consider = (id, x, z, kind) => {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bd) { bd = d; best = { id, x, z, d, kind }; }
    };
    if (me.dead <= 0) consider(myId(), me.x, me.z, 'me');
    for (const o of bots) if (o !== b && o.dead <= 0) consider(o.id, o.x, o.z, 'bot');
    try { for (const r of remotes.values()) if (r && !(r.dead > 0)) consider(r.id, r.x, r.z, 'pl'); } catch (e) { /* remotes */ }
    return best;
  }
  function botsTick(dt) {
    if (!isHost() || (R.ph !== 'live' && R.ph !== 'arm')) return;
    for (const b of bots) {
      if (b.dead > 0) {
        b.dead -= dt;
        if (b.dead <= 0) {
          const s = spawns[(Math.random() * spawns.length) | 0] || { x: map.origin.x, z: map.origin.z };
          placeBot(b, s.x, s.z); b.hp = GG.BOT_HP; b.prot = GG.PROT_S; b.dead = 0;
        }
        continue;
      }
      if (b.prot > 0) b.prot -= dt;
      b.think -= dt;
      if (b.think <= 0) { b.think = 2 + Math.random() * 2; pickWander(b); }
      let vx = b.tx - b.x, vz = b.tz - b.z;
      const d = Math.hypot(vx, vz) || 1;
      if (d < 1.4) pickWander(b);
      vx = vx / d * 3.3; vz = vz / d * 3.3;
      { /* keep a fighting distance: ranged bots back away from anyone who gets too close, and stop to aim while they have a target */
        const fo = nearestEnemy(b), wd = weaponAt((scores.get(b.id) || {}).tier | 0), rangedB = !((WEAPONS[wd] || {}).type === 'melee'); b.fo = fo;
        if (rangedB && fo && fo.d < engageBand(wd)[0]) { const ax = b.x - fo.x, az = b.z - fo.z, al = Math.hypot(ax, az) || 1; vx = ax / al * 3.3; vz = az / al * 3.3; }
        else if (b.aimLeft > 0 && fo) { vx = 0; vz = 0; }
        const ps = me.dead <= 0 ? personalSpace(b.x, b.z, me.x, me.z, 1, 3.6, 3.3) : null; if (ps && !(rangedB === false)) { vx += ps[0]; vz += ps[1]; }
      }
      const nx = b.x + vx * dt, nz = b.z + vz * dt;
      let x = nx, z = nz;
      try { const p = col.push(nx, nz, 0.36); if (p) { x = p[0]; z = p[1]; } } catch (e) { /* col */ }
      b.x = x; b.z = z; if (b.faceT > 0) b.faceT -= dt; else if (vx || vz) b.ry = turnToward(b.ry || 0, Math.atan2(vx, vz), dt, 10);
      if (R.ph !== 'live' || b.prot > 0) continue;
      b.shot -= dt;
      if (b.shot > 0) continue;
      const foe = b.fo || nearestEnemy(b);
      const wid = weaponAt((scores.get(b.id) || {}).tier | 0);
      const w = WEAPONS[wid] || WEAPONS.pistol;
      const range = w.type === 'melee' ? 2.3 : Math.min(28, w.range || 24);
      const reset = () => { b.shot = w.type === 'melee' ? 0.7 : 0.85 + Math.random() * 0.5; b.aimLeft = 0; b.aimOn = 0; };
      if (!foe || foe.d > range) { reset(); continue; }
      try { if (col.los && !col.los(b.x, b.z, foe.x, foe.z)) { reset(); continue; } } catch (e) { /* los */ }
      if (w.type !== 'melee') { /* turn to the target, raise the gun and hold aim for a moment before the shot (never fire at nothing) */
        if (!(b.aimLeft > 0) && !b.aimOn) { b.aimOn = 1; b.aimLeft = .3 + Math.random() * .12; }
        b.ry = turnToward(b.ry || 0, Math.atan2(foe.x - b.x, foe.z - b.z), dt, 14); b.faceT = .3;
        const gy0 = (map.origin && map.origin.y) || 0; const onT = crowd ? crowd.aim(b.id, foe.x, gy0 + 1.2, foe.z) : true;
        if (b.aimLeft > 0) b.aimLeft -= dt;
        if (b.aimLeft > 0 || !onT) continue;
        b.aimOn = 0;
      }
      reset();
      const miss = Math.random() < 0.42; // easy: they miss a lot
      b.ry = Math.atan2(foe.x - b.x, foe.z - b.z); b.faceT = .7; b.sh = (b.sh | 0) + 1;
      if (crowd) { const gy = (map.origin && map.origin.y) || 0, mx = miss ? (Math.random() - .5) * 1.6 : 0; try { crowd.shoot(b.id, foe.x + mx, gy + (miss ? .5 + Math.random() * 1.3 : 1.2), foe.z + mx, { melee: w.type === 'melee' }); } catch (e) { /* fx */ } }
      if (miss) continue;
      const dmg = Math.max(8, Math.round((w.dmg || 20) * (w.type === 'melee' ? 0.55 : 0.4)));
      const melee = w.type === 'melee';
      if (foe.kind === 'me') { me._ggBy = b.id; me._ggMelee = melee; try { ctx.hurtMe(dmg, b.id, melee); } catch (e) { /* hurt */ } }
      else if (foe.kind === 'bot') hurtBot(foe.id, dmg, b.id, melee);
      else send({ t: 'gghit', to: foe.id, dmg, melee: melee ? 1 : 0 });
    }
  }

  function onEvt(e) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('gg')) return false;
    if (e.t === 'ggs') { applyNetState(e); return true; }
    if (e.t === 'ggb') {
      for (const q of e.b || []) { const b = bots.find(x => x.id === q.id); if (b && !isHost()) { b.x = q.x; b.z = q.z; b.ry = q.ry || 0; b.dead = q.dead ? Math.max(b.dead, 0.2) : 0; if (q.s != null) { const n = q.s | 0; if (n > (b.sh | 0) && (b.sh | 0) > 0 && !q.dead && crowd) { const gy = (map.origin && map.origin.y) || 0; try { crowd.shoot(b.id, b.x + Math.sin(b.ry) * 12, gy + 1.1, b.z + Math.cos(b.ry) * 12, { melee: (WEAPONS[weaponAt((scores.get(b.id) || {}).tier | 0)] || {}).type === 'melee' }); } catch (e) { /* fx */ } } b.sh = n; } } }
      return true;
    }
    if (e.t === 'gghit') {
      if (e.to === myId()) { me._ggBy = arguments[1] || e.by || ''; me._ggMelee = !!e.melee; try { ctx.hurtMe(e.dmg | 0, me._ggBy, !!e.melee); } catch (err) { /* hurt */ } }
      return true;
    }
    if (e.t === 'ggdown') { if (isHost()) award(e.by, arguments[1], !!e.melee); return true; }
    if (e.t === 'ggbot') { if (isHost()) hurtBot(e.id, e.dmg | 0, arguments[1], !!e.melee); return true; }
    if (e.t === 'ggon') { if (!on) startMode(false); return true; }
    return false;
  }

  // onEvt's `arguments[1]` is fragile if we wrap it. Use a real parameter.
  function onEvtFrom(e, from) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('gg')) return false;
    if (e.t === 'gghit' && e.to === myId()) { me._ggBy = from || ''; me._ggMelee = !!e.melee; try { ctx.hurtMe(e.dmg | 0, from, !!e.melee); } catch (err) { /* hurt */ } return true; }
    if (e.t === 'ggdown') { if (isHost()) award(e.by, from, !!e.melee); return true; }
    if (e.t === 'ggbot') { if (isHost()) hurtBot(e.id, e.dmg | 0, from, !!e.melee); return true; }
    return onEvt(e);
  }

  function startMode() {
    if (on) return;
    on = true;
    buildArena();
    document.body.classList.add('mpgg');
    const o = document.getElementById('obj');
    if (o) { startMode._obj = o.style.visibility; o.style.visibility = 'hidden'; }
    D.ggTop.style.display = 'block';
    fillBots();
    const mine = row(myId()); mine.name = ctx.myName() || 'You';
    const s = spawnFor(myId());
    const ry = Math.atan2(map.origin.x - s.x, map.origin.z - s.z);
    try { ctx.place(s.x, s.z, ry); } catch (e) { /* place */ }
    me.prot = ARM + GG.PROT_S;
    R.ph = 'arm'; R.end = now() + ARM * 1000; R.win = null; R.paid = false;
    try { toast('Gun Game · first to knife a kill wins', 2.4); } catch (e) { /* toast */ }
    broadcast();
    send({ t: 'ggon' });
  }

  function update(dt) {
    if (!on || disposed) return;
    if (isHost()) {
      if (R.ph === 'arm' && now() >= R.end) {
        R.ph = 'live'; R.end = now() + GG.MATCH_S * 1000;
        me.prot = Math.max(me.prot || 0, GG.PROT_S);
        for (const b of bots) b.prot = GG.PROT_S;
        fillBots();
        broadcast();
      } else if (R.ph === 'live' && now() >= R.end) endMatch('time', null);
      const before = bots.length;
      fillBots();
      if (bots.length !== before) broadcast();
      botsTick(dt);
      botSend += dt;
      if (botSend > 0.35) { botSend = 0; broadcastBots(); }
      if (now() - stateSend > 800 && R.ph !== 'res') broadcast();
    }
    syncWeapon();
    for (const b of bots) {
      const v = ensureVis(b);
      v.mesh.visible = b.dead <= 0;
      v.mesh.position.x = b.x; v.mesh.position.z = b.z; v.mesh.rotation.y = b.ry || 0;
      if (crowd) crowd.setGun(b.id, weaponAt((scores.get(b.id) || {}).tier | 0));
    }
    if (crowd) { try { crowd.update(dt, me); } catch (e) { /* bots */ } }
    paintHud();
    if (me.dead > 0 && ctx.deadEl && !deadTxt) {
      deadTxt = true;
      const kids = ctx.deadEl.children;
      if (kids[0]) kids[0].textContent = 'Down';
      if (kids[2]) kids[2].textContent = 'Respawning…';
    }
    if (me.dead <= 0) deadTxt = false;
  }

  function dispose() {
    if (disposed) return;
    disposed = true; on = false;
    document.body.classList.remove('mpgg');
    const o = document.getElementById('obj');
    if (o && startMode._obj != null) o.style.visibility = startMode._obj;
    for (const id of [...vis.keys()]) dropVis(id);
    if (crowd) { try { crowd.dispose(); } catch (e) { /* bots */ } crowd = null; }
    freeArena();
    for (const e of Object.values(D)) try { e.remove(); } catch (err) { /* dom */ }
    bots.length = 0; scores.clear();
  }

  const api = {
    active: () => on && !disposed,
    update, dispose, onEvt: onEvtFrom, noteDown, takeRespawn, rayHit, confirmHit, melee,
    phase: () => R.ph,
    stats: () => ({ phase: R.ph, tier: myTier() + 1, ladder: LADDER.length, bots: bots.filter(b => b.dead <= 0).length, cols: cols.length, weapon: weaponAt(myTier()), win: R.win }),
  };
  if (devHost()) {
    api.debugLineUp = () => {
      if (R.ph === 'arm') { R.ph = 'live'; R.end = now() + GG.MATCH_S * 1000; }
      const s = spawns[0] || { x: map.origin.x, z: map.origin.z };
      const b = bots[0]; if (!b) return { ok: false };
      let x = s.x, z = s.z + 4;
      for (let i = 3; i <= 14; i++) {
        const z2 = s.z + i * 0.8;
        let clear = true;
        try { if (col.hit(s.x, z2, 0.4)) clear = false; if (col.los && !col.los(s.x, s.z, s.x, z2)) clear = false; } catch (e) { /* col */ }
        if (clear) { x = s.x; z = z2; break; }
      }
      b.x = x; b.z = z; b.dead = 0; b.hp = GG.BOT_HP; b.prot = 0;
      const ry = Math.atan2(x - s.x, z - s.z);
      try { ctx.place(s.x, s.z, ry); } catch (e) { /* place */ }
      me.prot = 0;
      return { ok: true, bot: b.id };
    };
    api.debugShootNearest = () => {
      const b = bots.find(q => q.dead <= 0); if (!b) return { ok: false, why: 'no bot' };
      const dir = new THREE.Vector3(b.x - me.x, 0.2, b.z - me.z);
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
      dir.normalize();
      const ray = new THREE.Ray(new THREE.Vector3(me.x, 1.35, me.z), dir);
      const w = WEAPONS[weaponAt(myTier())] || WEAPONS.pistol;
      const hit = rayHit(ray, 40);
      if (hit) confirmHit(hit, w.dmg || 34);
      else if (isHost()) hurtBot(b.id, w.dmg || 34, myId(), false);
      else return { ok: false, why: 'miss' };
      return { ok: true, tier: myTier() + 1, hp: b.hp, dead: b.dead > 0, ray: !!hit };
    };
    api.debugExpire = () => { if (R.ph === 'arm') R.ph = 'live'; R.end = now() - 5; return { ok: true }; };
  }
  startMode();
  return api;
}
