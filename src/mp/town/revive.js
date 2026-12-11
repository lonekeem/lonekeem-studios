// AQG-117 Clanmate revive in online free roam (Quiet Falls). Lone Keem Studios — original code, original cartoon markers (no logos).
// When you hit 0 HP and a living CLANMATE (same clan id) is in the room, you are DOWNED for 15 s instead of dying: collapsed pose, no shooting / moving, a countdown bar and a
// "Give Up" button. Clanmates see a pulsing green cross over you (and on their minimap), get a toast, and can hold the use button next to you for 2.5 s to revive you:
// you stand up with 45 HP, 2 s of protection and ALL your gear (no loot box). Timer out / Give Up / an enemy hit / no living clanmate left = you die normally
// (PvP loot box, kill feed and bounty still go to whoever downed or finished you).
// Network: no new stream traffic. "downed" rides in the existing 10 Hz state flags (bit 64 = lying down as before, bit 256 = downed-and-revivable). The revive itself is
// one tiny 'pvprv' event (sent twice). The 24 msg/s send budget is untouched.
import * as THREE from 'three';
import { sameClan } from './pvp.js';

export const RV = { DOWN_T: 15, HOLD: 2.5, HP: 45, PROT: 2, REACH: 2.3, NOMATE_GRACE: 1.5, FLAG: 256 };
const CSS = `#rvDown{position:fixed;left:50%;top:31%;transform:translateX(-50%);z-index:12;display:none;flex-direction:column;align-items:center;gap:4px;padding:6px 14px 8px;border-radius:12px;background:rgba(10,18,14,.82);border:1px solid #58e08a;color:#e8fff0;font:700 13px/1.2 system-ui,sans-serif;text-shadow:0 1px 2px #000;box-shadow:0 0 18px rgba(80,230,140,.35);pointer-events:auto;touch-action:manipulation;min-width:min(260px,52vw)}
#rvDown.on{display:flex}#rvDown .rvt{font-size:15px;letter-spacing:.04em;color:#7dffa8}#rvDown .rvs{font-weight:600;font-size:11px;color:#bfe8cc;text-align:center}
#rvDown .rvb{width:100%;height:8px;border-radius:5px;background:rgba(255,255,255,.16);overflow:hidden}#rvDown .rvb i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#3fcf7a,#9dffbc);transform-origin:left}
#rvDown button{font:700 12px system-ui,sans-serif;color:#fff;background:rgba(150,30,30,.9);border:1px solid #ff8a8a;border-radius:8px;padding:5px 16px;min-width:96px;touch-action:manipulation}
#rvHold{position:fixed;left:50%;bottom:calc(30% - 12px);transform:translateX(-50%);z-index:11;display:none;width:min(170px,34vw);height:7px;border-radius:5px;background:rgba(0,0,0,.6);border:1px solid #58e08a;overflow:hidden;pointer-events:none}
#rvHold.on{display:block}#rvHold i{display:block;height:100%;width:0;background:linear-gradient(90deg,#3fcf7a,#9dffbc)}
body:not(.mptown) #rvDown,body:not(.mptown) #rvHold{display:none!important}`;

const _hp = new THREE.Vector3(); let CROSS = null;
function crossTex() {
  if (CROSS) return CROSS; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = 'rgba(10,40,22,.82)'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.strokeStyle = '#7dffa8'; g.lineWidth = 6; g.stroke();
  g.fillStyle = '#5dff93'; const r = (x, y, w, h, q) => { g.beginPath(); g.moveTo(x + q, y); g.arcTo(x + w, y, x + w, y + h, q); g.arcTo(x + w, y + h, x, y + h, q); g.arcTo(x, y + h, x, y, q); g.arcTo(x, y, x + w, y, q); g.fill(); };
  r(52, 26, 24, 76, 6); r(26, 52, 76, 24, 6); CROSS = new THREE.CanvasTexture(cv); return CROSS;
}

/** ctx: { scene, net, me, remotes, toast, aud, enabled(), PV(), die(force), revive(hp, prot, byName), holding() -> 0..1 or -1, myName() } */
export function attachRevive(ctx) {
  const { net, scene } = ctx; let down = null; let ui = null, hbar = null; const tags = new Map(); const seenDown = new Set(); const sent = new Set(); let cssOn = false;
  const myClan = () => (net.me && net.me.clan) || null;
  const flags = s => (s && s.f) | 0;
  const isDownedPeer = p => !!(p && p.s && (flags(p.s) & 64) && (flags(p.s) & RV.FLAG));
  /** living (not lying down) clanmates in this room */
  function mates() { const out = []; const mc = myClan(); if (!mc) return out; for (const [id, p] of net.peers) { if (!p || !p.s || !sameClan(mc, p.clan)) continue; if (flags(p.s) & 64) continue; out.push(id); } return out; }
  const peerName = id => { const p = net.peers.get(id); return (p && p.name) || 'Clanmate'; };
  function css() { if (cssOn || typeof document === 'undefined') return; cssOn = true; const st = document.createElement('style'); st.id = 'rvCss'; st.textContent = CSS; document.head.appendChild(st); }
  function buildUi() {
    css(); if (ui) return; ui = document.createElement('div'); ui.id = 'rvDown'; ui.innerHTML = '<div class="rvt">YOU\'RE DOWN · <span class="rvn">15</span>s</div><div class="rvb"><i></i></div><div class="rvs">Hang on! A clanmate can revive you</div><button type="button">Give Up</button>';
    document.body.appendChild(ui); const b = ui.querySelector('button'); const go = e => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { /* ev */ } giveUp(); };
    b.addEventListener('click', go); b.addEventListener('touchend', go, { passive: false }); for (const ev of ['touchstart', 'pointerdown', 'mousedown']) ui.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    ensureHbar(); }
  function ensureHbar() { css(); if (hbar || typeof document === 'undefined') return; hbar = document.createElement('div'); hbar.id = 'rvHold'; hbar.innerHTML = '<i></i>'; document.body.appendChild(hbar); }
  function tryDown() {
    if (down || !ctx.enabled() || !mates().length) return false; const PV = ctx.PV(); const lh = PV && PV.lastHit; const hit = lh && performance.now() - lh.t < 6000 ? { by: lh.by, name: lh.name } : null;
    down = { left: RV.DOWN_T, hit, none: 0, t0: performance.now() }; buildUi(); ui.classList.add('on'); ui.querySelector('.rvn').textContent = String(RV.DOWN_T); ui.querySelector('.rvb i').style.transform = 'scaleX(1)';
    return true; }
  const hideUi = () => { if (ui) ui.classList.remove('on'); if (hbar) hbar.classList.remove('on'); };
  /** the timer ran out / Give Up / a foe finished us: die for real (loot box + kill feed + bounty go to whoever downed us) */
  function end(reason, foe) {
    if (!down) return; const d = down; down = null; hideUi(); const PV = ctx.PV();
    if (foe && PV && PV.setLastHit) PV.setLastHit({ by: foe.by, name: foe.name, t: performance.now() }); else if (d.hit && PV && PV.setLastHit) PV.setLastHit({ by: d.hit.by, name: d.hit.name, t: performance.now() });
    ctx.die(true); }
  function giveUp() { if (down) end('giveup'); }
  /** per-frame while downed (called from the town's death branch). true = we are handling the death countdown */
  function hold(dt) {
    if (!down) return false; down.left -= dt; if (mates().length) down.none = 0; else down.none += dt;
    const k = Math.max(0, down.left / RV.DOWN_T); ui.querySelector('.rvn').textContent = String(Math.max(0, Math.ceil(down.left))); ui.querySelector('.rvb i').style.transform = 'scaleX(' + k.toFixed(3) + ')';
    if (down.none > RV.NOMATE_GRACE) { end('alone'); return true; } if (down.left <= 0) { end('bleed'); return true; } return true; }
  /** an enemy (not clan) hit us while downed: finishing blow */
  function finish(foe) { if (down) end('finished', foe); }
  function reviveMe(by) { if (!down) return; down = null; hideUi(); ctx.revive(RV.HP, RV.PROT, by); }
  function onEvt(e, from) {
    if (e.t !== 'pvprv' || e.to !== net.id || !down) return; const p = net.peers.get(from); if (!p || !sameClan(myClan(), p.clan)) return;
    const r = ctx.remotes.get(from); if (r && Math.hypot(r.x - ctx.me.x, r.z - ctx.me.z) > RV.REACH + 3) return; reviveMe(p.name || 'a clanmate'); }
  function complete(id) { const m = { t: 'pvprv', to: id, by: ctx.myName() }; net.evt(m); setTimeout(() => { try { net.evt(m); } catch (e) { /* closed */ } }, 300); try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'revives', n: 1 } })); } catch (e) { /* AQG-139 */ } ctx.toast('You revived ' + peerName(id) + '!', 1.8); try { ctx.aud.pickup(); } catch (e) { /* aud */ } }
  /** interact prompt: "Hold to Revive NAME" (2.5 s channel through the town's normal use button / E key) */
  function acts(px, pz) { const L = []; if (!ctx.enabled() || down) return L; const mc = myClan(); if (!mc) return L;
    for (const [id, p] of net.peers) { if (!isDownedPeer(p) || !sameClan(mc, p.clan)) continue; const r = ctx.remotes.get(id); if (!r) continue; const d = Math.hypot(r.x - px, r.z - pz); if (d > RV.REACH) continue;
      L.push({ label: 'Hold to Revive ' + String(peerName(id)).slice(0, 14), d: d - 1.5, dur: RV.HOLD, rv: 1, run: () => complete(id) }); }
    return L; }
  function tagOf(id) { let s = tags.get(id); if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: crossTex(), depthTest: false, depthWrite: false, transparent: true, fog: false })); s.renderOrder = 24; scene.add(s); tags.set(id, s); } return s; }
  function dropTag(id) { const s = tags.get(id); if (!s) return; tags.delete(id); try { scene.remove(s); s.material.dispose(); } catch (e) { /* gl */ } }
  function update(dt) {
    const t = performance.now() / 1000; const mc = myClan(); const live = new Set();
    if (ctx.enabled() && mc) for (const [id, p] of net.peers) { if (!isDownedPeer(p) || !sameClan(mc, p.clan)) continue; const r = ctx.remotes.get(id); if (!r || !r.av) continue; live.add(id);
      if (!seenDown.has(id)) { seenDown.add(id); if (!down && ctx.me.dead <= 0) { ctx.toast('Clanmate downed! Revive them!', 2.6); try { ctx.aud.pickup(); } catch (e) { /* aud */ } } }
      const s = tagOf(id); const k = .5 + .5 * Math.sin(t * 5); { /* v1.9.204: the cross floats just above the body lying on the ground (over the hips), not up where the standing head was */ let cx = r.x, cz = r.z, cy = (r.y || 0) + (r.av.motion && r.av.motion._deadHeld ? 1.05 : 2.1); try { const hp = r.av.motion && r.av.motion._deadHeld && r.av.motion.bone('DEF-hips'); if (hp) { hp.getWorldPosition(_hp); cx = _hp.x; cz = _hp.z; } } catch (e) { /* bone */ } s.position.set(cx, cy + k * .08, cz); } s.scale.setScalar(.5 + k * .16); s.material.opacity = .75 + .25 * k; }
    for (const id of [...tags.keys()]) if (!live.has(id)) dropTag(id);
    for (const id of [...seenDown]) if (!live.has(id)) seenDown.delete(id);
    // reviving: bar above the prompt while the channel runs
    ensureHbar(); if (hbar) { const h = ctx.holding ? ctx.holding() : -1; hbar.classList.toggle('on', h >= 0 && !down); if (h >= 0) hbar.firstChild.style.width = Math.round(Math.min(1, h) * 100) + '%'; } }
  /** minimap overlay (rotated frame): pulsing green cross for every downed clanmate, clamped to the rim */
  function mini(g, X, Z2, R) { if (!tags.size) return; const t = performance.now() / 1000; const lim = (R || 44) - 6;
    for (const id of tags.keys()) { const r = ctx.remotes.get(id); if (!r) continue; let x = X(r.x), y = Z2(r.z); const d = Math.hypot(x, y); if (d > lim) { x *= lim / d; y *= lim / d; } const k = .5 + .5 * Math.sin(t * 5);
      g.save(); g.fillStyle = '#3fe07a'; g.strokeStyle = '#0a2a16'; g.lineWidth = 1.5; g.globalAlpha = .55 + .45 * k; const a = 2.3 + k * 1.4, b = 7 + k * 2; g.beginPath(); g.rect(x - a, y - b, a * 2, b * 2); g.rect(x - b, y - a, b * 2, a * 2); g.fill(); g.stroke(); g.restore(); } }
  function dispose() { down = null; hideUi(); for (const id of [...tags.keys()]) dropTag(id); seenDown.clear(); try { if (ui) ui.remove(); if (hbar) hbar.remove(); } catch (e) { /* dom */ } ui = hbar = null; }
  return { RV, tryDown, hold, finish, giveUp, reviveMe, onEvt, acts, update, mini, dispose, mates, get down() { return down; }, isDown: () => !!down, tags };
}
