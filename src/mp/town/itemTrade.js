// AQG-121 Quiet Falls Online (free roam): drop items on the ground + Safe Trading at Keem Family Farm (Safe Haven).
// Lone Keem Studios — original code, original cartoon pickups (no logos).
//
// DROPS: the Bag panel's "Drop" puts ammo / medkits / spare (found) weapons / gear on the ground right in front of you as a glowing crate with a
// floating label. One small event per drop (never a stream message), so the 24 msg/s stream budget is untouched. Picking up is host-authoritative
// like the PvP loot boxes: the claim goes to the room host (lowest player id), the host hands the drop to the FIRST claim and tells everyone,
// so two players can never both get it. Unclaimed drops vanish after 3 minutes on every client. Late joiners get the live drops from the host.
//
// SAFE TRADE: only inside Keem Family Farm (Safe Haven), only with a player close by who is also inside it. The offerer picks cash / items
// (and optionally asks for cash back); the other player sees a summary card with Accept / Decline. Nothing leaves anyone's bag until Accept:
//   offer (xto) -> Accept: receiver holds the asked cash (escrow) and answers (xta) -> offerer re-checks and moves its side, then sends the commit (xtc,
//   resent until acked, applied once per trade id) -> receiver gets the goods, the held cash is the payment (xtk). If anything fails (moved out of the farm,
//   item gone, timeout) the trade is cancelled (xtx) and the held cash comes back. Cash is the shared wallet (bag 'cash' = save.cash).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ITEMS } from './loot.js';
import { IT, itemLabel, itemKind, canMove, cleanLines, cleanCash, hasAll, linesWeight, summary, dropChunk, decideClaim } from './itemTradeCore.js';
export { IT };

const KIND = { med: { body: '#eef2f0', band: '#2fbf71', glow: '#5dffa0' }, ammo: { body: '#6b7a3a', band: '#d9b04a', glow: '#ffd24a' }, weapon: { body: '#39424e', band: '#f08a3a', glow: '#6fd0ff' }, gear: { body: '#a67c52', band: '#e8d6a0', glow: '#fff3c4' } };
let GEO = null; const MATS = {};
function geo() {
  if (GEO) return GEO;
  const beamTex = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(c); return t; })();
  GEO = { box: new RoundedBoxGeometry(.56, .34, .4, 3, .07), long: new RoundedBoxGeometry(1.02, .2, .34, 3, .06), band: new RoundedBoxGeometry(.1, .36, .42, 2, .03), bandL: new RoundedBoxGeometry(.08, .22, .36, 2, .03),
    cross: new THREE.PlaneGeometry(.16, .05), ring: new THREE.RingGeometry(.5, .66, 40).rotateX(-Math.PI / 2), beam: new THREE.CylinderGeometry(.34, .34, 2.2, 20, 1, true), beamTex };
  return GEO;
}
function mats(kind) {
  if (MATS[kind]) return MATS[kind]; const K = KIND[kind] || KIND.gear;
  const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .5, metalness: .08, emissive: K.glow, emissiveIntensity: .12 }, o));
  MATS[kind] = { body: M(K.body), band: M(K.band, { emissiveIntensity: .35 }), mark: new THREE.MeshBasicMaterial({ color: kind === 'med' ? '#1e9e58' : '#ffffff', side: THREE.DoubleSide }), glow: K.glow };
  return MATS[kind];
}
function labelSprite(text, glow) {
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 72; const x = cv.getContext('2d'); const rr = 20;
  x.fillStyle = 'rgba(12,16,22,.82)'; x.beginPath(); x.moveTo(rr, 4); x.arcTo(316, 4, 316, 68, rr); x.arcTo(316, 68, 4, 68, rr); x.arcTo(4, 68, 4, 4, rr); x.arcTo(4, 4, 316, 4, rr); x.fill();
  x.strokeStyle = glow; x.lineWidth = 3; x.stroke(); x.fillStyle = '#fff'; x.font = '700 30px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(text).slice(0, 22), 160, 38, 296);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false })); sp.scale.set(1.0, .225, 1); sp.renderOrder = 6; return sp;
}
/** glowing pickup crate / gun case with a floating label */
export function dropMesh(item, n) {
  const G = geo(); const kind = itemKind(item); const M = mats(kind); const g = new THREE.Group(); g.name = 'itemDrop';
  const crate = new THREE.Group(); g.add(crate);
  if (kind === 'weapon') { const b = new THREE.Mesh(G.long, M.body); b.position.y = .14; b.castShadow = true; crate.add(b); for (const sx of [-.3, .3]) { const s = new THREE.Mesh(G.bandL, M.band); s.position.set(sx, .14, 0); crate.add(s); } }
  else { const b = new THREE.Mesh(G.box, M.body); b.position.y = .2; b.castShadow = true; crate.add(b); for (const sx of [-.17, .17]) { const s = new THREE.Mesh(G.band, M.band); s.position.set(sx, .2, 0); crate.add(s); }
    if (kind === 'med') { for (const r of [0, Math.PI / 2]) { const c = new THREE.Mesh(G.cross, M.mark); c.position.set(0, .2, .205); c.rotation.z = r; crate.add(c); } } }
  const ring = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: M.glow, transparent: true, opacity: .6, depthWrite: false, blending: THREE.AdditiveBlending })); ring.position.y = .03; g.add(ring);
  const beam = new THREE.Mesh(G.beam, new THREE.MeshBasicMaterial({ color: M.glow, map: G.beamTex, transparent: true, opacity: .32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); beam.position.y = 1.1; beam.renderOrder = 4; g.add(beam);
  const sp = labelSprite(itemLabel(item, n), M.glow); sp.position.y = .82; g.add(sp);
  g.userData = { crate, ring, beam, sp }; return g;
}

const CARD_CSS = `#tradeCard{position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);z-index:86;width:min(340px,86vw);max-height:calc(100dvh - 16px);overflow:auto;box-sizing:border-box;background:#10181ef2;border:2px solid #6ee0a0;border-radius:14px;padding:9px 12px 10px;color:#eef4ef;font:600 13px/1.3 system-ui,sans-serif;box-shadow:0 6px 24px #000a;display:none;pointer-events:auto}
#tradeCard h4{margin:0 0 4px;font-size:15px;color:#8ff0b8;display:flex;justify-content:space-between;gap:8px}#tradeCard h4 i{font-style:normal;color:#ffd76a;font-size:12px}
#tradeCard .tl{display:flex;flex-direction:column;gap:3px;margin:4px 0;background:#ffffff12;border-radius:9px;padding:6px 8px;font-weight:600}#tradeCard .tl b{color:#ffd76a}
#tradeCard .ask{font-size:12px;opacity:.95;margin:2px 0 6px}#tradeCard .ask b{color:#ff9f7a}
#tradeCard .bt{display:flex;gap:8px}#tradeCard .bt button{flex:1;font:700 14px system-ui,sans-serif;padding:9px 0;border-radius:10px;border:1px solid #fff3;color:#fff;cursor:pointer;min-height:40px}
#tradeCard .bt .no{background:#4a2a2a}#tradeCard .bt .yes{background:#1f8a4c;border-color:#8ff0b8}#tradeCard .st{font-size:12px;text-align:center;color:#cfe;margin-top:4px}
#mpt .panel .trq{display:flex;gap:4px;align-items:center}#mpt .panel .trq button{padding:3px 8px;min-width:30px}#mpt .panel .trq b{min-width:44px;text-align:center}
#mpt .panel[data-kind=trade]>h3>span:first-child,#mpt .panel[data-kind=drop]>h3>span:first-child{padding-left:max(0px,calc(356px + max(0px,calc(max(env(safe-area-inset-left,0px),var(--atq-safe-left,0px)) - 40px)) - 50vw + 170px))}#mpt .panel[data-kind=trade] .rows{max-height:200px}#mpt .panel .trfoot{flex:none;background:#1f8a4c33;border:1px solid #8ff0b855}
#mpt .panel .trsend{background:#1f8a4c;border-color:#8ff0b8;font-weight:700}#mpt .panel .trhint{font-size:11px;opacity:.8;padding:0 2px}`;

/**
 * ctx: { scene, net, me, bag, toast, aud, enabled(), myName(), owned(), syncBag(), heightAt(x,z), safeAt(x,z), remotes, weaponGone(id), openTrade(), refreshPanel(), panelKind(), closePanel(), feed(html) }
 */
export function attachItemTrade(ctx) {
  const { scene, net, me } = ctx; const drops = new Map(); const known = new Set(); const handled = new Set(); let seq = 0; let dropCd = 0;
  const stats = { dropped: 0, picked: 0, granted: 0, denied: 0, expired: 0, sent: 0, offers: 0, trades: 0, cancelled: 0 };
  const now = () => performance.now();
  const on = () => { try { return !!ctx.enabled(); } catch (e) { return false; } };
  const isHost = () => { for (const id of net.peers.keys()) if (String(id) < String(net.id)) return false; return true; };
  const send = e => { stats.sent++; try { net.evt(e); } catch (er) { /* net */ } };
  const owned = () => { try { return new Set((ctx.owned() || []).filter(Boolean)); } catch (e) { return new Set(); } };
  const toast = (t, d) => { try { ctx.toast(t, d); } catch (e) { /* hud */ } };
  const sync = () => { try { ctx.syncBag(); } catch (e) { /* save */ } };
  const nameOf = id => { const p = net.peers.get(id); return (p && p.name) || 'Survivor'; };
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const myName = () => { try { return ctx.myName() || 'Survivor'; } catch (e) { return 'Survivor'; } };

  // ================= DROPS =================
  function addDrop(m, from) {
    if (!m || typeof m.id !== 'string' || drops.has(m.id) || handled.has(m.id) || !ITEMS[m.item] || m.item === 'cash') return null; const n = Math.floor(+m.n || 0); if (n <= 0) return null;
    if (![m.x, m.z].every(Number.isFinite)) return null;
    const y = Number.isFinite(m.y) ? m.y : ctx.heightAt(m.x, m.z); const g = dropMesh(m.item, n); g.position.set(m.x, y, m.z); g.rotation.y = ((m.x * 7.3 + m.z * 3.1) % 6.283); scene.add(g);
    const D = { id: m.id, item: m.item, n, x: m.x, y, z: m.z, by: from, vn: String(m.vn || 'Survivor').slice(0, 16), until: now() + Math.max(5, Math.min(IT.DROP_TTL, +m.ttl || IT.DROP_TTL)) * 1000, g, claim: null, gone: 0, taken: null, label: itemLabel(m.item, n), t0: now() };
    drops.set(D.id, D);
    if (drops.size > IT.MAX_ROOM) { const old = [...drops.values()].sort((a, b) => a.until - b.until)[0]; if (old && old !== D) removeDrop(old); }
    return D;
  }
  function removeDrop(D) { if (!D) return; drops.delete(D.id); handled.add(D.id); if (handled.size > 400) handled.delete(handled.values().next().value);
    try { scene.remove(D.g); D.g.traverse(o => { if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } else if (o.material && (o.material.blending === THREE.AdditiveBlending)) o.material.dispose(); }); } catch (e) { /* gl */ } }
  /** drop n of item in front of me. Returns the drop id or null. */
  function drop(item, n) {
    if (!on()) { toast('Dropping items works in Quiet Falls Online'); return null; } if (me.dead > 0) return null;
    const bag = ctx.bag; n = Math.floor(+n || 0); if (n <= 0) return null; if (!canMove(item, owned())) { toast(ITEMS[item] && (ITEMS[item].gun || ITEMS[item].melee) ? 'Weapons you bought stay with you' : "That can't be dropped"); return null; }
    if (bag.count(item) < n) n = bag.count(item); if (n <= 0) return null;
    if (dropCd > 0) return null; const mine = [...drops.values()].filter(D => D.by === net.id && !D.gone).length; if (mine >= IT.MAX_MINE) { toast('You already have ' + IT.MAX_MINE + ' items on the ground'); return null; }
    const ry = me.ry || 0; const x = +(me.x + Math.sin(ry) * 1.15).toFixed(2), z = +(me.z + Math.cos(ry) * 1.15).toFixed(2);
    let y = Number.isFinite(me.y) ? me.y : ctx.heightAt(x, z); if (me.ly == null) { const gy = ctx.heightAt(x, z); if (Number.isFinite(gy) && Math.abs(gy - y) < .8) y = gy; } y = +(+y || 0).toFixed(2);
    if (!bag.remove(item, n)) return null; dropCd = IT.DROP_CD;
    if (bag.pref === item && !bag.count(item)) { try { ctx.weaponGone(item); } catch (e) { bag.pref = 'fists'; } }
    sync(); const id = 'id' + (net.id || 'x').slice(0, 5) + (++seq).toString(36) + Math.floor(now() % 46656).toString(36);
    const m = { t: 'itd', id, item, n, x, y, z, ttl: IT.DROP_TTL, vn: myName() }; addDrop(m, net.id); send(m); stats.dropped++;
    toast('Dropped ' + itemLabel(item, n) + ' · anyone can pick it up (3 min)', 1.8); try { ctx.aud.thud ? ctx.aud.thud() : ctx.aud.pickup(); } catch (e) { /* aud */ }
    return id;
  }
  /** I pressed the interact button on a drop */
  function pick(D) {
    if (!D || !drops.has(D.id) || D.gone || D.taken) return; if (D.claim && now() - D.claim.at < IT.CLAIM_TIMEOUT) return;
    if (!ctx.bag.can(D.item, D.n)) { toast('Too heavy · make room in your bag'); return; }
    const q = net.id + '.' + (++seq); D.claim = { q, at: now() }; const req = { t: 'itp', id: D.id, q };
    if (isHost()) grant(req, net.id); else send(req);
  }
  function grant(e, from) { // host only: the first claim wins
    const D = drops.get(e.id); const r = decideClaim(D, from);
    if (!r.ok) { stats.denied++; const m = { t: 'itg', id: e.id, to: from, q: e.q, n: 0 }; if (from === net.id) applyGrant(m); else send(m); return; }
    stats.granted++; const m = { t: 'itg', id: e.id, to: from, q: e.q, item: r.item, n: r.n, ok: 1 }; send(m); applyGrant(m);
  }
  function applyGrant(e) {
    const D = drops.get(e.id);
    if (e.ok) { if (D) { D.taken = e.to; D.gone = .45; } else handled.add(e.id); }
    if (e.to !== net.id) { if (e.ok && D && Math.hypot(me.x - D.x, me.z - D.z) < IT.REACH + .3) toast(nameOf(e.to) + ' grabbed the ' + D.label + ' first', 1.4); return; }
    if (D) D.claim = null;
    if (e.ok && e.n > 0 && ITEMS[e.item]) { const k = 'g:' + e.id; if (handled.has(k)) return; handled.add(k); ctx.bag.give(e.item, e.n | 0); stats.picked++; sync(); toast('Picked up ' + itemLabel(e.item, e.n), 1.4); try { ctx.aud.pickup(); } catch (er) { /* aud */ } }
    else if (!e.ok) toast('Someone grabbed it first', 1.2);
  }
  function dropActs(px, pz) {
    const L = []; for (const D of drops.values()) { if (D.gone || D.taken) continue; const d = Math.hypot(D.x - px, D.z - pz); if (d > IT.REACH) continue; if (Number.isFinite(me.y) && Math.abs((me.y || 0) - D.y) > 2.2) continue;
      L.push({ label: 'Pick up ' + D.label, d: d - .25, dur: .35, run: () => pick(D) }); }
    return L;
  }

  // ================= SAFE TRADE =================
  let out = null; // my pending offer { id, to, cash, lines, ask, at, phase: 'sent'|'commit', tries, lastTx }
  let inc = null; // offer shown to me { id, from, nm, cash, lines, ask, at, phase: 'shown'|'escrow', held, escAt }
  const refunded = new Map(); const doneIn = new Set(); let draft = null; let cardEl = null; let cardTick = 0;
  const peerPos = id => { const r = ctx.remotes && ctx.remotes.get(id); if (r && r.av && r.av.root) return r.av.root.position; const p = net.peers.get(id); return p && p.s ? { x: p.s.x, z: p.s.z } : null; };
  const inFarm = (x, z) => { try { return !!ctx.safeAt(x, z); } catch (e) { return false; } };
  const meInFarm = () => inFarm(me.x, me.z);
  /** players close to me who are inside Keem Family Farm as well (only when I am inside it) */
  function partners() {
    if (!on() || !meInFarm()) return []; const L = [];
    for (const [id, p] of net.peers) { const q = peerPos(id); if (!q) continue; const d = Math.hypot(q.x - me.x, q.z - me.z); if (d <= IT.TRADE_REACH && inFarm(q.x, q.z)) L.push({ id, name: p.name || 'Survivor', d }); }
    return L.sort((a, b) => a.d - b.d);
  }
  function tradeActs(px, pz) { if (typeof window !== 'undefined' && window.__atqTT) return []; /* HOOK town-social: the two-sided Town Trade (townTrade.js) replaces this prompt */ if (!on() || me.dead > 0 || !meInFarm() || inc || (out && out.phase === 'sent')) return []; try { if (ctx.panelKind() === 'trade') return []; } catch (e) { /* panel */ } const L = []; for (const P of partners()) if (P.d <= 3.2) L.push({ label: 'Trade with ' + P.name, d: P.d + .4, run: () => openTrade(P.id) }); return L.slice(0, 1); }
  function openTrade(id) {
    if (!on()) { toast('Safe Trade works in Quiet Falls Online'); return; } if (!meInFarm()) { toast('Safe Trade works inside Keem Family Farm (Safe Haven)'); return; }
    const P = partners(); if (!P.length) { toast('No other player close by at Keem Family Farm (Safe Haven)'); return; }
    const to = id && P.some(p => p.id === id) ? id : (P.length === 1 ? P[0].id : null);
    draft = { to, cash: 0, ask: 0, q: {} }; try { ctx.openTrade(); } catch (e) { /* panel */ }
  }
  const draftLines = () => draft ? Object.entries(draft.q).filter(([id, n]) => n > 0).map(([id, n]) => ({ id, n })) : [];
  /** called by town.js renderPanel() for panelKind 'trade' */
  function renderTrade(panel, head, el) {
    const bag = ctx.bag; const own = owned(); const P = partners();
    if (!draft) draft = { to: null, cash: 0, ask: 0, q: {} };
    if (out && out.phase === 'sent') { head('Safe Trade · waiting…'); const rows = el('div', { cls: 'rows' });
      rows.append(el('div', { cls: 'row' }, el('span', {}, 'Offer sent to ' + nameOf(out.to) + ': ' + summary(out.cash, out.lines) + (out.ask ? ' for $' + out.ask : ''))), el('div', { cls: 'row' }, el('span', { cls: 'trhint' }, 'Nothing leaves your bag until they accept.'), el('button', { on: { click: () => cancelOut('You cancelled the offer') } }, 'Cancel'))); panel.append(rows); return; }
    if (!draft.to || !P.some(p => p.id === draft.to)) { draft.to = null; head('Safe Trade · Keem Family Farm'); const rows = el('div', { cls: 'rows' });
      if (!P.length) rows.append(el('div', { cls: 'row' }, 'Stand next to another player inside Keem Family Farm (Safe Haven) to trade.'));
      for (const p of P) rows.append(el('div', { cls: 'row' }, el('span', {}, '🤝 ' + p.name + ' · ' + p.d.toFixed(0) + ' m'), el('button', { 'data-trade-to': p.id, on: { click: () => { draft.to = p.id; ctx.refreshPanel(); } } }, 'Trade')));
      panel.append(rows); return; }
    head('Trade with ' + nameOf(draft.to)); const rows = el('div', { cls: 'rows' });
    const cash = bag.count('cash'); draft.cash = Math.min(draft.cash, cash);
    const qb = (txt, fn, attr) => el('button', Object.assign({ on: { click: () => { fn(); ctx.refreshPanel(); } } }, attr || {}), txt);
    rows.append(el('div', { cls: 'row' }, el('span', {}, '💵 Give cash'), el('span', { cls: 'trq' }, qb('−100', () => { draft.cash = Math.max(0, draft.cash - 100); }), el('b', { 'data-tr': 'cash' }, '$' + draft.cash), qb('+100', () => { draft.cash = Math.min(cash, draft.cash + 100); }, { 'data-tr': 'cash+100' }), qb('All', () => { draft.cash = cash; }))));
    const ids = Object.keys(bag.items).filter(id => bag.count(id) > 0 && canMove(id, own));
    for (const id of ids) { const have = bag.count(id); const cur = Math.min(have, draft.q[id] | 0); draft.q[id] = cur; const step = itemKind(id) === 'ammo' && id !== 'grenade' ? Math.max(1, Math.min(have, 12)) : 1;
      rows.append(el('div', { cls: 'row' }, el('span', {}, ITEMS[id].ic + ' ' + itemLabel(id) + ' (' + have + ')'), el('span', { cls: 'trq' }, qb('−', () => { draft.q[id] = Math.max(0, (draft.q[id] | 0) - step); }), el('b', { 'data-tr': id }, String(cur)), qb('+', () => { draft.q[id] = Math.min(have, (draft.q[id] | 0) + step); }, { 'data-tr': id + '+' })))); }
    rows.append(el('div', { cls: 'row trhint' }, 'They see a summary card and must Accept. Nothing leaves your bag until then.'));
    // footer stays on screen (no scrolling to reach Send on short landscape phones)
    const foot = el('div', { cls: 'row trfoot' }, el('span', { cls: 'trq' }, el('span', { style: 'font-size:12px' }, 'Ask back'), qb('−', () => { draft.ask = Math.max(0, draft.ask - 50); }), el('b', { 'data-tr': 'ask' }, '$' + draft.ask), qb('+50', () => { draft.ask = Math.min(1000000, draft.ask + 50); }, { 'data-tr': 'ask+50' }), qb('+500', () => { draft.ask = Math.min(1000000, draft.ask + 500); })),
      el('button', { cls: 'trsend', 'data-tr': 'send', on: { click: () => { sendOffer(); } } }, 'Send Offer'));
    panel.append(rows, foot);
  }
  function sendOffer() {
    if (!draft || !draft.to) return false; const lines = cleanLines(draftLines()); const cash = cleanCash(draft.cash), ask = cleanCash(draft.ask);
    if (!cash && !lines.length) { toast('Pick cash or items to offer'); return false; }
    if (out) { toast('Wait for the answer to your last offer'); return false; }
    if (!meInFarm()) { toast('Safe Trade works inside Keem Family Farm (Safe Haven)'); return false; }
    if (!partners().some(p => p.id === draft.to)) { toast(nameOf(draft.to) + ' is not close by inside the farm'); return false; }
    if (!hasAll(ctx.bag.items, cash, lines, owned())) { toast('You no longer have all of that'); return false; }
    const id = 'tr' + (net.id || 'x').slice(0, 5) + (++seq).toString(36) + Math.floor(now() % 46656).toString(36);
    out = { id, to: draft.to, cash, lines, ask, at: now(), phase: 'sent', tries: 0, lastTx: 0 }; stats.offers++;
    send({ t: 'xto', id, to: draft.to, cash, lines, ask, nm: myName() }); toast('Trade offer sent to ' + nameOf(draft.to), 1.6); draft = { to: draft.to, cash: 0, ask: 0, q: {} };
    try { ctx.refreshPanel(); } catch (e) { /* panel */ } return id;
  }
  function cancelOut(msg) { if (!out) return; if (out.phase === 'sent') send({ t: 'xtx', id: out.id, to: out.to, why: 'cancelled' }); out = null; stats.cancelled++; if (msg) toast(msg, 1.6); try { if (ctx.panelKind() === 'trade') ctx.refreshPanel(); } catch (e) { /* panel */ } }
  // ---- receiver side ----
  function onOffer(e, from) {
    const lines = cleanLines(e.lines), cash = cleanCash(e.cash), ask = cleanCash(e.ask); if (!e.id || (!cash && !lines.length)) return;
    const busy = (inc && inc.phase === 'escrow') || (inc && inc.from !== from);
    if (!on() || !meInFarm()) { send({ t: 'xtd', id: e.id, to: from, why: 'farm' }); return; }
    if (busy) { send({ t: 'xtd', id: e.id, to: from, why: 'busy' }); return; }
    inc = { id: e.id, from, nm: String(e.nm || nameOf(from)).slice(0, 16), cash, lines, ask, at: now(), phase: 'shown', held: 0, escAt: 0 }; showCard(); try { ctx.aud.pickup(); } catch (er) { /* aud */ }
  }
  function accept() {
    if (!inc || inc.phase !== 'shown') return false; const bag = ctx.bag;
    if (!meInFarm()) { toast('Step back inside Keem Family Farm to trade'); return false; }
    if (inc.ask > bag.count('cash')) { toast('You need $' + inc.ask.toLocaleString('en-US') + ' for this trade'); return false; }
    if (bag.weight + linesWeight(inc.lines) > bag.cap + 1e-6) { toast('Too heavy · make room in your bag first'); return false; }
    if (inc.ask) { bag.remove('cash', inc.ask); inc.held = inc.ask; sync(); } // held until the offerer finishes (or comes back on cancel / timeout)
    inc.phase = 'escrow'; inc.escAt = now(); send({ t: 'xta', id: inc.id, to: inc.from }); renderCard(); return true;
  }
  function decline(why) { if (!inc) return; if (inc.phase === 'shown') send({ t: 'xtd', id: inc.id, to: inc.from, why: why || 'no' }); else if (inc.phase === 'escrow') return; inc = null; hideCard(); }
  function refund(I, msg) { if (I && I.held) { ctx.bag.give('cash', I.held); sync(); refunded.set(I.id, { held: I.held, at: now() }); } if (msg) toast(msg, 2); }
  function onCommit(e, from) {
    if (doneIn.has(e.id)) { send({ t: 'xtk', id: e.id, to: from }); return; }
    const lines = cleanLines(e.lines), cash = cleanCash(e.cash), ask = cleanCash(e.ask); const bag = ctx.bag;
    if (inc && inc.id === e.id && inc.phase === 'escrow') { inc = null; hideCard(); }
    else { const R = refunded.get(e.id); if (!R) return; /* never accepted here: ignore */ if (ask) { if (bag.count('cash') >= ask) bag.remove('cash', ask); } refunded.delete(e.id); } // late commit after a timeout refund: pay again
    doneIn.add(e.id); if (cash) bag.give('cash', cash); for (const it of lines) bag.give(it.id, it.n); sync(); stats.trades++;
    send({ t: 'xtk', id: e.id, to: from }); toast('Trade done · you got ' + summary(cash, lines) + (ask ? ' for $' + ask.toLocaleString('en-US') : ''), 2.6); try { ctx.aud.pickup(); } catch (er) { /* aud */ }
    try { ctx.feed && ctx.feed('🤝 Trade with <b>' + esc(nameOf(from)) + '</b> done', true); } catch (er) { /* feed */ }
  }
  // ---- offerer side ----
  function onAccept(e, from) {
    if (!out || out.id !== e.id || out.to !== from || out.phase !== 'sent') { send({ t: 'xtx', id: e.id, to: from, why: 'gone' }); return; }
    const bag = ctx.bag; let why = '';
    if (!meInFarm()) why = 'farm'; else if (!partners().some(p => p.id === from)) why = 'far'; else if (!hasAll(bag.items, out.cash, out.lines, owned())) why = 'items';
    if (why) { send({ t: 'xtx', id: out.id, to: from, why }); toast(why === 'items' ? 'Trade cancelled · you no longer have all of it' : 'Trade cancelled · both players must be inside Keem Family Farm', 2); out = null; stats.cancelled++; return; }
    if (out.cash) bag.remove('cash', out.cash); for (const it of out.lines) { bag.remove(it.id, it.n); if (bag.pref === it.id && !bag.count(it.id)) { try { ctx.weaponGone(it.id); } catch (er) { bag.pref = 'fists'; } } }
    if (out.ask) bag.give('cash', out.ask); sync(); stats.trades++;
    out.phase = 'commit'; out.tries = 0; out.lastTx = 0; txCommit();
    toast('Trade done · you gave ' + summary(out.cash, out.lines) + (out.ask ? ' and got $' + out.ask.toLocaleString('en-US') : ''), 2.6); try { ctx.aud.pickup(); } catch (er) { /* aud */ }
    try { ctx.feed && ctx.feed('🤝 Trade with <b>' + esc(nameOf(from)) + '</b> done', true); } catch (er) { /* feed */ }
    try { if (ctx.panelKind() === 'trade') ctx.closePanel(); } catch (er) { /* panel */ }
  }
  function txCommit() { if (!out || out.phase !== 'commit') return; out.tries++; out.lastTx = now(); send({ t: 'xtc', id: out.id, to: out.to, cash: out.cash, lines: out.lines, ask: out.ask }); }
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string') return false; const t = e.t;
    if (t === 'itd') { addDrop(e, from); return true; }
    if (t === 'itp') { if (isHost()) grant(e, from); return true; }
    if (t === 'itg') { applyGrant(e); return true; }
    if (t === 'itsync') { if (e.to === net.id) for (const m of e.list || []) { const D = drops.get(m.id); if (!D) addDrop(m, m.by || from); } return true; }
    if (t.length === 3 && t[0] === 'x' && t[1] === 't') {
      if (e.to !== net.id) return true;
      if (t === 'xto') onOffer(e, from);
      else if (t === 'xta') onAccept(e, from);
      else if (t === 'xtc') onCommit(e, from);
      else if (t === 'xtk') { if (out && out.id === e.id) { out = null; } }
      else if (t === 'xtd') { if (out && out.id === e.id && out.phase === 'sent') { out = null; stats.cancelled++; toast(nameOf(from) + (e.why === 'busy' ? ' is busy with another trade' : e.why === 'farm' ? ' is not inside Keem Family Farm' : e.why === 'timeout' ? " didn't answer" : ' declined your offer'), 2); try { if (ctx.panelKind() === 'trade') ctx.refreshPanel(); } catch (er) { /* panel */ } } }
      else if (t === 'xtx') { if (inc && inc.id === e.id) { const I = inc; inc = null; hideCard(); if (I.phase === 'escrow') refund(I, 'Trade cancelled · your cash is back'); else toast(I.nm + ' cancelled the offer', 1.6); } }
      return true;
    }
    return false;
  }
  // ---- summary card (incoming offer) ----
  function css() { if (typeof document === 'undefined' || document.getElementById('tradeCardCss')) return; const st = document.createElement('style'); st.id = 'tradeCardCss'; st.textContent = CARD_CSS; document.head.appendChild(st); }
  css();
  function cardBox() {
    if (cardEl || typeof document === 'undefined') return cardEl; css();
    cardEl = document.createElement('div'); cardEl.id = 'tradeCard'; cardEl.setAttribute('role', 'dialog'); cardEl.setAttribute('aria-label', 'Trade offer'); document.body.appendChild(cardEl);
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) cardEl.addEventListener(ev, e => e.stopPropagation(), { passive: true }); return cardEl;
  }
  function renderCard() {
    const c = cardBox(); if (!c || !inc) return; const left = Math.max(0, Math.ceil(IT.OFFER_TTL - (now() - inc.at) / 1000));
    const lines = []; if (inc.cash) lines.push('💵 <b>$' + inc.cash.toLocaleString('en-US') + '</b> cash'); for (const it of inc.lines) lines.push(esc((ITEMS[it.id] && ITEMS[it.id].ic) || '') + ' ' + esc(itemLabel(it.id, it.n)));
    c.innerHTML = '<h4><span>🤝 Safe Trade Offer</span><i data-left>' + (inc.phase === 'shown' ? left + 's' : '') + '</i></h4><div><b>' + esc(inc.nm) + '</b> offers you:</div><div class="tl">' + lines.map(l => '<div>' + l + '</div>').join('') + '</div>' +
      '<div class="ask">' + (inc.ask ? 'Wants in return: <b>$' + inc.ask.toLocaleString('en-US') + '</b> from your wallet' : 'Free · nothing asked in return') + '</div>' +
      (inc.phase === 'shown' ? '<div class="bt"><button class="no" data-tr="decline">Decline</button><button class="yes" data-tr="accept">Accept</button></div>' : '<div class="st">Finishing the trade…</div>');
    const n = c.querySelector('.no'), y = c.querySelector('.yes'); if (n) n.onclick = ev => { ev.preventDefault(); decline('no'); }; if (y) y.onclick = ev => { ev.preventDefault(); accept(); };
    c.style.display = 'block';
  }
  function showCard() { renderCard(); }
  function hideCard() { if (cardEl) { cardEl.style.display = 'none'; cardEl.innerHTML = ''; } }

  // ================= frame =================
  function update(dt) {
    if (dropCd > 0) dropCd -= dt; const t = now(); const tt = t / 1000;
    for (const D of [...drops.values()]) {
      if (D.claim && t - D.claim.at > IT.CLAIM_TIMEOUT) { D.claim = null; toast('Could not reach the host. Try again', 1.4); }
      let k = Math.min(1, (t - D.t0) / 250); const left = (D.until - t) / 1000;
      if (D.gone) { D.gone -= dt; k = Math.max(0, D.gone / .45); if (D.gone <= 0) { removeDrop(D); continue; } } else if (left <= 0) { stats.expired++; removeDrop(D); continue; } else if (left < 1.5) k = left / 1.5;
      const U = D.g.userData; U.crate.position.y = .04 + Math.sin(tt * 2.2 + D.x) * .04; U.crate.rotation.y = tt * .5; U.ring.material.opacity = (.4 + .25 * Math.sin(tt * 3)) * k; U.ring.rotation.y = tt * .6;
      U.beam.material.opacity = (.22 + .1 * Math.sin(tt * 2.4)) * k; U.sp.position.y = .82 + Math.sin(tt * 2) * .03; U.sp.visible = Math.hypot(me.x - D.x, me.z - D.z) < 40; D.g.scale.setScalar(Math.max(.01, k));
    }
    // late joiners get the live drops from the host
    const ids = [...net.peers.keys()]; for (const id of ids) if (!known.has(id)) { known.add(id); if (drops.size && isHost()) { const list = []; for (const D of drops.values()) if (!D.gone && !D.taken) list.push({ id: D.id, item: D.item, n: D.n, x: D.x, y: D.y, z: D.z, vn: D.vn, by: D.by, ttl: Math.max(5, Math.round((D.until - t) / 1000)) }); if (list.length) send({ t: 'itsync', to: id, list }); } }
    for (const id of [...known]) if (!net.peers.has(id)) known.delete(id);
    // trades
    if (out) { if (out.phase === 'sent' && t - out.at > (IT.OFFER_TTL + 3) * 1000) { out = null; stats.cancelled++; toast('No answer to your trade offer', 1.6); try { if (ctx.panelKind() === 'trade') ctx.refreshPanel(); } catch (e) { /* panel */ } }
      else if (out.phase === 'commit' && t - out.lastTx > IT.COMMIT_RETRY) { if (out.tries >= IT.COMMIT_TRIES) out = null; else txCommit(); } }
    if (inc) {
      if (inc.phase === 'shown') { const gone = !net.peers.has(inc.from); if (gone || t - inc.at > IT.OFFER_TTL * 1000 || !meInFarm()) { const I = inc; if (!gone) send({ t: 'xtd', id: I.id, to: I.from, why: t - I.at > IT.OFFER_TTL * 1000 ? 'timeout' : 'farm' }); inc = null; hideCard(); if (!gone && t - I.at <= IT.OFFER_TTL * 1000) toast('Trade offer closed · you left Keem Family Farm', 1.6); }
        else if ((cardTick += dt) > .5) { cardTick = 0; const l = cardEl && cardEl.querySelector('[data-left]'); if (l) l.textContent = Math.max(0, Math.ceil(IT.OFFER_TTL - (t - inc.at) / 1000)) + 's'; } }
      else if (inc.phase === 'escrow' && t - inc.escAt > IT.ESCROW_MS) { const I = inc; inc = null; hideCard(); refund(I, 'Trade timed out · your cash is back'); }
    }
    for (const [id, R] of refunded) if (t - R.at > 120000) refunded.delete(id);
  }
  function acts(px, pz) { if (!on() || me.dead > 0) return []; return [...dropActs(px, pz), ...tradeActs(px, pz)]; }
  function dispose() { for (const D of [...drops.values()]) removeDrop(D); if (inc && inc.phase === 'escrow') refund(inc); inc = null; out = null; try { if (cardEl) cardEl.remove(); } catch (e) { /* dom */ } cardEl = null; }
  return { on, drops, stats, drop, pick, acts, update, onEvt, dispose, openTrade, renderTrade, sendOffer, accept, decline, cancelOut, partners, canMove: id => canMove(id, owned()), dropChunk: id => dropChunk(id, ctx.bag.count(id)),
    get out() { return out; }, get inc() { return inc; }, get draft() { return draft; }, setDraft(d) { draft = d; }, isHost, meInFarm };
}
