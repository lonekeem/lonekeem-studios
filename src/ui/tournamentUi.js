// Weekend Survival Tournament panel (title menu -> Multiplayer -> Weekend Tournament, plus the Cosmetics Shop trophy cards).
// Live countdown, Top 10 (kills / no-death streak), my rank + weekend stats, and the trophy rewards (never sold in the shop).
import { weekendAt, fmtLeft, shortLeft, MILESTONE, TOP_N, TROPHY_IDS } from '../mp/tournamentCore.js';
import { stats, topTn, onTnChange, flushTn, trophyState } from '../mp/tournament.js';
import { itemOf, ownsItem } from '../game/cosItems.js';
import { landCss } from './landCss.js';

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (n | 0).toLocaleString('en-US');
let panel = null, sort = 'kills', board = null, boardErr = '', boardAt = 0, tick = 0, from = 'title', loadTok = 0;
const save = () => { try { return (window.__atq && window.__atq.save) || JSON.parse(localStorage.getItem('atq3_save') || '{}'); } catch (e) { return {}; } };

function ensure() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'tnPanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Weekend Survival Tournament');
  document.body.appendChild(panel);
  panel.addEventListener('click', e => {
    const t = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!t) { if (e.target === panel) closeTournament(); return; }
    e.preventDefault(); e.stopPropagation();
    if (t.id === 'tnClose') return closeTournament();
    if (t.dataset.sort) { sort = t.dataset.sort; board = null; render(); load(); return; }
    if (t.dataset.cos) { const tab = t.dataset.cos; closeTournament(); import('./cosShop.js').then(m => { m.openCosShop(from === 'town' ? 'town' : 'title'); try { const b = document.querySelector('#cosShop [data-tab="' + tab + '"]'); if (b) b.click(); } catch (x) { /* tab */ } }).catch(x => console.warn('cos', x)); return; }
  });
  onTnChange(() => { if (isOpen()) render(); });
  return panel;
}
export const isOpen = () => !!(panel && panel.classList.contains('on'));
export function openTournament(f) {
  from = f || 'title'; ensure(); panel.classList.add('on'); document.body.classList.add('tnopen');
  render(); load(); try { flushTn('panel'); } catch (e) { /* ignore */ }
  clearInterval(tick); tick = setInterval(() => { if (!isOpen()) return clearInterval(tick); paintClock(); }, 1000);
}
export function closeTournament() { if (!panel) return; panel.classList.remove('on'); document.body.classList.remove('tnopen'); clearInterval(tick); }

async function load() {
  const tok = ++loadTok; boardErr = '';
  try { const d = await topTn(sort); if (tok !== loadTok) return; board = d; boardAt = Date.now(); }
  catch (e) { if (tok !== loadTok) return; boardErr = (e && e.message) || 'Try again later.'; }
  if (isOpen()) render();
}

function clockText() {
  const W = weekendAt();
  return W.live ? { live: true, lab: 'LIVE NOW', txt: 'Ends in ' + fmtLeft(W.endMs - Date.now()), sub: 'Fri 6 PM – Sun 11:59 PM ET' }
    : { live: false, lab: 'NEXT WEEKEND', txt: 'Starts in ' + fmtLeft(W.startMs - Date.now()), sub: 'Fri 6 PM – Sun 11:59 PM ET' };
}
function paintClock() { const c = panel && panel.querySelector('#tnClock'); if (c) c.textContent = clockText().txt; }

function rowsHTML() {
  if (boardErr) return `<div class="tnEmpty">Can't load the board right now.<br><small>${esc(boardErr)}</small></div>`;
  if (!board) return '<div class="tnEmpty">Loading the Top 10…</div>';
  const rows = board.rows || [];
  if (!rows.length) return '<div class="tnEmpty">No scores yet this weekend.<br><small>Kill zombies in Quiet Falls or Survival to take #1.</small></div>';
  return rows.slice(0, 10).map(r => {
    const rk = r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : '#' + r.rank;
    return `<div class="tnRow ${r.me ? 'me' : ''}"><span class="tnRk">${rk}</span><span class="tnNm">${esc(r.name || 'Survivor')}${r.me ? ' <i>YOU</i>' : ''}</span><span class="tnK">${num(r.kills)}</span><span class="tnS">${num(r.best_streak)}</span></div>`;
  }).join('');
}
function trophyCard(id, s) {
  const it = itemOf(id); if (!it) return '';
  const own = ownsItem(s, id); const tab = it.slot === 's' ? 'skins' : 'gear';
  const kind = it.slot === 's' ? 'Weapon skin · every gun, 1st & 3rd person' : it.slot === 'h' ? 'Hat · seen by everyone online' : 'Outfit · seen by everyone online';
  let ic = ''; try { ic = (window.__atqCosIcon && window.__atqCosIcon(it)) || ''; } catch (e) { ic = ''; }
  return `<div class="tnTro ${own ? 'on' : ''}" data-id="${id}"><div class="tnTic">${ic}</div><div class="tnTtx"><b>${esc(it.name)}</b><span>${kind}</span></div>${own ? `<button type="button" class="tnEq" data-cos="${tab}">Equip</button>` : '<span class="tnLock">🔒 Locked</span>'}</div>`;
}
function render() {
  if (!panel) return;
  const st = stats(); const c = clockText(); const s = save();
  const me = board && board.me; const live = c.live;
  const unlocked = TROPHY_IDS.every(id => ownsItem(s, id));
  const pct = Math.min(100, Math.round((st.kills | 0) / MILESTONE * 100));
  const tr = trophyState();
  const myRank = me ? '#' + me.rank : (live && (st.kills | 0) > 0 ? (st.pending ? 'Syncing…' : '—') : '—');
  const body = panel.querySelector('.tnLb'); const keep = body ? body.scrollTop : 0; const side = panel.querySelector('.tnSide'); const keep2 = side ? side.scrollTop : 0;
  panel.innerHTML = `<div class="tnCard0">
    <div class="tnHead"><span class="tnCup" aria-hidden="true">🏆</span><div class="tnTi"><h2>Weekend Survival Tournament</h2><span class="tnSub">Quiet Falls (Online) + Survival · ${c.sub}</span></div>
      <div class="tnClockBox ${live ? 'live' : ''}"><i>${c.lab}</i><b id="tnClock">${c.txt}</b></div><button type="button" id="tnClose" aria-label="Close">✕</button></div>
    <div class="tnMain">
      <div class="tnBoard">
        <div class="tnTabs"><button type="button" data-sort="kills" class="${sort === 'kills' ? 'on' : ''}">Most Zombie Kills</button><button type="button" data-sort="streak" class="${sort === 'streak' ? 'on' : ''}">Longest No-Death Streak</button></div>
        <div class="tnRow tnTh"><span class="tnRk">Rank</span><span class="tnNm">Player</span><span class="tnK">Kills</span><span class="tnS">Best streak</span></div>
        <div class="tnLb">${rowsHTML()}</div>
      </div>
      <div class="tnSide">
        <div class="tnMe"><div class="tnMeH">Your weekend</div>
          <div class="tnStats"><div><b>${esc(myRank)}</b><span>Rank</span></div><div><b>${num(me ? Math.max(me.kills, st.kills) : st.kills)}</b><span>Kills</span></div><div><b>${num(st.streak)}</b><span>Streak now</span></div><div><b>${num(me ? Math.max(me.best_streak, st.best) : st.best)}</b><span>Best streak</span></div></div>
          <div class="tnBar" aria-label="Milestone progress"><i style="width:${pct}%"></i><span>${unlocked ? 'Trophies unlocked!' : num(Math.min(st.kills, MILESTONE)) + ' / ' + MILESTONE + ' kills · Weekend Milestone'}</span></div>
        </div>
        <div class="tnTroH">Exclusive Trophy Rewards <small>not sold in the shop</small></div>
        <p class="tnHow">Unlock all three by finishing <b>Top ${TOP_N}</b> or hitting the <b>${MILESTONE}-kill Weekend Milestone</b>${unlocked && tr && tr.why ? ' · <b class="ok">Unlocked ✓</b>' : ''}</p>
        ${TROPHY_IDS.map(id => trophyCard(id, s)).join('')}
        ${live ? '' : '<p class="tnHow">No tournament right now. The next one opens Friday at 6 PM ET.</p>'}
      </div>
    </div></div>`;
  const nb = panel.querySelector('.tnLb'); if (nb && keep) nb.scrollTop = keep; const ns = panel.querySelector('.tnSide'); if (ns && keep2) ns.scrollTop = keep2;
}

// ---------- title menu button + live badge ----------
function paintBadges() {
  const W = weekendAt();
  for (const b of document.querySelectorAll('[data-tn-badge]')) { b.hidden = false; b.textContent = W.live ? 'LIVE · ' + shortLeft(W.endMs - Date.now()) : 'in ' + shortLeft(W.startMs - Date.now()); b.classList.toggle('live', W.live); }
  const hero = document.getElementById('tnHeroChip'); if (hero) hero.hidden = !W.live;
}

const CSS = `
#tnPanel{position:fixed;inset:0;z-index:122;display:none;align-items:center;justify-content:center;background:rgba(2,6,4,.88);padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));box-sizing:border-box}
#tnPanel.on{display:flex}
#tnPanel .tnCard0{width:min(900px,100%);height:min(560px,100%);display:flex;flex-direction:column;gap:6px;background:linear-gradient(165deg,rgba(40,30,8,.98),rgba(10,16,11,.98) 45%);border:1px solid #c9a227;border-radius:14px;padding:8px 12px;box-sizing:border-box;color:#f2efe2;box-shadow:0 10px 36px #000b;font-family:system-ui,sans-serif}
#tnPanel .tnHead{display:flex;align-items:center;gap:9px;min-width:0}
#tnPanel .tnCup{font-size:24px;line-height:1}
#tnPanel .tnTi{flex:1;min-width:0;display:flex;flex-direction:column}
#tnPanel h2{margin:0;color:#ffd34a;font:800 17px/1.15 system-ui,sans-serif;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tnPanel .tnSub{font:12px/1.2 system-ui,sans-serif;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tnPanel .tnClockBox{display:flex;flex-direction:column;align-items:flex-end;padding:3px 10px;border-radius:10px;border:1px solid #6b5a26;background:rgba(0,0,0,.35);flex:none}
#tnPanel .tnClockBox i{font:900 9.5px system-ui,sans-serif;font-style:normal;letter-spacing:.08em;color:#cfc6a8}
#tnPanel .tnClockBox.live i{color:#ff5a4a}
#tnPanel .tnClockBox.live i::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff3b30;margin-right:5px;vertical-align:1px;animation:tnPulse 1.2s infinite}
@keyframes tnPulse{50%{opacity:.25}}
#tnPanel .tnClockBox b{font:800 15px/1.2 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:#fff}
#tnPanel #tnClose{width:44px;height:40px;min-height:0;margin:0;padding:0;border-radius:10px;border:1px solid #6b5a26;background:rgba(0,0,0,.3);color:#f2efe2;font:700 18px system-ui;cursor:pointer;flex:none}
#tnPanel .tnMain{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:10px}
#tnPanel .tnBoard{display:flex;flex-direction:column;min-height:0;min-width:0;background:rgba(0,0,0,.28);border:1px solid #3d3416;border-radius:11px;padding:6px}
#tnPanel .tnTabs{display:flex;gap:5px;margin-bottom:4px}
#tnPanel .tnTabs button{flex:1;min-width:0;margin:0;min-height:32px;padding:2px 6px;border-radius:8px;border:1px solid #6b5a26;background:rgba(0,0,0,.3);color:#e9e1c4;font:700 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tnPanel .tnTabs button.on{background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;border-color:#ffd34a}
#tnPanel .tnLb{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch}
#tnPanel .tnRow{display:grid;grid-template-columns:40px minmax(0,1fr) 52px 70px;align-items:center;gap:4px;padding:2px 6px;min-height:22px;border-radius:6px;font:600 12.5px/1.2 system-ui,sans-serif}
#tnPanel .tnRow:nth-child(odd):not(.tnTh){background:rgba(255,255,255,.04)}
#tnPanel .tnRow.me{background:rgba(255,211,74,.16)!important;box-shadow:0 0 0 1px #c9a22788 inset}
#tnPanel .tnTh{font:800 10px system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;opacity:.65;min-height:16px}
#tnPanel .tnRk{text-align:center}
#tnPanel .tnNm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tnPanel .tnNm i{font:900 9px system-ui;font-style:normal;background:#ffd34a;color:#1b1404;border-radius:999px;padding:1px 5px;margin-left:3px;vertical-align:1px}
#tnPanel .tnK,#tnPanel .tnS{text-align:right;font-variant-numeric:tabular-nums}
#tnPanel .tnK{color:#ffd34a;font-weight:800}
#tnPanel .tnEmpty{padding:18px 8px;text-align:center;font:13px/1.4 system-ui,sans-serif;opacity:.8}
#tnPanel .tnSide{min-height:0;min-width:0;overflow:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:5px;padding-right:2px}
#tnPanel .tnMe{background:rgba(0,0,0,.3);border:1px solid #3d3416;border-radius:11px;padding:6px 8px}
#tnPanel .tnMeH,#tnPanel .tnTroH{font:800 11px system-ui,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:#7fd49a}
#tnPanel .tnTroH small{font:600 10px system-ui;text-transform:none;letter-spacing:0;opacity:.7;margin-left:4px;color:#e9e1c4}
#tnPanel .tnStats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:3px 0 5px}
#tnPanel .tnStats div{display:flex;flex-direction:column;align-items:center;min-width:0}
#tnPanel .tnStats b{font:800 16px/1.15 system-ui,sans-serif;color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
#tnPanel .tnStats span{font:10.5px system-ui,sans-serif;opacity:.7;white-space:nowrap}
#tnPanel .tnBar{position:relative;height:18px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;border:1px solid #6b5a26}
#tnPanel .tnBar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#c9a227,#ffd34a)}
#tnPanel .tnBar span{position:relative;display:block;text-align:center;font:800 10.5px/16px system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px #000}
#tnPanel .tnHow{margin:0;font:11.5px/1.3 system-ui,sans-serif;opacity:.85}
#tnPanel .tnHow .ok{color:#9be37a}
#tnPanel .tnTro{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:10px;border:1px solid #6b5a26;background:rgba(0,0,0,.28);min-width:0}
#tnPanel .tnTro.on{border-color:#ffd34a;background:linear-gradient(90deg,rgba(201,162,39,.22),rgba(0,0,0,.28))}
#tnPanel .tnTic{width:64px;height:36px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:7px;background:radial-gradient(circle,rgba(255,230,160,.22),rgba(255,230,160,.03) 70%)}
#tnPanel .tnTic svg,#tnPanel .tnTic img{max-width:100%;max-height:100%}
#tnPanel .tnTtx{flex:1;min-width:0;display:flex;flex-direction:column}
#tnPanel .tnTtx b{font:800 12.5px/1.2 system-ui,sans-serif;color:#ffe9a8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tnPanel .tnTtx span{font:10.5px/1.2 system-ui,sans-serif;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tnPanel .tnLock{flex:none;font:800 11px system-ui,sans-serif;color:#cfc6a8;opacity:.85}
#tnPanel .tnEq{flex:none;width:auto;margin:0;min-height:32px;padding:2px 12px;border-radius:8px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 12px system-ui,sans-serif;cursor:pointer}
@media (max-height:430px){#tnPanel .tnCard0{padding:6px 10px;gap:5px}#tnPanel h2{font-size:15px}#tnPanel .tnSub{font-size:11px}#tnPanel .tnClockBox b{font-size:14px}#tnPanel .tnRow{min-height:21px;font-size:12px}#tnPanel .tnTic{height:32px}}
#title .tnbadge{display:inline-block;vertical-align:1px;margin-left:4px;height:16px;padding:0 6px;border-radius:8px;background:#3a3420;color:#ffe9a8;font:800 10px/16px system-ui,sans-serif;letter-spacing:.02em;text-transform:none;box-shadow:none;white-space:nowrap;opacity:1}
#title .tnbadge.live{background:#c0262d;color:#fff}
#title .tnbadge[hidden]{display:none}
#title #btnTourney{position:relative;grid-column:1/-1}
#title .tnHeroChip{position:absolute;right:10px;top:50%;transform:translateY(-50%);padding:2px 7px;border-radius:999px;background:#ffd34a;color:#1b1404;font:900 10px/1.3 system-ui,sans-serif;letter-spacing:.04em;pointer-events:none}
#title .tnHeroChip[hidden]{display:none}
#title #btnOnline{position:relative}
`;

export function initTournamentUi() {
  if (document.getElementById('tn-css')) return;
  const st = document.createElement('style'); st.id = 'tn-css'; st.textContent = landCss(CSS); document.head.appendChild(st);
  const btn = document.getElementById('btnTourney');
  if (btn) btn.addEventListener('click', e => { e.preventDefault(); openTournament('title'); });
  const hero = document.getElementById('btnOnline');
  if (hero && !document.getElementById('tnHeroChip')) { const c = document.createElement('span'); c.id = 'tnHeroChip'; c.className = 'tnHeroChip'; c.textContent = '🏆 LIVE'; c.hidden = true; hero.appendChild(c); }
  paintBadges(); setInterval(paintBadges, 30000);
  addEventListener('atq:tntrophy', () => { try { const t = window.__atq && window.__atq.toast; const msg = '🏆 Tournament Trophies unlocked! Equip them in the Cosmetics Shop.'; if (window.__mpTown && window.__mpTown.toast) window.__mpTown.toast(msg, 4); else if (t) t(msg); } catch (e) { /* toast */ } if (isOpen()) render(); });
  import('./cosShop.js').then(m => { window.__atqCosIcon = m.cosIcon; }).catch(() => {});
  window.__atqTn = Object.assign(window.__atqTn || {}, { open: openTournament, close: closeTournament, isOpen });
}
