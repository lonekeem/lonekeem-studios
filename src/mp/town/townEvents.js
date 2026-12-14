// Town co-op events for the online multiplayer zombie town (Quiet Falls): SIREN HORDES, World Boss CHARGE attacks, and the plaza BOUNTY BOARD (townBounty.js).
// Lone Keem Studios — original code. Builds on what the town already had instead of duplicating it:
//  - horde.js already runs night-time HORDE NIGHTS (every ~3rd town night = about once an hour of play). The SIREN HORDE here fills the gap: about every
//    12 real minutes of town time a siren + 20 s warning banner, then a ~3 minute wave that streams in through the same pooled spawner (Z.hordeSpawn),
//    the same per-device cap (HD.capNow(), which follows the graphics-quality setting), the same horde LOD / shadow budget (Z.setHorde) and the same siren.
//    Everyone alive at the end shares a cash pot + Survivor Pass XP, and a results card shows every player's kills.
//  - worldboss.js already raises a World Boss with a top HP bar, a minimap skull and a telegraphed ground slam. This adds a telegraphed CHARGE
//    (red lane on the ground, wind-up roar, then a dash that hurts anyone left in the lane). The damage-share payout lives in worldboss.js splitBoss().
// Ownership follows zedSync.js: the zombie host (Z.authority) owns every schedule and spawn. State rides as small one-off world events (t:'tev*'),
// a host heartbeat every 4 s for late joiners / host hand-over; nothing touches the 8 Hz zombie stream budget.
// Phone budget: no lights, shared geometries/materials (one lane mesh, a few beam meshes), zombies pooled by zombies.js, everything disposed on exit.
// Debug / proof: ?townev=horde (siren horde ~3 s after entering), ?townev=boss (World Boss + charges every ~6 s), ?townev=bounty (board debug log); window.__atqTEV.
import * as THREE from 'three';
import { attachBounty } from './townBounty.js';

export const TE = { EVERY_MIN: 11 * 60, EVERY_MAX: 13 * 60, FIRST_MIN: 6 * 60, FIRST_MAX: 8 * 60, RETRY: 45, WARN_S: 20, WAVE_S: 180, RESULT_S: 10, BEAT_S: 4,
  CHARGE_MIN: 9, CHARGE_MAX: 13, CHARGE_WIND: 1.1, CHARGE_DUR: .8, CHARGE_W: 2.6, CHARGE_DMG: 30, CHARGE_NEAR: 7, CHARGE_FAR: 26 };
export const HMODE = { NONE: 0, WARN: 1, WAVE: 2, RESULT: 3 };
/** how many infected a siren horde sends in total: 30 solo, +12 per extra player, never over 90 */
export const hordeTotal = (players = 1) => Math.min(90, 30 + 12 * Math.max(0, (players | 0) - 1));
/** how many siren-horde zombies may be up at once: 18 solo, +5 per extra player, under the device cap and a hard 40 */
export const hordeConcurrent = (players = 1, deviceCap = 30) => Math.max(10, Math.min(40, deviceCap, 18 + 5 * Math.max(0, (players | 0) - 1)));
/** shared pot: $300 base, +$150 per extra player, +$5 per kill, max $1500. Split evenly between survivors, never under $100 each. */
export function hordeShare(reports, players = 1) {
  const R = reports || []; const team = R.reduce((a, r) => a + (r.k | 0), 0); const surv = R.filter(r => r.s).length;
  const pot = Math.min(1500, 300 + 150 * Math.max(0, (players | 0) - 1) + 5 * team); const share = surv ? Math.max(100, Math.round(pot / surv / 5) * 5) : 0;
  return { pot, share, team, surv };
}
export const hordeXp = (kills = 0, survived = true) => survived ? 50 + Math.min(100, 2 * (kills | 0)) : 15;

const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, '');
const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const TIP_KEY = 'atq.tev.tips.v1';
const TIPS = {
  horde: { title: 'HORDE', tips: ['Stick with your team.', 'Stay alive for 3 minutes.', 'Everyone left standing gets paid.'] },
  boss: { title: 'WORLD BOSS', tips: ['Get out of the red lane.', 'The boss runs in a straight line.', 'More damage means more cash.'] },
  bounty: { title: 'BOUNTY BOARD', tips: ['Tap the green GO.', 'Grab crates in one tap.', 'Walk the survivor back to the board.'] },
};
/** Town-event cosmetics (game/cosItems.js, trophy: true, never sold). MVP / winner bonus on top of the cash share. */
const COS_ID = { horde: 'cj_siren', boss: 'ws_charge', bounty: 'ch_bounty' };
const COS_NAME = { cj_siren: 'Siren Jacket', ws_charge: 'Charge Red', ch_bounty: 'Bounty Cap' };
const CSS = '#tevBanner{position:absolute;left:54%;top:calc(max(6px,env(safe-area-inset-top)) + 112px);transform:translate(-50%,-6px);z-index:9;pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;text-align:center;color:#ffe3d6;font:800 14px/1.2 system-ui,sans-serif;text-shadow:0 1px 3px #000;max-width:min(42vw,280px)}'
  + '#tevBanner.on{opacity:1;transform:translate(-50%,0)}'
  + '#tevBanner .tt{display:block;padding:5px 14px;border-radius:9px;background:linear-gradient(180deg,rgba(130,20,14,.94),rgba(70,8,8,.94));border:1px solid #ff6a3d;letter-spacing:.06em;font-size:16px;box-shadow:0 0 18px rgba(255,70,30,.45)}'
  + '#tevBanner .ts{display:block;margin-top:4px;padding:3px 12px;border-radius:999px;background:rgba(10,10,12,.84);border:1px solid #ff6a3d88;font-weight:650;font-size:12px;letter-spacing:.02em}'
  + '#tevBanner.ok .tt{background:linear-gradient(180deg,rgba(24,92,44,.95),rgba(10,52,26,.95));border-color:#9be37a;box-shadow:0 0 18px rgba(120,255,120,.35)}'
  + '#tevPill{position:absolute;left:54%;top:calc(max(6px,env(safe-area-inset-top)) + 148px);transform:translateX(-50%);z-index:8;pointer-events:none;display:none;padding:4px 12px;border-radius:999px;background:rgba(90,10,8,.88);border:1px solid #ff6a3d;color:#fff;font:800 12px/1.2 system-ui,sans-serif;letter-spacing:.04em;white-space:nowrap;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}'
  + '#tevPill.on{display:block}'
  + '#tevCard{position:fixed;left:50%;top:52%;transform:translate(-50%,-50%) scale(.96);z-index:81;display:none;min-width:250px;max-width:min(78vw,340px);max-height:78vh;overflow:auto;padding:12px 14px 10px;border-radius:14px;background:linear-gradient(180deg,rgba(28,30,36,.97),rgba(12,13,16,.97));border:1px solid #ff8a5a;box-shadow:0 10px 40px rgba(0,0,0,.6);color:#eee;font:600 13px/1.3 system-ui,sans-serif;transition:transform .25s}'
  + '#tevCard.on{display:block;transform:translate(-50%,-50%) scale(1)}'
  + '#tevCard h3{margin:0 0 2px;font:900 18px/1.2 system-ui,sans-serif;letter-spacing:.06em;color:#ffb48a;text-align:center}'
  + '#tevCard .sub{text-align:center;color:#bbb;font-size:12px;margin-bottom:8px}'
  + '#tevCard table{width:100%;border-collapse:collapse}#tevCard td{padding:4px 6px;border-top:1px solid #ffffff14}#tevCard td.k{text-align:right;font-variant-numeric:tabular-nums;font-weight:800}'
  + '#tevCard tr.me td{color:#ffd34a}#tevCard td.st{width:18px;text-align:center}'
  + '#tevCard .rw{margin-top:8px;padding:7px 8px;border-radius:9px;background:rgba(60,140,70,.22);border:1px solid #9be37a66;text-align:center;font-weight:800;color:#d9ffd0}'
  + '#tevCard .rw.no{background:rgba(140,40,30,.22);border-color:#ff6a3d66;color:#ffd0c4}'
  + '#tevCard button{display:block;margin:10px auto 0;min-height:56px;min-width:160px;padding:0 22px;border-radius:14px;border:1px solid #ff8a5a;background:#2a1a14;color:#fff;font:800 16px system-ui,sans-serif}'
  + '#tevTips{position:fixed;left:50%;top:48%;transform:translate(-50%,-50%);z-index:82;display:none;width:min(72vw,300px);padding:12px 12px 10px;border-radius:16px;background:linear-gradient(180deg,rgba(22,28,24,.97),rgba(10,12,14,.97));border:2px solid #9be37a;box-shadow:0 12px 36px rgba(0,0,0,.65);color:#f4fff6;font:600 14px/1.35 system-ui,sans-serif;pointer-events:auto;text-align:left}'
  + '#tevTips.on{display:block}#tevTips.back{visibility:hidden}'
  + '#tevTips h3{margin:0 0 8px;text-align:center;font:900 16px/1.1 system-ui,sans-serif;letter-spacing:.08em;color:#d9ffd0}'
  + '#tevTips ul{margin:0;padding:0 0 0 18px}#tevTips li{margin:4px 0}'
  + '#tevTips button{display:block;width:100%;margin:10px 0 0;min-height:56px;border-radius:14px;border:0;background:#1f8a3b;color:#fff;font:900 18px system-ui,sans-serif;letter-spacing:.04em}'
  + '@media (max-height:430px){#tevBanner{top:calc(max(4px,env(safe-area-inset-top)) + 104px)}#tevBanner .tt{font-size:15px;padding:4px 10px}#tevPill{top:calc(max(4px,env(safe-area-inset-top)) + 142px)}#tevCard{max-height:86vh;padding:8px 12px}#tevTips{top:66%;padding:10px}}';

export function attachTownEvents(o) {
  const { scene, net, Z, me, remotes, toast, aud, root, getHd, getNb, getWb, busy, hurt, col, heightAt, myName, nameOf, pay, xp, feed, phase } = o;
  const now = () => performance.now();
  const myId = () => (net && net.id) || 'me';
  let q = null; try { q = new URLSearchParams(location.search).get('townev'); } catch (e) { /* no query */ }
  const dbg = String(q || ''); const has = (k) => dbg.split(',').includes(k) || dbg === 'all';
  const disposers = [];
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style); disposers.push(() => style.remove());
  const host = root || document.body;
  const bn = document.createElement('div'); bn.id = 'tevBanner'; bn.innerHTML = '<span class="tt"></span><span class="ts"></span>'; host.appendChild(bn); disposers.push(() => bn.remove());
  const pill = document.createElement('div'); pill.id = 'tevPill'; host.appendChild(pill); disposers.push(() => pill.remove());
  const card = document.createElement('div'); card.id = 'tevCard'; document.body.appendChild(card); disposers.push(() => card.remove());
  const tips = document.createElement('div'); tips.id = 'tevTips'; tips.setAttribute('role', 'dialog'); document.body.appendChild(tips); disposers.push(() => tips.remove());
  const bT = bn.querySelector('.tt'), bS = bn.querySelector('.ts'); let banT = 0, cardT = 0, tipNext = null, bossTipped = false;
  const readTips = () => { try { const o = JSON.parse(localStorage.getItem(TIP_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const writeTips = (o) => { try { localStorage.setItem(TIP_KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } };
  function paintTip(kind) {
    const T = TIPS[kind]; if (!T) return;
    tips.dataset.k = kind; tips.classList.add('on');
    tips.innerHTML = '<h3>' + esc(T.title) + '</h3><ul>' + T.tips.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul><button type="button">GOT IT</button>';
    tips.querySelector('button').onclick = () => {
      const k = tips.dataset.k; const o = readTips(); o[k] = 1; writeTips(o);
      tips.classList.remove('on'); tips.innerHTML = '';
      const n = tipNext; tipNext = null;
      if (k === 'bounty') { try { BB && BB.openPanel(); } catch (e) { /* panel */ } }
      else if (n) showTip(n);
    };
  }
  function showTip(kind) {
    if (!TIPS[kind] || readTips()[kind]) return false;
    if (tips.classList.contains('on')) { if (tips.dataset.k !== kind) tipNext = kind; return true; }
    paintTip(kind); return true;
  }
  function banner(t, s, sec = 5, ok = false) { bT.textContent = t; bS.textContent = s || ''; bS.style.display = s ? '' : 'none'; bn.classList.toggle('ok', !!ok); bn.classList.add('on'); banT = sec; }
  const sfx = (name, vol = .8) => { try { aud && aud.play && aud.play(name, { vol, flat: true }); } catch (e) { /* sfx */ } };
  const siren = (k) => { try { aud && aud.hordeSiren && aud.hordeSiren(k); } catch (e) { /* sfx */ } };
  const isHost = () => !!(Z && Z.authority);
  const players = () => { const L = [{ id: myId(), x: me.x, z: me.z, dead: me.dead > 0, me: true }]; try { for (const r of remotes.values()) if (r && r.av) L.push({ id: r.id, x: r.x, z: r.z, dead: !!r.dead }); } catch (e) { /* remotes */ } return L; };
  const send = (e) => { try { if (net && net.peers && net.peers.size) net.evt(e); } catch (err) { /* net */ } };
  const nm = (id) => { try { return String((id === myId() ? myName() : nameOf(id)) || 'Survivor').slice(0, 16); } catch (e) { return 'Survivor'; } };

  // ===================== SIREN HORDE =====================
  const H = { id: 0, mode: HMODE.NONE, endAt: 0, spawned: 0, total: 0, n: 1, nextAt: now() + (has('horde') ? 8 : TE.FIRST_MIN + Math.random() * (TE.FIRST_MAX - TE.FIRST_MIN)) * 1000 };
  let myKills = 0, died = false, reports = new Map(), shown = 0, paidId = 0, spawnAcc = 0, warnTick = -1, beatT = 0, waveDur = TE.WAVE_S, warnDur = TE.WARN_S;
  const left = () => Math.max(0, (H.endAt - now()) / 1000);
  const deviceCap = () => { try { const hd = getHd && getHd(); return hd && hd.capNow ? hd.capNow() : 30; } catch (e) { return 30; } };
  const othersBusy = () => { try { const hd = getHd && getHd(), nb = getNb && getNb(), wb = getWb && getWb(); return !!(hd && hd.active && hd.active()) || !!(nb && nb.engaged && nb.engaged()) || !!(wb && wb.engaged && wb.engaged()) || !!(busy && busy()); } catch (e) { return false; } };
  const duskWindow = () => { try { const p = phase ? phase() : 0; return p > .5 && p < .86; } catch (e) { return false; } }; // the night horde / Nightfall pack own dusk
  function hSetMode(m, silent) {
    if (H.mode === m) return; const prev = H.mode; H.mode = m;
    try { if (Z && Z.setHorde) Z.setHorde(m === HMODE.WAVE); } catch (e) { /* lod */ }
    if (m === HMODE.WARN) { myKills = 0; died = false; reports = new Map(); warnTick = -1; if (!silent) { banner('HORDE COMING', 'Stick together · ' + mmss(left()), 6); siren('warn'); showTip('horde'); try { toast && toast('Horde coming. Stick together.', 2.4); } catch (e) { /* toast */ } try { feed && feed('<i>SIREN</i><b>HORDE COMING</b>'); } catch (e) { /* feed */ } } }
    if (m === HMODE.WAVE) { if (prev !== HMODE.WARN) { myKills = 0; died = false; reports = new Map(); } if (!silent) { banner('HORDE IS HERE', 'Stay alive · ' + mmss(left()), 5); siren('start'); sfx('z_growl3', .7); } }
    if (m === HMODE.RESULT) { const k = { t: 'tevk', w: H.id, k: myKills | 0, s: died ? 0 : 1 }; reports.set(myId(), { id: myId(), k: k.k, s: k.s }); send(k); setTimeout(() => showCard(), 2200); }
    if (m === HMODE.NONE) { pill.classList.remove('on'); }
  }
  function hStart(o2 = {}) { H.id = ((Date.now() % 1e8) | 0) + 1; H.n = Math.max(1, players().length); H.total = hordeTotal(H.n); H.spawned = 0; warnDur = o2.warn != null ? o2.warn : TE.WARN_S; waveDur = o2.wave != null ? o2.wave : TE.WAVE_S; H.endAt = now() + warnDur * 1000; hSetMode(HMODE.WARN); beat(); }
  function hostHorde(dt) {
    const t = now();
    if (H.mode === HMODE.NONE) {
      if (t < H.nextAt) return;
      if (!has('horde') && (othersBusy() || duskWindow())) { H.nextAt = t + TE.RETRY * 1000; return; }
      hStart(); return;
    }
    if (H.mode === HMODE.WARN) { if (t >= H.endAt) { H.endAt = t + waveDur * 1000; spawnAcc = 0; hSetMode(HMODE.WAVE); beat(); } return; }
    if (H.mode === HMODE.WAVE) {
      spawnAcc += dt; const st = (Z.stats && Z.stats()) || {}; const alive = st.alive || 0, hz = Z.hordeAlive ? Z.hordeAlive() : 0; const cap = hordeConcurrent(H.n, deviceCap());
      if (spawnAcc >= .7 && H.spawned < H.total && t < H.endAt - 8000) { spawnAcc = 0; let can = Math.min(cap - hz, deviceCap() - alive, hz < cap * .5 ? 3 : 2);
        while (can-- > 0 && H.spawned < H.total) { const r = Math.random(); const kind = (H.spawned % 15 === 14) ? 'tank' : r < .26 ? 'runner' : 'walker'; let z = null; try { z = Z.hordeSpawn(kind); } catch (e) { /* spawn */ } if (!z) break; z.sirenH = H.id; H.spawned++; } }
      const cleared = H.spawned >= H.total && hz === 0;
      if (t >= H.endAt || cleared) { H.endAt = t + TE.RESULT_S * 1000; H.nextAt = t + (TE.EVERY_MIN + Math.random() * (TE.EVERY_MAX - TE.EVERY_MIN)) * 1000; hSetMode(HMODE.RESULT); beat(); }
      return;
    }
    if (H.mode === HMODE.RESULT && t >= H.endAt) { hSetMode(HMODE.NONE); beat(); }
  }
  function hTick(dt) {
    if (isHost()) hostHorde(dt);
    if (H.mode === HMODE.WAVE && me.dead > 0) died = true;
    if (H.mode === HMODE.WARN) { const s = Math.ceil(left()); if (s !== warnTick) { warnTick = s; bT.textContent = 'HORDE COMING'; bS.textContent = mmss(s) + ' left · stick together'; bS.style.display = ''; bn.classList.add('on'); banT = Math.max(banT, 1.2); if (s === 10 || s === 5) siren('warn'); } }
    if (H.mode === HMODE.WAVE) { pill.textContent = 'HORDE IS HERE · ' + mmss(left()); bT.textContent = 'HORDE IS HERE'; bS.textContent = mmss(left()) + ' left'; bS.style.display = ''; bn.classList.add('on'); banT = Math.max(banT, 1.2); } else if (H.mode !== HMODE.WARN) pill.classList.remove('on');
    if (H.mode === HMODE.WARN) pill.textContent = 'HORDE COMING · ' + mmss(left());
  }
  function unlockCos(id) {
    try {
      const sv = window.__atq && window.__atq.save; if (!sv || !id) return null;
      const have = Array.isArray(sv.cosmetics) ? sv.cosmetics : []; const fresh = !have.includes(id);
      if (fresh) { sv.cosmetics = [...have, id]; import('../../game/data.js').then(m => m.writeSave(localStorage, sv)).catch(() => {}); }
      return { id, name: COS_NAME[id] || id, fresh };
    } catch (e) { return null; }
  }
  /** ONE reward grant for town co-op events. Season pass, daily challenges and ranked can hook this later.
   *  grantMatchRewards({ mode, won, kills, mvp, cash, xp, why })
   *  Cash is the even share (horde / bounty) or the boss damage split. The MVP bonus is +40 XP plus one cosmetic. */
  function grantMatchRewards(o = {}) {
    const mode = o.mode || 'town', won = !!o.won, kills = Math.max(0, o.kills | 0), mvp = !!o.mvp;
    const cash = won ? Math.max(0, Math.round(+o.cash || 0)) : 0;
    let xpN = Math.max(0, Math.round(+o.xp || 0)); if (won && mvp) xpN += 40;
    let cosmetic = null; const cid = COS_ID[mode];
    if (won && cid && (mvp || mode === 'bounty')) cosmetic = unlockCos(cid);
    try { if (cash && pay) pay(cash, o.why || mode); } catch (e) { /* wallet */ }
    try { if (xpN && xp) xp(xpN, o.why || mode); } catch (e) { /* xp */ }
    return { mode, won, kills, mvp, cash, xp: xpN, cosmetic };
  }
  function showCard() {
    if (shown === H.id) return; shown = H.id;
    const P = players(); const R = [...reports.values()]; for (const p of P) if (!reports.has(p.id)) R.push({ id: p.id, k: 0, s: p.dead ? 0 : 1, late: 1 });
    const sh = hordeShare(R.filter(r => !r.late || r.k), Math.max(H.n, P.length)); R.sort((a, b) => b.k - a.k);
    const mine = reports.get(myId()) || { k: myKills, s: died ? 0 : 1 };
    const maxK = R.reduce((a, r) => Math.max(a, r.k | 0), 0);
    const mvp = !!(mine.s && (mine.k | 0) > 0 && (mine.k | 0) === maxK);
    const baseXp = hordeXp(mine.k, !!mine.s); const cash = mine.s ? sh.share : 0;
    let g = { cash, xp: baseXp + (mvp ? 40 : 0), cosmetic: null };
    if (paidId !== H.id) { paidId = H.id; g = grantMatchRewards({ mode: 'horde', won: !!mine.s, kills: mine.k | 0, mvp, cash, xp: baseXp, why: 'Survived the siren horde' }); try { dispatchEvent(new CustomEvent('atq:horde', { detail: { siren: 1, killed: mine.k } })); } catch (e) { /* weekly */ } sfx('coins', .6); }
    const cos = g.cosmetic && g.cosmetic.fresh ? ' · ' + esc(g.cosmetic.name) : '';
    const rows = R.slice(0, 8).map(r => '<tr class="' + (r.id === myId() ? 'me' : '') + '"><td class="st">' + (r.s ? '✅' : '💀') + '</td><td>' + esc(nm(r.id)) + (r.id === myId() && mvp ? ' · MVP' : '') + '</td><td class="k">' + (r.k | 0) + ' kills</td></tr>').join('');
    card.innerHTML = '<h3>' + (mine.s ? 'YOU SURVIVED!' : 'YOU WENT DOWN') + '</h3><div class="sub">Team put down ' + sh.team + ' infected · ' + sh.surv + ' of ' + R.length + ' made it</div><table>' + rows + '</table>'
      + '<div class="rw' + (mine.s ? '' : ' no') + '">' + (mine.s ? ('+$' + g.cash + ' · +' + g.xp + ' XP' + cos) : ('You went down · +' + g.xp + ' XP')) + '</div><button type="button">OK</button>';
    card.querySelector('button').onclick = () => { card.classList.remove('on'); cardT = 0; };
    card.classList.add('on'); cardT = 9;
  }

  // ===================== WORLD BOSS CHARGE =====================
  const C = { t: 0, next: (has('boss') ? 4 : TE.CHARGE_MIN), cur: null, hitId: 0 };
  let laneMesh = null;
  function lane() {
    if (laneMesh || !scene) return laneMesh; const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, .5);
    const m = new THREE.MeshBasicMaterial({ color: '#ff2a12', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    laneMesh = new THREE.Mesh(g, m); laneMesh.renderOrder = 3; laneMesh.visible = false; laneMesh.frustumCulled = false; scene.add(laneMesh);
    disposers.push(() => { try { scene.remove(laneMesh); g.dispose(); m.dispose(); } catch (e) { /* gone */ } }); return laneMesh;
  }
  const bossZ = () => { try { const wb = getWb && getWb(); return wb && wb.active && wb.active() && wb.boss ? wb.boss() : null; } catch (e) { return null; } };
  function startCharge(c) { // c = { id, s: sid, a: [x,z], b: [x,z] } (same on every phone)
    const L = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]); if (L < 2) return;
    C.cur = { id: c.id, sid: c.s, a: c.a, b: c.b, L, t0: now(), wind: TE.CHARGE_WIND * 1000, dur: TE.CHARGE_DUR * 1000, hit: false };
    const m = lane(); if (m) { m.visible = true; m.position.set(c.a[0], .07, c.a[1]); m.rotation.y = Math.atan2(c.b[0] - c.a[0], c.b[1] - c.a[1]); m.scale.set(TE.CHARGE_W, 1, L); }
    const d = Math.hypot(me.x - c.a[0], me.z - c.a[1]); if (d < 40) { sfx('tank_charge' + (c.id & 1), .9); if (d < 22) try { toast && toast('The boss is lining up a CHARGE · get out of the red lane!', 1.6); } catch (e) { /* toast */ } }
  }
  function hostCharge(dt) {
    const z = bossZ(); if (!z || z.dead || C.cur) { C.t = 0; return; }
    if ((C.t += dt) < C.next) return; C.t = 0; C.next = has('boss') ? 6 : TE.CHARGE_MIN + Math.random() * (TE.CHARGE_MAX - TE.CHARGE_MIN);
    const p = z.root.position; let best = null, bd = 1e9; for (const pl of players()) { if (pl.dead) continue; const d = Math.hypot(pl.x - p.x, pl.z - p.z); if (d >= TE.CHARGE_NEAR && d <= TE.CHARGE_FAR && d < bd) { bd = d; best = pl; } }
    if (!best) { C.t = C.next - 2; return; }
    const dx = (best.x - p.x) / bd, dz = (best.z - p.z) / bd; const want = Math.min(TE.CHARGE_FAR + 4, bd + 4); let L = 0;
    for (let s = 1; s <= want; s += .5) { const x = p.x + dx * s, zz = p.z + dz * s; if (col && col.hit && col.hit(x, zz, .9)) break; L = s; }
    if (L < 5) { C.t = C.next - 2; return; }
    const c = { t: 'tevc', id: ((Date.now() % 1e7) | 0) + 1, s: z.sid | 0, a: [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10], b: [Math.round((p.x + dx * L) * 10) / 10, Math.round((p.z + dz * L) * 10) / 10] };
    send(c); startCharge(c);
  }
  function tickCharge(dt) {
    if (isHost()) hostCharge(dt);
    const c = C.cur; if (!c) return; const t = now() - c.t0; const m = laneMesh;
    if (t < c.wind) { if (m) m.material.opacity = .25 + .35 * (.5 + .5 * Math.sin(t / 60)); return; }
    const k = Math.min(1, (t - c.wind) / c.dur); const x = c.a[0] + (c.b[0] - c.a[0]) * k, zz = c.a[1] + (c.b[1] - c.a[1]) * k;
    if (m) m.material.opacity = .55 * (1 - k);
    if (isHost()) { const z = Z && Z.bySid ? Z.bySid(c.sid) : null; if (z && !z.dead && z.root) { z.root.position.x = x; z.root.position.z = zz; z.root.rotation.y = Math.atan2(c.b[0] - c.a[0], c.b[1] - c.a[1]); } }
    if (!c.hit && me.dead <= 0 && Math.hypot(me.x - x, me.z - zz) < TE.CHARGE_W * .5 + .9) { c.hit = true; try { hurt && hurt(TE.CHARGE_DMG); } catch (e) { /* hp */ } try { toast && toast('Charged by the boss!', 1.4); } catch (e) { /* toast */ } sfx('punch' + (c.id % 5), 1); }
    if (k >= 1) { C.cur = null; if (m) m.visible = false; if (Math.hypot(me.x - x, me.z - zz) < 30) sfx('tank_stomp' + (c.id & 1), .9); }
  }

  // ===================== BOUNTY BOARD =====================
  let BB = null; try { BB = attachBounty({ scene, Z, me, players, myId, isHost, send, toast, sfx, col, heightAt, nm, pay, xp, feed, host, dbg: has('bounty'), grant: grantMatchRewards, tip: showTip, solid: o.solid, quiet: () => H.mode === HMODE.WARN || H.mode === HMODE.WAVE || (() => { try { const wb = getWb && getWb(); return !!(wb && wb.active && wb.active()); } catch (e) { return false; } })() }); } catch (e) { console.warn('[bounty]', e); }

  // ===================== sync =====================
  function hRow() { return [H.id | 0, H.mode, Math.round(left()), H.spawned | 0, H.total | 0, H.n | 0, Math.max(0, Math.round((H.nextAt - now()) / 1000))]; }
  function beat() { if (!isHost()) return; beatT = 0; const e = { t: 'tevS', h: hRow() }; try { if (BB) e.b = BB.snap(); } catch (err) { /* bounty */ } send(e); }
  function applyH(r) {
    if (!Array.isArray(r)) return; const [id, mode, l, sp, tot, n, nx] = r; const fresh = (id | 0) !== H.id;
    H.id = id | 0; H.spawned = sp | 0; H.total = tot | 0; H.n = n | 0; const end = now() + (l | 0) * 1000; if (Math.abs(end - H.endAt) > 1500) H.endAt = end; if (typeof nx === 'number') H.nextAt = now() + nx * 1000;
    if (mode !== H.mode) { if (fresh && mode === HMODE.RESULT) { H.mode = mode; return; } hSetMode(mode | 0, fresh && mode === HMODE.WAVE && (l | 0) < waveDur - 15); }
  }
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || e.t.slice(0, 3) !== 'tev') return false;
    if (e.t === 'tevS') { if (isHost() && from !== myId()) { /* two hosts for a moment: the zombie host election settles it */ } if (!isHost()) { try { applyH(e.h); } catch (err) { console.warn('[townev] h', err); } try { if (BB && e.b) BB.apply(e.b); } catch (err) { console.warn('[townev] b', err); } } return true; }
    if (e.t === 'tevk') { if ((e.w | 0) === H.id || (e.w | 0) === shown) reports.set(from, { id: from, k: Math.max(0, Math.min(999, e.k | 0)), s: e.s ? 1 : 0 }); return true; }
    if (e.t === 'tevc') { try { if (Array.isArray(e.a) && Array.isArray(e.b)) startCharge(e); } catch (err) { /* charge */ } return true; }
    if (e.t === 'tevB') { try { BB && BB.onReq(e, from); } catch (err) { console.warn('[townev] req', err); } return true; }
    return true;
  }
  const prevEvt = net && net.onEvt; if (net) net.onEvt = (e, id) => { try { if (onEvt(e, id)) return; } catch (err) { console.warn('[townev] evt', err); } return prevEvt && prevEvt(e, id); };
  const prevKill = Z && Z.onMyKill; if (Z) Z.onMyKill = (z, o2) => { try { prevKill && prevKill(z, o2); } catch (e) { /* earlier hooks */ } if (H.mode === HMODE.WAVE) myKills++; try { BB && BB.onMyKill && BB.onMyKill(z); } catch (e) { /* bounty */ } };

  let wasHost = isHost();
  function update(dt) {
    dt = Math.min(.25, Math.max(0, dt || 0));
    try { hTick(dt); } catch (e) { if (!update._h) { update._h = 1; console.warn('[townev] horde', e); } }
    try { tickCharge(dt); } catch (e) { if (!update._c) { update._c = 1; console.warn('[townev] charge', e); } }
    try { BB && BB.update(dt); } catch (e) { if (!update._b) { update._b = 1; console.warn('[townev] bounty', e); } }
    if (!bossTipped) { try { const wb = getWb && getWb(); if (wb && wb.active && wb.active()) { bossTipped = true; showTip('boss'); } } catch (e) { /* boss tip */ } }
    tips.classList.toggle('back', card.classList.contains('on'));
    const tipOn = tips.classList.contains('on') && !tips.classList.contains('back');
    const panelOn = !!(BB && BB.panelOn && BB.panelOn());
    bn.style.visibility = tipOn ? 'hidden' : '';
    try { const pe = document.getElementById('prompt'); if (pe) pe.style.visibility = (tipOn || panelOn) ? 'hidden' : ''; const wb = document.getElementById('wbBanner'); if (wb) wb.style.visibility = tipOn ? 'hidden' : ''; const to = document.getElementById('toast'); if (to) to.style.visibility = tipOn ? 'hidden' : ''; } catch (e) { /* hud */ }
    const h = isHost(); if (h && !wasHost) beat(); wasHost = h;
    if (h && (beatT += dt) >= (BB && BB.fast && BB.fast() ? 1 / 3 : TE.BEAT_S)) beat();
    if (banT > 0) { banT -= dt; if (banT <= 0) bn.classList.remove('on'); }
    if (cardT > 0) { cardT -= dt; if (cardT <= 0) card.classList.remove('on'); }
  }
  function acts(px, pz) { try { return BB ? BB.acts(px, pz) : []; } catch (e) { return []; } }
  function mini(g, X, Z2, R, rot) { try { BB && BB.mini(g, X, Z2, R, rot); } catch (e) { /* bounty */ } }
  let disposed = false;
  function dispose() {
    if (disposed) return; disposed = true;
    try { const pe = document.getElementById('prompt'); if (pe) pe.style.visibility = ''; const wb = document.getElementById('wbBanner'); if (wb) wb.style.visibility = ''; const to = document.getElementById('toast'); if (to) to.style.visibility = ''; } catch (e) { /* hud */ }
    try { if (H.mode === HMODE.WAVE && Z && Z.setHorde) Z.setHorde(false); } catch (e) { /* z */ }
    try { BB && BB.dispose(); } catch (e) { /* bounty */ }
    for (const f of disposers.splice(0)) { try { f(); } catch (e) { /* dom / gl */ } }
    try { if (window.__atqTEV === api) delete window.__atqTEV; } catch (e) { /* ignore */ }
  }
  const api = { update, acts, mini, dispose, onEvt, state: H, HMODE, TE, grantMatchRewards, get bounty() { return BB; }, active: () => H.mode === HMODE.WARN || H.mode === HMODE.WAVE,
    debug: { horde: (o2) => { if (!isHost()) return false; hSetMode(HMODE.NONE, true); hStart(o2 || {}); return true; }, skipWarn: () => { if (H.mode === HMODE.WARN) H.endAt = now(); }, endWave: () => { if (H.mode === HMODE.WAVE) H.endAt = now(); },
      kills: () => myKills, addKill: (n = 1) => { myKills += n; }, charge: () => { C.t = 99; C.next = 0; }, chargeState: () => C.cur && { a: C.cur.a, b: C.cur.b, hit: C.cur.hit }, reports: () => [...reports.values()], hordeShare, hordeTotal, hordeConcurrent } };
  try { window.__atqTEV = api; } catch (e) { /* ignore */ }
  if (has('boss')) { const tryBoss = () => { if (disposed) return; try { const wb = getWb && getWb(); if (H.mode !== HMODE.NONE || !isHost() || !wb) { setTimeout(tryBoss, 3000); return; } if (!wb.engaged()) wb.debug.start({}); } catch (e) { /* boss */ } }; setTimeout(tryBoss, 9000); } // debug: raise a World Boss once no siren horde is running
  return api;
}
