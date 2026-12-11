// AQG-116 pure-rule checks (no browser): node tools/nightboss/unit.mjs
import { NB, bruteHpFor, runnerCountFor, brutePot, runnerDrop, splitBrute } from '../../src/mp/town/nightboss.js';
import { kindStats, BRUTE, NRUNNER } from '../../src/game/zedKinds.js';
let fails = 0; const ok = (n, v, d) => { if (!v) fails++; console.log(v ? 'OK  ' : 'FAIL', n, d !== undefined ? JSON.stringify(d) : ''); };
ok('brute hp 1 player', bruteHpFor(1) === 800); ok('brute hp 2 players', bruteHpFor(2) === 1100); ok('brute hp caps at +900', bruteHpFor(9) === 1700);
ok('runners 1 player', runnerCountFor(1) === 5); ok('runners 3 players', runnerCountFor(3) === 9); ok('runners cap 11', runnerCountFor(20) === 11);
ok('pot 1 = $400', brutePot(1) === 400); ok('pot 2 = $475', brutePot(2) === 475); ok('pot caps at $600', brutePot(9) === 600);
{ const s = splitBrute({ a: 800 }, 800); ok('solo gets whole $400', s.pot === 400 && s.pay.length === 1 && s.pay[0][1] === 400, s); }
{ const s = splitBrute({ a: 600, b: 200 }, 800); const sum = s.pay.reduce((x, [, c]) => x + c, 0); ok('two players: pot $475, parts add up', s.pot === 475 && sum === 475 && s.pay.find(r => r[0] === 'a')[1] > s.pay.find(r => r[0] === 'b')[1], s); }
{ const s = splitBrute({ a: 500, b: 300, c: 4 }, 1100); ok('3rd player with 4 damage does not qualify', s.pay.length === 2 && !s.pay.find(r => r[0] === 'c'), s); }
{ const s = splitBrute({ a: 90, b: 90, c: 90, d: 90 }, 1100); const sum = s.pay.reduce((x, [, c]) => x + c, 0); ok('4 equal players share $600 equally', s.pot === 600 && sum === 600 && s.pay.every(r => r[1] === 150), s); }
ok('nobody qualifies -> no pay', splitBrute({}, 800).pay.length === 0 && splitBrute({ a: 3 }, 800).pot === 0);
{ const r = runnerDrop(0, false), h = runnerDrop(.999, true); ok('runner drop $18-30, 10 ammo', r.cash === 18 && r.ammo === 10, r); ok('headshot drop bigger', h.cash > 30 && h.ammo === 14, h); }
{ const b = kindStats('brute', {}, 0, { height: 1 }); ok('brute stats', b.hp === 800 && b.maxHp === 800 && b.tank && b.brute && b.scale > 1.8 && b.speed < 1.6, { hp: b.hp, sc: b.scale, sp: b.speed });
  ok('brute body shots x0.55, head x1', Math.abs(b.armor({}) - .55) < 1e-9 && b.armor({ head: true }) === 1);
  const g = kindStats('brute', { hp: 300, maxHp: 800 }, 0, { height: 1 }); ok('brute keeps max hp when joined hurt', g.hp === 300 && g.maxHp === 800);
  const n = kindStats('nrunner', {}, 0, { height: 1 }), r = kindStats('runner', {}, 0, { height: 1 }); ok('night runner: fast, fragile', n.runner && n.hp === NRUNNER.hp && n.speed >= 5.5 && n.speed <= 6.1 && n.hp < r.hp + 10, { sp: n.speed, hp: n.hp });
  let faster = true; for (let i = 0; i < 50; i++) if (kindStats('nrunner', {}, 0, { height: 1 }).speed <= 5.0) faster = false; ok('night runner always faster than a regular runner (max 5.0)', faster); }
console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
