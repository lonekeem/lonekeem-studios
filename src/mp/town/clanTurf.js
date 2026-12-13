// AQG-160 CLAN SAFEHOUSES & TURF DEFENSE (online Quiet Falls; never in story missions).
// Four landmark buildings (Fire Station 1, Town Hall, Quiet Falls Police, Falls Diner) can be claimed by a CLAN at the front door
// with the yellow hand (#touch is never touched). A claimed landmark flies a big 3D clan flag ([TAG] in the clan colours + the
// clan banner art) outside, shows a clan-coloured shield on the minimap, gives clan members a Clan Stash perk (top up health + ammo,
// 90 s cooldown) and can be defended:
//   * Defend Turf: a clan member at their safehouse starts a wave. The zombie HOST spawns it around the building (26-40 m out, a few at
//     a time, max 6 alive so phones stay smooth), tracks kills and decides win / loss. Holding it pays every participating clan member
//     bonus cash and adds Clan Turf Points to the clan.
//   * Horde Night: part of the horde spawns around claimed safehouses that have defenders inside; holding the turf till dawn pays a
//     turf bonus and turf points too.
// Sync: claims ride in the existing 2.5 s hello as a tiny ct row (newest claim wins) + one 'ctc' event on claim; waves are host-owned
// ('ctdq' request -> 'ctd' snapshots every 1.5 s). Stored on this device (atq.clanTurf.v1), never in a Supabase table.
// Memory (v1.9.233 rules): shared pole / post / plaque geometries + materials, no lights, textures + flag meshes disposed on change and
// on town exit. No timers, no window listeners (everything runs from update(dt)).
import * as THREE from 'three';
import { bannerCanvas } from '../clanBanner.js';
import { landCss } from '../../ui/landCss.js';

export const TURF = { MAX_PER_CLAN: 2, TTL_MS: 48 * 3600e3, PERK_CD: 90, PERK_AMMO: 30, DEFEND_CD: 240, WAVE_S: 150, WAVE_BASE: 8, WAVE_PER: 3, WAVE_MAX: 16, ALIVE_MAX: 6,
  SPAWN_MIN: 26, SPAWN_MAX: 40, NEAR: 4.2, HOLD_R: 45, SEIZE_R: 30, LOSE_S: 25, CASH_BASE: 250, CASH_PER_KILL: 10, CASH_MAX: 600, PTS_BASE: 20,
  HORDE_CASH: 300, HORDE_PTS: 40, HORDE_SHARE: .35, SNAP_S: 1.5 };
export const LANDMARKS = [
  { key: 'fire', name: 'Fire Station 1', match: s => s.kind === 'fire' || s.id === 'sh-firestation' },
  { key: 'hall', name: 'Town Hall', match: s => s.kind === 'hall' || s.id === 'sh-townhall' },
  { key: 'police', name: 'Police Station', match: s => s.kind === 'police' },
  { key: 'diner', name: 'Falls Diner', match: s => s.kind === 'diner' && /diner/i.test(String(s.label || s.id)) },
];
export const DEF = { NONE: 0, ACTIVE: 1, WON: 2, LOST: 3 };
const LS_KEY = 'atq.clanTurf.v1';
const HEX = /^#[0-9a-fA-F]{6}$/;
const cleanTag = t => String(t || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5);
const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, '');
const fmtT = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/** wave size for this many defenders (8 + 3 per extra clanmate, max 16) */
export const waveSize = (defenders = 1) => Math.min(TURF.WAVE_MAX, TURF.WAVE_BASE + TURF.WAVE_PER * Math.max(0, (defenders | 0) - 1));
/** reward for holding a Defend Turf wave: cash per participant + clan turf points */
export function defendReward(killed = 0, defenders = 1) {
  const k = Math.max(0, killed | 0), d = Math.max(1, defenders | 0);
  return { cash: Math.min(TURF.CASH_MAX, TURF.CASH_BASE + TURF.CASH_PER_KILL * k + 25 * (d - 1)), pts: TURF.PTS_BASE + k };
}
/** one claim row (what rides in the hello / ctc event) from a clan brief { tag, name, banner } */
export function claimRow(clan, at = Date.now(), pts = 0) {
  const b = (clan && clan.banner) || {}; const tag = cleanTag(clan && clan.tag); if (!tag) return null;
  return { tag, nm: String((clan && clan.name) || tag).slice(0, 24), bg: HEX.test(b.bg) ? b.bg : '#1e4d3a', bg2: HEX.test(b.bg2) ? b.bg2 : '#d9b44a', em: String(b.emblem || 'star').slice(0, 16), pat: String(b.pattern || 'solid').slice(0, 16), ec: HEX.test(b.emblemColor) ? b.emblemColor : '#f4f0e6', at: +at || Date.now(), pts: Math.max(0, pts | 0) };
}
export function cleanRow(r) { if (!r || typeof r !== 'object') return null; const tag = cleanTag(r.tag); if (!tag || !(+r.at > 0)) return null;
  return { tag, nm: String(r.nm || tag).slice(0, 24), bg: HEX.test(r.bg) ? r.bg : '#1e4d3a', bg2: HEX.test(r.bg2) ? r.bg2 : '#d9b44a', em: String(r.em || 'star').slice(0, 16), pat: String(r.pat || 'solid').slice(0, 16), ec: HEX.test(r.ec) ? r.ec : '#f4f0e6', at: +r.at, pts: Math.max(0, Math.min(1e7, r.pts | 0)) }; }
/** merge claim maps: per landmark the newest claim wins; same claim (same tag + at) keeps the higher turf points */
export function mergeClaims(mine, theirs, now = Date.now()) {
  const out = Object.assign({}, mine || {}); let changed = false;
  for (const L of LANDMARKS) { const r = cleanRow(theirs && theirs[L.key]); if (!r || now - r.at > TURF.TTL_MS) continue; const cur = out[L.key];
    if (!cur || r.at > cur.at) { out[L.key] = r; changed = true; } else if (r.at === cur.at && r.tag === cur.tag && r.pts > cur.pts) { out[L.key] = Object.assign({}, cur, { pts: r.pts }); changed = true; } }
  return { claims: out, changed };
}
export function mergePts(a, b) { const out = Object.assign({}, a || {}); let changed = false; for (const k in (b || {})) { const t = cleanTag(k), v = Math.max(0, Math.min(1e7, b[k] | 0)); if (t && v > (out[t] | 0)) { out[t] = v; changed = true; } } return { pts: out, changed }; }

const CSS = `#ctBanner{position:absolute;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 100px);transform:translate(-50%,-6px);z-index:9;pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;text-align:center;color:#fff4cf;font:800 14px/1.25 system-ui,sans-serif;max-width:min(88vw,560px)}
#ctBanner.on{opacity:1;transform:translate(-50%,0)}
#ctBanner .ctt{display:block;padding:5px 14px;border-radius:9px;background:linear-gradient(180deg,rgba(26,44,74,.96),rgba(10,18,34,.96));border:1px solid var(--ctc,#ffd34a);letter-spacing:.03em;font-size:16px;box-shadow:0 0 18px rgba(255,210,70,.35)}
#ctBanner .ctt b{color:#ffd34a}
#ctBanner .cts{display:block;margin-top:4px;padding:3px 12px;border-radius:999px;background:rgba(10,10,12,.84);border:1px solid #ffd34a88;font-weight:650;font-size:12px;letter-spacing:.02em}
#ctBanner.ok .ctt{background:linear-gradient(180deg,rgba(110,84,10,.96),rgba(58,40,4,.96));border-color:#ffd34a;box-shadow:0 0 20px rgba(255,210,70,.5)}
#ctBanner.bad .ctt{background:linear-gradient(180deg,rgba(110,20,14,.95),rgba(50,8,6,.95));border-color:#ff6a4a;box-shadow:none}
#obj .dnclk.ct{color:#ffd34a;font-weight:700}
@media (max-height:520px){#ctBanner{top:calc(max(4px,env(safe-area-inset-top)) + 106px);max-width:min(56vw,500px)}#ctBanner .ctt{font-size:14px;padding:3px 10px}#ctBanner .cts{font-size:11px;padding:2px 10px}}
@media (max-height:430px){#ctBanner{max-width:max(300px,min(calc(100vw - 460px),560px))}}`;

export function attachClanTurf(o) {
  const { scene, W, col, net, Z, toast, aud, root, getClan, getPlayers, getMe, getHd, payCash, resupply, heightAt, onPoints } = o;
  const now = () => performance.now();
  const myTag = () => cleanTag(getClan && getClan() && getClan().tag);
  const isHost = () => !!(Z && Z.authority) || !(net && net.peers && net.peers.size);
  const sfx = (n, vol = .7) => { try { aud && aud.play && aud.play(n, { vol, flat: true }); } catch (e) { /* sfx */ } };

  // ---------- state (device-local storage, merged with the room) ----------
  let claims = {}, tp = {}, perkAt = 0, defendAt = 0, paidDef = '';
  try { const d = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (d) { claims = mergeClaims({}, d.claims || {}).claims; tp = mergePts({}, d.tp || {}).pts; paidDef = String(d.paid || ''); } } catch (e) { /* private mode */ }
  let saveT = 0; const persist = () => { saveT = 0; try { localStorage.setItem(LS_KEY, JSON.stringify({ v: 1, claims, tp, paid: paidDef })); } catch (e) { /* private mode */ } };
  const packCt = () => { const c = {}; for (const k in claims) c[k] = claims[k]; return { c, p: tp }; };
  const publish = () => { if (net && net.me) net.me.ct = packCt(); };
  publish();

  // ---------- landmark discovery ----------
  const spots = new Map(); // key -> { L, s, x, z, nx, nz, px, pz, grp, flag, flagGeo, flagMat, flagTex, signMat, signTex, sig, cols, base }
  let scanT = 0;
  function scan() {
    if (spots.size >= LANDMARKS.length) return; const B = (W && W.buildings) || [];
    for (const L of LANDMARKS) { if (spots.has(L.key)) continue; const s = B.find(b => b && b.shell && b.doorP && b.doorN && L.match(b)); if (!s) continue;
      const [dx, dz] = s.doorP, [nx, nz] = s.doorN; const px = nz, pz = -nx; // perpendicular (along the front wall)
      const sp = { L, s, x: dx, z: dz, nx, nz, px, pz, y: s.y || 0, sig: '', cols: [] }; spots.set(L.key, sp); build(sp); }
  }

  // ---------- meshes (shared geometry + materials) ----------
  const G = { pole: new THREE.CylinderGeometry(.07, .1, 7.2, 8), knob: new THREE.SphereGeometry(.18, 10, 8), base: new THREE.CylinderGeometry(.34, .42, .32, 10), post: new THREE.BoxGeometry(.09, 1.25, .09), plaque: new THREE.BoxGeometry(1.36, .66, .06) };
  const M = { pole: new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: .35, metalness: .75 }), gold: new THREE.MeshStandardMaterial({ color: '#e0b43c', roughness: .3, metalness: .85, emissive: '#3a2a00', emissiveIntensity: .4 }), base: new THREE.MeshStandardMaterial({ color: '#6d6a64', roughness: .9 }), wood: new THREE.MeshStandardMaterial({ color: '#5a4030', roughness: .85 }) };
  const FW = 2.9, FH = 1.8;
  function flagCanvas(r, L) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; const g = cv.getContext('2d');
    if (!r) { // unclaimed: neutral flag that invites a clan
      g.fillStyle = '#efe9da'; g.fillRect(0, 0, 512, 320); g.fillStyle = '#d9b44a'; g.fillRect(0, 262, 512, 58); g.strokeStyle = '#b8902a'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 310);
      shield(g, 92, 132, 60, '#d9b44a', '#7a5a10'); g.fillStyle = '#3a3226'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '800 46px system-ui,sans-serif'; g.fillText('CLAN', 180, 96); g.fillText('SAFEHOUSE', 180, 150);
      g.font = '700 30px system-ui,sans-serif'; g.fillStyle = '#5a4a2a'; g.fillText('Claim it for your clan', 180, 204); g.fillStyle = '#3a2a08'; g.font = '800 28px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(L.name.toUpperCase(), 256, 292);
    } else {
      g.fillStyle = r.bg; g.fillRect(0, 0, 512, 320); g.fillStyle = r.bg2; g.fillRect(0, 250, 512, 70); g.fillRect(0, 0, 512, 16);
      try { const bc = bannerCanvas({ v: 1, shape: 'shield', bg: r.bg, bg2: r.bg2, pattern: r.pat, emblem: r.em, emblemColor: r.ec, trim: r.bg2, trimStyle: 'thick' }, 150, 188); if (bc) g.drawImage(bc, 22, 40); } catch (e) { /* banner art */ }
      g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 132; g.font = '900 ' + fs + 'px system-ui,sans-serif'; const t = '[' + r.tag + ']'; while (fs > 60 && g.measureText(t).width > 320) { fs -= 6; g.font = '900 ' + fs + 'px system-ui,sans-serif'; }
      g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeText(t, 345, 130); g.fillStyle = '#ffffff'; g.fillText(t, 345, 130);
      let n = r.nm; g.font = '800 34px system-ui,sans-serif'; while (n.length > 3 && g.measureText(n).width > 320) n = n.slice(0, -1); g.lineWidth = 6; g.strokeText(n, 345, 210); g.fillStyle = '#fff4cf'; g.fillText(n, 345, 210);
      g.font = '800 26px system-ui,sans-serif'; g.fillStyle = '#1a1a1a'; g.fillText(L.name.toUpperCase() + ' · ' + (r.pts | 0) + ' TURF', 256, 286);
    }
    return cv;
  }
  function shield(g, cx, cy, s, fill, stroke) { g.beginPath(); g.moveTo(cx - s, cy - s * .9); g.lineTo(cx + s, cy - s * .9); g.lineTo(cx + s, cy); g.quadraticCurveTo(cx + s * .9, cy + s * .8, cx, cy + s * 1.15); g.quadraticCurveTo(cx - s * .9, cy + s * .8, cx - s, cy); g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = Math.max(2, s * .12); g.strokeStyle = stroke; g.stroke(); }
  function signCanvas(r, L, mine) {
    const cv = document.createElement('canvas'); cv.width = 384; cv.height = 192; const g = cv.getContext('2d');
    g.fillStyle = r ? '#16202e' : '#2a2418'; g.fillRect(0, 0, 384, 192); g.strokeStyle = r ? r.bg2 : '#d9b44a'; g.lineWidth = 10; g.strokeRect(6, 6, 372, 180);
    shield(g, 58, 84, 34, r ? r.bg : '#d9b44a', r ? r.bg2 : '#7a5a10'); if (r) { g.fillStyle = '#fff'; g.font = '900 22px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.tag.slice(0, 3), 58, 84); }
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffd34a'; g.font = '800 30px system-ui,sans-serif'; g.fillText('CLAN SAFEHOUSE', 106, 52);
    g.fillStyle = '#f4efe4'; g.font = '700 25px system-ui,sans-serif'; g.fillText(L.name, 106, 94);
    g.font = '700 22px system-ui,sans-serif'; g.fillStyle = r ? '#bfe3ff' : '#e8dcc0'; g.fillText(r ? (mine ? 'Your clan · Defend it!' : 'Held by [' + r.tag + ']') : 'Clans: tap the hand to claim', 106, 140);
    return cv;
  }
  const tex = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.keepCpu = true; return t; };
  function build(sp) {
    const grp = new THREE.Group(); grp.name = 'clanTurf:' + sp.L.key; const yaw = Math.atan2(sp.nx, sp.nz);
    // flag pole 3 m out from the door and 2.8 m to the side (clear of the doorway); the flag flies along the front wall, facing the street
    const fx = sp.x + sp.nx * 3.0 + sp.px * 2.8, fz = sp.z + sp.nz * 3.0 + sp.pz * 2.8; const fy = heightAt ? heightAt(fx, fz) : sp.y;
    const pole = new THREE.Group(); pole.position.set(fx, fy, fz); pole.rotation.y = yaw; grp.add(pole);
    const p = new THREE.Mesh(G.pole, M.pole); p.position.y = 3.6; p.castShadow = true; pole.add(p);
    const k = new THREE.Mesh(G.knob, M.gold); k.position.y = 7.3; pole.add(k);
    const b = new THREE.Mesh(G.base, M.base); b.position.y = .16; pole.add(b);
    const flagGeo = new THREE.PlaneGeometry(FW, FH, 12, 4); flagGeo.translate(FW / 2 + .08, 0, 0); const base = Float32Array.from(flagGeo.attributes.position.array);
    const flagMat = new THREE.MeshStandardMaterial({ roughness: .75, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: .28 });
    const flag = new THREE.Mesh(flagGeo, flagMat); flag.position.y = 7.05 - FH / 2; flag.name = 'clanTurfFlag'; pole.add(flag);
    sp.cols.push(col.add(fx - .3, fx + .3, fz - .3, fz + .3, 'prop', true));
    // entrance sign on a post beside the door (to the other side), facing out
    // Fire Station 1 has its engine parked right where the sign would stand (inside the truck), so pick the first free spot beside the door
    let so = 1.15, sl = -1.65;
    for (const [co, cl] of [[1.15, -1.65], [1.15, -3.4], [2.6, -2.6], [3.6, -1.2], [1.15, 4.6], [2.8, 4.4], [1.15, 1.65]]) { const tx = sp.x + sp.nx * co + sp.px * cl, tz = sp.z + sp.nz * co + sp.pz * cl; if (!col.hit(tx, tz, .8)) { so = co; sl = cl; break; } }
    const sx = sp.x + sp.nx * so + sp.px * sl, sz = sp.z + sp.nz * so + sp.pz * sl; const sy = heightAt ? heightAt(sx, sz) : sp.y;
    const sign = new THREE.Group(); sign.position.set(sx, sy, sz); sign.rotation.y = yaw; grp.add(sign);
    const post = new THREE.Mesh(G.post, M.wood); post.position.y = .62; sign.add(post);
    const signMat = new THREE.MeshStandardMaterial({ roughness: .8, emissive: 0xffffff, emissiveIntensity: .32 });
    const plaque = new THREE.Mesh(G.plaque, [M.wood, M.wood, M.wood, M.wood, signMat, M.wood]); plaque.position.y = 1.5; plaque.name = 'clanTurfSign'; sign.add(plaque);
    Object.assign(sp, { grp, pole, flag, flagGeo, flagMat, base, signMat, fx, fz }); scene.add(grp); refresh(sp);
  }
  function refresh(sp) {
    const r = claims[sp.L.key] || null; const mine = !!(r && r.tag === myTag()); const sig = r ? [r.tag, r.at, r.pts, r.bg, r.bg2, r.em, mine].join('|') : 'none';
    if (sp.sig === sig) return; sp.sig = sig;
    if (sp.flagTex) sp.flagTex.dispose(); if (sp.signTex) sp.signTex.dispose();
    sp.flagTex = tex(flagCanvas(r, sp.L)); sp.flagMat.map = sp.flagTex; sp.flagMat.emissiveMap = sp.flagTex; sp.flagMat.needsUpdate = true;
    sp.signTex = tex(signCanvas(r, sp.L, mine)); sp.signMat.map = sp.signTex; sp.signMat.emissiveMap = sp.signTex; sp.signMat.needsUpdate = true;
  }
  const refreshAll = () => { for (const sp of spots.values()) refresh(sp); };
  let waveT = 0;
  function animate(dt, cam) {
    waveT += dt; const P = getMe && getMe(); if (!P) return;
    for (const sp of spots.values()) { const d = Math.hypot(sp.fx - P.x, sp.fz - P.z); const vis = d < 150; if (sp.grp.visible !== vis) sp.grp.visible = vis; if (!vis || d > 70) continue;
      const a = sp.flagGeo.attributes.position, arr = a.array, B = sp.base; for (let i = 0; i < arr.length; i += 3) { const x = B[i] - .08; arr[i + 2] = Math.sin(x * 2.3 - waveT * 3.4 + B[i + 1] * .6) * .13 * (x / FW); } a.needsUpdate = true; }
  }

  // ---------- claims ----------
  const clanOf = r => cleanTag(r && r.clan && r.clan.tag);
  const players = () => { try { return (getPlayers && getPlayers()) || []; } catch (e) { return []; } };
  const heldBy = tag => LANDMARKS.filter(L => claims[L.key] && claims[L.key].tag === tag).map(L => L.key);
  function setClaim(key, row, from) {
    const prev = claims[key]; claims[key] = row; publish(); persist(); const sp = spots.get(key); if (sp) refresh(sp);
    const mt = myTag(); const L = LANDMARKS.find(l => l.key === key);
    if (from !== 'me' && prev && prev.tag === mt && row.tag !== mt) banner('TURF LOST · <b>[' + esc(row.tag) + ']</b> seized ' + esc(L ? L.name : 'a safehouse'), 'Take it back: walk up to the door and seize it when their crew is gone.', 6, 'bad');
    else if (from !== 'me' && row.tag === mt && (!prev || prev.tag !== mt)) banner('<b>[' + esc(row.tag) + ']</b> claimed ' + esc(L ? L.name : 'a safehouse') + '!', 'Your clan flag is flying outside. Clan Stash + Defend Turf at the door.', 5, 'ok');
  }
  function claim(sp) {
    const c = getClan && getClan(); const row = claimRow(c); if (!row) return;
    const prev = claims[sp.L.key]; if (prev && prev.at >= row.at) row.at = prev.at + 1; if (prev && prev.tag === row.tag) row.pts = prev.pts;
    setClaim(sp.L.key, row, 'me'); try { net && net.evt({ t: 'ctc', k: sp.L.key, r: row }); } catch (e) { /* net */ }
    banner('<b>[' + esc(row.tag) + ']</b> ' + (prev && prev.tag !== row.tag ? 'SEIZED ' : 'CLAIMED ') + esc(sp.L.name.toUpperCase()) + '!', 'Your clan flag is flying outside. Clan Stash + Defend Turf at the door.', 5, 'ok'); sfx('coins', .6);
    stats.claims++;
  }

  // ---------- defense waves ----------
  const D = { id: '', key: '', tag: '', mode: DEF.NONE, total: 0, spawned: 0, killed: 0, endAt: 0, defenders: 1, src: 'turf', at: 0 };
  let refs = [], spawnAcc = 0, snapAcc = 0, awayT = 0, wasNear = false, endShowT = 0, lastSnapAt = 0;
  const leftS = () => Math.max(0, (D.endAt - Date.now()) / 1000);
  const defendersAt = (sp, tag, R = TURF.HOLD_R) => players().filter(p => p && !(p.dead > 0) && p.tag === tag && Math.hypot(p.x - sp.x, p.z - sp.z) < R);
  function snap() { return { t: 'ctd', id: D.id, k: D.key, g: D.tag, m: D.mode, n: D.total, s: D.spawned, d: D.killed, e: D.endAt, df: D.defenders }; }
  function sendSnap() { snapAcc = 0; try { net && net.evt(snap()); } catch (e) { /* net */ } }
  function hostStart(key, tag) {
    const sp = spots.get(key); const r = claims[key]; if (!sp || !r || r.tag !== tag || D.mode === DEF.ACTIVE) return false;
    const n = Math.max(1, defendersAt(sp, tag).length);
    Object.assign(D, { id: (net && net.id ? String(net.id).slice(0, 6) : 'h') + '-' + Date.now().toString(36), key, tag, mode: DEF.ACTIVE, total: waveSize(n), spawned: 0, killed: 0, endAt: Date.now() + TURF.WAVE_S * 1000, defenders: n, src: 'turf', at: Date.now() });
    refs = []; spawnAcc = 1; awayT = 0; wasNear = false; onModeChange(DEF.NONE); sendSnap(); return true;
  }
  function spawnNear(sp, o2 = {}) {
    if (!Z || !Z.spawnAt) return null;
    for (let k = 0; k < 8; k++) { const a = Math.random() * Math.PI * 2, r = TURF.SPAWN_MIN + Math.random() * (TURF.SPAWN_MAX - TURF.SPAWN_MIN); const x = sp.x + Math.cos(a) * r, z = sp.z + Math.sin(a) * r;
      if (col.hit(x, z, .5)) continue; if (Z.inSafe && Z.inSafe(x, z)) continue; const c = Z.spawnAt(x, z, Object.assign({ kind: Math.random() < .25 ? 'runner' : 'walker' }, o2)); if (c) return c; }
    return null;
  }
  function hostTick(dt) {
    if (D.mode !== DEF.ACTIVE) return; const sp = spots.get(D.key); if (!sp) { finish(DEF.LOST); return; }
    D.killed = refs.filter(z => z.dead).length + (D._lostK || 0);
    const alive = refs.filter(z => !z.dead).length;
    spawnAcc += dt; if (spawnAcc >= .8 && D.spawned < D.total && alive < TURF.ALIVE_MAX) { spawnAcc = 0; for (let k = 0; k < 2 && D.spawned < D.total && alive + k < TURF.ALIVE_MAX; k++) { const c = spawnNear(sp); if (!c) break; c.turf = D.id; refs.push(c); D.spawned++; } }
    const def = defendersAt(sp, D.tag).length; D.defenders = Math.max(D.defenders, def);
    if (def === 0) { awayT += dt; if (awayT > TURF.LOSE_S) { finish(DEF.LOST, 'Everyone left the turf'); return; } } else awayT = 0;
    if (D.spawned >= D.total && alive === 0) { finish(DEF.WON); return; }
    if (Date.now() > D.endAt) { finish(DEF.LOST, 'Time ran out'); return; }
    snapAcc += dt; if (snapAcc >= TURF.SNAP_S) sendSnap();
  }
  function finish(mode, why) {
    if (D.mode !== DEF.ACTIVE) return; const prev = D.mode; D.mode = mode; D.why = why || '';
    if (mode === DEF.WON) { const rw = defendReward(D.killed, D.defenders); const r = claims[D.key]; if (r && r.tag === D.tag) { const nr = Object.assign({}, r, { pts: (r.pts | 0) + rw.pts }); claims[D.key] = nr; } tp[D.tag] = (tp[D.tag] | 0) + rw.pts; publish(); persist(); const sp = spots.get(D.key); if (sp) refresh(sp); try { net && net.evt({ t: 'ctc', k: D.key, r: claims[D.key], p: tp }); } catch (e) { /* net */ } }
    else { for (const z of refs) if (!z.dead) z.turf = null; }
    refs = []; sendSnap(); onModeChange(prev);
  }
  function applySnap(e) {
    if (!e || !e.id) return; if (isHost() && D.mode === DEF.ACTIVE && D.id === e.id) return; // our own wave
    const prev = D.mode; if (e.id !== D.id && e.m !== DEF.ACTIVE && D.id && D.mode === DEF.NONE) { /* stale end of an old wave */ }
    Object.assign(D, { id: e.id, key: String(e.k || ''), tag: cleanTag(e.g), mode: e.m | 0, total: e.n | 0, spawned: e.s | 0, killed: e.d | 0, endAt: +e.e || 0, defenders: Math.max(1, e.df | 0) });
    lastSnapAt = now(); if (D.mode === DEF.ACTIVE && prev !== DEF.ACTIVE) { wasNear = false; awayT = 0; } if (prev !== D.mode) onModeChange(prev);
  }
  function onModeChange(prev) {
    const L = LANDMARKS.find(l => l.key === D.key); const nm = L ? L.name : 'the safehouse'; const mine = D.tag === myTag();
    if (D.mode === DEF.ACTIVE && prev !== DEF.ACTIVE) { banner('DEFEND TURF · <b>[' + esc(D.tag) + ']</b> ' + esc(nm), mine ? 'Zombies are pushing on your safehouse! Hold it: ' + D.total + ' incoming.' : 'Clan ' + D.tag + ' is defending their turf.', 6); try { aud && aud.hordeSiren && aud.hordeSiren('warn'); } catch (e) { /* sfx */ } stats.waves++; }
    else if (D.mode === DEF.WON && prev === DEF.ACTIVE) { const rw = defendReward(D.killed, D.defenders); const paid = payOnce('d:' + D.id, mine && wasNear, rw.cash, rw.pts, 'Turf defended');
      banner('TURF DEFENDED · <b>[' + esc(D.tag) + ']</b> ' + esc(nm), paid ? '+$' + rw.cash + ' bonus clan cash · +' + rw.pts + ' Clan Turf Points · ' + D.killed + ' put down' : '[' + D.tag + '] +' + rw.pts + ' Clan Turf Points', 8, 'ok'); endShowT = 8; }
    else if (D.mode === DEF.LOST && prev === DEF.ACTIVE) { banner('TURF DEFENSE FAILED · ' + esc(nm), (D.why ? D.why + '. ' : '') + 'Regroup and try again in a few minutes.', 6, 'bad'); endShowT = 6; }
  }
  function payOnce(id, ok, cash, pts, why) {
    if (!ok || paidDef === id) return false; paidDef = id; persist(); stats.paid++; stats.lastCash = cash; stats.lastPts = pts;
    try { payCash && payCash(cash, why); } catch (e) { /* wallet */ } try { onPoints && onPoints(pts, why); } catch (e) { /* clan pts */ } return true;
  }
  function startDefend(sp) {
    const tag = myTag(); const hd = getHd && getHd();
    if (hd && hd.active && hd.active()) { toast('Horde Night is on: the horde is already pushing on your turf!', 2.6); return; }
    if (D.mode === DEF.ACTIVE) { toast('A turf defense is already running', 2); return; }
    const cd = defendAt ? TURF.DEFEND_CD - (now() - defendAt) / 1000 : 0; if (cd > 0) { toast('Defend Turf is ready again in ' + fmtT(cd), 2.2); return; }
    defendAt = now(); if (isHost()) hostStart(sp.L.key, tag); else { try { net.evt({ t: 'ctdq', k: sp.L.key, g: tag }); } catch (e) { /* net */ } toast('Calling the horde to your turf…', 1.6); }
  }

  // ---------- horde nights: part of the horde pushes on claimed safehouses (host) + turf bonus at dawn ----------
  let hordeNear = false, hordeTurf = new Set(), lastHdMode = 0;
  function hordeSpawn(kind) {
    if (!isHost() || Math.random() > TURF.HORDE_SHARE) return null; const held = [...spots.values()].filter(sp => { const r = claims[sp.L.key]; return r && defendersAt(sp, r.tag).length; }); if (!held.length) return null;
    const sp = held[Math.floor(Math.random() * held.length)]; const c = spawnNear(sp, { kind: kind || 'walker' }); if (c) { c.horde = true; c.turfH = sp.L.key; stats.hordeTurfSpawns++; } return c;
  }
  function hordeWatch(dt) {
    const hd = getHd && getHd(); if (!hd) return; const m = hd.mode | 0, MD = (hd.debug && hd.debug.MODE) || { WAVES: 2, CLEAR: 3, DAWN: 4 }; const tag = myTag();
    if ((m === MD.WAVES || m === MD.CLEAR)) { const P = getMe && getMe(); if (P && tag) for (const sp of spots.values()) { const r = claims[sp.L.key]; if (!r) continue; if (r.tag === tag && Math.hypot(P.x - sp.x, P.z - sp.z) < TURF.HOLD_R) hordeNear = true; if (isHost() && defendersAt(sp, r.tag).length) hordeTurf.add(sp.L.key); } }
    if (m === MD.DAWN && (lastHdMode === MD.WAVES || lastHdMode === MD.CLEAR)) {
      if (isHost() && hordeTurf.size) { for (const k of hordeTurf) { const r = claims[k]; if (!r) continue; claims[k] = Object.assign({}, r, { pts: (r.pts | 0) + TURF.HORDE_PTS }); tp[r.tag] = (tp[r.tag] | 0) + TURF.HORDE_PTS; try { net && net.evt({ t: 'ctc', k, r: claims[k], p: tp }); } catch (e) { /* net */ } } publish(); persist(); refreshAll(); }
      if (hordeNear && !hd.died && hd.inHorde !== false) { const id = 'h:' + ((hd.state && hd.state.n) | 0) + ':' + tag; if (payOnce(id, true, TURF.HORDE_CASH, TURF.HORDE_PTS, 'Held your clan turf through Horde Night')) banner('TURF HELD THROUGH HORDE NIGHT · <b>[' + esc(tag) + ']</b>', '+$' + TURF.HORDE_CASH + ' turf bonus · +' + TURF.HORDE_PTS + ' Clan Turf Points', 8, 'ok'); }
      hordeNear = false; hordeTurf = new Set();
    }
    if (m === 0) { hordeNear = false; hordeTurf.clear(); }
    lastHdMode = m;
  }

  // ---------- yellow hand prompts ----------
  function acts(px, pz) {
    const out = []; const P = getMe && getMe(); if (P && (P.drv || P.ride || P.rest)) return out; scan();
    const tag = myTag();
    for (const sp of spots.values()) {
      const s = sp.s; const d = Math.hypot(sp.x - px, sp.z - pz); const inside = s.rect && px > s.rect.x0 && px < s.rect.x1 && pz > s.rect.z0 && pz < s.rect.z1;
      if (d > TURF.NEAR && !inside) continue; const r = claims[sp.L.key]; const dd = Math.min(d, 2) * .02;
      if (!tag) { out.push({ label: r ? 'Clan Safehouse · held by [' + r.tag + ']' : 'Clan Safehouse · join a clan to claim', d: .09 + dd, alt: 1, run: () => toast(r ? 'This is [' + r.tag + ']\'s clan safehouse. Join or create a clan (Clans on the Online menu) to claim turf of your own!' : 'Join or create a clan (Clans on the Online menu) to claim this safehouse for your crew!', 3.4) }); continue; }
      if (!r || r.tag !== tag) {
        if (r) { const crew = players().filter(p => p.tag === r.tag && !(p.dead > 0) && Math.hypot(p.x - sp.x, p.z - sp.z) < TURF.SEIZE_R).length;
          if (crew) { out.push({ label: 'Held by [' + r.tag + '] · their crew is here', d: .09 + dd, alt: 1, run: () => toast('[' + r.tag + '] is guarding ' + sp.L.name + '. Seize it when their crew is gone.', 2.6) }); continue; } }
        const held = heldBy(tag); if (held.length >= TURF.MAX_PER_CLAN) { out.push({ label: 'Claim Safehouse ([' + tag + '] holds ' + held.length + '/' + TURF.MAX_PER_CLAN + ')', d: .09 + dd, alt: 1, run: () => toast('Your clan already holds ' + TURF.MAX_PER_CLAN + ' safehouses. Lose one to claim another.', 2.6) }); continue; }
        out.push({ label: r ? 'Seize ' + sp.L.name + ' from [' + r.tag + ']' : 'Claim Safehouse for [' + tag + ']', d: .05 + dd, dur: r ? 2.4 : 1.2, ct: sp.L.key, run: () => claim(sp) });
        continue;
      }
      // my clan's safehouse
      const pcd = perkAt ? TURF.PERK_CD - (now() - perkAt) / 1000 : 0;
      out.push({ label: pcd > 0 ? 'Clan Stash · ready in ' + fmtT(pcd) : 'Clan Stash · health + ammo', d: .05 + dd, dur: pcd > 0 ? 0 : .8, ct: sp.L.key, run: () => { const c2 = perkAt ? TURF.PERK_CD - (now() - perkAt) / 1000 : 0; if (c2 > 0) { toast('Clan Stash refills in ' + fmtT(c2), 1.8); return; } perkAt = now(); let msg = 'Clan Stash'; try { msg = (resupply && resupply(TURF.PERK_AMMO)) || msg; } catch (e) { /* stash */ } stats.perks++; toast(msg, 2.2); sfx('coins', .4); } });
      if (D.mode !== DEF.ACTIVE) out.push({ label: 'Defend Turf (start a wave)', d: .1 + dd, alt: 1, dur: 1.0, ct: sp.L.key, run: () => startDefend(sp) });
    }
    return out;
  }

  // ---------- net ----------
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || e.t.slice(0, 2) !== 'ct') return false;
    if (e.t === 'ctc') { const r = cleanRow(e.r); if (r && LANDMARKS.some(L => L.key === e.k)) { const cur = claims[e.k]; if (!cur || r.at > cur.at || (r.at === cur.at && r.tag === cur.tag && r.pts > cur.pts)) setClaim(e.k, r, from); } if (e.p) { const m = mergePts(tp, e.p); if (m.changed) { tp = m.pts; publish(); persist(); } } return true; }
    if (e.t === 'ctdq') { if (isHost()) hostStart(String(e.k || ''), cleanTag(e.g)); return true; }
    if (e.t === 'ctd') { applySnap(e); return true; }
    return false;
  }
  let peerT = 0;
  function pullPeers() {
    if (!net || !net.peers) return; let ch = false;
    for (const p of net.peers.values()) { const c = p && p.ct; if (!c) continue; const m = mergeClaims(claims, c.c); if (m.changed) { claims = m.claims; ch = true; } const q = mergePts(tp, c.p); if (q.changed) { tp = q.pts; ch = true; } }
    try { const ex = window.__atqTurfPreviewPeers; if (Array.isArray(ex)) for (const c of ex) { const m = mergeClaims(claims, c.c); if (m.changed) { claims = m.claims; ch = true; } } } catch (e) { /* proof hook */ }
    if (ch) { publish(); persist(); refreshAll(); }
  }

  // ---------- HUD ----------
  const style = document.createElement('style'); style.id = 'ctCss'; style.textContent = landCss(CSS); document.head.appendChild(style);
  const host = root || document.body; const bn = document.createElement('div'); bn.id = 'ctBanner'; bn.innerHTML = '<span class="ctt"></span><span class="cts"></span>'; host.appendChild(bn);
  const bT = bn.querySelector('.ctt'), bS = bn.querySelector('.cts'); let banT = 0;
  function banner(title, sub, sec = 6, cls = '') { bT.innerHTML = title; bS.textContent = sub || ''; bS.style.display = sub ? '' : 'none'; bn.classList.toggle('ok', cls === 'ok'); bn.classList.toggle('bad', cls === 'bad'); bn.classList.add('on'); banT = sec; stats.lastBanner = bn.textContent; }
  function status() {
    try { const tag = myTag();
      if (D.mode === DEF.ACTIVE) { const L = LANDMARKS.find(l => l.key === D.key); return ' · <i class="dnclk ct">🛡 DEFEND [' + esc(D.tag) + '] ' + esc(L ? L.name : '') + ' · ' + Math.max(0, D.total - D.killed) + ' left · ' + fmtT(leftS()) + '</i>'; }
      if (tag) { const h = heldBy(tag).length; if (h || tp[tag]) return ' · <i class="dnclk ct">🛡 [' + esc(tag) + '] ' + (tp[tag] | 0) + ' turf · ' + h + ' safehouse' + (h === 1 ? '' : 's') + '</i>'; }
    } catch (e) { /* hud */ }
    return '';
  }
  // minimap: a shield at each landmark door (gold outline = free; clan colour + tag = claimed; pulsing red ring = under attack)
  function mini(g, X, Zm) {
    for (const sp of spots.values()) { const r = claims[sp.L.key]; const x = X(sp.x), y = Zm(sp.z); const s = 6.5;
      if (D.mode === DEF.ACTIVE && D.key === sp.L.key) { g.strokeStyle = 'rgba(255,70,50,' + (.5 + .5 * Math.sin(waveT * 6)) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, s + 6, 0, 7); g.stroke(); }
      g.save(); g.translate(x, y); shield(g, 0, 0, s, r ? r.bg : 'rgba(30,24,10,.85)', r ? '#ffd34a' : '#e0b43c'); if (r) { g.fillStyle = '#fff'; g.font = '800 7px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.tag.slice(0, 3), 0, .5); } else { g.fillStyle = '#e0b43c'; g.font = '800 8px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', 0, .5); } g.restore(); }
  }

  // ---------- frame ----------
  const stats = { claims: 0, waves: 0, paid: 0, perks: 0, lastCash: 0, lastPts: 0, hordeTurfSpawns: 0, lastBanner: '' };
  function update(dt) {
    if ((scanT -= dt) <= 0) { scanT = 3; scan(); }
    if ((peerT -= dt) <= 0) { peerT = 2; pullPeers(); }
    animate(dt);
    if (isHost()) hostTick(dt);
    else if (D.mode === DEF.ACTIVE && lastSnapAt && now() - lastSnapAt > 12000 && (Z && Z.authority)) { /* we became the host mid-wave: keep it going with what is left */ D._lostK = D.killed; refs = []; lastSnapAt = now(); }
    if (D.mode === DEF.ACTIVE) { const sp = spots.get(D.key); const P = getMe && getMe(); if (sp && P && D.tag === myTag() && Math.hypot(P.x - sp.x, P.z - sp.z) < TURF.HOLD_R) wasNear = true; }
    try { hordeWatch(dt); } catch (e) { /* horde */ }
    if (banT > 0) { banT -= dt; if (banT <= 0) bn.classList.remove('on'); }
    if (endShowT > 0) { endShowT -= dt; if (endShowT <= 0 && D.mode !== DEF.ACTIVE) D.mode = DEF.NONE; }
  }
  function dispose() {
    try { persist(); } catch (e) { /* ls */ }
    for (const sp of spots.values()) { try { scene.remove(sp.grp); sp.flagGeo.dispose(); sp.flagMat.dispose(); sp.signMat.dispose(); sp.flagTex && sp.flagTex.dispose(); sp.signTex && sp.signTex.dispose(); for (const c of sp.cols) col.set ? col.set(c, false) : (c.active = false); } catch (e) { /* gl */ } }
    spots.clear(); for (const k in G) G[k].dispose(); for (const k in M) M[k].dispose(); refs = [];
    try { bn.remove(); style.remove(); } catch (e) { /* dom */ } if (net && net.me) net.me.ct = null;
  }
  return { update, acts, onEvt, status, mini, dispose, hordeSpawn, banner,
    get claims() { return claims; }, get points() { return tp; }, get defense() { return Object.assign({}, D); }, get spots() { return [...spots.values()].map(sp => ({ key: sp.L.key, name: sp.L.name, id: sp.s.id, x: sp.x, z: sp.z, nx: sp.nx, nz: sp.nz, fx: sp.fx, fz: sp.fz, claim: claims[sp.L.key] || null })); }, stats,
    debug: { claim: key => { const sp = spots.get(key); if (sp) claim(sp); return !!sp; }, start: key => { const sp = spots.get(key); if (sp) startDefend(sp); return D.mode; }, resetCd: () => { defendAt = 0; perkAt = 0; }, refs: () => refs.length, scan, DEF, TURF } };
}
