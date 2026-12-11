// AQG-126 verified-style staff checks: red check = Admin (Keem), blue check = Moderator.
// Roles always come from the server (user_roles via mp_staff_badges / RPC fields), never from a name.
export const CHECK_COLORS = { admin: '#e0283c', moderator: '#1d9bf0' };
const PATH = (() => { // 12-point verified seal around (12,12)
  let d = ''; for (let i = 0; i < 24; i++) { const a = -Math.PI / 2 + i * Math.PI / 12, r = i % 2 ? 9.2 : 11.2; d += (i ? 'L' : 'M') + (12 + r * Math.cos(a)).toFixed(2) + ' ' + (12 + r * Math.sin(a)).toFixed(2); }
  return d + 'Z';
})();
export function isStaffBadge(role) { return role === 'admin' || role === 'moderator'; }
export function checkHTML(role, cls = '') {
  if (!isStaffBadge(role)) return '';
  const c = CHECK_COLORS[role], t = role === 'admin' ? 'Admin' : 'Moderator';
  return `<svg class="vchk ${role === 'admin' ? 'vadm' : 'vmod'}${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" width="15" height="15" role="img" aria-label="${t}"><title>${t}</title><path d="${PATH}" fill="${c}"/><path d="M7.4 12.3l3 3 6.2-6.4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
// Canvas version for the 3D overhead name tags. (x, y) is the centre, r the radius.
export function drawCheck(g, x, y, r, role) {
  if (!isStaffBadge(role)) return;
  g.save(); g.translate(x, y); g.scale(r / 11, r / 11); g.translate(-12, -12);
  try { const p = new Path2D(PATH); g.fillStyle = CHECK_COLORS[role]; g.fill(p); g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke(p); }
  catch (e) { g.beginPath(); g.arc(12, 12, 11, 0, Math.PI * 2); g.fillStyle = CHECK_COLORS[role]; g.fill(); }
  g.beginPath(); g.moveTo(7.4, 12.3); g.lineTo(10.4, 15.3); g.lineTo(16.6, 8.9);
  g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
  g.restore();
}
let css = false;
export function ensureCheckCss() {
  if (css || typeof document === 'undefined') return; css = true;
  const st = document.createElement('style'); st.id = 'vchkCss';
  st.textContent = '.vchk{display:inline-block;width:1.05em;height:1.05em;min-width:13px;min-height:13px;vertical-align:-.16em;margin:0 .1em 0 .22em;flex:0 0 auto;filter:drop-shadow(0 1px 1px rgba(0,0,0,.45))}';
  document.head.append(st);
}
// Small cache so lists (leaderboards, clans, rooms) can look up checks by user id in one call.
const cache = new Map(); const CACHE_MS = 120000;
export async function rolesFor(ids, fetcher) {
  const now = Date.now(); const want = [...new Set((ids || []).filter(Boolean))];
  const miss = want.filter(id => { const c = cache.get(id); return !c || now - c.at > CACHE_MS; });
  if (miss.length && fetcher) {
    try { const rows = await fetcher(miss); miss.forEach(id => cache.set(id, { role: null, at: now })); (rows || []).forEach(r => cache.set(r.user_id, { role: r.role, at: now })); } catch (e) { /* keep old */ }
  }
  const out = {}; want.forEach(id => { const c = cache.get(id); if (c && c.role) out[id] = c.role; }); return out;
}
// Fill <span class="vchkslot" data-huid="..."> placeholders with a check once the server confirms the role.
export function fillCheckSlots(box, fetcher) {
  ensureCheckCss();
  if (!box || !box.querySelectorAll) return;
  const slots = [...box.querySelectorAll('.vchkslot[data-huid]')]; if (!slots.length) return;
  rolesFor(slots.map(x => x.dataset.huid), fetcher).then(map => { slots.forEach(x => { const r = map[x.dataset.huid]; x.innerHTML = r ? checkHTML(r) : ''; }); }).catch(() => {});
}
export const checkSlot = uid => uid ? `<span class="vchkslot" data-huid="${String(uid).replace(/[^a-zA-Z0-9-]/g, '')}"></span>` : '';
