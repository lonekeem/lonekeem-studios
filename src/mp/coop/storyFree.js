// AQG-97: the voiced STORY co-op missions inside Survival free roam (online lobby and practice solo).
// Each story survivor (Tess at Ash Farm, Boone at River Gas, June at the Logging Camp, Cal at Granite Quarry, Mina at Ridge Lookout and the four
// island survivors) stands at their mission spot. Walk up -> "Talk to Tess · The Last Harvest" -> a short brief card (Start / Not now) -> the existing
// coop.js story mission runs in place (startCoop with inPlace) and hands the player back to free roam when it ends.
// Lobby rules: ONE story mission at a time per lobby (the other givers show 'busy'), the starter owns the mission state (coop.js fails over to the
// lowest member id), everyone else in the lobby gets an invite (Join) and a busy giver of a running mission offers 'Join'. Horde nights: a mission can
// not be started while a horde is on, and while a mission runs the host does not start a new horde (the dusk is skipped, the night counter is not used up).
// Cheap: a giver's character is only built within 80 m and freed beyond 120 m; far givers are one shared-texture sprite.
import * as THREE from 'three';
import { STORY_MISSIONS } from './storyMissions.js';
import { readDone, markDone, drawStoryIcon } from './storyCore.js';
import { NO_DOWN_BONUS } from './missions.js';
import { loadZombieModels } from '../town/zombies.js';
import { Char } from '../../game/chars.js';
import { randomLook } from '../../game/looks.js';
import { heightAt } from '../town/wilds.js';
import { BOUNDS } from '../town/map.js';
import { resolveQuality } from '../../game/quality.js';
import { fmtDist } from '../../game/units.js';

const CSS = `#stCard,#stInv{position:absolute;font-family:system-ui,sans-serif;color:#fff;box-sizing:border-box}
#stCard{left:50%;top:50%;transform:translate(-50%,-50%);z-index:41;width:min(440px,86vw);max-height:calc(100% - 24px);overflow:auto;background:linear-gradient(#1b2840f2,#101a2cf2);border:1px solid #4ea8ff99;border-radius:18px;padding:14px 18px;box-shadow:0 8px 30px #000a;text-align:center;pointer-events:auto}
#stCard .ck{font:700 11px system-ui;letter-spacing:.22em;color:#7cc0ff}#stCard h3{margin:2px 0 2px;font:800 20px system-ui;letter-spacing:.04em}
#stCard p{margin:6px 0;font-size:13px;line-height:1.35;opacity:.93}#stCard .cpl{font-size:12px;opacity:.82}#stCard .nb{font-size:12px;color:#ffd34a;margin:4px 0}
#stCard .cbtns{display:flex;gap:10px;justify-content:center;margin-top:10px;flex-wrap:wrap}
#stCard button,#stInv button{font:700 14px system-ui;color:#fff;background:#2b3a52;border:1px solid #ffffff44;border-radius:12px;min-height:44px;padding:8px 18px}#stCard button.pri,#stInv button.pri{background:#2f8cff;border-color:#9bd0ff;color:#fff}
#stInv{left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 54px);transform:translateX(-50%);z-index:41;display:flex;align-items:center;gap:10px;max-width:min(92vw,560px);background:linear-gradient(#1b2840f5,#101a2cf5);border:1px solid #4ea8ffaa;border-radius:16px;padding:7px 10px 7px 14px;box-shadow:0 6px 22px #000a;pointer-events:auto}
#stInv .tx{font:600 13px/1.25 system-ui}#stInv .tx b{color:#7cc0ff}#stInv .tx small{display:block;opacity:.75;font-size:11px}#stInv button{min-height:40px;padding:6px 14px;font-size:13px;flex:none}
body.stcard #prompt,body.stcard #wbar,body.stcard #hudr2,body.stcard #mpt .chatui,body.stcard #xhair,body.stcard #touch{visibility:hidden!important;pointer-events:none!important}
@media (max-height:420px){#stCard{padding:10px 14px}#stCard p{margin:4px 0;font-size:12.5px}#stInv{top:calc(max(4px,env(safe-area-inset-top)) + 46px)}}`;
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = () => Math.random().toString(36).slice(2, 8);
const LOAD_R = 80, DROP_R = 120, BUB_R = 160, ACT_R = 2.7, ANIM_R = 55;

function bubbleTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  g.translate(48, 46); g.scale(1, 1);
  // draw with the shared map icon so the 3D marker matches the map
  drawStoryIcon(g, 0, 0, 34, kind === 'busy' ? 'busy' : 'open', kind === 'done');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function tagSprite(text, sub) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 84; const g = c.getContext('2d');
  g.fillStyle = '#10213acc'; g.beginPath(); g.roundRect ? g.roundRect(6, 8, 308, 68, 18) : g.rect(6, 8, 308, 68); g.fill(); g.strokeStyle = '#4ea8ffcc'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#fff'; g.font = '800 30px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text.slice(0, 16), 160, 31);
  g.fillStyle = '#9bd0ff'; g.font = '600 20px system-ui'; g.fillText(sub.slice(0, 26), 160, 58);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, fog: false, depthWrite: false })); s.scale.set(.92, .24, 1); s.renderOrder = 21; return s;
}

export function attachStoryFree(o) {
  const { scene, W, col, me, net, toast, root, getApi, getHorde, getMap, getZ, myName, aud } = o;
  if (!document.getElementById('stCard-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'stCard-css', textContent: CSS }));
  const sdone = () => readDone().done;
  let DONE = sdone();
  const nudge = (x0, z0) => { let x = x0, z = z0; for (let k = 0; k < 30 && col.hit(x, z, .5); k++) { const a = k * 1.1, d = .8 + k * .3; x = x0 + Math.cos(a) * d; z = z0 + Math.sin(a) * d; } return [x, z]; };
  const G = STORY_MISSIONS.map(m => { const st = m.stages.find(s => s.kind === 'talk') || m.stages[0]; const [x, z] = nudge(st.p[0], st.p[1]); return { m, name: (m.npc && m.npc.name) || m.survivor || 'Survivor', x, z, y: 0, c: null, loading: false, tag: null, bub: null, face: -Math.PI / 2, anim: '' }; });
  for (const g of G) g.y = heightAt(W, g.x, g.z) || 0;
  const mats = { open: null, busy: null, done: null }; const matOf = k => mats[k] || (mats[k] = new THREE.SpriteMaterial({ map: bubbleTex(k), transparent: true, depthTest: false, depthWrite: false, fog: false }));
  for (const g of G) { const s = new THREE.Sprite(matOf('open')); s.scale.set(.78, .78, 1); s.renderOrder = 22; s.visible = false; s.position.set(g.x, g.y + 2.75, g.z); scene.add(s); g.bub = s; }

  // ---------- lobby state: ONE story mission at a time ----------
  let LS = null; // { m, run, host, mem[], ph, at } from the mission host's 'sqA'
  let cur = null; // my running mission { id, run, h }
  let starting = false, inv = null, cardEl = null, lib = null, libP = null, disposed = false; let presT = 0, invT = 0; /* presence + invite timers run on the wall clock: a slow phone must not look 'gone' */
  const now = () => performance.now();
  const lobbyBusy = () => !!(LS && LS.ph === 'go' && (cur ? true : now() - LS.at < 10000));
  const busyId = () => lobbyBusy() ? LS.m : null;
  const hordeOn = () => { try { const h = getHorde && getHorde(); return !!(h && h.active()); } catch (e) { return false; } };
  const giverOf = id => G.find(g => g.m.id === id);

  // ---------- giver characters (built near, freed far) ----------
  async function getLib() { if (lib) return lib; if (!libP) libP = loadZombieModels().then(r => (lib = r.lib)); return libP; }
  async function build(g) {
    if (g.c || g.loading || disposed) return; g.loading = true;
    try {
      const L = await getLib(); if (disposed) return; const npc = g.m.npc || {}; const wantFem = !!npc.fem; let seed = npc.seed || 41; let look = randomLook(seed, false);
      for (let k = 0; k < 24 && !!look.fem !== wantFem; k++) { seed++; look = randomLook(seed, false); }
      look = Object.assign(look, { rig: wantFem ? 'genf' : 'genm', fem: wantFem, outfit: npc.outfit || (wantFem ? 'shacket' : 'flannel') }); // the same look coop.js gives the survivor (v1.9.70 base)
      const c = new Char(L, look, 1); c.root.position.set(g.x, g.y, g.z); c.root.rotation.y = g.face; c.play('Idle_Loop', { fade: 0 }); scene.add(c.root); g.c = c; g.anim = 'Idle_Loop';
      g.tag = tagSprite(g.name, g.m.name); g.tag.position.set(g.x, g.y + 2.2, g.z); scene.add(g.tag);
    } catch (e) { console.warn('[story] giver', g.name, e); }
    g.loading = false;
  }
  function drop(g) {
    if (g.c) { // NOT disposeChar: it frees the shared lib textures, and the town drops their CPU copy after upload (the next giver would render black). Only per-instance things go.
      try { const c = g.c; if (c.mixer) { c.mixer.stopAllAction(); if (c.model) c.mixer.uncacheRoot(c.model); } scene.remove(c.root); const sk = new Set(); c.root.traverse(o => { if (o.isSkinnedMesh && o.skeleton && !sk.has(o.skeleton)) { sk.add(o.skeleton); try { o.skeleton.dispose(); } catch (e) { /* ignore */ } } }); } catch (e) { /* ignore */ } g.c = null; }
    if (g.tag) { scene.remove(g.tag); try { g.tag.material.map.dispose(); g.tag.material.dispose(); } catch (e) { /* ignore */ } g.tag = null; }
  }

  function update(dt, t) {
    if (disposed) return; const b = busyId();
    for (const g of G) {
      const d = Math.hypot(g.x - me.x, g.z - me.z); const mine = !!(cur && cur.id === g.m.id);
      const busyOther = !!(b && b !== g.m.id); const kind = busyOther || (b === g.m.id && !mine) ? 'busy' : (DONE[g.m.id] ? 'done' : 'open');
      g.bub.visible = d < BUB_R && !mine; if (g.bub.visible) { const m2 = matOf(kind); if (g.bub.material !== m2) g.bub.material = m2; g.bub.position.y = g.y + 2.75 + Math.sin(t * 2.2 + g.x) * .06; const sc = Math.min(1.5, .78 + d * .004); g.bub.scale.set(sc, sc, 1); }
      if (mine) { if (g.c) drop(g); continue; }
      if (d < LOAD_R && !g.c && !g.loading) build(g);
      if (g.c && d > DROP_R) drop(g);
      if (g.c) {
        if (d < 9) { const want = Math.atan2(me.x - g.x, me.z - g.z); const df = Math.atan2(Math.sin(want - g.face), Math.cos(want - g.face)); g.face += df * Math.min(1, dt * 3); g.c.root.rotation.y = g.face; }
        if (d < ANIM_R) g.c.mixer.update(dt);
        if (g.tag) { g.tag.visible = d < 36; }
      }
    }
    // presence of the mission I host (everyone in the lobby learns 'busy' + who is on it)
    if (cur && cur.h) { const i = cur.h.info(); LS = { m: cur.id, run: cur.run, host: i.host, mem: i.mem, ph: i.ph === 'won' || i.ph === 'lost' ? i.ph : 'go', at: now() }; if (i.hostMe && now() - presT > 1500) { presT = now(); net.evt({ t: 'sqA', m: cur.id, run: cur.run, host: net.id, mem: i.mem, ph: LS.ph }); } }
    else if (LS && LS.ph === 'go' && now() - LS.at > 10000) LS = null;
    if (inv) { if (now() > invT ||  cur || !(LS && LS.run === inv.run && LS.ph === 'go')) hideInvite(); }
  }

  // ---------- starting / joining ----------
  const apiOf = () => getApi();
  async function begin(g) {
    if (cur || starting || disposed) return; if (lobbyBusy()) { toast(`${g.name} is busy — another mission is running`, 2.2); return; }
    if (hordeOn()) { toast('A horde is coming — not now. Hold the town first.', 2.6); return; }
    starting = true; const run = rid(); cur = { id: g.m.id, run, h: null };
    try {
      const cm = await import('./coop.js');
      const h = await cm.startCoop(apiOf(), g.m.id, { inPlace: true, starter: true, run, onResult: r => onResult(g.m, r), onEnd: why => onEnd(run, why) });
      if (cur && cur.run === run) cur.h = h; else try { h.stop(); } catch (e) { /* ended */ }
      net.evt({ t: 'sqI', m: g.m.id, run, host: net.id, name: myName(), x: Math.round(g.x), z: Math.round(g.z) });
      net.evt({ t: 'sqA', m: g.m.id, run, host: net.id, mem: [net.id], ph: 'go' });
      LS = { m: g.m.id, run, host: net.id, mem: [net.id], ph: 'go', at: now() };
    } catch (e) { console.warn('[story] start', e); cur = null; toast("Couldn't start the mission", 2.4); }
    starting = false;
  }
  async function join(info) {
    if (cur || starting || disposed) return; const g = giverOf(info.m); if (!g) return; if (hordeOn()) { toast('Not during a horde night', 2); return; }
    starting = true; cur = { id: g.m.id, run: info.run, h: null }; hideInvite();
    try {
      const cm = await import('./coop.js');
      const h = await cm.startCoop(apiOf(), g.m.id, { inPlace: true, starter: false, run: info.run, hostId: info.host, onResult: r => onResult(g.m, r), onEnd: why => onEnd(info.run, why) });
      if (cur && cur.run === info.run) cur.h = h; else try { h.stop(); } catch (e) { /* ended */ }
      const d = Math.hypot(g.x - me.x, g.z - me.z); const M = getMap && getMap(); if (d > 40 && M && M.setWaypoint) { try { M.setWaypoint({ x: g.x, z: g.z, name: `${g.name} · ${g.m.name}` }); } catch (e) { /* gps */ } }
      toast(`Joined ${g.m.name}${d > 40 ? ' · GPS set to ' + g.name : ''}`, 2.4);
    } catch (e) { console.warn('[story] join', e); cur = null; toast("Couldn't join the mission", 2.4); }
    starting = false;
  }
  function onResult(m, r) { if (r && r.won) { markDone(m.id); DONE = sdone(); } }
  function onEnd(run, why) { if (cur && cur.run === run) cur = null; if (LS && LS.run === run) { LS = null; } try { net.evt({ t: 'sqE', run, left: net.id }); } catch (e) { /* ignore */ } DONE = sdone(); }
  const abandon = () => { if (cur && cur.h) cur.h.abandon(); };

  // ---------- brief card / invite ----------
  function hideCard() { if (cardEl) { cardEl.remove(); cardEl = null; } document.body.classList.remove('stcard'); }
  function openBrief(g) {
    hideCard(); const m = g.m; const online = !!(net.peers && net.peers.size);
    const el = document.createElement('div'); el.id = 'stCard'; el.setAttribute('role', 'dialog');
    el.innerHTML = `<div class="ck">STORY MISSION${DONE[m.id] ? ' · DONE ✓ · REPLAY' : ''}</div><h3>${m.icon} ${esc(m.name)}</h3><p><b>${esc(g.name)}</b> · ${esc(m.dest || '')}</p><p>${esc(m.brief)}</p><div class="cpl">Reward $${m.reward} · +$${NO_DOWN_BONUS} if nobody goes down · about ${esc(m.mins)} min</div>${online ? '<div class="nb">Other players in this game get an invite and can join you.</div>' : ''}<div class="cbtns"><button class="pri" data-a="go">Start</button><button data-a="no">Not now</button></div>`;
    el.addEventListener('click', ev => { const a = ev.target && ev.target.dataset && ev.target.dataset.a; if (!a) return; ev.stopPropagation(); hideCard(); if (a === 'go') begin(g); });
    el.addEventListener('touchstart', ev => ev.stopPropagation(), { passive: true });
    root.append(el); cardEl = el; document.body.classList.add('stcard');
  }
  function hideInvite() { if (inv && inv.el) inv.el.remove(); inv = null; }
  function showInvite(e, id, name) {
    hideInvite(); const g = giverOf(e.m); if (!g) return; const d = Math.hypot(g.x - me.x, g.z - me.z);
    const el = document.createElement('div'); el.id = 'stInv';
    el.innerHTML = `<div class="tx"><b>${esc(name || 'A survivor')}</b> started ${g.m.icon} <b>${esc(g.m.name)}</b><small>${esc(g.name)} · ${esc(g.m.dest || '')} · ${fmtDist(d)} away · join for $${g.m.reward}</small></div><button class="pri" data-a="join">Join</button><button data-a="no">✕</button>`;
    el.addEventListener('click', ev => { const a = ev.target && ev.target.dataset && ev.target.dataset.a; if (!a) return; ev.stopPropagation(); const i = inv; hideInvite(); if (a === 'join' && i) join(i.info); });
    el.addEventListener('touchstart', ev => ev.stopPropagation(), { passive: true });
    root.append(el); inv = { el, run: e.run, info: { m: e.m, run: e.run, host: e.host || id } }; invT = now() + 45000;
  }

  // ---------- interactions (town.js gather) ----------
  function acts(px, pz) {
    const out = []; if (disposed) return out; const b = busyId();
    for (const g of G) {
      const d = Math.hypot(g.x - px, g.z - pz); if (d > ACT_R) continue; if (cur && cur.id === g.m.id) continue;
      const tag = `${g.name} · ${g.m.name}`;
      if (cur || starting) { out.push({ label: `${g.name} · you are on a mission`, d, run: () => toast('Finish or leave your mission first', 1.8) }); continue; }
      if (b === g.m.id) { out.push({ label: `Join ${tag}`, d, run: () => { const i = LS; if (i && i.run) join({ m: g.m.id, run: i.run, host: i.host }); } }); continue; }
      if (b) { out.push({ label: `${g.name} is busy · another mission is running`, d, run: () => toast(`${g.name} is busy — wait for the other mission to end`, 2) }); continue; }
      if (hordeOn()) { out.push({ label: `${g.name} · not during a horde night`, d, run: () => toast('Hold the town first — talk to her after the horde.'.replace('her', g.m.npc && g.m.npc.fem ? 'her' : 'him'), 2.4) }); continue; }
      out.push({ label: `Talk to ${tag}${DONE[g.m.id] ? ' ✓' : ''}`, d, run: () => openBrief(g) });
    }
    return out;
  }

  // ---------- minimap (heading-up frame centred on (0,0): X/Z2 already include the translate) ----------
  function mini(gc, X, Z2) {
    if (disposed) return; const R = gc.canvas.width / 2 - 8; const wp = (getMap && getMap() && getMap().getWaypoint && getMap().getWaypoint()) || null; const b = busyId();
    for (const g of G) {
      let px = X(g.x), pz = Z2(g.z); const dd = Math.hypot(px, pz); const routing = !!(wp && Math.hypot((wp.x || 0) - g.x, (wp.z || 0) - g.z) < 16);
      if (dd > R) { if (!routing) continue; px = px / dd * R; pz = pz / dd * R; }
      gc.save(); gc.translate(px, pz); try { const t = gc.getTransform(); gc.rotate(-Math.atan2(t.b, t.a)); } catch (e) { /* transform */ }
      drawStoryIcon(gc, 0, 0, dd > R ? 5.2 : 7, b ? 'busy' : 'open', !!DONE[g.m.id]); gc.restore();
    }
  }
  /** for the full map */
  const list = () => { const b = busyId(); return G.map(g => ({ id: g.m.id, name: g.m.name, giver: g.name, x: g.x, z: g.z, done: !!DONE[g.m.id], busy: !!b })); };

  // ---------- net ----------
  function spawnFor(x, z, n, inside) { const Z = getZ && getZ(); if (!Z || !Z.spawnAt || !Z.authority) return; const alive = Z.stats ? Z.stats().alive : 0; const cap = (resolveQuality().Q && resolveQuality().Q.maxZ) || 14; n = Math.min(n, Math.max(0, cap - alive)); let made = 0;
    for (let k = 0; k < n * 22 && made < n; k++) { const a = Math.random() * Math.PI * 2, d = inside ? 2 + Math.random() * 9 : 18 + Math.random() * 16; const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (Math.abs(px) > BOUNDS.x - 8 || Math.abs(pz) > BOUNDS.z - 8 || col.hit(px, pz, .5)) continue; if (Z.spawnAt(px, pz, { mission: true, chase: true, runner: Math.random() < .3 })) made++; } }
  function onEvt(e, id) {
    if (disposed || !e || typeof e.t !== 'string') return false;
    if ((e.t === 'sqA' || e.t === 'sqI') && cur && cur.run !== e.run && cur.h && String(e.run) < String(cur.run)) { const i = cur.h.info(); if (i.mem.length <= 1) { toast('Another team started a story mission first', 2.4); cur.h.abandon(); } } // two starts at the same moment: the lower run id keeps the lobby
    if (e.t === 'sqA') { if (cur && cur.run === e.run) return true; LS = { m: e.m, run: e.run, host: e.host || id, mem: e.mem || [], ph: e.ph || 'go', at: now() }; return true; }
    if (e.t === 'sqE') { if (LS && LS.run === e.run) { LS.mem = (LS.mem || []).filter(k => k !== e.left); if (!LS.mem.length) LS = null; } return true; }
    if (e.t === 'sqI') { if (cur || starting) return true; LS = { m: e.m, run: e.run, host: e.host || id, mem: [e.host || id], ph: 'go', at: now() }; const p = net.peers.get(id); showInvite(e, id, e.name || (p && p.name)); return true; }
    if (e.t === 'coW') { /* a mission wave for a lobby where I am not on the mission: the zombie host still has to spawn it */ if (!cur && LS && LS.run === e.run) spawnFor(e.x, e.z, e.n, e.inside); return true; }
    if (e.t === 'coS' || e.t === 'coP' || e.t === 'coE' || e.t === 'coC' || e.t === 'coJ' || e.t === 'coL') return true; // not on that mission: ignore
    return false;
  }

  function dispose() { disposed = true; hideCard(); hideInvite(); for (const g of G) { drop(g); scene.remove(g.bub); } for (const k in mats) if (mats[k]) { try { mats[k].map.dispose(); mats[k].dispose(); } catch (e) { /* ignore */ } } try { if (cur && cur.h) cur.h.stop(); } catch (e) { /* ignore */ } try { document.getElementById('stCard-css').remove(); } catch (e) { /* ignore */ } }
  return { acts, update, mini, list, onEvt, dispose, lobbyBusy, busyId, active: () => !!cur, abandon, openBrief: id => { const g = giverOf(id); if (g) openBrief(g); }, begin: id => { const g = giverOf(id); return g && begin(g); }, join,
    givers: () => G.map(g => ({ id: g.m.id, name: g.name, x: g.x, z: g.z, y: g.y, built: !!g.c })), state: () => ({ LS, cur: cur && { id: cur.id, run: cur.run, info: cur.h && cur.h.info() }, inv: inv && inv.info }), setDone: (id, v) => { const d = readDone(); if (v) d.done[id] = Date.now(); else delete d.done[id]; try { localStorage.setItem('atq.story.done.v1', JSON.stringify(d)); } catch (e) { /* ignore */ } DONE = sdone(); } };
}
