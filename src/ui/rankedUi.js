// RANKED screen: ladder, your RP, progress to the next division, season end, cosmetic rewards, top 100.
// Open from the title menu: Multiplayer → Ranked (button #btnRanked).
import { landCss } from './landCss.js';
import { getRank, ladder, onRanked, rankedTop, rankedEmblemSVG, flushPending, claimSeasonRewards, tierRewards, TIERS } from '../mp/ranked.js';
import { badgeHTML } from './ranks.js';
import { myLevel } from './ranks.js';
import { getProfile } from '../mp/profile.js';

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (n | 0).toLocaleString('en-US');
let panel = null, board = null, boardErr = '', loadTok = 0;

function myName() {
  try { const p = getProfile(); if (p && p.name) return p.name; } catch (e) { /* no profile yet */ }
  return 'Survivor';
}

function ensure() {
  if (panel) return panel;
  panel = document.createElement('div');
  panel.id = 'rkpPanel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Ranked');
  document.body.appendChild(panel);
  panel.addEventListener('click', e => {
    const t = e.target && e.target.closest ? e.target.closest('button') : null;
    if (t && t.id === 'rkpClose') { e.preventDefault(); closeRanked(); return; }
    if (t && t.id === 'rkpClaim') { e.preventDefault(); claimSeasonRewards(); render(); return; }
    if (e.target === panel) closeRanked();
  });
  onRanked(() => { if (isOpen()) render(); });
  return panel;
}

export const isOpen = () => !!(panel && panel.classList.contains('on'));

export function openRanked() {
  ensure();
  panel.classList.add('on');
  document.body.classList.add('rkpOpen');
  render();
  load();
  try { flushPending(); } catch (e) { /* sync */ }
}
export function closeRanked() {
  if (!panel) return;
  panel.classList.remove('on');
  document.body.classList.remove('rkpOpen');
}

async function load() {
  const tok = ++loadTok; boardErr = '';
  try {
    const d = await rankedTop();
    if (tok !== loadTok) return;
    board = d;
  } catch (e) {
    if (tok !== loadTok) return;
    board = null;
    boardErr = 'The public board opens when this month’s table is live. Your rank stays saved on this device.';
  }
  if (isOpen()) render();
}

function shieldLine(r) {
  if (r.shield === 'bronze') return 'Bronze protects you: losses do not cost rank points.';
  if (r.shield === 'silver') return 'Silver protects you a little: losses cost half, and you cannot drop into Bronze.';
  return 'Wins add rank points. Losses take a few away. Kills and MVP add a bonus.';
}

function rowsHTML(r) {
  const rows = ladder();
  return rows.map(row => {
    const me = r.label === row.label;
    const span = row.max == null ? num(row.min) + '+' : num(row.min) + '–' + num(row.max);
    return `<div class="rkpRow${me ? ' me' : ''}" style="--rkp:${row.tier.c};--rkpd:${row.tier.d}">${rankedEmblemSVG(row.tier, 16)}<b>${esc(row.label)}</b><span>${span}</span></div>`;
  }).join('');
}

function boardHTML() {
  if (boardErr) return `<div class="rkpEmpty">${esc(boardErr)}</div>`;
  if (!board) return '<div class="rkpEmpty">Loading the top 100…</div>';
  if (!board.rows.length) return '<div class="rkpEmpty">No ranked matches yet this month.</div>';
  return board.rows.map(row => {
    const medal = row.rank <= 3 ? ['1', '2', '3'][row.rank - 1] : String(row.rank);
    return `<div class="rkpBRow${row.me ? ' me' : ''}"><span class="rk">${medal}</span><span class="nm">${esc(row.name)}${row.me ? ' <i>YOU</i>' : ''}</span><span class="lb" style="color:${row.tier.c}">${esc(row.label)}</span><span class="pt">${num(row.points)}</span></div>`;
  }).join('');
}

function rewardsHTML(r) {
  const owned = new Set((r.rewards || []).map(x => x.id));
  const waiting = new Set((r.claims || []).flatMap(c => (c.items || []).map(i => i.id)));
  const rows = TIERS.map(t => tierRewards(t.id).map(it => {
    const on = owned.has(it.id);
    const ready = waiting.has(it.id);
    const tag = on ? 'Yours' : ready ? 'Tap Claim' : 'Reach ' + t.name;
    return `<div class="rkpRew${on ? ' on' : ''}${ready ? ' ready' : ''}" style="--rkp:${t.c}"><b>${esc(it.name)}</b><span>${esc(tag)}</span></div>`;
  }).join('')).join('');
  const n = waiting.size;
  const btn = n ? `<button type="button" id="rkpClaim" class="rkpClaim">Claim</button>` : '';
  return btn + `<div class="rkpRews">${rows}</div>`;
}

function render() {
  if (!panel) return;
  const r = getRank();
  const pct = Math.round((r.pct || 0) * 100);
  const prog = r.need ? `${num(r.into)} / ${num(r.need)} RP to ${esc(r.next)}` : `${num(r.points)} RP · Legend`;
  const lv = (() => { try { return myLevel(); } catch (e) { return 0; } })();
  const keepL = panel.querySelector('.rkpLad'); const y1 = keepL ? keepL.scrollTop : 0;
  const keepB = panel.querySelector('.rkpBoard'); const y2 = keepB ? keepB.scrollTop : 0;
  panel.innerHTML = `<div class="rkpCard">
    <div class="rkpHead">
      <div class="rkpId">${rankedEmblemSVG(r.tier, 28)}<div class="rkpWho"><b>${esc(myName())}</b><span class="rkpBadges">${lv ? badgeHTML(lv, false) : ''}<span class="rkpPill" style="--rkp:${r.tier.c};--rkpd:${r.tier.d}">${esc(r.label)}</span></span></div></div>
      <div class="rkpSeason"><i>SEASON ${esc(r.season)}</i><b>Ends ${esc(r.seasonEnd)}</b></div>
      <button type="button" id="rkpClose" aria-label="Close">✕</button>
    </div>
    <div class="rkpMain">
      <div class="rkpLad" aria-label="Rank ladder">${rowsHTML(r)}</div>
      <div class="rkpSide">
        <div class="rkpMe">
          <div class="rkpPts"><b>${num(r.points)}</b><span>rank points</span></div>
          <div class="rkpBar" aria-label="Progress to the next division"><i style="width:${pct}%"></i><span>${prog}</span></div>
          <div class="rkpStats"><span><b>${num(r.wins)}</b> wins</span><span><b>${num(r.losses)}</b> losses</span><span><b>${num(r.kills)}</b> kills</span><span><b>${num(r.mvp)}</b> MVP</span></div>
          <p class="rkpHow">${esc(shieldLine(r))}</p>
        </div>
        <div class="rkpSub">Season rewards <small>badge + frame · Diamond and up get a weapon finish · one tap</small></div>
        <div class="rkpRews">${rewardsHTML(r)}</div>
        <div class="rkpSub">Top 100</div>
        <div class="rkpBoard">${boardHTML()}</div>
      </div>
    </div>
  </div>`;
  const n1 = panel.querySelector('.rkpLad'); if (n1) n1.scrollTop = y1 || 0;
  const n2 = panel.querySelector('.rkpBoard'); if (n2) n2.scrollTop = y2 || 0;
  const me = panel.querySelector('.rkpRow.me');
  if (me && !y1 && me.scrollIntoView) { try { me.scrollIntoView({ block: 'nearest' }); } catch (e) { /* scroll */ } }
}

const CSS = `
#rkpPanel{position:fixed;inset:0;z-index:122;display:none;align-items:center;justify-content:center;background:rgba(2,6,8,.9);padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
#rkpPanel.on{display:flex}
#rkpPanel .rkpCard{width:min(920px,100%);height:min(400px,100%);display:flex;flex-direction:column;gap:6px;background:linear-gradient(165deg,#141820,#0c1014 50%);border:1px solid #3d4a5c;border-radius:14px;padding:8px 10px;box-sizing:border-box;color:#e8eef6;box-shadow:0 12px 36px #000b;font-family:system-ui,sans-serif}
#rkpPanel .rkpHead{display:flex;align-items:center;gap:8px;min-width:0}
#rkpPanel .rkpId{display:flex;align-items:center;gap:8px;flex:1;min-width:0}
#rkpPanel .rkpWho{display:flex;flex-direction:column;min-width:0}
#rkpPanel .rkpWho b{font:800 15px/1.15 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rkpPanel .rkpBadges{display:flex;align-items:center;gap:4px;margin-top:2px;min-width:0}
#rkpPanel .rkpPill{display:inline-flex;align-items:center;padding:1px 7px;border-radius:9px;border:1px solid var(--rkp);color:var(--rkp);background:rgba(0,0,0,.45);font:800 11px/1.3 system-ui,sans-serif;white-space:nowrap}
#rkpPanel .rkpSeason{display:flex;flex-direction:column;align-items:flex-end;flex:none}
#rkpPanel .rkpSeason i{font:900 9px system-ui,sans-serif;font-style:normal;letter-spacing:.08em;color:#9eb0c4}
#rkpPanel .rkpSeason b{font:800 12px/1.2 system-ui,sans-serif;color:#fff;font-variant-numeric:tabular-nums}
#rkpPanel #rkpClose{width:40px;height:36px;min-height:0;margin:0;padding:0;border-radius:10px;border:1px solid #3d4a5c;background:rgba(0,0,0,.35);color:#fff;font:700 16px system-ui;cursor:pointer;flex:none}
#rkpPanel .rkpMain{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.2fr);gap:8px}
#rkpPanel .rkpLad{min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;background:rgba(0,0,0,.28);border:1px solid #2a3340;border-radius:10px;padding:4px}
#rkpPanel .rkpRow{display:grid;grid-template-columns:18px minmax(0,1fr) auto;align-items:center;gap:6px;padding:2px 6px;border-radius:7px;font:700 12px/1.3 system-ui,sans-serif}
#rkpPanel .rkpRow b{color:var(--rkp);font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rkpPanel .rkpRow span{font:700 11px system-ui,sans-serif;color:#9eb0c4;font-variant-numeric:tabular-nums}
#rkpPanel .rkpRow.me{background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px var(--rkp)}
#rkpPanel .rkpSide{min-height:0;min-width:0;display:flex;flex-direction:column;gap:4px}
#rkpPanel .rkpMe{background:rgba(0,0,0,.28);border:1px solid #2a3340;border-radius:10px;padding:6px 8px}
#rkpPanel .rkpPts{display:flex;align-items:baseline;gap:6px}
#rkpPanel .rkpPts b{font:900 26px/1 system-ui,sans-serif;color:#fff;font-variant-numeric:tabular-nums}
#rkpPanel .rkpPts span{font:700 11px system-ui,sans-serif;color:#9eb0c4}
#rkpPanel .rkpBar{position:relative;height:16px;margin:4px 0;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;border:1px solid #3d4a5c}
#rkpPanel .rkpBar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#8a6410,#f2c14e)}
#rkpPanel .rkpBar span{position:relative;display:block;text-align:center;font:800 10px/14px system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px #000}
#rkpPanel .rkpStats{display:flex;gap:8px;flex-wrap:wrap;font:700 11px system-ui,sans-serif;color:#c5d0dc}
#rkpPanel .rkpStats b{color:#fff;font-variant-numeric:tabular-nums}
#rkpPanel .rkpHow{margin:3px 0 0;font:11px/1.3 system-ui,sans-serif;color:#b7c4d2}
#rkpPanel .rkpSub{font:800 10px system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#8fd0c4}
#rkpPanel .rkpSub small{font-weight:600;letter-spacing:0;text-transform:none;color:#9eb0c4;margin-left:4px}
#rkpPanel .rkpClaim{flex:none;margin:0;min-height:32px;padding:4px 14px;border-radius:9px;border:1px solid #f2c14e;background:linear-gradient(#f2c14e,#c9922a);color:#1b1404;font:800 13px system-ui,sans-serif;cursor:pointer}
#rkpPanel .rkpRews{display:flex;gap:4px;overflow:auto;-webkit-overflow-scrolling:touch}
#rkpPanel .rkpRew{flex:none;min-width:88px;padding:3px 6px;border-radius:8px;border:1px solid #2a3340;background:rgba(0,0,0,.28)}
#rkpPanel .rkpRew b{display:block;font:800 10px/1.2 system-ui,sans-serif;color:#9eb0c4;white-space:nowrap}
#rkpPanel .rkpRew span{font:10px/1.2 system-ui,sans-serif;color:#7e8b9a}
#rkpPanel .rkpRew.on{border-color:var(--rkp)}
#rkpPanel .rkpRew.on b{color:var(--rkp)}
#rkpPanel .rkpRew.ready{border-color:var(--rkp);background:rgba(242,193,78,.12)}
#rkpPanel .rkpRew.ready b{color:var(--rkp)}
#rkpPanel .rkpBoard{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;background:rgba(0,0,0,.22);border:1px solid #2a3340;border-radius:8px;padding:2px 4px}
#rkpPanel .rkpBRow{display:grid;grid-template-columns:22px minmax(0,1fr) 78px 42px;gap:4px;align-items:center;font:600 11px/1.35 system-ui,sans-serif;padding:1px 2px}
#rkpPanel .rkpBRow.me{background:rgba(242,193,78,.12);border-radius:5px}
#rkpPanel .rkpBRow .rk{text-align:center;color:#9eb0c4}
#rkpPanel .rkpBRow .nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rkpPanel .rkpBRow .nm i{font:900 9px system-ui;font-style:normal;background:#f2c14e;color:#1b1404;border-radius:999px;padding:0 4px;margin-left:3px}
#rkpPanel .rkpBRow .lb{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:800}
#rkpPanel .rkpBRow .pt{text-align:right;font-variant-numeric:tabular-nums;font-weight:800}
#rkpPanel .rkpEmpty{padding:8px;text-align:center;font:12px/1.35 system-ui,sans-serif;color:#b7c4d2}
@media (max-height:430px){
  #rkpPanel .rkpCard{padding:6px 8px;gap:4px}
  #rkpPanel .rkpPts b{font-size:22px}
  #rkpPanel .rkpRow{padding:1px 6px}
}
`;

export function initRankedUi() {
  if (document.getElementById('rkp-ui-css')) return;
  const st = document.createElement('style'); st.id = 'rkp-ui-css'; st.textContent = landCss(CSS); document.head.appendChild(st);
  const btn = document.getElementById('btnRanked');
  if (btn) btn.addEventListener('click', e => { e.preventDefault(); openRanked(); });
  try { getRank(); } catch (e) { /* store */ }
  if (typeof window !== 'undefined') window.__atqRanked = Object.assign(window.__atqRanked || {}, { open: openRanked, close: closeRanked, isOpen });
}
