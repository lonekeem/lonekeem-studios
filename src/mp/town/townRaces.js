// Town chill pack: STREET RACES. A start flag on the Main Cross road; drivers open or join a lobby (or run solo against the clock),
// get a 3-2-1 countdown on a starting grid, then chase glowing gates through Quiet Falls (minimap line, live position, finish line,
// prizes for 1st / 2nd / 3rd, local best-time board). Zombies on the road slow you down.
// Sync: one-off net events like supplyDrop.js (rclob / rcjoin / rcleave / rcgo / rcp / rcfin / rcdnf); progress is 1 small event per second
// per racer while a race runs, never the per-frame stream. The lobby organizer (not the room host) starts the race, so it works for anyone.
// Phone budget: 2 gate rings + 1 finish banner + the flag, shared geometry / materials, no lights.
import * as THREE from 'three';
import { div, btn, esc, fmtMs, synth, LS, tipOnce, keepTex } from './townChillUi.js';

// Start arch over Main Cross (road z = 24, half-width 5). Poles sit on the sidewalks, clear of the yard fences at z 16.6 and 31.4.
export const FLAG = { x: -60, z: 24 };
export const START = { x: -60, z: 24 };
const POLE_Z = [17.9, 30.1];
export const ROUTES = [
  { id: 'downtown', name: 'Downtown Dash', pts: [[-104, 24], [-104, -72], [24, -72], [24, 24], [-60, 24]] },
  { id: 'river', name: 'Cedar River Run', pts: [[24, 24], [24, 136], [104, 136], [104, 24], [240, 24], [332, 24]] },
  { id: 'ring', name: 'Outer Ring', pts: [[-168, 24], [-168, 136], [168, 136], [168, -136], [-168, -136], [-168, 24], [-60, 24]] },
];
for (const r of ROUTES) { let L = 0, px = START.x, pz = START.z; for (const [x, z] of r.pts) { L += Math.hypot(x - px, z - pz); px = x; pz = z; } r.len = Math.round(L); }
const LOBBY_S = 10, COUNT_S = 3.6, CP_R = 10, MAX_S = 300, PRIZE = [300, 180, 100], SOLO_PAY = 50, PB_PAY = 100, SOLO_CD = 600e3, BEST_KEY = 'atq.town.raceBest';

export function attachRaces(o) {
  const { scene, net, me, toast, aud, root } = o;
  const low = () => { try { return !!(o.lowQ && o.lowQ()); } catch (e) { return false; } };
  const myId = () => String(net.id); const myName = () => String((o.myName && o.myName()) || 'Racer').slice(0, 24);
  const nameOf = id => (String(id) === myId() ? myName() : ((net.peers && net.peers.get(id) && net.peers.get(id).name) || 'Racer'));
  const gy = (x, z) => { try { return Math.max(0, o.heightAt(x, z) || 0); } catch (e) { return 0; } };
  const nowMs = () => performance.now();
  // ---------- meshes ----------
  const checker = (w, h, n, txt) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const s = h / n; for (let y = 0; y < n; y++) for (let x = 0; x * s < w; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * s, y * s, s, s); } if (txt) { g.fillStyle = 'rgba(10,10,10,.82)'; g.fillRect(w * .16, h * .14, w * .68, h * .72); g.fillStyle = '#ffd65a'; g.font = '900 ' + Math.round(h * .46) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 2); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return keepTex(t); };
  const T = { flag: checker(256, 128, 4), banner: checker(1024, 128, 4, 'STREET RACES'), finish: checker(1024, 128, 4, 'FINISH') };
  const G = { ring: new THREE.TorusGeometry(5.6, .32, low() ? 6 : 10, low() ? 28 : 48), pole: new THREE.CylinderGeometry(.09, .11, 1, 8), plane: new THREE.PlaneGeometry(1, 1), disc: new THREE.CircleGeometry(1, low() ? 16 : 32) };
  const M = { cur: new THREE.MeshBasicMaterial({ color: '#ffd65a', transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }),
    next: new THREE.MeshBasicMaterial({ color: '#4ab8ff', transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }),
    fin: new THREE.MeshBasicMaterial({ color: '#5cff8a', transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }),
    pole: new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: .7, roughness: .35 }), flag: new THREE.MeshStandardMaterial({ map: T.flag, side: THREE.DoubleSide, roughness: .8 }),
    banner: new THREE.MeshBasicMaterial({ map: T.banner, side: THREE.DoubleSide }), finish: new THREE.MeshBasicMaterial({ map: T.finish, side: THREE.DoubleSide, transparent: true }),
    pad: new THREE.MeshBasicMaterial({ color: '#ffd65a', transparent: true, opacity: .22, depthWrite: false, fog: false }) };
  const grp = new THREE.Group(); grp.name = 'tcRaces'; scene.add(grp);
  const mk = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); grp.add(m); return m; };
  const fy = gy(FLAG.x, FLAG.z);
  for (const pz of POLE_Z) mk(G.pole, M.pole, FLAG.x, fy + 3.15, pz, 1, 6.3, 1);
  const span = POLE_Z[1] - POLE_Z[0];
  const banner = mk(G.plane, M.banner, FLAG.x, fy + 5.55, FLAG.z, span, 1.45, 1); banner.rotation.y = Math.PI / 2; // front faces the starting grid (east)
  const flag = mk(G.plane, M.flag, FLAG.x - 1.05, fy + 5.85, POLE_Z[1], 1.7, 1.05, 1); flag.rotation.y = Math.PI / 2;
  const pad = mk(G.disc, M.pad, START.x, gy(START.x, START.z) + .06, START.z, 4.2, 4.2, 1); pad.rotation.x = -Math.PI / 2; pad.renderOrder = 3;
  // Poles are solid. The banner is overhead, so cars drive under it. Colliders live on the town grid and go away with the town.
  if (o.col) for (const pz of POLE_Z) { try { o.col.add(FLAG.x - .28, FLAG.x + .28, pz - .28, pz + .28, 'tc-race', true); } catch (e) { /* col */ } }
  const gCur = mk(G.ring, M.cur, 0, 0, 0); const gNext = mk(G.ring, M.next, 0, 0, 0); const fin = mk(G.plane, M.finish, 0, 0, 0, 11, 1.4, 1); gCur.visible = gNext.visible = fin.visible = false; for (const m of [gCur, gNext, fin]) { m.renderOrder = 5; m.frustumCulled = false; }
  const arrowG = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 1.1); sh.lineTo(.8, .05); sh.lineTo(.3, .2); sh.lineTo(.3, -.85); sh.lineTo(-.3, -.85); sh.lineTo(-.3, .2); sh.lineTo(-.8, .05); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: .16, bevelEnabled: false }); g.translate(0, 0, -.08); g.rotateX(-Math.PI / 2); return g; })();
  const arrowM = new THREE.MeshBasicMaterial({ color: '#ffd65a', transparent: true, opacity: .95, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const arrow = new THREE.Mesh(arrowG, arrowM); arrow.renderOrder = 31; arrow.frustumCulled = false; arrow.visible = false; grp.add(arrow);
  function tickArrow() { const c = me.drv; const p = R.route && R.route.pts[R.cp]; if (!c || !p || (R.mode !== 'race' && R.mode !== 'count')) { arrow.visible = false; return; } const yaw = Math.atan2(p[0] - c.x, p[1] - c.z); arrow.visible = true; arrow.scale.setScalar(.62); arrow.position.set(c.x + Math.sin(yaw) * 4.2, gy(c.x, c.z) + 1.7 + Math.sin(nowMs() / 250) * .08, c.z + Math.cos(yaw) * 4.2); arrow.rotation.set(0, yaw, 0); }
  // ---------- state ----------
  const R = { mode: 'idle', route: null, rid: null, solo: true, racers: new Map(), t0: 0, cp: 0, count: 0, lastCd: 4, sendT: 0, slot: null, zhits: 0, res: null, endT: 0 };
  const lobbies = new Map(); // rid -> { rid, r, host, hostName, until, joined:Set }
  let myLob = null;
  const stats = { sent: 0, got: 0 };
  const send = e => { stats.sent++; try { net.evt(e); } catch (er) { /* net */ } };
  const online = () => !o.solo && !!(net.peers && net.peers.size);
  // ---------- HUD ----------
  const hud = div('tcHud'); hud.style.display = 'none'; root.append(hud); const cd = div('tcCount'); cd.style.display = 'none'; root.append(cd);
  let panel = null; const closePanel = () => { if (panel) { panel.remove(); panel = null; } };
  const openP = (title) => { closePanel(); panel = div('tcPanel'); panel.addEventListener('pointerdown', e => e.stopPropagation()); const h = document.createElement('h3'); h.innerHTML = title; h.append(btn('✕', 'x', closePanel, 'close')); panel.append(h); root.append(panel); return panel; };
  // ---------- best times ----------
  const bestAll = () => LS.get(BEST_KEY, {}); const bestOf = id => (bestAll()[id] || []);
  function addBest(id, n, ms) { const all = bestAll(); const L = (all[id] || []).filter(x => !(x.n === n && x.ms === ms)); const prev = L.filter(x => x.n === n).reduce((a, x) => Math.min(a, x.ms), Infinity); L.push({ n, ms, at: Date.now() }); L.sort((a, b) => a.ms - b.ms); all[id] = L.slice(0, 5); LS.set(BEST_KEY, all); return prev; }
  const boardHtml = id => { const L = bestOf(id); return L.length ? L.map((x, i) => (i + 1) + '. ' + esc(x.n) + ' ' + fmtMs(x.ms)).join(' · ') : 'No times yet'; };
  // ---------- menu ----------
  let track = Math.max(0, Math.min(ROUTES.length - 1, LS.get('atq.town.raceTrack', 0) | 0));
  /** one tap: online -> a 10 s lobby others can join with one tap (races solo if nobody joins); alone -> straight to the countdown */
  function quickStart() { if (!me.drv) { toast('Get in a car first'); return; } closePanel(); if (online()) openLobby(track); else begin(null, track, [myId()]); }
  function openMenu() { const P = openP('🏁 Pick a race track'); const inCar = !!me.drv;
    if (!inCar) P.append(div('tcRow', '<span class="g">Get in a car to race. Then tap <b>Start race</b>.</span>'));
    for (let i = 0; i < ROUTES.length; i++) { const r = ROUTES[i]; const best = bestOf(r.id)[0]; const row = div('tcRow'); row.append(div('g', '<b>' + esc(r.name) + '</b>' + (i === track ? ' ✅' : '') + '<small>' + (r.len / 1000).toFixed(1) + ' km' + (best ? ' · Best ' + fmtMs(best.ms) + ' by ' + esc(best.n) : '') + '</small>'));
      row.append(btn(inCar ? 'Race' : 'Pick', '', () => { track = i; LS.set('atq.town.raceTrack', i); if (me.drv) quickStart(); else { toast('Track: ' + r.name + '. Get in a car to race!', 2); openMenu(); } }, 'pick-' + r.id)); P.append(row); }
    P.append(div('', '<small style="color:#9fb0bb">Win: 1st $' + PRIZE[0] + ' · 2nd $' + PRIZE[1] + ' · 3rd $' + PRIZE[2] + '. Alone? Race the clock for cash and a best time.</small>')); }
  // ---------- lobby ----------
  function openLobby(ri) { const rid = myId().slice(0, 4) + Date.now().toString(36); const L = { rid, r: ri, host: myId(), hostName: myName(), until: nowMs() + LOBBY_S * 1000, joined: new Set([myId()]), annT: 0 }; lobbies.set(rid, L); myLob = L; R.mode = 'lobby'; announce(L); toast('Race lobby open: ' + ROUTES[ri].name + '. Starting in ' + LOBBY_S + ' s', 2.5); synth(aud, 'beep'); }
  const announce = L => { L.annT = nowMs(); send({ t: 'rclob', rid: L.rid, r: L.r, n: L.hostName, s: Math.max(1, Math.round((L.until - nowMs()) / 1000)), j: [...L.joined] }); };
  function join(L) { if (!me.drv) { toast('Get in a car first'); return; } myLob = L; L.joined.add(myId()); R.mode = 'lobby'; send({ t: 'rcjoin', rid: L.rid, n: myName() }); toast('Joined ' + L.hostName + "'s race: " + ROUTES[L.r].name, 2.2); synth(aud, 'beep'); }
  function leaveLobby(why) { if (!myLob) return; send({ t: 'rcleave', rid: myLob.rid }); myLob.joined.delete(myId()); if (myLob.host === myId()) lobbies.delete(myLob.rid); myLob = null; R.mode = 'idle'; if (why) toast(why, 1.6); }
  // ---------- race ----------
  function begin(rid, ri, ids) { closePanel(); const route = ROUTES[ri]; R.route = route; R.ri = ri; R.rid = rid || ('solo' + Date.now().toString(36)); R.solo = ids.length < 2; R.racers = new Map(); for (const id of ids) R.racers.set(String(id), { id: String(id), name: nameOf(id), cp: 0, d: 1e9, fin: false, ms: 0, dnf: false });
    R.mode = 'count'; R.t0 = 0; R.count = COUNT_S; R.lastCd = 4; R.cp = 0; R.zhits = 0; R.res = null; myLob = null; if (rid) lobbies.delete(rid);
    const order = ids.map(String).sort(); const i = Math.max(0, order.indexOf(myId())); const p0 = route.pts[0], h = Math.atan2(p0[0] - START.x, p0[1] - START.z); const fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h); const back = 7 + Math.floor(i / 2) * 6.5, lat = i % 2 ? 2.4 : -2.4;
    R.slot = { x: START.x - fx * back + rx * lat, z: START.z - fz * back + rz * lat, ry: h }; placeCar(); hud.style.display = ''; showGates(); tipOnce(root, 'race', '🏁 Street race', 'Follow the yellow arrow and drive through the glowing rings. Zombies slow you down. First to the finish wins!'); }
  function placeCar() { const c = me.drv; if (!c || !R.slot) return; c.x = R.slot.x; c.z = R.slot.z; c.ry = R.slot.ry; c.v = 0; if (c._T) { c._T.v = 0; c._T.head = R.slot.ry; } me.x = c.x; me.z = c.z; }
  function showGates() { const pts = R.route ? R.route.pts : null; if (!pts || R.mode === 'idle' || R.mode === 'done') { gCur.visible = gNext.visible = fin.visible = false; return; }
    const at = (k, m) => { const p = pts[k], q = k ? pts[k - 1] : [START.x, START.z]; const h = Math.atan2(p[0] - q[0], p[1] - q[1]); m.position.set(p[0], gy(p[0], p[1]) + 5.3, p[1]); m.rotation.set(0, h, 0); m.visible = true; return h; };
    const last = pts.length - 1; if (R.cp <= last) { at(R.cp, gCur); gCur.material = R.cp === last ? M.fin : M.cur; } else gCur.visible = false;
    if (R.cp + 1 <= last) { at(R.cp + 1, gNext); } else gNext.visible = false;
    const h = at(last, fin); fin.position.y = gy(pts[last][0], pts[last][1]) + 11.4; fin.rotation.set(0, h, 0); }
  const standings = () => [...R.racers.values()].sort((a, b) => (a.dnf - b.dnf) || (b.fin - a.fin) || (a.fin && b.fin ? a.ms - b.ms : (b.cp - a.cp) || (a.d - b.d)));
  function myPlace() { const L = standings(); return L.findIndex(x => x.id === myId()) + 1; }
  function finish() { const ms = Math.round(nowMs() - R.t0); const me_ = R.racers.get(myId()); me_.fin = true; me_.ms = ms; me_.cp = R.route.pts.length; R.mode = 'done'; R.endT = nowMs(); arrow.visible = false; showGates(); hud.style.display = 'none';
    const place = 1 + [...R.racers.values()].filter(x => x.id !== myId() && x.fin && x.ms < ms).length; const prev = addBest(R.route.id, myName(), ms); const pb = ms < prev;
    let prize = 0, why = '';
    if (!R.solo) { prize = PRIZE[place - 1] || 40; why = ['1st', '2nd', '3rd'][place - 1] ? ['1st', '2nd', '3rd'][place - 1] + ' place' : 'finished'; send({ t: 'rcfin', rid: R.rid, ms, n: myName() }); }
    else { const k = 'atq.town.raceSolo.' + R.route.id; const last = LS.get(k, 0); if (Date.now() - last > SOLO_CD) { prize += SOLO_PAY; LS.set(k, Date.now()); } if (pb && prev < Infinity) prize += PB_PAY; why = pb ? (prev < Infinity ? 'new best time!' : 'first time set') : 'time trial'; }
    const reward = o.grant ? o.grant({ mode: 'race', won: R.solo ? true : place === 1, mvp: R.solo ? !!pb : place === 1, kills: R.zhits, cash: prize, why: R.route.name + ' · ' + why }) : { xp: 0, cash: prize, cosmetics: [] };
    synth(aud, place === 1 ? 'win' : 'go'); try { aud.play && aud.play('car_horn', { vol: .5, flat: true }); } catch (e) { /* sfx */ }
    R.res = { place, ms, prize, pb, prev, xp: reward.xp || 0, cosmetics: reward.cosmetics || [] }; showResults(); if (!R.solo) { try { o.feed && o.feed('🏁 You finished <b>' + esc(R.route.name) + '</b> #' + place + ' in ' + fmtMs(ms), true); } catch (e) { /* feed */ } } }
  function dnf(why) { if (R.mode !== 'race' && R.mode !== 'count') return; const m = R.racers.get(myId()); if (m) m.dnf = true; if (!R.solo) send({ t: 'rcdnf', rid: R.rid }); R.mode = 'idle'; R.slot = null; hud.style.display = 'none'; cd.style.display = 'none'; arrow.visible = false; showGates(); toast('Race over: ' + why, 2.2); synth(aud, 'miss'); }
  function showResults() { if (!R.res) return; const r = R.res, rt = R.route; const P = openP('🏁 ' + esc(rt.name) + ' · results'); const L = standings();
    const cosTxt = (r.cosmetics || []).map(c => (c.fresh ? '🆕 ' : '') + esc(c.name)).join(' · ');
    P.append(div('tcRow', '<span class="g"><b style="font-size:20px;color:#ffd65a">' + (R.solo ? fmtMs(r.ms) : ('#' + r.place + ' · ' + fmtMs(r.ms))) + '</b><small>' + (r.pb ? '⭐ New personal best' + (r.prev < Infinity ? ' (was ' + fmtMs(r.prev) + ')' : '') : 'Best ' + (r.prev < Infinity ? fmtMs(r.prev) : '—')) + (r.prize ? ' · +$' + r.prize : '') + (r.xp ? ' · +' + r.xp + ' XP' : '') + (R.zhits ? ' · ' + R.zhits + ' zombie hits' : '') + (cosTxt ? '<br>Unlocked: ' + cosTxt : '') + '</small></span>'));
    if (!R.solo) for (let i = 0; i < L.length; i++) { const x = L[i]; P.append(div('tcRow', '<span class="g">' + (i + 1) + '. ' + esc(x.name) + (x.id === myId() ? ' (you)' : '') + '</span><b>' + (x.fin ? fmtMs(x.ms) : x.dnf ? 'DNF' : 'racing…') + '</b>')); }
    P.append(div('', '<small style="color:#9fb0bb">🏆 Best times: ' + boardHtml(rt.id) + '</small>')); P.dataset.tc = 'results'; }
  // ---------- net ----------
  function onEvt(e, from) { if (!e || typeof e.t !== 'string' || !e.t.startsWith('rc')) return false; stats.got++; from = String(from);
    if (e.t === 'rclob') { let L = lobbies.get(e.rid); if (!L) { L = { rid: e.rid, r: +e.r || 0, host: from, hostName: String(e.n || 'Racer').slice(0, 24), until: 0, joined: new Set([from]) }; lobbies.set(e.rid, L); if (R.mode === 'idle' && Math.hypot(me.x - FLAG.x, me.z - FLAG.z) < 120) toast('🏁 ' + L.hostName + ' opened a street race: ' + (ROUTES[L.r] || ROUTES[0]).name + '. Drive to the start flag to join!', 3); } L.until = nowMs() + (Math.max(1, Math.min(LOBBY_S, +e.s || LOBBY_S)) * 1000); for (const j of e.j || []) L.joined.add(String(j)); }
    else if (e.t === 'rcjoin') { const L = lobbies.get(e.rid); if (L) { L.joined.add(from); if (L === myLob && L.host === myId()) { toast('🏁 ' + String(e.n || 'A racer').slice(0, 24) + ' joined your race', 1.6); announce(L); } } }
    else if (e.t === 'rcleave') { const L = lobbies.get(e.rid); if (L) { L.joined.delete(from); if (L.host === from) { lobbies.delete(e.rid); if (myLob === L) { myLob = null; R.mode = 'idle'; toast('The race organizer left. Lobby closed', 2); } } } }
    else if (e.t === 'rcgo') { const ids = (e.ids || []).map(String); if (myLob && myLob.rid === e.rid && R.mode === 'lobby' && ids.includes(myId())) { if (!me.drv) { leaveLobby('You need to be in a car to race'); return true; } begin(e.rid, +e.r || 0, ids); } else lobbies.delete(e.rid); }
    else if (e.t === 'rcp' || e.t === 'rcfin' || e.t === 'rcdnf') { if (e.rid !== R.rid) return true; const x = R.racers.get(from); if (!x) return true; if (e.t === 'rcp') { x.cp = +e.cp || 0; x.d = +e.d || 0; } else if (e.t === 'rcfin') { x.fin = true; x.ms = +e.ms || 0; x.cp = R.route.pts.length; if (R.mode === 'race') toast('🏁 ' + x.name + ' finished · ' + fmtMs(x.ms), 1.6); } else x.dnf = true; if (R.mode === 'done' && panel && panel.dataset.tc === 'results') showResults(); }
    return true; }
  // ---------- per frame ----------
  function update(dt) { const n = nowMs(); flag.rotation.y = Math.PI / 2 + Math.sin(n / 600) * .25; pad.material.opacity = .16 + Math.sin(n / 400) * .08;
    if (o.blocked && o.blocked() && R.mode !== 'idle' && R.mode !== 'done') { if (R.mode === 'lobby') leaveLobby(); else dnf('another mode started'); }
    for (const [rid, L] of lobbies) { if (L.host !== myId() && n > L.until + 4000) lobbies.delete(rid); }
    if (R.mode === 'lobby' && myLob) { const L = myLob; const left = Math.max(0, (L.until - n) / 1000);
      hud.innerHTML = '🏁 Race lobby · ' + esc(ROUTES[L.r].name) + ' · starts in <span class="pos">' + Math.ceil(left) + 's</span><span class="sub">' + L.joined.size + ' racer' + (L.joined.size > 1 ? 's' : '') + ': ' + [...L.joined].map(id => esc(nameOf(id))).join(', ') + '</span>'; hud.style.display = '';
      if (!me.drv) { leaveLobby('Left the race lobby (got out of the car)'); hud.style.display = 'none'; }
      else if (Math.hypot(me.x - FLAG.x, me.z - FLAG.z) > 60) { leaveLobby('Left the race lobby (drove away)'); hud.style.display = 'none'; }
      else if (L.host === myId()) { if (n - L.annT > 4000) announce(L); if (n >= L.until) { const ids = [...L.joined]; if (ids.length < 2) toast('Nobody joined, so you race the clock!', 2); send({ t: 'rcgo', rid: L.rid, r: L.r, ids }); begin(L.rid, L.r, ids); } } }
    if (R.mode === 'count') { R.count -= dt; placeCar(); const k = Math.ceil(R.count - .6); if (k !== R.lastCd) { R.lastCd = k; if (k >= 1) { cd.textContent = String(k); synth(aud, 'beep'); } else { cd.textContent = 'GO!'; synth(aud, 'go'); } cd.style.display = ''; }
      if (R.count <= .6) { R.mode = 'race'; R.t0 = n; R.sendT = 0; setTimeout(() => { if (cd.textContent === 'GO!') cd.style.display = 'none'; }, 900); } drawHud(); }
    else if (R.mode === 'race') { const c = me.drv; if (!c) { dnf('you left your car'); return; } if ((n - R.t0) / 1000 > MAX_S) { dnf('out of time'); return; }
      const pts = R.route.pts, p = pts[R.cp], d = Math.hypot(c.x - p[0], c.z - p[1]); const mine = R.racers.get(myId()); if (mine) { mine.cp = R.cp; mine.d = d; }
      if (d < CP_R) { R.cp++; if (R.cp >= pts.length) { finish(); return; } synth(aud, 'beep'); showGates(); if (!R.solo) { send({ t: 'rcp', rid: R.rid, cp: R.cp, d: 999 }); R.sendT = n; } }
      if (!R.solo && n - R.sendT > 1000) { R.sendT = n; send({ t: 'rcp', rid: R.rid, cp: R.cp, d: Math.round(d) }); }
      const Z = o.getZ && o.getZ(); if (Z && Z.zombies) for (const z of Z.zombies) { if (z.dead || !z.root) continue; const zp = z.root.position; if (Math.abs(zp.x - c.x) > 3 || Math.abs(zp.z - c.z) > 3) continue; if (Math.hypot(zp.x - c.x, zp.z - c.z) < 2.8 && (z._rcT || 0) < n) { z._rcT = n + 2500; c.v *= .55; if (c._T) c._T.v = c.v; R.zhits++; toast('🧟 Zombie on the road! Slowed down', 1); } }
      const sp = 1 + Math.sin(n / 220) * .05; gCur.scale.set(sp, sp, sp); drawHud(); }
    else if (R.mode === 'done' && panel && panel.dataset.tc === 'results' && (!me.drv || n - R.endT > 12000)) closePanel(); }
  function drawHud() { tickArrow(); if (!R.route) return; const el = R.mode === 'race' ? nowMs() - R.t0 : 0; const pl = myPlace(), tot = R.racers.size; const best = bestOf(R.route.id).filter(x => x.n === myName())[0];
    hud.innerHTML = '🏁 ' + esc(R.route.name) + ' · Gate ' + Math.min(R.cp + 1, R.route.pts.length) + '/' + R.route.pts.length + ' · ' + fmtMs(el) + (R.solo ? '' : ' · <span class="pos">P' + pl + '/' + tot + '</span>') + '<span class="sub">' + (best ? 'Your best ' + fmtMs(best.ms) : 'No best time yet') + (R.zhits ? ' · 🧟 ' + R.zhits : '') + '</span>'; }
  // ---------- actions + minimap ----------
  function acts(px, pz) { const L = []; if (o.blocked && o.blocked()) return L; const dF = Math.hypot(FLAG.x - px, FLAG.z - pz); const alt = me.drv ? 1 : 0;
    if (R.mode === 'race' || R.mode === 'count') { L.push({ label: '🏳️ Quit race', d: 9, alt: 1, tc: 'quit', run: () => dnf('you quit') }); return L; }
    if (R.mode === 'lobby') { L.push({ label: '🏳️ Leave race lobby', d: 9, alt: 1, tc: 'leave', run: () => leaveLobby('Left the race lobby') }); return L; }
    if (dF > 18 || me.ride) return L;
    if (me.drv) { for (const Lb of lobbies.values()) { if (Lb.host === myId() || nowMs() > Lb.until) continue; L.push({ label: '🏁 Join race (' + Math.ceil((Lb.until - nowMs()) / 1000) + 's)', d: dF - 1, alt: 1, tc: 'join', run: () => join(Lb) }); return L; }
      L.push({ label: '🏁 Start race: ' + ROUTES[track].name, d: dF, alt: 1, tc: 'start', run: quickStart }); return L; }
    L.push({ label: '🏁 Pick a race track', d: dF, alt, tc: 'races', run: openMenu }); return L; }
  function mini(g, X, Z2, MS) { g.font = '13px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🏁', X(FLAG.x), Z2(FLAG.z));
    if (!R.route || (R.mode !== 'race' && R.mode !== 'count')) return; const pts = R.route.pts; g.save(); g.strokeStyle = 'rgba(255,214,90,.95)'; g.lineWidth = 3; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(X(me.x), Z2(me.z)); for (let i = R.cp; i < pts.length; i++) g.lineTo(X(pts[i][0]), Z2(pts[i][1])); g.stroke(); g.setLineDash([]);
    const p = pts[R.cp]; if (p) { g.fillStyle = '#ffd65a'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(p[0]), Z2(p[1]), 5, 0, 7); g.fill(); g.stroke(); } const f = pts[pts.length - 1]; g.fillText('🏁', X(f[0]), Z2(f[1])); g.restore(); }
  function dispose() { closePanel(); if (R.mode === 'lobby') leaveLobby(); else if (R.mode === 'race' || R.mode === 'count') dnf('left town'); hud.remove(); cd.remove(); scene.remove(grp); for (const k in G) G[k].dispose(); for (const k in M) M[k].dispose(); for (const k in T) T[k].dispose(); arrowG.dispose(); arrowM.dispose(); }
  return { acts, update, onEvt, mini, dispose, quickStart, track: () => track, R, lobbies, stats, openMenu, openLobby, join, begin: (ri, ids) => begin(null, ri, ids || [myId()]), dnf, standings, ROUTES, FLAG, START, myLob: () => myLob, panel: () => panel };
}
