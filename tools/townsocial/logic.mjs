// Town Trade + crew tag rules. No network, no production database.
// The room-id arbiter is the player with the lower peer id. A finished trade must pay BOTH
// players once, ignore a replayed "done", close the windows, and hold escrow on the next trade.
import { registerHooks } from 'node:module';
registerHooks({ load(url, context, nextLoad) { if (url.endsWith('.css')) return { format: 'module', source: 'export default {}', shortCircuit: true }; return nextLoad(url, context); } });
const { Bag } = await import('../../src/mp/town/loot.js');
const { attachTownTrade } = await import('../../src/mp/town/townTrade.js');
const { arbiter, tradeTerms } = await import('../../src/mp/town/townTradeCore.js');
const { suggestClanTag, cleanNewClanTag, CLAN_TAG_MIN, CLAN_TAG_MAX } = await import('../../src/mp/clans.js');

let shift = 0;
const realNow = performance.now.bind(performance);
performance.now = () => realNow() + shift;

const fails = [];
const ok = (name, pass, extra) => {
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : '');
  if (!pass) fails.push(name);
};

class El {
  constructor(tag) { this.tag = tag; this.id = ''; this.innerHTML = ''; this.dataset = {}; this.style = {}; this.children = []; this._cls = new Set(); this.listeners = {}; }
  get classList() {
    const self = this;
    return { add: (...c) => c.forEach(x => self._cls.add(x)), remove: (...c) => c.forEach(x => self._cls.delete(x)), contains: c => self._cls.has(c) };
  }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  appendChild(c) { this.children.push(c); return c; }
  querySelector() { return null; }
  remove() {}
}
function doc() {
  const head = new El('head'), body = new El('body'), byId = new Map();
  const track = (c) => { if (c && c.id) byId.set(c.id, c); return c; };
  head.appendChild = c => { head.children.push(c); return track(c); };
  body.appendChild = c => { body.children.push(c); return track(c); };
  return { head, body, createElement: tag => new El(tag), getElementById: id => byId.get(id) || null };
}

const mem = new Map();
let who = 'boot';
globalThis.localStorage = {
  getItem: k => { const s = mem.get(who); return s && s.has(k) ? s.get(k) : null; },
  setItem: (k, v) => { if (!mem.has(who)) mem.set(who, new Map()); mem.get(who).set(k, String(v)); },
  removeItem: k => { const s = mem.get(who); if (s) s.delete(k); },
};
globalThis.document = doc();

const players = [];
function make(id, name, items) {
  mem.set(id, new Map());
  const bag = new Bag(80);
  for (const [k, n] of Object.entries(items)) bag.give(k, n);
  const peers = new Map();
  const remotes = new Map();
  const me = { x: 0, z: 0, dead: 0 };
  const net = {
    id, peers, me: { name, uid: null },
    evt(e) {
      const msg = JSON.parse(JSON.stringify(e));
      for (const o of players) if (o.net.id === msg.to) o.onEvt(msg, id);
    },
  };
  const mine = doc();
  who = id; globalThis.document = mine;
  const api = attachTownTrade({
    net, me, bag, remotes,
    toast: t => api._toasts.push(String(t)),
    aud: { pickup() {} },
    enabled: () => true,
    myName: () => name,
    owned: () => [],
    syncBag: () => {},
    myUid: () => null,
    weaponGone() {},
    feed() {},
  });
  api._toasts = [];
  api.bag = bag; api.net = net; api.me = me; api.remotes = remotes; api.doc = mine;
  const raw = {};
  for (const k of ['onEvt', 'request', 'answer', 'confirm', 'change', 'update', 'cancel', 'tradeNearest']) {
    raw[k] = api[k];
    api[k] = (...args) => { const prev = who; const prevDoc = globalThis.document; who = id; globalThis.document = mine; try { return raw[k].apply(api, args); } finally { who = prev; globalThis.document = prevDoc; } };
  }
  players.push(api);
  return api;
}
function link(a, b) {
  a.net.peers.set(b.net.id, { name: b.net.me.name, uid: null, s: { f: 0 } });
  b.net.peers.set(a.net.id, { name: a.net.me.name, uid: null, s: { f: 0 } });
  a.remotes.set(b.net.id, { x: 1, z: 0, av: { root: true }, name: b.net.me.name });
  b.remotes.set(a.net.id, { x: 1, z: 0, av: { root: true }, name: a.net.me.name });
}
const snap = p => JSON.parse(JSON.stringify(p.bag.items));
const winOn = p => !!(p.ui && p.ui.classList.contains('on'));

// --- pure rules ---
{
  const A = arbiter();
  const terms = 't#a=200|medkit:1#b=0|';
  ok('arbiter stays open after one confirm', A.confirm('t', 'a', terms) === 'open');
  ok('arbiter done when both terms match', A.confirm('t', 'b', terms) === 'done');
  ok('replayed confirm stays done', A.confirm('t', 'a', terms) === 'done' && A.status('t') === 'done');
  ok('mismatch does not complete', A.confirm('u', 'a', 'one') === 'open' && A.confirm('u', 'b', 'two') === 'open');
  A.confirm('v', 'a', 'same'); A.confirm('v', 'b', 'same');
  ok('cancel loses the race to done', A.cancel('v') === 'done');
  ok('reset while open clears', A.confirm('w', 'a', 'x') === 'open' && A.reset('w') === 'open' && A.confirm('w', 'b', 'y') === 'open');
  const ta = tradeTerms('id', 'bbb', { cash: 200, lines: [{ id: 'medkit', n: 1 }] }, 'aaa', { cash: 0, lines: [] });
  const tb = tradeTerms('id', 'aaa', { cash: 0, lines: [] }, 'bbb', { cash: 200, lines: [{ id: 'medkit', n: 1 }] });
  ok('both players build the same terms', ta === tb && ta.includes('medkit:1') && ta.includes('200'));
  for (const name of ['Ada', 'Bea Crew', 'Quiet Falls', 'Bo']) {
    const tag = cleanNewClanTag(suggestClanTag(name.includes('Crew') ? name : name + ' Crew'));
    ok('crew tag ' + name + ' is 2–3 letters', tag.length >= CLAN_TAG_MIN && tag.length <= CLAN_TAG_MAX && tag === tag.toUpperCase(), tag);
  }
}

async function trade(label, idA, idB) {
  players.length = 0;
  const A = make(idA, 'Ada', { medkit: 2, cash: 800 });
  const B = make(idB, 'Bea', { cash: 40 }); // second player: did not start the request
  link(A, B);
  A.request(B.net.id);
  B.answer(true);
  ok(label + ' window opens', !!(A.T && B.T) && winOn(A) && winOn(B) && A.T.mode === 'p2p');
  await A.change(o => ({ cash: 200, lines: [{ id: 'medkit', n: 1 }] }));
  ok(label + ' Bea sees the medkit + $200', B.T && B.T.theirs.cash === 200 && B.T.theirs.lines.some(l => l.id === 'medkit' && l.n === 1));
  // Lower peer id is the room-id arbiter. Confirm the arbiter first, then the other player.
  const arb = String(idA) < String(idB) ? A : B;
  const other = arb === A ? B : A;
  await arb.confirm();
  ok(label + ' arbiter escrow held', !!(arb.T && arb.T.escrow) && (arb === A ? A.bag.count('medkit') === 1 && A.bag.count('cash') === 600 : B.bag.count('cash') === 40));
  await other.confirm();
  const paid = B.bag.count('medkit') === 1 && B.bag.count('cash') === 240 && A.bag.count('medkit') === 1 && A.bag.count('cash') === 600;
  ok(label + ' second player gets the medkit + $200', paid, { A: snap(A), B: snap(B), arb: arb.net.id });
  const before = snap(B);
  const id = (A.T && A.T.id) || (B.T && B.T.id);
  const h = (A.T && A.T.agreed && A.T.agreed.terms) || (B.T && B.T.agreed && B.T.agreed.terms) || '';
  B.onEvt({ t: 'ttd', id, to: B.net.id, h }, A.net.id);
  A.onEvt({ t: 'ttd', id, to: A.net.id, h }, B.net.id);
  ok(label + ' replayed done is ignored', JSON.stringify(snap(B)) === JSON.stringify(before) && A.bag.count('medkit') === 1 && A.bag.count('cash') === 600, snap(B));
  shift += 4000;
  A.update(); B.update();
  ok(label + ' windows close', !A.T && !B.T && !winOn(A) && !winOn(B), { AT: !!A.T, BT: !!B.T, Aw: winOn(A), Bw: winOn(B) });
  A.request(B.net.id);
  B.answer(true);
  await A.change(() => ({ cash: 0, lines: [{ id: 'medkit', n: 1 }] }));
  const had = A.bag.count('medkit');
  await A.confirm();
  ok(label + ' next trade escrow is held', had === 1 && A.bag.count('medkit') === 0 && !!(A.T && A.T.escrow && A.T.escrow.lines.some(l => l.id === 'medkit')), { had, med: A.bag.count('medkit'), esc: !!(A.T && A.T.escrow) });
  await A.cancel('mine');
  ok(label + ' cancel gives the escrow back', A.bag.count('medkit') === 1 && !A.T, snap(A));
}

await trade('A arbiter', 'a-room', 'm-room');
await trade('B arbiter (room-id path)', 'm-room', 'a-room');

// A premature done, before the other player confirms, must not pay the arbiter.
{
  players.length = 0;
  const A = make('a-early', 'Ada', { medkit: 1, cash: 500 });
  const B = make('m-early', 'Bea', { cash: 20 });
  link(A, B);
  A.request(B.net.id); B.answer(true);
  await A.change(o => ({ cash: 200, lines: [{ id: 'medkit', n: 1 }] }));
  await A.confirm();
  const h = A.T.agreed.terms;
  A.onEvt({ t: 'ttd', id: A.T.id, to: A.net.id, h }, B.net.id);
  ok('early done does not pay the arbiter', A.stats.done === 0 && A.bag.count('medkit') === 0 && B.bag.count('medkit') === 0 && A.T && A.T.escrow, snap(A));
  await B.confirm();
  ok('trade still completes after the ignored early done', B.bag.count('medkit') === 1 && B.bag.count('cash') === 220 && A.bag.count('cash') === 300, { A: snap(A), B: snap(B) });
}

if (fails.length) { console.log('FAILED ' + fails.length); process.exit(1); }
console.log('ALL OK');
