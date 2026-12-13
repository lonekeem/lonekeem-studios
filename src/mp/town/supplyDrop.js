// AQG-115 Air-dropped supply crates in online free roam (Quiet Falls). Lone Keem Studios — original code, original cartoon parachute + crate (no logos).
// Every 3-4 minutes the room host (lowest player id, same rule as pvp.js) picks one of ZONES (open pads in town, outside the Keem Family Farm safe zone) and broadcasts ONE small event.
// Every client animates the same drop locally: parachute + crate fall ~18 s, then a tall orange/gold smoke flare rises for 4 minutes (or until opened). Hold interact 1.5 s to open.
// First player whose request reaches the host wins (host-authoritative, one 'sdclaim' event); the loot is rolled from the crate id so nothing but the winner needs sending.
// Traffic: spawn + claim + request are one-off events (never the 24 msg/s stream budget); late joiners get one 'sdsync' from the host. Phone budget: 2 draw calls for the flare + ~8 meshes per crate, max 3 crates.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ITEMS } from './loot.js';

export const SD = { FIRST_S: 150, MIN_S: 180, MAX_S: 240, FALL_S: 18, TTL_S: 240, HOLD_S: 1.5, REACH: 2.8, START_H: 115, MAX_LIVE: 2, CLAIM_TIMEOUT: 3000, FLARE_H: 95 };
/** Open pads (>= 9 m clear of every collider, off the roads) in the always-loaded part of Quiet Falls. All far outside the Keem Family Farm fence. */
export const ZONES = [
  { id: 'plaza', near: 'Cedar Plaza', x: -84, z: 2 },
  { id: 'park', near: 'Willow Park', x: -40, z: 55 },
  { id: 'school', near: 'Quiet Falls School', x: -40, z: -56 },
  { id: 'eastpark', near: 'the east side of Willow Park', x: 68, z: 40 },
  { id: 'eastroad', near: 'the east road', x: 78, z: -4 },
  { id: 'sw', near: 'the southwest fields', x: -142, z: -104 },
  { id: 'nw', near: 'the northwest streets', x: -60, z: 104 },
  { id: 'se', near: 'the southeast end of town', x: 64, z: -104 },
  { id: 'edge', near: 'the east edge of town', x: 186, z: 50 },
];
/** High-tier guns a crate can hold (the first one in the crate's shuffle you do not own); each comes with its own ammo. */
export const WEAPON_POOL = ['sniper', 'saw', 'auto12', 'handcannon', 'lever', 'launcher', 'crossbow', 'rifle'];
const WEAPON_AMMO = { sniper: ['ammo_rifle', 30], saw: ['ammo_rifle', 90], auto12: ['ammo_shell', 24], handcannon: ['ammo_light', 36], lever: ['ammo_rifle', 40], launcher: ['ammo_gl', 6], crossbow: ['ammo_bolt', 16], rifle: ['ammo_rifle', 60] };
/** Melee weapons a crate can hold (same rule: the first one in the crate's shuffle you do not own). */
export const MELEE_POOL = ['machete', 'axe', 'katana', 'bat', 'crowbar', 'tomahawk', 'longsword', 'chainsaw'];
/** Bonus paid instead of a duplicate when you already own every gun / melee weapon in the pool. */
export const DUP_BONUS = { gun: { cash: 150, ammo: [['ammo_rifle', 40], ['ammo_light', 30], ['ammo_shell', 12]] }, melee: { cash: 100 } };

function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffled(pool, r) { const p = pool.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; }
/** What crate `id` holds for a player who already owns `owned` (array of ids). Same id => same loot on every phone.
 *  Every crate carries all four kinds: a gun (+ its ammo), a melee weapon, generous ammo packs, and health supplies (med kits, bandages, canned food).
 *  Guns: unchanged stream (seed 'sd:' + id) so a crate still hands out the same gun as before. Melee uses its own stream ('sdm:' + id). */
export function rollLoot(id, owned) {
  const r = rng(hash('sd:' + id)); const own = new Set((owned || []).filter(Boolean)); const out = { cash: 300 + Math.floor(r() * 31) * 10, items: [], weapon: null, melee: null, dupGun: false, dupMelee: false };
  const pool = shuffled(WEAPON_POOL, r);
  const hot = [['ammo_rifle', 40 + Math.floor(r() * 21)], ['ammo_light', 36 + Math.floor(r() * 25)], ['ammo_shell', 16 + Math.floor(r() * 9)]]; for (const h of hot) out.items.push(h);
  out.items.push(['medkit', 2], ['bandage', 3], ['grenade', 2 + Math.floor(r() * 2)]);
  const w = pool.find(x => !own.has(x)); if (w) { out.weapon = w; out.items.push([w, 1], WEAPON_AMMO[w]); }
  else { out.dupGun = true; out.cash += DUP_BONUS.gun.cash; for (const a of DUP_BONUS.gun.ammo) out.items.push([a[0], a[1]]); }
  const rm = rng(hash('sdm:' + id)); const m = shuffled(MELEE_POOL, rm).find(x => !own.has(x));
  if (m) { out.melee = m; out.items.push([m, 1]); } else { out.dupMelee = true; out.cash += DUP_BONUS.melee.cash; }
  out.items.push(['food', 2]);
  if (r() < .5) out.items.push(['ammo_bolt', 6 + Math.floor(r() * 5)]); else out.items.push(['ammo_gl', 2 + Math.floor(r() * 2)]);
  if (ITEMS.keycard && rng(hash('sdk:' + id))() < .45) out.items.push(['keycard', 1]); // Locked Vaults: a Vault Keycard in ~45 % of crates
  return out;
}
/** Human list of what a crate gave, grouped: gun, melee, ammo, health supplies. L = rollLoot result, got = Map/object id -> count actually added. */
export function lootText(L, got) {
  const g = id => (got ? (got instanceof Map ? (got.get(id) || 0) : (got[id] || 0)) : null);
  const guns = [], melee = [], ammo = new Map(), health = [], other = [];
  const merged = new Map(); for (const [id, n] of (L && L.items) || []) if (ITEMS[id] && n > 0) merged.set(id, (merged.get(id) || 0) + n);
  for (const [id, n0] of merged) { const I = ITEMS[id]; const n = g(id) == null ? n0 : g(id); if (!(n > 0)) continue;
    if (I.gun) guns.push(I.n); else if (I.melee) melee.push(I.n); else if (I.cat === 'ammo') ammo.set(id, n);
    else if (id === 'medkit') health.push(n + ' med kit' + (n > 1 ? 's' : '')); else if (id === 'bandage') health.push(n + ' bandage' + (n > 1 ? 's' : '')); else if (id === 'food' || I.eat) health.push(n + ' ' + I.n.toLowerCase());
    else if (id === 'grenade') other.push(n + ' grenade' + (n > 1 ? 's' : '')); else other.push(n + ' ' + I.n.toLowerCase()); }
  const parts = []; if (L && L.cash) parts.push('$' + L.cash);
  if (guns.length) parts.push('🔫 ' + guns.join(', ')); if (L && L.dupGun) parts.push('bonus ammo (you own every drop gun)');
  if (melee.length) parts.push('🗡️ ' + melee.join(', ')); if (L && L.dupMelee) parts.push('bonus cash (you own every drop melee weapon)');
  if (ammo.size) parts.push([...ammo].map(([id, n]) => n + ' ' + ITEMS[id].n.toLowerCase() + (n > 1 ? 's' : '')).join(', '));
  if (health.length) parts.push('❤️ ' + health.join(', ')); if (other.length) parts.push(other.join(', '));
  return parts.join(' · ');
}
const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
/** world +z is north, +x is east (same as the world map) */
export function compass(dx, dz) { const a = Math.atan2(dx, dz); return DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]; }

let GEO = null;
function geos() {
  if (GEO) return GEO;
  const canopy = new THREE.SphereGeometry(2.7, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2); canopy.scale(1, .72, 1);
  const pos = canopy.attributes.position, col = new Float32Array(pos.count * 3), a = new THREE.Color('#ff8a1f'), b = new THREE.Color('#fff2d2');
  for (let i = 0; i < pos.count; i++) { const ang = Math.atan2(pos.getZ(i), pos.getX(i)); const seg = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8) % 2; const c = seg ? a : b; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  canopy.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const cords = []; for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2; cords.push(Math.cos(an) * 2.55, 0, Math.sin(an) * 2.55, 0, -3.4, 0); }
  const cordG = new THREE.BufferGeometry(); cordG.setAttribute('position', new THREE.Float32BufferAttribute(cords, 3));
  // soft smoke puff + flare gradient textures (tiny canvases)
  const pc = document.createElement('canvas'); pc.width = pc.height = 64; { const x = pc.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.55, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const fc = document.createElement('canvas'); fc.width = 8; fc.height = 128; { const x = fc.getContext('2d'); const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, 'rgba(255,120,20,.75)'); g.addColorStop(.35, 'rgba(255,150,30,.55)'); g.addColorStop(.75, 'rgba(255,190,70,.25)'); g.addColorStop(1, 'rgba(255,215,106,0)'); x.fillStyle = g; x.fillRect(0, 0, 8, 128); }
  GEO = { crate: new RoundedBoxGeometry(1.15, .85, .85, 3, .09), strap: new RoundedBoxGeometry(.14, .89, .89, 2, .04), plate: new RoundedBoxGeometry(1.0, .07, .72, 2, .03), canopy, cordG, ring: new THREE.RingGeometry(.9, 1.25, 40).rotateX(-Math.PI / 2),
    plume: new THREE.CylinderGeometry(3.2, .7, SD.FLARE_H, 14, 1, true).translate(0, 2.2 + SD.FLARE_H / 2, 0), puff: new THREE.CanvasTexture(pc), grad: new THREE.CanvasTexture(fc), beacon: new THREE.SphereGeometry(.14, 8, 6) };
  return GEO;
}
const PUFFS = 26;
function buildCrate(label) {
  const G = geos(); const g = new THREE.Group(); g.name = 'supplyDrop';
  const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .6, metalness: .05 }, o));
  const crate = new THREE.Group(); g.add(crate);
  const body = new THREE.Mesh(G.crate, M('#e8862a')); body.position.y = .43; body.castShadow = true; crate.add(body);
  for (const sx of [-.36, .36]) { const s = new THREE.Mesh(G.strap, M('#ffd76a', { metalness: .25 })); s.position.set(sx, .43, 0); crate.add(s); }
  const plate = new THREE.Mesh(G.plate, M('#ffd76a', { metalness: .25 })); plate.position.y = .88; crate.add(plate);
  const bc = new THREE.Mesh(G.beacon, new THREE.MeshBasicMaterial({ color: '#fff3a8' })); bc.position.set(0, 1.0, 0); crate.add(bc);
  // parachute (canopy + cords), shown while falling
  const chute = new THREE.Group(); chute.position.y = 4.1; g.add(chute);
  const can = new THREE.Mesh(G.canopy, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true })); can.position.y = 3.3; chute.add(can);
  const cords = new THREE.LineSegments(G.cordG, new THREE.LineBasicMaterial({ color: '#4a3a28' })); cords.position.y = 3.3; chute.add(cords);
  // smoke flare: one tall translucent plume + a few rising puffs (Points, CPU-animated)
  const fx = new THREE.Group(); fx.visible = false; g.add(fx);
  const plume = new THREE.Mesh(G.plume, new THREE.MeshBasicMaterial({ map: G.grad, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, opacity: 1 })); plume.renderOrder = 3; fx.add(plume);
  const pg = new THREE.BufferGeometry(); const pp = new Float32Array(PUFFS * 3), pcols = new Float32Array(PUFFS * 4); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pcols, 4));
  const puffs = new THREE.Points(pg, new THREE.PointsMaterial({ map: G.puff, size: 13, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, fog: false })); puffs.frustumCulled = false; puffs.renderOrder = 4; fx.add(puffs);
  const ring = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: .55, depthWrite: false })); ring.position.y = .05; g.add(ring);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = 'rgba(16,20,26,.78)'; const rr = 18; x.beginPath(); x.moveTo(rr, 4); x.arcTo(252, 4, 252, 60, rr); x.arcTo(252, 60, 4, 60, rr); x.arcTo(4, 60, 4, 4, rr); x.arcTo(4, 4, 252, 4, rr); x.fill();
  x.fillStyle = '#ffd76a'; x.font = '700 26px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label || 'Supply drop', 128, 33, 236);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); sp.scale.set(1.6, .4, 1); sp.position.y = 1.7; sp.renderOrder = 5; g.add(sp);
  g.userData = { crate, chute, can, cords, fx, plume, puffs, pp, pcols, ring, sp };
  return g;
}

/** ctx: { scene, net, me, toast, aud, enabled(), myName(), owned(), bag, syncBag(), payCash(n), heightAt(x,z), feed(html, mine), places (shared PLACES array), getMap(), safe(x,z) } */
export function attachSupplyDrop(ctx) {
  const { scene, net, me } = ctx; const live = new Map(); const known = new Set(); let seq = 0, lastZ = [], t = 0;
  const now = () => performance.now(); const rnd = (a, b) => a + Math.random() * (b - a);
  let nextAt = now() + SD.FIRST_S * 1000; const stats = { spawned: 0, claimed: 0, expired: 0, sent: 0, recv: 0 };
  const on = () => { try { return !!ctx.enabled(); } catch (e) { return false; } };
  const isHost = () => { for (const id of net.peers.keys()) if (String(id) < String(net.id)) return false; return true; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = e => { stats.sent++; try { net.evt(e); } catch (er) { /* net */ } };
  const mk = id => 'sd' + id; const placeId = C => 'sd-' + C.id;
  function setPlace(C) { try { const P = ctx.places; if (!P || P.some(p => p.id === placeId(C))) return; P.push({ id: placeId(C), name: 'Supply drop · ' + C.near, x: C.x, z: C.z, group: 'mainland', supply: true }); } catch (e) { /* map */ } }
  function dropPlace(C) { try { const P = ctx.places; if (!P) return; for (let i = P.length - 1; i >= 0; i--) if (P[i].id === placeId(C)) P.splice(i, 1); } catch (e) { /* map */ } }
  function add(info, elapsed = 0) {
    if (live.has(info.id)) return live.get(info.id); const z = ZONES[info.zi] || ZONES[0];
    const C = { id: info.id, zi: ZONES[info.zi] ? info.zi : 0, x: info.x != null ? info.x : z.x, z: info.z != null ? info.z : z.z, near: z.near, fall: info.fall || SD.FALL_S, ttl: info.ttl || SD.TTL_S, t0: now() - elapsed * 1000, claimed: info.claimed || null, g: null, open: 0, gone: 0, pend: 0, smoke: 0, landedFx: false };
    C.y = ctx.heightAt(C.x, C.z); C.g = buildCrate('Supply drop'); C.g.position.set(C.x, C.y, C.z); scene.add(C.g); live.set(C.id, C); setPlace(C); return C;
  }
  function remove(C) { if (!C) return; live.delete(C.id); dropPlace(C); try { scene.remove(C.g); C.g.traverse(o => { if (o.material) { if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else { if (o.material.map && o.material.map !== GEO.puff && o.material.map !== GEO.grad) o.material.map.dispose(); o.material.dispose(); } } }); const U = C.g.userData; if (U.puffs) U.puffs.geometry.dispose(); } catch (e) { /* gl */ }
    try { const M = ctx.getMap && ctx.getMap(); const wp = M && M.getWaypoint && M.getWaypoint(); if (wp && wp.x === C.x && wp.z === C.z && /^Supply drop/.test(wp.name || '')) M.clearWaypoint(); } catch (e) { /* gps */ } }
  const landed = C => (now() - C.t0) / 1000 >= C.fall;
  // ---------- spawn (host) ----------
  function pickZone() { const busy = [...live.values()].map(c => c.zi); const okZ = ZONES.map((z, i) => i).filter(i => !busy.includes(i) && !lastZ.slice(-3).includes(i)); const pool = okZ.length ? okZ : ZONES.map((z, i) => i).filter(i => !busy.includes(i)); return pool.length ? pool[Math.floor(Math.random() * pool.length)] : -1; }
  /** host: start a drop (zi = zone index, optional). Also the dev / test hook (SD.spawn). */
  function spawn(zi, o = {}) {
    if (zi == null) zi = pickZone(); if (zi < 0 || !ZONES[zi]) return null; const id = (net.id || 'x').slice(0, 4) + (++seq).toString(36) + Math.floor(now() % 9973).toString(36); const z = ZONES[zi];
    const info = { id, zi, x: z.x, z: z.z, fall: o.fall || SD.FALL_S, ttl: o.ttl || SD.TTL_S }; lastZ.push(zi); stats.spawned++;
    send({ t: 'sdspawn', id, zi, fall: info.fall, ttl: info.ttl }); announce(add(info), true); nextAt = now() + rnd(SD.MIN_S, SD.MAX_S) * 1000; return id;
  }
  function announce(C) {
    const dx = C.x - me.x, dz = C.z - me.z, d = Math.round(Math.hypot(dx, dz)); const dir = compass(dx, dz);
    try { ctx.toast('📦 Supply drop incoming near ' + C.near + '! ' + (d > 15 ? d + ' m ' + dir + ' of you' : 'right next to you'), 5); } catch (e) { /* toast */ }
    try { ctx.feed('<i>DROP</i>Supply drop near <b>' + esc(C.near) + '</b> · ' + d + ' m ' + dir, false); } catch (e) { /* feed */ }
    /* GPS: tap the pulsing crate on the world map for a road route (no automatic waypoint: it would hide the flare behind the GPS beacon) */
  }
  // ---------- opening ----------
  function request(C) {
    if (!C || C.claimed || C.pend || !landed(C) || !on()) return; C.pend = now(); try { ctx.toast('Opening the supply crate…', 1.5); } catch (e) { /* toast */ }
    if (isHost()) claim(C, net.id, ctx.myName()); else send({ t: 'sdreq', id: C.id });
  }
  /** host decides: first request wins */
  function claim(C, by, name) {
    if (!C || C.claimed || (now() - C.t0) / 1000 < C.fall - 1.5) return; C.claimed = by; stats.claimed++; // the loot itself is rolled from the crate id on the winner's phone; everyone else only needs the cash for the feed
    const cash = rollLoot(C.id, []).cash; send({ t: 'sdclaim', id: C.id, by, name: name || 'Someone', cash }); won(C, by, name, cash);
  }
  const owned = () => { const o = []; try { for (const k of Object.keys(ITEMS)) if ((ITEMS[k].gun || ITEMS[k].melee) && ctx.bag.count(k) > 0) o.push(k); } catch (e) { /* bag */ } try { o.push(...(ctx.owned() || [])); } catch (e) { /* owned */ } return o; };
  function won(C, by, name, cash) {
    C.claimed = by; C.pend = 0; C.gone = C.gone || 1.4; const mine = by === net.id;
    if (mine) try { dispatchEvent(new CustomEvent('atq:supplydrop', { detail: { id: C.id } })); } catch (e) { /* AQG-SP Survivor Pass XP */ }
    try { ctx.feed('<i>DROP</i><b>' + esc(mine ? (ctx.myName() || 'You') : name) + '</b> claimed the supply drop <b>+$' + cash + '</b>', mine); } catch (e) { /* feed */ }
    if (mine) pay(C); else if (Math.hypot(me.x - C.x, me.z - C.z) < 60) { try { ctx.toast(esc(name) + ' got the supply drop first', 2.4); } catch (e) { /* toast */ } }
    dropPlace(C);
  }
  function pay(C) {
    const L = rollLoot(C.id, owned()); const got = new Map();
    try { ctx.payCash(L.cash); } catch (e) { /* cash */ } try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'drops', n: 1 } })); } catch (e) { /* AQG-139 */ }
    for (const [id, n] of L.items) { const I = ITEMS[id]; if (!I || !(n > 0)) continue;
      // never stack a second copy of a gun / melee weapon you already carry (rollLoot already skips owned ones; this is the safety net): bonus ammo / cash instead
      if ((I.gun || I.melee) && ctx.bag.count(id) > 0) { if (I.gun && I.ammo && ITEMS[I.ammo]) { ctx.bag.give(I.ammo, 24); got.set(I.ammo, (got.get(I.ammo) || 0) + 24); } else { try { ctx.payCash(DUP_BONUS.melee.cash); L.cash += DUP_BONUS.melee.cash; } catch (e) { /* cash */ } } continue; }
      ctx.bag.give(id, n); got.set(id, (got.get(id) || 0) + n); }
    try { dispatchEvent(new CustomEvent('atq:clanpts', { detail: { kind: 'drop', n: 1 } })); } catch (e) { /* clan points */ }
    try { ctx.syncBag(); } catch (e) { /* bag */ } try { ctx.refreshHud && ctx.refreshHud(); } catch (e) { /* weapon bar + medkit button */ } try { ctx.aud && ctx.aud.pickup && ctx.aud.pickup(); } catch (e) { /* aud */ } C.loot = L; C.got = got;
    try { dispatchEvent(new CustomEvent('atq:supply', { detail: { id: C.id } })); } catch (e) { /* ranks */ } // AQG-127 career XP
    let txt = ''; try { txt = lootText(L, got); } catch (e) { txt = '$' + L.cash; }
    try { ctx.toast('📦 Supply drop opened: ' + txt, 6.5); } catch (e) { /* toast */ }
  }
  // ---------- network ----------
  /** returns true when the event was ours */
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('sd')) return false; stats.recv++; if (!on()) return true;
    if (e.t === 'sdspawn') { if (live.has(e.id) || live.size >= SD.MAX_LIVE + 2) return true; const C = add({ id: e.id, zi: e.zi, fall: e.fall, ttl: e.ttl }); announce(C); nextAt = now() + rnd(SD.MIN_S, SD.MAX_S) * 1000; stats.spawned++; lastZ.push(C.zi); }
    else if (e.t === 'sdsync') { if (e.to && e.to !== net.id) return true; for (const c of e.list || []) { if (!live.has(c.id)) { add({ id: c.id, zi: c.zi, fall: c.fall, ttl: c.ttl, claimed: c.claimed }, c.el || 0); } } }
    else if (e.t === 'sdreq') { if (isHost()) { const C = live.get(e.id); const p = net.peers.get(from); if (C) claim(C, from, (p && p.name) || 'Someone'); } }
    else if (e.t === 'sdclaim') { const C = live.get(e.id); if (C && !C.claimed) won(C, e.by, e.name, e.cash); }
    return true;
  }
  // ---------- per frame ----------
  const dirs = new THREE.Vector3();
  function update(dt) {
    t += dt; const n = now(); const run = on();
    if (run && isHost() && n >= nextAt) { if ([...live.values()].filter(c => !c.claimed).length >= SD.MAX_LIVE) nextAt = n + 30000; else spawn(); }
    // late joiners: the host hands a new player every live crate once (spawn / claim events only reach people already in the room)
    for (const id of net.peers.keys()) if (!known.has(id)) { known.add(id); if (run && live.size && isHost()) { const list = []; for (const C of live.values()) if (!C.gone && !C.claimed) list.push({ id: C.id, zi: C.zi, fall: C.fall, ttl: C.ttl, el: Math.round((n - C.t0) / 100) / 10 }); if (list.length) send({ t: 'sdsync', to: id, list }); } }
    for (const id of [...known]) if (!net.peers.has(id)) known.delete(id);
    for (const C of [...live.values()]) {
      const age = (n - C.t0) / 1000; const U = C.g.userData; const land = age >= C.fall;
      if (C.pend && n - C.pend > SD.CLAIM_TIMEOUT && !C.claimed) { C.pend = 0; try { ctx.toast('Could not reach the host. Try again', 1.4); } catch (e) { /* toast */ } }
      if (C.gone) { C.gone -= dt; const k = Math.max(0, C.gone / 1.4); U.crate.scale.setScalar(Math.max(.01, k)); U.sp.visible = false; U.ring.visible = false; U.plume.material.opacity = k; if (C.gone <= 0) { remove(C); continue; } }
      if (!land) { // parachute descent: slow ease-out with a gentle sway
        const k = Math.min(1, age / C.fall); const e = 1 - Math.pow(1 - k, 1.35); const h = SD.START_H * (1 - e) + 0; U.crate.position.y = h; U.chute.position.y = h + 4.1; U.chute.rotation.z = Math.sin(t * 1.3 + C.zi) * .08; U.chute.rotation.x = Math.cos(t * 1.1) * .06; U.crate.rotation.y = Math.sin(t * .8) * .3;
        U.chute.visible = true; U.sp.visible = false; U.fx.visible = false; U.ring.visible = true; U.ring.material.opacity = .25 + .2 * Math.sin(t * 4); U.ring.scale.setScalar(1.6);
        U.sp.position.y = h + 1.7;
      } else {
        if (!C.landedFx) { C.landedFx = true; U.crate.position.y = 0; U.crate.rotation.y = 0; C.smoke = 0; }
        const since = age - C.fall; U.crate.position.y = 0; U.crate.rotation.set(0, U.crate.rotation.y, 0);
        if (since < 6) { U.chute.visible = true; const s = Math.max(.08, 1 - since / 2.4); U.can.scale.set(1 + (1 - s) * .5, s, 1 + (1 - s) * .5); U.chute.position.y = .5 + 2.9 * s * .35; U.can.material.opacity = Math.max(0, 1 - Math.max(0, since - 3.2) / 2.8); U.cords.visible = since < 1.2; if (since > 5.9) U.chute.visible = false; } else U.chute.visible = false;
        if (!C.gone) U.fx.visible = true; U.ring.scale.setScalar(1); U.ring.material.opacity = (.35 + .3 * Math.sin(t * 4)) * (C.claimed ? .3 : 1); U.ring.rotation.y = t * .6;
        const near = Math.hypot(me.x - C.x, me.z - C.z); U.sp.visible = !C.claimed && near < 60; U.sp.position.y = 1.7 + Math.sin(t * 2) * .06;
        // smoke flare: puffs rise and widen over ~7 s, orange at the base to gold higher up, soft fade
        const pp = U.pp, pc = U.pcols; for (let i = 0; i < PUFFS; i++) { const ph = ((t * .14 + i / PUFFS) % 1); const y = 2.4 + ph * (SD.FLARE_H - 12); const sw = Math.sin(t * .6 + i * 1.7) * (.6 + ph * 5), sx = Math.cos(t * .5 + i * 2.3) * (.6 + ph * 4);
          pp[i * 3] = sx; pp[i * 3 + 1] = y; pp[i * 3 + 2] = sw; const a = Math.sin(Math.min(1, ph * 6) * Math.PI / 2) * (1 - ph) * .85; pc[i * 4] = 1; pc[i * 4 + 1] = .62 + .25 * ph; pc[i * 4 + 2] = .18 + .3 * ph; pc[i * 4 + 3] = a; }
        U.puffs.geometry.attributes.position.needsUpdate = true; U.puffs.geometry.attributes.color.needsUpdate = true; U.plume.rotation.y = t * .1;
        if (since > C.ttl) { stats.expired++; remove(C); continue; }
        if (since > C.ttl - 20 && !C.gone) U.fx.visible = Math.floor(t * 3) % 2 === 0; // last 20 s: the flare blinks
      }
      const far = Math.hypot(me.x - C.x, me.z - C.z) > 900; C.g.visible = !far;
    }
  }
  /** minimap overlay (inside the rotated minimap frame): pulsing gold crate icon, clamped to the rim when off the map */
  function mini(g, X, Z2, R) {
    if (!live.size) return; const tt = performance.now() / 1000; const lim = (R || 44) - 7; let rot = 0; try { const tr = g.getTransform(); rot = -Math.atan2(tr.b, tr.a); } catch (e) { /* transform */ }
    for (const C of live.values()) { if (C.claimed) continue; let x = X(C.x), y = Z2(C.z); const d = Math.hypot(x, y), rim = d > lim; if (rim) { x *= lim / d; y *= lim / d; }
      const k = .5 + .5 * Math.sin(tt * 5); g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = .3 + .35 * k; g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(0, 0, 8 + k * 4, 0, 7); g.fill(); g.globalAlpha = 1;
      g.fillStyle = landed(C) ? '#e8862a' : '#ffd76a'; g.fillRect(-5, -4.2, 10, 8.4); g.strokeStyle = '#3a2210'; g.lineWidth = 1.2; g.strokeRect(-5, -4.2, 10, 8.4); g.strokeStyle = '#ffe9a8'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-1.6, -4.2); g.lineTo(-1.6, 4.2); g.moveTo(1.6, -4.2); g.lineTo(1.6, 4.2); g.stroke();
      if (rim) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -10, 1.6, 0, 7); g.fill(); } g.restore(); }
  }
  /** interact entries near (px, pz): hold 1.5 s to open a landed, unclaimed crate */
  function acts(px, pz) { const L = []; for (const C of live.values()) { if (C.claimed || C.gone || !landed(C)) continue; const d = Math.hypot(C.x - px, C.z - pz); if (d > SD.REACH) continue; L.push({ label: 'Open supply crate', d: d - .4, dur: SD.HOLD_S, run: () => request(C) }); } return L; }
  function dispose() { for (const C of [...live.values()]) remove(C); live.clear(); }
  return { SD, ZONES, live, stats, spawn, update, mini, acts, onEvt, dispose, isHost, claim, request, rollLoot, nextIn: () => Math.round((nextAt - now()) / 1000), setNext: s => { nextAt = now() + s * 1000; }, debug: { owned, add, landed } };
}
