// Town Trade (Keem t1271u): pure rules for the two-sided live trade window. No DOM / three.js, so it can be unit-tested.
// Lone Keem Studios — original code. Reuses the AQG-121 Safe Trade item rules (bought guns never move, known ids only, capped counts).
import { cleanLines, cleanCash, hasAll, canMove, itemLabel, summary } from './itemTradeCore.js';
export { cleanLines, cleanCash, hasAll, canMove, itemLabel, summary };

export const TT = {
  REACH: 3.6, // m: walk this close to see "TRADE with NAME"
  KEEP: 16, // m: walking further away than this cancels the trade
  ASK_TTL: 20, // s: an unanswered trade request closes itself
  IDLE_TTL: 90, // s: no change and not finished -> cancelled (timeout)
  MAX_TTL: 300, // s: hard cap for one trade window
  POLL: 1200, // ms: server status poll while I'm confirmed
  DONE_RETRY: 900, DONE_TRIES: 8, // p2p: resend "done" until acked
  MAX_LINES: 8,
};

/** one side's offer, cleaned: { cash, lines:[{id,n}] } sorted by id */
export function cleanOffer(o, owned) {
  const lines = cleanLines(o && o.lines).filter(l => canMove(l.id, owned)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, TT.MAX_LINES);
  return { cash: cleanCash(o && o.cash), lines };
}
export const canonOffer = o => { const c = cleanOffer(o); return c.cash + '|' + c.lines.map(l => l.id + ':' + l.n).join(','); };
/** The exact terms both players agree to. Both clients build the same string (lower peer id first), the server only marks a trade done when both sent the SAME terms. */
export function tradeTerms(id, idA, offA, idB, offB) {
  const [x, ox, y, oy] = String(idA) < String(idB) ? [idA, offA, idB, offB] : [idB, offB, idA, offA];
  return String(id) + '#' + x + '=' + canonOffer(ox) + '#' + y + '=' + canonOffer(oy);
}
export const isEmpty = o => !cleanCash(o && o.cash) && !(o && o.lines && o.lines.length);
/** add n of an item to an offer, never above what the bag holds */
export function offerAdd(o, id, n, have) {
  const lines = (o.lines || []).map(l => ({ ...l })); const cur = lines.find(l => l.id === id); const now = cur ? cur.n : 0; const nx = Math.max(0, Math.min(have | 0, now + (n | 0)));
  if (cur) { if (nx <= 0) lines.splice(lines.indexOf(cur), 1); else cur.n = nx; } else if (nx > 0) { if (lines.length >= TT.MAX_LINES) return o; lines.push({ id, n: nx }); }
  return { cash: o.cash | 0, lines };
}
export function offerCash(o, d, have) { return { cash: Math.max(0, Math.min(have | 0, (o.cash | 0) + (d | 0))), lines: o.lines || [] }; }
/** p2p arbiter state machine (used when one of the players is not signed in). Same answers as the server RPCs. */
export function arbiter() {
  const T = new Map(); // id -> { status, h: { [side]: terms } }
  const get = id => { let t = T.get(id); if (!t) { t = { status: 'open', h: {} }; T.set(id, t); } return t; };
  return {
    confirm(id, side, terms) { const t = get(id); if (t.status !== 'open') return t.status; t.h[side] = terms; const v = Object.values(t.h); if (v.length === 2 && v[0] === v[1]) t.status = 'done'; return t.status; },
    reset(id) { const t = get(id); if (t.status === 'open') t.h = {}; return t.status; },
    cancel(id) { const t = get(id); if (t.status === 'open') t.status = 'cancelled'; return t.status; },
    status(id) { const t = T.get(id); return t ? t.status : 'none'; },
    _T: T,
  };
}
