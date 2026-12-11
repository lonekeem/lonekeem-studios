// AQG-105 PvP in online free roam. Lone Keem Studios — original code, original cartoon loot box (no logos).
// Rules: players can hurt each other only in online free roam (not story missions, not solo, not co-op missions). Players in the SAME clan never hurt each other.
// A player taken down by another player drops a loot box with what they CARRY (found items, found guns, ammo, grenades, meds, food, materials). Banked cash and guns
// they bought (save.owned) are never dropped and a PvP death does not cost cash: cash is the shared Story / Survival wallet. The box lasts 5 minutes.
// Boxes are host-authoritative: a taker asks the host (the player with the lowest id in the room) for an item, the host decrements its copy and broadcasts the grant + what is left,
// so two players can never both take the same item. Damage is sent as one small event per target at most every 200 ms (no extra stream traffic).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ITEMS } from './loot.js';
import { CFG } from './map.js';

export const PVP = { HIT_WINDOW: 6000, BOX_TTL: 300, PROT: 3, FLUSH: .2, CLAIM_TIMEOUT: 3000, REACH: 2.1, CAR_MUL: .6, CAR_HW: .97, CAR_H: 1.62, CAR_MELEE_V: 2.5 };
// AQG-106 bounties, AQG-129 Most Wanted: a 2+ player-takedown streak outside Keem Family Farm (reset by ANY death of yours) makes you MOST WANTED with an escalating
// cash bounty (2 = $250, 3 = $450, 4 = $700, 5+ = $1,000 cap). Whoever takes you down (never yourself, never a clanmate, never inside the Safe Haven) collects it into the shared wallet.
export const BOUNTY = { MIN: 2, TABLE: [0, 0, 250, 450, 700, 1000], CAP: 1000, SAME_VICTIM_MS: 120000, PAY_COOLDOWN_MS: 600000, FEED_MS: 6500, FEED_MAX: 3 };
/** Bounty cash on a player with a streak of ks (0 below the 2-kill Most Wanted line): $250 / $450 / $700, then $1,000 from 5 kills up. */
export function bountyValue(ks) { ks = Math.floor(+ks || 0); if (!(ks >= BOUNTY.MIN)) return 0; return Math.min(BOUNTY.CAP, BOUNTY.TABLE[Math.min(ks, BOUNTY.TABLE.length - 1)] || BOUNTY.CAP); }
const money = n => '$' + Math.round(n).toLocaleString('en-US');
/** same clan = both have a clan id and the ids match */
export function sameClan(a, b) { return !!(a && b && a.id != null && b.id != null && String(a.id) === String(b.id)); }
/** What a PvP death drops: every carried item except cash and guns / melee the player bought (save.owned). */
export function dropList(items, owned) {
  const own = new Set((owned || []).filter(Boolean)); const out = [];
  for (const [id, n] of Object.entries(items || {})) { if (!(n > 0) || id === 'cash' || !ITEMS[id]) continue; const I = ITEMS[id]; if ((I.gun || I.melee) && own.has(id)) continue; out.push({ id, n: n | 0 }); }
  return out.sort((a, b) => a.id < b.id ? -1 : 1);
}
// ray vs a standing player: body capsule + head sphere, measured from the avatar root (feet)
const _w = new THREE.Vector3();
function rayCapsule(ray, bx, by, bz, y0, y1, r) {
  const O = ray.origin, D = ray.direction; _w.set(O.x - bx, O.y - (by + y0), O.z - bz); const L = y1 - y0;
  const b = D.y, d = D.dot(_w), e = _w.y, den = 1 - b * b; let s = den > 1e-6 ? (e - b * d) / den : e; s = Math.max(0, Math.min(L, s)); const t = Math.max(0, s * b - d);
  const px = O.x + D.x * t - bx, py = O.y + D.y * t - (by + y0 + s), pz = O.z + D.z * t - bz; const dist = Math.hypot(px, py, pz); if (dist > r) return null;
  return Math.max(0, t - Math.sqrt(Math.max(0, r * r - dist * dist)));
}
function raySphere(ray, cx, cy, cz, r) { const O = ray.origin, D = ray.direction; const ox = O.x - cx, oy = O.y - cy, oz = O.z - cz; const b = ox * D.x + oy * D.y + oz * D.z, c = ox * ox + oy * oy + oz * oz - r * r; const h = b * b - c; if (h < 0) return null; const t = -b - Math.sqrt(h); return t >= 0 ? t : null; }


const FEED_CSS = `#pvpFeed{position:fixed;right:max(8px,env(safe-area-inset-right));top:108px;z-index:9;width:min(150px,28vw);display:flex;flex-direction:column;align-items:flex-end;gap:2px;pointer-events:none;font:600 10px/1.2 system-ui,sans-serif}
body:not(.mptown) #pvpFeed{display:none}
#pvpFeed .pf{max-width:100%;box-sizing:border-box;padding:2px 7px;border-radius:9px;background:rgba(8,12,18,.72);color:#e8eef2;text-shadow:0 1px 2px #000;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;transition:opacity .5s;border:1px solid rgba(255,255,255,.14)}
#pvpFeed .pf b{color:#ffd76a;font-weight:700}#pvpFeed .pf.me{border-color:#6ee0d6}#pvpFeed .pf.bty{border-color:#ff5a4a;background:rgba(70,10,10,.78)}#pvpFeed .pf i{font-style:normal;color:#ff8a7a;font-weight:800;margin-right:4px}#pvpFeed .pf.out{opacity:0}
#mwPill{position:fixed;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 42px);transform:translateX(-50%);z-index:9;pointer-events:none;display:none;align-items:center;gap:5px;max-width:min(260px,40vw);box-sizing:border-box;padding:2px 10px 2px 6px;border-radius:11px;background:linear-gradient(180deg,rgba(150,18,18,.9),rgba(84,8,8,.9));border:1.5px solid #ffd24a;color:#fff3c4;font:800 10px/1.25 system-ui,sans-serif;letter-spacing:.3px;text-shadow:0 1px 2px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 0 8px rgba(255,60,40,.45)}
#mwPill.on{display:flex}#mwPill .ic{color:#ffd24a;font-size:11px}#mwPill b{color:#ffd24a}#mwPill.me{animation:mwPulse 1.2s ease-in-out infinite}
@keyframes mwPulse{50%{box-shadow:0 0 14px rgba(255,60,40,.9)}}
body:not(.mptown) #mwPill,body.cine #mwPill{display:none!important}`;

let BOXGEO = null;
function boxMesh(name) {
  if (!BOXGEO) BOXGEO = { body: new RoundedBoxGeometry(.9, .5, .58, 3, .1), lid: new RoundedBoxGeometry(.94, .14, .62, 3, .06), strap: new RoundedBoxGeometry(.1, .52, .62, 2, .04), latch: new RoundedBoxGeometry(.16, .14, .06, 2, .03), ring: new THREE.RingGeometry(.62, .8, 40).rotateX(-Math.PI / 2) };
  const g = new THREE.Group(); g.name = 'pvpBox';
  const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .55, metalness: .05 }, o));
  const body = new THREE.Mesh(BOXGEO.body, M('#3fa7a0')); body.position.y = .27; body.castShadow = true; g.add(body);
  for (const sx of [-.27, .27]) { const s = new THREE.Mesh(BOXGEO.strap, M('#f2b43a')); s.position.set(sx, .28, 0); g.add(s); }
  const lid = new THREE.Group(); lid.position.set(0, .52, -.3); g.add(lid); const lm = new THREE.Mesh(BOXGEO.lid, M('#2f8a84')); lm.position.set(0, .05, .3); lm.castShadow = true; lid.add(lm);
  const latch = new THREE.Mesh(BOXGEO.latch, M('#ffd76a', { metalness: .3 })); latch.position.set(0, .46, .3); g.add(latch);
  const ring = new THREE.Mesh(BOXGEO.ring, new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: .55, depthWrite: false })); ring.position.y = .03; g.add(ring);
  // floating label (canvas text, no logos)
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = 'rgba(16,20,26,.78)'; const rr = 18; x.beginPath(); x.moveTo(rr, 4); x.arcTo(252, 4, 252, 60, rr); x.arcTo(252, 60, 4, 60, rr); x.arcTo(4, 60, 4, 4, rr); x.arcTo(4, 4, 252, 4, rr); x.fill();
  x.fillStyle = '#ffd76a'; x.font = '600 26px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const t = (String(name || 'Survivor').slice(0, 14)) + "'s loot"; x.fillText(t, 128, 33, 236);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); sp.scale.set(1.3, .325, 1); sp.position.y = 1.25; sp.renderOrder = 5; g.add(sp);
  g.userData = { lid, ring, sp };
  return g;
}

/**
 * ctx: { scene, net, me, bag, toast, aud, col, Z(), remotes, enabled(), myName(), owned(), syncBag(), payCash(n), hurt(d), panelBox(), refreshPanel(), deadEl, storyBusy(), heightAt(x,z) }
 */
export function attachPvp(ctx) {
  const { scene, net } = ctx; const boxes = new Map(); const pend = new Map(); let flushT = 0; let lastHit = null; let wantSpawn = null; let deathAt = null; let seq = 0; let ffT = 0; const known = new Set();
  // ---- AQG-106 kill feed + bounties ----
  let bkT = 0; let streak = 0; const lastKilled = new Map(), paidFrom = new Map(), seenBk = new Map(), bkPrev = new Map(), marks = new Map(); let feedEl = null, pillEl = null, pillTxt = '';
  const stats = { sent: 0, recv: 0, blockedClan: 0, granted: 0, denied: 0, kills: 0, deaths: 0 };
  const myClan = () => (net.me && net.me.clan) || null;
  const inHaven = (x, z) => { try { return !!(ctx.safeAt && ctx.safeAt(x, z)); } catch (e) { return false; } }; // AQG-129: Keem Family Farm (Safe Haven) never counts
  // box host = the lowest player id in the room (every client agrees on it without extra messages; it moves on when that player leaves)
  const isHost = () => { for (const id of net.peers.keys()) if (String(id) < String(net.id)) return false; return true; };
  const peerOf = id => net.peers.get(id) || null;
  const on = () => { try { return !!ctx.enabled(); } catch (e) { return false; } };
  const friendly = id => { const p = peerOf(id); return !!(p && sameClan(myClan(), p.clan)); };
  const nameOf = id => { const p = peerOf(id); return (p && p.name) || 'Someone'; };
  // ---------- kill feed (top right, everyone in the online free-roam room) ----------
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function feedBox() { if (feedEl || typeof document === 'undefined') return feedEl; feedEl = document.createElement('div'); feedEl.id = 'pvpFeed'; document.body.appendChild(feedEl);
    if (!document.getElementById('pvpFeedCss')) { const st = document.createElement('style'); st.id = 'pvpFeedCss'; st.textContent = FEED_CSS; document.head.appendChild(st); } return feedEl; }
  /** one line: { a: killer name, b: victim name, me: involves me, bty: bounty cash text, html: free text } */
  function feedAdd(L) { const box = feedBox(); if (!box) return; const d = document.createElement('div'); d.className = 'pf' + (L.me ? ' me' : '') + (L.bounty ? ' bty' : '');
    d.innerHTML = L.html ? L.html : (L.bounty ? '<i>★</i>' : '') + '<b>' + esc(L.a) + '</b> took out <b>' + esc(L.b) + '</b>'; box.appendChild(d);
    while (box.children.length > BOUNTY.FEED_MAX) box.removeChild(box.firstChild); setTimeout(() => { d.classList.add('out'); setTimeout(() => { try { d.remove(); } catch (e) { /* gone */ } }, 500); }, BOUNTY.FEED_MS); }
  const myNm = () => { try { return ctx.myName() || 'You'; } catch (e) { return 'You'; } };
  /** the streak number other players see on me: only from 3 up (undefined = no bounty, adds nothing to the state message) */
  const myBk = () => (streak >= BOUNTY.MIN ? streak : undefined);
  function noteStreak() { const v = bountyValue(streak); if (streak === BOUNTY.MIN) { ctx.toast("You're MOST WANTED! " + money(v) + ' on your head. Stay alive!', 3.5); feedAdd({ html: '<i>MOST WANTED</i><b>' + esc(myNm()) + '</b> ' + money(v), me: 1, bounty: 1 }); } else if (streak > BOUNTY.MIN) { ctx.toast('Streak ' + streak + ' · your bounty is now ' + money(v), 2.4); feedAdd({ html: '<i>MOST WANTED</i><b>' + esc(myNm()) + '</b> ' + money(v), me: 1, bounty: 1 }); } }
  // crisp overhead MOST WANTED badge: gold crown over a red plate with a gold rim, drawn at 2x and mip-mapped so it stays sharp on phones
  function bountyLabel(n) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 176; const x = cv.getContext('2d'); const v = money(bountyValue(n));
    const rr = (x0, y0, w, h, r) => { x.beginPath(); x.moveTo(x0 + r, y0); x.arcTo(x0 + w, y0, x0 + w, y0 + h, r); x.arcTo(x0 + w, y0 + h, x0, y0 + h, r); x.arcTo(x0, y0 + h, x0, y0, r); x.arcTo(x0, y0, x0 + w, y0, r); x.closePath(); };
    // crown
    x.save(); x.translate(256, 0); x.beginPath(); x.moveTo(-46, 62); x.lineTo(-52, 18); x.lineTo(-24, 40); x.lineTo(0, 8); x.lineTo(24, 40); x.lineTo(52, 18); x.lineTo(46, 62); x.closePath();
    const cg = x.createLinearGradient(0, 8, 0, 62); cg.addColorStop(0, '#fff1a6'); cg.addColorStop(.55, '#ffcf3a'); cg.addColorStop(1, '#c98a10'); x.fillStyle = cg; x.lineJoin = 'round'; x.lineWidth = 5; x.strokeStyle = '#4a1a00'; x.stroke(); x.fill();
    x.fillStyle = '#e8261c'; for (const [cx, cy] of [[-52, 18], [0, 8], [52, 18]]) { x.beginPath(); x.arc(cx, cy, 6.5, 0, 7); x.fill(); x.stroke(); } x.fillStyle = '#b5121b'; x.beginPath(); x.arc(0, 47, 7, 0, 7); x.fill(); x.restore();
    // plate
    rr(10, 66, 492, 100, 30); const pg = x.createLinearGradient(0, 66, 0, 166); pg.addColorStop(0, '#d8231c'); pg.addColorStop(1, '#6e0909'); x.fillStyle = pg; x.fill(); x.lineWidth = 7; x.strokeStyle = '#ffd24a'; x.stroke(); rr(19, 75, 474, 82, 23); x.lineWidth = 2; x.strokeStyle = 'rgba(255,240,180,.55)'; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.font = '900 40px system-ui,sans-serif'; const t1 = 'MOST WANTED', t2 = ' ' + v; const w1 = x.measureText(t1).width; x.font = '900 46px system-ui,sans-serif'; const w2 = x.measureText(t2).width; const sc = Math.min(1, 452 / (w1 + w2)); const x0 = 256 - (w1 + w2) * sc / 2;
    x.save(); x.translate(x0, 118); x.scale(sc, sc); x.textAlign = 'left'; x.lineWidth = 7; x.strokeStyle = '#3a0000'; x.font = '900 40px system-ui,sans-serif'; x.strokeText(t1, 0, 0); x.fillStyle = '#fff4d0'; x.fillText(t1, 0, 0); x.font = '900 46px system-ui,sans-serif'; x.strokeText(t2, w1, 0); x.fillStyle = '#ffd24a'; x.fillText(t2, w1, 0); x.restore();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })); sp.scale.set(1.5, 1.5 * 176 / 512, 1); sp.position.y = 2.62; sp.renderOrder = 9; sp.name = 'mostWanted'; sp.userData.mw = bountyValue(n); return sp; }
  // compact HUD pill while a bounty is live in the room (me = I am the target)
  function pill() { if (pillEl || typeof document === 'undefined') return pillEl; feedBox(); pillEl = document.createElement('div'); pillEl.id = 'mwPill'; document.body.appendChild(pillEl); return pillEl; }
  function pillTick() { const el = pill(); if (!el) return; let txt = '', me = false;
    if (streak >= BOUNTY.MIN) { me = true; txt = '<span class="ic">♛</span>YOU ARE MOST WANTED · <b>' + money(bountyValue(streak)) + '</b>'; }
    else { let best = null; for (const id of marks.keys()) { const p = net.peers.get(id); const bk = p && p.s ? p.s.bk | 0 : 0; const r = ctx.remotes.get(id); const d = r ? Math.hypot(r.x - ctx.me.x, r.z - ctx.me.z) : 0; if (!best || bk > best.bk || (bk === best.bk && d < best.d)) best = { id, bk, d }; }
      if (best) txt = '<span class="ic">♛</span>MOST WANTED: ' + esc(String(nameOf(best.id)).slice(0, 14)) + ' · <b>' + money(bountyValue(best.bk)) + '</b> · ' + Math.round(best.d) + 'm'; }
    if (txt !== pillTxt) { pillTxt = txt; el.innerHTML = txt; } el.classList.toggle('on', !!txt && on()); el.classList.toggle('me', me); }
  function dropMark(id) { const m = marks.get(id); if (!m) return; marks.delete(id); try { if (m.sp.parent) m.sp.parent.remove(m.sp); if (m.sp.material.map) m.sp.material.map.dispose(); m.sp.material.dispose(); } catch (e) { /* gl */ } }
  function bountyTick() { const now = performance.now(); const live = new Set();
    for (const [id, p] of net.peers) { const bk = p && p.s && p.s.bk | 0; if (bk >= BOUNTY.MIN) { live.add(id); seenBk.set(id, { n: bk, t: now }); }
      const was = bkPrev.get(id) | 0; if (bk >= BOUNTY.MIN && bk > was && bountyValue(bk) !== bountyValue(was)) { const nm = esc(String(nameOf(id)).slice(0, 18)); const v = money(bountyValue(bk)); feedAdd({ html: '<i>MOST WANTED</i><b>' + nm + '</b> ' + v, bounty: 1 });
        if (!friendly(id)) ctx.toast(was < BOUNTY.MIN ? String(nameOf(id)).slice(0, 18) + ' is MOST WANTED! ' + v + ' bounty · hunt them down' : String(nameOf(id)).slice(0, 18) + "'s bounty climbed to " + v, 3); else ctx.toast('Your clanmate ' + String(nameOf(id)).slice(0, 18) + ' is MOST WANTED (' + v + ') · protect them', 3); }
      bkPrev.set(id, bk); }
    for (const id of [...bkPrev.keys()]) if (!net.peers.has(id)) bkPrev.delete(id);
    for (const id of live) { const r = ctx.remotes.get(id); const bk = net.peers.get(id).s.bk | 0; let m = marks.get(id);
      if (!r || !r.av || !r.av.root) { dropMark(id); continue; }
      if (m && (m.n !== bk || m.sp.parent !== r.av.root)) { dropMark(id); m = null; } if (!m) { m = { n: bk, sp: bountyLabel(bk) }; r.av.root.add(m.sp); marks.set(id, m); } m.sp.visible = !!r.av.root.visible && !((net.peers.get(id).s.f | 0) & 64); }
    for (const id of [...marks.keys()]) if (!live.has(id)) dropMark(id); pillTick(); }
  /** minimap overlay (called inside the rotated minimap frame; X/Z2 = world -> minimap pixels, R = circle radius). Bounty players pulse red, clamped to the rim when off the map. */
  function mini(g, X, Z2, R) { if (!marks.size) return; const t = performance.now() / 1000; const lim = (R || 44) - 6;
    for (const id of marks.keys()) { const r = ctx.remotes.get(id); if (!r) continue; const p = net.peers.get(id); if (p && p.s && ((p.s.f | 0) & 64)) continue; let x = X(r.x), y = Z2(r.z); const d = Math.hypot(x, y); const rim = d > lim; if (rim) { x *= lim / d; y *= lim / d; }
      const k = .5 + .5 * Math.sin(t * 6); g.save(); g.globalAlpha = .25 + .45 * (1 - k); g.strokeStyle = '#ff2a2a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5 + k * 6, 0, 7); g.stroke(); g.globalAlpha = 1; // expanding pulse ring
      g.fillStyle = rim ? '#ffd24a' : '#ff2a2a'; g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 4.2, 0, 7); g.fill(); g.stroke(); // target dot
      g.strokeStyle = '#ffd24a'; g.lineWidth = 1.4; g.beginPath(); for (const [a, b2] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { g.moveTo(x + a * 5.5, y + b2 * 5.5); g.lineTo(x + a * 8, y + b2 * 8); } g.stroke(); g.restore(); } } // crosshair ticks
  // ---------- shooter side ----------
  /** can I damage this remote right now? (null when PvP is off; 'clan' for a clanmate) */
  function stance(r) { if (!on() || !r || !r.av || !r.av.root || !r.av.root.visible) return null; const p = peerOf(r.id); if (!p) return null; const s = p.s || {}; if (((s.f | 0) & 64) && !((s.f | 0) & 256)) return null; /* AQG-117: a DOWNED foe (bit 256) can still be finished off */ if (s.rest) return null; /* AQG-106: players in cars CAN be hit (cover rules in rayHit / melee) */ if (sameClan(myClan(), p.clan)) return 'clan'; if ((s.f | 0) & 128) return 'prot'; return 'foe'; }
  /* AQG-125 target lock (removed in AQG-151): only a plain hostile (stance 'foe') that is standing and OUTSIDE the Keem Family Farm Safe Haven can be locked onto. Clanmates, downed players,
     spawn-protected players, resting players and anyone inside the fence are never locked (the shot / swing itself is unchanged). */
  function lockable(r) { if (stance(r) !== 'foe') return false; const p = peerOf(r.id); const s = (p && p.s) || {}; if ((s.f | 0) & 256) return false; try { const z = ctx.Z && ctx.Z(); if (z && z.inSafe && z.inSafe(r.x, r.z)) return false; } catch (e) { /* farm */ } return true; }
  // AQG-106: a player driving / riding in a car is covered by the car body. The car is hit as an oriented box; the bullet then goes to the occupant nearest the hit
  // (head = through the window line). Body-panel hits do less damage (PVP.CAR_MUL), window / head hits full. Walls still stop the bullet (walls are tested ignoring that car).
  const _bb = new THREE.Box3(); const _o = new THREE.Vector3(), _d = new THREE.Vector3();
  function carOf(r) { return (r && r.car && r.car.g && r.car.g.visible !== false) ? r.car : null; }
  function rayBox(ray, k) { // slab test in the car's local frame (x side, y up, z forward); returns entry t or null
    const s = Math.sin(k.ry), c = Math.cos(k.ry), ox = ray.origin.x - k.x, oz = ray.origin.z - k.z, dx = ray.direction.x, dz = ray.direction.z;
    const o = [ox * c - oz * s, ray.origin.y - (k.y || 0), ox * s + oz * c], d = [dx * c - dz * s, ray.direction.y, dx * s + dz * c]; const half = [PVP.CAR_HW, 0, (k.L || 4.5) / 2 + .05], lo = [-half[0], 0, -half[2]], hi = [half[0], k.roofY != null ? k.roofY : PVP.CAR_H, half[2]];
    let t0 = 0, t1 = 1e9; for (let a = 0; a < 3; a++) { if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return null; continue; } let u = (lo[a] - o[a]) / d[a], v = (hi[a] - o[a]) / d[a]; if (u > v) { const q = u; u = v; v = q; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return null; } return t0; }
  function seatedPts(r) { // world points for the occupant: head centre and chest centre
    const P = r.av.root; let top = null; try { P.updateMatrixWorld(true); _bb.setFromObject(P); if (isFinite(_bb.max.y) && _bb.max.y - _bb.min.y > .3) top = _bb.max.y; } catch (e) { /* box */ }
    const y0 = r.y || 0; const hy = top != null ? top - .18 : y0 + 1.0; return { hx: r.x, hy: Math.max(hy, y0 + .5), hz: r.z, cy: y0 + Math.max(.35, (hy - y0) * .45) }; }
  function rayHit(ray, maxT, range) { let best = null; const byCar = new Map();
    for (const r of ctx.remotes.values()) { const st = stance(r); if (!st) continue; const car = carOf(r);
      if (car && (r.drv || r.ride)) { if (ctx.myCar && ctx.myCar() === car) continue; let g = byCar.get(car); if (!g) byCar.set(car, g = { car, occ: [] }); g.occ.push({ r, st }); continue; }
      const P = r.av.root.position; if (Math.abs(P.x - ray.origin.x) > maxT + 2 || Math.abs(P.z - ray.origin.z) > maxT + 2) continue;
      const th = raySphere(ray, P.x, P.y + 1.62, P.z, .21); const tb = rayCapsule(ray, P.x, P.y, P.z, .25, 1.38, .42); let t = null, head = false; if (th != null && (tb == null || th <= tb + .25)) { t = th; head = true; } else if (tb != null) t = tb;
      if (t != null && t < maxT && (!best || t < best.t)) best = { r, t, head, st, mul: 1 }; }
    for (const g of byCar.values()) { const k = g.car; if (Math.abs(k.x - ray.origin.x) > maxT + 4 || Math.abs(k.z - ray.origin.z) > maxT + 4) continue; let tc = rayBox(ray, k); for (const q of g.occ) { const pt = seatedPts(q.r); const th0 = raySphere(ray, pt.hx, pt.hy, pt.hz, .3); if (th0 != null && (tc == null || th0 < tc)) tc = th0; } /* a head poking above the roof line still counts */ if (tc == null || tc > (range || maxT) + .5) continue;
      if (tc > maxT + .9 || (best && tc > best.t)) continue; // something nearer (zombie / wall that is not this car) is in the way
      let free = true; try { if (ctx.wallDist) free = ctx.wallDist(ray, Math.max(.3, tc - .05), k) >= tc - .35; } catch (e) { /* wall */ } if (!free) continue;
      let pick = null, bd2 = 1e9, headHit = false; const at = ray.at(tc, _o);
      for (const q of g.occ) { const pts = seatedPts(q.r); _d.set(pts.hx, pts.hy, pts.hz); const th = raySphere(ray, pts.hx, pts.hy, pts.hz, .3); const dd = Math.min(_d.distanceTo(at), Math.hypot(pts.hx - at.x, pts.cy - at.y, pts.hz - at.z)); if (dd < bd2) { bd2 = dd; pick = q; headHit = th != null; } }
      if (pick && (!best || tc < best.t)) best = { r: pick.r, t: tc, head: headHit, st: pick.st, mul: headHit ? 1 : PVP.CAR_MUL, car: k }; }
    return best; }
  function hit(r, dmg, kind) { const st = stance(r); if (st === 'clan') { stats.blockedClan++; const n = performance.now(); if (n - ffT > 2500) { ffT = n; ctx.toast('Clanmate — no friendly fire', 1.2); } return false; } if (st !== 'foe') return false; pend.set(r.id, (pend.get(r.id) || 0) + dmg); return true; }
  let meleeHit = []; // v1.9.196: who the last melee swing struck (the attacker's screen shows blood + a flinch on them)
  function melee(cx, cz, rad, dmg) { let n = 0; meleeHit = []; for (const r of ctx.remotes.values()) { const st = stance(r); if (!st) continue; const car = carOf(r); const P = r.av.root.position;
      if (car && (r.drv || r.ride)) { if (ctx.myCar && ctx.myCar() === car) continue; if (Math.abs(car.v || 0) > PVP.CAR_MELEE_V) continue; /* only at a stopped / crawling car: reach in through the window */ if (Math.hypot(r.x - cx, r.z - cz) > rad + .35 + PVP.CAR_HW) continue; if (hit(r, dmg * PVP.CAR_MUL, 'melee')) { n++; meleeHit.push(r); } continue; }
      if (Math.hypot(P.x - cx, P.z - cz) > rad + .35) continue; if (hit(r, dmg, 'melee')) { n++; meleeHit.push(r); } } return n; }
  function flush() { for (const [id, d] of pend) { if (d > 0) { net.evt({ t: 'pvph', to: id, d: Math.min(400, Math.round(d)) }); stats.sent++; } } pend.clear(); }
  // ---------- victim side ----------
  /** a grenade / launcher blast from another player: false = ignore (clanmate), true = take the damage */
  function boomFrom(from) { if (!from) return true; if (friendly(from)) { stats.blockedClan++; return false; } if (on() && peerOf(from)) lastHit = { by: from, name: nameOf(from), t: performance.now() }; return true; }
  function onHit(e, from) { if (e.to !== net.id) return; stats.recv++; if (!on() || !peerOf(from)) return; if (friendly(from)) { stats.blockedClan++; return; } if (ctx.storyBusy && ctx.storyBusy()) return; const me = ctx.me; if (me.dead > 0) { /* AQG-117: downed (waiting for a clanmate): any enemy hit finishes us */ if (ctx.downed && ctx.downed() && (+e.d || 0) > 0) { lastHit = { by: from, name: nameOf(from), t: performance.now() }; ctx.finishDown({ by: from, name: nameOf(from) }); } return; }
    const d = Math.max(0, Math.min(400, +e.d || 0)); if (!d) return; lastHit = { by: from, name: nameOf(from), t: performance.now() }; try { ctx.carHurt && ctx.carHurt(d); } catch (e) { /* car */ } ctx.hurt(d); }
  /** called from die(): true when another player took us down (drops the loot box, no cash loss, random far respawn) */
  function onDie() {
    const me = ctx.me; const ks = streak; streak = 0; // any death ends your streak (and your bounty)
    if (!on() || !lastHit || performance.now() - lastHit.t > PVP.HIT_WINDOW) { lastHit = null; return false; }
    const by = lastHit.by, byName = lastHit.name; lastHit = null; stats.deaths++; feedAdd({ a: byName, b: 'you', me: 1, bounty: ks >= BOUNTY.MIN });
    if (ks >= BOUNTY.MIN) feedAdd({ html: '<i>CLAIMED</i><b>' + esc(byName) + '</b> took your ' + money(bountyValue(ks)) + ' bounty', me: 1, bounty: 1 });
    const bag = ctx.bag; const items = dropList(bag.items, ctx.owned()); for (const it of items) bag.remove(it.id, it.n);
    if (bag.pref && bag.pref !== 'fists' && !bag.count(bag.pref)) bag.pref = 'fists'; try { ctx.syncBag(); } catch (e) { /* save */ }
    const id = 'pb-' + net.id + '-' + (++seq); const x = +me.x.toFixed(2), z = +me.z.toFixed(2), y = +(me.y || 0).toFixed(2);
    const m = { t: 'pvpbox', id, x, y, z, items, by, vn: ctx.myName(), ttl: PVP.BOX_TTL, ks: ks >= BOUNTY.MIN ? Math.min(60, ks) : undefined }; if (items.length) addBox(m, ctx.net.id); net.evt(m);
    deathAt = { x, z }; wantSpawn = { by };
    try { const h = ctx.deadEl && ctx.deadEl.firstChild; if (h) { h.dataset.was = h.dataset.was || h.textContent; h.textContent = 'Taken down by ' + byName; const sub = ctx.deadEl.children[2]; if (sub) { sub.dataset.was = sub.dataset.was || sub.textContent; sub.textContent = 'Your loot dropped in a box · respawning somewhere new…'; } } } catch (e) { /* overlay */ }
    return true;
  }
  /** after a PvP death: a random road spot far from zombies, other players and where we fell (null otherwise) */
  function takeRespawn() {
    try { const h = ctx.deadEl && ctx.deadEl.firstChild; if (h && h.dataset.was) { h.textContent = h.dataset.was; delete h.dataset.was; } const sub = ctx.deadEl && ctx.deadEl.children[2]; if (sub && sub.dataset.was) { sub.textContent = sub.dataset.was; delete sub.dataset.was; } } catch (e) { /* overlay */ }
    if (!wantSpawn) return null; wantSpawn = null; const cand = []; const XR = CFG.XR || [], ZR = CFG.ZR || [];
    for (const x of XR) for (const z of ZR) cand.push([x, z]); for (let i = 0; i + 1 < XR.length; i++) for (const z of ZR) cand.push([(XR[i] + XR[i + 1]) / 2, z]); for (let j = 0; j + 1 < ZR.length; j++) for (const x of XR) cand.push([x, (ZR[j] + ZR[j + 1]) / 2]);
    const Z = ctx.Z && ctx.Z(); const zs = Z && Z.zombies ? Z.zombies.filter(q => !q.dead).map(q => q.root.position) : []; const ps = [...ctx.remotes.values()].filter(r => r.av && r.av.root).map(r => r.av.root.position);
    const ok = [], all = []; for (const [x, z] of cand) { if (ctx.col && ctx.col.hit(x, z, .6)) continue; let dz = 1e9, dp = 1e9; for (const p of zs) dz = Math.min(dz, Math.hypot(p.x - x, p.z - z)); for (const p of ps) dp = Math.min(dp, Math.hypot(p.x - x, p.z - z)); const dd = deathAt ? Math.hypot(deathAt.x - x, deathAt.z - z) : 1e9; const sc = Math.min(dz, 60) + Math.min(dp, 80) + Math.min(dd, 60) * .5; all.push({ x, z, sc }); if (dz > 22 && dp > 30 && dd > 35) ok.push({ x, z }); }
    deathAt = null; if (ok.length) return ok[Math.floor(Math.random() * ok.length)]; all.sort((a, b) => b.sc - a.sc); return all[0] ? { x: all[0].x, z: all[0].z } : null;
  }
  // ---------- loot boxes ----------
  function addBox(m, from) {
    if (!m || !m.id || boxes.has(m.id) || !Array.isArray(m.items)) return null; const items = m.items.filter(it => it && ITEMS[it.id] && it.n > 0).map(it => ({ id: it.id, n: it.n | 0 })); if (!items.length) return null;
    const g = boxMesh(m.vn); const y = Number.isFinite(m.y) ? m.y : 0; g.position.set(m.x, y, m.z); g.rotation.y = (m.x * 7.3 + m.z * 3.1) % 6.283; scene.add(g);
    const B = { id: m.id, x: m.x, z: m.z, y, items, vn: m.vn || 'Survivor', owner: from, until: performance.now() + Math.max(5, Math.min(PVP.BOX_TTL, +m.ttl || PVP.BOX_TTL)) * 1000, g, open: 0, pvp: true, label: (m.vn || 'Survivor') + "'s loot box", claims: new Map(), gone: 0 };
    boxes.set(B.id, B); return B;
  }
  function dropBox(B) { if (!B) return; boxes.delete(B.id); try { scene.remove(B.g); B.g.traverse(o => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); } catch (e) { /* gl */ } try { if (ctx.panelBox() === B) ctx.closePanel(); } catch (e) { /* panel */ } }
  function fit(id, n) { const bag = ctx.bag; const I = ITEMS[id]; if (!I) return 0; if (I.gun || I.melee || !I.w) return n; return Math.max(0, Math.min(n, Math.floor((bag.cap - bag.weight + 1e-6) / I.w))); }
  /** player pressed Take on a box row */
  function take(B, it) {
    if (!B || !boxes.has(B.id)) return; const n = fit(it.id, it.n); if (n <= 0) { ctx.toast('Too heavy'); return; } if (B.claims.has(it.id)) return;
    const q = net.id + '.' + (++seq); B.claims.set(it.id, { q, at: performance.now() }); const req = { t: 'pvpt', box: B.id, item: it.id, n, q };
    if (isHost()) grant(req, net.id); else net.evt(req);
  }
  function grant(e, from) { // host only
    const B = boxes.get(e.box); let g = 0; if (B) { const it = B.items.find(k => k.id === e.item); if (it) { g = Math.max(0, Math.min(it.n, e.n | 0)); it.n -= g; if (it.n <= 0) B.items.splice(B.items.indexOf(it), 1); } }
    if (g) stats.granted++; else stats.denied++;
    const m = { t: 'pvpg', box: e.box, to: from, item: e.item, n: g, q: e.q, left: B ? B.items : [] }; net.evt(m); applyGrant(m, true);
  }
  function applyGrant(e, mine) {
    const B = boxes.get(e.box); if (B && !mine) B.items = (e.left || []).filter(k => k && ITEMS[k.id] && k.n > 0).map(k => ({ id: k.id, n: k.n | 0 }));
    if (e.to === net.id) { if (B) B.claims.delete(e.item); if (e.n > 0) { ctx.bag.give(e.item, e.n); try { ctx.aud.pickup(); } catch (er) { /* aud */ } try { ctx.syncBag(); } catch (er) { /* save */ } } else ctx.toast('Someone grabbed it first', 1.2); }
    if (B && !B.items.length) B.gone = .6; try { if (ctx.panelBox() === B) ctx.refreshPanel(); } catch (er) { /* panel */ }
  }
  /** a pvpbox event = one player took another out (everyone hears it): kill feed for all, streak + bounty bookkeeping for the killer */
  function onTakedown(e, from) {
    const now = performance.now(); const vname = String(e.vn || nameOf(from)).slice(0, 18); const mine = e.by === net.id; const kname = mine ? myNm() : String(nameOf(e.by)).slice(0, 18);
    const seen = seenBk.get(from); const ks = Math.min(Math.floor(+e.ks || 0), seen && now - seen.t < 20000 ? seen.n : 0); // the victim's claimed streak must match what its state stream showed us
    const vx = +e.x, vz = +e.z; const haven = Number.isFinite(vx) && Number.isFinite(vz) && inHaven(vx, vz); const self = e.by === from;
    if (!mine) { feedAdd({ a: kname, b: vname, me: 0, bounty: ks >= BOUNTY.MIN });
      const kp = peerOf(e.by), vp = peerOf(from); const clanKill = !!(kp && vp && sameClan(kp.clan, vp.clan));
      if (ks >= BOUNTY.MIN && !haven && !self && !clanKill && e.by !== net.id) { const v = money(bountyValue(ks)); feedAdd({ html: '<i>CLAIMED</i><b>' + esc(kname) + '</b> took the ' + v + ' bounty on <b>' + esc(vname) + '</b>', bounty: 1 }); ctx.toast('BOUNTY CLAIMED · ' + kname + ' took the ' + v + ' bounty on ' + vname, 3); }
      return; }
    stats.kills++; feedAdd({ a: kname, b: vname, me: 1, bounty: ks >= BOUNTY.MIN });
    if (self || from === net.id) return; // never your own bounty
    const meHaven = inHaven(ctx.me.x, ctx.me.z); const clan = friendly(from);
    if (haven || meHaven || clan) { ctx.toast('You took down ' + vname + (haven || meHaven ? ' · no streak or bounty in the Safe Haven' : ''), 2.2); return; } // AQG-129: Keem Family Farm (Safe Haven) and clanmates never count
    const last = lastKilled.get(from); lastKilled.set(from, now);
    let bonus = 0; if (ks >= BOUNTY.MIN && now - (paidFrom.get(from) || -1e9) > BOUNTY.PAY_COOLDOWN_MS) { bonus = bountyValue(ks); paidFrom.set(from, now); }
    if (bonus) { try { ctx.payCash(bonus); } catch (er) { /* wallet */ } try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'bounties', n: 1 } })); } catch (er) { /* AQG-139 */ } stats.bountyPaid = (stats.bountyPaid || 0) + bonus; ctx.toast('BOUNTY CLAIMED! You took down MOST WANTED ' + vname + ' · +' + money(bonus), 3.5); feedAdd({ html: '<i>CLAIMED</i><b>' + esc(kname) + '</b> took the ' + money(bonus) + ' bounty on <b>' + esc(vname) + '</b>', me: 1, bounty: 1 }); try { ctx.aud.pickup(); } catch (er) { /* aud */ } }
    if (last == null || now - last > BOUNTY.SAME_VICTIM_MS) { streak++; if (bonus) { if (streak >= BOUNTY.MIN) setTimeout(noteStreak, 3600); } else noteStreak(); try { dispatchEvent(new CustomEvent('atq:pvpkill', { detail: { ks } })); } catch (er) { /* one event per real takedown: Survivor Pass XP, Rank XP (AQG-127) and career PvP kills (AQG-130); re-killing the same player within 2 min does not count */ } } // hitting the same player again within 2 minutes does not grow the streak
    if (!bonus && streak < BOUNTY.MIN) ctx.toast('You took down ' + vname, 2);
    pillTick();
  }
  function onEvt(e, from) {
    if (e.t === 'pvph') return onHit(e, from);
    if (e.t === 'pvpbox') { onTakedown(e, from); addBox(e, from); return; }
    if (e.t === 'pvpt') { if (isHost()) grant(e, from); return; }
    if (e.t === 'pvpg') return applyGrant(e, false);
    if (e.t === 'pvpsync') { if (e.to !== net.id) return; for (const b of e.boxes || []) { const B = boxes.get(b.id); if (B) B.items = b.items; else addBox(b, from); } }
  }
  function acts(px, pz) { const L = []; for (const B of boxes.values()) { if (B.gone || !B.items.length) continue; const d = Math.hypot(B.x - px, B.z - pz); if (d > PVP.REACH) continue; L.push({ label: 'Open ' + B.label, d: d - .2, dur: .5, run: () => ctx.openLoot(B) }); } return L; }
  function update(dt) {
    flushT += dt; if (flushT >= PVP.FLUSH) { flushT = 0; if (pend.size) flush(); }
    bkT += dt; if (bkT >= .25) { bkT = 0; try { bountyTick(); } catch (er) { /* markers */ } }
    // AQG-129: keep the MOST WANTED badge about the same size on screen (readable up close and from down the street while hunting)
    for (const [id, m] of marks) { const r = ctx.remotes.get(id); if (!r) continue; const d = Math.hypot(r.x - ctx.me.x, r.z - ctx.me.z); const w = Math.max(1.9, Math.min(14, d * .3)); if (Math.abs(w - m.sp.scale.x) > .02) { const h = w * 176 / 512; m.sp.scale.set(w, h, 1); m.sp.position.y = 2.28 + h / 2; } }
    const now = performance.now(); const t = now / 1000;
    for (const B of [...boxes.values()]) {
      for (const [id, c] of B.claims) if (now - c.at > PVP.CLAIM_TIMEOUT) { B.claims.delete(id); ctx.toast('Could not reach the host. Try again', 1.4); }
      const left = (B.until - now) / 1000; let k = 1; if (B.gone) { B.gone -= dt; k = Math.max(0, B.gone / .6); if (B.gone <= 0) { dropBox(B); continue; } } else if (left <= 0) { dropBox(B); continue; } else if (left < 1.5) k = left / 1.5;
      const near = Math.hypot(ctx.me.x - B.x, ctx.me.z - B.z) < PVP.REACH + .6; const open = ctx.panelBox() === B || B.gone ? 1 : 0; B.open += (open - B.open) * Math.min(1, dt * 7);
      const U = B.g.userData; U.lid.rotation.x = -B.open * 1.6; U.ring.material.opacity = (.35 + .25 * Math.sin(t * 3)) * k; U.ring.rotation.y = t * .6; U.sp.position.y = 1.25 + Math.sin(t * 2) * .05; U.sp.visible = !near || !open; B.g.scale.setScalar(Math.max(.01, k));
    }
    // late joiners get the boxes from the host
    const ids = [...net.peers.keys()]; for (const id of ids) if (!known.has(id)) { known.add(id); if (boxes.size && isHost()) { const left = []; for (const B of boxes.values()) if (B.items.length && !B.gone) left.push({ id: B.id, x: B.x, y: B.y, z: B.z, items: B.items, vn: B.vn, ttl: Math.max(5, Math.round((B.until - now) / 1000)) }); if (left.length) net.evt({ t: 'pvpsync', to: id, boxes: left }); } }
    for (const id of [...known]) if (!net.peers.has(id)) known.delete(id);
  }
  function dispose() { for (const B of [...boxes.values()]) dropBox(B); pend.clear(); for (const id of [...marks.keys()]) dropMark(id); try { if (feedEl) feedEl.remove(); } catch (e) { /* dom */ } try { if (pillEl) pillEl.remove(); } catch (e) { /* dom */ } feedEl = null; pillEl = null; pillTxt = ''; streak = 0; }
  return { lockable, get meleeHit() { return meleeHit; }, BOUNTY, mini, myBk, feedAdd, get streak() { return streak; }, bountyTick, on, stance, rayHit, hit, melee, boomFrom, onEvt, onDie, takeRespawn, take, acts, update, dispose, boxes, stats, friendly, isHost, get lastHit() { return lastHit; }, setLastHit(v) { lastHit = v || null; }, isOn: on, flush };
}
