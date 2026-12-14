// Unit tests for ranked point math, season claims, and match reward payouts.
import {
  pointDelta, placement, rankUpBonus, applyRanked, rollSeason, claimSeasonRewards,
  reportRankedResult, getRank, tierRewards, tiersReached, seasonKey, softResetPoints,
  _useMemoryStore, _setRankedNow,
} from '../src/mp/ranked.js';
import { matchPayout, grantMatchRewards } from '../src/mp/matchRewards.js';

_useMemoryStore(true);
let fails = 0;
const ok = (name, pass, extra) => {
  if (!pass) fails++;
  console.log(pass ? 'OK  ' : 'FAIL', name, !pass && extra != null ? JSON.stringify(extra) : '');
};
const eq = (name, a, b) => ok(name, a === b, { a, b });

// --- point delta ---
eq('bronze win is +28', pointDelta(0, { won: true }).delta, 28);
eq('bronze loss is free', pointDelta(50, { won: false }).delta, 0);
eq('bronze stays bronze III under 100', pointDelta(40, { won: true }).points, 68);
{
  const d = pointDelta(90, { won: true, kills: 8, mvp: true, deaths: 0 });
  eq('full bonus win is +54', d.delta, 54);
  eq('that win ranks up', d.points, 144);
}
eq('deaths trim the bonus', pointDelta(0, { won: true, kills: 8, mvp: true, deaths: 6 }).delta, 48);
eq('kills past 8 do not add more', pointDelta(0, { won: true, kills: 40 }).delta, 28 + 16);
eq('silver loss is half of 12', pointDelta(310, { won: false }).delta, -6);
eq('silver cannot fall into bronze', pointDelta(302, { won: false }).delta, -2);
eq('silver floor at 300 holds', pointDelta(300, { won: false }).delta, 0);
eq('gold loss is the full -12', pointDelta(600, { won: false }).delta, -12);
{
  const d = pointDelta(600, { won: false, kills: 8, mvp: true });
  eq('a great loss still costs at least 4 before shields', d.delta, -4);
}
eq('points never go below 0', pointDelta(0, { won: false }).points, 0);
eq('legend loss can drop to master', placement(pointDelta(1800, { won: false }).points).label, 'Master I');

// --- ladder labels ---
eq('0 is Bronze III', placement(0).label, 'Bronze III');
eq('100 is Bronze II', placement(100).label, 'Bronze II');
eq('200 is Bronze I', placement(200).label, 'Bronze I');
eq('500 is Silver I', placement(500).label, 'Silver I');
eq('700 is Gold II', placement(720).label, 'Gold II');
eq('1799 is Master I', placement(1799).label, 'Master I');
eq('1800 is Legend', placement(1800).label, 'Legend');
eq('legend has no next division', placement(1800).next, null);
eq('bronze shield name', placement(10).shield, 'bronze');
eq('silver shield name', placement(400).shield, 'silver');
eq('gold has no shield', placement(600).shield, '');

// --- rank-up cash and XP ---
{
  const before = placement(90), after = placement(118);
  const b = rankUpBonus(before, after);
  eq('one division pays $200', b.cash, 200);
  eq('one division pays 40 XP', b.xp, 40);
  eq('one division climbed', b.divisions, 1);
}
{
  const b = rankUpBonus(placement(280), placement(318));
  eq('new tier adds $400 on top', b.cash, 600);
  eq('new tier adds 80 XP on top', b.xp, 120);
}
eq('no bonus when the label stays', rankUpBonus(placement(10), placement(40)).cash, 0);

// --- season cosmetics: badge + frame, finish from Diamond ---
eq('bronze bundle is badge and frame', tierRewards('bronze').map(i => i.kind).join(','), 'badge,frame');
eq('diamond bundle adds a finish', tierRewards('diamond').map(i => i.kind).join(','), 'badge,frame,finish');
eq('legend bundle adds a finish', tierRewards('legend').some(i => i.kind === 'finish'), true);
eq('gold peak reaches three tiers', tiersReached(720).map(t => t.id).join(','), 'bronze,silver,gold');
eq('soft reset drops 300', softResetPoints(1800), 1500);
eq('soft reset floors at 0', softResetPoints(200), 0);

{
  const rolled = rollSeason({ v: 1, season: '2026-11', points: 720, peak: 760, wins: 4, losses: 1, played: true, rewards: [], claims: [], pending: [] }, Date.UTC(2026, 11, 14));
  eq('month roll changes season', rolled.state.season, '2026-12');
  eq('month roll drops 300 RP', rolled.state.points, 420);
  const kinds = rolled.claims.flatMap(c => c.items.map(i => i.kind));
  ok('gold season queues badge and frame only', kinds.includes('badge') && kinds.includes('frame') && !kinds.includes('finish'), kinds);
  eq('three tiers queued', rolled.claims.length, 3);
  const again = rollSeason(rolled.state, Date.UTC(2026, 11, 20));
  eq('same month does not queue again', again.changed, false);
}

{
  const rolled = rollSeason({ v: 1, season: '2026-11', points: 1900, peak: 1900, wins: 10, losses: 2, played: true, rewards: [], claims: [], pending: [] }, Date.UTC(2027, 0, 1));
  ok('legend season queues a weapon finish', rolled.claims.some(c => c.tier === 'legend' && c.items.some(i => i.kind === 'finish')));
  eq('january season key', seasonKey(Date.UTC(2027, 0, 2)), '2027-01');
}

// --- device report + claim (memory store) ---
_useMemoryStore(true);
_setRankedNow(() => Date.UTC(2026, 11, 14));
{
  const r = reportRankedResult({ mode: 'tdm', won: true, kills: 3, mvp: false });
  eq('direct report accepts a grantMatchRewards-shaped object', !!(r && r.ok), true);
  eq('first win with 3 kills is 34 RP', getRank().points, 28 + 6);
  eq('unknown mode is ignored', reportRankedResult({ mode: 'story', won: true, kills: 9 }), null);
  eq('ignored mode did not add points', getRank().points, 34);
}
{
  const up = applyRanked({ v: 1, season: '2026-12', points: 90, peak: 90, wins: 1, losses: 0, played: true, rewards: [], claims: [], pending: [] }, { mode: 'ffa', won: true, kills: 0, mvp: false }, Date.UTC(2026, 11, 14));
  eq('apply flags a division rank-up', up.result.up, true);
  eq('apply attaches the cash bonus', up.result.bonus.cash, 200);
}
{
  _useMemoryStore(true);
  _setRankedNow(() => Date.UTC(2026, 11, 14));
  const g = grantMatchRewards({ mode: 'gungame', won: false, kills: 2, mvp: true });
  ok('grantMatchRewards returns the ranked result', !!(g && g.ranked), g);
  eq('loss still pays a little match cash', g.match.cash, 30 + 40 + 80);
  eq('mvp is in the match XP', g.match.xp, 10 + 12 + 18);
  eq('bronze loss does not move RP', g.ranked.delta, 0);
}
_useMemoryStore(true);
_setRankedNow(() => Date.UTC(2026, 9, 2));
grantMatchRewards({ mode: 'prophunt', won: true, kills: 1, mvp: true });
_setRankedNow(() => Date.UTC(2026, 11, 14));
{
  const r = getRank();
  ok('new month queued a claim', (r.claims || []).length >= 1, r.claims);
  const bundle = (r.claims || []).flatMap(c => c.items || []);
  ok('claim is a badge and a frame', bundle.some(i => i.kind === 'badge') && bundle.some(i => i.kind === 'frame'), bundle);
  const c = claimSeasonRewards();
  ok('one tap claims the bundle', c.ok && c.granted.some(g => g.kind === 'badge') && c.granted.some(g => g.kind === 'frame'), c.granted);
  eq('claim empties the queue', getRank().claims.length, 0);
  ok('claimed ids stick', getRank().rewards.some(x => x.kind === 'badge'));
  eq('second tap claims nothing', claimSeasonRewards().ok, false);
}

eq('deaths default to a normal loss penalty outside bronze', pointDelta(900, { won: false }).delta, -12);

if (fails) {
  console.log('FAILED', fails);
  process.exit(1);
}
console.log('ALL OK');
