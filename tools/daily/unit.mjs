// AQG-106 unit checks for the daily login rules + bounty value. node tools/daily/unit.mjs
import { REWARDS, status, claim, note, mergeLogin, fresh, dayKey, nextDay, ticked, isLocked } from '../../src/ui/loginCore.js';
import { bountyValue, BOUNTY, dropList } from '../../src/mp/town/pvp.js';
let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log(c ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };
const T = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
ok('7 rewards', REWARDS.length === 7 && REWARDS.every((r, i) => r.day === i + 1 && r.cash > 0));
ok('day 7 has a cosmetic and bigger repeat cash', REWARDS[6].cosmetic && REWARDS[6].repeatCash > REWARDS[6].cash);
ok('nextDay month/year wrap', nextDay('2026-12-31') === '2027-01-01' && nextDay('2026-02-28') === '2026-03-01' && nextDay('2028-02-28') === '2028-02-29');
let s = fresh(); let t = T(2026, 12, 1, 9);
ok('fresh: ready day 1', status(s, t).kind === 'ready' && status(s, t).day === 1);
let c = claim(s, t); ok('claim day1', c && c.day === 1 && c.reward.cash === 100 && !c.weekDone); s = c.state;
ok('same day: claimed, no second claim', status(s, T(2026, 12, 1, 23, 59)).kind === 'claimed' && claim(s, T(2026, 12, 1, 23, 59)) === null);
ok('midnight later: ready day 2 (only minutes after a late claim)', status(s, T(2026, 12, 2, 0, 1)).kind === 'ready' && status(s, T(2026, 12, 2, 0, 1)).day === 2);
for (let d = 2; d <= 7; d++) { c = claim(s, T(2026, 12, d, 8)); ok('claim day ' + d, c && c.day === d, c && c.reward); s = c.state; }
ok('day 7 first week: cosmetic + 500', c.reward.cosmetic && c.reward.cash === 500 && c.weekDone && s.wk === 1);
ok('after day 7 the calendar is full today', status(s, T(2026, 12, 7, 20)).kind === 'claimed' && ticked(status(s, T(2026, 12, 7, 20))) === 7);
c = claim(s, T(2026, 12, 8, 8)); ok('day 8 wraps to day 1', c.day === 1 && c.state.streak === 8); s = c.state;
for (let d = 9; d <= 14; d++) { c = claim(s, T(2026, 12, d, 8)); s = c.state; }
ok('second week day 7: no cosmetic, bigger cash', c.day === 7 && !c.reward.cosmetic && c.reward.cash === 1000, c.reward);
// missed a day
let m = claim(fresh(), T(2026, 12, 1)).state; m = claim(m, T(2026, 12, 2)).state;
ok('missed a day: resets to day 1', status(m, T(2026, 12, 4)).day === 1 && status(m, T(2026, 12, 4)).broke === true && claim(m, T(2026, 12, 4)).state.streak === 1);
ok('next day keeps the row (streak 2 -> day 3)', status(m, T(2026, 12, 3)).day === 3 && !status(m, T(2026, 12, 3)).broke);
// clock tricks
let k = note(m, T(2026, 12, 10, 10)); // the app saw Dec 10
ok('clock set back to Dec 3 is locked', status(k, T(2026, 12, 3)).kind === 'clock' && claim(k, T(2026, 12, 3)) === null);
ok('small clock drift is fine', !isLocked(k, T(2026, 12, 10, 9, 58)));
ok('real time catches up: unlocked', status(k, T(2026, 12, 10, 10, 6)).kind === 'ready');
ok('set back after a claim: still claimed', status(note(claim(m, T(2026, 12, 3)).state, T(2026, 12, 3)), T(2026, 12, 2)).kind === 'clock');
const far = note(fresh(), T(2030, 1, 1)); ok('absurd forward clock does not lock for years', status(far, T(2026, 12, 1)).kind === 'ready');
// forward jump gains nothing long term: claim at Dec 20 (fake) then real Dec 11 -> locked, can't claim again
let fw = claim(m, T(2026, 12, 20)).state; ok('forward jump then back: locked', status(fw, T(2026, 12, 11)).kind === 'clock');
// cloud merge
const A = claim(fresh(), T(2026, 12, 1)).state, B = Object.assign(claim(claim(fresh(), T(2026, 12, 1)).state, T(2026, 12, 2)).state, { hw: T(2026, 12, 9) });
const M = mergeLogin(A, B); ok('merge: later claim wins, hw max', M.last === '2026-12-02' && M.streak === 2 && M.hw === T(2026, 12, 9), M);
ok('merge never undoes a claim', mergeLogin(B, A).last === '2026-12-02' && mergeLogin(null, A).last === '2026-12-01' && mergeLogin(A, null).streak === 1);
ok('garbage state is safe', status({ last: 5, streak: 'x' }, T(2026, 12, 1)).kind === 'ready' && status(undefined, T(2026, 12, 1)).kind === 'ready');
// bounty
ok('bounty value (AQG-129 Most Wanted)', bountyValue(1) === 0 && bountyValue(2) === 250 && bountyValue(3) === 450 && bountyValue(4) === 700 && bountyValue(5) === 1000 && bountyValue(50) === 1000 && BOUNTY.CAP === 1000 && bountyValue('x') === 0 && bountyValue(-3) === 0);
process.exit(bad ? 1 : 0);
