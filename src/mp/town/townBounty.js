// Plaza BOUNTY BOARD for the online multiplayer zombie town (Quiet Falls). Lone Keem Studios — original code + original procedural textures.
// A notice board in Cedar Plaza always holds 3 co-op missions, one of each kind, that rotate on their own:
//   RESCUE  — a survivor is pinned down somewhere in town: reach them, tap "Escort", and walk them back to the board (they follow your footsteps).
//   CLEAR   — a hot spot (gas station, hospital lot, freight yard, Main Street) fills with infected when someone gets close: put them all down.
//   CRATES  — 4 supply crates are scattered around a park / street: anyone can pick them up, the team needs all of them.
// Everyone who helped (or was close by when it finished) gets the cash + Survivor Pass XP. A finished mission is replaced after 45 s; an untouched one
// rotates after 15 minutes. Host-authoritative (the zombie host, same as zedSync.js): guests send tiny 'tevB' requests, the host rides the board state
// in the townEvents heartbeat ('tevS'); 3 Hz only while a survivor is walking. Phone budget: no lights, shared geometry/materials, 1 static canvas
// texture per kind (never redrawn), beams are open cylinders (1 draw call each, max 7), everything disposed on exit.
import * as THREE from 'three';

export const BB = { BOARD: [-84, 8], RESCUE: { cash: 350, xp: 120 }, CLEAR: { cash: 300, xp: 100 }, CRATES: { cash: 280, xp: 90 }, COOLDOWN_S: 45, ROTATE_S: 15 * 60,
  NEAR: 50, CLEAR_NEED: 10, CLEAR_PER: 3, CLEAR_MAX: 18, CLEAR_ALIVE: 6, CLEAR_WAKE: 70, CRATES_N: 4, SURV_SPEED: 4.2, SURV_GAP: 2.2, HOME_R: 6 };
export const KINDS = ['rescue', 'clear', 'crates'];
export const TPL = {
  rescue: [{ id: 'r-school', at: [-40, -56], near: 'Quiet Falls School' }, { id: 'r-se', at: [64, -104], near: 'the southeast end of town' }, { id: 'r-nw', at: [-60, 104], near: 'the northwest streets' }, { id: 'r-east', at: [78, -4], near: 'the east road' }],
  clear: [{ id: 'c-gas', at: [46, -10], near: 'the gas station', name: 'Clear the gas station' }, { id: 'c-hosp', at: [-136, -30], near: 'Quiet Falls General', name: 'Clear the hospital lot' }, { id: 'c-yard', at: [136, -100], near: 'the Freight Yard', name: 'Clear the Freight Yard' }, { id: 'c-main', at: [-60, 142], near: 'Main Street', name: 'Clear Main Street' }],
  crates: [{ id: 's-park', at: [-40, 55], near: 'Willow Park' }, { id: 's-epark', at: [68, 40], near: 'the east side of Willow Park' }, { id: 's-sw', at: [-142, -104], near: 'the southwest fields' }, { id: 's-nw', at: [-60, 104], near: 'the northwest streets' }],
};
export const missionName = (k, t) => k === 'rescue' ? 'Rescue a survivor' : k === 'clear' ? (t.name || 'Clear ' + t.near) : 'Collect supply crates';
export const missionDesc = (k, t) => k === 'rescue' ? 'Someone is trapped near ' + t.near + '. Find them, tap Escort and walk them back to this board.' : k === 'clear' ? 'Infected swarm ' + t.near + '. Put every one of them down.' : BB.CRATES_N + ' supply crates fell around ' + t.near + '. Bring them all in.';
export const rewardOf = (k) => k === 'rescue' ? BB.RESCUE : k === 'clear' ? BB.CLEAR : BB.CRATES;
export const clearNeed = (players = 1) => Math.min(BB.CLEAR_MAX, BB.CLEAR_NEED + BB.CLEAR_PER * Math.max(0, (players | 0) - 1));
/** deterministic free spots around (x, z) — the same on every phone (col is static) */
export function spotsAround(col, x, z, n, r0, r1, seed = 1) {
  const out = []; let a = seed * 2.399; for (let k = 0; k < 80 && out.length < n; k++) { a += 2.399; const r = r0 + ((k * 7 + seed * 3) % 10) / 10 * (r1 - r0); const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (col && col.hit && col.hit(px, pz, .8)) continue; if (out.some(p => Math.hypot(p[0] - px, p[1] - pz) < 4)) continue; out.push([Math.round(px * 10) / 10, Math.round(pz * 10) / 10]); }
  while (out.length < n) out.push([x + out.length * 2, z]); return out;
}
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, '');
const CSS = '#bbPanel{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:80;display:none;width:min(84vw,340px);max-height:86vh;overflow:auto;padding:8px 12px 10px;border-radius:14px;background:linear-gradient(180deg,#3a2a1a,#241a10);border:2px solid #a07a4a;box-shadow:0 12px 40px rgba(0,0,0,.65);color:#f4ead8;font:600 13px/1.3 system-ui,sans-serif}'
  + '#bbPanel.on{display:block}#bbPanel h3{margin:0 0 6px;text-align:center;font:900 16px/1.1 system-ui,sans-serif;letter-spacing:.1em;color:#ffd890}'
  + '#bbPanel .m{display:flex;align-items:center;gap:8px;margin:6px 0;padding:6px 8px;border-radius:10px;background:#efe3c6;color:#2a2016}'
  + '#bbPanel .m i{flex:none;font-style:normal;font-size:20px;width:28px;text-align:center}#bbPanel .m .tx{flex:1;min-width:0}#bbPanel .m b{display:block;font-size:14px}#bbPanel .m small{display:block;color:#5a4a36;margin-top:2px}#bbPanel .m.done{opacity:.7}'
  + '#bbPanel button.go{flex:none;min-width:76px;min-height:56px;height:56px;padding:0 12px;border:0;border-radius:12px;background:#1f8a3b;color:#fff;font:900 18px system-ui,sans-serif;letter-spacing:.04em}'
  + '#bbPanel button.bbx{display:block;width:min(100%,220px);margin:8px auto 0;min-height:56px;border-radius:14px;border:1px solid #ffd890;background:#5a3d1e;color:#fff;font:800 16px system-ui,sans-serif}'
  + '#tevTrack{position:absolute;left:54%;top:calc(max(8px,env(safe-area-inset-top)) + 76px);transform:translateX(-50%);z-index:12;display:none;align-items:center;justify-content:center;min-height:56px;max-width:min(46vw,240px);padding:6px 14px;border-radius:999px;border:2px solid #9be37a;background:rgba(12,48,22,.94);color:#f3fff4;font:800 14px/1.15 system-ui,sans-serif;letter-spacing:.01em;text-align:center;box-shadow:0 4px 16px rgba(0,0,0,.45);pointer-events:auto;cursor:pointer}'
  + '#tevTrack.on{display:flex}'
  + 'body.mpffa #tevTrack,body.mpgg #tevTrack,body.mptdm #tevTrack,body.mpinf #tevTrack,body.mpph #tevTrack{display:none!important}'
  + '@media (max-height:430px){#bbPanel{max-height:92vh;padding:8px 10px}#bbPanel .m{margin:4px 0;padding:4px 6px}#bbPanel h3{margin-bottom:4px}}';

function woodTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = kind === 'crate' ? '#8a6436' : '#6b4a2a'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 46; i++) { g.strokeStyle = 'rgba(' + (30 + (i * 37) % 40) + ',' + (18 + (i * 13) % 20) + ',8,' + (.18 + (i % 5) * .05) + ')'; g.lineWidth = 1 + (i % 3); g.beginPath(); const y = (i * 29) % 128; g.moveTo(0, y); g.bezierCurveTo(40, y + 3, 80, y - 3, 128, y + 1); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 2);
  if (kind === 'crate') { g.strokeStyle = '#4a3218'; g.lineWidth = 7; g.strokeRect(4, 4, 120, 120); g.beginPath(); g.moveTo(8, 8); g.lineTo(120, 120); g.stroke(); g.fillStyle = 'rgba(20,20,20,.55)'; g.font = '900 20px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('SUPPLY', 64, 104); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
}
function boardTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = '#7a5530'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#5a3c1e'; for (let y = 0; y < 160; y += 20) g.fillRect(0, y, 256, 2);
  g.fillStyle = '#1e140a'; g.fillRect(14, 8, 228, 30); g.fillStyle = '#ffd36a'; g.font = '900 22px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('BOUNTY BOARD', 128, 31);
  const notes = [[22, 48, -.06, '#efe3c6', 'RESCUE'], [96, 52, .05, '#f3e7c2', 'CLEAR'], [170, 46, -.03, '#ece0bd', 'CRATES']];
  for (const [x, y, r, col, w] of notes) { g.save(); g.translate(x + 32, y + 46); g.rotate(r); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-30, -42, 64, 92); g.fillStyle = col; g.fillRect(-32, -46, 64, 92); g.fillStyle = '#b4221a'; g.beginPath(); g.arc(0, -40, 4, 0, 7); g.fill();
    g.fillStyle = '#3a2a18'; g.font = '900 12px system-ui,sans-serif'; g.fillText(w, 0, -18); g.fillStyle = '#7a6a54'; for (let k = 0; k < 5; k++) g.fillRect(-24, -8 + k * 9, 48 - (k % 2) * 12, 3); g.fillStyle = '#2d7a34'; g.font = '900 13px system-ui,sans-serif'; g.fillText('$$$', 0, 42); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
}

export function attachBounty({ scene, Z, me, players, myId, isHost, send, toast, sfx, col, heightAt, nm, pay, xp, feed, host, dbg, grant, tip, solid, quiet }) {
  const now = () => performance.now();
  const hY = (x, z) => { try { return (heightAt && heightAt(x, z)) || 0; } catch (e) { return 0; } };
  const gl = []; const own = (x) => { gl.push(x); return x; };
  const root = new THREE.Group(); root.name = 'bountyBoard'; scene && scene.add(root);
  // ---------- board position (free spot near the plaza pad, same on every phone) ----------
  let BX = BB.BOARD[0], BZ = BB.BOARD[1]; if (col && col.hit && col.hit(BX, BZ, 1.2)) { const s = spotsAround(col, -84, 2, 1, 4, 9, 5)[0]; BX = s[0]; BZ = s[1]; }
  // ---------- shared materials / geometry ----------
  const woodT = own(woodTex('board')), crateT = own(woodTex('crate')), noteT = own(boardTex());
  const mWood = own(new THREE.MeshStandardMaterial({ map: woodT, roughness: .92, metalness: 0 })), mCrate = own(new THREE.MeshStandardMaterial({ map: crateT, roughness: .88 })), mNote = own(new THREE.MeshStandardMaterial({ map: noteT, roughness: .95 }));
  const gPost = own(new THREE.BoxGeometry(.16, 2.6, .16)), gPanel = own(new THREE.BoxGeometry(2.6, 1.6, .1)), gFace = own(new THREE.PlaneGeometry(2.48, 1.5)), gRoof = own(new THREE.BoxGeometry(2.9, .08, .5)), gCrate = own(new THREE.BoxGeometry(.8, .8, .8));
  const gBeam = own(new THREE.CylinderGeometry(.32, .32, 34, 10, 1, true)); gBeam.translate(0, 17, 0);
  const beamMat = (c) => own(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  const mB = { rescue: beamMat('#5dff7a'), clear: beamMat('#ff4a3a'), crates: beamMat('#ffd84a'), board: beamMat('#ffb060') };
  // board
  const board = new THREE.Group(); board.position.set(BX, hY(BX, BZ), BZ); board.rotation.y = Math.atan2(-84 - BX, 2 - BZ); root.add(board);
  for (const sx of [-1.15, 1.15]) { const p = new THREE.Mesh(gPost, mWood); p.position.set(sx, 1.3, 0); p.castShadow = true; board.add(p); }
  const pan = new THREE.Mesh(gPanel, mWood); pan.position.set(0, 1.7, 0); pan.castShadow = true; board.add(pan);
  const face = new THREE.Mesh(gFace, mNote); face.position.set(0, 1.7, .056); board.add(face);
  const roof = new THREE.Mesh(gRoof, mWood); roof.position.set(0, 2.62, .05); roof.rotation.x = .18; board.add(roof);
  // crates (pool of 4)
  const crates = []; for (let i = 0; i < BB.CRATES_N; i++) { const m = new THREE.Mesh(gCrate, mCrate); m.visible = false; m.castShadow = true; m.rotation.y = i * .7; root.add(m); crates.push(m); }
  // survivor (simple hi-vis survivor built from shared parts; waves while waiting, walks while following)
  const gTorso = own(new THREE.CapsuleGeometry(.24, .5, 4, 10)), gHead = own(new THREE.SphereGeometry(.17, 14, 10)), gLimb = own(new THREE.CapsuleGeometry(.075, .5, 3, 8)); gLimb.translate(0, -.3, 0);
  const mVest = own(new THREE.MeshStandardMaterial({ color: '#e8762a', roughness: .8 })), mSkin = own(new THREE.MeshStandardMaterial({ color: '#c99a76', roughness: .7 })), mJeans = own(new THREE.MeshStandardMaterial({ color: '#2f4466', roughness: .9 }));
  const sv = new THREE.Group(); sv.visible = false; root.add(sv);
  const torso = new THREE.Mesh(gTorso, mVest); torso.position.y = 1.12; sv.add(torso); const head = new THREE.Mesh(gHead, mSkin); head.position.y = 1.62; sv.add(head);
  const limb = (m, x, y) => { const l = new THREE.Mesh(gLimb, m); l.position.set(x, y, 0); sv.add(l); return l; };
  const legL = limb(mJeans, -.12, .82), legR = limb(mJeans, .12, .82), armL = limb(mVest, -.33, 1.36), armR = limb(mVest, .33, 1.36);
  sv.traverse(o => { if (o.isMesh) o.castShadow = true; });
  // beams (pool of 7)
  const beams = []; for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(gBeam, mB.board); b.visible = false; b.frustumCulled = false; b.renderOrder = 2; root.add(b); beams.push(b); }
  // panel
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const panel = document.createElement('div'); panel.id = 'bbPanel'; document.body.appendChild(panel);
  const track = document.createElement('button'); track.id = 'tevTrack'; track.type = 'button'; (host || document.body).appendChild(track);

  // ---------- state ----------
  // slot: { k, ti, nn, st (0 open / 1 active / 2 done), prog, need, kid, parts: Set, born, until, mask, sids: [], sp }
  const S = []; let ver = 0, svS = { x: 0, z: 0, mode: 0, lead: '' }, trail = [], paid = new Set(), partT = 0, pollT = 0, waitToastT = 0, svT = 0, focus = -1, svPlaced = false, rush = 0;
  const RAD = .34;
  const blockedSeg = (x0, z0, x1, z1) => { try { return !!(col && col.segHit && col.segHit(x0, z0, x1, z1, 0, true) >= 0); } catch (e) { return false; } };
  const blockedPt = (x, z) => { try { if (col && col.hit && col.hit(x, z, RAD)) return true; } catch (e) { /* wall */ } try { if (solid && solid(x, z)) return true; } catch (e) { /* car */ } return false; };
  function unstick() { if (!col || !col.push) return; try { if (!col.hit(svS.x, svS.z, RAD)) return; const p = col.push(svS.x, svS.z, RAD); if (p && p.length >= 2) { svS.x = p[0]; svS.z = p[1]; } } catch (e) { /* col */ } }
  function canStep(x, z, nx, nz) { return !blockedSeg(x, z, nx, nz) && !blockedPt(nx, nz); }
  /** Walk toward a point. Never steps through a wall, a step, or a solid object. */
  function moveSv(tx, tz, step) {
    unstick();
    const dx = tx - svS.x, dz = tz - svS.z, dist = Math.hypot(dx, dz);
    if (dist < .04 || step <= 0) return 0;
    const s = Math.min(step, dist, .35), ux = dx / dist, uz = dz / dist;
    const tries = [[svS.x + ux * s, svS.z + uz * s], [svS.x + ux * s, svS.z], [svS.x, svS.z + uz * s]];
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; tries.push([svS.x + Math.cos(a) * s, svS.z + Math.sin(a) * s]); }
    let best = null, bd = dist;
    for (const [nx, nz] of tries) { if (!canStep(svS.x, svS.z, nx, nz)) continue; const nd = Math.hypot(tx - nx, tz - nz); if (nd < bd - .001) { bd = nd; best = [nx, nz]; } }
    if (!best) { for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, nx = svS.x + Math.cos(a) * 1.5, nz = svS.z + Math.sin(a) * 1.5; if (!canStep(svS.x, svS.z, nx, nz)) continue; const nd = Math.hypot(tx - nx, tz - nz); if (nd < dist - .4) { best = [nx, nz]; break; } } }
    if (!best) return 0;
    const moved = Math.hypot(best[0] - svS.x, best[1] - svS.z); svS.x = best[0]; svS.z = best[1]; return moved;
  }
  const tpl = (s) => TPL[s.k][s.ti] || TPL[s.k][0];
  const crateSpots = (s) => spotsAround(col, tpl(s).at[0], tpl(s).at[1], BB.CRATES_N, 6, 20, 3 + s.ti);
  function freshSlot(k, avoid = -1) { const n = TPL[k].length; let ti = Math.floor(Math.random() * n); if (ti === avoid) ti = (ti + 1) % n; return { k, ti, nn: ((Date.now() % 1e6) * 10 + KINDS.indexOf(k)) | 0, st: 0, prog: 0, need: k === 'clear' ? clearNeed(players().length) : k === 'crates' ? BB.CRATES_N : 1, kid: 0, parts: new Set(), born: now(), until: 0, mask: 0, sids: [], sp: 0 }; }
  function resetSurvivor(s) { const a = tpl(s).at; const p = spotsAround(col, a[0], a[1], 1, 2, 8, 7 + s.ti)[0]; svS = { x: p[0], z: p[1], mode: 0, lead: '' }; trail = []; }
  function hostInit() { if (S.length) return; for (const k of KINDS) S.push(freshSlot(k)); resetSurvivor(S[0]); ver++; }
  function complete(s, extra = []) {
    const P = players(); const c = s.k === 'rescue' ? [svS.x, svS.z] : tpl(s).at; for (const p of P) if (!p.dead && Math.hypot(p.x - c[0], p.z - c[1]) < BB.NEAR) s.parts.add(p.id); for (const id of extra) s.parts.add(id);
    s.st = 2; s.prog = s.need; s.kid = ((Date.now() % 1e8) | 0) + 1; s.until = now() + BB.COOLDOWN_S * 1000; rush = now() + 3000; ver++;
    if (s.k === 'clear') { for (const sid of s.sids) { const z = Z && Z.bySid && Z.bySid(sid); if (z) z.bnty = 0; } s.sids = []; }
    onDone(s);
  }
  function onDone(s) {
    if (!s.kid || paid.has(s.kid) || paid.has('n' + s.nn)) return; paid.add(s.kid); paid.add('n' + s.nn); const r = rewardOf(s.k), name = missionName(s.k, tpl(s)); const mine = s.parts.has(myId());
    let g = null; try { if (grant) g = grant({ mode: 'bounty', won: mine, kills: 0, mvp: false, cash: mine ? r.cash : 0, xp: mine ? r.xp : 0, why: 'Bounty: ' + name }); else if (mine) { pay && pay(r.cash, 'Bounty: ' + name); xp && xp(r.xp, 'bounty'); } } catch (e) { /* reward */ }
    const extra = g && g.cosmetic && g.cosmetic.fresh ? ' · ' + g.cosmetic.name : '';
    if (mine) { try { toast && toast('Bounty done · ' + name + ' · +$' + r.cash + extra, 3.2); } catch (e) { /* toast */ } sfx('coins', .7); }
    else { try { toast && toast('Bounty done · ' + name + ' · help next time to get paid', 2.4); } catch (e) { /* toast */ } }
    try { feed && feed('<i>BOUNTY</i><b>' + esc(name) + '</b> · ' + [...s.parts].slice(0, 3).map(id => esc(nm(id))).join(', ')); } catch (e) { /* feed */ }
  }
  // ---------- host tick ----------
  function hostTick(dt) {
    hostInit(); const t = now(); const P = players().filter(p => !p.dead);
    for (let i = 0; i < S.length; i++) { let s = S[i];
      if (s.st === 2 && t >= s.until) { const old = s.ti; s = S[i] = freshSlot(s.k, old); if (s.k === 'rescue') resetSurvivor(s); ver++; continue; }
      if (s.st !== 2 && s.prog === 0 && s.k !== 'rescue' && t - s.born > BB.ROTATE_S * 1000) { if (s.k === 'clear') for (const sid of s.sids) { const z = Z.bySid && Z.bySid(sid); if (z) z.bnty = 0; } const old = s.ti; S[i] = freshSlot(s.k, old); ver++; continue; }
      if (s.k === 'rescue' && s.st !== 2 && t - s.born > BB.ROTATE_S * 1000 && svS.mode === 0) { S[i] = freshSlot('rescue', s.ti); resetSurvivor(S[i]); ver++; continue; }
    }
    // rescue: survivor follows the leader along their footsteps
    const R = S.find(s => s.k === 'rescue');
    if (R && R.st !== 2 && svS.mode === 1) {
      const L = P.find(p => p.id === svS.lead); if (!L) { svS.mode = 0; svS.lead = ''; trail = []; ver++; }
      else {
        const last = trail[trail.length - 1]; const jumped = last && Math.hypot(L.x - last[0], L.z - last[1]) > 30;
        if (!jumped && (!last || Math.hypot(L.x - last[0], L.z - last[1]) > .8)) { trail.push([L.x, L.z]); if (trail.length > 240) trail.shift(); }
        const dl = Math.hypot(L.x - svS.x, L.z - svS.z);
        const leadHome = Math.hypot(L.x - BX, L.z - BZ), homeD = Math.hypot(svS.x - BX, svS.z - BZ);
        if (leadHome + .5 < homeD) { for (let n = 0; n < 4; n++) moveSv(BX, BZ, BB.SURV_SPEED * 1.6 * dt); }
        else if (dl > 18) { /* a teleport, not a walk. Hold until their position catches up. */ }
        else {
          while (trail.length && Math.hypot(trail[0][0] - L.x, trail[0][1] - L.z) > dl + 2) trail.shift();
          if (dl > BB.SURV_GAP) {
            let step = BB.SURV_SPEED * (dl > 12 ? 1.5 : 1) * dt, guard = 0;
            if (!trail.length) moveSv(L.x, L.z, step);
            while (step > .01 && trail.length && guard++ < 8) {
              const p = trail[0]; if (Math.hypot(p[0] - L.x, p[1] - L.z) < BB.SURV_GAP) break;
              const d = Math.hypot(p[0] - svS.x, p[1] - svS.z); if (d < .2) { trail.shift(); continue; }
              const m = moveSv(p[0], p[1], Math.min(step, d));
              if (m < .01) { if (trail.length > 1) { trail.shift(); continue; } moveSv(L.x, L.z, step); break; }
              step -= m; if (Math.hypot(p[0] - svS.x, p[1] - svS.z) < .25) trail.shift();
            }
          }
        }
        R.parts.add(L.id); if (R.st === 0) { R.st = 1; ver++; }
        if (Math.hypot(svS.x - BX, svS.z - BZ) < BB.HOME_R) { svS.mode = 2; complete(R, [L.id]); }
      }
    }
    // clear: wake the hot spot when someone is close, keep a few up at a time, count the kills
    const C = S.find(s => s.k === 'clear');
    if (C && C.st !== 2 && Z && Z.spawnAt) { const a = tpl(C).at; const near = P.some(p => Math.hypot(p.x - a[0], p.z - a[1]) < BB.CLEAR_WAKE);
      if ((pollT += dt) > .5) { pollT = 0; const keep = []; for (const sid of C.sids) { const z = Z.bySid(sid); if (!z) continue; if (z.dead) { C.prog++; ver++; continue; } keep.push(sid); } C.sids = keep;
        if (C.prog >= C.need) complete(C);
        else if (near) { if (C.st === 0) { C.st = 1; ver++; } let want = Math.min(BB.CLEAR_ALIVE, C.need - C.prog) - C.sids.length; const spots = spotsAround(col, a[0], a[1], 8, 7, 18, 11 + (C.sp % 9));
          for (let k = 0; k < spots.length && want > 0; k++) { const sp = spots[k]; if (P.some(p => Math.hypot(p.x - sp[0], p.z - sp[1]) < 6)) continue; let z = null; try { z = Z.spawnAt(sp[0], sp[1], { kind: (C.sp % 7 === 6) ? 'runner' : 'walker', chase: true }); } catch (e) { /* spawn */ } if (!z) continue; z.bnty = C.nn; C.sids.push(z.sid); C.sp++; want--; } }
      }
    }
    // participation: anyone near an active objective counts
    if ((partT += dt) > 1) { partT = 0; for (const s of S) { if (s.st !== 1) continue; const pts = s.k === 'rescue' ? [[svS.x, svS.z]] : [tpl(s).at]; for (const p of P) if (pts.some(q => Math.hypot(p.x - q[0], p.z - q[1]) < BB.NEAR)) s.parts.add(p.id); } }
  }
  function onReq(e, from) {
    if (!isHost()) return; hostInit(); const s = S[e.s | 0]; if (!s || s.st === 2 || (e.nn | 0) !== s.nn) return;
    if (e.a === 'cr' && s.k === 'crates') { const i = e.i | 0, bit = 1 << i; if (i < 0 || i >= BB.CRATES_N || (s.mask & bit)) return; s.mask |= bit; s.prog++; s.parts.add(from); if (s.st === 0) s.st = 1; ver++; if (s.prog >= s.need) complete(s, [from]); }
    if (e.a === 'esc' && s.k === 'rescue' && svS.mode === 0) { const p = players().find(q => q.id === from); if (p && Math.hypot(p.x - svS.x, p.z - svS.z) < 6) { svS.mode = 1; svS.lead = from; trail = [[svS.x, svS.z]]; s.parts.add(from); s.st = 1; ver++; } }
  }
  // ---------- sync ----------
  function snap() { hostInit(); const t = now(); return { v: ver, s: S.map(s => [KINDS.indexOf(s.k), s.ti, s.nn, s.st, s.prog, s.need, s.kid, s.st === 2 ? [...s.parts].slice(0, 12) : 0, s.mask, Math.max(0, Math.round(((s.st === 2 ? s.until : s.born + BB.ROTATE_S * 1000) - t) / 1000))]), sv: [Math.round(svS.x * 10) / 10, Math.round(svS.z * 10) / 10, svS.mode, svS.lead] }; }
  function apply(b) {
    if (!b || !Array.isArray(b.s)) return; const t = now();
    for (let i = 0; i < b.s.length; i++) { const [k, ti, nn, st, prog, need, kid, parts, mask, secs] = b.s[i]; const kind = KINDS[k] || 'clear'; let s = S[i]; if (!s || s.nn !== nn) { s = S[i] = { k: kind, ti, nn, st, prog, need, kid: 0, parts: new Set(), born: t, until: 0, mask: 0, sids: [], sp: 0 }; }
      s.ti = ti; s.st = st; s.prog = prog; s.need = need; s.mask = mask | 0; if (st === 2) s.until = t + secs * 1000; else s.born = t - (BB.ROTATE_S - secs) * 1000;
      if (st === 2 && kid && !paid.has(kid)) { s.kid = kid; s.parts = new Set(Array.isArray(parts) ? parts : []); onDone(s); } }
    if (Array.isArray(b.sv)) { const [x, z, mode, lead] = b.sv; if (mode !== svS.mode && mode === 1 && lead === myId()) { try { toast && toast('They are following you. Walk them to the board.', 2.6); } catch (e) { /* toast */ } } svS.tx = x; svS.tz = z; if (!svPlaced || (!blockedSeg(svS.x, svS.z, x, z) && !blockedPt(x, z) && (svS.mode !== mode || Math.hypot(x - svS.x, z - svS.z) > 12))) { svS.x = x; svS.z = z; svPlaced = true; } svS.mode = mode; svS.lead = lead; }
    if (panel.classList.contains('on')) renderPanel();
  }
  // ---------- local per-frame ----------
  function update(dt) {
    if (isHost()) hostTick(dt);
    else if (svS.tx != null) { const dx = svS.tx - svS.x, dz = svS.tz - svS.z, dist = Math.hypot(dx, dz);
      if (dist > 14 && !blockedSeg(svS.x, svS.z, svS.tx, svS.tz) && !blockedPt(svS.tx, svS.tz)) { svS.x = svS.tx; svS.z = svS.tz; }
      else if (dist > .05 && !blockedSeg(svS.x, svS.z, svS.tx, svS.tz)) { const k = Math.min(1, dt * 4), nx = svS.x + dx * k, nz = svS.z + dz * k; if (!blockedPt(nx, nz) && !blockedSeg(svS.x, svS.z, nx, nz)) { svS.x = nx; svS.z = nz; } else moveSv(svS.tx, svS.tz, BB.SURV_SPEED * dt); }
      else if (dist > .05) moveSv(svS.tx, svS.tz, BB.SURV_SPEED * 1.35 * dt); }
    const t = now() / 1000; let bi = 0; const beam = (x, z, m) => { if (bi >= beams.length) return; const b = beams[bi++]; b.visible = true; b.material = m; b.position.set(x, hY(x, z), z); };
    for (const s of S) { if (s.st === 2) continue; const a = tpl(s).at;
      if (s.k === 'clear') beam(a[0], a[1], mB.clear);
      if (s.k === 'rescue') { if (svS.mode === 0) beam(svS.x, svS.z, mB.rescue); else if (svS.mode === 1) beam(BX, BZ, mB.board); } }
    const CR = S.find(s => s.k === 'crates'); const spots = CR && CR.st !== 2 ? crateSpots(CR) : null;
    for (let i = 0; i < crates.length; i++) { const m = crates[i]; const on = !!(spots && !(CR.mask & (1 << i))); m.visible = on; if (on) { const p = spots[i]; m.position.set(p[0], hY(p[0], p[1]) + .4, p[1]); beam(p[0], p[1], mB.crates); } }
    for (; bi < beams.length; bi++) beams[bi].visible = false;
    for (const b of beams) if (b.visible) b.material.opacity = .24 + .1 * Math.sin(t * 3);
    // survivor
    const R = S.find(s => s.k === 'rescue'); const showSv = !!(R && (R.st !== 2 || svS.mode === 2)); sv.visible = showSv;
    if (showSv) { const px = sv.position.x, pz = sv.position.z; sv.position.set(svS.x, hY(svS.x, svS.z), svS.z); const mv = Math.hypot(svS.x - px, svS.z - pz); if (mv > .002) sv.rotation.y = Math.atan2(svS.x - px, svS.z - pz);
      svT += dt * (mv > .01 ? 9 : 2); const sw = mv > .01 ? Math.sin(svT) * .6 : 0; legL.rotation.x = sw; legR.rotation.x = -sw; armL.rotation.x = -sw * .8;
      if (svS.mode === 0) { armR.rotation.z = 2.6 + Math.sin(t * 6) * .35; armR.rotation.x = 0; } else { armR.rotation.z = 0; armR.rotation.x = sw * .8; }
      if (svS.mode === 1 && svS.lead === myId() && (waitToastT -= dt) <= 0 && Math.hypot(me.x - svS.x, me.z - svS.z) > 25) { waitToastT = 6; try { toast && toast('Wait up. They are behind you.', 2); } catch (e) { /* toast */ } } }
    const line = trackLine(); const tipOn = !!(document.getElementById('tevTips') && document.getElementById('tevTips').classList.contains('on')); const cardOn = !!(document.getElementById('tevCard') && document.getElementById('tevCard').classList.contains('on')); const show = !!line && !panel.classList.contains('on') && !tipOn && !cardOn && !(quiet && quiet());
    track.classList.toggle('on', show); if (show) track.textContent = line;
  }
  // ---------- interaction ----------
  function req(e) { if (isHost()) onReq(e, myId()); else send(Object.assign({ t: 'tevB' }, e)); }
  function acts(px, pz) {
    const L = []; if (me.drv || me.dead > 0) return L; const db = Math.hypot(px - BX, pz - BZ);
    if (db < 3.4) L.push({ label: 'Read the Bounty Board', d: db - .5, run: () => openPanel() });
    S.forEach((s, si) => { if (s.st === 2) return;
      if (s.k === 'crates') { const sp = crateSpots(s); for (let i = 0; i < sp.length; i++) { if (s.mask & (1 << i)) continue; const d = Math.hypot(px - sp[i][0], pz - sp[i][1]); if (d < 3.2) L.push({ label: 'Grab crate (' + s.prog + '/' + s.need + ')', d: d - .4, run: () => { req({ a: 'cr', s: si, nn: s.nn, i }); sfx('plank' + (i % 5), .7); try { toast && toast('Got the crate', 1.2); } catch (e) { /* toast */ } } }); } }
      if (s.k === 'rescue' && svS.mode === 0) { const d = Math.hypot(px - svS.x, pz - svS.z); if (d < 3.5) L.push({ label: 'Save survivor', d: d - .5, run: () => { req({ a: 'esc', s: si, nn: s.nn }); try { toast && toast('Stay close. Walk them to the board.', 2.4); } catch (e) { /* toast */ } } }); }
    });
    return L;
  }
  function go(i) { focus = i; panel.classList.remove('on'); const s = S[i]; const msg = s && s.k === 'crates' ? 'Grab the crates. Follow the pill.' : s && s.k === 'rescue' ? 'Save the survivor. Follow the pill.' : 'Clear the infected. Follow the pill.'; try { toast && toast(msg, 2.2); } catch (e) { /* toast */ } }
  function renderPanel() {
    const icon = { rescue: '🧍', clear: '🎯', crates: '📦' }; const t = now();
    const rows = S.map((s, i) => { const tp = tpl(s), r = rewardOf(s.k); const done = s.st === 2; const pr = s.k === 'rescue' ? (done ? 'Rescued' : svS.mode === 1 ? 'Walking home' : 'Waiting · ' + tp.near) : (done ? 'Done' : s.prog + '/' + s.need);
      return '<div class="m' + (done ? ' done' : '') + '"><i>' + icon[s.k] + '</i><div class="tx"><b>' + esc(missionName(s.k, tp)) + '</b><small>' + esc(pr) + (done ? ' · new in ' + Math.max(0, Math.ceil((s.until - t) / 1000)) + 's' : '') + ' · $' + r.cash + '</small></div>' + (done ? '' : '<button type="button" class="go" data-i="' + i + '">GO</button>') + '</div>'; }).join('');
    panel.innerHTML = '<h3>BOUNTY BOARD</h3>' + (rows || '<div class="m"><div class="tx"><b>Waiting for the town…</b></div></div>') + '<button type="button" class="bbx">CLOSE</button>';
    panel.querySelectorAll('button.go').forEach(b => { b.onclick = () => go(+b.dataset.i); });
    const x = panel.querySelector('button.bbx'); if (x) x.onclick = () => panel.classList.remove('on');
  }
  function openPanel() { if (tip && tip('bounty')) return; renderPanel(); panel.classList.add('on'); sfx('ui_confirm', .5); }
  function distOf(s) {
    if (!s || s.st === 2) return null;
    if (s.k === 'crates') { const sp = crateSpots(s); let best = 1e9, any = false; for (let i = 0; i < sp.length; i++) { if (s.mask & (1 << i)) continue; any = true; best = Math.min(best, Math.hypot(me.x - sp[i][0], me.z - sp[i][1])); } return any ? best : null; }
    if (s.k === 'rescue') { if (svS.mode === 2) return null; return svS.mode === 1 ? Math.hypot(me.x - BX, me.z - BZ) : Math.hypot(me.x - svS.x, me.z - svS.z); }
    const a = tpl(s).at; return Math.hypot(me.x - a[0], me.z - a[1]);
  }
  function trackLine() {
    let s = focus >= 0 && S[focus] && S[focus].st !== 2 ? S[focus] : null;
    if (!s) { let bd = 1e9; for (const q of S) { const d = distOf(q); if (d == null || d >= bd) continue; bd = d; s = q; } }
    const d = s && distOf(s); if (d == null) return '';
    const ft = Math.max(0, Math.round(d * 3.28084));
    if (s.k === 'crates') return 'Next crate ' + (s.prog | 0) + '/' + s.need + ' · ' + ft + ' ft';
    if (s.k === 'rescue') return (svS.mode === 1 ? 'Walk home' : 'Save survivor') + ' · ' + ft + ' ft';
    return 'Clear ' + (s.prog | 0) + '/' + s.need + ' · ' + ft + ' ft';
  }
  track.onclick = () => openPanel();
  // ---------- minimap ----------
  function mini(g, X, Z2, R0, rot = 0) {
    const lim = (R0 || 44) - 7; const pin = (wx, wz, draw) => { let x = X(wx), y = Z2(wz); const d = Math.hypot(x, y); const rim = d > lim; if (rim) { x *= lim / d; y *= lim / d; } g.save(); g.translate(x, y); g.rotate(-rot); draw(rim); g.restore(); };
    pin(BX, BZ, () => { g.fillStyle = '#7a5530'; g.strokeStyle = '#ffd890'; g.lineWidth = 1.4; g.fillRect(-4.5, -5, 9, 10); g.strokeRect(-4.5, -5, 9, 10); g.fillStyle = '#efe3c6'; g.fillRect(-3, -3, 6, 2); g.fillRect(-3, 1, 6, 2); });
    for (const s of S) { if (s.st === 2) continue; const a = tpl(s).at;
      if (s.k === 'clear') pin(a[0], a[1], () => { g.strokeStyle = '#ff4a3a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.moveTo(0, -7); g.lineTo(0, 7); g.stroke(); });
      if (s.k === 'rescue' && svS.mode !== 2) pin(svS.x, svS.z, () => { g.fillStyle = '#2bd04a'; g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, 5.5, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(-1, -3.5, 2, 7); g.fillRect(-3.5, -1, 7, 2); });
      if (s.k === 'crates') { const sp = crateSpots(s); sp.forEach((p, i) => { if (s.mask & (1 << i)) return; pin(p[0], p[1], () => { g.fillStyle = '#ffd84a'; g.strokeStyle = '#4a3218'; g.lineWidth = 1.2; g.fillRect(-3.5, -3.5, 7, 7); g.strokeRect(-3.5, -3.5, 7, 7); }); }); } }
  }
  function dispose() {
    try { panel.remove(); track.remove(); style.remove(); } catch (e) { /* dom */ }
    try { if (isHost()) for (const s of S) for (const sid of (s.sids || [])) { const z = Z && Z.bySid && Z.bySid(sid); if (z) z.bnty = 0; } } catch (e) { /* z */ }
    try { scene && scene.remove(root); } catch (e) { /* gone */ }
    for (const x of gl) { try { x.dispose(); } catch (e) { /* gl */ } } gl.length = 0;
  }
  if (dbg) console.log('[bounty] board at', BX, BZ);
  return { update, acts, mini, snap, apply, onReq, dispose, renderPanel, openPanel, panelOn: () => panel.classList.contains('on'), fast: () => svS.mode === 1 || S.some(s => s.st === 1) || now() < rush, board: [BX, BZ], slots: S, survivor: () => svS, crateSpots,
    debug: { complete: (i) => { if (isHost() && S[i] && S[i].st !== 2) { S[i].parts.add(myId()); complete(S[i], [myId()]); return true; } return false; }, tpl, setSurvivor: (x, z) => { svS.x = x; svS.z = z; trail = [[x, z]]; } } };
}
