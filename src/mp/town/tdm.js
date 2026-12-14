// TEAM DEATHMATCH + ZOMBIES (Online Multiplayer mode). Lone Keem Studios — original code.
// Call of Duty style: Red vs Blue up to 6 v 6, bots fill the empty slots (solo works), fast respawns (about 3 s) with spawn protection at your
// team's side, first team to 50 PLAYER kills (or most kills when the 10 minute clock runs out) wins. Zombies are a side threat only:
// 4 to 8 at once (scaled to the map), they shamble toward the nearest player of EITHER team, get a little tougher over time, and a zombie kill
// pays cash + XP but never counts toward the 50. Dying to a zombie is a death with no enemy kill.
// · You play as your own My Character with the game's own guns (default loadout: Patrol Rifle + 9mm, normal ammo + reloads, fists to melee).
// · Killstreaks like CoD Mobile: 3 picked from 6 (UAV, Counter-UAV, Hunter Drone, Sentry Gun, Zombie Bait, Cluster Strike), earned by kills
//   without dying (zombie kills count half), one tap to use. Bots use them too.
// · HUD: team score bar + clock, kill feed, hit markers, minimap, scoreboard (voice: speaking icon + per-player mute), winner podium, results.
// · Host-authoritative (lowest player id in the mode): rounds, bots, zombies and scores. Everything rides the room's net events (prefix td*).
// Phone budget: shared geometries / materials, pooled tracers / flashes / blasts, no lights at all, everything freed on exit.
import * as THREE from 'three';
import { TDM_MAPS, tdmMap } from './tdmMaps.js';
import { createTdmSfx } from './tdmSfx.js';
import { showPodium } from '../podium.js';
import { loadZombieModels } from './zombies.js';
import { Char, disposeChar, collectGeomKeep, weaponMesh } from '../../game/chars.js';
import { randomLook } from '../../game/looks.js';
import { mountHeld } from '../../game/hands.js';
import { WEAPONS } from '../../game/data.js';
import { ITEMS } from './loot.js';

export const TD = { MATCH_S: 600, WIN: 50, LOBBY_S: 6, POD_S: 8, RES_S: 20, PROT: 2.5, FILL: 6, HP: 100, REGEN_DELAY: 4, REGEN: 30,
  Z_MIN: 4, Z_MAX: 8, Z_HP: 110, Z_DMG: 14, Z_RESPAWN: 5, Z_REACH: 1.25, BOT_RESPAWN: 3.2,
  PAY_MATCH: 150, PAY_KILL: 100, PAY_ZK: 30, PAY_WIN: 500, XP_MATCH: 100, XP_KILL: 50, XP_ZK: 10, XP_WIN: 250, SCORE_KILL: 100, SCORE_ZK: 25 };
export const isTdmRoom = room => /^(w-tdm|test-tdm|w-test-tdm)/i.test(String(room || ''));
export const GUNS = [ // the loadout pick: the game's own guns
  { id: 'rifle', n: 'Patrol Rifle', t: 'Assault rifle · all-round' }, { id: 'smg', n: 'SMG', t: 'Fast · close range' }, { id: 'shotgun', n: 'Pump Shotgun', t: 'One-shot up close' },
  { id: 'sniper', n: 'Hunting Sniper', t: 'Long range · zoom' }, { id: 'saw', n: 'Guard SAW', t: 'Machine gun · big mag' }, { id: 'lever', n: 'Lever-Action', t: 'Hard hitting · mid range' }];
export const STREAKS = [
  { id: 'uav', n: 'UAV', k: 3, ic: '📡', dur: 15, d: 'Shows enemies on your map' }, { id: 'cuav', n: 'Counter-UAV', k: 4, ic: '📵', dur: 15, d: 'Jams the enemy map' },
  { id: 'drone', n: 'Hunter Drone', k: 4, ic: '🛸', d: 'Flies to an enemy and blows up' }, { id: 'sentry', n: 'Sentry Gun', k: 5, ic: '🗼', dur: 30, d: 'Turret that shoots enemies + zombies' },
  { id: 'bait', n: 'Zombie Bait', k: 5, ic: '🧟', dur: 15, d: 'Zombies chase the enemy team' }, { id: 'strike', n: 'Cluster Strike', k: 6, ic: '✈️', d: 'Air strike on the biggest enemy group' }];
export const SK = Object.fromEntries(STREAKS.map(s => [s.id, s]));
export const DEFAULT_LOAD = { gun: 'rifle', ks: ['uav', 'sentry', 'strike'] };
const BOT_NAMES = ['Ace', 'Viper', 'Ghost', 'Blaze', 'Nova', 'Rook', 'Echo', 'Havoc', 'Jinx', 'Raptor', 'Sarge', 'Comet'];
const TCOL = { R: '#e53935', B: '#1e88e5' }, TNAME = { R: 'RED', B: 'BLUE' };
const fmt = s => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const enemyOf = t => t === 'R' ? 'B' : 'R';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** pure rules (unit-testable): who won, the top 3, a player's score */
export function scoreOf(s) { s = s || {}; return (s.k | 0) * TD.SCORE_KILL + (s.zk | 0) * TD.SCORE_ZK; }
export function winnerOf(sc) { const r = sc.R | 0, b = sc.B | 0; return r === b ? 'D' : r > b ? 'R' : 'B'; }
export function topThree(st, ids) { return ids.slice().sort((a, b) => scoreOf(st[b]) - scoreOf(st[a]) || ((st[b] || {}).k | 0) - ((st[a] || {}).k | 0) || ((st[a] || {}).d | 0) - ((st[b] || {}).d | 0) || (a < b ? -1 : 1)).slice(0, 3); }
export function loadLoadout() { try { const v = JSON.parse(localStorage.getItem('atq.tdm.load') || 'null'); if (v && GUNS.some(g => g.id === v.gun) && Array.isArray(v.ks) && v.ks.length === 3 && v.ks.every(k => SK[k])) return v; } catch (e) { /* ls */ } return { gun: DEFAULT_LOAD.gun, ks: DEFAULT_LOAD.ks.slice() }; }
function saveLoadout(v) { try { localStorage.setItem('atq.tdm.load', JSON.stringify(v)); } catch (e) { /* ls */ } }
// ray vs standing body (capsule) + head (sphere), from the feet
function rayCapsule(ray, bx, by, bz, y0, y1, r) { const O = ray.origin, D = ray.direction; const wx = O.x - bx, wy = O.y - (by + y0), wz = O.z - bz; const L = y1 - y0;
  const b = D.y, d = D.x * wx + D.y * wy + D.z * wz, e = wy, den = 1 - b * b; let s = den > 1e-6 ? (e - b * d) / den : e; s = Math.max(0, Math.min(L, s)); const t = Math.max(0, s * b - d);
  const px = O.x + D.x * t - bx, py = O.y + D.y * t - (by + y0 + s), pz = O.z + D.z * t - bz; const dist = Math.hypot(px, py, pz); if (dist > r) return null; return Math.max(0, t - Math.sqrt(Math.max(0, r * r - dist * dist))); }
function raySphere(ray, cx, cy, cz, r) { const O = ray.origin, D = ray.direction; const ox = O.x - cx, oy = O.y - cy, oz = O.z - cz; const b = ox * D.x + oy * D.y + oz * D.z, c = ox * ox + oy * oy + oz * oz - r * r; const h = b * b - c; if (h < 0) return null; const t = -b - Math.sqrt(h); return t >= 0 ? t : null; }
const GUNCACHE = new Map(); /* one gun mesh per kind for the whole app session (bots hold clones that share it: never disposed, never duplicated) */
function gunFor(id) { let g = GUNCACHE.get(id); if (!g) { try { g = weaponMesh(id); g.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.geometry) o.geometry.userData.shared = true; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m) m.userData.shared = true; } }); } catch (e) { g = new THREE.Group(); } GUNCACHE.set(id, g); } return g.clone(true); }

const CSS = `
body.mptdm #pvpFeed,body.mptdm #mwPill,body.mptdm #wbar,body.mptdm #obj{display:none!important}
#tdTop{position:absolute;left:50%;top:max(4px,env(safe-area-inset-top));transform:translateX(-50%);z-index:31;display:flex;align-items:center;gap:6px;font-family:system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:auto;cursor:pointer}
#tdTop .tm{display:flex;align-items:center;gap:6px;min-width:112px;padding:3px 8px;border-radius:9px;background:#0009;border:2px solid transparent}#tdTop .tm.me{border-color:#fff8}
#tdTop .tm b{font:900 22px/1 system-ui;min-width:28px;text-align:center}#tdTop .tm i{font-style:normal;font:900 11px system-ui;letter-spacing:1px}
#tdTop .bar{position:relative;flex:1;height:6px;border-radius:3px;background:#fff3;overflow:hidden;min-width:44px}#tdTop .bar span{position:absolute;left:0;top:0;bottom:0;border-radius:3px}
#tdTop .R b,#tdTop .R i{color:#ff8a80}#tdTop .R .bar span{background:#e53935}#tdTop .B b,#tdTop .B i{color:#82b1ff}#tdTop .B .bar span{background:#1e88e5}#tdTop .B{flex-direction:row-reverse}
#tdTop .clk{font:900 17px/1 system-ui;padding:4px 8px;border-radius:9px;background:#000b;min-width:54px;text-align:center}#tdTop .clk small{display:block;font:700 9px system-ui;opacity:.8;margin-top:1px}
#tdBan{position:absolute;left:50%;top:58px;transform:translateX(-50%);z-index:32;pointer-events:none;display:none;padding:5px 16px;border-radius:10px;font:900 15px system-ui;letter-spacing:1px;color:#fff;text-shadow:0 1px 2px #000;white-space:nowrap}
#tdBan.f{background:linear-gradient(90deg,#0d47a1e6,#1e88e5e6)}#tdBan.e{background:linear-gradient(90deg,#b71c1ce6,#e53935e6)}#tdBan.n{background:#000c}
#tdCount{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:32;pointer-events:none;display:none;text-align:center;color:#fff;font-family:system-ui;text-shadow:0 3px 6px #000}
#tdCount b{display:block;font:900 64px/1 system-ui}#tdCount span{font:800 15px system-ui;letter-spacing:2px}
#tdFeed{position:absolute;right:max(8px,env(safe-area-inset-right));top:48px;z-index:31;display:flex;flex-direction:column;gap:2px;align-items:flex-end;pointer-events:none;max-width:250px}
#tdFeed div{background:#000a;color:#fff;font:700 11px system-ui;padding:2px 8px;border-radius:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:250px}#tdFeed .R{color:#ff8a80}#tdFeed .B{color:#82b1ff}#tdFeed .Z{color:#9ccc65}#tdFeed i{font-style:normal;opacity:.85;margin:0 4px}#tdFeed .me{border:1px solid #ffd54f}
#tdHit{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;z-index:29;pointer-events:none;opacity:0;transition:opacity .12s}
#tdHit:before,#tdHit:after{content:'';position:absolute;left:12px;top:-2px;width:2.5px;height:30px;background:#fff;box-shadow:0 0 2px #000;transform:rotate(45deg)}#tdHit:after{transform:rotate(-45deg)}#tdHit.k:before,#tdHit.k:after{background:#ff3b30}#tdHit.on{opacity:1}
#tdPop{position:absolute;left:50%;top:calc(50% + 34px);transform:translateX(-50%);z-index:29;pointer-events:none;font:900 15px system-ui;color:#ffd54f;text-shadow:0 2px 3px #000;opacity:0;transition:opacity .25s}#tdPop.on{opacity:1}
#tdMap{position:absolute;left:max(8px,env(safe-area-inset-left));top:max(52px,calc(env(safe-area-inset-top) + 48px));z-index:30;width:96px;height:96px;border-radius:50%;border:2px solid #fff6;background:#0a0f14c0;overflow:hidden;pointer-events:none}
#tdMap canvas{width:96px;height:96px;display:block}
#tdKs{position:absolute;right:max(8px,env(safe-area-inset-right));top:calc(50% - 112px);z-index:31;display:flex;flex-direction:column;gap:8px;pointer-events:auto}
#tdKs button{position:relative;width:58px;height:58px;border-radius:50%;border:2px solid #fff5;background:#14171cd9;color:#fff;font:22px/1 system-ui;padding:0;touch-action:manipulation}
#tdKs button .pp{position:absolute;left:50%;bottom:3px;transform:translateX(-50%);display:flex;gap:2px}#tdKs button .pp span{width:5px;height:5px;border-radius:50%;background:#fff4}#tdKs button .pp span.f{background:#ffd54f}
#tdKs button small{position:absolute;right:-2px;top:-4px;font:900 10px system-ui;background:#000c;border-radius:7px;padding:1px 4px}
#tdKs button.rd{border-color:#ffd54f;background:#5a4300e6;box-shadow:0 0 14px #ffd54f,0 0 4px #ffd54f inset;animation:tdGlow 1s infinite alternate}#tdKs button.used{opacity:.5}
@keyframes tdGlow{from{box-shadow:0 0 6px #ffd54f}to{box-shadow:0 0 18px #ffd54f}}
#tdBar{position:absolute;left:calc(50% + 70px);bottom:12px;transform:translateX(-50%);z-index:32;display:flex;gap:8px}
#tdBar button{min-width:58px;height:58px;border-radius:16px;border:2px solid #fff7;background:#16181cd9;color:#fff;font:800 11px/1.1 system-ui;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 6px;touch-action:manipulation}#tdBar button b{font-size:20px;line-height:1.1}
#tdBoard,#tdLoad,#tdRes,#tdTip{position:fixed;inset:0;z-index:300;display:none;align-items:center;justify-content:center;background:#05060ab8;font-family:system-ui;color:#fff}
#tdBoard .card,#tdLoad .card,#tdRes .card,#tdTip .card{background:linear-gradient(#20232b,#15171c);border:1px solid #fff3;border-radius:18px;padding:10px 14px;min-width:min(560px,94vw);max-width:96vw;max-height:90vh;overflow:auto;box-sizing:border-box}
#tdBoard .cols{display:flex;gap:10px}#tdBoard .col{flex:1;min-width:0}#tdBoard h3{margin:0 0 4px;font:900 15px system-ui}#tdBoard .R h3{color:#ff8a80}#tdBoard .B h3{color:#82b1ff}
#tdBoard table{width:100%;border-collapse:collapse;font:700 12px system-ui}#tdBoard td{padding:3px 4px;border-bottom:1px solid #fff1;white-space:nowrap}#tdBoard td.n{max-width:120px;overflow:hidden;text-overflow:ellipsis}#tdBoard tr.me td{color:#ffd54f}
#tdBoard .mute{min-width:54px;height:30px;border-radius:9px;border:1px solid #fff5;background:#2b2f37;color:#fff;font:800 11px system-ui}#tdBoard .mute.on{background:#7f1d1d}
#tdBoard .row,#tdLoad .row,#tdRes .row,#tdTip .row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px}
#tdBoard .row button,#tdLoad .row button,#tdRes .row button,#tdTip .row button{min-height:54px;min-width:120px;padding:6px 16px;border-radius:14px;border:2px solid #fff6;background:#2b2f37;color:#fff;font:900 15px system-ui}
#tdRes .row button.go,#tdLoad .row button.go,#tdTip .row button.go{background:#c62828;border-color:#ffab91}
#tdLoad h2,#tdRes h2,#tdTip h2{margin:0 0 6px;text-align:center;font:900 20px system-ui}#tdLoad .sub{font:800 12px system-ui;opacity:.85;margin:6px 0 4px}
#tdLoad .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#tdLoad .grid button{min-height:54px;border-radius:12px;border:2px solid #fff3;background:#23262e;color:#fff;font:800 13px system-ui;padding:4px 6px;text-align:left}
#tdLoad .grid button small{display:block;font:600 10px system-ui;opacity:.8}#tdLoad .grid button.on{border-color:#ffd54f;background:#4a3d10}
#tdRes .win{text-align:center;font:900 26px system-ui;margin-bottom:2px}#tdRes .sc{text-align:center;font:800 14px system-ui;opacity:.9}#tdRes table{width:100%;border-collapse:collapse;font:700 12px system-ui;margin-top:6px}#tdRes td{padding:3px 6px;border-bottom:1px solid #fff1}#tdRes tr.me td{color:#ffd54f}
#tdRes .rw{display:flex;justify-content:center;gap:14px;margin-top:8px;font:900 18px system-ui}#tdRes .rw .c{color:#7dff8a}#tdRes .rw .x{color:#82b1ff}#tdRes .nx{text-align:center;font:600 12px system-ui;opacity:.8;margin-top:4px}
#tdTip ul{margin:4px 0;padding-left:20px;font:700 14px/1.5 system-ui}#tdTip .card{max-width:520px}
#tdPick{position:fixed;inset:0;z-index:290;display:none;align-items:center;justify-content:center;background:#0008}
body.mptdm .chatui{transform:scale(.85);transform-origin:left bottom}
`;

export function attachTdm(ctx) {
  const { scene, net, me, remotes, col, toast, aud, bag } = ctx; const mount = ctx.root;
  const now = () => performance.now();
  const SFX = createTdmSfx(() => aud && aud.ctx);
  const sfxAt = (name, x, z, v = 1, gap) => { const d = x == null ? 0 : Math.hypot(x - me.x, z - me.z); SFX.play(name, v * (1 - Math.min(.92, d / 50)), gap); };
  let on = false, left = false, MAP = null, lib = null, keep = null, G = null; let grid = null;
  const R = { n: 0, ph: 'off', end: 0, map: 'studio', tm: {}, sc: { R: 0, B: 0 }, st: {}, win: null, top: [], bots: [] };
  const FX = { uav: { R: 0, B: 0 }, cuav: { R: 0, B: 0 }, bait: { tm: null, until: 0 } };
  const active = new Map(); // human id -> last heard
  const BOT = new Map(), ZED = new Map(), SENT = new Map(), DRONE = new Map(); // id -> actor
  const stats = { recv: 0, sent: 0, hits: 0, kills: 0, deaths: 0, zk: 0, botKills: 0, zSpawned: 0, streaks: [], booms: 0, pays: [], hostTicks: 0 };
  let load = loadLoadout(); let ks = 0, ready = [], usedLife = new Set(), lastHit = null, lastHp = 100, lastDmgT = 0, paidMatch = -1, firstTip = false;
  const myId = () => net.id;
  const humans = () => [myId(), ...[...active.keys()].filter(id => id !== myId() && net.peers && net.peers.has(id))].sort();
  const isHost = () => humans()[0] === myId();
  const teamOf = id => R.tm[id] || null;
  const myTeam = () => R.tm[myId()] || 'R';
  const isBot = id => typeof id === 'string' && id.startsWith('tb');
  const isZed = id => typeof id === 'string' && id.startsWith('tz');
  const send = e => { stats.sent++; try { net.evt(e); } catch (err) { /* net */ } };
  const nameOf = id => { if (id === myId()) return ctx.myName() || 'You'; if (id === 'z') return 'Zombie'; const b = R.bots.find(q => q.id === id); if (b) return b.name; const r = remotes.get(id); if (r && r.name) return r.name; const p = net.peers && net.peers.get(id); return (p && p.name) || 'Player'; };
  const peerS = id => { const p = net.peers && net.peers.get(id); return (p && p.s) || {}; };
  const floorY = () => (MAP && MAP.floorY) || 0;
  const playing = () => R.ph === 'play';
  // ---------- shared meshes (built once per visit, freed on exit) ----------
  function shared() {
    if (G) return G; const geo = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 10), disc: new THREE.CylinderGeometry(1, 1, 1, 14) }; const tex = [];
    const mk = (draw, w = 64, h = 64) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; tex.push(t); return t; };
    const glow = mk((x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(.4, 'rgba(255,190,80,.85)'); g.addColorStop(1, 'rgba(255,90,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    const fire = mk((x) => { const g = x.createRadialGradient(32, 32, 3, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(.3, 'rgba(255,170,40,.95)'); g.addColorStop(.7, 'rgba(160,40,10,.6)'); g.addColorStop(1, 'rgba(40,20,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    const chev = c => mk((x) => { x.fillStyle = c; x.strokeStyle = '#000'; x.lineWidth = 5; x.beginPath(); x.moveTo(10, 14); x.lineTo(54, 14); x.lineTo(32, 50); x.closePath(); x.stroke(); x.fill(); });
    const mat = { flash: new THREE.SpriteMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), blast: new THREE.SpriteMaterial({ map: fire, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      chevR: new THREE.SpriteMaterial({ map: chev(TCOL.R), transparent: true, depthTest: false, depthWrite: false }), chevB: new THREE.SpriteMaterial({ map: chev(TCOL.B), transparent: true, depthTest: false, depthWrite: false }),
      tracer: new THREE.LineBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: .85 }), dark: new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: .6, metalness: .5 }), metal: new THREE.MeshStandardMaterial({ color: '#8b939c', roughness: .4, metalness: .7 }),
      R: new THREE.MeshBasicMaterial({ color: TCOL.R }), B: new THREE.MeshBasicMaterial({ color: TCOL.B }) };
    const tracers = [], flashes = [], blasts = [];
    for (let i = 0; i < 16; i++) { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); const l = new THREE.Line(g, mat.tracer); l.frustumCulled = false; l.visible = false; l.userData.t = 0; scene.add(l); tracers.push(l); }
    for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(mat.flash); s.visible = false; s.scale.setScalar(.45); s.userData.t = 0; scene.add(s); flashes.push(s); }
    for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(mat.blast); s.visible = false; s.userData.t = 0; scene.add(s); blasts.push(s); }
    G = { geo, mat, tex, tracers, flashes, blasts, ti: 0, fi: 0, bi: 0 }; return G;
  }
  function freeShared() { if (!G) return; for (const l of G.tracers) { scene.remove(l); l.geometry.dispose(); } for (const s of G.flashes.concat(G.blasts)) scene.remove(s); for (const g of Object.values(G.geo)) g.dispose(); for (const m of Object.values(G.mat)) m.dispose(); for (const t of G.tex) t.dispose(); G = null; }
  function tracer(ox, oy, oz, ex, ey, ez) { if (!G) return; const l = G.tracers[G.ti++ % G.tracers.length]; const a = l.geometry.attributes.position; a.setXYZ(0, ox, oy, oz); a.setXYZ(1, ex, ey, ez); a.needsUpdate = true; l.visible = true; l.userData.t = .06; const f = G.flashes[G.fi++ % G.flashes.length]; f.position.set(ox, oy, oz); f.visible = true; f.userData.t = .05; }
  function blast(x, y, z, s = 3) { if (!G) return; const b = G.blasts[G.bi++ % G.blasts.length]; b.position.set(x, y + 1, z); b.scale.setScalar(.5); b.userData.t = .55; b.userData.s = s; b.visible = true; b.material.opacity = 1; }
  function fxTick(dt) { if (!G) return; for (const l of G.tracers) if (l.visible && (l.userData.t -= dt) <= 0) l.visible = false; for (const f of G.flashes) if (f.visible && (f.userData.t -= dt) <= 0) f.visible = false;
    for (const b of G.blasts) if (b.visible) { b.userData.t -= dt; const k = 1 - b.userData.t / .55; b.scale.setScalar(.5 + k * b.userData.s); if (b.userData.t <= 0) b.visible = false; } }
  // ---------- collision grid (static map colliders: bullets stop at walls, bot line of sight) ----------
  function buildGrid() { const C = 2, x0 = MAP.center.x - MAP.hw - 4, z0 = MAP.center.z - MAP.hd - 4, nx = Math.ceil((MAP.hw * 2 + 8) / C), nz = Math.ceil((MAP.hd * 2 + 8) / C); const cells = new Map();
    const list = (col.list || []).filter(c => c.active !== false && c.x1 > x0 && c.x0 < x0 + nx * C && c.z1 > z0 && c.z0 < z0 + nz * C);
    for (const c of list) { for (let i = Math.max(0, Math.floor((c.x0 - x0) / C)); i <= Math.min(nx - 1, Math.floor((c.x1 - x0) / C)); i++) for (let j = Math.max(0, Math.floor((c.z0 - z0) / C)); j <= Math.min(nz - 1, Math.floor((c.z1 - z0) / C)); j++) { const k = i * 4096 + j; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(c); } }
    grid = { C, x0, z0, nx, nz, cells, list }; }
  function solidPt(x, y, z) { if (!grid) return false; const i = Math.floor((x - grid.x0) / grid.C), j = Math.floor((z - grid.z0) / grid.C); const a = grid.cells.get(i * 4096 + j); if (!a) return false; const fy = floorY();
    for (const c of a) { if (c.active === false) continue; if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) { if (c.h == null || y < fy + c.h) return true; } } return false; }
  /** first wall hit along a ray (distance), or maxT */
  function clipRay(ray, maxT) { const o = ray.origin, d = ray.direction; for (let t = .5; t < maxT; t += .25) { if (solidPt(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)) return Math.max(.3, t - .1); } return maxT; }
  function los(x0, y0, z0, x1, y1, z1) { const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0); const n = Math.ceil(L / .4); for (let i = 1; i < n; i++) { const k = i / n; if (solidPt(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, z0 + (z1 - z0) * k)) return false; } return true; }
  const blocked = (x, z, r = .35) => { try { return !!col.hit(x, z, r); } catch (e) { return false; } };
  const inMap = (x, z, pad = .8) => !!MAP && Math.abs(x - MAP.center.x) < MAP.hw - pad && Math.abs(z - MAP.center.z) < MAP.hd - pad;
  function slide(a, dx, dz, r = .35) { const nx = a.x + dx, nz = a.z + dz; if (!blocked(nx, nz, r) && inMap(nx, nz)) { a.x = nx; a.z = nz; return true; } if (!blocked(nx, a.z, r) && inMap(nx, a.z)) { a.x = nx; return true; } if (!blocked(a.x, nz, r) && inMap(a.x, nz)) { a.z = nz; return true; } return false; }
  function freePoint(r) { for (let t = 0; t < 30; t++) { const x = MAP.center.x + (r() * 2 - 1) * (MAP.hw - 2), z = MAP.center.z + (r() * 2 - 1) * (MAP.hd - 2); if (!blocked(x, z, .6)) return { x, z }; } return { x: MAP.center.x, z: MAP.center.z }; }
