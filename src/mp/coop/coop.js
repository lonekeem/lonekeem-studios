// Co-op missions inside the online town (src/mp/town/town.js). Loaded only when a game is created with a mission.
// Host-authoritative: the player with the lowest net id runs the mission (timer, stages, survivor, waves) and broadcasts
// the state 4x a second ('coS'). Everyone sends a small status heartbeat ('coP': downed, kills, crates, finished actions),
// so lost packets never lose progress. If the host leaves, the next lowest id carries on from the last state it got.
// Zombies are simulated per client (as in free roam); a wave is a 'coW' event that every client spawns at the same spot.
import * as THREE from 'three';
import { missionById, NO_DOWN_BONUS, FAIL_PAY } from './missions.js';
import { mountDialogue, choiceOf } from './dialogue.js';
import { qcVoiceOf } from '../town/quickchat.js';
import { loadZombieModels } from '../town/zombies.js';
import { Char } from '../../game/chars.js';
import { randomLook } from '../../game/looks.js';
import { SPAWN, BOUNDS } from '../town/map.js';
import { heightAt } from '../town/wilds.js';
import { resolveQuality } from '../../game/quality.js';
import { clampHudMarker } from '../../game/layout.js';
import { fmtDist } from '../../game/units.js';

const CSS = `#coopUI{position:absolute;inset:0;pointer-events:none;z-index:7;font-family:system-ui,sans-serif;color:#fff}
#coopUI .cpin{position:absolute;left:0;top:0;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:2px;font:600 12px system-ui;text-shadow:0 1px 3px #000;transition:opacity .2s}
#coopUI .cpin i{width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:16px solid #ffd34a;filter:drop-shadow(0 1px 2px #000a)}
#coopUI .cpin span{background:#000a;border-radius:8px;padding:1px 7px}
body.coopcard #wbar,body.coopcard #hudr2,body.coopcard #mpt .chatui,body.coopcard #xhair,body.coopcard #touch{visibility:hidden!important;pointer-events:none!important}
#coopUI .chold{position:absolute;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translateX(-50%);pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;min-width:190px;height:54px;border-radius:27px;border:2px solid #ffd34a;background:#1b2a1fdd;color:#fff;font:700 15px system-ui;display:none;align-items:center;justify-content:center;gap:10px;overflow:hidden;box-shadow:0 3px 12px #0008}
#coopUI .chold.on{display:flex}#coopUI .chold b{position:absolute;left:0;top:0;bottom:0;width:0;background:#ffd34a55}#coopUI .chold span{position:relative}#coopUI .chold kbd{position:relative;font:600 10px system-ui;opacity:.7;border:1px solid #fff6;border-radius:4px;padding:0 4px}
#coopUI .ccard{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:auto;width:min(440px,86vw);max-height:calc(100% - 24px);overflow:auto;background:linear-gradient(#1d2b22f2,#121a15f2);border:1px solid #ffd34a88;border-radius:18px;padding:14px 18px;box-shadow:0 8px 30px #000a;text-align:center;box-sizing:border-box}
#coopUI .ccard h3{margin:2px 0 2px;font:800 20px system-ui;letter-spacing:.04em}#coopUI .ccard .ck{font:700 11px system-ui;letter-spacing:.22em;color:#ffd34a}
#coopUI .ccard p{margin:6px 0;font-size:13px;line-height:1.35;opacity:.92}#coopUI .ccard ol{text-align:left;margin:6px auto;padding-left:22px;font-size:12.5px;max-width:330px;opacity:.9}
#coopUI .ccard .cbtns{display:flex;gap:10px;justify-content:center;margin-top:10px;flex-wrap:wrap}
#coopUI .ccard button{font:700 14px system-ui;color:#fff;background:#2b3a30;border:1px solid #ffffff44;border-radius:12px;min-height:44px;padding:8px 18px}#coopUI .ccard button.pri{background:#d9a72c;border-color:#ffd34a;color:#1a1405}
#coopUI .ccard .cst{display:flex;gap:8px;justify-content:center;margin:8px 0}#coopUI .ccard .cst div{background:#0005;border-radius:10px;padding:6px 10px;min-width:62px}#coopUI .ccard .cst b{display:block;font-size:17px}#coopUI .ccard .cst span{font-size:10.5px;opacity:.75}
#coopUI .ccard .crew{font:800 22px system-ui;color:#ffd34a;margin:4px 0}#coopUI .ccard.lost .ck{color:#ff8a7a}#coopUI .ccard.lost{border-color:#ff8a7a88}
#coopUI .ccard .cpl{font-size:12px;opacity:.8}@media (max-height:420px){#coopUI .ccard{padding:10px 14px}#coopUI .ccard p{margin:4px 0;font-size:12.5px}#coopUI .ccard ol{margin:4px auto}}`;
const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = () => Math.random().toString(36).slice(2, 8);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function badgeTex(color = '#ffd34a', kind = 'pin') { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#0009'; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.fill(); g.fillStyle = '#1b1405';
  if (kind === 'cross') { g.fillStyle = '#fff'; g.fillRect(54, 30, 20, 68); g.fillRect(30, 54, 68, 20); }
  else if (kind === 'crate') { g.fillRect(36, 40, 56, 48); g.fillStyle = color; g.fillRect(42, 46, 44, 36); g.fillStyle = '#1b1405'; g.fillRect(60, 46, 8, 36); }
  else { g.beginPath(); g.moveTo(40, 46); g.lineTo(88, 46); g.lineTo(64, 90); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function tagSprite(text, bg = '#000a') { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.fillStyle = bg; g.roundRect ? g.roundRect(8, 10, 240, 44, 14) : g.rect(8, 10, 240, 44); g.fill(); g.fillStyle = '#fff'; g.font = '700 28px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text.slice(0, 18), 128, 33); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(.62, .155, 1); s.renderOrder = 21; return s; }

/** startCoop(T, id)                 : the lobby was created with this mission (picker, v1.9.126).
 *  startCoop(T, id, { inPlace:true }): AQG-97 story mission run inside a free-roam session. opts: run (shared run id), starter (I pressed Start),
 *  hostId (the starter's net id when joining), onResult({won,pay}), onEnd(why). Returns { M, stop, info, abandon }. */
export async function startCoop(T, missionId, opts = {}) {
  const M = missionById(missionId); if (!M) throw new Error('Unknown mission ' + missionId);
  const IP = !!opts.inPlace; const RUN = opts.run || null; let ended = false;
  const { H, me, net, scene, W, cam } = T; const Z = T.Z; const col = W.col;
  if (!document.getElementById('coop-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'coop-css', textContent: CSS }));
  const host$ = document.getElementById('mpt') || document.body; const ui = document.createElement('div'); ui.id = 'coopUI'; host$.append(ui);
  const pin = document.createElement('div'); pin.className = 'cpin'; pin.innerHTML = '<i></i><span></span>'; ui.append(pin);
  const holdB = document.createElement('div'); holdB.className = 'chold'; holdB.innerHTML = '<b></b><span></span><kbd>hold X</kbd>'; ui.append(holdB);
  let card = null; const showCard = (cls, html) => { if (!card) { card = document.createElement('div'); ui.append(card); } card.className = 'ccard ' + cls; card.innerHTML = html; document.body.classList.add('coopcard'); return card; };
  const hideCard = () => { document.body.classList.remove('coopcard'); if (card) { card.remove(); card = null; } };
  const myName = () => net.me.name || 'Survivor';
  if (!IP && Z && Z.setTarget) Z.setTarget(M.diff === 'scary' ? 16 : M.diff === 'hard' ? 14 : 10); // a few roamers; the mission brings its own waves
  const applyMood = () => { try { if (M.night != null) T.setDay(M.night); if (M.weather) T.setWeather(M.weather, true); } catch (e) { /* mood */ } };
  const clearMood = () => { try { if (M.night != null) T.setDay(null); if (M.weather) T.setWeather(null); } catch (e) { /* mood */ } };
  applyMood();
  H.noCashLoss = true;

  // ---------- 3D markers ----------
  const grp = new THREE.Group(); grp.name = 'coop'; scene.add(grp);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffd34a', transparent: true, opacity: .28, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const beamGeo = new THREE.CylinderGeometry(.32, .32, 34, 16, 1, true).translate(0, 17, 0);
  const pinMat = new THREE.SpriteMaterial({ map: badgeTex(), depthTest: false, transparent: true, fog: false });
  const mkBeam = (color) => { const g = new THREE.Group(); const m = new THREE.Mesh(beamGeo, color ? beamMat.clone() : beamMat); if (color) m.material.color.set(color); const s = new THREE.Sprite(pinMat); s.scale.set(.9, .9, 1); s.position.y = 3.2; s.renderOrder = 22; g.add(m, s); g.userData.s = s; grp.add(g); return g; };
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd34a', transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 72).rotateX(-Math.PI / 2), ringMat); ring.position.y = .07; ring.visible = false; ring.renderOrder = 3; grp.add(ring);
  const fillMat = new THREE.MeshBasicMaterial({ color: '#ffd34a', transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), fillMat); disc.position.y = .06; disc.visible = false; grp.add(disc);
  const beam = mkBeam(); beam.visible = false;
  // supply crates: smooth cartoon wooden crates with a green cross badge (no logos)
  const crates = []; const crateStage = M.stages.find(s => s.kind === 'collect');
  if (crateStage) { const wood = new THREE.MeshStandardMaterial({ color: '#b07a40', roughness: .7 }), dark = new THREE.MeshStandardMaterial({ color: '#6e4622', roughness: .8 }), crossM = new THREE.MeshStandardMaterial({ color: '#3fbf6a', roughness: .5, emissive: '#1c5a30', emissiveIntensity: .6 });
    crateStage.items.forEach(([x0, z0], i) => { let [x, z] = [x0, z0]; for (let k = 0; k < 24 && col.hit(x, z, .6); k++) { const a = k * 1.1, d = .8 + k * .25; x = x0 + Math.cos(a) * d; z = z0 + Math.sin(a) * d; }
      const g = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(.7, .55, .55), wood); box.position.y = .3; box.castShadow = true; g.add(box);
      for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.08, .57, .57), dark); b.position.set(sx * .3, .3, 0); g.add(b); }
      for (const sz of [-1, 1]) { const c1 = new THREE.Mesh(new THREE.BoxGeometry(.24, .07, .02), crossM), c2 = new THREE.Mesh(new THREE.BoxGeometry(.07, .24, .02), crossM); c1.position.set(0, .3, sz * .285); c2.position.copy(c1.position); g.add(c1, c2); }
      g.position.set(x, 0, z); g.rotation.y = i * 1.3; const bm = mkBeam('#7cf29a'); bm.position.set(x, 0, z); bm.userData.s.material = new THREE.SpriteMaterial({ map: badgeTex('#7cf29a', 'crate'), depthTest: false, transparent: true, fog: false }); bm.userData.s.scale.set(.7, .7, 1); bm.userData.s.position.y = 1.6; grp.add(g); crates.push({ i, x, z, g, bm }); }); }
  // radio tower: a simple cartoon lattice mast with a blinking light (radio mission only)
  let towerLight = null; if (M.id === 'radio') { const st = M.stages[0]; const g = new THREE.Group(); const red = new THREE.MeshStandardMaterial({ color: '#d4553f', roughness: .6 }), wht = new THREE.MeshStandardMaterial({ color: '#eee8dc', roughness: .6 });
    const H2 = 14; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; const b0 = new THREE.Vector3(Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1), b1 = new THREE.Vector3(Math.cos(a) * .3, H2, Math.sin(a) * .3); const len = b0.distanceTo(b1); const leg = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, len, 8), red); leg.position.copy(b0).add(b1).multiplyScalar(.5); leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b1.clone().sub(b0).normalize()); leg.castShadow = true; g.add(leg); }
    for (let y = 1; y < H2; y += 1.6) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.1 - y / H2 * .8, .05, 6, 4), (y / 1.6 | 0) % 2 ? red : wht); r.rotation.x = Math.PI / 2; r.rotation.z = Math.PI / 4; r.position.y = y; g.add(r); }
    const dish = new THREE.Mesh(new THREE.SphereGeometry(.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), wht); dish.rotation.x = Math.PI / 2; dish.position.set(0, H2 - 3, .45); g.add(dish);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, .7), new THREE.MeshStandardMaterial({ color: '#5d6b74', roughness: .5 })); box.position.set(1.4, .6, 0); box.castShadow = true; g.add(box);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.6, .32), new THREE.MeshBasicMaterial({ color: '#2a3a2f' })); scr.position.set(1.4, .85, .36); g.add(scr); box.userData.scr = scr;
    towerLight = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff4030', fog: false })); towerLight.position.y = H2 + .2; g.add(towerLight); towerLight.userData.scr = scr;
    g.position.set(st.p[0], 0, st.p[1]); grp.add(g); }

  const groundY = (x, z) => { try { return heightAt(W, x, z) || 0; } catch (e) { return 0; } };
  // ---------- survivor (rescue mission) ----------
  const npc = M.npc || {};
  const svName = npc.name || M.survivor || 'Marcus';
  const talkHome = (M.stages.find(s => s.kind === 'talk') || {}).p;
  const svHome = talkHome || (M.stages.find(s => s.survivor === 'free') || M.stages.find(s => s.kind === 'escort') || M.stages[0]).p || [SPAWN.x, SPAWN.z];
  let sv = null; const needSv = !!(M.survivor || M.stages.some(s => s.kind === 'escort' || s.kind === 'talk'));
  if (needSv) { try { const { lib } = await loadZombieModels(); const wantFem = !!npc.fem; let seed = npc.seed || 41; let look = randomLook(seed, false);
    for (let k = 0; k < 24 && !!look.fem !== wantFem; k++) { seed++; look = randomLook(seed, false); }
    look = Object.assign(look, { rig: wantFem ? 'genf' : 'genm', fem: wantFem, outfit: npc.outfit || (wantFem ? 'shacket' : 'flannel') });
    const c = new Char(lib, look, 1); c.root.position.set(svHome[0], groundY(svHome[0], svHome[1]), svHome[1]); c.root.rotation.y = -Math.PI / 2; scene.add(c.root); c.play('Crouch_Idle_Loop', { fade: 0 });
    sv = { c, x: c.root.position.x, z: c.root.position.z, ry: -Math.PI / 2, anim: '', wep: npc.wep || 'pistol', tag: tagSprite(svName, '#1d6b3acc') }; scene.add(sv.tag); } catch (e) { console.warn('[coop] survivor', e); } }
  const dlg = mountDialogue(T, { net, aud: T.aud });
  H.companion = () => (sv && S && S.sv) ? S.sv : null;

  // ---------- state ----------
  let S = null, sFrom = null, sAt = 0; const P = new Map(); // P: latest coP of every other player
  const L = { run: null, go: null, paid: null, down: false, bleed: 0, sw: 1, swT: 0, kills: 0, zk: {}, pk: [], used: {}, hold: 0, holdKey: '', joined: performance.now(), sendT: 0, pT: 0, dirty: true, revT: 0 };
  // AQG-97: in free roam only the people who joined the mission are 'the team' (mem); the starter owns the state, the lowest member id takes over if they leave.
  const mem = new Set([net.id]); if (IP && opts.hostId) mem.add(opts.hostId);
  const present = id => id === net.id || net.peers.has(id);
  const hostId = () => { if (!IP) { let m = net.id; for (const id of net.peers.keys()) if (id < m) m = id; return m; }
    const pick = id => id && mem.has(id) && present(id) ? id : null;
    const h = pick(S && S.hostId) || pick(opts.hostId); if (h) return h; let m = null; for (const id of mem) if (present(id) && (m === null || id < m)) m = id; return m || net.id; };
  const isHost = () => hostId() === net.id;
  const stage = () => (S && S.ph === 'go') ? M.stages[S.st] : null;
  const players = () => { const out = [{ id: net.id, name: myName(), x: me.x, z: me.z, down: L.down || me.dead > 0, sw: L.swT > 0, me: true }];
    for (const [id, p] of net.peers) { if (!p.s) continue; if (IP && !mem.has(id)) continue; const q = P.get(id) || {}; out.push({ id, name: p.name || 'Survivor', x: p.s.x, z: p.s.z, down: !!(q.down || ((p.s.f | 0) & 64)), sw: !!q.sw, me: false }); } return out; };
  const myStatus = () => ({ t: 'coP', run: L.run, down: L.down, sw: L.swT > 0, k: L.kills, zk: L.zk, pk: L.pk, u: L.used, nm: myName() });
  const sendP = () => { net.evt(myStatus()); L.pT = 0; };
  const sendS = () => { if (S) { if (IP && isHost()) { S.hostId = net.id; S.mem = [...mem].filter(present); } net.evt({ t: 'coS', s: S }); } L.sendT = 0; };
  const newRun = () => ({ m: M.id, run: RUN || rid(), ph: IP ? 'go' : 'brief', bt: IP ? 0 : 12, hostId: net.id, mem: [net.id], el: 0, st: 0, prog: 0, hold: 0, wt: 0, taken: crates.map(() => 0), sv: sv ? { x: svHome[0], z: svHome[1], ry: -Math.PI / 2, hp: 100, st: 'wait', fight: 0 } : null, talk: null, bonusPay: 0, payOverride: null, outcome: '', kills: 0, downs: 0, why: '', host: myName(), seen: {} });

  // ---------- net ----------
  const prevEvt = net.onEvt; const myEvt = net.onEvt = (e, id) => { if (ended || !e || typeof e.t !== 'string' || e.t.slice(0, 2) !== 'co') return prevEvt && prevEvt(e, id);
    if (e.t === 'coS') { const s = e.s; if (!s || s.m !== M.id) return;
      if (IP) { if (s.run !== RUN || !(mem.has(id) || id === s.hostId)) return; const h = hostId(); if (h === net.id) return; /* I own the state */ if (S && id !== h && present(h)) return; /* only the current owner's copy */
        sFrom = id; sAt = performance.now(); S = s; if (Array.isArray(s.mem)) { mem.clear(); for (const k of s.mem) mem.add(k); mem.add(net.id); } return; }
      if (isHost() && S && net.id < id) return; /* a stale/second host: the lowest id wins */ if (sFrom && sFrom !== id && sFrom < id && performance.now() - sAt < 3000) return; sFrom = id; sAt = performance.now(); S = s; }
    else if (e.t === 'coJ') { if (IP && e.run === RUN) { mem.add(id); if (isHost() && S) { S.mem = [...mem].filter(present); sendS(); } } }
    else if (e.t === 'coL') { if (IP && e.run === RUN) { mem.delete(id); P.delete(id); if (isHost() && S) { S.mem = [...mem].filter(present); sendS(); } } }
    else if (e.t === 'coP') { if (IP && !mem.has(id)) return; P.set(id, Object.assign({ at: performance.now() }, e)); }
    else if (e.t === 'coW') { if (S && e.run === S.run) spawnLocal(e.x, e.z, e.n, e.inside); }
    else if (e.t === 'coE') { if (e.a === 'rev' && e.to === net.id && L.down) standUp('Revived by ' + (e.by || 'a teammate')); if (e.a === 'again' && isHost() && !IP) restart(); }
    else if (e.t === 'coC') { if (isHost()) applyChoice(e.pick, e.by || e.nm || 'Survivor', e.run, e.voice); } };
  function applyChoice(pick, by, run, voice) {
    if (!S || S.ph !== 'go') return; if (run && run !== S.run) return;
    const st = M.stages[S.st]; if (!st || st.kind !== 'talk' || !S.talk || S.talk.pick) return;
    const ch = choiceOf(st, pick); if (!ch) return;
    S.talk.pick = ch.id; S.talk.by = by; S.talk.byName = by; S.talk.reply = ch.reply || ''; S.talk.say = ch.say || ''; S.talk.voice = voice || S.talk.voice || qcVoiceOf(); S.talk.next = ch.next || ''; S.talk.outcome = ch.outcome || ''; S.talk.t = 0;
    S.outcome = ch.outcome || S.outcome;
    if (ch.outcome === 'join' && S.sv) { S.sv.st = 'follow'; S.sv.fight = 1; }
    if (ch.outcome === 'leave' && S.sv) { S.sv.st = 'wait'; S.sv.fight = 0; }
    if (ch.pay) S.bonusPay = (S.bonusPay || 0) + ch.pay;
    sendS();
  }
  dlg.setOnPick((id) => { if (!S) return; const voice = qcVoiceOf(); net.evt({ t: 'coC', run: S.run, st: S.st, pick: id, by: myName(), voice }); if (isHost()) applyChoice(id, myName(), S.run, voice); });


  // ---------- waves ----------
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), tv = new THREE.Vector3();
  const inView = (x, z) => { cam.updateMatrixWorld(); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); return fr.containsPoint(tv.set(x, 1, z)); };
  function spawnLocal(x, z, n, inside) { if (!Z || !Z.spawnAt) return 0; const alive = Z.stats ? Z.stats().alive : 0; const cap = (resolveQuality().Q && resolveQuality().Q.maxZ) || 14; n = Math.min(n, Math.max(0, cap - alive)); let made = 0;
    const st = stage(); const zoneR = (st && st.r) ? st.r : 10;
    const fwd = Math.atan2(Math.sin(me.ry || 0), Math.cos(me.ry || 0));
    for (let k = 0; k < n * 22 && made < n; k++) {
      const late = k > n * 8;
      const a = late ? (fwd + (Math.random() - .5) * 2.2) : Math.random() * Math.PI * 2;
      const d = inside ? 2 + Math.random() * 9 : (late ? zoneR + 5 + Math.random() * 8 : zoneR + 8 + Math.random() * 16);
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (Math.abs(px) > BOUNDS.x - 8 || Math.abs(pz) > BOUNDS.z - 8 || col.hit(px, pz, .5)) continue;
      const dm = Math.hypot(px - me.x, pz - me.z); if (dm < 7) continue;
      if (!late && dm < 46 && inView(px, pz)) continue; // prefer off-screen first; later waves may approach in front
      if (Z.spawnAt(px, pz, { mission: true, chase: true, runner: Math.random() < .3 })) made++;
    } return made; }
  const wave = (x, z, n, inside = false) => { if (!S) return; net.evt({ t: 'coW', run: S.run, x, z, n, inside }); spawnLocal(x, z, n, inside); };

  // ---------- downed / revive ----------
  const deadKids = [...T.deadEl.children].map(c => c.textContent);
  const setDownUI = () => { const k = T.deadEl.children; if (!k[2]) return; k[0].textContent = "You're down!"; k[1].textContent = String(Math.ceil(L.swT > 0 ? L.swT : L.bleed)); k[2].textContent = L.swT > 0 ? 'Second wind — getting back up…' : (players().length > 1 ? 'Hang on! A teammate can revive you' : 'Bleeding out…'); };
  const restoreDeadUI = () => { const k = T.deadEl.children; deadKids.forEach((t, i) => { if (k[i]) k[i].textContent = t; }); };
  H.onDie = () => { if (!S || S.ph !== 'go') return; L.down = true; L.bleed = 45; L.swT = (players().length === 1 && L.sw > 0) ? 4 : 0; setDownUI(); sendP(); };
  H.holdDead = dt => { if (!L.down) return false; if (S && S.ph !== 'go') { standUp(''); return true; }
    if (L.swT > 0) { L.swT -= dt; if (L.swT <= 0) { L.sw--; standUp('Second wind!'); return true; } } else if (players().length === 1 && L.sw > 0) L.swT = 4;
    L.bleed -= dt; if (L.bleed <= 0) { L.down = false; restoreDeadUI(); me.dead = .01; sendP(); return false; /* town respawns at the street */ }
    setDownUI(); return true; };
  function standUp(msg) { const x = me.x, z = me.z; L.down = false; L.swT = 0; restoreDeadUI(); T.respawn(); T.setPos(x, z); me.hp = msg ? 50 : 100; if (msg) T.toast(msg, 1.8); sendP(); }

  // ---------- host logic ----------
  function restart() { S = newRun(); sFrom = net.id; if (IP) { S.mem = [...mem].filter(present); const ti = M.stages.findIndex(x => x.kind === 'talk'); sendS(); enter(ti >= 0 ? ti : 0); return; } sendS(); }
  function lose(why) { S.ph = 'lost'; S.why = why; sendS(); }
  function hostTick(dt) {
    const ps = players(); const others = [...P.entries()].filter(([id]) => net.peers.has(id)).map(([, q]) => q).filter(q => q.run === S.run);
    for (const p of ps) { const k = p.id; if (p.down && !S.seen[k]) S.downs++; S.seen[k] = p.down ? 1 : 0; }
    S.kills = L.kills + others.reduce((a, q) => a + (q.k | 0), 0);
    if (S.ph === 'brief') { S.bt -= dt; if (S.bt <= 0) { S.ph = 'go'; S.el = 0; enter(0); } return; }
    if (S.ph !== 'go') return;
    S.el += dt; if (S.el >= M.limit) return lose('time');
    const up = ps.filter(p => !p.down); if (!up.length && !ps.some(p => p.sw) && ps.length) { S.wipeT = (S.wipeT || 0) + dt; if (S.wipeT > 1.2) return lose('wipe'); } else S.wipeT = 0;
    const st = M.stages[S.st]; let done = false; const key = S.run + ':' + S.st;
    if (st.kind === 'collect') { const all = new Set(L.pk); for (const q of others) (q.pk || []).forEach(i => all.add(i)); S.taken = crates.map((c, i) => all.has(i) ? 1 : 0); S.prog = S.taken.reduce((a, b) => a + b, 0); done = S.prog >= crates.length; }
    else if (st.kind === 'goto') { const inn = up.filter(p => dist([p.x, p.z], st.p) < st.r).length; S.prog = inn; S.need = up.length; done = st.all ? (up.length > 0 && inn >= up.length) : inn > 0; }
    else if (st.kind === 'use') { done = L.used[key] || others.some(q => q.u && q.u[key]); }
    else if (st.kind === 'hold') { const inn = up.some(p => dist([p.x, p.z], st.p) < st.r); if (inn) S.hold += dt; S.prog = S.hold; done = S.hold >= st.dur; }
    else if (st.kind === 'kills') { S.prog = (L.zk[key] | 0) + others.reduce((a, q) => a + ((q.zk && q.zk[key]) | 0), 0); done = S.prog >= st.need; }
    else if (st.kind === 'escort' && S.sv) { done = dist([S.sv.x, S.sv.z], st.to) < st.r; }
    else if (st.kind === 'talk') {
      const inn = up.some(p => dist([p.x, p.z], st.p) < (st.r || 5));
      if (inn && !(S.talk && S.talk.open && S.talk.id === (st.id || S.st))) { S.talk = { id: st.id || S.st, open: 1, pick: null, by: '', reply: '', next: '', t: 0 }; sendS(); }
      if (S.talk && S.talk.pick) { S.talk.t = (S.talk.t || 0) + dt; if (S.talk.t > 2.4) done = true; }
    } else if (st.kind === 'end') { if (st.pay != null) S.payOverride = st.pay; if (st.why) S.why = st.why; S.ph = st.win === false ? 'lost' : 'won'; sendS(); return; }
    if (st.waves) { S.wt -= dt; if (S.wt <= 0) { S.wt = st.waves.every; const c = st.kind === 'escort' ? [S.sv.x, S.sv.z] : (st.p || [me.x, me.z]); wave(c[0], c[1], st.waves.n + Math.max(0, ps.length - 1), false); } }
    if (S.sv) tickSurvivor(dt, up.length ? up : ps);
    if (S.ph !== 'go') return;
    if (done) {
      if (st.survivor === 'free' && S.sv) S.sv.st = 'follow';
      if (st.kind === 'escort' && S.sv) S.sv.st = 'safe';
      const nxt = (S.talk && S.talk.next) || st.next;
      S.talk = null;
      if (nxt) enter(nxt);
      else if (st.end) { S.ph = 'won'; sendS(); }
      else if (S.st + 1 >= M.stages.length) { S.ph = 'won'; sendS(); }
      else enter(S.st + 1);
    }
  }
  function stageIndex(i) { if (typeof i === 'number') return i; const n = M.stages.findIndex(s => s.id === i); return n < 0 ? M.stages.length : n; }
  function clearCrates() { for (const c of crates) { try { grp.remove(c.g); if (c.bm) grp.remove(c.bm); } catch (e) { /* ignore */ } } crates.length = 0; }
  function buildCrates(st) {
    if (!st || st.kind !== 'collect' || !st.items) return;
    const sid = st.id || S.st; if (crates.length && crates[0].sid === sid) return;
    clearCrates();
    const wood = new THREE.MeshStandardMaterial({ color: '#b07a40', roughness: .7 }), dark = new THREE.MeshStandardMaterial({ color: '#6e4622', roughness: .8 }), crossM = new THREE.MeshStandardMaterial({ color: '#3fbf6a', roughness: .5, emissive: '#1c5a30', emissiveIntensity: .6 });
    st.items.forEach(([x0, z0], i) => { let [x, z] = [x0, z0]; for (let k = 0; k < 24 && col.hit(x, z, .6); k++) { const a = k * 1.1, d = .8 + k * .25; x = x0 + Math.cos(a) * d; z = z0 + Math.sin(a) * d; }
      const g = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(.7, .55, .55), wood); box.position.y = .3; box.castShadow = true; g.add(box);
      for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.08, .57, .57), dark); b.position.set(sx * .3, .3, 0); g.add(b); }
      for (const sz of [-1, 1]) { const c1 = new THREE.Mesh(new THREE.BoxGeometry(.24, .07, .02), crossM), c2 = new THREE.Mesh(new THREE.BoxGeometry(.07, .24, .02), crossM); c1.position.set(0, .3, sz * .285); c2.position.copy(c1.position); g.add(c1, c2); }
      g.position.set(x, 0, z); g.rotation.y = i * 1.3; const bm = mkBeam('#7cf29a'); bm.position.set(x, 0, z); bm.userData.s.material = new THREE.SpriteMaterial({ map: badgeTex('#7cf29a', 'crate'), depthTest: false, transparent: true, fog: false }); bm.userData.s.scale.set(.7, .7, 1); bm.userData.s.position.y = 1.6; grp.add(g); crates.push({ i, x, z, g, bm, sid }); });
    S.taken = crates.map(() => 0);
  }
  function enter(i) { i = stageIndex(i); if (i >= M.stages.length) { S.ph = 'won'; sendS(); return; }
    S.st = i; S.prog = 0; S.hold = 0; S.talk = null; const st = M.stages[i]; S.wt = st.waves ? Math.min(6, st.waves.every * .5) : 0;
    if (st.kind === 'collect') buildCrates(st);
    if ((st.kind === 'kills' || st.kind === 'hold') && st.start) wave(st.p[0], st.p[1], st.start, st.kind === 'kills');
    const nx = st.next ? M.stages[stageIndex(st.next)] : M.stages[i + 1]; if (st.kind === 'goto' && nx && (nx.kind === 'kills' || nx.kind === 'hold') && nx.start) wave(nx.p[0], nx.p[1], nx.start, nx.kind === 'kills');
    sendS(); }
  function tickSurvivor(dt, ps) { const s = S.sv; if (!s || s.st === 'wait' || s.st === 'safe') return;
    let zed = null, zd = 1e9;
    if (s.fight && Z) { const zs = (Z.list && Z.list()) || Z.zombies || []; for (const q of zs) { if (!q || q.dead) continue; const p = q.root ? q.root.position : q; const d = Math.hypot((p.x || 0) - s.x, (p.z || 0) - s.z); if (d < zd) { zd = d; zed = q; } } }
    if (zed && zd < 16) {
      const p = zed.root ? zed.root.position : zed; const dx = p.x - s.x, dz = p.z - s.z; s.ry = Math.atan2(dx, dz);
      s.shotT = (s.shotT || 0) - dt;
      if (s.shotT <= 0 && zd < 14 && zd > 1.15) {
        s.shotT = 0.62 + Math.random() * 0.28;
        const dir = { x: dx / (zd || 1), y: 0, z: dz / (zd || 1) };
        try { if (Z.hurt) Z.hurt(zed, 20, dir, { npc: true }); } catch (e) { /* ignore */ }
        try { T.aud && T.aud.at && T.aud.at({ x: s.x, y: 1.2, z: s.z }); T.aud.shot(s.wep || (sv && sv.wep) || 'pistol'); } catch (e) { /* ignore */ }
        try { net.evt({ t: 'shot', g: (sv && sv.wep) || 'pistol', x: s.x, z: s.z, ex: p.x, ez: p.z, y: 1.2 }); } catch (e) { /* ignore */ }
        if (sv && sv.c && sv.c.play) try { sv.c.play('Pistol_Aim_Neutral', { fade: .08 }); sv.anim = 'Pistol_Aim_Neutral'; } catch (e2) { /* ignore */ }
      }
    } else if (s.st === 'follow') {
      let tg = null, td = 1e9; for (const p of ps) { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < td) { td = d; tg = p; } } if (!tg) return;
      if (td > 2.3) { const sp = td > 7 ? 4.4 : td > 4 ? 3.2 : 1.8, dx = (tg.x - s.x) / td, dz = (tg.z - s.z) / td; const r = col.push(s.x + dx * sp * dt, s.z + dz * sp * dt, .32); if (Math.hypot(r[0] - s.x, r[1] - s.z) < sp * dt * .25) s.stuck = (s.stuck || 0) + dt; else s.stuck = 0; s.x = r[0]; s.z = r[1]; s.ry = Math.atan2(dx, dz); }
      if (td > 22 || (s.stuck || 0) > 2.5) { for (let k = 0; k < 8; k++) { const a = k * .8, x = tg.x + Math.cos(a) * 2, z = tg.z + Math.sin(a) * 2; if (!col.hit(x, z, .4)) { s.x = x; s.z = z; s.stuck = 0; break; } } }
    }
    if (Z) { let n = 0; const zs = (Z.list && Z.list()) || Z.zombies || []; for (const q of zs) { if (!q || q.dead) continue; const p = q.root ? q.root.position : q; if (Math.hypot((p.x || 0) - s.x, (p.z || 0) - s.z) < 1.25) n++; } if (n) { s.hp = Math.max(0, s.hp - n * 3.5 * dt); if (s.hp <= 0) lose('survivor'); } } }

  // ---------- local per-frame ----------
  const holdState = { on: false }; let keyX = false;
  const onKey = e => { if (e.code === 'KeyX' && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) keyX = e.type === 'keydown'; }; addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  const hdown = e => { e.preventDefault(); e.stopPropagation(); holdState.on = true; }, hup = e => { e.stopPropagation(); holdState.on = false; };
  holdB.addEventListener('pointerdown', hdown); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) holdB.addEventListener(ev, hup); holdB.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  H.zev = (ev, z) => { if (ev !== 'kill') return; L.kills++; const st = stage(); if (st && st.kind === 'kills') { const p = z.root.position; if (Math.hypot(p.x - st.p[0], p.z - st.p[1]) < st.r) { const k = S.run + ':' + S.st; L.zk[k] = (L.zk[k] | 0) + 1; } } L.dirty = true; };
  const downTags = new Map();
  function onRun() { // a new run (first state, or Play again)
    L.run = S.run; L.go = null; L.kills = 0; L.zk = {}; L.pk = []; L.used = {}; L.sw = 1; L.hold = 0; if (L.down) standUp(''); hideCard(); sendP(); }
  function onGo() { L.go = S.run; if (IP) { applyMood(); T.toast(M.icon + ' ' + M.name, 1.8); hideCard(); return; } const ids = players().map(p => p.id).sort(); const i = Math.max(0, ids.indexOf(net.id)); const x = SPAWN.x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.6, z = SPAWN.z; T.setPos(col.hit(x, z, .4) ? SPAWN.x : x, z); me.hp = 100; applyMood(); T.toast(M.icon + ' ' + M.name + ' — go!', 1.8); hideCard(); }
  function holdAction() { // what the hold button does right now (revive beats everything)
    if (L.down || me.dead > 0 || !S || S.ph !== 'go') return null;
    for (const p of players()) if (!p.me && p.down && Math.hypot(p.x - me.x, p.z - me.z) < 2.4) return { key: 'rev:' + p.id, label: 'Revive ' + p.name, dur: 3, done: () => { for (let k = 0; k < 3; k++) setTimeout(() => net.evt({ t: 'coE', a: 'rev', to: p.id, by: myName() }), k * 250); T.toast('You revived ' + p.name, 1.6); } };
    const st = stage(); const key = S.run + ':' + S.st;
    if (st && st.kind === 'use' && !L.used[key] && dist([me.x, me.z], st.p) < st.r) return { key: 'use:' + key, label: st.label, dur: st.dur, done: () => { L.used[key] = 1; sendP(); } };
    return null; }
  function targets() { // where the HUD pin / beam points: [x, z, label]
    const st = stage(); if (!st) return null;
    if (st.kind === 'collect') { let best = null, bd = 1e9; for (const c of crates) { if (S.taken[c.i] || L.pk.includes(c.i)) continue; const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < bd) { bd = d; best = c; } } return best ? [best.x, best.z, 'Crate', false] : null; }
    if (st.kind === 'escort') return [st.to[0], st.to[1], 'Evac', true];
    return [st.p[0], st.p[1], st.pin || (st.kind === 'hold' ? 'Hold' : st.kind === 'kills' ? 'Clear' : st.kind === 'use' ? st.label : (st.evac ? 'Evac' : 'Go')), true]; }

  H.frame = (dt, t) => {
    // become host when nobody else is running this mission (after a short wait so a joiner adopts the running game first)
    if (IP) { L.jT = (L.jT || 0) + dt; if (L.jT > 1 && !opts.starter && !isHost() && !(S && S.mem && S.mem.includes(net.id))) { L.jT = 0; net.evt({ t: 'coJ', run: RUN, nm: myName() }); } if (!S && !opts.starter && performance.now() - L.joined > 9000) { endMission('That mission already ended.'); return; } }
    if (isHost()) { if (!S && !(IP && !opts.starter) && performance.now() - L.joined > 2500) restart(); if (S) { if (sFrom !== net.id && performance.now() - sAt > 1500) sFrom = net.id; if (sFrom === net.id) { hostTick(dt); L.sendT += dt; if (L.sendT > .25) sendS(); } } }
    if (!S) { H.objHtml = `<b>CO-OP · ${esc(M.name.toUpperCase())}</b><span>Connecting to your team…</span>`; return; }
    if (S.run !== L.run) onRun(); if (S.ph === 'go' && L.go !== S.run) onGo();
    L.pT += dt; if (L.pT > .5 || L.dirty) { L.dirty = false; sendP(); }
    const st = stage(), key = S.run + ':' + S.st;
    // crates: pick up by walking over them
    for (const c of crates) { const gone = !!S.taken[c.i] || L.pk.includes(c.i); c.g.visible = !gone; c.bm.visible = !gone && !!st && st.kind === 'collect'; if (!gone) { c.g.position.y = .04 + Math.sin(t * 3 + c.i) * .04; c.g.rotation.y += dt * .6; }
      if (!gone && st && st.kind === 'collect' && !L.down && me.dead <= 0 && Math.hypot(c.x - me.x, c.z - me.z) < 1.7) { L.pk.push(c.i); L.dirty = true; T.toast('📦 Supplies ' + (S.taken.reduce((a, b) => a + b, 0) + 1) + '/' + crates.length, 1.2); try { T.aud.pickup(); } catch (e) { /* ignore */ } } }
    // zone ring + beam
    const tg = targets(); const zone = st && (st.kind === 'hold' || st.kind === 'kills' || st.kind === 'goto' || st.kind === 'talk') ? st : null;
    ring.visible = disc.visible = !!zone; if (zone) { ring.position.set(zone.p[0], .07, zone.p[1]); ring.scale.setScalar(zone.r); disc.position.set(zone.p[0], .06, zone.p[1]); disc.scale.setScalar(zone.r); const inn = dist([me.x, me.z], zone.p) < zone.r; ringMat.opacity = .45 + Math.sin(t * 4) * .15; ringMat.color.set(zone.kind === 'kills' ? '#ff7a5a' : inn ? '#7cf29a' : '#ffd34a'); fillMat.color.copy(ringMat.color); }
    const bd = tg ? Math.hypot(tg[0] - me.x, tg[1] - me.z) : 0; beam.visible = !!(tg && tg[3]) && bd > 5; if (beam.visible) { beam.children[0].material.opacity = Math.min(.28, (bd - 5) * .04); beam.position.set(tg[0], 0, tg[1]); beam.userData.s.position.y = 3.2 + Math.sin(t * 2.5) * .15; }
    if (towerLight) { towerLight.visible = (t * 2 | 0) % 2 === 0; const on = S.ph === 'won' || (st && st.kind === 'hold') || (S.ph === 'go' && S.st > 1); towerLight.userData.scr.material.color.set(on ? '#4cff7a' : '#2a3a2f'); }
    // survivor
    if (sv && S.sv) { const s = S.sv, c = sv.c; const ox = sv.x, oz = sv.z; sv.x += (s.x - sv.x) * Math.min(1, dt * 8); sv.z += (s.z - sv.z) * Math.min(1, dt * 8); if (Math.hypot(s.x - sv.x, s.z - sv.z) > 6) { sv.x = s.x; sv.z = s.z; }
      const spd = Math.hypot(sv.x - ox, sv.z - oz) / Math.max(dt, 1e-3); const gy = groundY(sv.x, sv.z); c.root.position.set(sv.x, gy, sv.z); sv.ry += Math.atan2(Math.sin(s.ry - sv.ry), Math.cos(s.ry - sv.ry)) * Math.min(1, dt * 8); c.root.rotation.y = sv.ry;
      const want = s.st === 'wait' ? 'Crouch_Idle_Loop' : spd > 3.4 ? 'Jog_Fwd_Loop' : spd > .5 ? 'Walk_Loop' : 'Idle_Loop'; if (sv.anim !== want) { sv.anim = want; c.play(want, { speed: want === 'Walk_Loop' ? .9 : 1 }); } c.mixer.update(dt); sv.tag.position.set(sv.x, gy + 2.05, sv.z); }
    // downed teammates: red cross badge over them
    const ps = players(); for (const p of ps) { if (p.me) continue; let s = downTags.get(p.id); if (p.down && !s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex('#e0443a', 'cross'), depthTest: false, transparent: true, fog: false })); s.scale.set(.55, .55, 1); s.renderOrder = 23; grp.add(s); downTags.set(p.id, s); } if (s) { s.visible = p.down; s.position.set(p.x, 1.2 + Math.sin(t * 4) * .08, p.z); } }
    for (const [id, s] of downTags) if (!net.peers.has(id)) { grp.remove(s); downTags.delete(id); }
    // hold button
    const ha = holdAction(); holdB.classList.toggle('on', !!ha);
    if (ha) { if (L.holdKey !== ha.key) { L.holdKey = ha.key; L.hold = 0; } holdB.querySelector('span').textContent = ha.label; const held = holdState.on || keyX; L.hold = held ? L.hold + dt : Math.max(0, L.hold - dt * 2); holdB.querySelector('b').style.width = Math.min(100, L.hold / ha.dur * 100) + '%'; if (L.hold >= ha.dur) { L.hold = 0; holdState.on = false; ha.done(); } } else { L.hold = 0; L.holdKey = ''; }
    // screen pin (distance + edge arrow). Keep it off the weapon chips and any subtitle.
    if (tg) { const v = tv.set(tg[0], 1.6, tg[1]).project(cam); const d = Math.hypot(tg[0] - me.x, tg[1] - me.z); const R = ui.getBoundingClientRect(); let x = (v.x * .5 + .5) * R.width, y = (-v.y * .5 + .5) * R.height; const behind = v.z > 1; const botPad = 96; const off = behind || x < 30 || x > R.width - 30 || y < 60 || y > R.height - botPad;
      let ang = 0; if (off) { let dx = v.x, dy = -v.y; if (behind) { dx = -dx; dy = -dy; } const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const ex = R.width / 2 - 46, ey = R.height / 2 - Math.max(56, botPad / 2 + 8); const k = Math.min(ex / Math.max(1e-3, Math.abs(dx)), ey / Math.max(1e-3, Math.abs(dy))); x = R.width / 2 + dx * k; y = R.height / 2 + dy * k + 10; ang = Math.atan2(dy, dx) * 180 / Math.PI + 90; } else y -= 18;
      let vx = R.left + x, vy = R.top + y; [vx, vy] = clampHudMarker(vx, vy, 70, 28, 10); x = vx - R.left; y = vy - R.top;
      pin.style.display = d < 2.5 ? 'none' : 'flex'; pin.style.left = x + 'px'; pin.style.top = y + 'px'; pin.querySelector('i').style.transform = off ? `rotate(${ang}deg)` : 'rotate(180deg)'; pin.querySelector('span').textContent = `${tg[2]} · ${fmtDist(d)}`; } else pin.style.display = 'none';
    // brief / results cards
    if (S.ph === 'brief') { const n = ps.length; const steps = M.story ? `<ol><li>Go to ${esc(M.dest || 'the marked place')}</li><li>Talk to ${esc(svName)} — your choices change the ending</li><li>Fight, search, or walk away together</li></ol>` : `<ol>${M.stages.map(s => `<li>${esc(s.text)}</li>`).join('')}</ol>`; const html = `<div class="ck">${M.story ? 'STORY MISSION' : 'CO-OP MISSION'} · ${n} PLAYER${n > 1 ? 'S' : ''}</div><h3>${M.icon} ${esc(M.name)}</h3><p>${esc(M.brief)}</p>${steps}<div class="cpl">Reward $${M.reward} each · +$${NO_DOWN_BONUS} if nobody goes down · Starting in ${Math.max(1, Math.ceil(S.bt))}…</div><div class="cbtns">${isHost() ? '<button class="pri" data-a="start">Start now</button>' : ''}<button data-a="leave">Leave</button></div>`;
      if (!card || card.dataset.h !== html) { const c = showCard('brief', html); c.dataset.h = html; } }
    else if (S.ph === 'won' || S.ph === 'lost') { const won = S.ph === 'won'; if (L.paid !== S.run) { L.paid = S.run; if (won) try { dispatchEvent(new CustomEvent('atq:mission', { detail: { id: M.id, island: M.island || null, story: !!M.story } })); } catch (e) { /* weekly */ } const base = S.payOverride != null ? S.payOverride : M.reward; const bonus = (S.payOverride != null ? 0 : (S.downs ? 0 : NO_DOWN_BONUS)) + (S.bonusPay || 0); const pay = won ? base + bonus : FAIL_PAY; T.bag.add('cash', pay); L.pay = pay; if (IP) { try { T.syncBagToSave && T.syncBagToSave(); } catch (e) { /* wallet */ } try { opts.onResult && opts.onResult({ won, pay, run: S.run }); } catch (e) { /* story log */ } L.endAt = performance.now(); } try { won ? T.aud.pickup() : T.aud.hurt(); } catch (e) { /* ignore */ } }
      const why = { time: 'Time ran out.', wipe: 'The whole team went down.', survivor: svName + ' didn\'t make it.' }[S.why] || S.why || '';
      const html = `<div class="ck">${won ? 'MISSION COMPLETE' : 'MISSION FAILED'}</div><h3>${M.icon} ${esc(M.name)}</h3>${why ? `<p>${why}</p>` : ''}<div class="cst"><div><b>${fmt(S.el)}</b><span>Time</span></div><div><b>${S.kills | 0}</b><span>Team kills</span></div><div><b>${S.downs | 0}</b><span>Downs</span></div><div><b>${ps.length}</b><span>Players</span></div></div><div class="crew">+$${L.pay} cash</div><div class="cpl">${won && !S.downs ? `Includes the $${NO_DOWN_BONUS} no-down bonus · ` : ''}Added to your wallet (shared with Story and Survival)</div><div class="cbtns">${IP ? '<button class="pri" data-a="leave">Back to free roam</button>' : (isHost() ? '<button class="pri" data-a="again">Play again</button>' : '<button class="pri" data-a="again">Ask host to replay</button>') + '<button data-a="leave">Back to lobby</button>'}</div>`;
      if (!card || card.dataset.h !== html) { const c = showCard(won ? 'won' : 'lost', html); c.dataset.h = html; } }
    else if (card) hideCard();
    if (IP && L.endAt && performance.now() - L.endAt > 40000 && (S.ph === 'won' || S.ph === 'lost')) { endMission(''); return; } // the result card closes itself
    // story talk / choices
    if (S.ph === 'go' && st && st.kind === 'talk' && S.talk && S.talk.open && (!IP || dist([me.x, me.z], st.p) < 16)) dlg.show(st, S.talk, { npcName: svName }); // free roam: a teammate who is still on the way does not get the talk box over their screen
    else dlg.hide();
    if (S.bonusPay && L.bonusPaid !== S.run + ':' + S.bonusPay) { L.bonusPaid = S.run + ':' + S.bonusPay; try { T.bag.add('cash', S.bonusPay); T.toast('+$' + S.bonusPay + ' from ' + svName, 1.6); T.aud && T.aud.pickup && T.aud.pickup(); } catch (e) { /* ignore */ } }
    // HUD objective line (top centre card, same style as the story objective)
    let line = ''; if (S.ph === 'brief') line = 'Mission briefing'; else if (S.ph === 'won') line = 'Mission complete!'; else if (S.ph === 'lost') line = 'Mission failed'; else if (st) {
      line = st.text; if (st.kind === 'collect') line += ` <b class="cv">${S.prog}/${crates.length}</b>`; else if (st.kind === 'hold') line += ` <b class="cv">${fmt(st.dur - S.hold)}</b>`; else if (st.kind === 'kills') line += ` <b class="cv">${Math.min(S.prog, st.need)}/${st.need}</b>`; else if (st.kind === 'goto' && st.all) line += ` <b class="cv">${S.prog}/${S.need || 1}</b>`;
      if (S.sv && S.sv.st !== 'wait') line += ` · ${esc(svName)} ❤ ${Math.ceil(S.sv.hp)}`; }
    H.objHtml = `<b>CO-OP · ${esc(M.name.toUpperCase())}</b><span>${line}</span>${S.ph === 'go' ? `<small>⏱ ${fmt(M.limit - S.el)} · Team ${ps.length}${ps.some(p => p.down) ? ` · ${ps.filter(p => p.down).length} down` : ''}${IP && T.clockHtml ? T.clockHtml() : ''}</small>` : ''}`;
  };
  H.obj = () => H.objHtml || '';
  ui.addEventListener('click', e => { const a = e.target && e.target.dataset && e.target.dataset.a; if (!a) return; e.stopPropagation();
    if (a === 'start' && isHost() && S && S.ph === 'brief') { S.bt = 0; }
    else if (a === 'again') { if (isHost()) restart(); else { net.evt({ t: 'coE', a: 'again' }); T.toast('Asked the host for a replay', 1.4); } }
    else if (a === 'leave') { if (IP) endMission(''); else T.exit(); } });
  ui.addEventListener('touchstart', e => { if (e.target.closest('.ccard')) e.stopPropagation(); }, { passive: true });
  // minimap: objective (clamped to the rim), crates, Marcus, downed teammates
  H.mini = (g, X, Zm) => { if (!S) return; const st = stage(); const C = 0, R = g.canvas.width / 2 - 7; /* X/Zm are relative to the minimap centre (v1.9.181: the rim clamp used the canvas corner as centre) */ const clampPt = (x, y) => { const dx = x - C, dy = y - C, l = Math.hypot(dx, dy); return l > R ? [C + dx / l * R, C + dy / l * R] : [x, y]; };
    if (st && st.kind === 'collect') { g.fillStyle = '#7cf29a'; for (const c of crates) if (!S.taken[c.i] && !L.pk.includes(c.i)) { const [x, y] = clampPt(X(c.x), Zm(c.z)); g.fillRect(x - 3, y - 3, 6, 6); } }
    const tg = targets(); if (tg && tg[3]) { const [x, y] = clampPt(X(tg[0]), Zm(tg[1])); g.fillStyle = '#ffd34a'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 5, y); g.lineTo(x, y + 6); g.lineTo(x - 5, y); g.closePath(); g.fill(); g.stroke(); }
    if (S.sv) { const [x, y] = clampPt(X(S.sv.x), Zm(S.sv.z)); g.fillStyle = '#3fbf6a'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    g.fillStyle = '#ff5a4a'; for (const p of players()) if (!p.me && p.down) { const [x, y] = clampPt(X(p.x), Zm(p.z)); g.fillRect(x - 1.5, y - 5, 3, 10); g.fillRect(x - 5, y - 1.5, 10, 3); } };
  function disposeObj(o) { try { o.traverse(n => { if (n.geometry && n.geometry.dispose) n.geometry.dispose(); const ms = n.material ? (Array.isArray(n.material) ? n.material : [n.material]) : []; for (const m of ms) { if (m.map && m.map.dispose) m.map.dispose(); m.dispose && m.dispose(); } }); } catch (e) { /* ignore */ } } // everything in grp / tags is created per run
  const teardown = () => { if (ended) return; ended = true;
    document.body.classList.remove('coopcard'); removeEventListener('keydown', onKey); removeEventListener('keyup', onKey);
    if (net.onEvt === myEvt) net.onEvt = prevEvt; // (a later handler chained over us keeps passing events through: 'ended' makes ours transparent)
    try { dlg.hide(); } catch (e) { /* ignore */ } try { scene.remove(grp); if (sv) { scene.remove(sv.c.root, sv.tag); disposeObj(sv.tag); } disposeObj(grp); } catch (e) { /* ignore */ } clearMood();
    if (IP) { // hand everything back to normal free roam
      if (L.down) { L.down = false; restoreDeadUI(); me.dead = me.dead > 0 ? me.dead : .01; }
      for (const k of ['frame', 'obj', 'objHtml', 'mini', 'zev', 'onDie', 'holdDead', 'companion', 'exit']) delete H[k]; H.noCashLoss = false;
      try { ui.remove(); } catch (e) { /* ignore */ } try { for (const [, sp] of downTags) disposeObj(sp); } catch (e) { /* ignore */ } try { dlg.hide(); document.body.classList.remove('mpdlg'); } catch (e) { /* ignore */ } try { if (T.aud && T.aud.stopVoice) T.aud.stopVoice(); } catch (e) { /* ignore */ }
    }
    delete window.__coop; };
  function endMission(why) { if (ended) return; try { if (why) T.toast(why, 2.4); } catch (e) { /* ignore */ } teardown(); try { opts.onEnd && opts.onEnd(why || ''); } catch (e) { /* ignore */ } }
  function abandon() { if (ended) return; try { net.evt({ t: 'coL', run: RUN, nm: myName() }); } catch (e) { /* ignore */ } endMission('You left the mission.'); }
  H.exit = teardown;
  if (IP) { if (!opts.starter) { try { net.evt({ t: 'coJ', run: RUN, nm: myName() }); } catch (e) { /* ignore */ } } }
  // test hook (localhost only)
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__coop = { get S() { return S; }, L, M, isHost, players, crates, get sv() { return sv; }, restart, standUp, spawnLocal, wave, applyChoice, dlg, enter, endMission };
  if (IP && opts.starter) restart();
  return { M, stop: () => endMission(''), abandon, info: () => ({ run: RUN, ph: S ? S.ph : 'conn', host: hostId(), mem: [...mem].filter(present), st: S ? S.st : -1, hostMe: isHost() }) };
}
