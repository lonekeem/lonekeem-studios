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
import { TDM_MAPS, TDM_ROTATION, tdmMap } from './tdmMaps.js';
import { createTdmSfx } from './tdmSfx.js';
import { showPodium } from '../podium.js';
import { createBotCrowd, turnToward, engageBand, engageStep, personalSpace } from '../botChars.js';
import { weaponMesh } from '../../game/chars.js';
import { WEAPONS, writeSave } from '../../game/data.js';
import { ITEMS } from './loot.js';
import { addXp } from '../../ui/survivorPass.js';
import { reportRankedResult } from '../ranked.js'; // RANKED-HOOK: report only, grantMatchRewards below stays the one payout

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
// ONE reward function for the mode (season pass, dailies and ranked hook here later).
// Cash goes through payCash, XP through addXp. Cosmetics are mode-specific and only granted once.
export const COSMETIC_REWARDS = [
  { id: 'jersey', n: 'Sport Jersey', need: 'play' },
  { id: 'varsity', n: 'Varsity Jacket', need: 'win' },
  { id: 'helmet', n: 'Rider Helmet', need: 'mvp' },
];
export function grantMatchRewards(o = {}) {
  const kind = o.kind || 'match'; const mode = o.mode || 'tdm';
  let cash = 0, xp = 0;
  if (kind === 'kill') { cash = TD.PAY_KILL; xp = TD.XP_KILL; }
  else if (kind === 'zkill') { cash = TD.PAY_ZK; xp = TD.XP_ZK; }
  else { cash = TD.PAY_MATCH + (o.won ? TD.PAY_WIN : 0) + (o.mvp ? 200 : 0); xp = TD.XP_MATCH + (o.won ? TD.XP_WIN : 0) + (o.mvp ? 80 : 0); }
  const why = mode + ' ' + kind;
  if (cash > 0 && typeof o.payCash === 'function') { try { o.payCash(cash, why); } catch (e) { /* wallet */ } }
  const xpAdd = typeof o.addXp === 'function' ? o.addXp : addXp;
  let xpGot = 0;
  if (xp > 0 && typeof xpAdd === 'function') { try { xpGot = xpAdd(xp, why) || 0; } catch (e) { xpGot = 0; } }
  const cosmetics = [];
  if (kind === 'match' && typeof window !== 'undefined' && window.__atq && window.__atq.save) {
    const sv = window.__atq.save; if (!Array.isArray(sv.cosmetics)) sv.cosmetics = [];
    for (const c of COSMETIC_REWARDS) {
      const ok = c.need === 'play' || (c.need === 'win' && o.won) || (c.need === 'mvp' && o.mvp);
      if (!ok || sv.cosmetics.includes(c.id)) continue;
      sv.cosmetics.push(c.id); cosmetics.push(c.n);
    }
    if (cosmetics.length) { try { writeSave(localStorage, sv); } catch (e) { /* save */ } }
  }
  if (kind === 'match') { try { reportRankedResult({ mode: 'tdm', won: !!o.won, kills: o.kills | 0, mvp: !!o.mvp }); } catch (e) { /* ranked */ } } /* RANKED-HOOK: once per match */
  const detail = { mode, kind, won: !!o.won, kills: o.kills | 0, mvp: !!o.mvp, cash, xp: xpGot || (xp > 0 ? xp : 0), cosmetics };
  try { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('atq:match-rewards', { detail })); } catch (e) { /* no window */ }
  return detail;
}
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
body.mptdm #pvpFeed,body.mptdm #mwPill,body.mptdm #wbar,body.mptdm #obj,body.mptdm #mini,body.mptdm .actTut,body.mptdm #townTutRing{display:none!important}
body.mptdm #hudr2 .rb{display:none!important}
body.mptdm #hudr2 .rb.td-exit{display:inline-flex!important}
#tdTop{position:absolute;left:50%;top:calc(78px + env(safe-area-inset-top));transform:translateX(-50%);z-index:31;display:flex;align-items:center;gap:6px;font-family:system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:auto;cursor:pointer}
#tdTop .tm{display:flex;align-items:center;gap:6px;min-width:112px;padding:3px 8px;border-radius:9px;background:#0009;border:2px solid transparent}#tdTop .tm.me{border-color:#fff8}
#tdTop .tm b{font:900 22px/1 system-ui;min-width:28px;text-align:center}#tdTop .tm i{font-style:normal;font:900 11px system-ui;letter-spacing:1px}
#tdTop .bar{position:relative;flex:1;height:6px;border-radius:3px;background:#fff3;overflow:hidden;min-width:44px}#tdTop .bar span{position:absolute;left:0;top:0;bottom:0;border-radius:3px}
#tdTop .R b,#tdTop .R i{color:#ff8a80}#tdTop .R .bar span{background:#e53935}#tdTop .B b,#tdTop .B i{color:#82b1ff}#tdTop .B .bar span{background:#1e88e5}#tdTop .B{flex-direction:row-reverse}
#tdTop .clk{font:900 17px/1 system-ui;padding:4px 8px;border-radius:9px;background:#000b;min-width:54px;text-align:center}#tdTop .clk small{display:block;font:700 9px system-ui;opacity:.8;margin-top:1px}
#tdBan{position:absolute;left:50%;top:calc(128px + env(safe-area-inset-top));transform:translateX(-50%);z-index:32;pointer-events:none;display:none;padding:5px 16px;border-radius:10px;font:900 15px system-ui;letter-spacing:1px;color:#fff;text-shadow:0 1px 2px #000;white-space:nowrap}
#tdBan.f{background:linear-gradient(90deg,#0d47a1e6,#1e88e5e6)}#tdBan.e{background:linear-gradient(90deg,#b71c1ce6,#e53935e6)}#tdBan.n{background:#000c}
#tdCount{position:absolute;left:50%;top:48%;transform:translate(-50%,-50%);z-index:32;pointer-events:none;display:none;text-align:center;color:#fff;font-family:system-ui;text-shadow:0 3px 6px #000}
#tdCount b{display:block;font:900 64px/1 system-ui}#tdCount span{font:800 15px system-ui;letter-spacing:2px}
#tdFeed{position:absolute;left:200px;top:calc(128px + env(safe-area-inset-top));z-index:31;display:flex;flex-direction:column;gap:2px;align-items:flex-start;pointer-events:none;max-width:220px}
#tdFeed div{background:#000a;color:#fff;font:700 11px system-ui;padding:2px 8px;border-radius:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:250px}#tdFeed .R{color:#ff8a80}#tdFeed .B{color:#82b1ff}#tdFeed .Z{color:#9ccc65}#tdFeed i{font-style:normal;opacity:.85;margin:0 4px}#tdFeed .me{border:1px solid #ffd54f}
#tdHit{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;z-index:29;pointer-events:none;opacity:0;transition:opacity .12s}
#tdHit:before,#tdHit:after{content:'';position:absolute;left:12px;top:-2px;width:2.5px;height:30px;background:#fff;box-shadow:0 0 2px #000;transform:rotate(45deg)}#tdHit:after{transform:rotate(-45deg)}#tdHit.k:before,#tdHit.k:after{background:#ff3b30}#tdHit.on{opacity:1}
#tdPop{position:absolute;left:50%;top:calc(50% + 34px);transform:translateX(-50%);z-index:29;pointer-events:none;font:900 15px system-ui;color:#ffd54f;text-shadow:0 2px 3px #000;opacity:0;transition:opacity .25s}#tdPop.on{opacity:1}
#tdMap{position:absolute;left:108px;top:max(6px,env(safe-area-inset-top));z-index:30;width:70px;height:70px;border-radius:50%;border:2px solid #fff6;background:#0a0f14c0;overflow:hidden;pointer-events:none}
#tdMap canvas{width:70px;height:70px;display:block}
#tdKs{position:absolute;left:168px;bottom:14px;z-index:31;display:flex;flex-direction:row;gap:8px;pointer-events:auto}
#tdKs button{position:relative;width:54px;height:54px;border-radius:50%;border:2px solid #fff5;background:#14171cd9;color:#fff;font:20px/1 system-ui;padding:0;touch-action:manipulation}
#tdKs button .pp{position:absolute;left:50%;bottom:3px;transform:translateX(-50%);display:flex;gap:2px}#tdKs button .pp span{width:5px;height:5px;border-radius:50%;background:#fff4}#tdKs button .pp span.f{background:#ffd54f}
#tdKs button small{position:absolute;right:-2px;top:-4px;font:900 10px system-ui;background:#000c;border-radius:7px;padding:1px 4px}
#tdKs button.rd{border-color:#ffd54f;background:#5a4300e6;box-shadow:0 0 14px #ffd54f,0 0 4px #ffd54f inset;animation:tdGlow 1s infinite alternate}#tdKs button.used{opacity:.5}
@keyframes tdGlow{from{box-shadow:0 0 6px #ffd54f}to{box-shadow:0 0 18px #ffd54f}}
#tdBar{position:absolute;left:calc(50% + 70px);bottom:12px;transform:translateX(-50%);z-index:32;display:flex;gap:8px}
#tdBar button{min-width:58px;height:58px;border-radius:16px;border:2px solid #fff7;background:#16181cd9;color:#fff;font:800 11px/1.1 system-ui;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 6px;touch-action:manipulation}#tdBar button b{font-size:20px;line-height:1.1}
#tdBoard,#tdLoad,#tdRes,#tdTip{position:fixed;inset:0;z-index:420;display:none;align-items:center;justify-content:center;background:#05060af2;font-family:system-ui;color:#fff}
#tdBoard .card,#tdLoad .card,#tdRes .card,#tdTip .card{background:linear-gradient(#20232b,#15171c);border:1px solid #fff3;border-radius:18px;padding:10px 14px;min-width:min(720px,96vw);max-width:96vw;max-height:88vh;overflow:auto;box-sizing:border-box;position:relative;z-index:1}
#tdBoard .cols{display:flex;gap:10px}#tdBoard .col{flex:1;min-width:0}#tdBoard h3{margin:0 0 4px;font:900 15px system-ui}#tdBoard .R h3{color:#ff8a80;background:#e5393526;border-radius:8px;padding:3px 8px}#tdBoard .B h3{color:#82b1ff;background:#1e88e526;border-radius:8px;padding:3px 8px}
#tdBoard table{width:100%;border-collapse:collapse;font:700 12px system-ui}#tdBoard td{padding:3px 4px;border-bottom:1px solid #fff1;white-space:nowrap}#tdBoard td.n{max-width:120px;overflow:hidden;text-overflow:ellipsis}#tdBoard tr.me td{color:#ffd54f}
#tdBoard .mute{min-width:54px;min-height:54px;border-radius:12px;border:1px solid #fff5;background:#2b2f37;color:#fff;font:800 13px system-ui;padding:0 8px}#tdBoard .mute.on{background:#7f1d1d}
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
body.mptdm #podBanner.top{top:78px !important}
body.mptdm #spToast{top:auto;bottom:78px}
`;

export function attachTdm(ctx) {
  const { scene, net, me, remotes, col, toast, aud, bag } = ctx; const mount = ctx.root;
  const now = () => performance.now();
  const SFX = createTdmSfx(() => aud && aud.ctx);
  const sfxAt = (name, x, z, v = 1, gap) => { const d = x == null ? 0 : Math.hypot(x - me.x, z - me.z); SFX.play(name, v * (1 - Math.min(.92, d / 50)), gap); };
  let on = false, left = false, MAP = null, mapId = '', lib = null, keep = null, G = null; let grid = null;
  const R = { n: 0, ph: 'off', end: 0, map: 'studio', tm: {}, sc: { R: 0, B: 0 }, st: {}, win: null, top: [], bots: [] };
  const FX = { uav: { R: 0, B: 0 }, cuav: { R: 0, B: 0 }, bait: { tm: null, until: 0 } };
  const active = new Map(); // human id -> last heard
  const BOT = new Map(), ZED = new Map(), SENT = new Map(), DRONE = new Map(); // id -> mesh / actor
  const zeds = [], figs = [], feedQ = []; const manualMute = new Set();
  const stats = { recv: 0, sent: 0, hits: 0, kills: 0, deaths: 0, zk: 0, botKills: 0, zSpawned: 0, streaks: [], booms: 0, pays: [], hostTicks: 0 };
  let load = loadLoadout(); let ks = 0, ready = [], usedLife = new Set(), lastHp = 100, lastDmgT = 0, paidMatch = -1;
  let snap = null, POD = null, loadOpen = false, tipOpen = false, voiceAll = false, killer = null, lastReward = null, banUntil = 0, lastDt = 0.016;
  let earned = { cash: 0, xp: 0, cos: [] }; let syncAcc = 0, cullAcc = 0, meAcc = 0;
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
    const mk = (draw, w = 64, h = 64) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keepCpu = true; tex.push(t); return t; };
    const glow = mk((x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(.4, 'rgba(255,190,80,.85)'); g.addColorStop(1, 'rgba(255,90,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    const fire = mk((x) => { const g = x.createRadialGradient(32, 32, 3, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(.3, 'rgba(255,170,40,.95)'); g.addColorStop(.7, 'rgba(160,40,10,.6)'); g.addColorStop(1, 'rgba(40,20,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    const chev = c => mk((x) => { x.fillStyle = c; x.strokeStyle = '#000'; x.lineWidth = 5; x.beginPath(); x.moveTo(10, 14); x.lineTo(54, 14); x.lineTo(32, 50); x.closePath(); x.stroke(); x.fill(); });
    const mat = { flash: new THREE.SpriteMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), blast: new THREE.SpriteMaterial({ map: fire, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      chevR: new THREE.SpriteMaterial({ map: chev(TCOL.R), transparent: true, depthTest: false, depthWrite: false }), chevB: new THREE.SpriteMaterial({ map: chev(TCOL.B), transparent: true, depthTest: false, depthWrite: false }),
      tracer: new THREE.LineBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: .85 }), dark: new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: .6, metalness: .5 }), metal: new THREE.MeshStandardMaterial({ color: '#8b939c', roughness: .4, metalness: .7 }),
      R: new THREE.MeshBasicMaterial({ color: TCOL.R }), B: new THREE.MeshBasicMaterial({ color: TCOL.B }),
      skin: new THREE.MeshStandardMaterial({ color: '#e0b090', roughness: .7 }), cloth: new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: .8 }),
      zed: new THREE.MeshStandardMaterial({ color: '#6d7a48', roughness: .85 }), zedDark: new THREE.MeshStandardMaterial({ color: '#3e4630', roughness: .9 }) };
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
  /* v1.9.263: exact box test (slab method) walked cell by cell over the map collider grid: a thin fence or wall can never be stepped over, and nothing is allocated.
     Same height rule as solidPt: a collider with h only blocks below floor + h (low cover you can shoot over). */
  function exactClip(ox, oy, oz, dx, dy, dz, t0, t1) {
    if (!grid) return t1; const C = grid.C, fy = floorY(); const sx = ox + dx * t0, sz = oz + dz * t0, ex = ox + dx * t1, ez = oz + dz * t1; let best = t1;
    const si = dx > 0 ? 1 : dx < 0 ? -1 : 0, sj = dz > 0 ? 1 : dz < 0 ? -1 : 0; if (!si && !sj) return solidPt(sx, oy + dy * t0, sz) ? t0 : t1;
    let i = Math.floor((sx - grid.x0) / C), j = Math.floor((sz - grid.z0) / C); const ie = Math.floor((ex - grid.x0) / C), je = Math.floor((ez - grid.z0) / C);
    const tdx = si ? Math.abs(C / dx) : Infinity, tdz = sj ? Math.abs(C / dz) : Infinity;
    let tmx = si > 0 ? t0 + ((i + 1) * C + grid.x0 - sx) / dx : si < 0 ? t0 + (i * C + grid.x0 - sx) / dx : Infinity, tmz = sj > 0 ? t0 + ((j + 1) * C + grid.z0 - sz) / dz : sj < 0 ? t0 + (j * C + grid.z0 - sz) / dz : Infinity;
    for (let n = 0; n < 600; n++) {
      const L = grid.cells.get(i * 4096 + j);
      if (L) for (let q = 0; q < L.length; q++) { const c = L[q]; if (c.active === false) continue;
        let ta = t0, tb = best;
        if (dx > -1e-9 && dx < 1e-9) { if (ox <= c.x0 || ox >= c.x1) continue; } else { let a = (c.x0 - ox) / dx, b = (c.x1 - ox) / dx; if (a > b) { const w = a; a = b; b = w; } if (a > ta) ta = a; if (b < tb) tb = b; if (ta > tb) continue; }
        if (dz > -1e-9 && dz < 1e-9) { if (oz <= c.z0 || oz >= c.z1) continue; } else { let a = (c.z0 - oz) / dz, b = (c.z1 - oz) / dz; if (a > b) { const w = a; a = b; b = w; } if (a > ta) ta = a; if (b < tb) tb = b; if (ta > tb) continue; }
        if (ta <= t0 + 1e-6) continue; /* starts inside this box: do not eat the shot */
        if (c.h != null && oy + dy * ta >= fy + c.h) continue;
        if (ta < best) best = ta; }
      if (i === ie && j === je) break;
      if (tmx < tmz) { if (tmx > best) break; i += si; tmx += tdx; } else { if (tmz > best) break; j += sj; tmz += tdz; }
    }
    return best < t1 ? Math.max(t0, best - .05) : t1;
  }
  /** first wall hit along a ray (distance), or maxT */
  function clipRay(ray, maxT) { const o = ray.origin, d = ray.direction; return exactClip(o.x, o.y, o.z, d.x, d.y, d.z, .3, maxT); }
  function los(x0, y0, z0, x1, y1, z1) { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz); if (L < 1e-4) return true; return exactClip(x0, y0, z0, dx / L, dy / L, dz / L, .05, L) >= L - .02; }
  const blocked = (x, z, r = .35) => { try { return !!col.hit(x, z, r); } catch (e) { return false; } };
  const inMap = (x, z, pad = .8) => !!MAP && Math.abs(x - MAP.center.x) < MAP.hw - pad && Math.abs(z - MAP.center.z) < MAP.hd - pad;
  function slide(a, dx, dz, r = .35) { const nx = a.x + dx, nz = a.z + dz; if (!blocked(nx, nz, r) && inMap(nx, nz)) { a.x = nx; a.z = nz; return true; } if (!blocked(nx, a.z, r) && inMap(nx, a.z)) { a.x = nx; return true; } if (!blocked(a.x, nz, r) && inMap(a.x, nz)) { a.z = nz; return true; } return false; }
  function freePoint(r) { for (let t = 0; t < 30; t++) { const x = MAP.center.x + (r() * 2 - 1) * (MAP.hw - 2), z = MAP.center.z + (r() * 2 - 1) * (MAP.hd - 2); if (!blocked(x, z, .6)) return { x, z }; } return { x: MAP.center.x, z: MAP.center.z }; }
  const D = {};
  const copyItems = src => { const o = {}; for (const k in src || {}) o[k] = src[k]; return o; };
  function snapshotBag() { if (!bag) return; snap = { items: copyItems(bag.items), pref: bag.pref || 'fists', mag: ctx.getMags ? ctx.getMags() : {} }; }
  function applyLoadout() {
    if (!snap || !bag) return; const cash = bag.count('cash'); bag.items = copyItems(snap.items); if (cash) bag.items.cash = cash; else delete bag.items.cash;
    const g = load.gun; if (!ITEMS[g]) return; if (!bag.count(g)) bag.give(g, 1); const ammo = ITEMS[g].ammo; if (ammo) bag.give(ammo, 200); bag.pref = g;
    try { ctx.primeMag && ctx.primeMag(g); } catch (e) { /* gun */ }
  }
  function holdBag() { if (!on || !snap || !bag) return null; const live = { items: copyItems(bag.items), pref: bag.pref }; const cash = bag.count('cash'); bag.items = copyItems(snap.items); if (cash) bag.items.cash = cash; else delete bag.items.cash; bag.pref = snap.pref; return live; }
  function releaseBag(live) { if (!live || !bag) return; bag.items = live.items; bag.pref = live.pref; }
  function restoreBag() { if (!snap || !bag) return; const cash = bag.count('cash'); bag.items = copyItems(snap.items); if (cash) bag.items.cash = cash; else delete bag.items.cash; bag.pref = snap.pref; try { ctx.setMags && ctx.setMags(snap.mag); } catch (e) { /* mag */ } try { ctx.rearm && ctx.rearm(); } catch (e) { /* gun */ } snap = null; }
  function pay(kind, extra) { const r = grantMatchRewards(Object.assign({ kind, mode: 'tdm', payCash: ctx.payCash }, extra || {})); earned.cash += r.cash || 0; earned.xp += r.xp || 0; if (r.cosmetics && r.cosmetics.length) earned.cos.push(...r.cosmetics); if (r.cash) stats.pays.push(r.cash); lastReward = r; return r; }
  const stOf = id => { if (!R.st[id]) R.st[id] = { k: 0, d: 0, zk: 0, hp: TD.HP }; return R.st[id]; };
  const combatants = () => [...humans(), ...R.bots.map(b => b.id)];
  function readyList(prog, picks, used) { const o = []; for (const id of picks || []) if (SK[id] && prog + 1e-4 >= SK[id].k && !(used && used.has && used.has(id))) o.push(id); return o; }
  function addProg(frac, who) { if (!who || who === myId()) { ks += frac; ready = readyList(ks, load.ks, usedLife); } else if (who) { who.ksN = (who.ksN || 0) + frac; who.ready = readyList(who.ksN, who.ks, who.used); } }
  function resetProg(who) { if (!who || who === myId()) { ks = 0; usedLife = new Set(); ready = []; } else { who.ksN = 0; who.used = new Set(); who.ready = []; } }
  function dropMesh(m) { if (!m) return; try { scene.remove(m); } catch (e) { /* gl */ } }
  function addBox(parent, mat, sx, sy, sz, x, y, z) { const m = new THREE.Mesh(G.geo.box, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = m.receiveShadow = false; parent.add(m); return m; }
  function actorMesh(tm, zed) {
    shared(); const g = new THREE.Group(); const teamMat = tm === 'B' ? G.mat.B : G.mat.R;
    if (zed) { addBox(g, G.mat.zed, .46, .72, .3, 0, .95, 0); addBox(g, G.mat.zedDark, .3, .28, .28, 0, 1.5, .06); addBox(g, G.mat.zed, .12, .5, .12, -.3, 1.12, .22); addBox(g, G.mat.zed, .12, .5, .12, .3, 1.12, .22); addBox(g, G.mat.zedDark, .15, .48, .15, -.12, .38, 0); addBox(g, G.mat.zedDark, .15, .48, .15, .12, .38, 0); }
    else { addBox(g, teamMat, .42, .58, .26, 0, 1.05, 0); addBox(g, G.mat.skin, .28, .28, .28, 0, 1.55, 0); addBox(g, G.mat.cloth, .15, .52, .15, -.12, .4, 0); addBox(g, G.mat.cloth, .15, .52, .15, .12, .4, 0); try { const gun = gunFor('rifle'); gun.traverse(o => { if (o.isMesh) o.castShadow = false; }); gun.position.set(.2, 1.02, .25); gun.scale.setScalar(.65); g.add(gun); } catch (e) { addBox(g, G.mat.dark, .08, .08, .5, .22, 1.05, .25); } const chev = new THREE.Sprite(tm === 'B' ? G.mat.chevB : G.mat.chevR); chev.position.set(0, 2.1, 0); chev.scale.set(.42, .42, 1); g.add(chev); }
    g.visible = false; scene.add(g); return g;
  }
  /* realistic bots: creator characters (men + women, random looks) holding a real rifle, with a team chevron over the head (botChars.js) */
  let crowd = null;
  function botFig(b) {
    if (!crowd) crowd = createBotCrowd({ scene, aud, salt: 777, gun: 'rifle' });
    const had = crowd.has(b.id);
    const F = crowd.get(b.id, { slot: parseInt(String(b.id).slice(2), 10) || 0, gun: b.gun || 'rifle', onReady: Fg => { shared(); const chev = new THREE.Sprite(b.tm === 'B' ? G.mat.chevB : G.mat.chevR); chev.position.set(0, 2.1, 0); chev.scale.set(.42, .42, 1); Fg.root.add(chev); } }); /* no placeholder body: the bot appears once its character is ready */
    F.root.visible = true; return F.root;
  }
  function botShot(b, tx, ty, tz) { b.sh = (b.sh | 0) + 1; if (crowd && crowd.fig(b.id) && crowd.fig(b.id).P) crowd.shoot(b.id, tx, ty, tz); else { const fy = floorY(); tracer(b.x, fy + 1.3, b.z, tx, ty, tz); sfxAt('sentry', b.x, b.z, .15, 80); } }
  function clearWorld() { for (const [id, m] of BOT) { if (crowd) crowd.drop(id); dropMesh(m); } BOT.clear(); for (const z of zeds) dropMesh(z.mesh); zeds.length = 0; for (const s of SENT.values()) dropMesh(s.mesh); SENT.clear(); for (const d of DRONE.values()) dropMesh(d.mesh); DRONE.clear(); }
  function spawnPointFor(id) {
    const tm = teamOf(id) || 'R'; const list = (MAP && MAP.spawns && MAP.spawns[tm] && MAP.spawns[tm].length) ? MAP.spawns[tm] : [freePoint(Math.random)];
    const ids = [...humans().filter(q => teamOf(q) === tm), ...R.bots.filter(b => b.tm === tm).map(b => b.id)];
    const i = Math.max(0, ids.indexOf(id)); return list[i % list.length];
  }
  function placeMe(p) { if (!p) return; me.x = p.x; me.z = p.z; me.ly = null; me.y = floorY(); me.ry = (MAP && MAP.yaw) ? MAP.yaw[myTeam()] || 0 : (myTeam() === 'R' ? Math.PI / 2 : -Math.PI / 2); if (me.av && me.av.root) { me.av.root.position.set(me.x, floorY(), me.z); me.av.root.rotation.y = me.ry; } try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ } }
  function zedMaxHp() { const gone = R.ph === 'play' ? TD.MATCH_S - Math.max(0, (R.end - now()) / 1000) : 0; return TD.Z_HP + Math.min(48, Math.floor(gone / 60) * 8); }
  function assignWorld() {
    clearWorld(); const ids = humans(); const tm = {}; ids.forEach((id, i) => { tm[id] = i % 2 ? 'B' : 'R'; }); if (ids.length === 1) tm[ids[0]] = 'R'; R.tm = tm; R.bots = [];
    let n = 0; for (const side of ['R', 'B']) { const have = ids.filter(id => tm[id] === side).length; for (let k = 0; k < TD.FILL - have; k++) { const id = 'tb' + n; R.bots.push({ id, name: BOT_NAMES[n % BOT_NAMES.length], tm: side, gun: 'rifle', ks: DEFAULT_LOAD.ks.slice(), x: 0, z: 0, ry: side === 'R' ? 1.57 : -1.57, hp: TD.HP, prot: TD.PROT, dead: 0, ksN: 0, ready: [], used: new Set(), cd: .8 + n * .05, skCd: 2 }); R.tm[id] = side; n++; } }
    const sideN = { R: 0, B: 0 };
    for (const b of R.bots) { const p = spawnPointFor(b.id); const i = sideN[b.tm]++; b.x = clamp(p.x + (i % 4) * 2.4 - 1.2, MAP.center.x - MAP.hw + 2, MAP.center.x + MAP.hw - 2); b.z = clamp(p.z + Math.floor(i / 4) * 2.4, MAP.center.z - MAP.hd + 2, MAP.center.z + MAP.hd - 2); const mesh = botFig(b); mesh.position.set(b.x, floorY(), b.z); mesh.rotation.y = b.ry; mesh.visible = true; BOT.set(b.id, mesh); }
    const spots = (MAP.zspawns && MAP.zspawns.length) ? MAP.zspawns : [freePoint(Math.random)]; const nz = clamp(Math.round((MAP.hw * MAP.hd) / 180), TD.Z_MIN, TD.Z_MAX); const step = Math.max(1, Math.floor(spots.length / nz));
    for (let i = 0; i < nz; i++) { const p = spots[(i * step) % spots.length]; const z = { id: 'tz' + i, x: p.x, z: p.z, home: { x: p.x, z: p.z }, ry: 0, hp: zedMaxHp(), dead: 0, cd: .6, mesh: actorMesh(null, true) }; z.mesh.position.set(z.x, floorY(), z.z); z.mesh.visible = true; zeds.push(z); ZED.set(z.id, z); stats.zSpawned++; }
  }
  function hurtables() {
    const o = []; if (me.dead <= 0) o.push({ id: myId(), x: me.x, z: me.z, tm: myTeam() });
    for (const b of R.bots) if (!(b.dead > 0)) o.push({ id: b.id, x: b.x, z: b.z, tm: b.tm });
    for (const z of zeds) if (!(z.dead > 0)) o.push({ id: z.id, x: z.x, z: z.z, tm: null, zed: 1 });
    for (const [id, r] of remotes) if (r) o.push({ id, x: r.x || 0, z: r.z || 0, tm: teamOf(id) });
    return o;
  }
  function nearestFoe(from, maxD) { let best = null, bd = maxD; for (const a of hurtables()) { if (a.zed || !a.tm || a.tm === from.tm) continue; const d = Math.hypot(a.x - from.x, a.z - from.z); if (d < bd) { bd = d; best = a; } } return best; }
  function nearestZed(from, maxD) { let best = null, bd = maxD; for (const z of zeds) { if (z.dead > 0) continue; const d = Math.hypot(z.x - from.x, z.z - from.z); if (d < bd) { bd = d; best = { id: z.id, x: z.x, z: z.z, d, zed: 1 }; } } return best; }
  function hpNow(id) { if (id === myId()) return me.dead > 0 ? 0 : me.hp; const b = R.bots.find(q => q.id === id); if (b) return b.dead > 0 ? 0 : b.hp; const z = zeds.find(q => q.id === id); if (z) return z.dead > 0 ? 0 : z.hp; const s = R.st[id]; return s ? s.hp : TD.HP; }
  function bodyHit(ray, x, y, z, maxT, zed) { const head = raySphere(ray, x, y + (zed ? 1.48 : 1.62), z, zed ? .2 : .18); const body = rayCapsule(ray, x, y, z, .25, zed ? 1.25 : 1.4, zed ? .4 : .36); if (head != null && head < maxT && (body == null || head <= body)) return { t: head, head: true }; if (body != null && body < maxT) return { t: body, head: false }; return null; }
  function rayHit(ray, maxT) {
    if (!on || !MAP || !ray) return null; let best = null, bd = maxT;
    const consider = (id, x, y, z, any) => { if (id === myId()) return; if (!any) { const tm = teamOf(id); if (tm && tm === myTeam()) return; } const h = bodyHit(ray, x, y, z, bd, isZed(id)); if (h) { bd = h.t; best = { id, t: h.t, head: h.head, x, y, z }; } };
    const fy = floorY(); for (const b of R.bots) if (!(b.dead > 0) && !(b.prot > 0)) consider(b.id, b.x, fy, b.z, false);
    for (const z of zeds) if (!(z.dead > 0)) consider(z.id, z.x, fy, z.z, true);
    for (const [id, r] of remotes) { if (!r) continue; if ((R.st[id] && R.st[id].prot) > 0) continue; consider(id, r.x || 0, r.y || fy, r.z || 0, false); }
    return best;
  }
  function feed(html, cls) { feedQ.push({ html, cls: cls || '', t: now() + 4500 }); if (feedQ.length > 5) feedQ.shift(); if (D.feed) D.feed.innerHTML = feedQ.map(f => '<div class="' + f.cls + '">' + f.html + '</div>').join(''); }
  function banner(text, cls) { if (!D.ban) return; D.ban.textContent = text; D.ban.className = cls || 'n'; D.ban.style.display = 'block'; banUntil = now() + 2400; }
  function flashHit(kill) { if (!D.hit) return; D.hit.className = kill ? 'k on' : 'on'; clearTimeout(flashHit._t); flashHit._t = setTimeout(() => { if (D.hit) D.hit.className = ''; }, kill ? 280 : 140); if (D.pop) { D.pop.textContent = kill ? 'KILL' : 'HIT'; D.pop.className = 'on'; clearTimeout(flashHit._p); flashHit._p = setTimeout(() => { if (D.pop) D.pop.className = ''; }, 500); } }
  function endMatch() { if (R.ph !== 'play') return; R.win = winnerOf(R.sc); R.top = topThree(R.st, combatants()); setPhase('pod', TD.POD_S); }
  function registerDeath(victim, by) {
    const S = stOf(victim); S.d = (S.d | 0) + 1; S.hp = 0;
    if (victim === myId()) { resetProg(myId()); stats.deaths++; }
    const b = R.bots.find(q => q.id === victim);
    if (b) { b.hp = 0; b.dead = TD.BOT_RESPAWN; b.prot = 0; resetProg(b); const m = BOT.get(b.id); if (m) m.visible = false; }
    const zKill = !by || by === 'z' || isZed(by); const kTeam = zKill ? null : teamOf(by); const vTeam = teamOf(victim);
    if (kTeam && vTeam && kTeam !== vTeam) {
      R.sc[kTeam] = (R.sc[kTeam] | 0) + 1; const ks0 = stOf(by); ks0.k = (ks0.k | 0) + 1;
      if (by === myId()) { addProg(1, myId()); pay('kill', { kills: ks0.k }); stats.kills++; }
      else { const kb = R.bots.find(q => q.id === by); if (kb) { addProg(1, kb); stats.botKills++; } }
      feed('<span class="' + kTeam + '">' + esc(nameOf(by)) + '</span><i>⚔</i><span class="' + (vTeam || '') + '">' + esc(nameOf(victim)) + '</span>', (by === myId() || victim === myId()) ? 'me' : '');
      SFX.play(by === myId() ? 'kill' : 'hit', .35, 40);
      if (isHost()) send({ t: 'tdk', by, to: victim, sc: { R: R.sc.R | 0, B: R.sc.B | 0 } });
      if (playing() && ((R.sc.R | 0) >= TD.WIN || (R.sc.B | 0) >= TD.WIN)) endMatch();
      return true;
    }
    feed('<span class="Z">Zombie</span><i>got</i>' + esc(nameOf(victim)), victim === myId() ? 'me' : '');
    if (isHost()) send({ t: 'tdk', by: by || 'z', to: victim, sc: { R: R.sc.R | 0, B: R.sc.B | 0 } });
    return false;
  }
  function registerZombieKill(by, z) {
    z.hp = 0; z.dead = TD.Z_RESPAWN; if (z.mesh) z.mesh.visible = false; stats.zk++; const S = stOf(by); S.zk = (S.zk | 0) + 1;
    if (by === myId()) { addProg(.5, myId()); pay('zkill', { kills: S.k | 0 }); } else { const b = R.bots.find(q => q.id === by); if (b) addProg(.5, b); }
    feed('<span class="' + (teamOf(by) || '') + '">' + esc(nameOf(by)) + '</span><i>🧟</i>', by === myId() ? 'me' : ''); SFX.play('zdie', .45, 90);
    if (isHost()) send({ t: 'tdzk', by, z: z.id });
  }
  function resolveHit(by, to, dmg) {
    if (!to || dmg <= 0) return; if (to === myId()) { if (me.dead > 0 || me.prot > 0) return; killer = by; try { ctx.hurt(dmg); } catch (e) { /* hurt */ } killer = null; return; }
    if (isZed(to)) { const z = zeds.find(q => q.id === to); if (!z || z.dead > 0) return; z.hp -= dmg; if (z.hp <= 0) registerZombieKill(by, z); return; }
    if (isBot(to)) { const b = R.bots.find(q => q.id === to); if (!b || b.dead > 0 || b.prot > 0) return; if (teamOf(by) && teamOf(by) === b.tm && !isZed(by)) return; b.hp -= dmg; if (b.hp <= 0) registerDeath(to, by); return; }
    if (teamOf(by) && teamOf(by) === teamOf(to) && !isZed(by)) return; const S = stOf(to); if (S.hp <= 0) return; S.hp -= dmg; if (S.hp <= 0) registerDeath(to, by);
  }
  function deal(by, to, dmg, head) { const d = Math.max(1, Math.round(dmg * (head ? 2 : 1))); if (isHost()) resolveHit(by, to, d); else send({ t: 'tdhit', by, to, d, h: head ? 1 : 0 }); }
  function onShot(hit, dmg) {
    if (!on || !playing() || !hit || me.dead > 0 || me.prot > 0 && false) return false; if (me.dead > 0) return false;
    stats.hits++; const before = hpNow(hit.id); deal(myId(), hit.id, dmg, !!hit.head); const killed = before > 0 && hpNow(hit.id) <= 0; flashHit(killed); SFX.play(killed ? 'kill' : 'hit', killed ? .7 : .4, 30);
    tracer(me.x, (me.y || floorY()) + 1.35, me.z, hit.x, floorY() + (hit.head ? 1.6 : 1.15), hit.z);
    send({ t: 'tdtr', o: [+me.x.toFixed(2), +((me.y || 0) + 1.35).toFixed(2), +me.z.toFixed(2)], e: [+hit.x.toFixed(2), +(floorY() + 1.2).toFixed(2), +hit.z.toFixed(2)], by: myId() });
    return true;
  }
  function onDie() { if (!on) return false; const by = killer || 'z'; if (playing()) registerDeath(myId(), by); else resetProg(myId()); pokeDead(); return true; }
  function takeRespawn() { if (!on || !MAP) return null; if (R.ph === 'pod' || R.ph === 'res') return { x: MAP.center.x, z: MAP.center.z + 2.2 }; return spawnPointFor(myId()); }
  function melee(reach, dmg) {
    if (!on || !playing() || me.dead > 0) return 0; const fx = Math.sin(me.ry), fz = Math.cos(me.ry); let n = 0;
    const swing = (id, x, z, prot, dead, any) => { if (dead || prot > 0 || id === myId()) return; if (!any && teamOf(id) === myTeam()) return; const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz); if (d > reach || d < .05) return; if ((dx * fx + dz * fz) / d < .15) return; onShot({ id, t: d, head: false, x, y: floorY(), z }, dmg); n++; };
    for (const b of R.bots) swing(b.id, b.x, b.z, b.prot, b.dead > 0, false); for (const z of zeds) swing(z.id, z.x, z.z, 0, z.dead > 0, true);
    for (const [id, r] of remotes) if (r) swing(id, r.x || 0, r.z || 0, 0, false, false); return n;
  }
  function boom(x, z, rad, dmg, by, tm) {
    stats.booms++; blast(x, floorY(), z, Math.min(8, rad)); sfxAt('boom', x, z, 1, 50); send({ t: 'tdboom', x: +x.toFixed(2), z: +z.toFixed(2), r: rad, by, tm }); if (!isHost()) return;
    const hits = []; for (const a of hurtables()) { if (a.tm && tm && a.tm === tm && !a.zed) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < rad) hits.push([a, d]); }
    for (const [a, d] of hits) deal(by, a.id, Math.max(8, dmg * (1 - d / rad)), false);
  }
  function fireStreak(id, tm, by, pos) {
    const sk = SK[id]; if (!sk) return; pos = pos || { x: me.x, z: me.z };
    if (id === 'uav') FX.uav[tm] = now() + (sk.dur || 15) * 1000;
    else if (id === 'cuav') FX.cuav[tm] = now() + (sk.dur || 15) * 1000;
    else if (id === 'bait') FX.bait = { tm: enemyOf(tm), until: now() + (sk.dur || 15) * 1000 };
    else if (id === 'drone') { const foe = nearestFoe({ x: pos.x, z: pos.z, tm, id: by }, 80) || { x: MAP.center.x + (tm === 'R' ? 8 : -8), z: MAP.center.z }; const mesh = new THREE.Mesh(G.geo.box, tm === 'B' ? G.mat.B : G.mat.R); mesh.scale.set(.4, .12, .4); mesh.castShadow = false; scene.add(mesh); const d = { id: 'dr' + DRONE.size, x: pos.x, z: pos.z, y: 5.5, tx: foe.x, tz: foe.z, tm, by, mesh }; DRONE.set(d.id, d); send({ t: 'tddr', id: d.id, x: pos.x, z: pos.z, tx: foe.x, tz: foe.z, on: 1, tm }); SFX.play('drone', .6, 80); }
    else if (id === 'sentry') { const mesh = new THREE.Group(); addBox(mesh, G.mat.dark, .4, .8, .4, 0, .4, 0); addBox(mesh, tm === 'B' ? G.mat.B : G.mat.R, .55, .18, .55, 0, .85, 0); scene.add(mesh); mesh.position.set(pos.x, floorY(), pos.z); const s = { id: 'sg' + SENT.size, x: pos.x, z: pos.z, tm, by, until: now() + (sk.dur || 30) * 1000, cd: .2, mesh }; SENT.set(s.id, s); send({ t: 'tdsen', id: s.id, x: pos.x, z: pos.z, tm, on: 1 }); SFX.play('sentry', .55, 80); }
    else if (id === 'strike') { const c = biggestCluster(tm) || nearestFoe({ x: pos.x, z: pos.z, tm, id: by }, 80) || { x: MAP.center.x, z: MAP.center.z }; SFX.play('jet', .65, 200); const bx = c.x, bz = c.z; setTimeout(() => { if (on) boom(bx, bz, 7.5, 95, by, tm); }, 650); }
  }
  function biggestCluster(tm) { const foes = hurtables().filter(a => a.tm && a.tm !== tm); let best = null, bn = 0; for (const a of foes) { const n = foes.filter(b => Math.hypot(a.x - b.x, a.z - b.z) < 8).length; if (n > bn) { bn = n; best = a; } } return best; }
  function useStreak(who, id) {
    if (!playing()) return false; const sk = SK[id]; if (!sk) return false; const mine = !who || who === myId();
    const prog = mine ? ks : (who.ksN || 0); const used = mine ? usedLife : who.used; if (prog < sk.k || (used && used.has && used.has(id))) return false;
    if (used && used.add) used.add(id); if (mine) ready = ready.filter(k => k !== id); else if (who.ready) who.ready = who.ready.filter(k => k !== id);
    const tm = mine ? myTeam() : who.tm; const pos = mine ? { x: me.x, z: me.z } : who; const by = mine ? myId() : who.id;
    fireStreak(id, tm, by, pos); if (mine) { banner(sk.n, tm === 'R' ? 'e' : 'f'); stats.streaks.push(id); } send({ t: 'tdks', id, by, tm }); return true;
  }
  function botsTick(dt) {
    const show = R.ph === 'play' || R.ph === 'lobby'; const fy = floorY();
    for (const b of R.bots) {
      const mesh = BOT.get(b.id);
      if (b.dead > 0) { b.dead -= dt; if (b.dead <= 0 && playing()) { const p = spawnPointFor(b.id); b.x = p.x; b.z = p.z; b.hp = TD.HP; b.prot = TD.PROT; b.dead = 0; } if (mesh) mesh.visible = false; continue; }
      if (b.prot > 0) b.prot = Math.max(0, b.prot - dt); b.cd -= dt; b.skCd = (b.skCd || 0) - dt;
      if (playing()) {
        if (b.ready && b.ready.length && b.skCd <= 0) { b.skCd = 4; useStreak(b, b.ready[b.ready.length - 1]); }
        const foe = nearestFoe(b, 30); const zz = nearestZed(b, 8); const tgt = (zz && (!foe || zz.d < foe.d && zz.d < 7)) ? zz : foe;
        if (tgt) { const dx = tgt.x - b.x, dz = tgt.z - b.z, d = Math.hypot(dx, dz) || 1; b.ry = turnToward(b.ry || 0, Math.atan2(dx, dz), dt, 14); { const st = engageStep(b, d, b.ry, dt, engageBand(b.gun || 'rifle'), d > 30 ? 4.2 : 3.1); slide(b, st[0], st[1], .34); } /* mid-range fight: close in when far, back off when close, strafe in between */ const seen = d < 26 && los(b.x, fy + 1.3, b.z, tgt.x, fy + 1.2, tgt.z); const ready = seen ? (crowd ? crowd.aim(b.id, tgt.x, fy + 1.15, tgt.z) : true) : false; /* raise the gun and hold aim before the first shot */ if (seen && ready && b.cd <= 0) { b.cd = .62; const hit = Math.random() > .38; if (hit) deal(b.id, tgt.id, 13, false); const mx = hit ? 0 : (Math.random() - .5) * 1.4; botShot(b, tgt.x + mx, fy + (hit ? 1.15 : .5 + Math.random() * 1.3), tgt.z + mx); } }
        else { b.ry += dt * .4; slide(b, Math.sin(b.ry) * 1.4 * dt, Math.cos(b.ry) * 1.4 * dt, .34); }
      }
      if (me.dead <= 0) { const ps = personalSpace(b.x, b.z, me.x, me.z, dt); if (ps) slide(b, ps[0], ps[1], .34); } /* nobody crowds the player */
      if (mesh) { mesh.position.set(b.x, fy, b.z); mesh.rotation.y = b.ry || 0; mesh.visible = show && !(b.dead > 0); }
    }
  }
  function zedsTick(dt) {
    const show = R.ph === 'play' || R.ph === 'lobby'; const fy = floorY();
    let pool = hurtables().filter(a => !a.zed);
    if (FX.bait.until > now() && FX.bait.tm) { const bias = pool.filter(a => a.tm === FX.bait.tm); if (bias.length) pool = bias; }
    for (const z of zeds) {
      if (z.dead > 0) { z.dead -= dt; if (z.dead <= 0 && playing()) { const p = z.home || freePoint(Math.random); z.x = p.x; z.z = p.z; z.hp = zedMaxHp(); z.dead = 0; } if (z.mesh) z.mesh.visible = false; continue; }
      let tgt = null, bd = 1e9; for (const a of pool) { const d = Math.hypot(a.x - z.x, a.z - z.z); if (d < bd) { bd = d; tgt = a; } }
      if (tgt && playing()) { const dx = tgt.x - z.x, dz = tgt.z - z.z, d = bd || 1; z.ry = Math.atan2(dx, dz); if (d > TD.Z_REACH) slide(z, dx / d * 1.65 * dt, dz / d * 1.65 * dt, .36); else { z.cd -= dt; if (z.cd <= 0) { z.cd = 1.15; sfxAt('zatk', z.x, z.z, .55, 120); deal(z.id, tgt.id, TD.Z_DMG, false); } } if (Math.random() < dt * .15) sfxAt('zgrowl' + (z.id.charCodeAt(2) % 3), z.x, z.z, .25, 900); }
      if (z.mesh) { z.mesh.position.set(z.x, fy + Math.abs(Math.sin(now() / 220 + z.x)) * .04, z.z); z.mesh.rotation.y = z.ry || 0; z.mesh.visible = show && !(z.dead > 0); }
    }
  }
  function gadgetsTick(dt) {
    const fy = floorY();
    for (const [id, s] of [...SENT]) { s.cd -= dt; if (now() > s.until || !playing()) { dropMesh(s.mesh); SENT.delete(id); send({ t: 'tdsen', id, on: 0 }); continue; } if (s.cd <= 0) { const tgt = nearestFoe(s, 22) || nearestZed(s, 16); if (tgt && los(s.x, fy + 1.1, s.z, tgt.x, fy + 1.1, tgt.z)) { s.cd = .34; deal(s.by, tgt.id, 16, false); tracer(s.x, fy + 1.15, s.z, tgt.x, fy + 1.1, tgt.z); sfxAt('sentry', s.x, s.z, .35, 50); send({ t: 'tdtr', o: [s.x, fy + 1.15, s.z], e: [tgt.x, fy + 1.1, tgt.z], by: s.id }); } } if (s.mesh) s.mesh.rotation.y += dt * 1.2; }
    for (const [id, d] of [...DRONE]) { const dx = d.tx - d.x, dz = d.tz - d.z, dist = Math.hypot(dx, dz) || 1; const step = Math.min(dist, 14 * dt); d.x += dx / dist * step; d.z += dz / dist * step; d.y = Math.max(1.4, d.y - dt * 1.1); if (d.mesh) d.mesh.position.set(d.x, fy + d.y, d.z); if (dist < 1.3 || d.y <= 1.45) { dropMesh(d.mesh); DRONE.delete(id); if (playing()) boom(d.x, d.z, 4.2, 70, d.by, d.tm); send({ t: 'tddr', id, on: 0 }); } }
  }
  function maybePayMatch() {
    if (paidMatch === R.n) return; if (R.ph !== 'pod' && R.ph !== 'res') return; paidMatch = R.n;
    const win = R.win || winnerOf(R.sc); if (!R.top.length) R.top = topThree(R.st, combatants()); const mine = stOf(myId());
    pay('match', { won: win !== 'D' && win === myTeam(), mvp: R.top[0] === myId(), kills: mine.k | 0, zk: mine.zk | 0 });
  }
  function showPod() {
    hidePod(); if (me.dead > 0) { try { ctx.respawn && ctx.respawn(); } catch (e) { /* up */ } }
    const ids = (R.top && R.top.length) ? R.top : topThree(R.st, combatants()); R.top = ids; const win = R.win || winnerOf(R.sc);
    const players = ids.map(id => { const s = R.st[id] || {}; let obj = null, P = null; if (id === myId() && me.av && me.av.root) { obj = me.av.root; P = me.av.motion || null; } else if (remotes.get(id) && remotes.get(id).av && remotes.get(id).av.root) { obj = remotes.get(id).av.root; P = remotes.get(id).av.motion || null; } else if (BOT.get(id)) { obj = BOT.get(id); obj.visible = true; } else { obj = actorMesh(teamOf(id) || 'R', false); obj.visible = true; figs.push(obj); } return { name: nameOf(id), k: s.k | 0, d: s.d | 0, zk: s.zk | 0, mvp: id === ids[0], team: teamOf(id), obj, P }; });
    const at = { x: MAP.center.x, y: floorY() + 9, z: MAP.center.z };
    try { POD = showPodium(scene, players, { at, color: TCOL[win] || '#ffd54f', title: win === 'D' ? 'DRAW' : (TNAME[win] || 'TEAM') + ' WINS', sub: (R.sc.R | 0) + '  –  ' + (R.sc.B | 0), mount: document.body, audioCtx: () => aud && aud.ctx, dur: TD.POD_S, bannerS: 0.45, confetti: 180 }); } catch (e) { console.warn('[tdm] podium', e); }
  }
  function hidePod() { if (POD) { try { POD.dispose(); } catch (e) { /* gl */ } POD = null; } for (const g of figs) dropMesh(g); figs.length = 0; }
  /* one map per match: the host picks, everybody builds the same one (studio arena + the four original maps) */
  function pickMap() { const pool = TDM_ROTATION.filter(id => id !== mapId && TDM_MAPS.some(m => m.id === id)); const list = pool.length ? pool : ['studio']; return list[Math.floor(Math.random() * list.length)]; }
  function buildMapNow(id) { const def = TDM_MAPS.find(m => m.id === id) || tdmMap('studio'); MAP = def.build({ scene, col, me, remotes, quality: 'low' }); mapId = def.id; buildGrid(); }
  function swapMap(id) {
    if (!on || !id || id === mapId || !TDM_MAPS.some(m => m.id === id)) return;
    if (MAP) { try { MAP.dispose(); } catch (e) { /* map */ } MAP = null; } grid = null;
    try { buildMapNow(id); } catch (e) { console.warn('[tdm] map swap', e); try { MAP = null; buildMapNow('studio'); } catch (e2) { console.warn('[tdm] map', e2); } }
    try { if (MAP) ctx.toast && ctx.toast('Map: ' + MAP.name, 2.6); } catch (e) { /* toast */ }
  }
  function setPhase(ph, sec) {
    const prev = R.ph; R.ph = ph; R.end = now() + Math.max(0, sec) * 1000;
    if (ph === 'lobby' && prev !== 'lobby') { if (isHost() && R.n > 0) swapMap(pickMap()); R.n++; R.sc = { R: 0, B: 0 }; R.st = {}; R.win = null; R.top = []; earned = { cash: 0, xp: 0, cos: [] }; paidMatch = -1; resetProg(myId()); assignWorld(); placeMe(spawnPointFor(myId())); me.hp = 100; me.prot = TD.PROT; banner('GET READY', 'n'); SFX.play('announce', .75, 200); if (D.res) D.res.style.display = 'none'; }
    if (ph === 'play') { banner('FIGHT', myTeam() === 'R' ? 'e' : 'f'); SFX.play('ready', .85, 200); me.prot = Math.max(me.prot || 0, TD.PROT); if (D.res) D.res.style.display = 'none'; }
    if (ph === 'pod') { R.win = R.win || winnerOf(R.sc); if (!R.top.length) R.top = topThree(R.st, combatants()); showPod(); SFX.play(R.win === 'D' ? 'announce' : (R.win === myTeam() ? 'victory' : 'defeat'), .9, 300); }
    if (ph === 'res') { hidePod(); maybePayMatch(); showResults(); }
    if (prev === 'pod' && ph !== 'pod') hidePod();
    if (isHost()) broadcast();
  }
  function broadcast() {
    const slim = {}; for (const id of combatants()) { const s = R.st[id]; if (s) slim[id] = { k: s.k | 0, d: s.d | 0, zk: s.zk | 0, hp: Math.ceil(s.hp || 0) }; }
    send({ t: 'tdr', map: mapId, n: R.n, ph: R.ph, left: Math.max(0, R.end - now()), sc: { R: R.sc.R | 0, B: R.sc.B | 0 }, tm: R.tm, st: slim, win: R.win, top: R.top, bots: R.bots.map(b => ({ id: b.id, name: b.name, tm: b.tm, gun: b.gun })) });
    send({ t: 'tdb', b: R.bots.map(b => [b.id, +b.x.toFixed(2), +b.z.toFixed(2), +((b.ry || 0).toFixed(2)), Math.ceil(b.hp), b.dead > 0 ? 1 : 0, b.sh | 0]), z: zeds.map(z => [z.id, +z.x.toFixed(2), +z.z.toFixed(2), +((z.ry || 0).toFixed(2)), Math.ceil(z.hp), z.dead > 0 ? 1 : 0]) });
  }
  function show(el, onn) { if (el) el.style.display = onn ? 'flex' : 'none'; }
  function buildDom() {
    if (!document.getElementById('td-css')) { const s = document.createElement('style'); s.id = 'td-css'; s.textContent = CSS; document.head.append(s); }
    const add = (tag, id, html, parent) => { const d = document.createElement(tag); d.id = id; if (html) d.innerHTML = html; (parent || mount).append(d); return d; };
    D.top = add('div', 'tdTop', '<div class="tm R"><i>RED</i><b id="tdSR">0</b><div class="bar"><span id="tdBR"></span></div></div><div class="clk"><span id="tdClk">00:06</span><small id="tdClkS">LOBBY</small></div><div class="tm B"><div class="bar"><span id="tdBB"></span></div><b id="tdSB">0</b><i>BLUE</i></div>');
    D.ban = add('div', 'tdBan', ''); D.count = add('div', 'tdCount', '<b>3</b><span>GET READY</span>'); D.feed = add('div', 'tdFeed', ''); D.hit = add('div', 'tdHit', ''); D.pop = add('div', 'tdPop', 'HIT');
    D.map = add('div', 'tdMap', ''); D.mapc = document.createElement('canvas'); D.mapc.width = D.mapc.height = 96; D.map.append(D.mapc);
    D.ks = add('div', 'tdKs', ''); D.bar = add('div', 'tdBar', '<button type="button" id="tdLoadBtn"><b>🎒</b>Loadout</button><button type="button" id="tdScoreBtn"><b>☰</b>Score</button><button type="button" id="tdVoiceBtn"><b>🎤</b>Team</button>');
    D.board = add('div', 'tdBoard', '<div class="card"></div>', document.body); D.load = add('div', 'tdLoad', '<div class="card"></div>', document.body); D.res = add('div', 'tdRes', '<div class="card"></div>', document.body); D.tip = add('div', 'tdTip', '<div class="card"></div>', document.body);
    D.top.addEventListener('click', () => openBoard(true));
    D.ks.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b && b.dataset.k) useStreak(myId(), b.dataset.k); });
    D.bar.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (b.id === 'tdLoadBtn') openLoad(true); else if (b.id === 'tdScoreBtn') openBoard(true); else if (b.id === 'tdVoiceBtn') { voiceAll = !voiceAll; b.innerHTML = voiceAll ? '<b>🔊</b>All' : '<b>🎤</b>Team'; voiceTick(true); SFX.play('tap', .4, 30); } });
    const stop = ev => ev.stopPropagation(); ['pointerdown', 'touchstart', 'mousedown'].forEach(t => { D.board.addEventListener(t, stop); D.load.addEventListener(t, stop); D.res.addEventListener(t, stop); D.tip.addEventListener(t, stop); D.bar.addEventListener(t, stop); D.ks.addEventListener(t, stop); });
  }
  function openLoad(onb) {
    loadOpen = !!onb; show(D.load, loadOpen); if (!loadOpen) return; const card = D.load.querySelector('.card'); const guns = GUNS.map(g => '<button type="button" data-g="' + g.id + '"' + (load.gun === g.id ? ' class="on"' : '') + '>' + esc(g.n) + '<small>' + esc(g.t) + '</small></button>').join('');
    const ksHtml = STREAKS.map(s => '<button type="button" data-s="' + s.id + '"' + (load.ks.includes(s.id) ? ' class="on"' : '') + '>' + s.ic + ' ' + esc(s.n) + '<small>' + s.k + ' kills · ' + esc(s.d) + '</small></button>').join('');
    card.innerHTML = '<h2>Loadout</h2><div class="sub">Pick a gun</div><div class="grid">' + guns + '</div><div class="sub">Pick 3 killstreaks</div><div class="grid">' + ksHtml + '</div><div class="row"><button type="button" class="go" id="tdLoadOk">Save</button><button type="button" id="tdLoadX">Close</button></div>';
    card.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.g) { load = { gun: b.dataset.g, ks: load.ks.slice() }; openLoad(true); } else if (b.dataset.s) { const id = b.dataset.s; let ks2 = load.ks.slice(); if (ks2.includes(id)) ks2 = ks2.filter(k => k !== id); else if (ks2.length < 3) ks2.push(id); load = { gun: load.gun, ks: ks2 }; openLoad(true); } else if (b.id === 'tdLoadOk') { if (load.ks.length === 3) { saveLoadout(load); applyLoadout(); resetProg(myId()); loadOpen = false; show(D.load, false); SFX.play('confirm', .5, 40); } } else if (b.id === 'tdLoadX') { load = loadLoadout(); loadOpen = false; show(D.load, false); } };
  }
  function showTip() {
    tipOpen = true; show(D.tip, true); const card = D.tip.querySelector('.card');
    card.innerHTML = '<h2>Team Deathmatch</h2><ul><li>Red versus Blue. First team to 50 kills wins.</li><li>The clock is 10 minutes. Most kills wins if nobody hits 50.</li><li>Zombies attack everyone. They pay a little and do not count toward 50.</li><li>Tap a glowing killstreak to use it. Dying resets that progress.</li></ul><div class="row"><button type="button" class="go" id="tdTipOk">OK</button></div>';
    card.querySelector('#tdTipOk').onclick = () => { tipOpen = false; show(D.tip, false); try { localStorage.setItem('atq.tdm.tip', '1'); } catch (e) { /* ls */ } SFX.play('confirm', .5, 40); };
  }
  function speaking(id) { try { const VC = ctx.vc && ctx.vc(); const s = VC && VC.state && VC.state(); if (!s) return false; if (id === myId()) return !!s.sp; const p = (s.peers || []).find(q => q.id === id); return !!(p && p.sp); } catch (e) { return false; } }
  function peerMuted(id) { try { const VC = ctx.vc && ctx.vc(); const s = VC && VC.state && VC.state(); const p = s && (s.peers || []).find(q => q.id === id); return !!(p && p.mute); } catch (e) { return false; } }
  function openBoard(onb) {
    show(D.board, !!onb); if (!onb) return; const card = D.board.querySelector('.card');
    const col = tm => { const ids = combatants().filter(id => teamOf(id) === tm).sort((a, b) => scoreOf(R.st[b]) - scoreOf(R.st[a])); const rows = ids.map(id => { const s = R.st[id] || {}; const meR = id === myId(); const human = !isBot(id); const mic = human && id !== myId() ? '<button type="button" class="mute' + (peerMuted(id) ? ' on' : '') + '" data-m="' + esc(id) + '">' + (peerMuted(id) ? 'Unmute' : 'Mute') + '</button>' : ''; return '<tr class="' + (meR ? 'me' : '') + '"><td class="n">' + (speaking(id) ? '🔊 ' : '') + esc(nameOf(id)) + (isBot(id) ? ' · bot' : '') + '</td><td>' + (s.k | 0) + '</td><td>' + (s.d | 0) + '</td><td>' + (s.zk | 0) + '</td><td>' + mic + '</td></tr>'; }).join(''); return '<div class="col ' + tm + '"><h3>' + TNAME[tm] + ' ' + (R.sc[tm] | 0) + '</h3><table><tr><td>Name</td><td>K</td><td>D</td><td>🧟</td><td></td></tr>' + rows + '</table></div>'; };
    card.innerHTML = '<div class="cols">' + col('R') + col('B') + '</div><div class="row"><button type="button" id="tdBoardX">Close</button></div>';
    card.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.id === 'tdBoardX') show(D.board, false); else if (b.dataset.m) { const id = b.dataset.m; const VC = ctx.vc && ctx.vc(); if (VC && VC.setPeerMute) { const next = !peerMuted(id); try { VC.setPeerMute(id, next); } catch (e) { /* vc */ } manualMute.add(id); } openBoard(true); } };
  }
  function showResults() {
    show(D.res, true); const card = D.res.querySelector('.card'); const win = R.win || winnerOf(R.sc); const mine = myTeam();
    const title = win === 'D' ? 'DRAW' : (win === mine ? 'YOU WIN' : 'YOU LOSE'); const ids = combatants().slice().sort((a, b) => scoreOf(R.st[b]) - scoreOf(R.st[a]));
    const rows = ids.map(id => { const s = R.st[id] || {}; return '<tr class="' + (id === myId() ? 'me' : '') + '"><td>' + esc(nameOf(id)) + '</td><td>' + (TNAME[teamOf(id)] || '') + '</td><td>' + (s.k | 0) + '</td><td>' + (s.d | 0) + '</td><td>' + (s.zk | 0) + '</td></tr>'; }).join('');
    const cos = (earned.cos || []).length ? '<div class="nx">Unlocked: ' + earned.cos.map(esc).join(' · ') + '</div>' : '<div class="nx">Cosmetics you already own stay in your closet.</div>';
    card.innerHTML = '<div class="win" style="color:' + (TCOL[win] || '#ffd54f') + '">' + title + '</div><div class="sc">Red ' + (R.sc.R | 0) + '  –  Blue ' + (R.sc.B | 0) + '</div><div class="rw"><span class="c">+$' + (earned.cash | 0) + '</span><span class="x">+' + (earned.xp | 0) + ' XP</span></div>' + cos + '<div class="row"><button type="button" class="go" id="tdAgain">Play Again</button><button type="button" id="tdLeave">Exit</button></div><div class="nx" id="tdNext">Next match soon</div><div style="max-height:42vh;overflow:auto"><table><tr><td>Name</td><td>Team</td><td>K</td><td>D</td><td>🧟</td></tr>' + rows + '</table></div>';
    card.querySelector('#tdAgain').onclick = () => { SFX.play('confirm', .5, 40); if (isHost()) setPhase('lobby', TD.LOBBY_S); else send({ t: 'tdme', a: 1 }); };
    card.querySelector('#tdLeave').onclick = () => { try { ctx.exitTown && ctx.exitTown(); } catch (e) { /* exit */ } };
  }
  function paintHud() {
    if (!D.top) return; const left = Math.max(0, (R.end - now()) / 1000); const sr = D.top.querySelector('#tdSR'), sb = D.top.querySelector('#tdSB'); if (sr) sr.textContent = String(R.sc.R | 0); if (sb) sb.textContent = String(R.sc.B | 0);
    const br = D.top.querySelector('#tdBR'), bb = D.top.querySelector('#tdBB'); if (br) br.style.width = Math.min(100, (R.sc.R | 0) / TD.WIN * 100) + '%'; if (bb) bb.style.width = Math.min(100, (R.sc.B | 0) / TD.WIN * 100) + '%';
    D.top.querySelector('.tm.R').classList.toggle('me', myTeam() === 'R'); D.top.querySelector('.tm.B').classList.toggle('me', myTeam() === 'B');
    const clk = D.top.querySelector('#tdClk'), sub = D.top.querySelector('#tdClkS'); if (clk) clk.textContent = R.ph === 'lobby' ? fmt(left) : fmt(left); if (sub) sub.textContent = R.ph === 'lobby' ? 'LOBBY' : R.ph === 'play' ? 'LIVE' : R.ph === 'pod' ? 'PODIUM' : 'RESULTS';
    if (D.count) { const showC = R.ph === 'lobby' && left <= 5 && !tipOpen && !loadOpen; D.count.style.display = showC ? 'block' : 'none'; if (showC) { D.count.querySelector('b').textContent = String(Math.max(1, Math.ceil(left))); if (Math.ceil(left) !== paintHud._s) { paintHud._s = Math.ceil(left); SFX.play('tick', .35, 80); } } }
    if (D.ban && banUntil && now() > banUntil) { D.ban.style.display = 'none'; banUntil = 0; }
    for (let i = feedQ.length - 1; i >= 0; i--) if (feedQ[i].t < now()) feedQ.splice(i, 1); if (D.feed && D.feed.childElementCount !== feedQ.length) D.feed.innerHTML = feedQ.map(f => '<div class="' + f.cls + '">' + f.html + '</div>').join('');
    const lb = D.bar && D.bar.querySelector('#tdLoadBtn'); if (lb) lb.style.display = (R.ph === 'lobby' || R.ph === 'res') ? '' : 'none';
    if (D.top) D.top.style.visibility = R.ph === 'pod' ? 'hidden' : 'visible';
    if (D.feed) D.feed.style.visibility = (R.ph === 'pod' || R.ph === 'res') ? 'hidden' : 'visible';
    if (D.ks) D.ks.style.visibility = (R.ph === 'pod' || R.ph === 'res' || !playing()) ? 'hidden' : 'visible';
    if (D.ks) { const sig = (load.ks || []).join(',') + '|' + Math.floor(ks * 2) + '|' + ready.join(',') + '|' + usedLife.size + '|' + (playing() ? 1 : 0); if (D.ks.dataset.sig !== sig) { D.ks.dataset.sig = sig; D.ks.innerHTML = (playing() ? load.ks : []).map(id => { const s = SK[id]; const onn = ready.includes(id); const used = usedLife.has(id); const pips = Array.from({ length: s.k }, (_, i) => '<span class="' + (i < Math.floor(ks) && !used ? 'f' : '') + '"></span>').join(''); return '<button type="button" data-k="' + id + '" class="' + (onn ? 'rd' : (used ? 'used' : '')) + '" aria-label="' + esc(s.n) + '">' + s.ic + '<small>' + s.k + '</small><div class="pp">' + pips + '</div></button>'; }).join(''); } }
    const hp = document.getElementById('hpTxt'); if (hp) hp.textContent = 'Health : ' + Math.ceil(Math.max(0, me.hp));
    const nx = document.getElementById('tdNext'); if (nx && R.ph === 'res') nx.textContent = 'Next match in ' + Math.max(0, Math.ceil(left)) + 's';
    drawMap();
  }
  function drawMap() {
    if (!D.mapc || !MAP) return; const g = D.mapc.getContext('2d'); const S = 96; g.clearRect(0, 0, S, S); g.fillStyle = '#101820'; g.beginPath(); g.arc(48, 48, 46, 0, 7); g.fill();
    const sc = 44 / Math.max(MAP.hw, MAP.hd); const X = x => 48 + (x - MAP.center.x) * sc, Z = z => 48 + (z - MAP.center.z) * sc;
    g.strokeStyle = '#ffffff33'; g.strokeRect(X(MAP.center.x - MAP.hw), Z(MAP.center.z - MAP.hd), MAP.hw * 2 * sc, MAP.hd * 2 * sc);
    const foe = enemyOf(myTeam()); const see = FX.uav[myTeam()] > now() && !(FX.cuav[foe] > now());
    if (FX.cuav[foe] > now()) { g.fillStyle = '#9ad1ff55'; for (let i = 0; i < 18; i++) g.fillRect(10 + (i * 37) % 76, 12 + (i * 19) % 72, 10, 2); }
    const dot = (x, z, c, r) => { g.fillStyle = c; g.fillRect(X(x) - r, Z(z) - r, r * 2, r * 2); };
    for (const z of zeds) if (!(z.dead > 0)) dot(z.x, z.z, '#9ccc65', 2);
    for (const b of R.bots) if (!(b.dead > 0)) { if (b.tm === myTeam() || see) dot(b.x, b.z, b.tm === 'R' ? '#ff8a80' : '#82b1ff', 2.5); }
    for (const [id, r] of remotes) { const tm = teamOf(id); if (!tm || !r) continue; if (tm === myTeam() || see) dot(r.x || 0, r.z || 0, tm === 'R' ? '#ff8a80' : '#82b1ff', 3); }
    for (const s of SENT.values()) dot(s.x, s.z, '#ffd54f', 2);
    g.save(); g.translate(X(me.x), Z(me.z)); g.rotate(-(me.ry || 0)); g.fillStyle = '#ffe082'; g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 5); g.lineTo(0, 2); g.lineTo(-4, 5); g.closePath(); g.fill(); g.restore();
  }
  function voiceTick(force) {
    const VC = ctx.vc && ctx.vc(); if (!VC || !VC.setPeerMute) return; const all = voiceAll || R.ph === 'pod' || R.ph === 'res';
    for (const id of humans()) { if (id === myId() || manualMute.has(id)) continue; const enemy = teamOf(id) && teamOf(id) !== myTeam(); if (!enemy) continue; const want = !all; const key = id + ':' + (want ? 1 : 0); if (!force && voiceTick._m && voiceTick._m.get(id) === want) continue; (voiceTick._m = voiceTick._m || new Map()).set(id, want); try { VC.setPeerMute(id, want); } catch (e) { /* vc */ } }
  }
  function pokeDead() { const el = ctx.deadEl; if (!el) return; const nodes = el.querySelectorAll('div'); if (nodes[2] && !pokeDead._s) pokeDead._s = nodes[2].textContent; if (nodes[2]) nodes[2].textContent = 'Back at your team side…'; }
  function restoreDead() { const el = ctx.deadEl; if (!el || pokeDead._s == null) return; const nodes = el.querySelectorAll('div'); if (nodes[2]) nodes[2].textContent = pokeDead._s; }
  function markExit(onn) { for (const b of document.querySelectorAll('#hudr2 .rb')) if ((b.textContent || '').trim() === 'Exit') b.classList.toggle('td-exit', !!onn); }
  function cullTownZeds() { const Z = ctx.getZ && ctx.getZ(); if (!Z || !Z.zombies || !MAP) return; for (const z of Z.zombies) { if (!z || z.dead || !z.root) continue; const p = z.root.position; if (Math.abs(p.x - MAP.center.x) < MAP.hw + 22 && Math.abs(p.z - MAP.center.z) < MAP.hd + 22) { try { Z.hurt(z, 999999, { x: 1, z: 0 }, {}); } catch (e) { /* zed */ } } } }
  function applyRound(e) {
    const prev = R.ph; if (!isHost() && e.map && e.map !== mapId) { swapMap(e.map); try { placeMe(spawnPointFor(myId())); } catch (e2) { /* spawn */ } } R.n = e.n | 0; R.ph = e.ph || R.ph; R.end = now() + (+e.left || 0); if (e.sc) R.sc = { R: e.sc.R | 0, B: e.sc.B | 0 }; if (e.tm) R.tm = e.tm; if (e.st) R.st = e.st; R.win = e.win || null; R.top = e.top || R.top;
    if (!isHost() && Array.isArray(e.bots)) { const keep = new Map(R.bots.map(b => [b.id, b])); R.bots = e.bots.map(b => Object.assign(keep.get(b.id) || { hp: 100, dead: 0, x: MAP.center.x, z: MAP.center.z, ry: 0, ksN: 0, ready: [], used: new Set(), ks: DEFAULT_LOAD.ks.slice() }, b)); for (const b of R.bots) if (!BOT.get(b.id)) { const m = botFig(b); m.visible = true; BOT.set(b.id, m); } }
    if (prev !== R.ph) { if (R.ph === 'pod') showPod(); if (R.ph === 'res') { hidePod(); maybePayMatch(); showResults(); } if (prev === 'pod' && R.ph !== 'pod' && R.ph !== 'res') hidePod(); }
  }
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('td')) return false; stats.recv++; if (left) return true;
    if (e.t === 'tdon') { active.set(from, now()); if (!on) startMode(); if (isHost()) broadcast(); return true; }
    if (e.t === 'tdoff') { active.delete(from); if (isHost()) { delete R.tm[from]; } return true; }
    if (!on && (e.t === 'tdr' || e.t === 'tdme')) startMode(); if (!on) return true;
    if (from) active.set(from, now());
    if (e.t === 'tdr') { if (isHost() && from !== myId() && humans().length > 1 && String(myId()) < String(from)) { broadcast(); return true; } if (!isHost() || from !== myId()) applyRound(e); return true; }
    if (e.t === 'tdb' && !isHost()) {
      for (const row of e.b || []) { const b = R.bots.find(q => q.id === row[0]); if (!b) continue; b.x = +row[1]; b.z = +row[2]; b.ry = +row[3]; b.hp = +row[4]; b.dead = row[5] ? Math.max(b.dead, .01) : 0; if (row[6] != null) { const n = row[6] | 0; if (n > (b.sh | 0) && (b.sh | 0) > 0 && !row[5] && crowd) crowd.shoot(b.id, b.x + Math.sin(b.ry) * 14, floorY() + 1.1, b.z + Math.cos(b.ry) * 14); b.sh = n; } const m = BOT.get(b.id); if (m) { m.position.set(b.x, floorY(), b.z); m.rotation.y = b.ry; m.visible = !row[5] && (R.ph === 'play' || R.ph === 'lobby'); } }
      for (const row of e.z || []) { let z = zeds.find(q => q.id === row[0]); if (!z) { z = { id: row[0], x: +row[1], z: +row[2], ry: 0, hp: TD.Z_HP, dead: 0, cd: 1, mesh: actorMesh(null, true) }; zeds.push(z); } z.x = +row[1]; z.z = +row[2]; z.ry = +row[3]; z.hp = +row[4]; z.dead = row[5] ? 1 : 0; if (z.mesh) { z.mesh.position.set(z.x, floorY(), z.z); z.mesh.rotation.y = z.ry; z.mesh.visible = !row[5]; } }
      return true;
    }
    if (e.t === 'tdme') { if (e.a && isHost() && R.ph === 'res') setPhase('lobby', TD.LOBBY_S); return true; }
    if (e.t === 'tdhit' && isHost()) { resolveHit(e.by || from, e.to, e.d | 0); return true; }
    if (e.t === 'tdk') { if (!isHost() && e.by === myId()) { addProg(1, myId()); pay('kill'); stats.kills++; flashHit(true); } if (e.to === myId() && me.dead <= 0 && !isHost()) { killer = e.by; try { ctx.die && ctx.die(); } catch (err) { /* die */ } } if (e.sc && !isHost()) R.sc = { R: e.sc.R | 0, B: e.sc.B | 0 }; return true; }
    if (e.t === 'tdzk') { if (!isHost() && e.by === myId()) { addProg(.5, myId()); pay('zkill'); stats.zk++; } return true; }
    if (e.t === 'tdks') { if (from !== myId()) banner((SK[e.id] && SK[e.id].n) || 'Killstreak', e.tm === 'R' ? 'e' : 'f'); return true; }
    if (e.t === 'tdboom') { if (!isHost()) { blast(+e.x || 0, floorY(), +e.z || 0, Math.min(8, +e.r || 4)); sfxAt('boom', +e.x || 0, +e.z || 0, .8, 40); } return true; }
    if (e.t === 'tdtr' && Array.isArray(e.o) && Array.isArray(e.e)) { tracer(e.o[0], e.o[1], e.o[2], e.e[0], e.e[1], e.e[2]); return true; }
    if (e.t === 'tdsen' || e.t === 'tddr') return true;
    return true;
  }
  function update(dt) {
    if (!on || !MAP) return; lastDt = dt; fxTick(dt); if (crowd) { try { crowd.update(dt, me); } catch (e) { /* bots */ } } const left = (R.end - now()) / 1000;
    if (isHost()) { stats.hostTicks++; if (R.ph === 'lobby' && (loadOpen || tipOpen)) R.end = Math.max(R.end, now() + 1500); else if (left <= 0) { if (R.ph === 'lobby') setPhase('play', TD.MATCH_S); else if (R.ph === 'play') endMatch(); else if (R.ph === 'pod') setPhase('res', TD.RES_S); else if (R.ph === 'res') setPhase('lobby', TD.LOBBY_S); } if (playing()) { botsTick(dt); zedsTick(dt); gadgetsTick(dt); } else botsTick(0); }
    if (R.ph === 'pod' || R.ph === 'res') { for (const b of R.bots) { const m = BOT.get(b.id); if (m && !(R.ph === 'pod' && R.top && R.top.includes(b.id))) m.visible = false; } for (const z of zeds) if (z.mesh) z.mesh.visible = false; for (const s of SENT.values()) if (s.mesh) s.mesh.visible = false; for (const d of DRONE.values()) if (d.mesh) d.mesh.visible = false; }
    else if (playing()) { /* remote visuals are applied from tdb */ }
    if (me.hp < lastHp - .2) lastDmgT = now(); lastHp = me.hp;
    if (playing() && me.dead <= 0 && me.hp > 0 && me.hp < 100 && now() - lastDmgT > TD.REGEN_DELAY * 1000) me.hp = Math.min(100, me.hp + TD.REGEN * dt);
    if (MAP && R.ph !== 'pod') { const minX = MAP.center.x - MAP.hw + .7, maxX = MAP.center.x + MAP.hw - .7, minZ = MAP.center.z - MAP.hd + .7, maxZ = MAP.center.z + MAP.hd - .7; if (me.x < minX || me.x > maxX || me.z < minZ || me.z > maxZ) { me.x = clamp(me.x, minX, maxX); me.z = clamp(me.z, minZ, maxZ); } }
    if (bag && load && bag.pref !== load.gun) applyLoadout();
    cullAcc += dt; if (cullAcc > 1) { cullAcc = 0; cullTownZeds(); voiceTick(false); }
    syncAcc += dt; if (isHost() && syncAcc > .35) { syncAcc = 0; broadcast(); }
    meAcc += dt; if (meAcc > .25) { meAcc = 0; send({ t: 'tdme', x: +me.x.toFixed(2), z: +me.z.toFixed(2), ry: +((me.ry || 0).toFixed(2)), hp: Math.ceil(me.hp) }); }
    for (const id of [...active.keys()]) if (id !== myId() && (!net.peers || !net.peers.has(id)) && now() - active.get(id) > 8000) active.delete(id);
    try { if (MAP && MAP.updateRoofs) MAP.updateRoofs(me.x, me.z); } catch (e) { /* roofs */ }
    paintHud();
  }
  function camHook(cam) { if (!on || !POD || POD.done) return; try { POD.update(lastDt, cam); POD.camPose(cam); } catch (e) { /* pod */ } }
  function freezeMove() { return on && (R.ph === 'pod' || R.ph === 'res' || loadOpen || tipOpen); }
  function startMode() {
    if (on) return; on = true; shared(); try { SFX.preload(); } catch (e) { /* sfx */ }
    try { buildMapNow(isHost() ? pickMap() : 'studio'); } catch (e) { console.warn('[tdm] map', e); on = false; return; }
    snapshotBag(); applyLoadout(); if (!D.top) buildDom(); document.body.classList.add('mptdm'); markExit(true); active.set(myId(), now());
    let seen = false; try { seen = localStorage.getItem('atq.tdm.tip') === '1'; } catch (e) { seen = true; } if (!seen) showTip();
    if (isHost()) setPhase('lobby', TD.LOBBY_S); send({ t: 'tdon' }); if (seen) { try { toast('Team Deathmatch · Red vs Blue', 2.2); } catch (e) { /* toast */ } }
  }
  function stopMode() {
    if (!on && !MAP) return; on = false; hidePod(); clearWorld(); if (crowd) { try { crowd.dispose(); } catch (e) { /* bots */ } crowd = null; } for (const k of Object.keys(D)) { try { D[k].remove(); } catch (e) { /* dom */ } delete D[k]; }
    document.body.classList.remove('mptdm'); markExit(false); restoreDead();
    try { const VC = ctx.vc && ctx.vc(); if (VC && VC.setPeerMute && voiceTick._m) for (const [id, muted] of voiceTick._m) if (muted) VC.setPeerMute(id, false); } catch (e) { /* vc */ }
    if (MAP) { try { MAP.dispose(); } catch (e) { /* map */ } MAP = null; } mapId = ''; grid = null; freeShared();
    restoreBag(); Object.assign(R, { n: 0, ph: 'off', end: 0, tm: {}, sc: { R: 0, B: 0 }, st: {}, win: null, top: [], bots: [] }); active.clear();
    if (me.av && me.av.root) me.av.root.visible = true;
  }
  function dispose() { try { send({ t: 'tdoff' }); } catch (e) { /* net */ } left = true; stopMode(); try { const c = document.getElementById('td-css'); if (c) c.remove(); } catch (e) { /* css */ } }
  if (ctx.autoStart) setTimeout(() => { if (!left) startMode(); }, 60);
  return { TD, stats, R, onEvt, update, camHook, freezeMove, melee, rayHit, clipRay, onShot, onDie, takeRespawn, dispose, holdBag, releaseBag, active: () => on, isHost, prot: TD.PROT,
    start: () => { left = false; startMode(); }, stop: () => { send({ t: 'tdoff' }); left = true; stopMode(); },
    test: { setPhase: (ph, s) => { if (isHost()) setPhase(ph, s == null ? ({ lobby: TD.LOBBY_S, play: TD.MATCH_S, pod: TD.POD_S, res: TD.RES_S }[ph] || 5) : s); },
      awardKills: n => { let c = 0; for (let i = 0; i < (n | 0); i++) { const foe = R.bots.find(b => b.tm !== myTeam() && !(b.dead > 0)); if (!foe) break; if (registerDeath(foe.id, myId())) c++; } return c; },
      killZed: () => { const z = zeds.find(q => !(q.dead > 0)); if (z) registerZombieKill(myId(), z); return !!z; },
      useStreak: id => useStreak(myId(), id), addProg: n => addProg(+n || 1, myId()), finish: () => endMatch(),
      state: () => ({ ph: R.ph, sc: Object.assign({}, R.sc), ks, ready: ready.slice(), team: myTeam(), win: R.win, top: R.top.slice(), pref: bag && bag.pref, snapPref: snap && snap.pref, voiceAll, earned, stats, nBots: R.bots.length, nZ: zeds.length, map: MAP && MAP.stats, mapId, mapName: MAP && MAP.name }),
      load: () => load } };
}
