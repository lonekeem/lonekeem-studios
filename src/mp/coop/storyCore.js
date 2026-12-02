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

/** The story-mission marker for the minimap and the full map: a blue disc with a white speech bubble and "!".
 *  state: 'open' (blue) | 'busy' (grey, someone is running a mission) ; done adds a green check badge. Always drawn upright by the caller. */
export function drawStoryIcon(g, x, y, s, state = 'open', done = false) {
  g.save(); g.translate(x, y);
  g.fillStyle = state === 'busy' ? '#8794a6' : '#2f8cff'; g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1.2, s * .22);
  g.beginPath(); g.arc(0, 0, s, 0, Math.PI * 2); g.fill(); g.stroke();
  // speech bubble
  g.fillStyle = '#ffffff'; const bw = s * 1.15, bh = s * .82, bx = -bw / 2, by = -s * .52, r = s * .24;
  g.beginPath(); g.moveTo(bx + r, by); g.lineTo(bx + bw - r, by); g.quadraticCurveTo(bx + bw, by, bx + bw, by + r); g.lineTo(bx + bw, by + bh - r); g.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
  g.lineTo(s * .12, by + bh); g.lineTo(-s * .2, by + bh + s * .3); g.lineTo(-s * .08, by + bh); g.lineTo(bx + r, by + bh); g.quadraticCurveTo(bx, by + bh, bx, by + bh - r); g.lineTo(bx, by + r); g.quadraticCurveTo(bx, by, bx + r, by); g.closePath(); g.fill();
  g.fillStyle = state === 'busy' ? '#6b7788' : '#2f8cff'; g.fillRect(-s * .07, by + s * .14, s * .14, s * .32); g.beginPath(); g.arc(0, by + s * .62, s * .09, 0, Math.PI * 2); g.fill();
  if (done) { const k = s * .5, cx = s * .78, cy = s * .78; g.fillStyle = '#34c759'; g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1, s * .16); g.beginPath(); g.arc(cx, cy, k, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1.2, s * .2); g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(cx - k * .5, cy + k * .02); g.lineTo(cx - k * .1, cy + k * .42); g.lineTo(cx + k * .52, cy - k * .36); g.stroke(); }
  g.restore();
}
