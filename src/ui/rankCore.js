// AQG-127 Rank Levels & Prestige Badges — pure logic (no DOM): tiers, XP curve, XP table, badge markup, nametag canvas badge, merge.
// Career XP is earned in every mode (Story, Survival, Quiet Falls) and lives in save.rank = { xp, paid } (paid = highest level whose
// cash bonus was already paid, so a cloud merge / reinstall / second tab can never pay a level twice). Rides the Google cloud save.
export const MAX_LV = 99;
export const TIERS = [
  { id: 'rookie', name: 'Rookie', min: 1, c: '#b7c2cc', d: '#4a5562' },
  { id: 'scout', name: 'Scout', min: 5, c: '#6fd27a', d: '#1d6b2a' },
  { id: 'survivor', name: 'Survivor', min: 10, c: '#4fb8f0', d: '#145a87' },
  { id: 'hunter', name: 'Hunter', min: 15, c: '#f39a4a', d: '#8a4210' },
  { id: 'veteran', name: 'Veteran', min: 20, c: '#c58bff', d: '#5a2a93' },
  { id: 'elite', name: 'Elite', min: 30, c: '#ff6b7f', d: '#8c1b2e' },
  { id: 'legend', name: 'Legend', min: 40, c: '#ffd34d', d: '#8a6200' },
];
/** cash: $100 per level, $300 instead when the level opens a new tier */
export const CASH_LEVEL = 100, CASH_TIER = 300;
/** Career XP per event. Kills/headshots/nights/jobs/loot/missions/waves come through the shared weekly-challenge event funnel. */
export const XP = { kills: 10, headshots: 5, jobs: 40, nights: 120, loot: 4, missions: 150, islandMissions: 50, wave: 15, supply: 75, boss: 250, pvp: 50 };
/** XP to go from level L to L+1 */
export const needFor = L => 150 + 40 * (Math.max(1, L) - 1);
/** total career XP to reach level L */
export const totalFor = L => { L = Math.max(1, Math.min(MAX_LV, L | 0)); const n = L - 1; return 150 * n + 20 * n * (n - 1); };
export function levelOf(xp) {
  xp = Math.max(0, +xp || 0); let L = 1;
  while (L < MAX_LV && xp >= totalFor(L + 1)) L++;
  return L;
}
export function tierOf(L) { L = Math.max(1, L | 0); let t = TIERS[0]; for (const x of TIERS) if (L >= x.min) t = x; return t; }
/** progress inside the current level */
export function progress(xp) {
  xp = Math.max(0, +xp || 0); const lv = levelOf(xp); const t = tierOf(lv);
  if (lv >= MAX_LV) return { lv, tier: t, into: 0, need: 0, pct: 1, xp };
  const base = totalFor(lv), need = needFor(lv), into = xp - base;
  return { lv, tier: t, into, need, pct: Math.max(0, Math.min(1, into / need)), xp };
}
/** cash owed for going from level a (already paid) up to level b */
export function cashFor(a, b) {
  let sum = 0; const tiers = [];
  for (let L = Math.max(1, a | 0) + 1; L <= b; L++) { const nt = TIERS.find(t => t.min === L); sum += nt ? CASH_TIER : CASH_LEVEL; if (nt) tiers.push(nt); }
  return { cash: sum, tiers };
}
const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
export function cleanRank(r) { r = r && typeof r === 'object' ? r : {}; const xp = Math.max(0, Math.min(2e9, Math.floor(num(r.xp)))); return { xp, paid: Math.max(1, Math.min(levelOf(xp), Math.floor(num(r.paid)) || 1)) }; }
/** cloud merge: career XP and paid level only ever go up */
export function mergeRank(a, b) {
  if (!a && !b) return undefined; const A = cleanRank(a), B = cleanRank(b);
  const xp = Math.max(A.xp, B.xp); return { xp, paid: Math.min(levelOf(xp), Math.max(A.paid, B.paid)) };
}
/** sanitise a level that arrived over the network */
export const netLv = v => { const n = Math.floor(+v || 0); return n >= 1 && n <= MAX_LV ? n : 0; };

// ---------- emblems ----------
// One distinct shape per tier: 1 chevron, 2 chevrons, 3 chevrons, crosshair, star, winged star, crown. Paths are in a 24x24 box.
const PATHS = {
  rookie: 'M4 10l8 5 8-5v4l-8 5-8-5z',
  scout: 'M4 6l8 5 8-5v4l-8 5-8-5zM4 13l8 5 8-5v4l-8 5-8-5z',
  survivor: 'M4 3l8 4.5 8-4.5v3.4L12 11 4 6.4zM4 9.5L12 14l8-4.5v3.4L12 17.5 4 12.9zM4 16l8 4.5 8-4.5v3.4L12 24l-8-4.6z',
  hunter: 'M11 2h2v4.1A6 6 0 0 1 17.9 11H22v2h-4.1A6 6 0 0 1 13 17.9V22h-2v-4.1A6 6 0 0 1 6.1 13H2v-2h4.1A6 6 0 0 1 11 6.1zm1 6a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.6a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z',
  veteran: 'M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z',
  elite: 'M12 5l2 4.3 4.7.5-3.5 3.1 1 4.6L12 15.2l-4.2 2.3 1-4.6-3.5-3.1 4.7-.5zM1 8l4.6 1.8L4 13l3 .6-2 3.2L1 13zm22 0v5l-4 3.8-2-3.2 3-.6-1.6-3.2z',
  legend: 'M3 18l-1-11 5.5 4.5L12 4l4.5 7.5L22 7l-1 11zm0 1.6h18V22H3z',
};
export const emblemPath = id => PATHS[id] || PATHS.rookie;
export function emblemSVG(tier, size = 14) {
  return `<svg class="rkEm" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${emblemPath(tier.id)}" fill="${tier.c}" stroke="${tier.d}" stroke-width="1" stroke-linejoin="round"/></svg>`;
}
/** compact badge: [emblem Lv 12], tier colour. `full` adds the tier name. */
export function badgeHTML(lv, full = false) {
  lv = netLv(lv); if (!lv) return ''; const t = tierOf(lv);
  return `<span class="rkB rk-${t.id}" style="--rk:${t.c};--rkd:${t.d}" title="${t.name} · Level ${lv}">${emblemSVG(t, full ? 16 : 13)}<span class="rkLv">Lv ${lv}</span>${full ? `<span class="rkTn">${t.name}</span>` : ''}</span>`;
}
export const BADGE_CSS = `.rkB{display:inline-flex;align-items:center;gap:3px;vertical-align:middle;padding:1px 6px 1px 3px;margin:0 4px 0 0;border-radius:9px;background:rgba(0,0,0,.55);border:1px solid var(--rk);color:var(--rk);font:800 11px/1.25 system-ui,sans-serif;letter-spacing:.2px;white-space:nowrap;box-shadow:0 0 0 1px rgba(0,0,0,.35)}
.rkB .rkEm{flex:none;filter:drop-shadow(0 1px 0 rgba(0,0,0,.6))}.rkB .rkTn{font-weight:700;opacity:.92;margin-left:2px}.rkB.rk-legend{background:linear-gradient(180deg,rgba(70,50,0,.8),rgba(0,0,0,.7))}`;

// ---------- nametag canvas badge ----------
/** width of the canvas badge for a level (font must be set by caller as below) */
export function drawRankBadge(g, cx, cy, lv, h = 20) {
  lv = netLv(lv); if (!lv) return 0; const t = tierOf(lv); const label = 'Lv ' + lv;
  g.save(); g.font = '800 15px system-ui,sans-serif'; const tw = g.measureText(label).width; const w = Math.ceil(tw + h + 12); const x = cx - w / 2, y = cy - h / 2;
  g.fillStyle = 'rgba(0,0,0,.72)'; g.strokeStyle = t.c; g.lineWidth = 1.6;
  if (g.roundRect) { g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); g.stroke(); } else { g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); }
  try { const P = new Path2D(emblemPath(t.id)); const s = (h - 5) / 24; g.save(); g.translate(x + 4, y + 2.5); g.scale(s, s); g.fillStyle = t.c; g.strokeStyle = t.d; g.lineWidth = 1.2; g.fill(P); g.stroke(P); g.restore(); } catch (e) { /* no Path2D */ }
  g.fillStyle = t.c; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, x + h + 3, cy + 1);
  g.restore(); return w;
}
