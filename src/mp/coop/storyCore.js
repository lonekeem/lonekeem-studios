// AQG-97 story missions in free roam: pure helpers (no imports, used by the cloud save merge and the town).
// Completed story missions are saved per profile: { v:1, done:{ missionId: finishedAtMs }, at } in localStorage and the cloud profile save.
export const STORY_KEY = 'atq.story.done.v1';
const ok = x => x && typeof x === 'object' && x.done && typeof x.done === 'object';
export function readDone() { try { const d = JSON.parse(localStorage.getItem(STORY_KEY) || 'null'); return ok(d) ? d : { v: 1, done: {}, at: 0 }; } catch (e) { return { v: 1, done: {}, at: 0 }; } }
export function markDone(id) { const d = readDone(); d.done[id] = Date.now(); d.at = Date.now(); try { localStorage.setItem(STORY_KEY, JSON.stringify(d)); } catch (e) { /* private mode */ } return d; }
/** this device + cloud: a finished mission stays finished on every device (union, newest stamp per mission) */
export function mergeDone(a, b) {
  if (!ok(a)) return ok(b) ? b : null; if (!ok(b)) return a;
  const done = Object.assign({}, a.done); for (const k in b.done) done[k] = Math.max(+done[k] || 0, +b.done[k] || 0);
  return { v: 1, done, at: Math.max(+a.at || 0, +b.at || 0) };
}
