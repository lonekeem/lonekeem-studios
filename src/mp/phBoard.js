// Paint & Prop Hunt weekly leaderboard: top hunters (catches) and top hiders (rounds survived), reset every Monday 00:00 UTC.
// Server side: public.ph_submit / public.ph_top (supabase/migrations/20261213_ph_weekly_leaderboard.sql). Same guest id + secret
// pattern as the Weekend Tournaments board. localhost previews never write to the real board unless ?phsubmit is in the URL.
import { onlineAllowed } from '../ui/gate.js';

const world = () => import('./world.js');
const online = () => import('./online.js');
const isLocal = () => { try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname); } catch (e) { return false; } };
const qs = k => { try { return new URLSearchParams(location.search).has(k); } catch (e) { return false; } };
const canSubmit = () => onlineAllowed() && (!isLocal() || qs('phsubmit'));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const phBoardStats = { submits: 0, lastSubmit: null, lastError: null };

/** next Monday 00:00 UTC after t */
export function nextReset(t = Date.now()) { const d = new Date(t); const dow = (d.getUTCDay() + 6) % 7; /* Mon = 0 */ return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow + 7); }
const left = ms => { const h = Math.max(0, Math.floor(ms / 3600e3)); const d = Math.floor(h / 24); return d ? d + 'd ' + (h % 24) + 'h' : h + 'h ' + Math.max(0, Math.floor(ms / 60e3) % 60) + 'm'; };

/** one finished round for me (bots never submit: only my own phone calls this) */
export async function phSubmitRound({ catches = 0, survived = false } = {}) {
  catches = Math.max(0, Math.min(8, catches | 0)); const sv = survived ? 1 : 0;
  if (!catches && !sv) return null; if (!canSubmit()) return null;
  try {
    const W = await world(); const p = await W.profile(); const g = W.guest(); const c = await (await online()).sb();
    const { data, error } = await c.rpc('ph_submit', { p_guest: p.kind === 'guest' ? g.id : null, p_secret: p.kind === 'guest' ? g.secret : null, p_name: p.name || g.name || 'Survivor', p_catches: catches, p_survived: sv });
    if (error) throw new Error(error.message);
    phBoardStats.submits++; phBoardStats.lastSubmit = typeof data === 'string' ? JSON.parse(data) : data; return phBoardStats.lastSubmit;
  } catch (e) { phBoardStats.lastError = (e && e.message) || String(e); console.warn('[ph board] submit failed:', phBoardStats.lastError); return null; }
}

export async function phTop(sort = 'catches') {
  if (!onlineAllowed()) throw new Error('Leaderboards are turned off with this age setting.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline. Check your connection and try again.');
  const W = await world(); const p = await W.profile(); const c = await (await online()).sb();
  const me = (p.kind === 'guest' && p.id && /^[0-9a-f-]{36}$/i.test(p.id)) ? p.id : null;
  const { data, error } = await c.rpc('ph_top', { p_sort: sort === 'survivals' ? 'survivals' : 'catches', p_limit: 10, p_me: me });
  if (error) throw new Error(error.message);
  let d = data; if (typeof d === 'string') d = JSON.parse(d); if (Array.isArray(d)) d = d[0] || {};
  if (!d || typeof d !== 'object') throw new Error('Bad leaderboard response'); if (!Array.isArray(d.rows)) d.rows = [];
  return d;
}

export const BOARD_CSS = '.phlb{width:100%;display:flex;flex-direction:column;gap:6px;font-family:system-ui;color:#fff}'
  + '.phlb .sub{display:flex;gap:6px;justify-content:center}.phlb .sub button{flex:1;min-height:42px;border-radius:12px;border:2px solid #fff4;background:#16222e;color:#fff;font:800 13px system-ui}.phlb .sub button.on{background:#e91e63;border-color:#fff}'
  + '.phlb .rs{font:600 11px system-ui;opacity:.8;text-align:center}.phlb table{width:100%;border-collapse:collapse;font:600 13px system-ui}.phlb td{padding:5px 6px;border-bottom:1px solid #fff1;text-align:left}.phlb td.n{text-align:right;font-weight:900;color:#ffd23a}'
  + '.phlb tr.me td{color:#7dff8a}.phlb .em{padding:14px 6px;text-align:center;opacity:.85;font:600 13px system-ui}.phlb .rk{width:28px;opacity:.85}';

/** render the board into el (tabs: Top Hunters / Top Hiders) */
export function renderPhBoard(el, sort = 'catches') {
  if (!document.getElementById('phlb-css')) { const s = document.createElement('style'); s.id = 'phlb-css'; s.textContent = BOARD_CSS; document.head.append(s); }
  el.innerHTML = '<div class="phlb"><div class="sub"><button type="button" data-s="catches" class="' + (sort === 'catches' ? 'on' : '') + '">🔫 Top Hunters</button><button type="button" data-s="survivals" class="' + (sort === 'survivals' ? 'on' : '') + '">🎨 Top Hiders</button></div>'
    + '<div class="rs">Resets every Monday · next reset in ' + left(nextReset() - Date.now()) + '</div><div class="lbBody"><div class="em">Loading…</div></div></div>';
  el.querySelectorAll('.sub button').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); renderPhBoard(el, b.dataset.s); }));
  const body = el.querySelector('.lbBody'); const col = sort === 'survivals' ? 'survivals' : 'catches';
  const mock = isLocal() && window.__ATQ_PH_BOARD_MOCK; // localhost screenshot hook only
  (mock ? Promise.resolve(mock(col)) : phTop(col)).then(d => {
    if (!body.isConnected) return;
    if (!d.rows.length) { body.innerHTML = '<div class="em">No ' + (col === 'catches' ? 'catches' : 'survivals') + ' yet this week.<br>Play a round to get on the board!</div>'; return; }
    body.innerHTML = '<table>' + d.rows.map(r => '<tr class="' + (r.me ? 'me' : '') + '"><td class="rk">' + (r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : '#' + r.rank) + '</td><td>' + esc(r.name) + '</td><td class="n">' + (r[col] | 0) + (col === 'catches' ? ' 🎯' : ' ✅') + '</td></tr>').join('') + '</table>'
      + (d.me && !d.rows.some(r => r.me) ? '<div class="rs">You: #' + d.me.rank + ' · ' + (d.me[col] | 0) + '</div>' : '');
  }).catch(e => { if (body.isConnected) body.innerHTML = '<div class="em">Can\'t load the leaderboard.<br>' + esc((e && e.message) || 'Try again later.') + '</div>'; });
}
