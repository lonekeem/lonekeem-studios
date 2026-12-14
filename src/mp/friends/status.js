// FRIENDS-PARTY: one line of status for a friend. "In Prop Hunt", "In Town", "In Cabin Check", "Online", "Offline".
// Mission names load on demand so the title screen does not pull the co-op list until a Friends screen opens.

const NAMES = new Map();
let warming = null;

export function warmNames() {
  if (NAMES.size) return Promise.resolve(NAMES);
  if (warming) return warming;
  warming = import('../coop/missions.js').then(m => {
    for (const x of (m && m.MISSIONS) || []) if (x && x.id && x.name) NAMES.set(x.id, x.name);
    return NAMES;
  }).catch(() => NAMES);
  return warming;
}

export function modeOf(room, mission) {
  const r = String(room || '');
  if (/^w-ph/i.test(r)) return 'prophunt';
  if (mission) {
    const id = String(mission).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
    return id || 'town';
  }
  if (r) return 'town';
  return null;
}

/** Short label. Pass { room, mission, mode, online }. */
export function statusText(f) {
  if (!f) return 'Offline';
  const room = f.room || '';
  const mode = f.mode || (room ? modeOf(room, f.mission) : null);
  if (room || mode === 'prophunt') {
    if (mode === 'prophunt' || /^w-ph/i.test(room)) return 'In Prop Hunt';
    const named = (f.mission && NAMES.get(f.mission)) || (mode && mode !== 'town' && NAMES.get(mode));
    if (named) return 'In ' + named;
    const code = /^code-(\d{4})$/.exec(room);
    if (code) return 'In a friend room · ' + code[1];
    if (f.mission || (mode && mode !== 'town' && mode !== 'prophunt')) return 'In a match';
    if (room) return 'In Town';
  }
  if (f.online) return 'Online';
  return 'Offline';
}

export const PARTY_MAX = 6;

export function inGame(f) {
  return !!(f && (f.room || f.mode === 'prophunt'));
}
