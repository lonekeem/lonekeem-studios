// AQG-134: everyone can see everyone's level. Any element <span class="rkSlot" data-rkuid="<user id>"></span> that appears anywhere
// (friends list, clan members, player cards...) is filled with that player's rank badge. Levels come from public.rank_levels(uuid[])
// (read-only, Google ids; a player who has never synced is shown as Lv 1). Your own slot always uses your live level. Cached 60 s.
import { sb, getUser } from './online.js';
import { badgeHTML, myLevel } from '../ui/ranks.js';
import { netLv } from '../ui/rankCore.js';

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const rkSlot = uid => (uid ? `<span class="rkSlot" data-rkuid="${esc(uid)}"></span>` : '');
const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ''));
const cache = new Map(); // uid -> { lv, at }
const MOCK = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('worldmock');
export async function rankLevelsByUid(uids) {
  const need = [...new Set(uids.filter(isUuid))].filter(u => { const c = cache.get(u); return !c || Date.now() - c.at > 60e3; });
  if (need.length && !MOCK()) {
    try {
      const c = await sb();
      for (let i = 0; i < need.length; i += 100) {
        const part = need.slice(i, i + 100); const { data, error } = await c.rpc('rank_levels', { p_uids: part }); if (error) throw error;
        let d = data; if (typeof d === 'string') d = JSON.parse(d); d = d && typeof d === 'object' ? d : {};
        for (const u of part) cache.set(u, { lv: netLv(d[u]) || 1, at: Date.now() });
      }
    } catch (e) { /* offline: leave the slots empty */ }
  }
  const out = new Map(); for (const u of uids) { const c = cache.get(u); if (c) out.set(u, c.lv); } return out;
}
let busy = false, again = false;
export async function fillRankSlots(root = document) {
  if (busy) { again = true; return; } busy = true;
  try {
    const slots = [...root.querySelectorAll('.rkSlot[data-rkuid]:not([data-rkdone])')]; if (!slots.length) return;
    let me = null; try { const u = await getUser(); me = u && u.id; } catch (e) { /* guest */ }
    const lv = await rankLevelsByUid(slots.map(s => s.dataset.rkuid));
    for (const s of slots) { const u = s.dataset.rkuid; const L = u === me ? myLevel() : lv.get(u); if (L) { s.innerHTML = badgeHTML(L); s.dataset.rkdone = '1'; } }
  } finally { busy = false; if (again) { again = false; setTimeout(() => fillRankSlots(), 50); } }
}
let t = 0;
function install() {
  if (typeof MutationObserver === 'undefined' || !document.body || window.__rkSlotObs) return; window.__rkSlotObs = true;
  new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.classList.contains('rkSlot') || n.querySelector('.rkSlot'))))) { clearTimeout(t); t = setTimeout(() => fillRankSlots(), 80); } }).observe(document.body, { childList: true, subtree: true });
}
if (typeof document !== 'undefined') { if (document.body) install(); else document.addEventListener('DOMContentLoaded', install); }
