// Full-screen Quiet Falls map: tap the minimap to open, tap a place or gas station to set a waypoint.
// Shows the whole country and islands, live player positions, and a road-following guide.
import { CFG, TOWN, BOUNDS, MAINLAND } from './map.js';
import { PLACES, ISLAND_LANDS, BRIDGES, inSea, onIslandLand, onMainland, onBridge } from './islands.js';
import { GAS_STATIONS } from './gas.js';
import * as THREE from 'three';
import { clampHudMarker } from '../../game/layout.js';

const $ = s => document.querySelector(s);

function injectCss() {
  if (document.getElementById('wm-css')) return;
  const s = document.createElement('style'); s.id = 'wm-css';
  s.textContent = `#worldmap{position:fixed;inset:0;z-index:200;display:none;flex-direction:column;background:#0b1210f5;color:#e8efe4;font:13px/1.3 system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none}
#worldmap.on{display:flex}
#worldmap .wmbar{display:flex;align-items:center;gap:8px;padding:8px 10px 6px;padding-left:max(10px,env(safe-area-inset-left));padding-right:max(10px,env(safe-area-inset-right));flex:0 0 auto}
#worldmap .wmbar h2{margin:0;font-size:15px;flex:1;text-shadow:0 1px 3px #000}
#worldmap .wmbar button{font:600 13px system-ui;color:#fff;background:#1c2029e6;border:1px solid #ffffff44;border-radius:10px;padding:8px 12px;min-height:40px;touch-action:manipulation}
#worldmap .wmbar button.clear{background:#5a1414e6}
#worldmap{overflow:hidden}
#worldmap canvas{flex:1;min-height:0;width:100%;height:auto;display:block;touch-action:none;cursor:crosshair}
#worldmap .wmleg{display:flex;flex-wrap:wrap;gap:10px 14px;padding:4px 12px 8px;padding-bottom:max(8px,env(safe-area-inset-bottom));font-size:11px;opacity:.92;pointer-events:none}
#worldmap .wmleg i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:-1px}
#worldmap .wmtip{position:absolute;left:50%;bottom:max(36px,env(safe-area-inset-bottom));transform:translateX(-50%);background:#000c;border:1px solid #fff4;border-radius:10px;padding:5px 12px;font-size:12px;pointer-events:none;max-width:80vw;text-align:center}
#wmchip{position:absolute;left:50%;top:52px;transform:translateX(-50%);background:#000c;border:1px solid #7fd49a66;border-radius:11px;padding:5px 12px;font:700 12px system-ui;color:#d9ffe6;text-shadow:0 1px 3px #000;pointer-events:none;z-index:9;display:none;white-space:nowrap;max-width:80vw;overflow:hidden;text-overflow:ellipsis}
body.mptown #mini, body:has(#mpt) #mini{cursor:pointer}
body.wmap #hud, body.wmap #touch, body.wmap #mini, body.wmap #hudr2, body.wmap #xhair, body.wmap #rld, body.wmap #hot{visibility:hidden!important}
`;
  document.head.appendChild(s);
}

function hit(a, b) { return a && b && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom); }

function worldOf(cv, ev, view) {
  const r = cv.getBoundingClientRect();
  const px = ((ev.clientX - r.left) / r.width) * cv.width;
  const py = ((ev.clientY - r.top) / r.height) * cv.height;
  const x = view.x0 + (px - view.pad) / view.s;
  const z = view.z1 - (py - view.pad) / view.s;
  return { x, z, px, py };
}

function layoutView(cv) {
  const scale = cv.width / Math.max(1, cv.getBoundingClientRect().width || cv.width);
  const pad = 28 * scale;
  const W = cv.width, H = cv.height;
  const sx = (W - pad * 2) / (BOUNDS.x * 2);
  const sz = (H - pad * 2) / (BOUNDS.z * 2);
  const s = Math.min(sx, sz);
  const x0 = -BOUNDS.x - ((W - pad * 2) / s - BOUNDS.x * 2) / 2;
  const z1 = BOUNDS.z + ((H - pad * 2) / s - BOUNDS.z * 2) / 2;
  return { s, pad, x0, z1, X: x => pad + (x - x0) * s, Z: z => pad + (z1 - z) * s };
}

function wr(g, X, Z, x0, z0, x1, z1) {
  const xa = X(x0), xb = X(x1), za = Z(z0), zb = Z(z1);
  g.fillRect(Math.min(xa, xb), Math.min(za, zb), Math.abs(xb - xa) || 1, Math.abs(zb - za) || 1);
}



function sampleRoads(W) {
  const pts = [];
  const push = (x, z) => { pts.push([x, z]); };
  const span = 28;
  for (const z of CFG.ZR) for (let x = -TOWN.x; x <= TOWN.x; x += span) push(x, z);
  for (const x of CFG.XR) for (let z = -TOWN.z; z <= TOWN.z; z += span) push(x, z);
  const extra = [...(((W && W.wildRoads) || [])), ...BRIDGES, { x0: 248, x1: 312, z0: 19, z1: 29 }];
  for (const rd of extra) {
    const ew = (rd.x1 - rd.x0) >= (rd.z1 - rd.z0);
    const len = ew ? (rd.x1 - rd.x0) : (rd.z1 - rd.z0);
    const n = Math.max(1, Math.ceil(len / span));
    if (ew) { const z = (rd.z0 + rd.z1) / 2; for (let i = 0; i <= n; i++) push(rd.x0 + (rd.x1 - rd.x0) * (i / n), z); }
    else { const x = (rd.x0 + rd.x1) / 2; for (let i = 0; i <= n; i++) push(x, rd.z0 + (rd.z1 - rd.z0) * (i / n)); }
  }
  return pts;
}

function nearestIdx(nodes, x, z) {
  let b = 0, bd = 1e15;
  for (let i = 0; i < nodes.length; i++) {
    const d = (nodes[i].x - x) * (nodes[i].x - x) + (nodes[i].z - z) * (nodes[i].z - z);
    if (d < bd) { bd = d; b = i; }
  }
  return b;
}

function buildGraph(W) {
  const raw = sampleRoads(W);
  const nodes = [];
  const cell = 10;
  const buckets = new Map();
  const key = (x, z) => Math.round(x / cell) + ',' + Math.round(z / cell);
  const mergeR = 8;
  for (const [x, z] of raw) {
    const k = key(x, z);
    let found = -1;
    for (const dk of [k, ...[-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => (Math.round(x / cell) + i) + ',' + (Math.round(z / cell) + j)))]) {
      const L = buckets.get(dk); if (!L) continue;
      for (const i of L) { const n = nodes[i]; if ((n.x - x) * (n.x - x) + (n.z - z) * (n.z - z) < mergeR * mergeR) { found = i; break; } }
      if (found >= 0) break;
    }
    if (found < 0) { const i = nodes.length; nodes.push({ x, z, e: [] }); (buckets.get(k) || buckets.set(k, []).get(k)).push(i); }
  }
  const linkR = 40;
  const r2 = linkR * linkR;
  const reach = Math.ceil(linkR / cell) + 1;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const i0 = Math.round(a.x / cell), j0 = Math.round(a.z / cell);
    for (let di = -reach; di <= reach; di++) for (let dj = -reach; dj <= reach; dj++) {
      const L = buckets.get((i0 + di) + ',' + (j0 + dj)); if (!L) continue;
      for (const j of L) {
        if (j <= i) continue;
        const b = nodes[j]; const d2 = (a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z);
        if (d2 < r2 && d2 > 1) { const d = Math.sqrt(d2); a.e.push([j, d]); b.e.push([i, d]); }
      }
    }
  }
  return nodes;
}

function routeTo(nodes, x0, z0, x1, z1) {
  if (!nodes || nodes.length < 2) return [[x0, z0], [x1, z1]];
  const s = nearestIdx(nodes, x0, z0), g = nearestIdx(nodes, x1, z1);
  const N = nodes.length, dist = new Float64Array(N).fill(1e15), prev = new Int32Array(N).fill(-1);
  dist[s] = 0;
  const heap = [[0, s]];
  const push = (d, i) => { heap.push([d, i]); for (let k = heap.length - 1; k > 0;) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; } };
  const pop = () => { const r = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let l = k * 2 + 1, s2 = k; if (l < heap.length && heap[l][0] < heap[s2][0]) s2 = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[s2][0]) s2 = l + 1; if (s2 === k) break; const t = heap[k]; heap[k] = heap[s2]; heap[s2] = t; k = s2; } } return r; };
  while (heap.length) {
    const [d, i] = pop(); if (d !== dist[i]) continue; if (i === g) break;
    const n = nodes[i];
    for (const [j, w] of n.e) { const nd = d + w; if (nd < dist[j]) { dist[j] = nd; prev[j] = i; push(nd, j); } }
  }
  if (prev[g] < 0 && s !== g) return [[x0, z0], [x1, z1]];
  const path = [];
  for (let i = g; i >= 0; i = prev[i]) path.push([nodes[i].x, nodes[i].z]);
  path.reverse();
  if (path.length && (Math.hypot(path[0][0] - x0, path[0][1] - z0) > 8)) path.unshift([x0, z0]);
  else path[0] = [x0, z0];
  const last = path[path.length - 1];
  if (Math.hypot(last[0] - x1, last[1] - z1) > 8) path.push([x1, z1]);
  else path[path.length - 1] = [x1, z1];
  return path;
}

function pathLen(path) {
  let n = 0; for (let i = 1; i < path.length; i++) n += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); return n;
}

function allPlaces() {
  const seen = new Set();
  const out = [];
  for (const p of PLACES) { seen.add(p.id); out.push(p); }
  for (const g of GAS_STATIONS) {
    if (out.some(p => p.name === g.name || Math.hypot(p.x - g.x, p.z - g.z) < 12)) {
      const hit = out.find(p => p.name === g.name || Math.hypot(p.x - g.x, p.z - g.z) < 12);
      if (hit) { hit.gas = true; hit.x = g.x; hit.z = g.z; }
      continue;
    }
    out.push({ id: 'gas-' + g.id, name: g.name, x: g.x, z: g.z, group: 'gas', gas: true });
  }
  return out;
}

function nearestPlace(x, z, max = 90) {
  let best = null, bd = max;
  for (const p of allPlaces()) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function landAt(x, z) { return onMainland(x, z, 2) || onIslandLand(x, z, 2) || onBridge(x, z, 2); }

function fmtKm(m) { return m >= 1000 ? (m / 1000).toFixed(1).replace(/\.0$/, '') + ' km' : Math.round(m) + ' m'; }

export function attachWorldMap({ getW, getMe, getRemotes, getCam, toast = () => {} } = {}) {
  injectCss();
  let open = false, wp = null, graph = null, graphKey = 0, view = null, tipT = 0;
  const root = document.createElement('div'); root.id = 'worldmap';
  root.innerHTML = `<div class="wmbar"><h2>Quiet Falls</h2><button type="button" class="clear" hidden>Clear route</button><button type="button" class="close">Close</button></div><canvas></canvas><div class="wmleg"><span><i style="background:#fff"></i>You</span><span><i style="background:#6ac7ff"></i>Players</span><span><i style="background:#3c4045;border-radius:1px"></i>Roads</span><span><i style="background:#2e8b57;border-radius:1px"></i>Gas</span><span><i style="background:#d8c15a"></i>Places</span><span>Tap a place to set a waypoint</span></div><div class="wmtip" hidden></div>`;
  document.body.appendChild(root);
  const cv = root.querySelector('canvas');
  const clearBtn = root.querySelector('.clear');
  const tipEl = root.querySelector('.wmtip');
  let chip = document.getElementById('wmchip');
  if (!chip) { chip = document.createElement('div'); chip.id = 'wmchip'; (document.getElementById('hud') || document.body).appendChild(chip); }

  const ensureGraph = () => {
    const W = getW && getW();
    const n = W && W.wildRoads ? W.wildRoads.length : 0;
    if (!graph || n !== graphKey) { graph = buildGraph(W); graphKey = n; }
    return graph;
  };

  const setWp = (next) => {
    if (!next) { wp = null; clearBtn.hidden = true; return; }
    const me = getMe && getMe();
    const path = (me && ensureGraph()) ? routeTo(graph, me.x, me.z, next.x, next.z) : [[next.x, next.z]];
    wp = { x: next.x, z: next.z, name: next.name || 'Waypoint', gas: !!next.gas, path, dist: pathLen(path) };
    clearBtn.hidden = false;
  };

  function draw() {
    const W = getW && getW(); const me = getMe && getMe(); if (!me) return;
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(64, Math.floor(r.width * dpr)), h = Math.max(64, Math.floor(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    view = layoutView(cv);
    const g = cv.getContext('2d'), X = view.X, Z = view.Z, s = view.s;
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#0e1a22'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#2a6a80';
    wr(g, X, Z, -BOUNDS.x, -BOUNDS.z, BOUNDS.x, BOUNDS.z);
    g.fillStyle = '#5b7d47';
    wr(g, X, Z, -MAINLAND.x, -MAINLAND.z, MAINLAND.x, MAINLAND.z);
    for (const l of ISLAND_LANDS) wr(g, X, Z, l.x0, l.z0, l.x1, l.z1);
    if (W && W.zones) {
      for (const zn of W.zones) {
        if (zn.id === 'river') continue;
        g.fillStyle = zn.fill || '#6fa85a';
        g.globalAlpha = 0.35;
        wr(g, X, Z, zn.x0, zn.z0, zn.x1, zn.z1);
      }
      g.globalAlpha = 1;
    }
    g.fillStyle = '#3a7a90'; wr(g, X, Z, 280 - 16, -300, 280 + 16, 300);
    g.fillStyle = '#5b7d47'; wr(g, X, Z, 280 - 16, 12, 280 + 16, 36);
    const R = CFG.ROAD_HALF, big = TOWN.x + 40;
    g.fillStyle = '#3c4045';
    for (const z of CFG.ZR) wr(g, X, Z, -big, z - R, big, z + R);
    for (const x of CFG.XR) wr(g, X, Z, x - R, -TOWN.z - 40, x + R, TOWN.z + 40);
    if (W && W.wildRoads) {
      for (const rd of W.wildRoads) {
        g.fillStyle = rd.dirt ? '#6a5a42' : '#3c4045';
        const x0 = rd.x0, z0 = rd.z0, x1 = Math.max(rd.x1, rd.x0 + 1.2 / s), z1 = Math.max(rd.z1, rd.z0 + 1.2 / s);
        wr(g, X, Z, x0, z0, x1, z1);
      }
    }
    g.fillStyle = '#8a8e92';
    for (const b of BRIDGES) wr(g, X, Z, b.x0, b.z0, b.x1, b.z1);
    // places + gas icons, then labels with collision nudges (players included)
    const labels = [];
    const fs = Math.max(8, Math.round(9 * dpr));
    g.font = `600 ${fs}px system-ui`;
    for (const p of allPlaces()) {
      const px = X(p.x), pz = Z(p.z);
      if (p.gas) {
        g.fillStyle = '#1f6f45'; g.beginPath(); g.arc(px, pz, Math.max(4, 5 * dpr), 0, 7); g.fill();
        g.strokeStyle = '#fff6d6'; g.lineWidth = 1.2 * dpr; g.stroke();
      } else {
        g.fillStyle = '#d8c15a'; g.beginPath(); g.arc(px, pz, Math.max(3, 3.6 * dpr), 0, 7); g.fill();
        g.strokeStyle = '#3a2a20'; g.lineWidth = 1 * dpr; g.stroke();
      }
      labels.push({ name: p.name, px, pz, kind: p.gas ? 'gas' : 'place', fill: '#f4f1e8', w: g.measureText(p.name).width, h: fs + 2 });
    }
    const remotes = (getRemotes && getRemotes()) || [];
    for (const r of remotes) {
      if (!r || r.x == null) continue;
      const px = X(r.x), pz = Z(r.z);
      g.fillStyle = '#6ac7ff'; g.beginPath(); g.arc(px, pz, Math.max(4, 5 * dpr), 0, 7); g.fill();
      g.strokeStyle = '#042'; g.lineWidth = 1 * dpr; g.stroke();
      if (r.name) labels.push({ name: r.name, px, pz, kind: 'peer', fill: '#cfe8ff', w: g.measureText(r.name).width, h: fs + 2 });
    }
    const padL = view.pad, padR = cv.width - view.pad, padT = view.pad, padB = cv.height - view.pad;
    const overlaps = (a, b) => Math.abs(a.tx - b.tx) < (a.w + b.w) / 2 + 4 && Math.abs(a.ty - b.ty) < (a.h + b.h) / 2 + 3;
    const inPad = (c) => c.tx - c.w / 2 > padL && c.tx + c.w / 2 < padR && c.ty - c.h / 2 > padT && c.ty + c.h / 2 < padB;
    const stepX = 10, stepY = 11;
    const dirsFor = (kind) => kind === 'gas'
      ? [[1, -1], [1, 1], [1, 0], [0, 1], [-1, 1], [-1, -1], [0, -1], [-1, 0]]
      : kind === 'peer'
        ? [[-1, -1], [1, -1], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1]]
        : [[0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1], [1, 0], [-1, 0]];
    const placed = [];
    // peers first so place names yield around them less; actually places first, peers can sit farther
    labels.sort((a, b) => (a.kind === 'peer') - (b.kind === 'peer') || (a.kind === 'gas') - (b.kind === 'gas'));
    for (const lb of labels) {
      let best = null;
      for (let r = 1; r <= 10 && !best; r++) {
        for (const [dx, dy] of dirsFor(lb.kind)) {
          const cand = { tx: lb.px + dx * stepX * dpr * r, ty: lb.pz + dy * stepY * dpr * r, w: lb.w, h: lb.h };
          if (inPad(cand) && !placed.some(p => overlaps(cand, p))) { best = cand; break; }
        }
      }
      if (!best) { best = { tx: lb.px, ty: lb.pz - 8 * dpr, w: lb.w, h: lb.h }; }
      lb.tx = best.tx; lb.ty = best.ty; placed.push(lb);
      if (Math.hypot(lb.tx - lb.px, lb.ty - lb.pz) > 8 * dpr) {
        g.strokeStyle = '#fff5'; g.lineWidth = 1 * dpr; g.beginPath(); g.moveTo(lb.px, lb.pz); g.lineTo(lb.tx, lb.ty); g.stroke();
      }
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const lb of labels) {
      g.fillStyle = lb.fill; g.strokeStyle = '#000c'; g.lineWidth = 3 * dpr;
      g.strokeText(lb.name, lb.tx, lb.ty); g.fillText(lb.name, lb.tx, lb.ty);
    }
    // route
    if (wp && wp.path && wp.path.length > 1) {
      g.strokeStyle = '#ffe27a'; g.lineWidth = Math.max(2, 2.4 * dpr); g.setLineDash([7 * dpr, 5 * dpr]);
      g.beginPath(); g.moveTo(X(wp.path[0][0]), Z(wp.path[0][1]));
      for (let i = 1; i < wp.path.length; i++) g.lineTo(X(wp.path[i][0]), Z(wp.path[i][1]));
      g.stroke(); g.setLineDash([]);
      g.fillStyle = '#7fd49a'; g.beginPath(); g.arc(X(wp.x), Z(wp.z), Math.max(5, 6 * dpr), 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 1.5 * dpr; g.stroke();
    }
    // you: heading-up arrow in world (not rotated map)
    const heading = me.ry || 0;
    g.save(); g.translate(X(me.x), Z(me.z)); g.rotate(heading);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.4 * dpr;
    g.beginPath(); g.moveTo(0, -8 * dpr); g.lineTo(5.5 * dpr, 6 * dpr); g.lineTo(-5.5 * dpr, 6 * dpr); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  function showTip(t) { tipEl.hidden = false; tipEl.textContent = t; tipT = 2.4; }

  function openMap() {
    open = true; root.classList.add('on');
    try { document.body.classList.add('wmap'); } catch (e) {}
    const me = getMe && getMe();
    if (wp && me) setWp(wp);
    draw();
  }
  function closeMap() { open = false; root.classList.remove('on'); try { document.body.classList.remove('wmap'); } catch (e) {} }

  root.querySelector('.close').addEventListener('click', ev => { ev.stopPropagation(); closeMap(); });
  clearBtn.addEventListener('click', ev => { ev.stopPropagation(); setWp(null); draw(); if (toast) toast('Waypoint cleared'); });
  root.querySelector('.wmbar').addEventListener('pointerdown', ev => ev.stopPropagation());

  const pick = (ev) => {
    if (!view) return;
    const p = worldOf(cv, ev, view);
    const place = nearestPlace(p.x, p.z, 90);
    if (place) {
      setWp(place); draw();
      showTip((place.gas ? 'Gas · ' : '') + place.name + ' · ' + fmtKm(wp.dist));
      if (toast) toast((place.gas ? 'Route to gas: ' : 'Route to ') + place.name);
      return;
    }
    if (!landAt(p.x, p.z)) { showTip('That is water — pick a place on land'); return; }
    setWp({ x: p.x, z: p.z, name: 'Waypoint' }); draw();
    showTip('Waypoint · ' + fmtKm(wp.dist));
    if (toast) toast('Waypoint set');
  };
  cv.addEventListener('pointerdown', ev => { ev.stopPropagation(); ev.preventDefault(); pick(ev); }, { passive: false });

  const onKey = ev => { if (!open) return; if (ev.key === 'Escape' || ev.key === 'Backspace') { ev.preventDefault(); closeMap(); } };
  addEventListener('keydown', onKey);

  // Tap the town minimap to open. Do not change the story #mini default.
  const mini = document.getElementById('mini');
  const onMini = ev => {
    if (!document.body.classList.contains('mptown') && !document.getElementById('mpt')) return;
    ev.stopPropagation(); ev.preventDefault();
    if (open) closeMap(); else openMap();
  };
  if (mini) {
    mini.addEventListener('pointerdown', onMini, { passive: false });
    mini.style.pointerEvents = 'auto';
    mini.style.cursor = 'pointer';
  }

  function drawMiniOverlay(g, X, Z2) {
    if (!wp) return;
    if (wp.path && wp.path.length > 1) {
      g.save();
      g.strokeStyle = '#ffe27a'; g.lineWidth = 2; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(X(wp.path[0][0]), Z2(wp.path[0][1]));
      for (let i = 1; i < wp.path.length; i++) g.lineTo(X(wp.path[i][0]), Z2(wp.path[i][1]));
      g.stroke(); g.setLineDash([]); g.restore();
    }
    const mx = X(wp.x), mz = Z2(wp.z);
    g.fillStyle = '#7fd49a'; g.beginPath(); g.arc(mx, mz, 4, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke();
  }

  function tickWp() {
    const me = getMe && getMe();
    const wpE = document.getElementById('wp');
    if (chip) {
      if (wp && me && !open) {
        const d = wp.path ? pathLen([[me.x, me.z], ...((wp.path && wp.path.slice(1)) || [])]) : Math.hypot((wp.x - me.x), (wp.z - me.z));
        // recompute remaining along path
        let remain = Math.hypot(wp.x - me.x, wp.z - me.z);
        if (wp.path && wp.path.length > 1) {
          let best = 0, bd = 1e15;
          for (let i = 0; i < wp.path.length; i++) {
            const dd = Math.hypot(wp.path[i][0] - me.x, wp.path[i][1] - me.z);
            if (dd < bd) { bd = dd; best = i; }
          }
          remain = bd;
          for (let i = best + 1; i < wp.path.length; i++) remain += Math.hypot(wp.path[i][0] - wp.path[i - 1][0], wp.path[i][1] - wp.path[i - 1][1]);
        }
        wp.remain = remain;
        chip.style.display = '';
        chip.textContent = (wp.gas ? '⛽ ' : '') + wp.name + ' · ' + fmtKm(remain);
        if (remain < 12) { const name = wp.name; setWp(null); if (toast) toast('You arrived at ' + name); chip.style.display = 'none'; }
      } else if (!open) chip.style.display = 'none';
      if (open) chip.style.display = 'none';
    }
    if (wpE) {
      const cam = getCam && getCam();
      if (wp && me && cam && !open) {
        wpE.style.display = '';
        try {
          const vec = new THREE.Vector3(wp.x, 1.2, wp.z);
          const dist = vec.distanceTo(new THREE.Vector3(me.x, me.y || 0, me.z));
          vec.project(cam);
          let x = (vec.x * .5 + .5) * innerWidth, y = (-vec.y * .5 + .5) * innerHeight;
          const behind = vec.z > 1;
          if (behind) { x = innerWidth - x; y = innerHeight - 40; }
          [x, y] = clampHudMarker(x, y, 32, 28, 10);
          wpE.style.left = x + 'px'; wpE.style.top = y + 'px';
          const dEl = wpE.querySelector('.d'); if (dEl) dEl.textContent = fmtKm(wp.remain != null ? wp.remain : dist);
          const aEl = wpE.querySelector('.arr'); if (aEl) aEl.textContent = behind ? '▼' : ((wp.remain != null ? wp.remain : dist) < 3 ? '◆' : '▲');
        } catch (e) { wpE.style.display = 'none'; }
      } else { wpE.style.display = 'none'; }
    }
    if (tipT > 0) { tipT -= 0.016; if (tipT <= 0) tipEl.hidden = true; }
    if (open) draw();
  }

  function destroy() {
    closeMap();
    removeEventListener('keydown', onKey);
    if (mini) mini.removeEventListener('pointerdown', onMini);
    root.remove();
    if (chip && chip.parentNode) chip.remove();
  }

  return {
    open: openMap, close: closeMap, toggle: () => { if (open) closeMap(); else openMap(); },
    isOpen: () => open, getWaypoint: () => wp, setWaypoint: setWp, clearWaypoint: () => setWp(null),
    drawMiniOverlay, tick: tickWp, destroy, places: allPlaces, stations: () => GAS_STATIONS.slice(),
  };
}
