import { getRank } from './ranked.js'; // AQG-212
// Transport layer for the multiplayer lobby. Phase 1 = BroadcastChannel (two tabs / windows of the same browser, zero cost, zero servers).
// The Net class only talks to a "transport" with send()/onmessage, so Supabase Realtime (or a game server) can be swapped in later without touching the lobby.
export class BroadcastTransport {
  constructor(room) { this.bc = new BroadcastChannel('atq-mp-' + room); this.bc.onmessage = e => this.onmessage && this.onmessage(e.data); }
  send(m) { this.bc.postMessage(m); } close() { this.bc.close(); }
}
// Draft for phase 2 (NOT enabled: the Supabase project is paused and nothing is created without owner approval). See docs/multiplayer.md section 4.
export class SupabaseTransport {
  constructor() { throw new Error('SupabaseTransport is not enabled in phase 1'); }
}
const STREAM_RATE = 24, STREAM_BURST = 36, BACKLOG_MAX = 48 * 1024; // stream messages per second per client, burst, max bytes waiting in the socket
const AWAY_GRACE = 60000; // v1.9.230: a peer that said 'away' (app in the background) keeps its spot this long before it is dropped
const rid = () => Math.random().toString(36).slice(2, 8);
export class Net {
  constructor(room = 'lobby', transport) {
    this.id = rid(); this.room = room; this.t = transport || new BroadcastTransport(room); this.peers = new Map(); this.me = { name: 'Player', look: null }; this.onHello = null; this.onLeave = null; this.onCar = null; this.onEvt = null; this.onZed = null; this.onAway = null; this._pruneAt = 0;
    // v1.9.187 (co-op kick fix): traffic budget. Phones were pushing 30-50 realtime messages a second each (12 Hz state + 8 Hz zombie snapshots + car + shots)
    // plus a 1.4 KB look in every 2 s hello. On a hot / throttled phone the socket backed up, the realtime heartbeat reply came late and the socket was torn down
    // ("heartbeat timeout"), so the other player vanished and the game looked like a kick. Stream messages (st / zed / car) are now budgeted and dropped when the
    // socket is backed up; one-off events (ev, hello, bye) always go out.
    this.stats = { sent: 0, drop: 0, recv: 0, bytes: 0, t0: performance.now() }; this._tok = 30; this._tokAt = performance.now(); this._lookSig = null; this._lookAt = 0; this._lastSt = null; this._lastStAt = 0;
    this.t.onmessage = m => { this.stats.recv++; this.recv(m); }; this._hello = setInterval(() => this.hello(), 2500); this._prune = setInterval(() => this.prune(), 1000); this.hello(null, true);
  }
  /** Send through the transport. Stream kinds can be dropped by the budget / backlog guard; everything else always goes. */
  _send(m, stream) {
    if (stream) {
      const now = performance.now(); this._tok = Math.min(STREAM_BURST, this._tok + (now - this._tokAt) * STREAM_RATE / 1000); this._tokAt = now;
      const backlog = this.t.backlog ? this.t.backlog() : 0;
      if (this._tok < 1 || backlog > BACKLOG_MAX) { this.stats.drop++; return false; }
      this._tok -= 1;
    }
    this.stats.sent++; try { this.t.send(m); } catch (e) { return false; } return true;
  }
  /** Per-second view of the traffic (for the debug overlay and tests). */
  rate() { const s = (performance.now() - this.stats.t0) / 1000 || 1; return { sentPerSec: +(this.stats.sent / s).toFixed(1), recvPerSec: +(this.stats.recv / s).toFixed(1), dropped: this.stats.drop, backlog: this.t.backlog ? this.t.backlog() : 0 }; }
  // The look (about 1.4 KB) only rides along when it changed, when a peer is new (direct reply) or every 20 s; the periodic hello is a small keep-alive.
  hello(to, full, need) {
    let sig = null; try { sig = JSON.stringify(this.me.look || null); } catch (e) { /* ignore */ }
    const now = performance.now(); const withLook = !!(full || to || sig !== this._lookSig || now - this._lookAt > 20000);
    if (withLook && !to) { this._lookSig = sig; this._lookAt = now; }
    const m = { k: 'hello', id: this.id, uid: this.me.uid || null, role: this.me.role || null, name: this.me.name, clan: this.me.clan || null, safe: this.me.safe || null, to }; if (this.me.ct) m.ct = this.me.ct; // AQG-160 clan turf claims (tiny) ride the hello if (this.me.rk) m.rk = this.me.rk | 0; // AQG-127 rank level rides the existing hello (no extra messages)
    try { const R = getRank(); if (R && R.played && R.tier) { const sh = R.division ? (R.tier.name[0] + (R.division === 'III' ? '3' : R.division === 'II' ? '2' : '1')) : 'L'; m.rr = R.tier.id + '|' + sh; this.me.rr = m.rr; } else { this.me.rr = ''; } } catch (e) { /* ranked badge */ } // AQG-212 // AQG-212 ranked badge rides the existing hello (older clients ignore it)
    if (withLook) m.look = this.me.look; else m.lk = 1; if (need) m.need = 1; // lk: "look unchanged, keep the one you have"
    this._send(m, false);
  }
  /** Broadcast an updated character look immediately (only sends if the look actually changed, or when forced). */
  broadcastLook(look, force = false) {
    if (look !== undefined) this.me.look = look;
    let sig = null; try { sig = JSON.stringify(this.me.look || null); } catch (e) { /* ignore */ }
    if (force || sig !== this._lookSig) this.hello(null, true);
  }
  state(s) {
    // idle players (same spot, same flags) only refresh twice a second
    let sig = null; try { sig = JSON.stringify(s); } catch (e) { /* ignore */ } const now = performance.now();
    if (sig && sig === this._lastSt && now - this._lastStAt < 500) return; this._lastSt = sig; this._lastStAt = now;
    this._send({ k: 'st', id: this.id, s, ts: performance.timeOrigin + now }, true);
  }
  car(c) { this._send({ k: 'car', id: this.id, c }, !(c && (c.off || c.engine === 0))); }
  evt(e) { this._send({ k: 'ev', id: this.id, e }, false); } // generic world events (doors, loot, ...)
  zed(z) { this._send({ k: 'zed', id: this.id, z }, true); } // compact host zombie snapshots
  recv(m) {
    if (!m || m.id === this.id) return; if (m.to && m.to !== this.id) return; let p = this.peers.get(m.id);
    if (p && p.away && (m.k === 'st' || (m.k === 'away' && !m.on))) { p.away = false; try { this.onAway && this.onAway(p, false); } catch (e) { /* tag */ } } // back from the background
    if (m.k === 'hello') { const nr = Math.floor(+m.rk || 0); const rk = nr >= 1 && nr <= 1000 ? nr : 0; if (p && (p.rk | 0) !== rk) { p.rk = rk; if (p.ann && this.onRank) { try { this.onRank(p); } catch (e) { /* tag */ } } } else if (!p) this._rk0 = rk; } // AQG-127: a rank change alone only re-draws the nametag
    if (m.k === 'hello') { const fresh = !p; if (!p) { p = { id: m.id, seen: 0, rk: this._rk0 | 0 }; this.peers.set(m.id, p); } const nameChanged = !fresh && p.name !== m.name; p.name = m.name; p.clan = m.clan || null; p.safe = m.safe || null; /* AQG-89 safehouse id + boards */ p.ct = m.ct || null; /* AQG-160 clan turf */ p.uid = m.uid || p.uid || null; p.role = m.role || p.role || null; p.seen = performance.now(); const changed = (!m.lk && JSON.stringify(p.look) !== JSON.stringify(m.look)) || JSON.stringify(p._clanSig) !== JSON.stringify(m.clan || null) || nameChanged; if (!m.lk) p.look = m.look; p._clanSig = m.clan || null; const needLook = !!(m.lk && !p.look); if (fresh || m.need || needLook) this.hello(m.id, true, needLook); if (needLook) return; if ((fresh || changed || !p.ann) && this.onHello) { p.ann = true; this.onHello(p); } } // p.ann: a hello that arrived before the town finished loading (onHello not set yet) is replayed by the next periodic hello
    if (m.k === 'hello' && p) { const rr = typeof m.rr === 'string' ? m.rr.slice(0, 16) : ''; if ((p.rr || '') !== rr) { p.rr = rr; if (p.ann && this.onRank) { try { this.onRank(p); } catch (e) { /* tag */ } } } } // AQG-212 ranked badge change re-draws the nametag
    else if (m.k === 'st') { if (!p) { const w = this._ask || (this._ask = new Map()), now = performance.now(); if (now - (w.get(m.id) || 0) > 2000) { w.set(m.id, now); this.hello(m.id, true, true); } return; } p.seen = performance.now(); p.s = m.s; p.sAt = performance.now(); }
    else if (m.k === 'bye') { if (p) { this.peers.delete(m.id); this.onLeave && this.onLeave(p); } }
    else if (m.k === 'car') { this.onCar && this.onCar(m.c, m.id); }
    else if (m.k === 'ev') { this.onEvt && this.onEvt(m.e, m.id); }
    else if (m.k === 'away') { if (p) { p.seen = performance.now(); if (m.on && !p.away) { p.away = true; p.awayAt = p.seen; try { this.onAway && this.onAway(p, true); } catch (e) { /* tag */ } } } }
    else if (m.k === 'zed') { if (p) p.seen = performance.now(); this.onZed && this.onZed(m.z, m.id); }
  }
  // v1.9.104: 15 s (was 6 s). A phone that hitches for a few seconds (death / respawn, a big load, iOS throttling) used to be dropped from
  // everyone's room and re-added as a stranger. A real leave now says 'bye' (close()), so it still disappears at once.
  // While OUR socket is down we hear nobody, so nobody is pruned (they would all vanish and the zombie host would flip); the clock restarts on reconnect.
  // v1.9.230: if OUR timers were frozen (app in the background / phone locked) the first tick back gives everyone a fresh grace period
  // instead of dropping the whole room; a peer that said 'away' keeps its spot for AWAY_GRACE.
  prune() {
    const now = performance.now(), gap = this._pruneAt ? now - this._pruneAt : 0; this._pruneAt = now;
    if (gap > 4000) { for (const p of this.peers.values()) p.seen = now; return; }
    if (this.t && this.t.ok === false) return;
    for (const [id, p] of this.peers) if (now - p.seen > (p.away ? AWAY_GRACE : 15000)) { this.peers.delete(id); this.onLeave && this.onLeave(p); }
  }
  /** v1.9.230: tell the room we went to the background (true) or came back (false); always sent, never budgeted. */
  away(on) { this._away = !!on; this._send({ k: 'away', id: this.id, on: on ? 1 : 0 }, false); }
  /** Our transport came back: give everyone a fresh grace period and re-announce ourselves with the full look. */
  resumed() { const now = performance.now(); for (const p of this.peers.values()) p.seen = now; this.hello(null, true); }
  close() { try { this.t.send({ k: 'bye', id: this.id }); } catch (e) { /* ignore */ } clearInterval(this._hello); clearInterval(this._prune); this.t.close && this.t.close(); }
}
