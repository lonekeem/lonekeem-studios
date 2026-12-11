// Shared outdoor benches, picnic tables and porch chairs. Visuals merge into the town Builder;
// sit spots go through rest.js so the yellow hand and multiplayer occupy the same seats.
import { addSeat } from './rest.js';

export function bench(W, x, z, ry, id) {
  const { B, col } = W; const cs = Math.cos(ry), sn = Math.sin(ry);
  const box = (lx, ly0, ly1, lz, w, d, mat, c) => {
    const wx = x + lx * cs + lz * sn, wz = z - lx * sn + lz * cs;
    B.bounds(mat, wx - w / 2, wx + w / 2, ly0, ly1, wz - d / 2, wz + d / 2, c, 1);
  };
  box(0, .42, .52, 0, 1.6, .42, 'plank', '#7a6248');
  box(-.7, 0, .72, 0, .12, .42, 'plank', '#6a543c');
  box(.7, 0, .72, 0, .12, .42, 'plank', '#6a543c');
  box(0, .62, 1.02, -.16, 1.6, .1, 'plank', '#7a6248');
  const ex = .9 * Math.abs(cs) + .4 * Math.abs(sn), ez = .9 * Math.abs(sn) + .4 * Math.abs(cs);
  col.add(x - ex, x + ex, z - ez, z + ez, 'prop', true, .52); /* AQG-146: stand on it */
  addSeat(W, { id: id || ('bench:' + x.toFixed(1) + ',' + z.toFixed(1)), kind: 'bench', x, z, ry, slots: 2, slotGap: .55, back: -.04, sitY: 0, hipY: .54, reach: 1.5 });
}

// Picnic table with a bench on each long side (friends sit across from each other).
export function picnicTable(W, x, z, ry, id) {
  const { B, col } = W; const cs = Math.cos(ry), sn = Math.sin(ry);
  const box = (lx, ly0, ly1, lz, w, d, mat, c) => {
    const wx = x + lx * cs + lz * sn, wz = z - lx * sn + lz * cs;
    B.bounds(mat, wx - w / 2, wx + w / 2, ly0, ly1, wz - d / 2, wz + d / 2, c, 1);
  };
  for (const [lx, lz] of [[-.7, -.28], [.7, -.28], [-.7, .28], [.7, .28]]) box(lx, 0, .72, lz, .08, .08, 'plank', '#5a4632');
  box(0, .72, .8, 0, 1.7, .74, 'plank', '#8a6a48');
  box(0, .42, .50, .88, 1.6, .32, 'plank', '#7a6248');
  box(0, .42, .50, -.88, 1.6, .32, 'plank', '#7a6248');
  for (const s of [-1, 1]) for (const lx of [-.65, .65]) box(lx, 0, .42, s * .88, .08, .28, 'plank', '#5a4632');
  const ex = .95 * Math.abs(cs) + 1.15 * Math.abs(sn), ez = .95 * Math.abs(sn) + 1.15 * Math.abs(cs);
  col.add(x - ex, x + ex, z - ez, z + ez, 'prop', true, .8); /* AQG-146: stand on it */
  const base = id || ('picnic:' + x.toFixed(1) + ',' + z.toFixed(1));
  const side = (lz, sry, tag) => {
    const wx = x + lz * sn, wz = z + lz * cs;
    addSeat(W, { id: base + ':' + tag, kind: 'bench', x: wx, z: wz, ry: sry, slots: 2, slotGap: .55, back: 0, sitY: 0, hipY: .52, reach: 1.45 });
  };
  side(.88, ry + Math.PI, 'n');
  side(-.88, ry, 's');
}

export function porchChair(W, x, z, ry, id) {
  const { B, col } = W; const cs = Math.cos(ry), sn = Math.sin(ry);
  const box = (lx, ly0, ly1, lz, w, d, mat, c) => {
    const wx = x + lx * cs + lz * sn, wz = z - lx * sn + lz * cs;
    B.bounds(mat, wx - w / 2, wx + w / 2, ly0, ly1, wz - d / 2, wz + d / 2, c, 1);
  };
  box(0, .42, .48, 0, .46, .42, 'plank', '#6a543c');
  for (const [a, b] of [[-.18, -.16], [.18, -.16], [-.18, .16], [.18, .16]]) box(a, 0, .42, b, .05, .05, 'plank', '#5a4632');
  box(0, .48, .95, -.18, .46, .06, 'plank', '#6a543c');
  const ex = .3 * Math.abs(cs) + .3 * Math.abs(sn), ez = .3 * Math.abs(sn) + .3 * Math.abs(cs);
  col.add(x - ex, x + ex, z - ez, z + ez, 'prop', true, .5); /* AQG-146: stand on it */
  addSeat(W, { id: id || ('porch:' + x.toFixed(2) + ',' + z.toFixed(2)), kind: 'chair', x, z, ry, slots: 1, back: -.08, sitY: 0, hipY: .50, reach: 1.35 });
}

