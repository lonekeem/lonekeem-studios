// AQG-META logic test (no browser): 30 tiers, 43 trophies, rollover, mergeSP, daily streak, season dates, match XP.
import { ACH } from '../src/ui/achCore.js';
import { ACH_EXTRA } from '../src/game/meta/achList.js';
import { fresh, claim, status } from '../src/ui/loginCore.js';
import { localSeason, normSeason, activeSeason, hasSeasonsModule } from '../src/game/meta/seasonAdapter.js';
import {
  TIERS, MAX_XP, MAX_GRANT, tierAt, tierOf, rewardsFor, rewardText, freshSP, addXP, rollover, mergeSP, readyTiers, matchPassXP,
} from '../src/game/meta/passCore.js';

const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push(name + (extra != null ? ' ' + JSON.stringify(extra) : ''));
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : '');
};

ok('30 tiers', TIERS === 30 && tierAt(TIERS) === MAX_XP, { TIERS, MAX_XP });
ok('tier 1 costs 150', tierAt(1) === 150);
ok('tier edges', tierOf(0) === 0 && tierOf(tierAt(1) - 1) === 0 && tierOf(tierAt(1)) === 1 && tierOf(tierAt(10)) === 10 && tierOf(tierAt(30)) === 30 && tierOf(MAX_XP + 999) === 30);

const winter = localSeason(new Date(2026, 11, 14, 12));
const spring = localSeason(new Date(2027, 2, 20, 12));
ok('December is winter', winter.key === 'winter' && winter.id === '2026-12-winter', winter.id);
ok('January stays the December winter', localSeason(new Date(2027, 0, 15, 12)).id === '2026-12-winter');
ok('March is spring', spring.key === 'spring' && spring.id === '2027-03-spring', spring.id);
ok('June is summer', localSeason(new Date(2027, 6, 1, 12)).key === 'summer');
ok('October is fall', localSeason(new Date(2027, 9, 1, 12)).key === 'fall');
const xmas = normSeason({ key: 'christmas', name: 'Christmas', start: '2026-12-20', end: '2026-12-27' }, new Date(2026, 11, 20, 12));
ok('christmas maps to winter theme', xmas.theme === 'winter' && xmas.id.startsWith('2026-12-'), xmas);
ok('no seasons.js yet uses local dates', hasSeasonsModule() === false && activeSeason(new Date(2026, 11, 14, 12)).id === winter.id);

for (const th of ['winter', 'spring', 'summer', 'fall']) {
  const R = rewardsFor(th);
  let colors = 0, patterns = 0, badges = 0, titles = 0, labeled = 0;
  for (let n = 1; n <= TIERS; n++) {
    const r = R[n];
    if (!r) continue;
    if (r.color) colors++;
    if (r.pattern) patterns++;
    if (r.badge) badges++;
    if (r.title) titles++;
    if (rewardText(r)) labeled++;
  }
  ok(th + ' has 30 rewards', R.length === 31 && labeled === 30, { colors, patterns, badges, titles, labeled });
  ok(th + ' cosmetics', colors === 6 && patterns === 6 && badges === 3 && titles === 3, { colors, patterns, badges, titles });
}

const grant = addXP(freshSP(winter), 99999, 'story');
ok('one grant is capped', grant.gained === MAX_GRANT && grant.state.xp === MAX_GRANT, grant.gained);
const full = addXP(Object.assign(freshSP(winter), { xp: MAX_XP }), 100, 'story');
ok('maxed pass adds nothing', full.gained === 0 && full.state.xp === MAX_XP);
const reach = addXP(freshSP(winter), tierAt(3), 'nope');
ok('unknown source is other', reach.state.src.other === tierAt(3) && tierOf(reach.state.xp) === 3);
const ready = Object.assign(reach.state, { claimed: [1] });
ok('ready tiers skip claimed', readyTiers(ready).join(',') === '2,3', readyTiers(ready));

const climbed = addXP(freshSP(winter), tierAt(5), 'story').state;
ok('tier 5 at the threshold', tierOf(climbed.xp) === 5);
const rolled = rollover(climbed, spring);
ok('rollover moves forward and clears xp', rolled.rolled && rolled.state.xp === 0 && rolled.state.season === spring.id && rolled.state.theme === 'spring' && rolled.state.claimed.length === 0);
ok('unclaimed cosmetics carry, cash does not', rolled.state.owned.colors.includes('winter_frost') && rolled.state.owned.badges.includes('b_snowflake') && rolled.state.owned.patterns.includes('winter_snowcamo') && rolled.carried.includes(2) && rolled.carried.includes(4) && rolled.carried.includes(5) && !rolled.titles.includes('season_frostbound'), rolled.carried);
ok('old season is remembered', rolled.state.hist[winter.id] === 5);
const back = rollover(rolled.state, winter);
ok('clock set back does not reopen the old season', !back.rolled && back.state.season === spring.id && back.state.xp === 0 && back.state.owned.colors.includes('winter_frost'));

const renamed = rollover(addXP(freshSP(winter), 400, 'town').state, { id: '2026-12-christmas', theme: 'winter' });
ok('same-month rename keeps xp', !renamed.rolled && renamed.renamed && renamed.state.xp === 400 && renamed.state.season === '2026-12-christmas', renamed.state.xp);

let a = addXP(freshSP(winter), 400, 'story').state;
a.claimed = [1]; a.at = 100; a.owned.badges = ['b_snowflake'];
let b = addXP(freshSP(winter), 200, 'login').state;
b.claimed = [2]; b.at = 50; b.owned.colors = ['winter_frost'];
const same = mergeSP(a, b);
ok('mergeSP same season keeps the higher xp and every claim', same && same.xp === 400 && same.claimed.join(',') === '1,2' && same.owned.colors.includes('winter_frost') && same.owned.badges.includes('b_snowflake'), same && { xp: same.xp, claimed: same.claimed });
const later = freshSP(spring); later.xp = 100; later.at = 500;
const won = mergeSP(a, later);
ok('mergeSP later season wins and files the old tier', won.season === spring.id && won.xp === 100 && won.hist[winter.id] === tierOf(400), won && { season: won.season, xp: won.xp, hist: won.hist[winter.id] });
let c = addXP(freshSP({ id: '2026-12-christmas', theme: 'winter' }), 500, 'story').state;
c.at = 999;
const month = mergeSP(a, c);
ok('mergeSP same month does not wipe xp', month.xp === 500 && month.season === '2026-12-christmas' && month.claimed.includes(1), month && { xp: month.xp, season: month.season });
ok('mergeSP empty is null', mergeSP(null, null) === null);

ok('match xp', matchPassXP({ kills: 3, won: true, mvp: true }) === 380 && matchPassXP({}) === 0 && matchPassXP({ kills: 9999, won: true, mvp: true }) === 2350, matchPassXP({ kills: 9999, won: true, mvp: true }));

ok('43 trophies', ACH.length === 43 && ACH_EXTRA.length === 31 && new Set(ACH.map(x => x.id)).size === 43, ACH.length);

const t0 = new Date(2026, 11, 14, 12).getTime();
const c1 = claim(fresh(), t0);
ok('login day 1', c1 && c1.day === 1 && c1.state.streak === 1 && c1.reward.cash === 100);
const c2 = claim(c1.state, new Date(2026, 11, 15, 12).getTime());
ok('login streak day 2', c2 && c2.day === 2 && c2.state.streak === 2 && c2.reward.cash === 150);
const missed = status(c2.state, new Date(2026, 11, 17, 12).getTime());
ok('missed day resets the row', missed.kind === 'ready' && missed.broke && missed.day === 1, missed);
const c3 = claim(c2.state, new Date(2026, 11, 17, 12).getTime());
ok('row starts again at day 1', c3 && c3.day === 1 && c3.state.streak === 1);
ok('same day does not pay twice', claim(c3.state, new Date(2026, 11, 17, 18).getTime()) === null);

if (fails.length) {
  console.log('FAIL', fails.length);
  process.exit(1);
}
console.log('ALL OK');
