// INFECTION (Online Multiplayer mode, its own main-menu box). Lone Keem Studios — original code.
// Like Call of Duty Infected: one random player becomes the FIRST INFECTED (faster, claws + a lunge). Every survivor a zombie kills turns into
// a zombie too. The LAST SURVIVOR gets a buff (full health, more speed and damage). Survivors win if anyone is alive when the 4:00 timer runs out;
// the infected win when everyone has turned. Survivors use the game's own guns. Infected players wear a dripping green zombie skin over their
// own character with a green glow; an infected player's screen gets a green tint. Bots fill the room (survivors group up and camp a corner,
// zombies flank from different sides) so a round always starts, even solo.
// Host-authoritative rounds (lowest active player id): lobby -> countdown -> play (4 min) -> results (cash + XP + MVP) -> next round.
// Arena: a fenced block of downtown Quiet Falls around the spawn square (glowing green boundary walls). setInfectionStage(builder) lets a
// Prop Hunt stage builder (same API as buildPropHuntArena) be used instead later.
// Phone budget: shared materials/textures (built once per visit, freed on exit), no lights, zombie skins are cached material copies,
// bots reuse the game's normal avatar (max 5 bots, 4 on Low quality).
import * as THREE from 'three';
import { infShared, freeInfShared, zombify, makeBursts, createInfSfx, prewarmMaterials } from './infectionFx.js';
import { driveRemote } from '../motion.js';
import { randomLook } from '../look.js';
import { grantMatchRewards, INF_COSMETICS } from '../rewards.js';
export { isInfRoom } from './rooms.js';

export const INF = { LOBBY_S: 10, COUNT_S: 6, PLAY_S: 240, RES_S: 14, HP_S: 100, HP_Z: 120, CLAW: 50, CLAW_R: 1.9, LUNGE_CD: 2.4, LUNGE_V: 9, LUNGE_T: .32, ZSPEED: 1.32, LAST_SPEED: 1.18, LAST_DMG: 1.5,
  RESPAWN_S: 2.5, FILL_TO: 6, PAY_SURV: 300, PAY_WIN: 150, PAY_LAST: 250, PAY_INFECT: 75, PAY_KILL: 25, PAY_FIRST: 100, XP_ROUND: 60, XP_WIN: 60, BOT_DMG: 22 };
// a fenced block of downtown around the spawn square (overridable by a stage builder)
export const ARENA = { x: -6, z: 21.5, hw: 34, hd: 34 };
let STAGE = null; /** use a Prop Hunt stage builder (scene, { origin, quality }) => { group, colliders, hiderSpawns, hunterSpawn, dispose } */
export function setInfectionStage(builder, at) { STAGE = builder ? { builder, at: at || { x: -138, z: -104, hw: 28, hd: 28 } } : null; }
const BOT_NAMES = ['Rex', 'Nova', 'Juno', 'Ace', 'Milo', 'Sky', 'Bo', 'Kit', 'Zed', 'Lux'];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const CSS = `
#infTop{position:absolute;left:50%;top:max(4px,env(safe-area-inset-top));transform:translateX(-50%);z-index:31;text-align:center;pointer-events:none;font-family:system-ui,sans-serif;color:#fff;text-shadow:0 2px 4px #000c}
#infTop .t{font:900 28px/1 system-ui,sans-serif;letter-spacing:1px}#infTop .t.low{color:#ff5a4a}
#infTop .cnt{display:flex;gap:6px;justify-content:center;margin-top:3px}#infTop .cnt span{padding:2px 9px;border-radius:9px;font:900 12px system-ui;background:#0009}
#infTop .cnt .s{border:1px solid #6fb7ff;color:#cfe6ff}#infTop .cnt .z{border:1px solid #7dff5a;color:#c9ffb8}
#infRole{position:absolute;left:74px;top:8px;z-index:31;padding:4px 10px;border-radius:9px;font:900 13px system-ui;color:#fff;pointer-events:none;background:#1565c0cc}
#infRole.Z{background:#2e7d32dd;box-shadow:0 0 12px #7dff5a88}#infRole.W{background:#555c}#infRole.L{background:#f9a825ee;color:#1b1404}
#infFeed{position:absolute;right:10px;top:118px;z-index:31;display:flex;flex-direction:column;gap:3px;align-items:flex-end;pointer-events:none;max-width:250px}
#infFeed div{background:#000b;color:#fff;font:600 11px system-ui;padding:3px 8px;border-radius:8px;animation:infIn .25s ease-out}
#infFeed i{font-style:normal;color:#7dff5a;font-weight:900;margin:0 4px}#infFeed b.s{color:#9fd0ff}#infFeed b.z{color:#b6ff8a}
@keyframes infIn{from{transform:translateX(30px);opacity:0}to{transform:none;opacity:1}}
#infBanner{position:absolute;left:0;right:0;top:26%;z-index:40;text-align:center;pointer-events:none;font-family:system-ui,sans-serif;color:#fff}
#infBanner .b{display:inline-block;padding:8px 26px;font:900 34px/1.05 system-ui,sans-serif;letter-spacing:3px;text-transform:uppercase;background:linear-gradient(90deg,#0000,#000c 18%,#000c 82%,#0000);text-shadow:0 0 14px currentColor;animation:infBan 2.6s ease-out forwards}
#infBanner .b small{display:block;font:800 13px system-ui;letter-spacing:1px;text-transform:none;opacity:.9;margin-top:4px;text-shadow:none}
#infBanner .b.z{color:#8dff63}#infBanner .b.s{color:#8fd0ff}#infBanner .b.g{color:#ffd23a}#infBanner .b.r{color:#ff6a5a}
@keyframes infBan{0%{transform:scale(1.6);opacity:0}12%{transform:scale(1);opacity:1}80%{opacity:1}100%{opacity:0;transform:scale(.96)}}
#infCount{position:absolute;inset:0;z-index:39;display:flex;align-items:center;justify-content:center;pointer-events:none;font:900 96px system-ui;color:#fff;text-shadow:0 0 30px #7dff5a,0 4px 10px #000}
#infCount span{animation:infPop .9s ease-out}@keyframes infPop{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{opacity:.15}}
#infTint{position:absolute;inset:0;z-index:29;pointer-events:none;background:radial-gradient(ellipse at 50% 50%,#0000 45%,#2dff1a2e 75%,#0f5a08aa 100%);mix-blend-mode:normal}
#infTint.hurt{background:radial-gradient(ellipse at 50% 50%,#0000 40%,#ff1a1a55 100%)}
#infFlash{position:absolute;inset:0;z-index:41;pointer-events:none;background:radial-gradient(circle,#b6ff6a 0%,#2e9e1c 60%,#0a2a05 100%);opacity:0}
#infFlash.on{animation:infFl 1.2s ease-out}@keyframes infFl{0%{opacity:.95}100%{opacity:0}}
#infBar{position:absolute;left:calc(50% + 78px);bottom:12px;transform:translateX(-50%);z-index:32;display:flex;gap:6px}
#infBar button{position:relative;width:62px;height:62px;border-radius:50%;border:2px solid #b6ff8a;background:#123d10dd;color:#fff;font:800 9px/1.05 system-ui;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0;touch-action:manipulation;box-shadow:0 0 10px #7dff5a66}
#infBar button b{font-size:19px;line-height:1.1}#infBar button.cd{opacity:.45;box-shadow:none}
#infTip{position:absolute;left:50%;bottom:76px;transform:translateX(-50%);z-index:31;max-width:min(520px,80vw);background:#000c;border:1px solid #7dff5a88;border-radius:12px;padding:8px 14px;font:700 12.5px/1.35 system-ui;color:#eaffdf;text-align:center;pointer-events:none}
#infRes{position:fixed;inset:0;z-index:9650;display:none;align-items:center;justify-content:center;background:#030703e6;font-family:system-ui;color:#fff;padding:max(6px,env(safe-area-inset-top)) max(176px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}
#infRes .card{background:linear-gradient(#142014,#0b120b);border:2px solid #7dff5a77;border-radius:18px;padding:10px 16px;width:min(520px,100%);max-height:92vh;overflow:auto;box-shadow:0 0 30px #2dff1a33}
#infRes h2{margin:0;font:900 22px system-ui;text-align:center;letter-spacing:2px}#infRes .win{text-align:center;font:900 15px system-ui;margin:2px 0 6px}#infRes .win.z{color:#8dff63}#infRes .win.s{color:#8fd0ff}
#infRes .mvp{display:flex;align-items:center;justify-content:center;gap:8px;margin:2px 0 6px;font:800 13px system-ui}#infRes .mvp b{color:#ffd23a;font-size:15px}#infRes .mvp span{background:#ffd23a;color:#1b1404;border-radius:999px;padding:2px 8px;font:900 11px system-ui}
#infRes table{width:100%;border-collapse:collapse;font:600 12px system-ui}#infRes th{font:800 10px system-ui;opacity:.7;text-align:left;padding:2px 6px}#infRes td{padding:3px 6px;border-bottom:1px solid #fff1}#infRes .me td{color:#ffd23a}
#infRes .cash{text-align:center;font:900 18px system-ui;color:#7dff8a;margin:8px 0 2px}#infRes .nx{text-align:center;font:600 12px system-ui;opacity:.85}#infRes .gear{text-align:center;font:700 12px system-ui;margin:4px 0;color:#c9ffb8}#infRes .gear .new{color:#ffd34a;font-weight:900}#infRes .row{display:flex;gap:8px;justify-content:center;margin-top:8px}
#infRes button{min-height:54px;padding:8px 16px;border-radius:12px;border:2px solid #7dff5a88;background:#1e3a1c;color:#fff;font:800 13px system-ui}
#infCard{position:absolute;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;background:#0008;font-family:system-ui,sans-serif}
#infCard .c{width:min(420px,86vw);max-height:90%;overflow:auto;background:linear-gradient(#173017,#0b160b);border:2px solid #7dff5a;border-radius:18px;padding:12px 18px;color:#eaffdf;text-align:center;box-shadow:0 0 24px #46ff3a55}
#infCard h3{margin:0 0 6px;font:900 20px system-ui;letter-spacing:2px;color:#b6ff8a}#infCard p{margin:4px 0;font:600 14px/1.35 system-ui;text-align:left}
#infCard button{margin-top:8px;min-height:56px;width:100%;border-radius:14px;border:2px solid #b6ff8a;background:linear-gradient(#4fbf3a,#1f6e17);color:#fff;font:900 18px system-ui;letter-spacing:2px}
body.mpinf #wbar{display:none!important}
`;

export function attachInfection(ctx) {
  const { scene, net, me, remotes, col, toast, aud } = ctx; const mount = ctx.root;
  const now = () => performance.now();
  const SFX = createInfSfx(() => aud && aud.ctx); const sfxAt = (n, x, z, v = 1) => { const d = x == null ? 0 : Math.hypot(x - me.x, z - me.z); SFX.play(n, v * (1 - Math.min(.92, d / 40))); };
  let on = false; const A = Object.assign({}, ARENA); const P = { x: ARENA.x, z: ARENA.z, hw: ARENA.hw + 40, hd: ARENA.hd + 40 }; /* v1.9.261: P = the play area (fence + clamp), A = spawn / camp block */ let stageObj = null; const walls = [];
  const R = { n: 0, ph: 'off', end: 0, tm: {}, st: {}, win: null, first: null, last: null, bots: [] }; // tm: id -> 'S' survivor | 'Z' infected
  const active = new Map(); // human id -> last heard
  const st = { hp: INF.HP_S, dead: 0, lungeCd: 0, lungeT: 0, turnT: 0, hurtT: 0 };
  const stats = { recv: 0, sent: 0, infections: 0, zdowns: 0, claws: 0, lunges: 0, hits: 0, pays: [], xp: [], bursts: 0, botsBuilt: 0, botShots: 0 };
  const botAv = new Map(); let bursts = null; let tracers = []; let lastTick = -1, lastPh = '', lastN = -1, paidRound = -1, prevX = 0, prevZ = 0, roundKills = 0, roundInf = 0;
  const myId = () => net.id;
  const isFriendRoom = () => /^code-\d{4}$/.test(String(ctx.room || ''));
  const humans = () => [myId(), ...[...active.keys()].filter(id => id !== myId() && net.peers && net.peers.has(id))].sort();
  const isHost = () => humans()[0] === myId();
  const present = id => id === myId() || id.startsWith('bot') ? (id === myId() || !!R.bots.find(b => b.id === id)) : !!(net.peers && net.peers.has(id) && active.has(id));
  const team = id => R.tm[id] || 'W'; const myTeam = () => team(myId());
  const nameOf = id => { if (id === myId()) return ctx.myName() || 'You'; const b = R.bots.find(q => q.id === id); if (b) return b.name; const r = remotes.get(id); if (r && r.name) return r.name; const p = net.peers && net.peers.get(id); return (p && p.name) || 'Player'; };
  const send = e => { try { net.evt(e); stats.sent++; } catch (err) { /* net */ } };
  const alive = () => Object.keys(R.tm).filter(id => R.tm[id] === 'S' && present(id));
  const infected = () => Object.keys(R.tm).filter(id => R.tm[id] === 'Z' && present(id));
  const inP = (x, z, pad = 0) => x > P.x - P.hw + pad && x < P.x + P.hw - pad && z > P.z - P.hd + pad && z < P.z + P.hd - pad;
  const inA = (x, z, pad = 0) => x > A.x - A.hw + pad && x < A.x + A.hw - pad && z > A.z - A.hd + pad && z < A.z + A.hd - pad;
  const solid = (x, z, r = .4) => { try { return !!col.hit(x, z, r); } catch (e) { return false; } };
  const clearLine = (x0, z0, x1, z1) => { try { return col.los(x0, z0, x1, z1); } catch (e) { return true; } }; /* v1.9.261: exact segment-vs-wall test (the old 0.9 m point samples stepped over thin house walls) */
  // ---------- DOM ----------
  if (!document.getElementById('inf-css')) { const s = document.createElement('style'); s.id = 'inf-css'; s.textContent = CSS; document.head.append(s); }
  const D = {}; const div = (id, html = '') => { const e = document.createElement('div'); e.id = id; e.innerHTML = html; e.style.display = 'none'; mount.append(e); D[id] = e; return e; };
  function buildDom() {
    div('infTint'); div('infTop', '<div class="t">4:00</div><div class="cnt"><span class="s">🧍 0 SURVIVORS</span><span class="z">🧟 0 ZOMBIES</span></div>'); div('infRole'); div('infFeed'); D.infFeed.style.display = 'flex';
    div('infBanner'); div('infCount'); div('infFlash'); D.infFlash.style.display = 'block'; div('infBar'); div('infTip'); div('infRes');
    const lb = document.createElement('button'); lb.type = 'button'; lb.id = 'infLunge'; lb.innerHTML = '<b>🧟</b>LUNGE'; const go = e => { e.preventDefault(); e.stopPropagation(); lunge(); }; lb.addEventListener('touchstart', go, { passive: false }); lb.addEventListener('click', go); D.infBar.append(lb);
    for (const k of ['infBar', 'infRes']) { D[k].addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); D[k].addEventListener('pointerdown', e => e.stopPropagation()); }
  }
  function banner(text, sub, cls, snd) { if (!D.infBanner) return; D.infBanner.style.display = 'block'; D.infBanner.innerHTML = '<div class="b ' + cls + '">' + esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>'; if (snd) SFX.play(snd, .9); clearTimeout(banner.t); banner.t = setTimeout(() => { if (D.infBanner) D.infBanner.style.display = 'none'; }, 2700); }
  function feed(html) { if (!D.infFeed) return; const d = document.createElement('div'); d.innerHTML = html; D.infFeed.prepend(d); while (D.infFeed.children.length > 4) D.infFeed.lastChild.remove(); }
  const nm = id => '<b class="' + (team(id) === 'Z' ? 'z' : 's') + '">' + esc(nameOf(id)) + '</b>';
  function flash() { const f = D.infFlash; if (!f) return; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  // ---------- arena ----------
  let spawnS = [], spawnZ = [], camp = null;
  function buildArena() {
    infShared(); const q = ctx.quality ? ctx.quality() : 'auto';
    if (STAGE) { try { stageObj = STAGE.builder(scene, { origin: new THREE.Vector3(STAGE.at.x, 0, STAGE.at.z), quality: q }); Object.assign(A, STAGE.at); } catch (e) { console.warn('[infection] stage', e); stageObj = null; Object.assign(A, ARENA); } }
    if (stageObj) Object.assign(P, A); else { P.x = A.x; P.z = A.z; P.hw = A.hw + 40; P.hd = A.hd + 40; }
    const sh = infShared(); const H = 6; // glowing boundary walls (4 shared-material planes)
    for (const [x, z, w, ry] of [[P.x, P.z - P.hd, P.hw * 2, 0], [P.x, P.z + P.hd, P.hw * 2, 0], [P.x - P.hw, P.z, P.hd * 2, Math.PI / 2], [P.x + P.hw, P.z, P.hd * 2, Math.PI / 2]]) { const m = new THREE.Mesh(sh.wallG, sh.wall); m.scale.set(w, H, 1); m.position.set(x, H / 2, z); m.rotation.y = ry; m.renderOrder = 5; m.frustumCulled = true; scene.add(m); walls.push(m); }
    // free spots on a 3 m grid: survivors spawn on the south half, zombies on the north half; the bots' camp is the most sheltered free spot
    const free = []; for (let x = A.x - A.hw + 3; x < A.x + A.hw - 2; x += 3) for (let z = A.z - A.hd + 3; z < A.z + A.hd - 2; z += 3) if (!solid(x, z, .7)) free.push([x, z]);
    if (stageObj && stageObj.hiderSpawns) { spawnS = stageObj.hiderSpawns.map(v => [v.x, v.z]); spawnZ = [[stageObj.hunterSpawn.x, stageObj.hunterSpawn.z]]; }
    else { spawnS = free.filter(p => p[1] < A.z - 4); spawnZ = free.filter(p => p[1] > A.z + 8); }
    if (!spawnS.length) spawnS = free.length ? free : [[A.x, A.z]]; if (!spawnZ.length) spawnZ = free.length ? free.slice(-6) : [[A.x, A.z + 10]];
    let best = -1; for (const p of free) { let c = 0; for (let a = 0; a < 8; a++) if (solid(p[0] + Math.cos(a * .785) * 3, p[1] + Math.sin(a * .785) * 3, .3)) c++; if (c > best && c < 7 && Math.hypot(p[0] - A.x, p[1] - A.z) < A.hw * .8) { best = c; camp = p; } }
    if (!camp) camp = [A.x, A.z - 6]; stats.free = free.length; stats.camp = camp; stats.spawnS = spawnS.length; stats.spawnZ = spawnZ.length;
    if (!tracers.length) for (let i = 0; i < 6; i++) { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); const l = new THREE.Line(g, sh.tracer); l.frustumCulled = false; l.visible = false; l.userData.t = 0; scene.add(l); tracers.push(l); }
    bursts = makeBursts(scene);
  }
  function freeArena() { for (const m of walls) scene.remove(m); walls.length = 0; for (const l of tracers) { scene.remove(l); l.geometry.dispose(); } tracers = []; if (bursts) { bursts.dispose(); bursts = null; } if (stageObj) { try { stageObj.dispose && stageObj.dispose(); } catch (e) { /* gl */ } stageObj = null; } }
  let trI = 0; function tracer(o, e) { const l = tracers[trI++ % tracers.length]; if (!l) return; const a = l.geometry.attributes.position; a.setXYZ(0, o[0], o[1], o[2]); a.setXYZ(1, e[0], e[1], e[2]); a.needsUpdate = true; l.visible = true; l.userData.t = .07; }
  const pick = (L, r) => L[Math.floor(r() * L.length) % L.length];
  // ---------- bots (host simulates, every phone draws them with the normal avatar) ----------
  function botLook(b) { const seed = (b.seed >>> 0) || 1; try { const L = randomLook(seed % 2 ? 'mp_f1' : 'mp_m1', seed); L.name = b.name; return L; } catch (e) { return { name: b.name, v: 1, base: seed % 2 ? 'mp_f1' : 'mp_m1', skin: { t: (seed % 7) / 10, u: .2 } }; } }
  async function ensureBotAv(b) { if (botAv.has(b.id) || !ctx.mkAvatar) return; botAv.set(b.id, null); try { const av = await ctx.mkAvatar(botLook(b)); if (!on || !R.bots.find(q => q.id === b.id)) { try { av.dispose && av.dispose(); } catch (e) { /* gl */ } botAv.delete(b.id); return; } av.root.position.set(b.x || A.x, 0, b.z || A.z); scene.add(av.root); botAv.set(b.id, av); stats.botsBuilt++; if (av.motion && av.motion.play) av.motion.play('Idle_Loop'); warmSkins(); } catch (e) { console.warn('[infection] bot avatar', e); } }
  function dropBotAv(id) { const av = botAv.get(id); botAv.delete(id); if (av) { try { zombify(av.root, false); scene.remove(av.root); av.dispose && av.dispose(); } catch (e) { /* gl */ } } }
  function fillBots() { const want = Math.max(0, (ctx.quality && ctx.quality() === 'low' ? INF.FILL_TO - 1 : INF.FILL_TO) - humans().length); let ch = false;
    while (R.bots.length > want) { const b = R.bots.pop(); delete R.tm[b.id]; dropBotAv(b.id); ch = true; }
    const r = rng((R.n + 1) * 977 + R.bots.length); while (R.bots.length < want) { const i = R.bots.length; const id = 'bot' + (i + 1); const sp = pick(spawnS, r); const seed = (((i + 1) * 7919 + (R.n + 1) * 104729) >>> 0) || 1; R.bots.push({ id, name: BOT_NAMES[(i + R.n) % BOT_NAMES.length] + ' (bot)', seed, x: sp[0], z: sp[1], ry: 0, sp: 0, hp: INF.HP_S, f: 0 }); ch = true; }
    return ch; }
  function botPos(b) { return { x: b.x, z: b.z }; }
  function posOf(id) { if (id === myId()) return { x: me.x, z: me.z }; const b = R.bots.find(q => q.id === id); if (b) return botPos(b); const r = remotes.get(id); return r && r.av && r.av.root ? { x: r.av.root.position.x, z: r.av.root.position.z } : null; }
  function moveBot(b, tx, tz, speed, dt) { const dx = tx - b.x, dz = tz - b.z, L = Math.hypot(dx, dz); if (L < .2) { b.sp = 0; return; } const s = Math.min(L, speed * dt); let nx = b.x + dx / L * s, nz = b.z + dz / L * s; b.ry = Math.atan2(dx, dz);
    if (!solid(nx, nz, .35)) { b.x = nx; b.z = nz; } else if (!solid(nx, b.z, .35)) b.x = nx; else if (!solid(b.x, nz, .35)) b.z = nz; else { const a = b.ry + (b.side || 1) * 1.57; b.x += Math.sin(a) * s; b.z += Math.cos(a) * s; if (solid(b.x, b.z, .35)) { b.x -= Math.sin(a) * s; b.z -= Math.cos(a) * s; b.side = -(b.side || 1); } }
    b.x = Math.max(P.x - P.hw + 1, Math.min(P.x + P.hw - 1, b.x)); b.z = Math.max(P.z - P.hd + 1, Math.min(P.z + P.hd - 1, b.z)); b.sp = s / Math.max(dt, 1e-3); }
  function botsTick(dt) {
    if (!isHost() || R.ph !== 'play') return; const surv = alive(), zs = infected(); const young = (now() - (R.t0 || 0)) < 3500; // let the round banner play before the first claw
    for (const [i, b] of R.bots.entries()) { b.f = 0; const tm = R.tm[b.id]; if (!tm) continue;
      if (b.dead > 0) { b.dead -= dt; b.f = 64; if (b.dead <= 0) { const sp = pick(spawnZ, Math.random); b.x = sp[0]; b.z = sp[1]; b.hp = INF.HP_Z; b.f = 0; } continue; }
      if (tm === 'S') { // survivors: group up at the camp, face out, back away from close zombies, shoot what they can see
        const slot = i * 1.256; let tx = camp[0] + Math.cos(slot) * 1.8, tz = camp[1] + Math.sin(slot) * 1.8; let near = null, nd = 22;
        for (const z of zs) { const p = posOf(z); if (!p) continue; const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < nd && clearLine(b.x, b.z, p.x, p.z)) { nd = d; near = { id: z, p }; } }
        if (near && nd < 5) { const a = Math.atan2(b.x - near.p.x, b.z - near.p.z); tx = b.x + Math.sin(a) * 3; tz = b.z + Math.cos(a) * 3; }
        moveBot(b, tx, tz, near && nd < 5 ? 5 : 6.4, dt); if (near) b.ry = Math.atan2(near.p.x - b.x, near.p.z - b.z);
        b.shotT = (b.shotT || 0) - dt; if (near && b.shotT <= 0 && !young) { b.shotT = .55 + Math.random() * .45; stats.botShots++; const o = [b.x, 1.35, b.z], hit = Math.random() < Math.max(.25, .8 - nd / 30); const e = hit ? [near.p.x, 1.2, near.p.z] : [near.p.x + (Math.random() - .5) * 2, 1 + Math.random(), near.p.z + (Math.random() - .5) * 2];
          send({ t: 'infshot', o, e }); showShot(o, e); if (hit) damage(near.id, INF.BOT_DMG * (R.last === b.id ? INF.LAST_DMG : 1), b.id, 'gun'); } }
      else { // infected: flank the nearest survivor from a side, lunge when close
        let tgt = null, td = 1e9; for (const s of surv) { const p = posOf(s); if (!p) continue; const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < td) { td = d; tgt = { id: s, p }; } }
        if (!tgt) { moveBot(b, A.x, A.z, 3, dt); continue; } b.lcd = Math.max(0, (b.lcd || 0) - dt);
        let tx = tgt.p.x, tz = tgt.p.z; if (td > 7) { const side = (i % 3) - 1; const a = Math.atan2(b.x - tgt.p.x, b.z - tgt.p.z) + side * .9; tx = tgt.p.x + Math.sin(a) * 5; tz = tgt.p.z + Math.cos(a) * 5; }
        if (b.lt > 0) { b.lt -= dt; const s = INF.LUNGE_V * dt; const nx = b.x + Math.sin(b.ry) * s, nz = b.z + Math.cos(b.ry) * s; if (!solid(nx, nz, .35)) { b.x = nx; b.z = nz; } b.sp = INF.LUNGE_V; b.f = 8; }
        else moveBot(b, tx, tz, 4.4 * (R.first === b.id ? 1.05 : 1), dt);
        if (!young && td < 3.4 && b.lcd <= 0 && !(b.lt > 0)) { b.lcd = INF.LUNGE_CD + Math.random() * .6; b.lt = INF.LUNGE_T; b.ry = Math.atan2(tgt.p.x - b.x, tgt.p.z - b.z); sfxAt('growl', b.x, b.z, .6); }
        b.cl = Math.max(0, (b.cl || 0) - dt); if (!young && td < INF.CLAW_R && b.cl <= 0 && clearLine(b.x, b.z, tgt.p.x, tgt.p.z)) { b.cl = .9; b.f = 8; sfxAt('claw', b.x, b.z, .7); damage(tgt.id, INF.CLAW, b.id, 'claw'); } } }
    botSendT -= dt; if (botSendT <= 0) { botSendT = .2; send({ t: 'infbots', b: R.bots.map(b => ({ id: b.id, x: +b.x.toFixed(2), z: +b.z.toFixed(2), ry: +(b.ry || 0).toFixed(2), sp: +(b.sp || 0).toFixed(1), f: b.f | 0 })) }); }
  }
  let botSendT = 0;
  function showShot(o, e) { tracer(o, e); sfxAt('shot', o[0], o[2], .45); }
  // ---------- damage / infection (the victim's phone, or the host for bots, owns the victim's health) ----------
  function damage(id, dmg, by, kind) { if (id === myId()) return gotHit(dmg, by, kind); const b = R.bots.find(q => q.id === id); if (b) { if (isHost()) botHurt(b, dmg, by, kind); else send({ t: 'infhit', to: id, by, dmg, k: kind }); return; } send({ t: 'infhit', to: id, by, dmg, k: kind }); }
  function botHurt(b, dmg, by, kind) { if (R.ph !== 'play' || b.dead > 0) return; const tm = R.tm[b.id]; if (tm === 'S' && kind !== 'claw') return; if (tm === 'Z' && kind === 'claw') return; b.hp -= dmg; if (b.hp > 0) return; if (tm === 'S') declareInfected(b.id, by); else { b.dead = INF.RESPAWN_S; b.hp = INF.HP_Z; zDown(b.id, by, true); } }
  function gotHit(dmg, by, kind) { if (R.ph !== 'play' || st.dead > 0 || st.turnT > 0) return; const t = myTeam(); if (t === 'S' && kind !== 'claw') return; if (t === 'Z' && kind === 'claw') return; st.hp -= dmg; st.hurtT = .35; try { aud.play && aud.play('flesh0', { vol: .5, flat: true }); } catch (e) { /* sfx */ }
    if (st.hp > 0) { if (t === 'S') toast('🧟 Clawed! ' + Math.max(0, Math.round(st.hp)) + ' HP — run!', 1.2); return; }
    if (t === 'S') declareInfected(myId(), by); else { st.dead = INF.RESPAWN_S; zDown(myId(), by, true); toast('💀 Down! Back in ' + INF.RESPAWN_S + ' s', 1.6); } }
  function declareInfected(id, by) { if (R.tm[id] !== 'S') return; const e = { t: 'infx', id, by }; send(e); applyInfected(e); if (isHost()) { broadcastRound(); checkEnd(); } }
  function applyInfected(e) { if (R.tm[e.id] !== 'S') return; R.tm[e.id] = 'Z'; R.st[e.by] = R.st[e.by] || {}; R.st[e.by].inf = (R.st[e.by].inf || 0) + 1; R.st[e.id] = R.st[e.id] || {}; R.st[e.id].tAlive = Math.round((INF.PLAY_S * 1000 - Math.max(0, R.end - now())) / 1000); stats.infections++;
    const p = posOf(e.id); if (p && bursts) { bursts.at(p.x, 0, p.z); stats.bursts++; } sfxAt('infect', p && p.x, p && p.z, 1); feed(nm(e.by) + '<i>🧟 INFECTED</i>' + nm(e.id));
    if (e.by === myId()) { roundInf++; toast('🧟 You infected ' + nameOf(e.id) + '! +$' + INF.PAY_INFECT, 1.6); }
    if (e.id === myId()) { st.turnT = 1.1; st.hp = INF.HP_Z; flash(); banner("YOU'RE A ZOMBIE NOW", 'Infect the survivors · tap attack to claw, LUNGE to jump', 'z', 'roar'); }
    if (e.id === myId() || (R.bots.find(b => b.id === e.id) && isHost())) { const b = R.bots.find(q => q.id === e.id); if (b) b.hp = INF.HP_Z; }
    checkLast(); }
  function zDown(id, by, mine) { const e = { t: 'infzd', id, by }; if (mine) send(e); R.st[by] = R.st[by] || {}; R.st[by].k = (R.st[by].k || 0) + 1; stats.zdowns++; if (by === myId()) { roundKills++; try { aud.play && aud.play('flesh1', { vol: .5, flat: true }); } catch (err) { /* sfx */ } } feed(nm(by) + '<i>🔫</i>' + nm(id)); }
  function checkLast() { if (R.ph !== 'play') return; const s = alive(); if (s.length === 1 && infected().length && R.last !== s[0]) { R.last = s[0]; if (s[0] === myId()) { st.hp = INF.HP_S; if (D.infRole) { D.infRole.className = 'L'; D.infRole.textContent = '⭐ LAST SURVIVOR · ' + INF.HP_S + ' HP'; } banner("YOU'RE THE LAST SURVIVOR", 'Full health · faster · more damage. Hold on!', 'g', 'last'); } else banner('LAST SURVIVOR', nameOf(s[0]) + ' is the last one standing', 'g', 'last'); } }
  // ---------- my attacks ----------
  /** called by the town fire button: infected players claw (+ the swing animation), survivors use their own gun (return false) */
  function onFire() { if (!on || R.ph !== 'play') return on && R.ph !== 'off' && myTeam() === 'Z'; if (myTeam() !== 'Z') return false; if (st.dead > 0 || st.turnT > 0) return true; claw(); return true; }
  let clawCd = 0; function claw() { if (clawCd > 0) return; clawCd = .55; stats.claws++; try { ctx.melee && ctx.melee(); } catch (e) { /* anim */ } sfxAt('claw', null, null, .8);
    const fx = Math.sin(me.ry), fz = Math.cos(me.ry); let best = null, bd = INF.CLAW_R + (st.lungeT > 0 ? .5 : 0); for (const id of alive()) { if (id === myId()) continue; const p = posOf(id); if (!p) continue; const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz); if (d > bd) continue; if (!clearLine(me.x, me.z, p.x, p.z)) continue; if (d > .6 && (dx * fx + dz * fz) / d < .3) continue; bd = d; best = id; }
    if (best) { stats.hits++; damage(best, INF.CLAW, myId(), 'claw'); } }
  function lunge() { if (!on || R.ph !== 'play' || myTeam() !== 'Z' || st.lungeCd > 0 || st.dead > 0) return false; st.lungeCd = INF.LUNGE_CD; st.lungeT = INF.LUNGE_T; stats.lunges++; SFX.play('lunge', .8); SFX.play('growl', .5); setTimeout(() => { if (on) claw(); }, 200); return true; }
  /** gun ray vs. infected bodies (vertical capsules ~ r .42, 0 .. 1.9 m). Returns { t, id, head } */
  function rayHit(ray, maxT) { if (!on || R.ph !== 'play' || myTeam() !== 'S') return null; const o = ray.origin, d = ray.direction; let best = null, bt = maxT;
    for (const id of infected()) { if (id === myId()) continue; const b = R.bots.find(q => q.id === id); if (b && b.dead > 0) continue; const p = posOf(id); if (!p) continue; const ox = o.x - p.x, oz = o.z - p.z, a = d.x * d.x + d.z * d.z; if (a < 1e-6) continue; const bb = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - .42 * .42, disc = bb * bb - 4 * a * c; if (disc < 0) continue; const t = (-bb - Math.sqrt(disc)) / (2 * a); if (t < 0 || t > bt) continue; const y = o.y + d.y * t; if (y < 0 || y > 1.95) continue; bt = t; best = { t, id, head: y > 1.55 }; }
    return best; }
  function hit(h, dmg) { if (!h) return false; const mul = R.last === myId() ? INF.LAST_DMG : 1; stats.hits++; damage(h.id, dmg * (h.head ? 2 : 1) * mul, myId(), 'gun'); SFX.play('hit', .5); return true; }
  // ---------- round flow (host) ----------
  function setPhase(ph, secs) { const prev = R.ph; R.ph = ph; R.end = now() + secs * 1000;
    if (ph === 'count') { R.n++; R.tm = {}; R.st = {}; R.win = null; R.first = null; R.last = null; fillBots(); for (const h of humans()) R.tm[h] = 'S'; for (const b of R.bots) { R.tm[b.id] = 'S'; b.hp = INF.HP_S; b.dead = 0; const sp = pick(spawnS, Math.random); b.x = sp[0] + (Math.random() - .5); b.z = sp[1] + (Math.random() - .5); } }
    if (ph === 'play') { R.t0 = now(); const ids = Object.keys(R.tm); const f = ids[Math.floor(Math.random() * ids.length)]; R.tm[f] = 'Z'; R.first = f; const b = R.bots.find(q => q.id === f); if (b) { b.hp = INF.HP_Z; const sp = pick(spawnZ, Math.random); b.x = sp[0]; b.z = sp[1]; } let k = 0; for (const q of R.bots) if (R.tm[q.id] === 'S' && camp) { const a = k++ * 1.256; let x = camp[0] + Math.cos(a) * 1.6, z = camp[1] + Math.sin(a) * 1.6; if (solid(x, z, .4)) { x = camp[0]; z = camp[1]; } q.x = x; q.z = z; } }
    if (ph === 'res') { R.win = alive().length ? 'S' : 'Z'; }
    if (ph === 'lobby' && prev === 'off') fillBots();
    broadcastRound(); applyRound(true); }
  let lastRoundSend = 0; function broadcastRound() { lastRoundSend = now(); send({ t: 'infr', n: R.n, ph: R.ph, left: Math.max(0, Math.round(R.end - now())), tm: R.tm, st: R.st, win: R.win, first: R.first, last: R.last, bots: R.bots.map(b => ({ id: b.id, name: b.name, seed: b.seed })) }); }
  function checkEnd() { if (R.ph !== 'play') return; if (!alive().length) setPhase('res', INF.RES_S); }
  function hostTick() { const left = (R.end - now()) / 1000;
    if (R.ph === 'off') setPhase('lobby', INF.LOBBY_S); else if (R.ph === 'lobby' && left <= 0) setPhase('count', INF.COUNT_S); else if (R.ph === 'count' && left <= 0) setPhase('play', INF.PLAY_S);
    else if (R.ph === 'play') { if (left <= 0) setPhase('res', INF.RES_S); else { if (!infected().length && Object.keys(R.tm).length) { const s = alive(); const f = s[Math.floor(Math.random() * s.length)]; if (f) { R.tm[f] = 'Z'; R.first = R.first || f; broadcastRound(); } } checkEnd(); } }
    else if (R.ph === 'res' && left <= 0) setPhase('lobby', 4);
    rosterTick(); if (now() - lastRoundSend > 2000) broadcastRound(); }
  /** host: drop players who left (they stop counting), late joiners become infected mid-round, bots fill / give up slots between rounds */
  let rosterT = 0; function rosterTick() { if (now() - rosterT < 1000) return; rosterT = now(); let ch = false;
    for (const id of Object.keys(R.tm)) if (!present(id)) { delete R.tm[id]; ch = true; }
    if (R.ph === 'play' || R.ph === 'count') { for (const h of humans()) if (!R.tm[h]) { R.tm[h] = R.ph === 'count' ? 'S' : 'Z'; ch = true; } }
    else if (fillBots()) ch = true;
    if (ch) { broadcastRound(); checkLast(); checkEnd(); } }
  // ---------- applying the round on every phone ----------
  function applyRound(force) { const t = myTeam(), changed = R.ph !== lastPh || R.n !== lastN; if (!changed && !force) return; const prev = lastPh; lastPh = R.ph; lastN = R.n;
    for (const b of R.bots) ensureBotAv(b); for (const id of [...botAv.keys()]) if (!R.bots.find(b => b.id === id)) dropBotAv(id);
    if (R.ph === 'count' && prev !== 'count') { D.infRes.style.display = 'none'; if (D.infFeed) D.infFeed.innerHTML = ''; st.hp = INF.HP_S; st.dead = 0; st.lungeCd = 0; st.turnT = 0; roundKills = 0; roundInf = 0; me.hp = 100; const r = rng((R.n * 131 + (myId() || '').length * 7) >>> 0); const sp = pick(spawnS, r); me.x = sp[0] + (r() - .5); me.z = sp[1] + (r() - .5); try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ }
      banner('INFECTION', 'Round ' + R.n + ' · the first infected is picked in…', 's', 'sting'); tip('Survivors: stay together and shoot the zombies. Zombies: claw or LUNGE. Anyone a zombie gets turns into one.'); }
    if (R.ph === 'play' && prev !== 'play') { SFX.play('go', 1); if (R.first === myId()) { st.hp = INF.HP_Z; const sp = pick(spawnZ, Math.random); me.x = sp[0]; me.z = sp[1]; try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ } flash(); banner("YOU'RE THE ZOMBIE", 'Infect the survivors · tap attack to claw, LUNGE to jump', 'z', 'roar'); }
      else banner("YOU'RE A SURVIVOR", nameOf(R.first) + ' is the first zombie · stay alive ' + fmt(INF.PLAY_S) + '!', 's', 'roar'); const p = posOf(R.first); if (p && bursts) bursts.at(p.x, 0, p.z); feed('<i>☣</i>' + nm(R.first) + ' is the FIRST ZOMBIE'); }
    if (R.ph === 'res' && prev !== 'res') showResults(); if (R.ph !== 'res' && D.infRes) D.infRes.style.display = 'none'; if (D.infFeed) D.infFeed.style.display = R.ph === 'res' ? 'none' : 'flex';
    if ((R.ph === 'lobby' || R.ph === 'count') && prev !== R.ph) tipCard(); if (R.ph === 'lobby' && prev !== 'lobby') tip('INFECTION · ' + (humans().length) + ' player' + (humans().length > 1 ? 's' : '') + ' + bots · starting soon'); }
  const TIPK = 'atq.inf.tip1'; function tipCard() { try { if (localStorage.getItem(TIPK)) return; } catch (e) { return; } if (D.infCard) return; const c = div('infCard', '<div class="c"><h3>☣ HOW TO PLAY</h3><p>🧍 <b>Survivor</b>: stay alive and shoot the zombies.</p><p>🧟 <b>Zombie</b>: tap attack to claw, LUNGE to jump. Anyone you get turns into a zombie.</p><p>⏱ Anyone still alive at 0:00 wins.</p><button type="button" id="infCardOk">Got it</button></div>'); c.style.display = 'flex'; const ok = c.querySelector('#infCardOk'); const go = e => { e.preventDefault(); e.stopPropagation(); try { localStorage.setItem(TIPK, '1'); } catch (err) { /* storage */ } c.remove(); delete D.infCard; }; ok.addEventListener('click', go); ok.addEventListener('touchend', go, { passive: false }); c.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); }
  function tip(text) { if (!D.infTip) return; D.infTip.textContent = text; D.infTip.style.display = 'block'; clearTimeout(tip.t); tip.t = setTimeout(() => { if (D.infTip) D.infTip.style.display = 'none'; }, 6500); }
  function score(id) { const s = R.st[id] || {}; return (s.inf || 0) * 100 + (s.k || 0) * 30 + (R.tm[id] === 'S' ? 300 : (s.tAlive || 0)) + (id === R.last && R.tm[id] === 'S' ? 200 : 0); }
  function showResults() { const t = myTeam(), mine = R.st[myId()] || {}; let pay = 0, xp = 0; const parts = [];
    const ids = Object.keys(R.tm).sort((a, b) => score(b) - score(a)); const mvp = ids[0]; let unlocked = [];
    if (paidRound !== R.n && t !== 'W') { paidRound = R.n; const survived = t === 'S'; if (survived) { pay += INF.PAY_SURV; parts.push('survived $' + INF.PAY_SURV); } if (survived && R.last === myId()) { pay += INF.PAY_LAST; parts.push('last survivor $' + INF.PAY_LAST); }
      if (R.win === t) { pay += INF.PAY_WIN; xp += INF.XP_WIN; parts.push((t === 'S' ? 'survivors' : 'infected') + ' win $' + INF.PAY_WIN); } if (mine.inf) { pay += mine.inf * INF.PAY_INFECT; parts.push(mine.inf + ' infected $' + mine.inf * INF.PAY_INFECT); } if (mine.k) { pay += mine.k * INF.PAY_KILL; parts.push(mine.k + ' zombie kill' + (mine.k > 1 ? 's' : '') + ' $' + mine.k * INF.PAY_KILL); } if (R.first === myId()) { pay += INF.PAY_FIRST; parts.push('first infected $' + INF.PAY_FIRST); }
      xp += INF.XP_ROUND + (mine.inf || 0) * 15 + (mine.k || 0) * 5;
      const sv = (typeof window !== 'undefined' && window.__atq && window.__atq.save) || null;
      const granted = grantMatchRewards({ mode: 'infection', won: R.win === t, kills: mine.k || 0, mvp: mvp === myId(), cash: pay, xp, save: sv, pay: n => ctx.payCash(n, 'Infection round ' + R.n), addXP: n => ctx.addXP && ctx.addXP(n, 'Infection') });
      if (granted.cash) stats.pays.push(granted.cash); if (granted.xp) stats.xp.push(granted.xp); unlocked = granted.cosmetics || []; stats.cosmetics = unlocked; }
    const rows = ids.map(id => { const s = R.st[id] || {}; return '<tr class="' + (id === myId() ? 'me' : '') + '"><td>' + (R.tm[id] === 'S' ? '🧍' : '🧟') + ' <b>' + esc(nameOf(id)) + '</b>' + (id === mvp ? ' ⭐' : '') + '</td><td>' + (R.tm[id] === 'S' ? '✅ Survived' : id === R.first ? '☣ First infected' : '🧟 Turned') + '</td><td>' + (s.inf || 0) + '</td><td>' + (s.k || 0) + '</td><td>' + score(id) + '</td></tr>'; }).join('');
    const gear = '<div class="gear">☣ ' + INF_COSMETICS.map(c => { const onC = unlocked.some(u => u.id === c.id); return '<span class="' + (onC ? 'new' : '') + '">' + (onC ? 'NEW ' : '') + esc(c.name) + '</span>'; }).join(' · ') + '</div>';
    D.infRes.innerHTML = '<div class="card"><h2>☣ INFECTION · ROUND ' + R.n + '</h2><div class="win ' + (R.win === 'S' ? 's' : 'z') + '">' + (R.win === 'S' ? '🧍 SURVIVORS WIN — they held out until time ran out!' : '🧟 INFECTED WIN — everyone was turned!') + '</div>' + (mvp ? '<div class="mvp"><span>MVP</span><b>' + esc(nameOf(mvp)) + '</b> · ' + score(mvp) + ' pts</div>' : '') + '<table><tr><th>Player</th><th>Result</th><th>Infected</th><th>Kills</th><th>Score</th></tr>' + rows + '</table><div class="cash">' + (pay ? '+$' + pay.toLocaleString('en-US') + ' cash · +' + xp + ' XP' : (xp ? '+' + xp + ' XP' : 'Joined mid-round — next round you play!')) + '</div>' + gear + '<div class="nx">' + esc(parts.join(' · ')) + '</div><div class="nx" id="infNext">Next round soon</div><div class="row">' + (isFriendRoom() ? '<button type="button" id="infBackQF">Back to Quiet Falls</button>' : '') + '<button type="button" id="infExit">Exit to Menu</button></div></div>';
    if (D.infRes.parentNode !== document.body) document.body.append(D.infRes); D.infRes.style.display = 'flex'; banner(R.win === 'S' ? 'SURVIVORS WIN' : 'INFECTED WIN', '', R.win === 'S' ? 's' : 'z', t === 'W' ? null : (R.win === t ? 'win' : 'lose'));
    const ex = D.infRes.querySelector('#infExit'); if (ex) ex.onclick = e => { e.stopPropagation(); try { ctx.exitTown(); } catch (err) { /* exit */ } }; const bq = D.infRes.querySelector('#infBackQF'); if (bq) bq.onclick = e => { e.stopPropagation(); send({ t: 'infoff' }); stopMode(); };
    setTimeout(() => { try { aud.play && aud.play('coins', { vol: .6, flat: true }); } catch (e) { /* sfx */ } }, 900); }
  // ---------- network ----------
  function onEvt(e, from) { if (!e || typeof e.t !== 'string' || !e.t.startsWith('inf')) return false; stats.recv++; if (from) active.set(from, now());
    if (e.t === 'infon') { if (!on && (ctx.autoStart || isFriendRoom())) startMode(false); }
    else if (e.t === 'infoff') { active.delete(from); }
    else if (e.t === 'infr') { if (!on) { if (ctx.autoStart || isFriendRoom()) startMode(false); else return true; } if (from && from > myId() && isHost() && humans().includes(from)) { /* older host lost */ } if (from === humans()[0] || !isHost()) { Object.assign(R, { n: e.n, ph: e.ph, end: now() + (e.left || 0), tm: e.tm || {}, st: e.st || {}, win: e.win, first: e.first, last: e.last }); const keep = new Map(R.bots.map(b => [b.id, b])); R.bots = (e.bots || []).map(q => Object.assign(keep.get(q.id) || { x: A.x, z: A.z, ry: 0, sp: 0, hp: INF.HP_S }, q)); applyRound(false); checkLast(); } }
    else if (e.t === 'infbots') { if (isHost()) return true; for (const q of e.b || []) { const b = R.bots.find(x => x.id === q.id); if (b) { b.tx = q.x; b.tz = q.z; b.ry = q.ry; b.sp = q.sp; b.f = q.f; if (b.x == null || Math.hypot(b.x - q.x, b.z - q.z) > 6) { b.x = q.x; b.z = q.z; } } } }
    else if (e.t === 'infhit') { if (e.to === myId()) gotHit(+e.dmg || 0, e.by, e.k); else if (isHost()) { const b = R.bots.find(q => q.id === e.to); if (b) botHurt(b, +e.dmg || 0, e.by, e.k); } }
    else if (e.t === 'infx') { applyInfected(e); if (isHost()) { broadcastRound(); checkEnd(); } }
    else if (e.t === 'infzd') zDown(e.id, e.by, false);
    else if (e.t === 'infshot') { if (Array.isArray(e.o) && Array.isArray(e.e)) showShot(e.o, e.e); }
    return true; }
  // ---------- per frame ----------
  function update(dt) { if (!on) return; if (isHost()) { hostTick(); botsTick(dt); }
    for (const [id, t] of active) if (id !== myId() && (!net.peers || !net.peers.has(id)) && now() - t > 8000) active.delete(id);
    const t = myTeam(), left = Math.max(0, (R.end - now()) / 1000), isZ = t === 'Z';
    clawCd = Math.max(0, clawCd - dt); st.lungeCd = Math.max(0, st.lungeCd - dt); st.hurtT = Math.max(0, st.hurtT - dt);
    // movement: arena fence, zombie speed boost + lunge, frozen while turning / respawning / during the countdown
    const dx = me.x - prevX, dz = me.z - prevZ; const moved = Math.hypot(dx, dz);
    if (st.turnT > 0 || st.dead > 0 || R.ph === 'count' || R.ph === 'res') { if (moved < 3) { me.x = prevX; me.z = prevZ; } }
    else if (R.ph === 'play' && moved > 0 && moved < 1) { const mul = isZ ? (INF.ZSPEED - 1) : (R.last === myId() ? INF.LAST_SPEED - 1 : 0); if (mul > 0) { const nx = me.x + dx * mul, nz = me.z + dz * mul; if (!solid(nx, nz, .3)) { me.x = nx; me.z = nz; } } }
    if (st.lungeT > 0) { st.lungeT -= dt; const s = INF.LUNGE_V * dt, nx = me.x + Math.sin(me.ry) * s, nz = me.z + Math.cos(me.ry) * s; if (!solid(nx, nz, .3)) { me.x = nx; me.z = nz; } }
    if (st.turnT > 0) st.turnT -= dt; if (st.dead > 0) { st.dead -= dt; if (st.dead <= 0) { st.hp = INF.HP_Z; const sp = pick(spawnZ, Math.random); me.x = sp[0]; me.z = sp[1]; try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ } } }
    me.x = Math.max(P.x - P.hw + .6, Math.min(P.x + P.hw - .6, me.x)); me.z = Math.max(P.z - P.hd + .6, Math.min(P.z + P.hd - .6, me.z)); prevX = me.x; prevZ = me.z;
    me.hp = Math.max(1, Math.min(100, Math.round(st.hp / (isZ ? INF.HP_Z : INF.HP_S) * 100)));
    // HUD
    const T = D.infTop; T.style.display = 'block'; T.children[0].textContent = R.ph === 'play' ? fmt(left) : R.ph === 'res' ? 'ROUND OVER' : R.ph === 'count' ? 'GET READY' : 'LOBBY ' + fmt(left); T.children[0].classList.toggle('low', R.ph === 'play' && left < 30);
    const ns = alive().length, nz = infected().length; T.children[1].children[0].textContent = '🧍 ' + ns + ' SURVIVOR' + (ns === 1 ? '' : 'S'); T.children[1].children[1].textContent = '🧟 ' + nz + ' ZOMBIE' + (nz === 1 ? '' : 'S');
    const RO = D.infRole; RO.style.display = 'block'; const last = R.last === myId() && t === 'S'; RO.className = last ? 'L' : t; RO.textContent = t === 'W' ? '⏳ Waiting for the round' : isZ ? (st.dead > 0 ? '💀 Back in a moment…' : '🧟 ZOMBIE · ' + Math.max(0, Math.round(st.hp)) + ' HP') : (last ? '⭐ LAST SURVIVOR · ' : '🧍 SURVIVOR · ') + Math.max(0, Math.round(st.hp)) + ' HP';
    D.infTint.style.display = (isZ && R.ph === 'play') || st.hurtT > 0 ? 'block' : 'none'; D.infTint.className = st.hurtT > 0 && !isZ ? 'hurt' : '';
    D.infBar.style.display = isZ && R.ph === 'play' ? 'flex' : 'none'; const lb = D.infBar.firstChild; if (lb) { lb.classList.toggle('cd', st.lungeCd > 0); lb.innerHTML = st.lungeCd > 0 ? '<b>' + Math.ceil(st.lungeCd) + '</b>LUNGE' : '<b>🧟</b>LUNGE'; }
    const C = D.infCount; if (R.ph === 'count' && left <= 3.05 && left > 0) { const sec = Math.ceil(left); if (sec !== lastTick) { lastTick = sec; C.style.display = 'flex'; C.innerHTML = '<span>' + sec + '</span>'; SFX.play('tick', .8); } } else if (C.style.display !== 'none') { C.style.display = 'none'; lastTick = -1; }
    const rn = document.getElementById('infNext'); if (rn && R.ph === 'res') rn.textContent = 'Next round in ' + Math.ceil(left + 4) + ' s';
    // bodies: zombie skin on infected players + bots (materials were compiled in the lobby, so the first turn does not hitch)
    warmSkins();
    if (me.av && me.av.root) zombify(me.av.root, isZ && R.ph !== 'lobby');
    for (const [id, r] of remotes) if (r.av && r.av.root) zombify(r.av.root, team(id) === 'Z' && R.ph !== 'lobby');
    for (const b of R.bots) { const av = botAv.get(b.id); if (!av) continue; if (!isHost() && b.tx != null) { const k = Math.min(1, dt * 8); b.x += (b.tx - b.x) * k; b.z += (b.tz - b.z) * k; }
      av.root.position.set(b.x, ctx.heightAt ? ctx.heightAt(b.x, b.z) : 0, b.z); av.root.rotation.y = b.ry || 0; av.root.visible = R.ph !== 'off'; zombify(av.root, team(b.id) === 'Z' && R.ph !== 'lobby');
      try { if (av.motion) driveRemote(av.motion, dt, { spd: (b.sp || 0) / 3.2, f: b.f | 0 }); } catch (e) { /* anim */ } }
    for (const l of tracers) if (l.visible) { l.userData.t -= dt; if (l.userData.t <= 0) l.visible = false; } if (bursts) bursts.update(dt);
    // no town zombies inside the arena
    if ((now() % 1000) < dt * 1000) try { const Z = ctx.getZ && ctx.getZ(); if (Z && Z.zombies) for (const z of Z.zombies) { if (z.dead) continue; const p = z.root.position; if (inP(p.x, p.z, -20)) { z.root.visible = false; Z.hurt(z, 99999, new THREE.Vector3(1, 0, 0), {}); } } } catch (e) { /* zombies */ }
    sendBeat(); }
  let beatT = 0; function sendBeat() { if (now() - beatT < 2000) return; beatT = now(); send({ t: 'infon' }); }
  const warmed = new WeakSet(); const warmPending = []; const warmedMat = new WeakSet();
  function warmSkins() {
    const add = root => { if (!root || warmed.has(root)) return; warmed.add(root); root.traverse(o => { if (!o.isMesh || o.userData.infGlow) return; const list = Array.isArray(o.material) ? o.material : [o.material]; for (const m of list) if (m && m.isMaterial && !(m.userData && m.userData.infZ) && !warmedMat.has(m)) { warmedMat.add(m); warmPending.push(m); } }); };
    if (me.av && me.av.root) add(me.av.root); for (const r of remotes.values()) if (r.av && r.av.root) add(r.av.root); for (const av of botAv.values()) if (av && av.root) add(av.root);
    if (!warmPending.length) return; const batch = warmPending.splice(0, 4);
    try { prewarmMaterials(batch, ctx.renderer && ctx.renderer(), ctx.cam && ctx.cam()); } catch (e) { warmPending.unshift(...batch); }
  }
  /** frozen while turning, respawning or during the countdown */
  function freezeMove() { return on && (st.turnT > 0 || st.dead > 0 || R.ph === 'count' || R.ph === 'res'); }
  // ---------- start / stop ----------
  let objVis = null;
  function startMode(announce) { if (on) return; on = true; SFX.preload(); buildArena(); if (!D.infTop) buildDom(); document.body.classList.add('mpinf'); const o = document.getElementById('obj'); if (o) { objVis = o.style.visibility; o.style.visibility = 'hidden'; }
    const sp = spawnS[Math.floor(Math.random() * spawnS.length)] || [A.x, A.z]; me.x = sp[0]; me.z = sp[1]; prevX = me.x; prevZ = me.z; try { ctx.onTeleport && ctx.onTeleport(); } catch (e) { /* cam */ } active.set(myId(), now()); if (announce) send({ t: 'infon' }); toast('☣ INFECTION! The round starts in a few seconds', 3); }
  function stopMode() { if (!on) return; on = false; for (const id of [...botAv.keys()]) dropBotAv(id); try { if (me.av && me.av.root) zombify(me.av.root, false); for (const r of remotes.values()) if (r.av && r.av.root) zombify(r.av.root, false); } catch (e) { /* skin */ }
    for (const k of Object.keys(D)) { try { D[k].remove(); } catch (e) { /* dom */ } delete D[k]; } document.body.classList.remove('mpinf'); const o = document.getElementById('obj'); if (o) o.style.visibility = objVis || ''; freeArena(); freeInfShared();
    Object.assign(R, { n: 0, ph: 'off', end: 0, tm: {}, st: {}, win: null, first: null, last: null, bots: [] }); active.clear(); lastPh = ''; lastN = -1; me.hp = 100; try { ctx.onStop && ctx.onStop(); } catch (e) { /* back to town */ } }
  function dispose() { stopMode(); try { const c = document.getElementById('inf-css'); if (c) c.remove(); } catch (e) { /* css */ } }
  if (ctx.autoStart) setTimeout(() => startMode(true), 50);
  return { INF, ARENA: A, PLAY: P, R, st, stats, onEvt, onFire, rayHit, hit, update, freezeMove, dispose, lunge, isHost, isZombie: () => on && myTeam() === 'Z', teamOf: id => team(id), active: () => on, start: () => startMode(true), stop: () => { send({ t: 'infoff' }); stopMode(); },
    test: { setPhase: (ph, s) => { if (isHost()) setPhase(ph, s == null ? ({ lobby: INF.LOBBY_S, count: INF.COUNT_S, play: INF.PLAY_S, res: INF.RES_S })[ph] : s); }, team: myTeam, alive, infected, camp: () => camp, spawns: () => ({ s: spawnS.length, z: spawnZ.length }), botAv: () => botAv.size,
      infect: (id, by) => declareInfected(id, by || 'bot1'), damage, claw, setEnd: s => { if (isHost()) { R.end = now() + s * 1000; broadcastRound(); } }, sync: () => { if (isHost()) broadcastRound(); }, bot: id => R.bots.find(b => b.id === id), skinned: id => { const root = id === myId() ? me.av && me.av.root : (botAv.get(id) || (remotes.get(id) || {}).av || {}).root; return !!(root && root.userData.infZ); }, shared: () => !!infShared } };
}
