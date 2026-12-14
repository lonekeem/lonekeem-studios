// Pet companions. Free pets are always owned. The rest are bought with in-game cash only.
// bark + fetch belong to the German shepherd. Every other pet is cosmetic.

export const PETS = [
  { id: 'pt_dog', mesh: 'dog', name: 'German Shepherd', defName: 'Rex', price: 0, blurb: 'Barks when a zombie gets close and fetches small loot.', bark: true, fetch: true, pitch: 1, sc: 1, sw: ['#c4843c', '#1c1612'], emoji: '🐕' },
  { id: 'pt_cat', mesh: 'cat', name: 'Cat', defName: 'Miso', price: 0, blurb: 'Quiet company. Tail up, always nearby.', pitch: 1.4, sc: 0.72, sw: ['#e0a15a', '#f2d7b0'], emoji: '🐈' },
  { id: 'pt_crow', mesh: 'crow', name: 'Crow', defName: 'Ink', price: 200, blurb: 'Sits on your shoulder. Flies beside you when you run.', pitch: 1.8, sc: 0.55, sw: ['#1c1e22', '#e2a020'], emoji: '🐦‍⬛' },
  { id: 'pt_raccoon', mesh: 'raccoon', name: 'Raccoon', defName: 'Bandit', price: 450, blurb: 'Masked bandit with a ringed tail.', pitch: 1.25, sc: 0.78, sw: ['#6e655c', '#1a1a1a'], emoji: '🦝' },
  { id: 'pt_pig', mesh: 'pig', name: 'Pig', defName: 'Penny', price: 650, blurb: 'Short legs, big snout, happy to trot along.', pitch: 0.75, sc: 0.9, sw: ['#f0a0a8', '#e07080'], emoji: '🐷' },
  { id: 'pt_husky', mesh: 'husky', name: 'Husky', defName: 'Koda', price: 800, blurb: 'Blue eyes and a curled tail. Just here for the walk.', pitch: 1.08, sc: 0.98, sw: ['#8b93a0', '#f4f1ea'], emoji: '🐺' },
];

const BY = Object.fromEntries(PETS.map(p => [p.id, p]));
export const petById = id => (id && Object.prototype.hasOwnProperty.call(BY, id) ? BY[id] : null);
export const isFree = p => !p || !(p.price > 0);
