// AQG-116 NIGHTFALL PACK for Quiet Falls (solo, co-op and the online town).
// When night falls (DN phase 0.80, every night that is not already a Horde Night) a short warning banner shows
// ("Nightfall — Runners & a Brute spotted in town!"), a manageable pack of Night Runners streams in out of sight and
// ONE Armored Brute (boss) walks in with a skull on the minimap. Everyone who damaged the Brute shares a $400-$600 pot,
// plus ammo and kits, and the whole town sees "Armored Brute down".
// Same ownership model as horde.js / zedSync.js: the zombie HOST owns the state and spawns; it rides in every zombie snapshot as `nb`
// (no new message type, a few bytes), guests only render the host's zombies and show the same banner / bar / payout.
// Never in the family farm: spawns are 58-112 m out from players who are not inside the farm, zombies.js keeps nite zombies out of the fence
// (calm / wander when everyone is inside). Phone budget: <= 5 Night Runners (4 on Low) at once + 1 Brute, shared materials, 2 extra draw calls per runner.
import * as THREE from 'three';
import { BRUTE } from '../../game/zedKinds.js';
import { resolveQuality } from '../../game/quality.js';

export const NB = { HP_MUL: 1.5, START_P: .8, DAWN_P: .25, BOSS_DELAY: 7, GAP: 1.1, RUNNERS: 8, PER_EXTRA: 3, MAX_RUNNERS: 16, POT_MIN: 400, POT_MAX: 600, POT_PER_EXTRA: 75, MIN_SHARE: .04, MIN_DMG: 25, KILL_SHOW_S: 14 };
const MODE = { NONE: 0, ACTIVE: 1, DONE: 2 };
const LS_KEY = 'atq.nightboss.v1';

/** Brute hit points for this many players in the town (base 800, +300 per extra player up to +900) */
export const bruteHpFor = (players = 1) => BRUTE.hp + BRUTE.hpPerExtra * Math.min(BRUTE.maxExtra, Math.max(0, (players | 0) - 1));
/** how many Night Runners come with the Brute */
export const runnerCountFor = (players = 1) => Math.min(NB.MAX_RUNNERS, NB.RUNNERS + NB.PER_EXTRA * Math.max(0, (players | 0) - 1));
/** the shared Brute pot: $400 for one player, +$75 per extra player who took part, never over $600 */
export const brutePot = (contributors = 1) => Math.min(NB.POT_MAX, NB.POT_MIN + NB.POT_PER_EXTRA * Math.max(0, (contributors | 0) - 1));
/** Night Runner drop for the player who lands the last hit: cash $18-30 (+50% headshot) and 10 rounds for the gun in hand */
export const runnerDrop = (r = Math.random(), head = false) => ({ cash: Math.round((18 + Math.floor(r * 13)) * (head ? 1.5 : 1)), ammo: head ? 14 : 10 });
/** damage map { playerId: damage } -> who gets paid. Needs max(25, 4% of the Brute's hp) of damage to count. Pot split: 25% equal + 75% by damage share, rounded to $5, the parts add up to the pot. */
export function splitBrute(dmgBy, maxHp) {
  const need = Math.max(NB.MIN_DMG, NB.MIN_SHARE * maxHp); const q = Object.entries(dmgBy || {}).filter(([, d]) => d >= need);
  if (!q.length) return { pot: 0, pay: [], total: 0 };
  const total = q.reduce((a, [, d]) => a + d, 0), pot = brutePot(q.length); const pay = q.map(([id, d]) => [id, Math.round(pot * (.25 / q.length + .75 * d / total) / 5) * 5]);
  const diff = pot - pay.reduce((a, [, c]) => a + c, 0); if (diff) { let k = 0; for (let i = 1; i < pay.length; i++) if (pay[i][1] > pay[k][1]) k = i; pay[k][1] += diff; }
  return { pot, pay, total };
}

const CSS = `#nbBanner{position:absolute;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 100px);transform:translate(-50%,-6px);z-index:9;pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;text-align:center;color:#e9ddff;font:800 14px/1.25 system-ui,sans-serif;max-width:min(88vw,540px)}
#nbBanner.on{opacity:1;transform:translate(-50%,0)}
#nbBanner .nbt{display:block;padding:5px 14px;border-radius:9px;background:linear-gradient(180deg,rgba(54,20,92,.94),rgba(26,8,52,.94));border:1px solid #b98cff;letter-spacing:.03em;font-size:16px;box-shadow:0 0 18px rgba(150,90,255,.45)}
#nbBanner .nbs{display:block;margin-top:4px;padding:3px 12px;border-radius:999px;background:rgba(10,10,12,.82);border:1px solid #b98cff88;font-weight:650;font-size:12px;letter-spacing:.02em}
#nbBanner.ok .nbt{background:linear-gradient(180deg,rgba(24,92,44,.94),rgba(10,52,26,.94));border-color:#9be37a;box-shadow:0 0 18px rgba(120,255,120,.35)}
#nbBanner.ok .nbs{border-color:#9be37a88}
#nbBar{position:fixed;left:0;top:0;z-index:7;pointer-events:none;display:none;width:132px;margin-left:-66px;text-align:center;font:800 10px/1.1 system-ui,sans-serif;letter-spacing:.08em;color:#ffd9d0;text-shadow:0 1px 2px #000,0 0 4px #000;will-change:transform}
#nbBar .nbn{display:block;margin-bottom:2px}
#nbBar .nbk{display:block;height:9px;border-radius:5px;background:rgba(10,6,8,.78);border:1px solid #ff6a5a;overflow:hidden;box-shadow:0 0 8px rgba(255,60,40,.55)}
#nbBar .nbf{display:block;height:100%;width:100%;background:linear-gradient(90deg,#b3261e,#ff6a3d);transform-origin:left center}
#nbBar .nbh{display:block;margin-top:1px;font-size:9px;letter-spacing:.04em;font-weight:700;color:#fff}
@media (max-height:520px){#nbBanner{top:calc(max(4px,env(safe-area-inset-top)) + 106px);max-width:min(52vw,470px)}#nbBanner .nbt{font-size:14px;padding:3px 10px}#nbBanner .nbs{font-size:11px;padding:2px 10px}#nbBar{width:112px;margin-left:-56px}}`;

export function attachNightBoss({ DN, Z, cam, getMe, getPlayers, getHd, blocked, toast, aud, root, myId, nameOf, reward, announce, resolve = resolveQuality }) {
  const ST = { n: 0, mode: MODE.NONE, sid: 0, maxHp: 0, rem: 0, t: 0, kid: 0, pay: [], names: [], pot: 0 };
  let tryT = 0, armed = false, spawnAcc = 0, bossWant = false, banT = 0, lostT = 0, kidAt = 0, paidKid = 0, killsHere = 0, lastAliveRun = 0, forced = null;
  try { const d = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (d) { ST.n = d.n | 0; paidKid = d.kid | 0; } } catch (e) { /* private mode */ }
  const lsWrite = () => { try { localStorage.setItem(LS_KEY, JSON.stringify({ n: ST.n, kid: paidKid })); } catch (e) { /* private mode */ } };
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const bn = document.createElement('div'); bn.id = 'nbBanner'; bn.innerHTML = '<span class="nbt"></span><span class="nbs"></span>'; (root || document.body).appendChild(bn);
  const bT = bn.querySelector('.nbt'), bS = bn.querySelector('.nbs');
  const bar = document.createElement('div'); bar.id = 'nbBar'; bar.innerHTML = '<span class="nbn">ARMORED BRUTE</span><span class="nbk"><i class="nbf"></i></span><span class="nbh"></span>'; document.body.appendChild(bar);
  const barF = bar.querySelector('.nbf'), barH = bar.querySelector('.nbh');
  function banner(title, sub, sec = 6, ok = false) { bT.textContent = title; bS.textContent = sub || ''; bS.style.display = sub ? '' : 'none'; bn.classList.toggle('ok', !!ok); bn.classList.add('on'); banT = sec; }
  const isHost = () => !!(Z && Z.authority);
  const players = () => { try { return Math.max(1, (getPlayers && getPlayers().length) || 1); } catch (e) { return 1; } };
  const sfx = (name, vol = .9) => { try { aud && aud.play && aud.play(name, { vol, flat: true }); } catch (e) { /* sfx */ } };
  const siren = (kind) => { try { aud && aud.hordeSiren && aud.hordeSiren(kind); } catch (e) { /* sfx */ } };
  const maxRun = () => { let q = 'med'; try { q = resolve().Q.name; } catch (e) { /* default */ } return q === 'low' ? 6 : 8; }; /* AQG-124: was 4 / 5 */
  const boss = () => (ST.sid && Z && Z.bySid) ? Z.bySid(ST.sid) : null;
  const liveRunners = () => { let n = 0; if (Z) for (const z of Z.zombies) if (z.nrunner && !z.dead && z.nite) n++; return n; };
  const active = () => ST.mode === MODE.ACTIVE;

  function setMode(m, silent) {
    if (ST.mode === m) return; ST.mode = m;
    if (m === MODE.ACTIVE) { if (!silent) { banner('Nightfall — Runners & a Brute spotted in town!', 'Find the skull on your minimap. Stay out of the dark alone.', 7); siren('start'); } }
    if (m === MODE.NONE) { bar.style.display = 'none'; }
  }

  // ---------- Brute kill: payout + town-wide announcement (everyone applies the same row once) ----------
  function applyKill(kid, pay, names, pot) {
    if (!kid || kid === paidKid) return; paidKid = kid; lsWrite(); kidAt = performance.now();
    ST.kid = kid; ST.pay = pay || []; ST.names = names || []; ST.pot = pot | 0;
    const mine = (pay || []).find(r => r[0] === myId());
    if (mine) try { dispatchEvent(new CustomEvent('atq:boss', { detail: { kind: 'brute', kid } })); } catch (e) { /* AQG-SP Survivor Pass XP */ }
    const who = (names || []).length ? names.join(' & ') : 'The town';
    banner('ARMORED BRUTE DOWN', who + (names && names.length ? ' took it down.' : ' brought it down.') + (pot ? ' $' + pot + ' shared.' : ''), 8, true);
    sfx('coins', .5);
    try { announce && announce('<i>BRUTE DOWN</i><b>' + String(who).replace(/[<>&]/g, '').slice(0, 40) + '</b>' + (pot ? ' · $' + pot : '')); } catch (e) { /* feed */ }
    if (mine) { try { dispatchEvent(new CustomEvent('atq:clanpts', { detail: { kind: 'boss', n: 1 } })); } catch (e) { /* clan points */ } try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'bosses', n: 1 } })); } catch (e) { /* AQG-139 */ } try { reward && reward({ cash: mine[1], brute: true, ammo: 30, medkit: 1, grenade: 1, why: 'Armored Brute bounty' }); } catch (e) { /* wallet */ } }
    bar.style.display = 'none';
  }
  function finishBoss(z) {
    const dm = z.dmgBy || {}; const me = myId(); const map = {}; for (const [k, v] of Object.entries(dm)) map[k === 'me' ? me : k] = (map[k === 'me' ? me : k] || 0) + v;
    const sp = splitBrute(map, ST.maxHp || z.maxHp || BRUTE.hp);
    const names = sp.pay.map(([id]) => String((nameOf && nameOf(id)) || 'Survivor').slice(0, 14)).slice(0, 4);
    const kid = ((Date.now() % 1e8) | 0) + 1; applyKill(kid, sp.pay, names, sp.pot);
    killsHere++; ST.sid = 0;
  }

  // ---------- host: schedule + spawns ----------
  function start(opts = {}) {
    ST.n++; lsWrite(); ST.t = 0; ST.maxHp = opts.hp || Math.round(bruteHpFor(players()) * NB.HP_MUL); /* AQG-124: Brute is 1.5x tougher in multiplayer (1200 solo, 1650 for 2) */ ST.rem = opts.runners != null ? opts.runners : runnerCountFor(players()); ST.sid = 0; bossWant = opts.boss !== false; spawnAcc = 0; ST.kid = 0; ST.pay = []; ST.names = []; ST.pot = 0; forced = opts.at || null;
    setMode(MODE.ACTIVE);
  }
  function hostTick(dt, p) {
    if (ST.mode === MODE.NONE) {
      if (p > .3 && p < .6) armed = true;
      let q = null; try { q = new URLSearchParams(location.search).get('nightboss'); } catch (e) { /* no query */ }
      if (armed && p >= NB.START_P && p < .99) { armed = false; if ((getHd && getHd() && getHd().active()) || (blocked && blocked())) return; /* a Horde Night already has its own tanks; a story mission / farm delivery skips this night */ start(); }
      else if (q != null && q !== '0' && !hostTick._q) { hostTick._q = 1; start(); }
      return;
    }
    if (ST.mode === MODE.ACTIVE) {
      if (p >= NB.DAWN_P && p < .6) { endNight(); return; }
      ST.t += dt;
      if (bossWant && ST.t >= NB.BOSS_DELAY && (tryT -= dt) <= 0) { tryT = 1; const z = Z.nightSpawn && Z.nightSpawn('brute', { at: forced, opts: { hp: ST.maxHp, maxHp: ST.maxHp } }); if (z) { z.dmgBy = {}; ST.sid = z.sid; bossWant = false; lostT = 0; sfx('boss_roar', 1); } }
      if (ST.rem > 0) { spawnAcc += dt; if (spawnAcc >= NB.GAP) { spawnAcc = 0; if (liveRunners() < maxRun()) { const z = Z.nightSpawn && Z.nightSpawn('nrunner', { at: forced ? [forced[0] + (Math.random() - .5) * 8, forced[1] + (Math.random() - .5) * 8] : null }); if (z) ST.rem--; } } }
      const z = boss();
      if (ST.sid && z && z.dead) { finishBoss(z); }
      else if (ST.sid && !z) { if ((lostT += dt) > 4) { ST.sid = 0; lostT = 0; } /* the Brute vanished (host change before the first snapshot): stop waiting */ }
      if (!bossWant && !ST.sid && ST.rem <= 0 && liveRunners() === 0) setMode(MODE.DONE);
    } else if (ST.mode === MODE.DONE) {
      if (p >= NB.DAWN_P && p < .6) endNight();
    }
  }
  function endNight() {
    const z = boss(); if (z && !z.dead) { try { Z.dropZ && Z.dropZ(z); } catch (e) { /* gone */ } try { toast && toast('The Brute slinks away at sunrise.', 2.6); } catch (e) { /* toast */ } }
    if (Z) for (const q of Z.zombies) if (q.nite && !q.dead) { q.nite = false; q.st = 'wander'; q.node = -1; }
    ST.sid = 0; bossWant = false; ST.rem = 0; setMode(MODE.NONE);
  }

  // ---------- guests follow the host's row ----------
  const snap = () => [1, ST.n | 0, ST.mode, ST.sid | 0, ST.maxHp | 0, Math.max(0, ST.rem | 0), Math.round(ST.t), (ST.kid && performance.now() - kidAt < NB.KILL_SHOW_S * 1000) ? [ST.kid, ST.pay, ST.names, ST.pot] : 0];
  function apply(r) {
    if (!Array.isArray(r) || r[0] !== 1) return;
    const [, n, mode, sid, maxHp, rem, el, k] = r; ST.n = n | 0; ST.sid = sid | 0; ST.maxHp = maxHp | 0; ST.rem = rem | 0; ST.t = el | 0;
    if (mode !== ST.mode) setMode(mode | 0, mode === MODE.ACTIVE && el > 12); /* joined late: no second "Nightfall" banner */
    if (Array.isArray(k) && k[0] && k[0] !== paidKid) applyKill(k[0], k[1], k[2], k[3]);
  }

  // ---------- local per-frame: banner timer, floating boss HP bar ----------
  const _v = new THREE.Vector3();
  function updateBar(dt) {
    const z = boss(); let show = false;
    if (z && !z.dead && z.root && z.root.visible && ST.mode === MODE.ACTIVE && !(banT > 0)) { /* not while a banner is up */
      const me = getMe && getMe(); const d = me ? Math.hypot(z.root.position.x - me.x, z.root.position.z - me.z) : 99;
      if (d < 60 || z.hp < (ST.maxHp || z.maxHp)) { // near, or already hurt: the whole fight has a bar
        _v.set(z.root.position.x, z.root.position.y + 2.15 * (z.scale || 1.9) + .35, z.root.position.z).project(cam);
        if (_v.z > -1 && _v.z < 1) {
          const W = innerWidth, H = innerHeight; let x = (_v.x * .5 + .5) * W, y = (-_v.y * .5 + .5) * H;
          x = Math.max(150, Math.min(W - 290, x)); y = Math.max(108, Math.min(H - 185, y)); /* stays in the middle of the screen: clear of the status bar, Chat / Say / Dance, minimap, joystick and action buttons */
          bar.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; show = true;
          const mx = ST.maxHp || z.maxHp || BRUTE.hp, k = Math.max(0, Math.min(1, z.hp / mx)); barF.style.transform = `scaleX(${k.toFixed(3)})`; barH.textContent = Math.max(0, Math.ceil(z.hp)) + ' / ' + mx;
        }
      }
    }
    bar.style.display = show ? 'block' : 'none';
  }
  function update(dt) {
    const p = DN.phase();
    if (Z && Z.authority) hostTick(dt, p);
    else if (ST.mode !== MODE.NONE && p >= NB.DAWN_P && p < .6 && !boss()) setMode(MODE.NONE);
    if (banT > 0) { banT -= dt; if (banT <= 0) bn.classList.remove('on'); }
    try { updateBar(dt); } catch (e) { /* hud */ }
  }

  // ---------- Night Runner drop (the player who lands the last hit) ----------
  function onMyKill(z, o) { if (!z || !z.nrunner) return; const d = runnerDrop(Math.random(), !!(o && o.head)); try { reward && reward({ cash: d.cash, ammo: d.ammo, why: 'Night Runner' }); } catch (e) { /* wallet */ } }

  // ---------- minimap: skull for the Brute (clamped to the rim when off-map), pale dots for Night Runners ----------
  function mini(g, X, Z2, R, rot = 0) {
    if (!Z || ST.mode === MODE.NONE) return; const t = performance.now() / 1000, lim = (R || 44) - 8;
    g.save(); g.fillStyle = '#bfe9ff'; g.strokeStyle = '#2a4660'; g.lineWidth = 1;
    for (const z of Z.zombies) { if (!z.nrunner || z.dead) continue; const p = z.root.position; g.beginPath(); g.arc(X(p.x), Z2(p.z), 2.6, 0, 7); g.fill(); g.stroke(); }
    const b = boss(); if (b && !b.dead && b.root) { const p = b.root.position; let x = X(p.x), y = Z2(p.z); const d = Math.hypot(x, y), rim = d > lim; if (rim) { x *= lim / d; y *= lim / d; }
      const k = .5 + .5 * Math.sin(t * 4.5); g.translate(x, y); g.rotate(-rot); // the minimap canvas is rotated with the map: spin the glyph back upright
      g.fillStyle = 'rgba(255,40,30,' + (.28 + .3 * k).toFixed(2) + ')'; g.beginPath(); g.arc(0, 0, 10 + k * 3, 0, 7); g.fill();
      g.fillStyle = rim ? '#ffd76a' : '#f4efe6'; g.strokeStyle = '#7a0f0a'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, -1.2, 6, 0, 7); g.fill(); g.stroke(); g.fillRect(-3.4, 3.2, 6.8, 3.8); g.strokeRect(-3.4, 3.2, 6.8, 3.8);
      g.fillStyle = '#7a0f0a'; g.beginPath(); g.arc(-2.3, -1.6, 1.6, 0, 7); g.arc(2.3, -1.6, 1.6, 0, 7); g.fill(); g.fillRect(-.5, 1.2, 1, 1.6); }
    g.restore();
  }
  /** top bar text (#obj) */
  function status() { try { if (ST.mode === MODE.ACTIVE) { const z = boss(); if (z && !z.dead) return ` · <i class="dnclk hz">💀 Brute · ${Math.max(0, Math.ceil(z.hp))} hp</i>`; if (bossWant || ST.t < NB.BOSS_DELAY) return ' · <i class="dnclk hz">💀 Nightfall</i>'; if (ST.rem > 0 || liveRunners()) return ' · <i class="dnclk hz">🌙 Runners ' + (ST.rem + liveRunners()) + '</i>'; } } catch (e) { /* hud */ } return ''; }
  function dispose() { try { bn.remove(); bar.remove(); style.remove(); } catch (e) { /* dom */ } }
  return { update, apply, snap, mini, status, dispose, onMyKill, active, engaged: () => ST.mode !== MODE.NONE, state: ST, boss, MODE,
    // test / proof hooks (no effect unless called)
    debug: { start: (o) => { armed = false; hostTick._q = 1; if (ST.mode !== MODE.NONE) { setMode(MODE.NONE, true); } start(o || {}); }, finish: finishBoss, applyKill, splitBrute, bruteHpFor, runnerCountFor, endNight, liveRunners, get paidKid() { return paidKid; }, get kills() { return killsHere; } } };
}
