// AQG-142 TIMED WORLD BOSS EVENTS for Quiet Falls (online town + free roam, never in story missions).
// Every ~8-10 minutes the zombie HOST raises ONE World Boss (Mega Brute or Infected Warden: the biggest body in the game, gunmetal plates with
// glowing seams, horned helm, heavy jab + ground slam) at a named spot in town (never inside Keem Family Farm). Everyone gets a banner + a pulsing
// skull on the minimap, a compact top HP bar with a countdown, and the lobby fights it together. Everyone who damaged it before it falls gets
// $600 (+$250 for the top damage dealer), ammo + a medkit, and the rare gold "Boss Slayer" title (Weekly Challenges -> Titles, cloud save).
// If the countdown runs out the boss retreats. Same ownership model as nightboss.js: the host owns state and spawns; it rides in every zombie
// snapshot as `wb` (no new message type, ~80 bytes at 8 Hz), guests mirror it, so the 24 msg/s send budget is untouched.
// Test / proof flag: ?worldboss=1 raises a boss ~3 s after entering town; ?worldboss=<seconds> (>= 20) also sets the cadence.
import * as THREE from 'three';
import { MEGA, megaVariant } from '../../game/zedKinds.js';
import { ZONES } from './supplyDrop.js';
import { landCss } from '../../ui/landCss.js';

export const WB = { FIRST_MIN: 240, FIRST_MAX: 360, EVERY_MIN: 480, EVERY_MAX: 600, DURATION: 240, RETRY: 45, BASE: 600, TOP_BONUS: 250, MIN_DMG: 1, AMMO: 40, MEDKIT: 1,
  KILL_SHOW_S: 14, RETREAT_SHOW_S: 6, TEST_DELAY: 3, MIN_SPAWN_D: 32, TITLE: 'boss_slayer', TITLE_NAME: 'Boss Slayer' };
export const MODE = { NONE: 0, ACTIVE: 1, DOWN: 2, RETREAT: 3 };
const LS_KEY = 'atq.worldboss.v1';
/** town spots a World Boss can rise at (all in Quiet Falls proper, none near the family farm) */
export const BOSS_ZONES = ZONES.filter(z => ['plaza', 'park', 'school', 'eastpark', 'eastroad', 'nw', 'se'].includes(z.id));
export const bossName = (v) => MEGA.names[v | 0] || MEGA.names[0];
/** World Boss hit points for this many players in the room: 2000 solo, +1200 per extra player (up to +5 players) */
export const megaHpFor = (players = 1) => MEGA.hp + MEGA.hpPerExtra * Math.min(MEGA.maxExtra, Math.max(0, (players | 0) - 1));
/** damage map { playerId: damage } -> payout rows [[id, cash, isTop]]. TOWN-EVENTS: the pot ($600 per fighter + $250) is split by damage dealt:
 *  40% shared evenly, 60% by damage share (rounded to $5, rows add up to the pot). Solo = $850. The top damage dealer is still flagged. */
export function splitBoss(dmgBy) {
  const q = Object.entries(dmgBy || {}).filter(([id, d]) => id && +d >= WB.MIN_DMG).sort((a, b) => b[1] - a[1]);
  if (!q.length) return { pay: [], top: null, total: 0 };
  const top = q[0][0], dmg = q.reduce((a, [, d]) => a + +d, 0), pot = WB.BASE * q.length + WB.TOP_BONUS;
  const pay = q.map(([id, d]) => [id, Math.round(pot * (.4 / q.length + .6 * (+d) / dmg) / 5) * 5, id === top ? 1 : 0]);
  const diff = pot - pay.reduce((a, r) => a + r[1], 0); if (diff) pay[0][1] += diff;
  return { pay, top, total: pot };
}
/** pick a boss spot: not in the farm, >= 32 m from every player, closest to the group (so the lobby reaches it fast). Returns a BOSS_ZONES index. */
export function pickZone(players, inSafe, avoid = -1) {
  let best = -1, bd = 1e9;
  const P = (players || []).filter(p => p && !(inSafe && inSafe(p.x, p.z))); const cx = P.length ? P.reduce((a, p) => a + p.x, 0) / P.length : 0, cz = P.length ? P.reduce((a, p) => a + p.z, 0) / P.length : 0;
  BOSS_ZONES.forEach((z, i) => { if (i === avoid || (inSafe && inSafe(z.x, z.z))) return; const md = Math.min(1e9, ...(players || []).map(p => Math.hypot(p.x - z.x, p.z - z.z))); if (md < WB.MIN_SPAWN_D) return; const d = Math.hypot(z.x - cx, z.z - cz); if (d < bd) { bd = d; best = i; } });
  if (best < 0) best = BOSS_ZONES.findIndex((z, i) => i !== avoid && !(inSafe && inSafe(z.x, z.z)));
  return Math.max(0, best);
}
const fmtT = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, '');

const CSS = `#wbBanner{position:absolute;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 100px);transform:translate(-50%,-6px);z-index:9;pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;text-align:center;color:#ffe2d6;font:800 14px/1.25 system-ui,sans-serif;max-width:min(88vw,560px)}
#wbBanner.on{opacity:1;transform:translate(-50%,0)}
#wbBanner .wbt{display:block;padding:5px 14px;border-radius:9px;background:linear-gradient(180deg,rgba(120,16,12,.95),rgba(56,6,6,.95));border:1px solid #ff6a4a;letter-spacing:.03em;font-size:16px;box-shadow:0 0 20px rgba(255,70,40,.5)}
#wbBanner .wbt b{color:#ffd34a}
#wbBanner .wbs{display:block;margin-top:4px;padding:3px 12px;border-radius:999px;background:rgba(10,10,12,.84);border:1px solid #ff6a4a88;font-weight:650;font-size:12px;letter-spacing:.02em}
#wbBanner.ok .wbt{background:linear-gradient(180deg,rgba(110,84,10,.96),rgba(58,40,4,.96));border-color:#ffd34a;box-shadow:0 0 20px rgba(255,210,70,.5);color:#fff4cf}
#wbBanner.ok .wbs{border-color:#ffd34a88}
#wbBanner.gone .wbt{background:linear-gradient(180deg,rgba(40,44,54,.95),rgba(18,20,26,.95));border-color:#9aa6b8;box-shadow:none}
#wbHud{position:absolute;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 46px);transform:translateX(-50%);z-index:8;pointer-events:none;display:none;width:min(214px,40vw);font:800 10px/1.1 system-ui,sans-serif;color:#ffe6dc;text-shadow:0 1px 2px #000}
#wbHud.on{display:block}
#wbHud .wbr{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:0 3px 2px;letter-spacing:.06em}
#wbHud .wbn{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wbHud .wbc{font-variant-numeric:tabular-nums;color:#fff;background:rgba(120,16,12,.88);border:1px solid #ff6a4a;border-radius:999px;padding:1px 6px;letter-spacing:.02em}
#wbHud .wbc.low{background:#ff3a2a;animation:wbBlink .8s steps(2) infinite}
#wbHud .wbk{position:relative;display:block;height:11px;border-radius:6px;background:rgba(10,6,8,.82);border:1px solid #ff6a4a;overflow:hidden;box-shadow:0 0 8px rgba(255,60,40,.5)}
#wbHud .wbf{position:absolute;left:0;top:0;bottom:0;width:100%;background:linear-gradient(90deg,#9c1c14,#ff5a2e 70%,#ffb04a);transform-origin:left center}
#wbHud .wbh{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:800;letter-spacing:.03em;color:#fff}
@keyframes wbBlink{50%{opacity:.55}}
@media (max-height:520px){#wbBanner{top:calc(max(4px,env(safe-area-inset-top)) + 106px);max-width:min(56vw,500px)}#wbBanner .wbt{font-size:14px;padding:3px 10px}#wbBanner .wbs{font-size:11px;padding:2px 10px}}
@media (max-height:430px){#wbBanner{max-width:max(300px,min(calc(100vw - 460px),560px))}}`;

export function attachWorldBoss({ Z, scene, getMe, getPlayers, isBusy, blocked, toast, aud, root, myId, nameOf, reward, announce, grantTitle, shake }) {
  const now = () => performance.now();
  const ST = { n: 0, mode: MODE.NONE, sid: 0, maxHp: 0, v: 0, zi: 0, endAt: 0, dmg: {}, kid: 0, pay: [], names: [], top: null, modeAt: 0, t0: 0 };
  let q = null; try { q = new URLSearchParams(location.search).get('worldboss'); } catch (e) { /* no query */ }
  const testMode = q != null && q !== '0'; const every = testMode && +q >= 20 ? [+q, +q] : [WB.EVERY_MIN, WB.EVERY_MAX];
  const rnd = (a, b) => a + Math.random() * (b - a);
  let nextAt = now() + (testMode ? WB.TEST_DELAY : rnd(WB.FIRST_MIN, WB.FIRST_MAX)) * 1000;
  let paidKid = 0, banT = 0, lostT = 0, kills = 0, retreats = 0, spawns = 0, lastZi = -1, slamFx = null;
  try { const d = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (d) { paidKid = d.kid | 0; kills = d.kills | 0; } } catch (e) { /* private mode */ }
  const lsWrite = () => { try { localStorage.setItem(LS_KEY, JSON.stringify({ kid: paidKid, kills })); } catch (e) { /* private mode */ } };
  const style = document.createElement('style'); style.textContent = landCss(CSS); /* v1.9.209 QA: narrower banner on short phones so it clears the minimap; rotated-portrait copy */ document.head.appendChild(style);
  const host = root || document.body;
  const bn = document.createElement('div'); bn.id = 'wbBanner'; bn.innerHTML = '<span class="wbt"></span><span class="wbs"></span>'; host.appendChild(bn);
  const bT = bn.querySelector('.wbt'), bS = bn.querySelector('.wbs');
  const hud = document.createElement('div'); hud.id = 'wbHud'; hud.innerHTML = '<div class="wbr"><span class="wbn"></span><span class="wbc"></span></div><span class="wbk"><i class="wbf"></i><span class="wbh"></span></span>'; host.appendChild(hud);
  const hN = hud.querySelector('.wbn'), hC = hud.querySelector('.wbc'), hF = hud.querySelector('.wbf'), hH = hud.querySelector('.wbh');
  function banner(title, sub, sec = 6, cls = '') { bT.innerHTML = title; bS.textContent = sub || ''; bS.style.display = sub ? '' : 'none'; bn.classList.toggle('ok', cls === 'ok'); bn.classList.toggle('gone', cls === 'gone'); bn.classList.add('on'); banT = sec; }
  const isHost = () => !!(Z && Z.authority);
  const players = () => { try { return (getPlayers && getPlayers()) || []; } catch (e) { return []; } };
  const inSafe = (x, z) => !!(Z && Z.inSafe && Z.inSafe(x, z));
  const sfx = (name, vol = .9) => { try { aud && aud.play && aud.play(name, { vol, flat: true }); } catch (e) { /* sfx */ } };
  const boss = () => (ST.sid && Z && Z.bySid) ? Z.bySid(ST.sid) : null;
  const zone = () => BOSS_ZONES[ST.zi] || BOSS_ZONES[0];
  const leftS = () => Math.max(0, (ST.endAt - now()) / 1000);
  const setMode = (m) => { if (ST.mode !== m) { ST.mode = m; ST.modeAt = now(); } };

  // ---------- announcements (host and guests run the same functions) ----------
  function announceSpawn(late) {
    const nm = bossName(ST.v), where = zone().near;
    if (late) { try { toast && toast('World Boss ' + nm + ' is loose near ' + where + ' · skull on your minimap', 3.2); } catch (e) { /* toast */ } return; }
    banner('WORLD BOSS · <b>' + esc(nm.toUpperCase()) + '</b> rises near ' + esc(where) + '!', 'Team up! The reward is split by damage dealt + the rare Boss Slayer title. Watch for the red charge lane!', 7);
    sfx('boss_roar', 1); try { aud && aud.hordeSiren && aud.hordeSiren('start'); } catch (e) { /* sfx */ }
    try { announce && announce('<i>WORLD BOSS</i><b>' + esc(nm) + '</b> · ' + esc(where)); } catch (e) { /* feed */ }
  }
  function applyKill(kid, pay, names, top) {
    if (!kid || kid === paidKid) return; paidKid = kid; kills++; lsWrite();
    ST.kid = kid; ST.pay = pay || []; ST.names = names || []; ST.top = top || null;
    const me = myId(); const mine = (pay || []).find(r => r[0] === me); const nm = bossName(ST.v);
    const who = (names || []).length ? names.join(', ') : 'The town';
    banner('<b>' + esc(nm.toUpperCase()) + ' DEFEATED!</b>', mine ? ('+$' + mine[1] + (mine[2] ? ' (top damage bonus!)' : '') + ' · Boss Slayer title unlocked · ' + who) : (who + ' took it down.'), 8, 'ok');
    sfx('coins', .6);
    try { announce && announce('<i>BOSS DOWN</i><b>' + esc(who).slice(0, 44) + '</b> · ' + esc(nm)); } catch (e) { /* feed */ }
    if (mine) {
      try { reward && reward({ cash: mine[1], ammo: WB.AMMO, medkit: WB.MEDKIT, brute: true, why: nm + ' bounty' + (mine[2] ? ' + top damage' : '') }); } catch (e) { /* wallet */ }
      try { grantTitle && grantTitle(WB.TITLE); } catch (e) { /* title */ }
    }
    hud.classList.remove('on');
  }
  function applyRetreat() { const nm = bossName(ST.v); banner(esc(nm) + ' retreated', 'Out of time. It slipped back into the fog. Next World Boss soon.', 4.5, 'gone'); try { toast && toast('The ' + nm + ' retreats into the fog…', 2.6); } catch (e) { /* toast */ } hud.classList.remove('on'); }

  // ---------- host: schedule, spawn, defeat, retreat ----------
  function start(o = {}) {
    const P = players(); const zi = o.zi != null ? o.zi : pickZone(P, inSafe, lastZi); const zn = BOSS_ZONES[zi] || BOSS_ZONES[0];
    const v = o.v != null ? (o.v | 0) % 2 : (Math.random() < .5 ? 0 : 1); const lseed = ((Math.floor(Math.random() * 1e6) * 2) + v) | 0;
    const hp = o.hp || megaHpFor(Math.max(1, P.filter(p => p.id !== 'npc').length));
    const at = o.at || [zn.x + rnd(-3, 3), zn.z + rnd(-3, 3)];
    const z = Z && Z.nightSpawn ? Z.nightSpawn('mega', { at, opts: { hp, maxHp: hp, lseed } }) : null; if (!z) return false;
    z.dmgBy = {}; z.wboss = true; ST.n++; ST.sid = z.sid; ST.maxHp = hp; ST.v = megaVariant(z.lseed); ST.zi = zi; ST.endAt = now() + (o.dur || WB.DURATION) * 1000; ST.t0 = now(); ST.dmg = {}; ST.kid = 0; ST.pay = []; ST.names = []; ST.top = null;
    lastZi = zi; spawns++; lostT = 0; setMode(MODE.ACTIVE); announceSpawn(false); return true;
  }
  function finish(z) {
    const me = myId(); const map = {}; for (const [k, v] of Object.entries((z && z.dmgBy) || ST.dmg || {})) { const id = k === 'me' ? me : k; map[id] = (map[id] || 0) + v; }
    const sp = splitBoss(map); const names = sp.pay.map(([id]) => String((nameOf && nameOf(id)) || 'Survivor').slice(0, 14)).slice(0, 4);
    ST.dmg = map; const kid = ((Date.now() % 1e8) | 0) + 1; setMode(MODE.DOWN); applyKill(kid, sp.pay, names, sp.top); ST.sid = 0;
    nextAt = now() + rnd(every[0], every[1]) * 1000;
  }
  function retreat() {
    const z = boss(); if (z && !z.dead) { try { Z.dropZ && Z.dropZ(z); } catch (e) { /* gone */ } }
    ST.sid = 0; retreats++; setMode(MODE.RETREAT); applyRetreat(); nextAt = now() + rnd(every[0], every[1]) * 1000;
  }
  function hostTick(dt) {
    const t = now();
    if (ST.mode === MODE.NONE) {
      if (t < nextAt) return;
      if (!testMode && ((isBusy && isBusy()) || (blocked && blocked()))) { nextAt = t + WB.RETRY * 1000; return; } // a Nightfall pack / Horde Night / story mission is on: try again soon
      if (!start()) nextAt = t + 5000;
      return;
    }
    if (ST.mode === MODE.ACTIVE) {
      const z = boss();
      if (z && z.dmgBy) { const me = myId(); const m = {}; for (const [k, v] of Object.entries(z.dmgBy)) m[k === 'me' ? me : k] = (m[k === 'me' ? me : k] || 0) + v; ST.dmg = m; }
      if (z && z.dead) { finish(z); return; }
      if (!z) { if ((lostT += dt) > 4) { ST.sid = 0; setMode(MODE.NONE); nextAt = t + 20000; } return; } /* vanished (host change before the first snapshot) */
      lostT = 0; if (t >= ST.endAt) retreat();
      return;
    }
    if (t - ST.modeAt > (ST.mode === MODE.DOWN ? WB.KILL_SHOW_S : WB.RETREAT_SHOW_S) * 1000) setMode(MODE.NONE);
  }

  // ---------- guests follow the host's row: [1, n, mode, sid, maxHp, v, zi, secsLeft, dmg[[id,d]], kill|0, nextS, secsSinceSpawn] ----------
  const snap = () => [1, ST.n | 0, ST.mode, ST.sid | 0, ST.maxHp | 0, ST.v | 0, ST.zi | 0, Math.round(leftS()), Object.entries(ST.dmg || {}).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, d]) => [id, Math.round(d)]),
    (ST.mode === MODE.DOWN && ST.kid) ? [ST.kid, ST.pay, ST.names, ST.top] : 0, Math.max(0, Math.round((nextAt - now()) / 1000)), Math.round((now() - ST.t0) / 1000)];
  function apply(r) {
    if (!Array.isArray(r) || r[0] !== 1) return;
    const [, n, mode, sid, maxHp, v, zi, left, dmg, k, nx, el] = r; const prev = ST.mode, fresh = (n | 0) !== ST.n;
    ST.n = n | 0; ST.sid = sid | 0; ST.maxHp = maxHp | 0; ST.v = v | 0; ST.zi = zi | 0; const end = now() + (left | 0) * 1000; if (Math.abs(end - ST.endAt) > 1500) ST.endAt = end;
    ST.dmg = {}; if (Array.isArray(dmg)) for (const [id, d] of dmg) if (id) ST.dmg[id] = +d || 0;
    if (typeof nx === 'number') nextAt = now() + nx * 1000; if (typeof el === 'number' && (fresh || !ST.t0)) ST.t0 = now() - el * 1000;
    if (mode !== prev) { setMode(mode | 0); if (mode === MODE.ACTIVE) announceSpawn(!fresh || (el | 0) > 12); /* joined mid-fight: a short toast, not the big banner */ else if (mode === MODE.RETREAT && prev === MODE.ACTIVE) applyRetreat(); else if (mode === MODE.NONE) hud.classList.remove('on'); }
    if (Array.isArray(k) && k[0] && k[0] !== paidKid) applyKill(k[0], k[1], k[2], k[3]);
    const z = boss(); if (z && ST.dmg) { /* keep the damage map on the body so a host hand-over keeps everyone's share */ const me = myId(); z.dmgBy = {}; for (const [id, d] of Object.entries(ST.dmg)) z.dmgBy[id === me ? 'me' : id] = d; z.wboss = true; }
  }

  // ---------- local per-frame: banner timer, top HP bar + countdown, glow pulse, slam ring ----------
  function ring() {
    if (slamFx || !scene) return slamFx; const g = new THREE.RingGeometry(.86, 1, 48); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: '#ff3a1e', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3; mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh); slamFx = { mesh, t: 0, mode: 0, z: null }; return slamFx;
  }
  function onSlamWind(z) { const r = ring(); if (!r) return; r.z = z; r.t = 0; r.mode = 1; r.mesh.visible = true; }
  function onSlam(z, n) { const r = ring(); if (r) { r.z = z; r.t = 0; r.mode = 2; r.mesh.visible = true; } try { const me = getMe && getMe(); const p = z.root.position; if (me && Math.hypot(me.x - p.x, me.z - p.z) < 14) shake && shake(.5); } catch (e) { /* shake */ } }
  function tickFx(dt) {
    const z = boss(); const tt = now() / 1000;
    if (z && z._megaCore) { const k = 1 + .22 * Math.sin(tt * 5); z._megaCore.scale.setScalar(.32 * k); }
    const r = slamFx; if (!r || !r.mode) return; r.t += dt; const p = r.z && r.z.root ? r.z.root.position : null; if (!p) { r.mode = 0; r.mesh.visible = false; return; }
    r.mesh.position.set(p.x, .06, p.z);
    if (r.mode === 1) { const k = Math.min(1, r.t / .9); r.mesh.scale.setScalar(MEGA.slamR * (.35 + .65 * k)); r.mesh.material.opacity = .35 + .45 * k; if (r.t > 1.05) { r.mode = 0; r.mesh.visible = false; } }
    else { const k = Math.min(1, r.t / .45); r.mesh.scale.setScalar(MEGA.slamR * (1 + .35 * k)); r.mesh.material.opacity = .9 * (1 - k); if (k >= 1) { r.mode = 0; r.mesh.visible = false; } }
  }
  function updateHud() {
    const z = boss(); const on = ST.mode === MODE.ACTIVE && z && !z.dead;
    hud.classList.toggle('on', !!on); if (!on) return;
    const mx = ST.maxHp || z.maxHp || MEGA.hp, hp = Math.max(0, Math.ceil(z.hp)), k = Math.max(0, Math.min(1, hp / mx)); const s = leftS();
    hN.textContent = '💀 ' + bossName(ST.v).toUpperCase(); hC.textContent = fmtT(s); hC.classList.toggle('low', s <= 30);
    hF.style.transform = 'scaleX(' + k.toFixed(3) + ')'; const mine = ST.dmg && ST.dmg[myId()]; hH.textContent = hp.toLocaleString('en-US') + ' / ' + mx.toLocaleString('en-US') + (mine ? ' · you ' + Math.round(mine) : '');
  }
  function update(dt) {
    if (Z && Z.authority) hostTick(dt);
    else if (ST.mode === MODE.ACTIVE && !boss() && now() - ST.modeAt > 8000) { /* host left mid-fight and nobody took over the body yet */ }
    if (banT > 0) { banT -= dt; if (banT <= 0) bn.classList.remove('on'); }
    try { updateHud(); } catch (e) { /* hud */ }
    try { tickFx(dt); } catch (e) { /* fx */ }
  }

  // ---------- minimap: big pulsing red horned skull (clamped to the rim when off-map, with a gold edge) ----------
  function mini(g, X, Z2, R, rot = 0) {
    if (ST.mode !== MODE.ACTIVE) return; const b = boss(); let px, pz; if (b && !b.dead && b.root) { px = b.root.position.x; pz = b.root.position.z; } else { const zn = zone(); px = zn.x; pz = zn.z; }
    const t = now() / 1000, lim = (R || 44) - 9; let x = X(px), y = Z2(pz); const d = Math.hypot(x, y), rim = d > lim; if (rim) { x *= lim / d; y *= lim / d; }
    const k = .5 + .5 * Math.sin(t * 6);
    g.save(); g.translate(x, y); g.rotate(-rot);
    g.fillStyle = 'rgba(255,30,20,' + (.3 + .35 * k).toFixed(2) + ')'; g.beginPath(); g.arc(0, 0, 11 + k * 4, 0, 7); g.fill();
    g.strokeStyle = rim ? '#ffd34a' : '#ff5a3a'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 9.5, 0, 7); g.stroke();
    g.fillStyle = '#ff3a2a'; g.beginPath(); g.moveTo(-6, -3); g.lineTo(-9.5, -9.5); g.lineTo(-3.2, -6); g.closePath(); g.fill(); g.beginPath(); g.moveTo(6, -3); g.lineTo(9.5, -9.5); g.lineTo(3.2, -6); g.closePath(); g.fill();
    g.fillStyle = '#fff3ea'; g.strokeStyle = '#6a0a06'; g.lineWidth = 1.4; g.beginPath(); g.arc(0, -1, 6.4, 0, 7); g.fill(); g.stroke(); g.fillRect(-3.6, 3.6, 7.2, 3.8); g.strokeRect(-3.6, 3.6, 7.2, 3.8);
    g.fillStyle = '#c4140c'; g.beginPath(); g.arc(-2.4, -1.4, 1.8, 0, 7); g.arc(2.4, -1.4, 1.8, 0, 7); g.fill(); g.fillStyle = '#6a0a06'; g.fillRect(-.5, 1.4, 1, 1.6);
    g.restore();
  }
  function dispose() { try { bn.remove(); hud.remove(); style.remove(); } catch (e) { /* dom */ } try { if (slamFx) { scene.remove(slamFx.mesh); slamFx.mesh.geometry.dispose(); slamFx.mesh.material.dispose(); } } catch (e) { /* fx */ } }
  if (Z) { Z.megaMax = () => ST.maxHp || undefined; Z.onSlamWind = onSlamWind; Z.onSlam = onSlam; }
  return { update, apply, snap, mini, dispose, state: ST, boss, MODE, WB, active: () => ST.mode === MODE.ACTIVE, engaged: () => ST.mode !== MODE.NONE, nextIn: () => Math.round((nextAt - now()) / 1000),
    stats: () => ({ spawns, kills, retreats, paidKid, test: testMode }),
    // test / proof hooks (no effect unless called)
    debug: { clear: () => { const z = boss(); if (z && !z.dead) try { Z.dropZ(z); } catch (e) { /* gone */ } ST.sid = 0; setMode(MODE.NONE); hud.classList.remove('on'); bn.classList.remove('on'); }, start: (o) => { if (ST.mode !== MODE.NONE) { const z = boss(); if (z && !z.dead) try { Z.dropZ(z); } catch (e) { /* gone */ } ST.sid = 0; setMode(MODE.NONE); } return start(o || {}); }, finish, retreat, expire: () => { ST.endAt = now() - 1; }, applyKill, splitBoss, megaHpFor, pickZone, setNext: (s) => { nextAt = now() + s * 1000; } } };
}
