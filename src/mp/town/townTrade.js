// Town Trade (Keem t1271u): walk up to any player in online free roam, tap TRADE, and a two-sided trade window opens.
// Lone Keem Studios — original code. Builds on the AQG-121 item rules (itemTradeCore.js) and replaces the farm-only one-way Safe Trade prompt.
//
// SAFETY (no duplicates, nobody loses anything):
//  * Both players see both offers live. CONFIRM puts your side in ESCROW (taken out of your bag and written to localStorage) so it can't be used,
//    dropped or sold while the trade is pending. Any change to either offer clears BOTH confirmations and gives the escrow back.
//  * A trade completes exactly ONCE through an arbiter that only says "done" when both players confirmed the SAME exact terms (both offers):
//      - both signed in  -> Supabase RPC public.town_trade_confirm / reset / cancel / status (row lock, single status flip, cash checked against the cloud save)
//      - otherwise       -> the player with the lower room id runs the same rules locally (p2p fallback, like the old Safe Trade)
//  * "done" -> each side receives the OTHER side's agreed offer (bag.give, never refused for weight) and drops its escrow. Applied trade ids are remembered.
//  * Cancel button, 90 s idle / 5 min hard timeout, walking away, or the other player leaving all cancel through the arbiter (a cancel that loses the race
//    to "done" finishes the trade instead). Escrow left over from a crash is settled on the next town visit (server status) or given back.
import { ITEMS } from './loot.js';
import { TT, cleanOffer, tradeTerms, isEmpty, offerAdd, offerCash, arbiter, hasAll, canMove, itemLabel, summary, cleanCash } from './townTradeCore.js';
export { TT };

const ESC_KEY = 'atq.tt.escrow', DONE_KEY = 'atq.tt.done';
const ls = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage */ } } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.max(0, Math.floor(+n || 0)).toLocaleString('en-US');
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const uuid = () => { try { return crypto.randomUUID(); } catch (e) { return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)); } };

const CSS = `#ttWin{position:fixed;inset:0;z-index:92;display:none;align-items:center;justify-content:center;background:#0008;pointer-events:auto;font:600 13px/1.25 system-ui,sans-serif;color:#eef4ef}
#ttWin.on{display:flex}#ttWin .tw{width:min(820px,calc(100vw - 2*max(14px,env(safe-area-inset-left,0px))));max-height:calc(100dvh - 12px);display:flex;flex-direction:column;gap:6px;box-sizing:border-box;background:#10181ef5;border:2px solid #6ee0a0;border-radius:16px;padding:8px 10px;box-shadow:0 8px 30px #000b}
#ttWin .th{display:flex;align-items:center;gap:8px;font-size:16px;color:#8ff0b8}#ttWin .th b{flex:1}#ttWin .th i{font-style:normal;font-size:12px;color:#ffd76a}
#ttWin .cols{display:flex;gap:8px;min-height:0;flex:1}#ttWin .col{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;background:#ffffff0f;border:2px solid #ffffff22;border-radius:12px;padding:6px 8px}
#ttWin .col.ok{border-color:#5dffa0;background:#1f8a4c26}#ttWin .col h5{margin:0;font-size:14px;display:flex;justify-content:space-between;gap:6px}#ttWin .col h5 em{font-style:normal;font-size:12px;color:#ffd76a}#ttWin .col.ok h5 em{color:#5dffa0}
#ttWin .ls{flex:1;overflow:auto;min-height:44px;max-height:34dvh;display:flex;flex-direction:column;gap:3px}#ttWin .ln{display:flex;align-items:center;gap:6px;background:#00000040;border-radius:8px;padding:3px 6px;min-height:54px}#ttWin .ln span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ttWin .cash{display:flex;align-items:center;gap:4px;flex-wrap:wrap}#ttWin .cash b{color:#ffd76a;min-width:70px}#ttWin .none{opacity:.6;font-size:12px;padding:6px}
#ttWin button{font:700 14px system-ui,sans-serif;color:#fff;background:#2c3a46;border:1px solid #ffffff33;border-radius:12px;min-height:54px;min-width:54px;padding:0 12px;cursor:pointer}#ttWin button:disabled{opacity:.45}
#ttWin .pick{display:flex;flex-wrap:wrap;gap:5px;max-height:30dvh;overflow:auto}#ttWin .pick button{font-size:13px;background:#24323d;flex:1 1 30%}#ttWin .pkh{font-size:12px;color:#8ff0b8}#ttWin .tip{background:#ffd76a22;border:2px solid #ffd76a;border-radius:12px;padding:8px 10px;display:flex;gap:10px;align-items:center;font-size:14px}#ttWin .tip span{flex:1}
#ttWin .foot{display:flex;gap:8px;align-items:stretch}#ttWin .foot button{flex:1;min-height:58px;font-size:19px;border-radius:14px}#ttWin .foot .no{background:#7a2a2a;border-color:#ff9f9f}#ttWin .foot .yes{background:#1f8a4c;border-color:#8ff0b8}#ttWin .foot .yes.wait{background:#5a6a3a}
#ttWin .st{text-align:center;font-size:12px;color:#cfe;min-height:15px}#ttWin .done{font-size:22px;color:#5dffa0;text-align:center;padding:16px}
#ttAsk{position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);z-index:91;width:min(330px,86vw);background:#10181ef2;border:2px solid #ffd76a;border-radius:14px;padding:9px 12px;color:#eef4ef;font:600 14px system-ui,sans-serif;box-shadow:0 6px 24px #000a;display:none;pointer-events:auto;text-align:center}
#ttAsk.on{display:block}#ttAsk .bt{display:flex;gap:8px;margin-top:8px}#ttAsk button{flex:1;min-height:56px;font:700 15px system-ui,sans-serif;border-radius:10px;border:1px solid #fff3;color:#fff}#ttAsk .yes{background:#1f8a4c}#ttAsk .no{background:#4a2a2a}`;

/**
 * ctx: { net, me, bag, remotes, toast, aud, enabled(), myName(), owned(), syncBag(), myUid(), weaponGone(id), feed(html, mine) }
 */
export function attachTownTrade(ctx) {
  const { net, me, bag } = ctx; const stats = { asks: 0, opened: 0, confirms: 0, resets: 0, done: 0, cancelled: 0, rpc: 0, rpcErr: 0, p2p: 0 };
  const now = () => performance.now();
  const on = () => { try { return !!ctx.enabled(); } catch (e) { return false; } };
  const toast = (t, d) => { try { ctx.toast(t, d); } catch (e) { /* hud */ } };
  const sync = () => { try { ctx.syncBag(); } catch (e) { /* save */ } };
  const owned = () => { try { return new Set((ctx.owned() || []).filter(Boolean)); } catch (e) { return new Set(); } };
  const send = e => { try { net.evt(e); } catch (er) { /* net */ } };
  const nameOf = id => { const p = net.peers.get(id); return String((p && p.name) || 'Survivor').slice(0, 18); };
  const uidOf = id => { const p = net.peers.get(id); const r = ctx.remotes && ctx.remotes.get(id); return (p && p.uid) || (r && r.uid) || null; };
  const myUid = () => { try { return ctx.myUid() || null; } catch (e) { return null; } };
  const distTo = id => { const r = ctx.remotes && ctx.remotes.get(id); if (!r) return 1e9; return Math.hypot(r.x - me.x, r.z - me.z); };
  const cashGuard = { n: 0 }; // cash the trade itself moved back into the bag (escrow returns / received cash): the crew "cash earned" counter skips it
  const A = arbiter(); const doneIds = new Set(ls.get(DONE_KEY, []));
  let T = null; // the open trade
  let ask = null; // incoming request { id, from, at, mode }
  let outAsk = null; // my pending request { id, to, at }
  let ui = null, askEl = null, busy = false;

  // ---------- arbiter: server RPC (both signed in) or p2p (lower room id) ----------
  let sbc = null; const rpc = async (fn, args) => { stats.rpc++; if (!sbc) { const m = await import('../online.js'); sbc = await m.sb(); } const { data, error } = await sbc.rpc(fn, args); if (error) { stats.rpcErr++; throw new Error((error.message || 'trade failed').replace(/^rejected:s*/i, '')); } return data; };
  const pend = new Map(); // p2p request id -> resolve
  function p2p(op, terms) { // ask the arbiter (or be it)
    const t = T; if (!t) return Promise.resolve('cancelled'); stats.p2p++;
    if (t.arb) { const side = String(net.id); return Promise.resolve(op === 'confirm' ? A.confirm(t.id, side, terms) : op === 'reset' ? A.reset(t.id) : op === 'cancel' ? A.cancel(t.id) : A.status(t.id)); }
    return new Promise(res => { const q = rid(); pend.set(q, res); send({ t: 'ttr', id: t.id, to: t.peer, q, op, h: terms || null }); setTimeout(() => { if (pend.has(q)) { pend.delete(q); res('timeout'); } }, 5000); });
  }
  async function arb(op, terms) {
    const t = T; if (!t) return 'cancelled';
    if (t.mode !== 'srv') return p2p(op, terms);
    if (op === 'confirm') return rpc('town_trade_confirm', { p_id: t.sid, p_partner: t.peerUid, p_hash: terms, p_cash: cleanCash(t.mine.cash) });
    return rpc('town_trade_' + op, { p_id: t.sid });
  }

  // ---------- escrow ----------
  function escrowRecord(t, extra) {
    return Object.assign({ id: t.id, sid: t.sid, mode: t.mode, mine: t.escrow, theirs: t.agreed ? t.agreed.theirs : cleanOffer(t.theirs), terms: t.agreed && t.agreed.terms, committed: !!t.committed, at: Date.now() }, extra || {});
  }
  function takeEscrow(t) {
    const o = cleanOffer(t.mine, owned()); if (!hasAll(bag.items, o.cash, o.lines, owned())) return false;
    const back = [];
    for (const l of o.lines) { if (!bag.remove(l.id, l.n)) { for (const b of back) bag.give(b.id, b.n); return false; } back.push(l); }
    if (o.cash && !bag.remove('cash', o.cash)) { for (const b of back) bag.give(b.id, b.n); return false; }
    t.escrow = o; ls.set(ESC_KEY, escrowRecord(t)); sync(); weaponCheck(o); return true;
  }
  function giveBack(o) { if (!o) return; for (const l of o.lines || []) bag.give(l.id, l.n); if (o.cash) { bag.give('cash', o.cash); cashGuard.n += o.cash; } }
  function releaseEscrow(t) {
    if (!t || !t.escrow) return;
    // Once both sides confirmed, the held offer is the payment. Giving it back would duplicate it (the other player already receives a copy).
    if (t.committed || doneIds.has(t.id)) { t.escrow = null; ls.set(ESC_KEY, null); return; }
    if (t.mode !== 'srv' && A.status(t.id) === 'done') { finish(t); return; }
    giveBack(t.escrow); t.escrow = null; ls.set(ESC_KEY, null); sync();
  }
  function weaponCheck(o) { try { for (const l of o.lines) { const I = ITEMS[l.id]; if ((I && (I.gun || I.melee)) && !bag.count(l.id)) ctx.weaponGone && ctx.weaponGone(l.id); } } catch (e) { /* weapon bar */ } }

  // ---------- finishing ----------
  function hideDone(t) { if (t && T === t) T = null; hideWin(); }
  function finish(t) {
    if (!t || doneIds.has(t.id)) return;
    if (!t.escrow && !t.committed) return; // nothing held here: don't mint a second copy of their offer
    t.committed = true;
    const got = t.agreed ? t.agreed.theirs : cleanOffer(t.theirs);
    ls.set(ESC_KEY, escrowRecord(t, { committed: true, theirs: got, granted: false }));
    doneIds.add(t.id); ls.set(DONE_KEY, [...doneIds].slice(-60));
    for (const l of got.lines) bag.give(l.id, l.n); if (got.cash) { bag.give('cash', got.cash); cashGuard.n += got.cash; }
    t.escrow = null; ls.set(ESC_KEY, null); sync(); stats.done++; t.phase = 'done'; t.doneAt = now();
    toast('Trade complete! You got ' + summary(got.cash, got.lines), 3); try { ctx.aud && ctx.aud.pickup && ctx.aud.pickup(); } catch (e) { /* aud */ }
    try { ctx.feed && ctx.feed('<i>TRADE</i><b>' + esc(ctx.myName()) + '</b> traded with <b>' + esc(t.peerName) + '</b>', true); } catch (e) { /* feed */ }
    render();
    // Both players resend "done" until the other acks. The room-id arbiter used to be the only sender, so the other player missed the payout when that one packet was lost.
    let n = 0; const go = () => { if (t.acked || n++ >= TT.DONE_TRIES) return; send({ t: 'ttd', id: t.id, to: t.peer, h: t.agreed && t.agreed.terms }); setTimeout(go, TT.DONE_RETRY); }; go();
    setTimeout(() => { if (T === t) hideDone(t); }, 2800);
  }
  function close(t, why) {
    if (!t) return; releaseEscrow(t); if (T === t) T = null; if (why) { stats.cancelled++; toast(why, 2.6); } hideWin();
  }
  async function cancel(why, tell = true) {
    const t = T; if (!t || t.phase === 'done' || t.phase === 'closing') return; t.phase = 'closing';
    if (tell) send({ t: 'ttx', id: t.id, to: t.peer, why: String(why || '').slice(0, 40) });
    let st = 'cancelled';
    if (t.escrow || t.okThem) { try { st = await arb('cancel'); } catch (e) { st = 'cancelled'; } }
    if (st === 'done') { t.phase = 'open'; return finish(t); }
    close(t, why === 'mine' ? 'Trade cancelled' : why === 'timeout' ? 'Trade timed out' : why === 'far' ? 'Trade cancelled · you walked away' : why === 'left' ? t.peerName + ' left · trade cancelled' : t.peerName + ' cancelled the trade');
  }

  // ---------- confirm / change ----------
  async function confirm() {
    const t = T; if (!t || busy || t.phase !== 'open' || t.escrow) return; busy = true; render();
    try {
      const mine = cleanOffer(t.mine, owned()), theirs = cleanOffer(t.theirs);
      if (isEmpty(mine) && isEmpty(theirs)) { toast('Add something to trade first'); return; }
      if (!hasAll(bag.items, mine.cash, mine.lines, owned())) { toast("You don't have all of that anymore"); return; }
      const terms = tradeTerms(t.id, net.id, mine, t.peer, theirs); const v = t.v;
      if (!takeEscrow(t)) { toast("You don't have all of that anymore"); return; }
      t.agreed = { terms, mine, theirs }; t.escrow && ls.set(ESC_KEY, escrowRecord(t)); stats.confirms++;
      const live = () => (t.mode !== 'srv' && t.arb ? A.status(t.id) : null);
      let st; try { st = await arb('confirm', terms); } catch (e) { releaseEscrow(t); t.agreed = null; toast(/not enough cash/i.test(e.message) ? "Your cash hasn't saved to your account yet. Wait a few seconds and try again." : 'Trade error: ' + e.message, 3); return; }
      if (live() === 'done' || live() === 'cancelled') st = live();
      // The room-id arbiter answers its own confirm with a snapshot. The other player's confirm can land during the await and flip the trade to done; re-read before trusting "open".
      if (st === 'timeout') { try { st = await arb('confirm', terms); } catch (e) { st = 'timeout'; } if (live() === 'done' || live() === 'cancelled') st = live(); }
      if (st === 'done' || doneIds.has(t.id) || t.phase === 'done') return finish(t);
      if (T !== t) return;
      if (st === 'timeout') { toast('No answer yet · your offer stays held. Tap CANCEL if you want it back.', 3); t.okMe = true; return; }
      if (st !== 'open' && st !== 'wait') { releaseEscrow(t); t.agreed = null; if (st === 'cancelled') return close(t, 'Trade cancelled'); toast('No answer from ' + t.peerName + ' · try again'); return; }
      if (t.v !== v) { await unconfirm(false); return; } // an offer changed while we were confirming
      t.okMe = true; t.at = now(); send({ t: 'ttc', id: t.id, to: t.peer, h: terms });
    } finally { busy = false; render(); }
  }
  /** clear confirmations through the arbiter; the escrow comes back only if the trade is still open */
  async function unconfirm(tell) {
    const t = T; if (!t) return true; t.okThem = false; if (tell) send({ t: 'ttu', id: t.id, to: t.peer });
    if (!t.escrow && !t.okMe) { render(); return true; }
    let st = 'open'; try { st = await arb('reset'); } catch (e) { st = 'error'; }
    if (T !== t) return false; if (st === 'done') { finish(t); return false; }
    if (st === 'error' || st === 'timeout') { toast('Connection hiccup · trade cancelled to keep your items safe', 3); await cancel('timeout'); return false; }
    t.okMe = false; stats.resets++; releaseEscrow(t); t.agreed = null; render(); return true;
  }
  async function change(fn) {
    const t = T; if (!t || busy || t.phase !== 'open') return; busy = true;
    try { if (t.okMe || t.escrow) { const ok = await unconfirm(true); if (!ok || T !== t) return; } else if (t.okThem) { t.okThem = false; send({ t: 'ttu', id: t.id, to: t.peer }); }
      t.mine = cleanOffer(fn(t.mine), owned()); t.v++; t.at = now(); send({ t: 'tto', id: t.id, to: t.peer, o: t.mine, v: t.v }); } finally { busy = false; render(); }
  }

  // ---------- requests ----------
  function request(id) {
    if (!on() || T || outAsk) return; if (distTo(id) > TT.REACH + 1) { toast('Walk closer to trade'); return; }
    const mode = myUid() && uidOf(id) ? 'srv' : 'p2p'; outAsk = { id: rid(), to: id, at: now(), mode, sid: mode === 'srv' ? uuid() : null }; stats.asks++;
    send({ t: 'ttq', id: outAsk.id, to: id, m: mode, sid: outAsk.sid, uid: myUid() }); toast('Trade request sent to ' + nameOf(id), 2.2);
  }
  function open(id, peer, mode, sid) {
    T = { id, sid, peer, peerName: nameOf(peer), peerUid: uidOf(peer), mode, arb: String(net.id) < String(peer), mine: { cash: 0, lines: [] }, theirs: { cash: 0, lines: [] }, v: 0, okMe: false, okThem: false, escrow: null, agreed: null, phase: 'open', at: now(), t0: now(), pick: false };
    stats.opened++; showWin();
  }
  function answer(yes) {
    const a = ask; ask = null; hideAsk(); if (!a) return;
    if (!yes || !on() || T) { send({ t: 'ttn', id: a.id, to: a.from, why: T ? 'busy' : 'no' }); return; }
    const mode = a.mode === 'srv' && myUid() && uidOf(a.from) ? 'srv' : 'p2p'; send({ t: 'tta', id: a.id, to: a.from, m: mode }); open(a.id, a.from, mode, mode === 'srv' ? a.sid : null);
  }

  // ---------- network ----------
  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || e.t.slice(0, 2) !== 'tt') return false; if (e.to !== net.id) return true;
    const t = T, mineT = t && t.id === e.id && t.peer === from;
    switch (e.t) {
      case 'ttq': if (!on() || T || ask || outAsk) { send({ t: 'ttn', id: e.id, to: from, why: 'busy' }); return true; } if (distTo(from) > TT.REACH + 4) { send({ t: 'ttn', id: e.id, to: from, why: 'far' }); return true; }
        ask = { id: String(e.id).slice(0, 40), from, at: now(), mode: e.m === 'srv' ? 'srv' : 'p2p', sid: typeof e.sid === 'string' ? e.sid.slice(0, 40) : null }; showAsk(); return true;
      case 'tta': if (outAsk && outAsk.id === e.id && outAsk.to === from) { const o = outAsk; outAsk = null; const mode = e.m === 'srv' && o.mode === 'srv' ? 'srv' : 'p2p'; open(o.id, from, mode, mode === 'srv' ? o.sid : null); } return true;
      case 'ttn': if (outAsk && outAsk.id === e.id) { outAsk = null; toast(nameOf(from) + (e.why === 'busy' ? ' is busy right now' : e.why === 'far' ? ' is too far away' : ' said no to the trade'), 2.4); } return true;
      case 'tto': if (!mineT || t.phase !== 'open') return true; (async () => { if (t.okMe || t.escrow) { const ok = await unconfirm(false); if (!ok) return; } t.okThem = false; t.theirs = cleanOffer(e.o); t.at = now(); render(); })(); return true;
      case 'ttc': if (mineT) { t.okThem = true; t.at = now(); render(); } return true;
      case 'ttu': if (mineT) { t.okThem = false; if (t.okMe || t.escrow) unconfirm(false); else render(); } return true;
      case 'ttx': if (mineT) cancel(e.why || 'them', false); else if (ask && ask.id === e.id) { ask = null; hideAsk(); } return true;
      case 'ttd': {
        if (doneIds.has(e.id)) { send({ t: 'ttk', id: e.id, to: from }); return true; } // replayed done: already paid, ignore
        if (!mineT) return true;
        if (t.mode === 'srv') { arb('status').then(st => { if (st === 'done' && T === t) finish(t); }).catch(() => { /* poll retries */ }); return true; }
        // The room-id arbiter used to ignore incoming done (only !arb applied it), so whichever player was the arbiter missed the payout.
        if (t.agreed && String(e.h || '') === t.agreed.terms && t.escrow && (!t.arb || A.status(t.id) === 'done')) { send({ t: 'ttk', id: e.id, to: from }); finish(t); }
        return true;
      }
      case 'ttk': if (t && t.id === e.id) t.acked = true; return true;
      case 'ttr': if (!mineT || !t.arb) return true; { let res; const side = String(from); if (e.op === 'confirm') res = A.confirm(t.id, side, String(e.h || '')); else if (e.op === 'reset') res = A.reset(t.id); else if (e.op === 'cancel') res = A.cancel(t.id); else res = A.status(t.id);
        send({ t: 'ttR', id: t.id, to: from, q: e.q, res }); if (res === 'done' && t.escrow && !doneIds.has(t.id)) finish(t); } return true;
      case 'ttR': { const r = pend.get(e.q); if (r) { pend.delete(e.q); r(String(e.res)); } } return true;
    }
    return true;
  }

  // ---------- update (timeouts, distance, server poll) ----------
  let pollAt = 0;
  function update() {
    const n = now();
    if (ask && (n - ask.at > TT.ASK_TTL * 1000 || !net.peers.has(ask.from))) { ask = null; hideAsk(); }
    if (outAsk && n - outAsk.at > TT.ASK_TTL * 1000) { outAsk = null; toast('No answer to your trade request', 2); }
    const t = T;
    if (t && t.phase === 'done') { if (n - (t.doneAt || 0) > 2800) hideDone(t); return; } // frame clock closes the splash even if the timer is throttled
    if (!t || t.phase !== 'open' || busy) return;
    if (!on() || me.dead > 0) return void cancel('mine');
    if (!net.peers.has(t.peer)) return void cancel('left');
    if (distTo(t.peer) > TT.KEEP) return void cancel('far');
    if (n - t.at > TT.IDLE_TTL * 1000 || n - t.t0 > TT.MAX_TTL * 1000) return void cancel('timeout');
    if (t.mode === 'srv' && t.okMe && n - pollAt > TT.POLL) { pollAt = n; arb('status').then(st => { if (T !== t) return; if (st === 'done') finish(t); else if (st === 'cancelled') cancel('them', false); }).catch(() => { /* retry next poll */ }); }
    if (ui && ui.classList.contains('on')) { const left = Math.max(0, Math.ceil(TT.IDLE_TTL - (n - t.at) / 1000)); const el = ui.querySelector('.th i'); if (el) el.textContent = left + 's'; }
  }
  /** leftover escrow from a crash / app kill: settle it */
  function grantReceipt(E) {
    const got = cleanOffer(E.theirs);
    for (const l of got.lines) bag.give(l.id, l.n); if (got.cash) { bag.give('cash', got.cash); cashGuard.n += got.cash; }
    doneIds.add(E.id); ls.set(DONE_KEY, [...doneIds].slice(-60)); ls.set(ESC_KEY, null); sync();
  }
  async function recover() {
    const E = ls.get(ESC_KEY, null); if (!E || !E.mine) return;
    if (doneIds.has(E.id)) { if (E.committed && E.granted === false && E.theirs) grantReceipt(E); else ls.set(ESC_KEY, null); return; }
    if (E.committed && E.theirs) { grantReceipt(E); toast('Your last trade went through', 3); return; }
    let st = 'cancelled'; if (E.mode === 'srv' && E.sid) { try { st = await rpc('town_trade_cancel', { p_id: E.sid }); } catch (e) { return; /* try again next visit */ } }
    if (st === 'done') { if (E.theirs) grantReceipt(E); else { ls.set(ESC_KEY, null); } toast('Your last trade went through while you were away', 3); return; }
    giveBack(E.mine); ls.set(ESC_KEY, null); sync(); toast('Unfinished trade cancelled · your items are back', 3);
  }

  // ---------- UI ----------
  function css() { if (document.getElementById('ttCss')) return; const s = document.createElement('style'); s.id = 'ttCss'; s.textContent = CSS; document.head.appendChild(s); }
  const stop = el => { for (const ev of ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'mousedown', 'keydown']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true }); };
  function showAsk() { css(); if (!askEl) { askEl = document.createElement('div'); askEl.id = 'ttAsk'; stop(askEl); document.body.appendChild(askEl); askEl.addEventListener('click', e => { const b = e.target.closest('button'); if (b) answer(b.dataset.a === 'y'); }); }
    askEl.innerHTML = '<div>🤝 <b>' + esc(nameOf(ask.from)) + '</b> wants to <b>TRADE</b></div><div class="bt"><button class="no" data-a="n">No</button><button class="yes" data-a="y">Trade</button></div>'; askEl.classList.add('on'); try { ctx.aud && ctx.aud.pickup && ctx.aud.pickup(); } catch (e) { /* aud */ } }
  function hideAsk() { if (askEl) askEl.classList.remove('on'); }
  function showWin() { css(); if (!ui) { ui = document.createElement('div'); ui.id = 'ttWin'; stop(ui); document.body.appendChild(ui); ui.addEventListener('click', onClick); } ui.classList.add('on'); render(); }
  function hideWin() { if (ui) ui.classList.remove('on'); }
  const line = (l, mine, locked) => '<div class="ln"><span>' + esc(itemLabel(l.id, l.n)) + '</span>' + (mine && !locked ? '<button data-k="dec" data-id="' + esc(l.id) + '">−</button><button data-k="inc" data-id="' + esc(l.id) + '">+</button>' : '') + '</div>';
  function movable() { const own = owned(); const out = []; for (const id in bag.items) { if (id === 'cash' || !ITEMS[id] || !canMove(id, own)) continue; const have = bag.count(id) - ((T && T.mine.lines.find(l => l.id === id) || {}).n | 0); if (have > 0) out.push({ id, have }); } return out; }
  function render() {
    const t = T; if (!ui || !t) return;
    if (t.phase === 'done') { const g = t.agreed ? t.agreed.theirs : t.theirs; ui.innerHTML = '<div class="tw"><div class="done">✔ TRADE COMPLETE</div><div class="st">You got ' + esc(summary(g.cash, g.lines)) + '</div></div>'; return; }
    const locked = !!(t.okMe || t.escrow || busy); const cashHave = bag.count('cash');
    const mineL = t.mine.lines.length ? t.mine.lines.map(l => line(l, true, locked)).join('') : '<div class="none">Nothing yet</div>';
    const theirL = t.theirs.lines.length ? t.theirs.lines.map(l => line(l, false)).join('') : '<div class="none">Nothing yet</div>';
    const pick = movable().map(m => '<button data-k="add" data-id="' + esc(m.id) + '">' + esc(itemLabel(m.id, 1)) + ' <small>(' + m.have + ')</small></button>').join('') || '<div class="none">Nothing in your bag can be traded (bought guns stay yours)</div>';
    const tip = !ls.get('atq.tt.tip', 0) ? '<div class="tip"><span>💡 Tap your stuff to add it. When it looks good, both tap <b>ACCEPT</b>. If anyone changes something, you both accept again.</span><button data-k="tip">Got it</button></div>' : '';
    ui.innerHTML = '<div class="tw"><div class="th">🤝 <b>TRADE with ' + esc(t.peerName) + '</b><i></i></div>' + tip + '<div class="cols">'
      + '<div class="col mine' + (t.okMe ? ' ok' : '') + '"><h5>YOU GIVE<em>' + (t.okMe ? '✔ ACCEPTED' : '') + '</em></h5><div class="ls">' + mineL + '</div>'
      + '<div class="cash">💵 <b>' + money(t.mine.cash) + '</b>' + (locked ? '' : '<button data-k="c" data-d="-1000">−1K</button><button data-k="c" data-d="-100">−100</button><button data-k="c" data-d="100">+100</button><button data-k="c" data-d="1000">+1K</button>') + '</div>'
      + (locked ? '' : '<div class="pkh">Tap your stuff to add it:</div><div class="pick">' + pick + '</div>') + '<div class="none">Your cash: ' + money(cashHave) + '</div></div>'
      + '<div class="col theirs' + (t.okThem ? ' ok' : '') + '"><h5>' + esc(t.peerName).toUpperCase() + ' GIVES<em>' + (t.okThem ? '✔ ACCEPTED' : '') + '</em></h5><div class="ls">' + theirL + '</div><div class="cash">💵 <b>' + money(t.theirs.cash) + '</b></div></div>'
      + '</div><div class="st">' + (busy ? 'Working…' : t.okMe && t.okThem ? 'Finishing…' : t.okMe ? 'Waiting for ' + esc(t.peerName) + ' to accept' : t.okThem ? esc(t.peerName) + ' accepted · tap ACCEPT to finish' : 'Both tap ACCEPT to swap') + (t.mode === 'srv' ? ' · 🔒 server checked' : '') + '</div>'
      + '<div class="foot"><button class="no" data-k="x">✖ CANCEL</button><button class="yes' + (t.okMe ? ' wait' : '') + '" data-k="ok"' + (t.okMe || busy ? ' disabled' : '') + '>' + (t.okMe ? 'WAITING…' : '✔ ACCEPT') + '</button></div></div>';
  }
  function onClick(e) {
    const b = e.target.closest('button'); if (!b || !T) return; const k = b.dataset.k, id = b.dataset.id;
    if (k === 'x') return void cancel('mine'); if (k === 'ok') return void confirm();
    if (k === 'tip') { ls.set('atq.tt.tip', 1); return render(); }
    if (k === 'add') return void change(o => offerAdd(o, id, ITEMS[id] && (ITEMS[id].cat === 'ammo') ? Math.min(24, bag.count(id)) : 1, bag.count(id)));
    if (k === 'inc') return void change(o => offerAdd(o, id, ITEMS[id] && ITEMS[id].cat === 'ammo' ? 12 : 1, bag.count(id)));
    if (k === 'dec') return void change(o => offerAdd(o, id, ITEMS[id] && ITEMS[id].cat === 'ammo' ? -12 : -1, bag.count(id)));
    if (k === 'c') return void change(o => offerCash(o, +b.dataset.d, bag.count('cash')));
  }

  /** Bag "Safe Trade" opens the same window as walking up: the closest player, or a plain hint if nobody is close. */
  function tradeNearest() {
    if (!on() || me.dead > 0) { toast('Trade works in Quiet Falls Online'); return false; }
    if (T || outAsk) { toast('Finish this trade first'); return false; }
    let best = null, bd = 1e9;
    for (const [id, r] of ctx.remotes || []) { if (!r || !r.av || !net.peers.has(id)) continue; const d = Math.hypot((r.x || 0) - me.x, (r.z || 0) - me.z); if (d < bd) { bd = d; best = id; } }
    if (best == null || bd > TT.REACH + 1) { toast('Walk up to a player to trade'); return false; }
    request(best); return !!outAsk;
  }
  /** "TRADE with NAME" next to any player (replaces the old farm-only Safe Trade prompt) */
  function acts(px, pz) {
    if (!on() || me.dead > 0 || T || outAsk || ask) return []; const L = [];
    for (const [id, r] of ctx.remotes || []) { if (!r || !r.av || !net.peers.has(id)) continue; const p = net.peers.get(id); if (p && p.s && ((p.s.f | 0) & 64)) continue; const d = Math.hypot(r.x - px, r.z - pz); if (d > TT.REACH) continue;
      L.push({ label: '🤝 Trade with ' + nameOf(id), d: d + .35, alt: 1, run: () => request(id) }); }
    return L.slice(0, 2);
  }
  function dispose() { try { if (T) { const t = T; send({ t: 'ttx', id: t.id, to: t.peer, why: 'left' }); if (t.mode === 'srv' && t.escrow) arb('cancel').catch(() => {}); if (t.mode !== 'srv' && t.arb && t.escrow) A.cancel(t.id); releaseEscrow(t); T = null; } } catch (e) { /* exit */ } try { ui && ui.remove(); askEl && askEl.remove(); } catch (e) { /* dom */ } ui = askEl = null; try { if (window.__atqTT === api) window.__atqTT = null; } catch (e) { /* debug */ } }
  recover();
  const api = { on, acts, update, onEvt, dispose, request, answer, confirm, cancel, change, tradeNearest, stats, cashGuard, get T() { return T; }, get ask() { return ask; }, get outAsk() { return outAsk; }, get ui() { return ui; } };
  try { window.__atqTT = api; } catch (e) { /* debug */ }
  return api;
}
