// v1.9.163 (AQG-83): ONE list of the roads that really exist in Quiet Falls (town grid clipped to where it is built,
// wild / ring / island roads, bridges), a road graph with real intersections and T-junctions, and a car-GPS route
// (Dijkstra, snapped onto the nearest road, straight legs off-road). The minimap, the full map and the GPS all use it,
// so the map can never draw a road the world does not have. Written for Lone Keem Studios.
import { CFG, TOWN, ROAD_HALF } from './map.js';
import { BRIDGES } from './islands.js';

const R = ROAD_HALF;
// Town asphalt: east-west strips run x = +-(TOWN.x + 30), north-south strips z = +-(TOWN.z + 30) (see buildTown).
export const TOWN_MX = TOWN.x + 30, TOWN_MZ = TOWN.z + 30;
export const RIVER_BRIDGE = { id: 'cedar-bridge', label: 'Cedar Bridge', x0: 250, x1: 310, z0: 24 - R, z1: 24 + R, axis: 'x' };
// Roads the wild zones paint (wilds.js addRoad); recorded at load so the map / GPS know them before a zone streams in.
export const WILD_STATIC = [
  { x0: TOWN.x - 4, x1: 250, z0: 24 - R, z1: 24 + R },
  { x0: 310, x1: 380, z0: 24 - R, z1: 24 + R },
  { x0: -R, x1: R, z0: TOWN.z - 4, z1: 250 },
  { x0: -R, x1: R, z0: 250, z1: 310, dirt: true },
  { x0: -380, x1: -TOWN.x + 4, z0: 24 - R, z1: 24 + R, dirt: true },
  { x0: -310, x1: -250, z0: 6, z1: 14, dirt: true },
  { x0: -R, x1: R, z0: -250, z1: -TOWN.z + 4 },
  { x0: -R, x1: R, z0: -330, z1: -250, dirt: true },
];

export function townRoads() {
  const out = [];
  for (const z of CFG.ZR) out.push({ x0: -TOWN_MX, x1: TOWN_MX, z0: z - R, z1: z + R, town: true });
  for (const x of CFG.XR) out.push({ x0: x - R, x1: x + R, z0: -TOWN_MZ, z1: TOWN_MZ, town: true });
  return out;
}

const keyOf = r => [r.x0, r.x1, r.z0, r.z1].map(v => Math.round(v * 2)).join(',');
/** every road rect that exists: { x0, x1, z0, z1, dirt?, town?, bridge? } */
export function allRoads(W) {
  const seen = new Set(), out = [];
  const add = (r, extra) => { const k = keyOf(r); if (seen.has(k)) return; seen.add(k); out.push(Object.assign({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, dirt: !!r.dirt }, extra || {})); };
  for (const r of townRoads()) add(r, { town: true });
  for (const r of WILD_STATIC) add(r);
  for (const r of ((W && W.wildRoads) || [])) add(r);
  for (const b of [RIVER_BRIDGE, ...BRIDGES]) add(b, { bridge: true });
  return out;
}

// ---------- graph ----------
function centerline(r) {
  const ew = (r.x1 - r.x0) >= (r.z1 - r.z0);
  return ew ? { ew, c: (r.z0 + r.z1) / 2, a: r.x0, b: r.x1, hw: (r.z1 - r.z0) / 2 } : { ew, c: (r.x0 + r.x1) / 2, a: r.z0, b: r.z1, hw: (r.x1 - r.x0) / 2 };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function buildRoadGraph(roads) {
  const nodes = [];
  const node = (x, z) => { for (let i = 0; i < nodes.length; i++) if (Math.abs(nodes[i].x - x) < 2.6 && Math.abs(nodes[i].z - z) < 2.6) return i; nodes.push({ x, z, e: [] }); return nodes.length - 1; };
  const L = roads.map(centerline);
  const pts = L.map(l => [l.a, l.b]); // positions along each line
  const extra = []; // connector edges [i, j] between node ids added later
  const xy = (l, t) => (l.ew ? [t, l.c] : [l.c, t]);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const A = L[i], B = L[j];
    if (A.ew !== B.ew) {
      const H = A.ew ? A : B, V = A.ew ? B : A, hi = A.ew ? i : j, vi = A.ew ? j : i;
      const tolH = V.hw + 4, tolV = H.hw + 40; // a road that dead-ends within ~40 m of a cross road joins it (GPS connector)
      if (V.c < H.a - tolH || V.c > H.b + tolH || H.c < V.a - tolV || H.c > V.b + tolV) continue;
      const th = clamp(V.c, H.a, H.b), tv = clamp(H.c, V.a, V.b);
      pts[hi].push(th); pts[vi].push(tv);
      const [hx, hz] = xy(H, th), [vx, vz] = xy(V, tv);
      if (Math.hypot(hx - vx, hz - vz) > 2.6) extra.push([[hx, hz], [vx, vz]]);
    } else {
      if (Math.abs(A.c - B.c) > Math.max(A.hw, B.hw) + 1) continue;
      if (B.a > A.b + 4 || A.a > B.b + 4) continue;
      // collinear pieces that touch / overlap: share the end points
      for (const t of [B.a, B.b]) if (t >= A.a - 4 && t <= A.b + 4) pts[i].push(clamp(t, A.a, A.b));
      for (const t of [A.a, A.b]) if (t >= B.a - 4 && t <= B.b + 4) pts[j].push(clamp(t, B.a, B.b));
      const ga = A.b < B.a ? [A.b, B.a] : B.b < A.a ? [B.b, A.a] : null;
      if (ga) extra.push([xy(A, ga[0]), xy(B, ga[1])]);
    }
  }
  const edges = [];
  const link = (a, b) => { if (a === b) return; const A = nodes[a], B = nodes[b]; const d = Math.hypot(A.x - B.x, A.z - B.z); if (A.e.some(([k]) => k === b)) return; A.e.push([b, d]); B.e.push([a, d]); edges.push([a, b]); };
  for (let i = 0; i < L.length; i++) {
    const l = L[i]; const ts = [...new Set(pts[i].map(t => Math.round(t * 10) / 10))].sort((p, q) => p - q);
    let prev = -1;
    for (const t of ts) { const [x, z] = xy(l, t); const n = node(x, z); if (prev >= 0) link(prev, n); prev = n; }
  }
  for (const [[ax, az], [bx, bz]] of extra) link(node(ax, az), node(bx, bz));
  // short spurs that only come near another road (cabin pads, dirt spurs): join them to the closest node of the rest
  for (let pass = 0; pass < 4; pass++) {
    const comp = new Int32Array(nodes.length).fill(-1); let cc = 0;
    for (let i = 0; i < nodes.length; i++) { if (comp[i] >= 0) continue; const st = [i]; comp[i] = cc; while (st.length) { const u = st.pop(); for (const [v] of nodes[u].e) if (comp[v] < 0) { comp[v] = cc; st.push(v); } } cc++; }
    if (cc < 2) break;
    let joined = false;
    for (let c = 0; c < cc; c++) {
      let best = null, bd = 45;
      for (let i = 0; i < nodes.length; i++) { if (comp[i] !== c) continue; for (let j = 0; j < nodes.length; j++) { if (comp[j] === c) continue; const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z); if (d < bd) { bd = d; best = [i, j]; } } }
      if (best) { link(best[0], best[1]); joined = true; }
    }
    if (!joined) break;
  }
  return { nodes, edges };
}

function snap(G, p) {
  let best = null, bd = 1e15;
  for (const [a, b] of G.edges) {
    const A = G.nodes[a], B = G.nodes[b]; const dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz || 1;
    const t = clamp(((p.x - A.x) * dx + (p.z - A.z) * dz) / L2, 0, 1); const x = A.x + dx * t, z = A.z + dz * t, d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) { bd = d; best = { a, b, x, z, d }; }
  }
  return best;
}

/** route from {x,z} to {x,z}: { pts: [{x,z}], len, onRoad } (straight line if there is no graph) */
export function routeOnRoads(G, from, to) {
  const straight = () => ({ pts: [{ x: from.x, z: from.z }, { x: to.x, z: to.z }], len: Math.hypot(to.x - from.x, to.z - from.z), onRoad: false });
  if (!G || !G.edges.length) return straight();
  const s = snap(G, from), e = snap(G, to); if (!s || !e) return straight();
  const direct = Math.hypot(to.x - from.x, to.z - from.z);
  if (s.d + e.d > direct * 1.15 && direct < 160) return straight(); // both ends far from any road and close together
  const N = G.nodes.length, S = N, E = N + 1;
  const same = (s.a === e.a && s.b === e.b) || (s.a === e.b && s.b === e.a);
  const nd = i => G.nodes[i];
  const adj = (i) => {
    if (i === S) { const L = [[s.a, Math.hypot(nd(s.a).x - s.x, nd(s.a).z - s.z)], [s.b, Math.hypot(nd(s.b).x - s.x, nd(s.b).z - s.z)]]; if (same) L.push([E, Math.hypot(e.x - s.x, e.z - s.z)]); return L; }
    if (i === E) return [];
    const L = nd(i).e.slice(); if (i === e.a || i === e.b) L.push([E, Math.hypot(nd(i).x - e.x, nd(i).z - e.z)]); return L;
  };
  const dist = new Float64Array(N + 2).fill(Infinity), prev = new Int32Array(N + 2).fill(-1); dist[S] = 0;
  const heap = [[0, S]];
  const push = (d, i) => { heap.push([d, i]); for (let k = heap.length - 1; k > 0;) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const r = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return r; };
  while (heap.length) { const [d, i] = pop(); if (d !== dist[i]) continue; if (i === E) break; for (const [j, w] of adj(i)) { const q = d + w; if (q < dist[j]) { dist[j] = q; prev[j] = i; push(q, j); } } }
  if (!isFinite(dist[E])) return straight();
  const raw = []; for (let u = E; u !== -1; u = prev[u]) raw.push(u === E ? { x: e.x, z: e.z } : u === S ? { x: s.x, z: s.z } : { x: nd(u).x, z: nd(u).z });
  raw.reverse();
  const pts = [];
  if (s.d > 2) pts.push({ x: from.x, z: from.z });
  for (const p of raw) { const q = pts[pts.length - 1]; if (!q || Math.hypot(q.x - p.x, q.z - p.z) > .5) pts.push(p); }
  if (e.d > 2) pts.push({ x: to.x, z: to.z });
  // drop collinear middle points
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) { const a = out[out.length - 1], b = pts[i], c = pts[i + 1]; const cr = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x); if (Math.abs(cr) > 1e-3 * (Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) + 1)) out.push(b); }
  if (pts.length > 1) out.push(pts[pts.length - 1]);
  let len = 0; for (let i = 1; i < out.length; i++) len += Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z);
  return { pts: out, len, onRoad: true, offStart: s.d, offEnd: e.d };
}

/** corners where the heading changes > ~28 deg. yaw = atan2(dx, dz); a positive change turns toward +x, the driver's LEFT */
export function maneuvers(pts) {
  const out = []; let acc = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1]; acc += Math.hypot(b.x - a.x, b.z - a.z);
    let d = Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z); d = Math.atan2(Math.sin(d), Math.cos(d));
    const lin = Math.hypot(b.x - a.x, b.z - a.z), lout = Math.hypot(c.x - b.x, c.z - b.z);
    // ignore the tiny hop from where you stand onto the road, and the last few steps off the road to the pin
    if ((i === 1 && lin < 14) || (i === pts.length - 2 && lout < 14)) continue;
    if (Math.abs(d) > .5) out.push({ i, at: acc, dir: d > 0 ? 'left' : 'right' });
  }
  return out;
}
export function cumOf(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); return c; }
