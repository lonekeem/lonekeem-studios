// Co-op missions for the online town (Quiet Falls map). Pure data: no three.js, so the lobby can list them without loading the game.
// Stage kinds (run by coop.js, host-authoritative):
//   goto   {p:[x,z], r, all?}         a player (or every standing player when all) reaches the spot
//   collect{items:[[x,z],...]}        walk over every supply crate
//   use    {p, r, dur, label}         someone holds the action button there for dur seconds
//   hold   {p, r, dur, waves}         keep at least one standing player inside the zone for dur seconds
//   kills  {p, r, need, waves, seed}  kill `need` zombies inside the zone (zombies spawn there)
//   escort {to, r}                    bring the survivor to the spot alive
// Optional mission fields: diff, night (day-night phase, 0 = midnight), weather, survivor (escort name).
// Map: spawn street (-6,21.5), evac (-6,24). Wilds (v1.9.126): Hunter Cabins (~-280,10), Cedar River bridge (280,24),
// Pine Ridge trailhead (0,248) / lookout (0,300), South Woods cabins (-18,-280) (22,-305).
import { STORY_DIFF, STORY_MISSIONS } from './storyMissions.js';
export const EVAC = [-6, 24];
export const DIFFS = [
  STORY_DIFF,

  { id: 'easy', label: 'EASY' },
  { id: 'med', label: 'MEDIUM' },
  { id: 'hard', label: 'HARD' },
  { id: 'scary', label: 'SCARY' },
];
export const MISSIONS = [
  // ----- Easy -----
  { id: 'cabins', name: 'Cabin Check', icon: '🏕️', diff: 'easy', mins: '8–12', reward: 200, limit: 900,
    brief: 'The hunter cabins west of town went silent. Check the clearings, pry the locked cabin, then get everyone back to town.',
    stages: [
      { kind: 'goto', text: 'Reach the hunter cabins', pin: 'Cabins', p: [-230, 30], r: 10 },
      { kind: 'collect', text: 'Search the cabin clearings', items: [[-268, 30], [-298, 16], [-248, -2]] },
      { kind: 'goto', text: 'Get to the locked cabin', pin: 'Locked cabin', p: [-286, -20], r: 8 },
      { kind: 'use', text: 'Pry the cabin door', label: 'Pry the door', p: [-286, -20], r: 3.2, dur: 3 },
      { kind: 'kills', text: 'Clear the yard — they heard you', p: [-286, -20], r: 16, need: 8, start: 5, waves: { every: 12, n: 3 } },
      { kind: 'goto', text: 'Everyone back to the evac point', p: EVAC, r: 7, all: true, evac: true },
    ] },
  { id: 'supply', name: 'Supply Run', icon: '📦', diff: 'easy', mins: '5–8', reward: 150, limit: 600,
    brief: 'The camp is out of food. Grab the 6 supply crates around town, then everyone meets at the evac point.',
    stages: [
      { kind: 'collect', text: 'Collect the supply crates', items: [[-41, 4.4], [-14, 3.6], [46, -0.4], [30, -28.5], [-30, -28.5], [6, 30.5]] },
      { kind: 'goto', text: 'Everyone to the evac point', p: EVAC, r: 7, all: true, evac: true },
    ] },
  { id: 'clear', name: 'Clear the Store', icon: '🧹', diff: 'easy', mins: '4–7', reward: 175, limit: 600,
    brief: 'The store is crawling with the dead. Clear 16 of them out so the camp can use it.',
    stages: [
      { kind: 'goto', text: 'Get to the store', pin: 'Store', p: [0, -2], r: 12 },
      { kind: 'kills', text: 'Clear the store', p: [0, -8], r: 18, need: 16, start: 8, waves: { every: 10, n: 3 } },
    ] },
  // ----- Medium -----
  { id: 'bridge', name: 'Hold the Bridge', icon: '🌉', diff: 'med', mins: '10–14', reward: 350, limit: 960,
    brief: 'A stalled truck is stuck on the far side of the Cedar River bridge. Cross, search it, then hold the span so the camp can use the road.',
    stages: [
      { kind: 'goto', text: 'Reach the Cedar River bridge', pin: 'Bridge', p: [248, 30], r: 10 },
      { kind: 'goto', text: 'Cross to the far bank', pin: 'Far bank', p: [310, 24], r: 8 },
      { kind: 'use', text: 'Search the stalled truck', label: 'Search the truck', p: [310, 24], r: 3.4, dur: 3 },
      { kind: 'hold', text: 'Hold the far bank', pin: 'Far bank', p: [310, 24], r: 9, dur: 35, start: 5, waves: { every: 11, n: 4 } },
      { kind: 'goto', text: 'The far road is cut — recross the span', pin: 'Span', p: [280, 24], r: 8 },
      { kind: 'hold', text: 'Hold the bridge', pin: 'Bridge', p: [280, 24], r: 8, dur: 50, start: 5, waves: { every: 9, n: 5 } },
      { kind: 'goto', text: 'Everyone to the west approach', p: [248, 24], r: 8, all: true, evac: true },
    ] },
  { id: 'rescue', name: 'Rescue Marcus', icon: '🆘', diff: 'med', mins: '5–7', reward: 250, limit: 600,
    brief: 'Marcus is hiding by the shed on the east side. Free him, then keep him alive all the way back to the evac point.',
    survivor: 'Marcus',
    stages: [
      { kind: 'goto', text: 'Find Marcus by the east shed', pin: 'Marcus', p: [36.4, 6], r: 6 },
      { kind: 'use', text: 'Help Marcus up', label: 'Help Marcus up', p: [36.4, 6], r: 2.6, dur: 2.5, survivor: 'free' },
      { kind: 'escort', text: 'Escort Marcus to the evac point', to: EVAC, r: 6, waves: { every: 22, n: 3 } },
    ] },
  { id: 'hold', name: 'Hold the Store', icon: '🛡️', diff: 'med', mins: '4–6', reward: 200, limit: 600,
    brief: 'A rescue truck is coming for the store. Get there and hold the front lot until it arrives.',
    stages: [
      { kind: 'goto', text: 'Get to the store', pin: 'Store', p: [0, -1.5], r: 7 },
      { kind: 'hold', text: 'Hold the store lot', pin: 'Hold', p: [0, -1.5], r: 7.5, dur: 90, start: 4, waves: { every: 12, n: 4 } },
    ] },
  // ----- Hard -----
  { id: 'woods', name: 'South Woods Hunt', icon: '🌲', diff: 'hard', mins: '12–16', reward: 450, limit: 1080,
    brief: 'A hunter named Reed never came back from the South Woods. Sweep the caches, find him at the far cabin, and walk him out alive.',
    survivor: 'Reed',
    stages: [
      { kind: 'goto', text: 'Reach the South Woods road', pin: 'Woods', p: [8, -210], r: 10 },
      { kind: 'collect', text: 'Find the hunter caches', items: [[-14, -270], [18, -296], [-36, -245], [42, -255]] },
      { kind: 'goto', text: 'Check the first cabin', pin: 'Cabin', p: [-18, -268], r: 8 },
      { kind: 'use', text: 'Search the cabin', label: 'Search the cabin', p: [-18, -268], r: 3.2, dur: 3 },
      { kind: 'goto', text: 'The trail is cut — try the far cabin', pin: 'Far cabin', p: [22, -292], r: 8 },
      { kind: 'use', text: 'Help Reed up', label: 'Help Reed up', p: [22, -292], r: 3, dur: 2.8, survivor: 'free' },
      { kind: 'kills', text: 'Clear the clearing so Reed can move', p: [22, -292], r: 16, need: 12, start: 6, waves: { every: 10, n: 4 } },
      { kind: 'escort', text: 'Escort Reed back to the logging road', to: [8, -210], r: 8, waves: { every: 16, n: 4 } },
    ] },
  { id: 'radio', name: 'Radio Tower', icon: '📡', diff: 'hard', mins: '6–9', reward: 300, limit: 660,
    brief: 'Reach the old radio tower out past the east houses, switch it on and protect it while it calls for help.',
    stages: [
      { kind: 'goto', text: 'Reach the radio tower', pin: 'Tower', p: [70, -31], r: 8 },
      { kind: 'use', text: 'Switch the radio on', label: 'Switch radio on', p: [70, -31], r: 3.2, dur: 3 },
      { kind: 'hold', text: 'Protect the radio', pin: 'Radio', p: [70, -31], r: 10, dur: 60, start: 4, waves: { every: 10, n: 4 } },
    ] },
  // ----- Scary -----
  { id: 'ridge', name: 'Ridge After Dark', icon: '🌙', diff: 'scary', mins: '12–18', reward: 600, limit: 1080,
    night: 0, weather: 'fog',
    brief: 'Something is moving on Pine Ridge after dark. Light the fire at the trailhead, signal from the lookout, and get off the mountain when the trail home is no longer safe.',
    stages: [
      { kind: 'goto', text: 'Reach the Pine Ridge trailhead', pin: 'Trailhead', p: [0, 248], r: 10 },
      { kind: 'use', text: 'Light the fire ring', label: 'Light the fire', p: [0, 248], r: 5.5, dur: 3 },
      { kind: 'goto', text: 'Climb to the lookout', pin: 'Lookout', p: [0, 300], r: 9 },
      { kind: 'use', text: 'Fire a signal flare', label: 'Fire a flare', p: [0, 300], r: 3.4, dur: 3 },
      { kind: 'hold', text: 'The flare drew them — hold the lookout', pin: 'Lookout', p: [0, 300], r: 12, dur: 50, start: 6, waves: { every: 8, n: 5 } },
      { kind: 'goto', text: 'The trail is blocked. Cut east off the road', pin: 'Cut through', p: [48, 230], r: 9 },
      { kind: 'hold', text: 'Hold the cut-through until it is clear', pin: 'Cut-through', p: [48, 230], r: 10, dur: 30, start: 5, waves: { every: 9, n: 4 } },
      { kind: 'goto', text: 'Everyone off the ridge', p: [8, 220], r: 8, all: true, evac: true },
    ] },
    ...STORY_MISSIONS];
export const missionById = id => MISSIONS.find(m => m.id === id) || null;
export const NO_DOWN_BONUS = 50, FAIL_PAY = 25;
