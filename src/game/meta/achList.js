// AQG-META extra trophies (Lone Keem Studios): 31 more achievements across Story, Survival, Quiet Falls, Prop Hunt and the meta systems.
// Together with the 12 original trophies in ui/achCore.js this is 43 trophies.
// Appended to ui/achCore.js ACH (same shape): stat = lifetime counter that feeds it, need = target, reward = one-time cash (claimed in Achievements).
// Counters come from 'atq:stat' events ({ type, n } adds, { type, max } raises), game/meta/achApi.js hooks, or progressAchievement / unlockAchievement.
// Each new mode can simply dispatch 'atq:stat' with its stat name (e.g. raceWins, fish, trades) and its trophies fill in on their own.
export const ACH_EXTRA = [
  // zombies (shared lifetime counters)
  { id: 'exterminator', name: 'Exterminator', how: 'Take down 1,000 zombies', stat: 'kills', need: 1000, reward: 1000, mode: 'Any mode', badge: '💀' },
  { id: 'legend_qf', name: 'Legend of Quiet Falls', how: 'Take down 5,000 zombies', stat: 'kills', need: 5000, reward: 2000, mode: 'Any mode', badge: '🏆' },
  { id: 'dead_eye', name: 'Dead Eye', how: 'Land 250 headshots', stat: 'headshots', need: 250, reward: 750, mode: 'Any mode', badge: '🎯' },
  { id: 'field_medic', name: 'Field Medic', how: 'Use 25 medkits', stat: 'heals', need: 25, reward: 300, mode: 'Any mode', badge: '🩹' },
  // story
  { id: 'ch_1', name: 'Out of the Quiet', how: 'Finish Chapter 1', stat: 'chapters', need: 1, reward: 150, mode: 'Story', badge: '📖' },
  { id: 'ch_5', name: 'Riverside Runner', how: 'Finish Chapter 5', stat: 'chapters', need: 5, reward: 400, mode: 'Story', badge: '🏃' },
  { id: 'ch_12', name: 'Halfway Home', how: 'Finish Chapter 12', stat: 'chapters', need: 12, reward: 800, mode: 'Story', badge: '🧭' },
  { id: 'ch_24', name: 'The Good Kind', how: 'Finish the whole story (Chapter 24)', stat: 'chapters', need: 24, reward: 2000, mode: 'Story', badge: '⭐' },
  // survival
  { id: 'wave_10', name: 'Holding the Line', how: 'Reach wave 10 in Survival', stat: 'wave', need: 10, reward: 400, mode: 'Survival', badge: '🛡️' },
  { id: 'wave_25', name: 'Last One Standing', how: 'Reach wave 25 in Survival', stat: 'wave', need: 25, reward: 1200, mode: 'Survival', badge: '🔥' },
  // Quiet Falls (multiplayer town)
  { id: 'horde_1', name: 'Horde Survivor', how: 'Survive a horde night', stat: 'hordes', need: 1, reward: 400, mode: 'Quiet Falls', badge: '🌕' },
  { id: 'horde_5', name: 'Horde Breaker', how: 'Survive 5 horde nights', stat: 'hordes', need: 5, reward: 1000, mode: 'Quiet Falls', badge: '🌑' },
  { id: 'raid_5', name: 'Raid Leader', how: 'Help defeat 5 bosses', stat: 'bosses', need: 5, reward: 1000, mode: 'Quiet Falls', badge: '⚔️' },
  { id: 'bounty_10', name: 'Board Regular', how: 'Finish 10 bounty-board missions', stat: 'bountyJobs', need: 10, reward: 600, mode: 'Quiet Falls', badge: '📌' },
  { id: 'fortified', name: 'Fortified', how: 'Build your first base wall or gate', stat: 'baseBuilt', need: 1, reward: 300, mode: 'Quiet Falls', badge: '🧱' },
  { id: 'fair_trade', name: 'Fair Trade', how: 'Complete a trade with another player', stat: 'trades', need: 1, reward: 250, mode: 'Quiet Falls online', badge: '🤝' },
  { id: 'crew_up', name: 'Crew Up', how: 'Join or create a crew', stat: 'crew', need: 1, reward: 250, mode: 'Quiet Falls online', badge: '🏴' },
  { id: 'race_1', name: 'First Across the Line', how: 'Win your first street race', stat: 'raceWins', need: 1, reward: 400, mode: 'Quiet Falls', badge: '🏁' },
  { id: 'race_10', name: 'Street King', how: 'Win 10 street races', stat: 'raceWins', need: 10, reward: 1200, mode: 'Quiet Falls', badge: '🏎️' },
  { id: 'angler', name: 'Angler', how: 'Catch 25 fish', stat: 'fish', need: 25, reward: 400, mode: 'Quiet Falls', badge: '🎣' },
  { id: 'camp_cook', name: 'Camp Cook', how: 'Cook 10 meals', stat: 'meals', need: 10, reward: 300, mode: 'Quiet Falls', badge: '🍳' },
  { id: 'safecracker', name: 'Safecracker', how: 'Crack open a vault', stat: 'vaults', need: 1, reward: 300, mode: 'Quiet Falls', badge: '🔐' },
  // Prop Hunt
  { id: 'ph_rookie', name: 'Prop Rookie', how: 'Play a round of Prop Hunt', stat: 'phRounds', need: 1, reward: 150, mode: 'Prop Hunt', badge: '🎨' },
  { id: 'ph_win_10', name: 'Prop Hunt Pro', how: 'Win 10 Prop Hunt rounds', stat: 'phWins', need: 10, reward: 800, mode: 'Prop Hunt', badge: '🥇' },
  { id: 'ph_win_50', name: 'Prop Hunt Legend', how: 'Win 50 Prop Hunt rounds', stat: 'phWins', need: 50, reward: 2000, mode: 'Prop Hunt', badge: '👑' },
  { id: 'ph_catch_25', name: 'Sharp Eyes', how: 'Catch 25 hiders as a hunter', stat: 'phCatches', need: 25, reward: 600, mode: 'Prop Hunt', badge: '👀' },
  { id: 'ph_hide_10', name: 'Master of Disguise', how: 'Survive 10 rounds as a hider', stat: 'phSurvived', need: 10, reward: 600, mode: 'Prop Hunt', badge: '🪑' },
  // daily login + season pass
  { id: 'week_warrior', name: 'Week Warrior', how: 'Reach a 7-day login streak', stat: 'loginStreak', need: 7, reward: 500, mode: 'Daily login', badge: '📅' },
  { id: 'regular', name: 'Regular', how: 'Claim 30 daily login rewards', stat: 'loginDays', need: 30, reward: 800, mode: 'Daily login', badge: '🗓️' },
  { id: 'pass_10', name: 'Season Climber', how: 'Reach Season Pass Tier 10', stat: 'spassTier', need: 10, reward: 400, mode: 'Season Pass', badge: '🎟️' },
  { id: 'pass_30', name: 'Season Champion', how: 'Reach Season Pass Tier 30', stat: 'spassTier', need: 30, reward: 1500, mode: 'Season Pass', badge: '💎' },
];
/** Badge icons for the 12 original trophies (ui/achCore.js), so every trophy has a badge on the profile page. */
export const BASE_BADGES = { first_blood: '🩸', sharpshooter: '🔫', zombie_slayer: '🧟', crowd_control: '💥', night_owl: '🦉', scavenger: '🎒', working_hands: '🔧', home_farm: '🚜', supply_runner: '📦', team_medic: '⛑️', bounty_hunter: '💰', boss_slayer: '🐉' };
/** Stats that are "highest reached" (set with { max }) rather than added up. */
export const MAX_STATS = ['chapters', 'wave', 'loginStreak', 'loginDays', 'spassTier'];
