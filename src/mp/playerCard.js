// AQG-130 Tap-to-View Player Profile & Career Stats card + game / clan invite cards in World Chat.
// Tap a player's name or row in the World Lobby, World Chat (Quiet Falls), Leaderboard, Clans roster or Friends list -> full Player
// Profile screen: their chosen online character (live 3D preview), photo, name, Admin (red) / Mod (blue) check, [CLAN] tag, gold title,
// level and career stats, with one-tap Add Friend / Clan Invite / Game Invite / Message / Report.
// Data: public.player_card (supabase/migrations/20261211_player_card.sql). Game invites: public.send_game_invite / my_game_invites /
// respond_game_invite (20261211_game_invites.sql). Clan invites + friend requests reuse the existing social RPCs.
// Everything hooks in by event delegation (one document click listener), so the lists themselves stay untouched.
import { sb, getUser } from './online.js';
import { previewRendererOpts, previewPixelRatio, guardPreviewCanvas, disposeRenderer, acquireOverlayGL, releaseOverlayGL } from '../game/glRecover.js';
import { titleName } from '../ui/weeklyCore.js';
import { getActiveId, getPlayLook } from './chars.js';
import { landCss } from '../ui/landCss.js';
import { badgeHTML, myLevel } from '../ui/ranks.js'; import { netLv } from '../ui/rankCore.js'; import { rkSlot } from './rankSlots.js'; // AQG-134 everyone's level

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ''));
const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const hue = n => [...String(n || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) * 47 % 360;
const initials = n => (String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2) || '?').toUpperCase();
const fmt = n => (n == null ? '—' : (Number(n) | 0).toLocaleString('en-US'));
const LSget = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const ROOM_RE = /^(code-[0-9]{4}|w-[A-Za-z0-9_-]{1,40})$/;
const inTown = () => { try { return !!(window.__mpTown && document.body.classList.contains('mptown')); } catch (e) { return false; } };

// 12-point verified seal (same look as the overhead name tags): red = Admin, blue = Moderator
const SEAL = (() => { let d = ''; for (let i = 0; i < 24; i++) { const a = -Math.PI / 2 + i * Math.PI / 12, r = i % 2 ? 9.2 : 11.2; d += (i ? 'L' : 'M') + (12 + r * Math.cos(a)).toFixed(2) + ' ' + (12 + r * Math.sin(a)).toFixed(2); } return d + 'Z'; })();
export function checkSVG(role, size = 18) {
  if (role !== 'admin' && role !== 'moderator') return '';
  const c = role === 'admin' ? '#e0283c' : '#1d9bf0', t = role === 'admin' ? 'Admin' : 'Moderator';
  return `<svg class="pcChk ${role === 'admin' ? 'adm' : 'mod'}" viewBox="0 0 24 24" width="${size}" height="${size}" role="img" aria-label="${t}"><title>${t}</title><path d="${SEAL}" fill="${c}"/><path d="M7.4 12.3l3 3 6.2-6.4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
const avHTML = (name, url, cls) => url ? `<img class="${cls}" src="${esc(url)}" alt="" referrerpolicy="no-referrer">` : `<span class="${cls} pcIni" style="background:hsl(${hue(name)} 45% 34%)">${esc(initials(name))}</span>`;

const CSS = `
#pcard{position:fixed;inset:0;z-index:200;display:none;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#eef3ee;padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left))}
#pcard.on{display:flex}#pcard *{box-sizing:border-box}
#pcard .pcBack{position:absolute;inset:0;background:rgba(3,8,5,.74);backdrop-filter:blur(3px)}
#pcard .pcCard{position:relative;display:flex;gap:12px;width:min(780px,100%);max-height:100%;background:linear-gradient(160deg,#18261e 0%,#0e1712 70%);border:1px solid #2f5440;border-radius:18px;box-shadow:0 18px 50px #000a,0 0 0 1px #0006;padding:12px;overflow:hidden;animation:pcIn .18s ease-out}
@keyframes pcIn{from{transform:scale(.96);opacity:0}to{transform:none;opacity:1}}
#pcard .pcX{position:absolute;top:8px;right:8px;z-index:3;width:38px;height:38px;border-radius:12px;border:1px solid #ffffff2e;background:#0d1511cc;color:#fff;font:700 17px system-ui;cursor:pointer}
#pcard .pcL{flex:0 0 34%;min-width:0;display:flex;flex-direction:column;gap:6px}
#pcard .pcStage{position:relative;flex:1;min-height:200px;border-radius:14px;overflow:hidden;background:radial-gradient(90% 75% at 50% 38%,#33503f 0%,#122019 78%);border:1px solid #2a4434}
#pcard .pcStage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
#pcard .pcStage .pcBig{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);width:58%;max-width:150px;aspect-ratio:1;border-radius:50%;object-fit:cover;border:3px solid #ffffff30;display:flex;align-items:center;justify-content:center;font:800 44px system-ui;color:#fff}
#pcard .pcStage .pcSpin{position:absolute;inset:auto 0 8px 0;text-align:center;font-size:11px;color:#9fb9a9;pointer-events:none}
#pcard .pcCharNm{font:600 12px system-ui;color:#a9c6b4;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pcard .pcCharNm b{color:#e4f5ea}
#pcard .pcR{flex:1;min-width:0;display:flex;flex-direction:column;gap:9px;overflow-y:auto;padding-right:2px}
#pcard .pcHead{display:flex;align-items:center;gap:10px;padding-right:40px}
#pcard .pcAv{width:56px;height:56px;flex:none;border-radius:50%;object-fit:cover;border:2px solid #5fc086;display:flex;align-items:center;justify-content:center;font:800 22px system-ui;color:#fff}
#pcard .pcWho{min-width:0;flex:1}
#pcard .pcName{display:flex;align-items:center;gap:4px;font:800 20px system-ui;line-height:1.15;white-space:nowrap;overflow:hidden}
#pcard .pcName .nm{overflow:hidden;text-overflow:ellipsis}
#pcard .pcChk{flex:none;filter:drop-shadow(0 1px 1px #0008)}
#pcard .pcSub{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:3px;font-size:12.5px;color:#a9bdb0}
#pcard .pcTag{font-weight:800;color:#ffd77a;background:#2a2412;border:1px solid #6b5a22;border-radius:6px;padding:1px 6px}
#pcard .pcLvl{font-weight:700;color:#bfe8ff;background:#13283a;border:1px solid #2d5776;border-radius:6px;padding:1px 6px}
#pcard .pcRole{font-weight:800;border-radius:6px;padding:1px 6px}#pcard .pcRole.adm{color:#ff8a96;background:#3a1218;border:1px solid #7a2632}#pcard .pcRole.mod{color:#8fd0ff;background:#10283c;border:1px solid #275a80}
#pcard .pcOn{color:#7ee2a0;font-weight:700}#pcard .pcOff{color:#8c9a91}
#pcard .pcTitle{margin-top:4px;display:inline-block;font:800 12.5px system-ui;letter-spacing:.3px;color:#ffd24d;text-shadow:0 0 8px #ffb80055}
#pcard .pcStats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#pcard .pcStat{background:#0b130f;border:1px solid #233a2d;border-radius:11px;padding:6px 8px;min-width:0}
#pcard .pcStat b{display:block;font:800 17px system-ui;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pcard .pcStat span{display:block;font-size:10.5px;letter-spacing:.3px;text-transform:uppercase;color:#88a596;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pcard .pcActs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#pcard .pcActs button,#pcard .pcRep button{min-height:40px;border-radius:11px;border:1px solid #2f5a40;background:#14261c;color:#e6f3ea;font:700 13px system-ui;cursor:pointer;padding:4px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pcard .pcActs button.pri{background:linear-gradient(180deg,#3fb46a,#23874a);border-color:#8fe0ae;color:#fff}
#pcard .pcActs button.gold{background:linear-gradient(180deg,#d9a531,#a8741a);border-color:#ffe08a;color:#1b1203}
#pcard .pcActs button.warn{background:#2a1416;border-color:#6b2b31;color:#ffb3b9}
#pcard .pcActs button:disabled{opacity:.62;cursor:default}
#pcard .pcRep{display:flex;flex-wrap:wrap;gap:6px;align-items:center}#pcard .pcRep>span{width:100%;font-size:12.5px;color:#ffb3b9;font-weight:700}#pcard .pcRep button{flex:1 1 30%}
#pcard .pcMsg{min-height:16px;font-size:12.5px;color:#9fe0b4}#pcard .pcMsg.bad{color:#ffb3b9}
#pcard .pcNote{font-size:12px;color:#8fa898}
#pcard .pcSkel{opacity:.55}
@media (max-aspect-ratio:1/1){#pcard .pcCard{flex-direction:column;overflow-y:auto}#pcard .pcL{flex:none}#pcard .pcStage{min-height:220px;flex:none;height:34vh}}
@media (max-height:430px) and (min-aspect-ratio:1/1){#pcard .pcCard{padding:9px;gap:10px}#pcard .pcR{gap:7px}#pcard .pcAv{width:48px;height:48px;font-size:19px}#pcard .pcName{font-size:18px}#pcard .pcStat{padding:4px 7px}#pcard .pcStat b{font-size:15px}#pcard .pcActs button,#pcard .pcRep button{min-height:38px;font-size:12.5px}}
.pcTap{cursor:pointer}
#online .wtr:not(.wth) .wnm b,#online .wroom .wrn b,#online .cmem .cmeta>b,#online .frow .fwho b{cursor:pointer}
#pcMine{margin-right:6px}
/* invite cards: inside World Chat in Quiet Falls, or a small tray at the top of the online screens */
.pcInvs{display:flex;flex-direction:column;gap:5px;pointer-events:auto;font-family:system-ui,-apple-system,sans-serif}
.pcInvs:empty{display:none}
#pcInvTray{position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);z-index:150;width:min(420px,92vw)}
.pcInv{display:flex;align-items:center;gap:7px;background:linear-gradient(180deg,#1d3326f2,#111d17f2);border:1px solid #4fae74;border-radius:12px;padding:6px 7px;box-shadow:0 6px 18px #0008;color:#eef5ef;font-size:12px;line-height:1.25;animation:pcIn .2s ease-out}
.pcInv.clan{border-color:#c79a2c;background:linear-gradient(180deg,#30291af2,#1a160ef2)}
.pcInv .pcIa{width:30px;height:30px;flex:none;border-radius:50%;object-fit:cover;display:flex;align-items:center;justify-content:center;font:800 12px system-ui;color:#fff}
.pcInv .pcIt{flex:1;min-width:0}.pcInv .pcIt b{color:#fff}.pcInv .pcIt small{display:block;color:#a9c3b2;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pcInv .pcChk{vertical-align:-3px}
.pcInv button{flex:none;min-height:30px;border-radius:9px;border:1px solid #8fe0ae;background:linear-gradient(180deg,#3fb46a,#23874a);color:#fff;font:800 11.5px system-ui;padding:0 9px;cursor:pointer}
.pcInv.clan button.ok{border-color:#ffe08a;background:linear-gradient(180deg,#d9a531,#a8741a);color:#1b1203}
.pcInv button.no{background:#0c1410;border-color:#ffffff33;color:#cfd8d2;padding:0 8px;font-weight:700}
#mpt .chatui .pcInvs{margin-top:2px}
#mpt .chatui .pcInv{font-size:11px;padding:5px 6px}#mpt .chatui .pcInv button{min-height:28px;font-size:11px;padding:0 7px}
`;

let hooks = {}, css = false, root = null, cur = null, stageOff = null, bound = false;
function ensureCss() { if (css) return; css = true; const s = document.createElement('style'); s.id = 'pcardCss'; s.textContent = landCss(CSS); /* v1.9.209 QA: rotated-portrait copy, see landCss.js */ document.head.append(s); }

async function rpc(name, args) {
  const c = await sb(); if (!c) throw new Error('You are offline. Check your connection and try again.');
  const { data, error } = await c.rpc(name, args || {});
  if (error) throw new Error(friendly(error.message));
  let d = data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { /* plain */ } }
  return d;
}
function friendly(m) {
  m = String(m || 'Something went wrong');
  const map = [[/sign in|need_user|not signed|auth/i, 'Sign in with Google to do that.'], [/already (friends|invited|requested|pending|reported)/i, 'That is already pending.'], [/already in your clan/i, 'They are already in your clan.'],
    [/officers only/i, 'Only clan leaders and officers can invite.'], [/join a clan first/i, 'Join a clan first.'], [/clan full/i, 'Your clan is full (30 members).'], [/too fast/i, 'Slow down a little and try again.'],
    [/banned/i, 'Your account cannot do that right now.'], [/player not found/i, 'That player has no online account yet.'], [/own account/i, "You can't report yourself."], [/invite gone/i, 'That invite has expired.'],
    [/switch clans/i, 'Leave your current clan first, then accept.'], [/Failed to fetch|NetworkError|offline/i, 'You are offline. Check your connection and try again.']];
  for (const [re, t] of map) if (re.test(m)) return t;
  return m.replace(/^rejected:\s*/i, '');
}

// ---------- local stats (own card: live device numbers, never lower than the server's) ----------
function localSelf() {
  const wk = LSget('atq.weekly.v1') || {}; const pt = wk.pt || {}; const life = pt.life || {}; const sv = LSget('atq3_save') || {};
  let look = null; try { look = getPlayLook(getActiveId()); } catch (e) { /* roster */ }
  const eq = pt.equipped && Array.isArray(pt.unlocked) && pt.unlocked.includes(pt.equipped) ? pt.equipped : null;
  return { title: eq, level: sv.level | 0 || null, look, life };
}
function mergeSelf(d, self, loc) {
  d = Object.assign({ found: true, kind: self.kind === 'google' ? 'player' : 'guest', stats: {} }, d || {});
  d.name = self.name || d.name || 'Survivor'; d.avatar = self.avatar || d.avatar || null;
  if (loc.look) { d.look = loc.look; d.char_name = loc.look.name || d.char_name; }
  if (loc.title !== undefined && loc.title !== null) d.title = loc.title; if (loc.level) d.level = Math.max(loc.level, d.level | 0);
  const s = d.stats = Object.assign({}, d.stats), L = loc.life;
  s.zombie_kills = Math.max(s.zombie_kills | 0, L.kills | 0); s.headshots = Math.max(s.headshots | 0, L.headshots | 0);
  s.pvp_kills = Math.max(s.pvp_kills | 0, L.pvpKills | 0); s.nights = Math.max(s.nights | 0, L.nights | 0);
  d.viewer = Object.assign({}, d.viewer, { self: true }); d.self = true;
  return d;
}

// ---------- 3D character preview ----------
async function mountStage(host, look) {
  if (stageOff) { try { stageOff(); } catch (e) { /* old */ } stageOff = null; }
  if (!look || typeof look !== 'object') return false;
  const myCur = cur;
  let canvas = null, renderer = null, scene = null, av = null, glHeld = false;
  try {
    const [THREE, A, D, AN, M, KC] = await Promise.all([import('three'), import('./avatar.js'), import('./dress.js'), import('./anim.js'), import('./motion.js'), import('./keemCustom.js')]);
    if (cur !== myCur || !host.isConnected) return false;
    canvas = document.createElement('canvas'); host.prepend(canvas);
    glHeld = true; acquireOverlayGL();
    renderer = new THREE.WebGLRenderer(previewRendererOpts({ canvas, alpha: true }));
    guardPreviewCanvas(canvas);
    renderer.setPixelRatio(previewPixelRatio(2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
    scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#e8f0ff', '#4a5248', 1.1));
    const k = new THREE.DirectionalLight('#fff4e6', 2.1); k.position.set(1.4, 2.5, 3); scene.add(k); const fill = new THREE.DirectionalLight('#c9e4ff', .75); fill.position.set(-2.2, 1.8, 1.6); scene.add(fill); const rim = new THREE.DirectionalLight('#ffe6d2', 1.3); rim.position.set(-1.2, 2.2, -3.2); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(.62, 40), new THREE.MeshStandardMaterial({ color: '#1f3328', roughness: 1 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const cam = new THREE.PerspectiveCamera(30, 1, .05, 30);
    const L = Object.assign({}, look); const bare = !L.exclusive && !L.skin && !L.v; const story = L.exclusive === 'skin.keem_story' && !KC.isKeemCustomLook(L);
    if (story || bare) { try { av = await M.makeKeemChar(bare ? null : L); try { av.play && av.play('Idle_Loop', { fade: 0 }); } catch (e) { /* idle */ } } catch (e) { av = null; } }
    if (!av) { const base = L.base || 'mp_m1'; const tpl = await A.loadBase(base); av = new A.Avatar(tpl); try { D.dress(av, Object.assign({ base }, L, { exclusive: undefined })); } catch (e) { console.warn('[pcard] dress', e); } }
    if (cur !== myCur || !host.isConnected) { try { av.dispose && av.dispose(); } catch (e) { /* x */ } try { disposeRenderer(renderer, canvas, scene); } catch (e) { /* x */ } if (glHeld) { glHeld = false; releaseOverlayGL(); } canvas.remove(); return false; }
    scene.add(av.root);
    let run = true, last = performance.now(), t = 0, rot = .35, drag = null, auto = true, sway = 0;
    canvas.addEventListener('pointerdown', e => { drag = e.clientX; auto = false; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* capture */ } });
    canvas.addEventListener('pointermove', e => { if (drag != null) { rot += (e.clientX - drag) * .013; drag = e.clientX; } });
    canvas.addEventListener('pointerup', () => { drag = null; });
    const frame = now => { if (!run) return; requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      if (auto) { sway += dt; rot = .35 * Math.sin(sway * .55); }
      av.root.rotation.y = rot; try { if (av.mixer) av.mixer.update(dt); else AN.animate(av, t, 0); } catch (e) { /* anim */ }
      const s = av.root.scale.y || 1, fit = Math.max(1, .62 / cam.aspect);
      cam.position.set(0, 1.0 * s, 3.75 * fit); cam.lookAt(0, .9 * s, 0); renderer.render(scene, cam); };
    requestAnimationFrame(frame);
    host.classList.add('has3d'); const big = host.querySelector('.pcBig'); if (big) big.style.display = 'none';
    const sp = host.querySelector('.pcSpin'); if (sp) sp.textContent = 'Drag to turn';
    stageOff = () => { run = false; try { scene.remove(av.root); av.dispose && av.dispose(); } catch (e) { /* x */ } try { disposeRenderer(renderer, canvas, scene); } catch (e) { /* x */ } if (glHeld) { glHeld = false; releaseOverlayGL(); } canvas.remove(); };
    return true;
  } catch (e) {
    try { av && av.dispose && av.dispose(); } catch (x) { /* x */ }
    try { if (renderer || canvas) disposeRenderer(renderer, canvas, scene); } catch (x) { /* x */ }
    try { canvas && canvas.remove(); } catch (x) { /* x */ }
    if (glHeld) { glHeld = false; releaseOverlayGL(); }
    console.warn('[pcard] character preview unavailable', e && e.message); return false;
  }
}

// ---------- the card ----------
function build() {
  ensureCss();
  root = document.createElement('div'); root.id = 'pcard'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Player profile');
  root.innerHTML = '<div class="pcBack"></div><div class="pcCard"><button type="button" class="pcX" aria-label="Close">✕</button><div class="pcL"><div class="pcStage"></div><div class="pcCharNm"></div></div><div class="pcR"></div></div>';
  document.body.append(root);
  root.querySelector('.pcBack').addEventListener('click', closePlayerCard);
  root.querySelector('.pcX').addEventListener('click', closePlayerCard);
  addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('on')) { e.stopPropagation(); closePlayerCard(); } }, true);
  ['pointerdown', 'touchstart', 'keydown'].forEach(ev => root.addEventListener(ev, e => e.stopPropagation()));
}
export function closePlayerCard() {
  if (!root) return; root.classList.remove('on'); cur = null;
  if (stageOff) { try { stageOff(); } catch (e) { /* x */ } stageOff = null; }
}
export const playerCardOpen = () => !!(root && root.classList.contains('on'));

/** target: { uid, name, board ('surv'|'all'), avatar, look, self } */
export async function openPlayerCard(target = {}) {
  if (!root) build();
  const my = cur = { t: target, at: Date.now() };
  root.classList.add('on');
  const stage = root.querySelector('.pcStage');
  if (stageOff) { try { stageOff(); } catch (e) { /* x */ } stageOff = null; }
  stage.className = 'pcStage'; stage.innerHTML = `${avHTML(target.name, target.avatar, 'pcBig')}<div class="pcSpin">Loading character…</div>`;
  root.querySelector('.pcCharNm').innerHTML = '';
  paint({ found: true, name: target.name || 'Survivor', avatar: target.avatar || null, stats: {}, viewer: {} }, true);
  let d = null, me = null;
  try { me = await getUser().catch(() => null); } catch (e) { me = null; }
  const selfish = target.self || (me && target.uid && me.id === target.uid);
  try {
    if (selfish) {
      const self = (hooks.self ? await hooks.self().catch(() => null) : null) || { name: target.name, kind: me ? 'google' : 'guest' };
      const uid = (me && me.id) || null; let srv = null;
      if (uid && isUuid(uid)) srv = await rpc('player_card', { p_user: uid }).catch(() => null);
      d = mergeSelf(srv && srv.found ? srv : null, Object.assign({ kind: me ? 'google' : 'guest' }, self), localSelf());
    } else if (target.uid && isUuid(target.uid)) d = await rpc('player_card', { p_user: target.uid });
    else if (target.name) d = await rpc('player_card', { p_name: target.name, p_board: target.board || null });
  } catch (e) { if (my !== cur) return; d = { found: false, error: e.message }; }
  if (my !== cur) return;
  if (!d || !d.found) {
    d = Object.assign({ found: false, name: target.name || 'Survivor', avatar: target.avatar || null, stats: null, viewer: {} }, d && d.error ? { error: d.error } : {});
  }
  if (!d.look && target.look) d.look = target.look; // live look from the room (what everyone sees right now)
  if (!d.char_name && d.look && d.look.name) d.char_name = d.look.name;
  d.signedIn = !!me; d.meId = me && me.id;
  my.d = d; paint(d, false);
  const ok = await mountStage(stage, d.look);
  if (my !== cur) return;
  if (!ok) { const sp = stage.querySelector('.pcSpin'); if (sp) sp.textContent = d.look ? 'Character preview unavailable' : 'No online character yet'; }
}

function statTiles(s) {
  const tiles = [['Zombie kills', s.zombie_kills], ['Headshots', s.headshots], ['PvP kills', s.pvp_kills], ['Nights survived', s.nights], ['Best wave', s.best_wave], ['Games played', s.runs]];
  if (s.sessions > (s.runs | 0)) tiles[5] = ['Sessions', s.sessions];
  return tiles.map(([k, v]) => `<div class="pcStat"><b>${fmt(v)}</b><span>${k}</span></div>`).join('');
}
function paint(d, skel) {
  const R = root.querySelector('.pcR'); const v = d.viewer || {}; const self = !!(d.self || v.self);
  const title = titleName(d.title);
  const roleTxt = d.role === 'admin' ? '<span class="pcRole adm">Admin</span>' : d.role === 'moderator' ? '<span class="pcRole mod">Moderator</span>' : '';
  const liveRk = (() => { try { if (self) return myLevel(); const T = window.__mpTown; if (T && T.remotes) for (const r of T.remotes.values()) if (r && ((d.id && r.uid === d.id) || (r.name && r.name === d.name)) && netLv(r.rk)) return netLv(r.rk); } catch (e) { /* town */ } return 0; })();
  const rkBadge = liveRk ? badgeHTML(liveRk) : (d.id && d.found !== false && !skel ? rkSlot(d.id) : '');
  const sub = [rkBadge, d.clan && d.clan.tag ? `<span class="pcTag" title="${esc(d.clan.name || '')}">[${esc(d.clan.tag)}]</span>` : '', d.level ? `<span class="pcLvl">Level ${fmt(d.level)}</span>` : '', roleTxt,
    d.kind === 'guest' ? '<span>Guest player</span>' : '', !skel && d.found && d.kind === 'player' && !self ? (d.online ? '<span class="pcOn">● Online</span>' : '<span class="pcOff">○ Offline</span>') : '', self ? '<span class="pcOn">This is you</span>' : ''].filter(Boolean).join('');
  root.querySelector('.pcCharNm').innerHTML = d.char_name ? `Online character · <b>${esc(d.char_name)}</b>` : (skel ? '' : 'Online character');
  R.innerHTML = `<div class="pcHead">${avHTML(d.name, d.avatar, 'pcAv')}<div class="pcWho"><div class="pcName"><span class="nm">${esc(d.name || 'Survivor')}</span>${checkSVG(d.role, 20)}</div>
      <div class="pcSub">${sub}</div>${title ? `<div class="pcTitle">★ ${esc(title)}</div>` : ''}</div></div>
    ${skel ? `<div class="pcStats pcSkel">${statTiles({})}</div>` : d.stats ? `<div class="pcStats">${statTiles(d.stats)}</div>` : `<div class="pcNote">${esc(d.error || 'No profile found for this player yet. Stats show up after they play online.')}</div>`}
    <div class="pcActs"></div><div class="pcMsg" role="status"></div>`;
  if (!skel) paintActs(d);
}
function canGameInvite(d) {
  const T = inTown() ? window.__mpTown : null;
  if (T && T.remotes) for (const r of T.remotes.values()) if (r && r.uid && r.uid === d.id) return { off: 'In your game' };
  return { ok: true };
}
function paintActs(d) {
  const box = root.querySelector('.pcActs'); const v = d.viewer || {}; box.innerHTML = '';
  if (d.self || v.self) { box.style.display = 'none'; return; }
  if (!d.found || d.kind !== 'player' || !d.id) { box.style.display = 'none'; return; }
  box.style.display = '';
  const b = (id, label, cls, dis) => `<button type="button" data-a="${id}" class="${cls || ''}"${dis ? ' disabled' : ''}>${label}</button>`;
  const rel = v.relation || 'none';
  const fr = rel === 'friends' ? b('fr', '✓ Friends', '', 1) : rel === 'outgoing' ? b('fr', 'Request Sent', '', 1) : rel === 'incoming' ? b('fracc', 'Accept Friend', 'pri') : b('fr', 'Add Friend', 'pri');
  const cl = v.invited ? b('cl', 'Clan Invited ✓', '', 1) : v.can_invite ? b('cl', 'Clan Invite', 'gold') : d.clan && d.meClan && d.clan.id === d.meClan ? b('cl', 'Same Clan', '', 1) : b('cl', 'Clan Invite', 'gold');
  const gi = canGameInvite(d); const gm = gi.off ? b('gm', gi.off, '', 1) : b('gm', 'Game Invite', 'pri');
  const dm = dmOpener();
  box.innerHTML = fr + cl + gm + (dm ? b('dm', 'Message') : b('dm', 'Message')) + b('rep', 'Report', 'warn');
  box.onclick = e => { const btn = e.target.closest('button[data-a]'); if (!btn || btn.disabled) return; act(btn.dataset.a, btn, d); };
}
const dmOpener = () => { try { const a = window.__atq || {}; return typeof a.openDM === 'function' ? a.openDM : (typeof a.openDm === 'function' ? a.openDm : null); } catch (e) { return null; } };
function say(t, bad) { const m = root && root.querySelector('.pcMsg'); if (!m) return; m.textContent = t || ''; m.classList.toggle('bad', !!bad); }
async function act(a, btn, d) {
  const v = d.viewer || {};
  if (!d.signedIn && a !== 'dm') { say('Sign in with Google (Online → Profile) to add friends, invite and report.', true); return; }
  const busy = (t) => { btn.disabled = true; btn.dataset.old = btn.textContent; btn.textContent = t; };
  const done = (t, keep = true) => { btn.textContent = t; btn.disabled = keep; };
  const fail = e => { btn.disabled = false; btn.textContent = btn.dataset.old || btn.textContent; say(friendly(e && e.message), true); };
  try {
    if (a === 'fr') { busy('Sending…'); await rpc('send_friend_request', { target_uid: d.id }); v.relation = 'outgoing'; done('Request Sent'); say('Friend request sent to ' + d.name + '.'); }
    else if (a === 'fracc') { busy('Accepting…'); await rpc('respond_friend_request', { req_id: v.req_id, accept: true }); v.relation = 'friends'; done('✓ Friends'); say('You and ' + d.name + ' are now friends.'); }
    else if (a === 'cl') {
      if (!v.can_invite) { say(d.clan && d.meClan === d.clan.id ? 'They are already in your clan.' : 'Join a clan as leader or officer to invite players.', true); return; }
      busy('Inviting…'); await rpc('send_clan_invite', { target_uid: d.id }); v.invited = true; done('Clan Invited ✓'); say('Clan invite sent to ' + d.name + '.');
    } else if (a === 'gm') { busy('Inviting…'); await gameInvite(d, btn); }
    else if (a === 'dm') {
      const o = dmOpener(); if (!o) { say('Private messages are not available in this version yet.', true); return; }
      const t = { id: d.id, name: d.name, avatar: d.avatar }; closePlayerCard(); try { o(d.id, t); } catch (e) { /* dm */ }
    } else if (a === 'rep') reportFlow(d);
  } catch (e) { fail(e); }
}
async function gameInvite(d, btn) {
  const T = inTown() ? window.__mpTown : null;
  if (T) {
    const room = String(T.room || '');
    if (!(T.online && T.online()) || !ROOM_RE.test(room)) { btn.disabled = false; btn.textContent = 'Game Invite'; say('Start an online game (not Practice) to invite players.', true); return; }
    const title = (hooks.roomTitle && hooks.roomTitle()) || null;
    await rpc('send_game_invite', { target_uid: d.id, p_room: room, p_title: title });
    btn.textContent = 'Invite Sent ✓'; say('Game invite sent. ' + d.name + ' gets a Join Game card in World Chat.'); return;
  }
  // not in a game yet: open a private friend room, invite them, then take us there
  if (!hooks.newCode || !hooks.joinCode) { btn.disabled = false; btn.textContent = 'Game Invite'; say('Open Online to start a game first.', true); return; }
  const code = await hooks.newCode();
  const title = hooks.friendTitle ? await hooks.friendTitle().catch(() => null) : null;
  await rpc('send_game_invite', { target_uid: d.id, p_room: 'code-' + code, p_title: title });
  btn.textContent = 'Invite Sent ✓'; say('Invite sent! Starting your friend room ' + code + '…');
  setTimeout(() => { closePlayerCard(); hooks.joinCode(code); }, 900);
}
function reportFlow(d) {
  const box = root.querySelector('.pcActs'); const old = box.innerHTML; box.className = 'pcRep';
  box.innerHTML = `<span>Report ${esc(d.name)} for…</span>${[['cheating', 'Cheating'], ['harassment', 'Harassment'], ['bad name', 'Bad name'], ['spam', 'Spam'], ['other', 'Other']].map(([k, t]) => `<button type="button" data-r="${k}">${t}</button>`).join('')}<button type="button" data-r="">Cancel</button>`;
  box.onclick = async e => {
    const b = e.target.closest('button[data-r]'); if (!b) return;
    const back = () => { box.className = 'pcActs'; box.innerHTML = old; paintActs(d); };
    if (!b.dataset.r) { back(); return; }
    box.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try { await rpc('mp_report', { p_type: b.dataset.r === 'bad name' ? 'name' : 'player', p_reason: b.dataset.r, p_user: d.id }); back(); say('Report sent. Thanks — a moderator will look at it.'); }
    catch (er) { back(); say(friendly(er.message), true); }
  };
}

// ---------- event delegation (lobby / chat / leaderboard / clans / friends) ----------
function targetFrom(el) {
  if (el.closest('#pcard') || el.closest('.pcInvs')) return null;
  if (el.closest('button,input,select,textarea,a,canvas')) return null;
  // World Chat in Quiet Falls: the sender's name
  const line = el.closest('#mpt .chatlog > div');
  if (line) {
    if (!el.closest('b')) return null;
    const box = line.parentElement, i = [...box.children].indexOf(line);
    const log = (window.__mpChat && window.__mpChat.log && window.__mpChat.log()) || []; const m = log[i]; if (!m) return null;
    let look = null, uid = m.uid || null; const T = window.__mpTown;
    if (T && T.remotes) for (const r of T.remotes.values()) if (r && ((uid && r.uid === uid) || (!uid && r.name === m.name))) { look = r.look || null; uid = uid || r.uid || null; break; }
    return m.self ? { self: true, name: m.name } : { uid, name: m.name, look };
  }
  const on = el.closest('#online'); if (!on) return el.closest('[data-pcard-uid]') ? { uid: el.closest('[data-pcard-uid]').dataset.pcardUid, name: el.closest('[data-pcard-uid]').dataset.pcardName || '' } : null;
  if (el.closest('#wProf .wav, #wProf .wpn b')) return { self: true };
  const tr = el.closest('#wRows .wtr:not(.wth)');
  if (tr) {
    const rows = tr.parentElement; if (rows && rows.querySelector('.cth')) return null; // clan board rows are clans, not players
    if (tr.classList.contains('lb2clan')) return null; // AQG-144 clan rows on the full-screen board
    const nm = tr.querySelector('.wnm b'); const name = nm ? nm.textContent.trim() : ''; if (!name) return null;
    if (tr.classList.contains('me') || tr.classList.contains('mepin')) return { self: true, name };
    const mode = on.querySelector('#wBoardMode button.sel'); const img = tr.querySelector('img.wav');
    return { name, board: mode && mode.dataset.mode === 'all' ? 'all' : 'surv', avatar: img ? img.getAttribute('src') : null };
  }
  const room = el.closest('#wRooms .wroom');
  if (room) { const img = room.querySelector('img.wav'); return { uid: room.dataset.uid || null, name: room.dataset.host || '', avatar: img ? img.getAttribute('src') : null }; }
  const mem = el.closest('.cmem[data-id]');
  if (mem) { const nm = mem.querySelector('.cmeta>b'); const img = mem.querySelector('img'); return { uid: mem.dataset.id, name: nm ? nm.textContent.trim() : '', avatar: img ? img.getAttribute('src') : null, meIfSelf: true }; }
  const fr = el.closest('.frow[data-id]');
  if (fr) { const nm = fr.querySelector('.fwho b'); const img = fr.querySelector('img'); return { uid: fr.dataset.id, name: nm ? (nm.childNodes[0] || nm).textContent.trim() : '', avatar: img ? img.getAttribute('src') : null }; }
  const any = el.closest('[data-pcard-uid]'); if (any) return { uid: any.dataset.pcardUid, name: any.dataset.pcardName || '' };
  return null;
}
function onDocClick(e) {
  const el = e.target; if (!(el instanceof Element)) return;
  const t = targetFrom(el); if (!t) return;
  if (!t.self && !t.uid && !t.name) return;
  e.preventDefault(); e.stopPropagation();
  openPlayerCard(t);
}

// ---------- incoming invites: Join Game / Accept cards in World Chat (or a tray on the online screens) ----------
const shown = new Map(); let pcMo = null; let pollT = null, polling = false, lastClan = 0, signed = null, signedAt = 0;
const gone = (() => { try { return new Set(JSON.parse(sessionStorage.getItem('atq.pcinv.gone') || '[]')); } catch (e) { return new Set(); } })();
const forget = id => { gone.add(id); try { sessionStorage.setItem('atq.pcinv.gone', JSON.stringify([...gone].slice(-80))); } catch (e) { /* x */ } };
function invHost() {
  const chat = inTown() && document.querySelector('#mpt .chatui');
  if (chat) { let h = chat.querySelector('.pcInvs'); if (!h) { h = document.createElement('div'); h.className = 'pcInvs'; chat.append(h); } return h; }
  const onlineVis = document.querySelector('#online:not(.hidden)'); if (!onlineVis) return null;
  let tray = document.getElementById('pcInvTray'); if (!tray) { tray = document.createElement('div'); tray.id = 'pcInvTray'; tray.className = 'pcInvs'; document.body.append(tray); }
  return tray;
}
function renderInvites() {
  ensureCss();
  document.querySelectorAll('.pcInvs').forEach(h => { if (h !== invHost()) h.innerHTML = ''; });
  const h = invHost(); if (!h) return;
  const list = [...shown.values()].filter(x => !gone.has(x.key)).slice(0, 3);
  h.innerHTML = list.map(x => x.kind === 'game'
    ? `<div class="pcInv game" data-k="${esc(x.key)}">${avHTML(x.name, x.avatar, 'pcIa')}<div class="pcIt"><b>${esc(x.name)}</b>${checkSVG(x.role, 13)} invited you to play<small>🎮 ${esc(x.title || 'Quiet Falls')}${x.code ? ' · code ' + esc(x.code) : ''}</small></div><button type="button" class="ok" data-do="join">Join Game</button><button type="button" class="no" data-do="no" aria-label="Dismiss">✕</button></div>`
    : `<div class="pcInv clan" data-k="${esc(x.key)}">${avHTML(x.name, x.avatar, 'pcIa')}<div class="pcIt"><b>${esc(x.name)}</b> invited you to <b>[${esc(x.tag)}]</b><small>🛡 ${esc(x.clan || 'Clan')} · ${x.members | 0}/30 members</small></div><button type="button" class="ok" data-do="acc">Accept Invite</button><button type="button" class="no" data-do="no" aria-label="Dismiss">✕</button></div>`).join('');
}
async function onInvClick(e) {
  const b = e.target.closest && e.target.closest('.pcInv button[data-do]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const card = b.closest('.pcInv'); const x = shown.get(card.dataset.k); if (!x) return;
  const small = card.querySelector('small');
  b.disabled = true;
  try {
    if (b.dataset.do === 'no') { forget(x.key); shown.delete(x.key); renderInvites(); (x.kind === 'game' ? rpc('respond_game_invite', { p_id: x.id, p_accept: false }) : rpc('respond_clan_invite', { invite_id: x.id, accept: false, p_switch: false })).catch(() => {}); return; }
    if (x.kind === 'game') {
      b.textContent = 'Joining…'; const r = await rpc('respond_game_invite', { p_id: x.id, p_accept: true }); forget(x.key); shown.delete(x.key); renderInvites();
      await joinInvite((r && r.room) || x.room, (r && r.title) || x.title);
    } else {
      b.textContent = 'Joining…'; await rpc('respond_clan_invite', { invite_id: x.id, accept: true, p_switch: false }); forget(x.key); shown.delete(x.key); renderInvites();
      toastAny('You joined [' + x.tag + '] ' + (x.clan || ''));
    }
  } catch (er) { b.disabled = false; b.textContent = b.dataset.do === 'join' ? 'Join Game' : 'Accept Invite'; if (small) small.textContent = friendly(er.message); }
}
function toastAny(t) { try { if (inTown() && window.__mpTown.toast) { window.__mpTown.toast(t); return; } } catch (e) { /* x */ } try { const s = document.querySelector('#wGamesInfo'); if (s) { s.textContent = t; s.classList.add('warn'); setTimeout(() => s.classList.remove('warn'), 4000); } } catch (e) { /* x */ } }
async function joinInvite(room, title) {
  if (!ROOM_RE.test(String(room || ''))) return;
  const T = inTown() ? window.__mpTown : null;
  if (T) { if (T.room === room) { toastAny('You are already in that game.'); return; } try { T.exit(); } catch (e) { /* exit */ }
    for (let i = 0; i < 60 && inTown(); i++) await new Promise(r => setTimeout(r, 150)); await new Promise(r => setTimeout(r, 300)); }
  const m = /^code-(\d{4})$/.exec(room);
  if (m && hooks.joinCode) return hooks.joinCode(m[1]);
  if (hooks.joinRoom) return hooks.joinRoom(room, title);
}
async function poll() {
  if (polling || document.hidden) return; polling = true;
  try {
    if (signed === null || Date.now() - signedAt > 60000) { signedAt = Date.now(); signed = !!(await getUser().catch(() => null)); }
    if (!signed || !invHost()) return;
    const g = await rpc('my_game_invites').catch(() => null);
    const live = new Set();
    if (Array.isArray(g)) for (const x of g) { const key = 'g:' + x.id; live.add(key); if (!shown.has(key)) { const m = /^code-(\d{4})$/.exec(x.room || ''); shown.set(key, { key, kind: 'game', id: x.id, name: x.name, avatar: x.avatar, role: x.role, room: x.room, title: x.title, code: m ? m[1] : '' }); } }
    if (Date.now() - lastClan > 30000 || !g) {
      lastClan = Date.now(); const c = await rpc('list_clan_invites').catch(() => null);
      if (c && Array.isArray(c.incoming)) for (const x of c.incoming) { const key = 'c:' + x.id; live.add(key); if (!shown.has(key)) shown.set(key, { key, kind: 'clan', id: x.id, name: x.inviter, avatar: x.inviter_avatar, tag: x.clan_tag, clan: x.clan_name, members: x.members }); }
      else for (const k of shown.keys()) if (k.startsWith('c:')) live.add(k);
    } else for (const k of shown.keys()) if (k.startsWith('c:')) live.add(k);
    for (const k of [...shown.keys()]) if (!live.has(k)) shown.delete(k);
    renderInvites();
  } catch (e) { /* offline */ } finally { polling = false; }
}
export function pollInvites() { signed = null; return poll(); }

/** Wire the profile card + invite cards. `h` = hooks from world.js: { self, newCode, joinCode, joinRoom, friendTitle, roomTitle }. */
export function attachPlayerCards(onlineRoot, h = {}) {
  hooks = Object.assign(hooks, h); ensureCss();
  if (!bound) {
    bound = true;
    document.addEventListener('click', onDocClick, true);
    document.addEventListener('click', onInvClick, true);
    pollT = setInterval(poll, 15000); setTimeout(poll, 1500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
    try { window.__atq = window.__atq || {}; window.__atq.openPlayerCard = openPlayerCard; window.__atq.closePlayerCard = closePlayerCard; } catch (e) { /* x */ }
    if (isLocal()) window.__atqPlayerCard = { open: openPlayerCard, close: closePlayerCard, poll: pollInvites, shown: () => [...shown.values()], render: renderInvites };
  }
  if (onlineRoot && !onlineRoot.querySelector('#pcMine')) {
    const hr = onlineRoot.querySelector('.wheadR');
    if (hr) { const b = document.createElement('button'); b.type = 'button'; b.className = 'wset'; b.id = 'pcMine'; b.textContent = 'My Card'; b.setAttribute('aria-label', 'View my player card'); b.addEventListener('click', e => { e.stopPropagation(); openPlayerCard({ self: true }); }); hr.prepend(b); }
  }
  // repaint invite cards whenever the town chat appears / the online screen shows
  if (!pcMo) { // v1.9.230: one observer per page (every attach used to add another)
    pcMo = new MutationObserver(() => { if (shown.size) renderInvites(); });
    try { pcMo.observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* x */ }
  }
}
