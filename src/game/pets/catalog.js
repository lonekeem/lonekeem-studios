// Pet companions. Free pets are always owned. The rest are bought with in-game cash only.
// bark + fetch belong to the German shepherd. Every other pet is cosmetic.

const LIST = [
  { id: 'pt_dog', mesh: 'dog', name: 'German Shepherd', defName: 'Rex', price: 0, blurb: 'Barks when a zombie gets close and fetches small loot.', bark: true, fetch: true, pitch: 1, sc: 1, sw: ['#c4843c', '#1c1612'], emoji: '🐕' },
  { id: 'pt_cat', mesh: 'cat', name: 'Cat', defName: 'Miso', price: 0, blurb: 'Quiet company. Tail up, always nearby.', pitch: 1.4, sc: 0.72, sw: ['#e0a15a', '#f2d7b0'], emoji: '🐈' },
  { id: 'pt_crow', mesh: 'crow', name: 'Crow', defName: 'Ink', price: 200, blurb: 'Sits on your shoulder. Flies beside you when you run.', bird: true, pitch: 1.8, sc: 0.55, sw: ['#1c1e22', '#e2a020'], emoji: '🐦‍⬛' },
  { id: 'pt_raccoon', mesh: 'raccoon', name: 'Raccoon', defName: 'Bandit', price: 450, blurb: 'Masked bandit with a ringed tail.', pitch: 1.25, sc: 0.78, sw: ['#6e655c', '#1a1a1a'], emoji: '🦝' },
  { id: 'pt_pig', mesh: 'pig', name: 'Pig', defName: 'Penny', price: 650, blurb: 'Short legs, big snout, happy to trot along.', pitch: 0.75, sc: 0.9, sw: ['#f0a0a8', '#e07080'], emoji: '🐷' },
  { id: 'pt_husky', mesh: 'husky', name: 'Husky', defName: 'Koda', price: 800, blurb: 'Blue eyes and a curled tail. Just here for the walk.', pitch: 1.08, sc: 0.98, sw: ['#8b93a0', '#f4f1ea'], emoji: '🐺' },
  { id: 'pt_bunny', mesh: 'bunny', name: 'Bunny', defName: 'Biscuit', price: 250, blurb: 'Soft ears and a fluffy tail. Hops along beside you.', pitch: 1.7, sc: 0.7, sw: ['#f2eee6', '#f4b6b8'], emoji: '🐰' },
  { id: 'pt_turtle', mesh: 'turtle', name: 'Turtle', defName: 'Shelly', price: 350, blurb: 'Slow and steady with a little green shell.', spd: 0.72, pitch: 1.5, sc: 0.6, sw: ['#4c8a3c', '#8cb55a'], emoji: '🐢' },
  { id: 'pt_parrot', mesh: 'parrot', name: 'Parrot', defName: 'Mango', price: 500, blurb: 'Bright feathers. Rides your shoulder and flies when you run.', bird: true, pitch: 1.9, sc: 0.6, sw: ['#d8262a', '#2f6fd8'], emoji: '🦜' },
  { id: 'pt_fox', mesh: 'fox', name: 'Fox', defName: 'Ember', price: 600, blurb: 'Quick and clever with a big white-tipped tail.', pitch: 1.3, sc: 0.8, sw: ['#e0732a', '#f7eddc'], emoji: '🦊' },
  { id: 'pt_goat', mesh: 'goat', name: 'Goat', defName: 'Billy', price: 700, blurb: 'Curly horns, a little beard and lots of attitude.', pitch: 0.95, sc: 0.9, sw: ['#e9e3d6', '#8d7a62'], emoji: '🐐' },
  { id: 'pt_panda', mesh: 'panda', name: 'Panda', defName: 'Bamboo', price: 1000, blurb: 'Round, fluffy and very good at doing nothing.', pitch: 0.85, sc: 0.85, sw: ['#f4f3ef', '#1c1c1f'], emoji: '🐼' },
];
// Cheapest first in the shop (free pets stay on top; stable for equal prices).
export const PETS = LIST.map((p, i) => [p, i]).sort((a, b) => (a[0].price - b[0].price) || (a[1] - b[1])).map(x => x[0]);

const BY = Object.fromEntries(PETS.map(p => [p.id, p]));
export const petById = id => (id && Object.prototype.hasOwnProperty.call(BY, id) ? BY[id] : null);
export const isFree = p => !p || !(p.price > 0);
