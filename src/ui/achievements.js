// AQG-139 Achievements & Milestone Trophies: 43 lifetime trophies (12 original + 31 AQG-META) across Story, Survival, Quiet Falls, Prop Hunt and the Season Pass.
// Progress comes from the same counters as Weekly Challenges (window 'atq:stat' events) plus a few town hooks
// (supply drop, clanmate revive, Most Wanted bounty, boss kill, Keem Family Farm visit).
// Unlock -> "Trophy Unlocked!" banner. Claim -> cash into the ONE shared wallet, once per trophy (claim is written before paying,
// re-read from storage first, and merged into the Google cloud save so it stays claimed on every device). No server writes of its own.
import { defaultSave, loadSave, writeSave } from '../game/data.js';
import { ACH, ACH_BY_ID, ACH_KEY, ACH_TOTAL, STATS, normAch, syncAch, progOf, readyIds } from './achCore.js';
import { landCss } from './landCss.js';

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + (n | 0).toLocaleString('en-US');
const FARM_R = { x0: 505 - 12, x1: 675 + 12, z0: -600 - 12, z1: -440 + 12 }; // = farm.js FARM_RECT (+ margin), Keem Family Farm (Safe Haven)
let gid = 0;
const TROPHY = (cls = '') => { const g = 'achG' + (++gid); return `<svg class="achSvg ${cls}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset=".55" stop-color="#f2b92a"/><stop offset="1" stop-color="#b9781a"/></linearGradient></defs><path d="M18 8h28v6h10v6c0 9-6 15-13 16-2 4-5 7-8 8v6h8v6H21v-6h8v-6c-3-1-6-4-8-8-7-1-13-7-13-16v-6h10zm-4 12v1c0 5 3 8 6 9-1-3-2-6-2-10zm36 0h-4c0 4-1 7-2 10 3-1 6-4 6-9z" fill="url(#${g})" stroke="#5a3a08" stroke-width="1.6" stroke-linejoin="round"/><path d="M27 17l2.2 4.4 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7z" fill="#fff6c8" opacity=".9" transform="translate(5 -1)"/></svg>`; };

// ---------- state ----------
function read() { try { return normAch(JSON.parse(LSo().getItem(ACH_KEY) || 'null')); } catch (e) { return normAch(null); } }
function write(d) { d.at = Date.now(); try { LSo().setItem(ACH_KEY, JSON.stringify(d)); } catch (e) { /* private mode */ } }
export function getAch() { return read(); }

/** Add to a lifetime stat (or raise it to `max`). Unlocks pop the Trophy banner. */
export function achBump(stat, n = 1, opt = {}) {
  if (!STATS.includes(stat)) return [];
  const d = read(); const before = d.st[stat] || 0;
  const v = opt.max != null ? Math.max(before, Math.floor(+opt.max || 0)) : before + Math.max(0, Math.floor(+n || 0));
  if (v === before) return [];
  d.st[stat] = v; const got = syncAch(d); write(d);
  for (const id of got) trophyToast(id);
  render(); return got;
}

// one-time catch-up from counters the game already kept (weekly lifetime stats from AQG-118, story kill count)
function backfill() {
  const d = read(); let ch = false;
  const up = (k, v) => { v = Math.floor(+v || 0); if (v > (d.st[k] || 0)) { d.st[k] = v; ch = true; } };
  try { const wk = JSON.parse(LSo().getItem('atq.weekly.v1') || 'null'); const L = (wk && wk.pt && wk.pt.life) || {}; for (const k of ['kills', 'headshots', 'nights', 'loot', 'jobs']) up(k, L[k]); if ((+L.farmKills || 0) > 0) up('farm', 1); } catch (e) { /* weekly */ }
  try { const s = loadSave(LSo()); if (s) up('kills', s.kills); } catch (e) { /* save */ }
  const got = syncAch(d); if (ch || got.length) write(d);
  if (got.length) setTimeout(() => { got.slice(0, 3).forEach(trophyToast); if (got.length > 3) summaryToast(got.length - 3); }, 2500);
}

// ---------- shared wallet (same wallet as Weekly Challenges / Daily Rewards) ----------
function townApi() { try { const T = window.__mpTown; return T && document.body.classList.contains('mptown') && T.bag ? T : null; } catch (e) { return null; } }
function walletCash() { const T = townApi(); if (T) return T.bag.count('cash') | 0; const s = (window.__atq && window.__atq.save) || loadSave(LSo()) || defaultSave(); return s.cash | 0; }
function payCash(n) {
  const T = townApi();
  if (T) { T.bag.add('cash', n); try { T.syncBagToSave && T.syncBagToSave(); } catch (e) { /* sync */ } return T.bag.count('cash') | 0; }
  const s = (window.__atq && window.__atq.save) || loadSave(LSo()) || defaultSave();
  s.cash = (s.cash | 0) + n; writeSave(LSo(), s);
  try { const g = window.__atq && window.__atq.game; if (g && g.save && g.save !== s) g.save.cash = s.cash; } catch (e) { /* ignore */ }
  try { const sc = document.getElementById('shopCash'); if (sc) sc.innerHTML = 'Cash: $' + s.cash + '  ·  Level ' + (s.level || 1); const pc = document.getElementById('profCash'); if (pc) pc.textContent = '$' + s.cash; } catch (e) { /* ignore */ }
  return s.cash;
}
const sfx = k => { try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui(k); } catch (e) { /* sfx */ } };

/** Claim one unlocked trophy. Re-reads storage and marks it claimed BEFORE paying, so taps / tabs / reloads can never pay twice. */
export function claimAch(id) {
  const d = read(); const a = ACH_BY_ID[id];
  if (!a || !d.un[id] || d.cl[id]) return 0;
  d.cl[id] = Date.now(); write(d);
  const cash = payCash(a.reward);
  note('+' + money(a.reward) + ' · ' + a.name + ' · wallet ' + money(cash));
  sfx('confirm'); render(); return a.reward;
}
export function claimAllAch() {
  const d = read(); const ids = readyIds(d); if (!ids.length) return 0;
  let sum = 0; const now = Date.now();
  for (const id of ids) { d.cl[id] = now; sum += ACH_BY_ID[id].reward; }
  write(d); const cash = payCash(sum);
  note('+' + money(sum) + ' · ' + ids.length + ' troph' + (ids.length > 1 ? 'ies' : 'y') + ' claimed · wallet ' + money(cash));
  sfx('confirm'); render(); return sum;
}

// ---------- "Trophy Unlocked!" banner (top centre, queued, never blocks touch) ----------
let tq = [], tEl = null, tBusy = false;
export function trophyToast(id) { /* AQG-META: exported for unlockAchievement */ const a = ACH_BY_ID[id]; if (!a) return; tq.push({ a }); pump(); }
function summaryToast(n) { tq.push({ more: n }); pump(); }
function pump() {
  if (tBusy || !tq.length || !document.body) return; tBusy = true;
  const it = tq.shift();
  if (!tEl) { tEl = document.createElement('div'); tEl.id = 'achToast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl); }
  tEl.innerHTML = it.a
    ? `<div class="atIco">${TROPHY()}</div><div class="atTx"><div class="atK">Trophy Unlocked!</div><div class="atN">${esc(it.a.name)}</div><div class="atS">${esc(it.a.how)}</div></div><div class="atR">+${money(it.a.reward)}<small>Claim in Achievements</small></div>`
    : `<div class="atIco">${TROPHY()}</div><div class="atTx"><div class="atK">Trophies Unlocked!</div><div class="atN">+${it.more} more</div><div class="atS">Open Achievements to claim</div></div>`;
  tEl.className = ''; void tEl.offsetWidth; tEl.className = 'on';
  if (it.a) sfx('confirm');
  setTimeout(() => { if (tEl) tEl.className = 'off'; setTimeout(() => { tBusy = false; pump(); }, 380); }, 3800);
}
let nEl = null, nTm = 0;
function note(msg) {
  if (!document.body) return;
  if (!nEl) { nEl = document.createElement('div'); nEl.id = 'achNote'; document.body.appendChild(nEl); }
  nEl.textContent = msg; nEl.className = 'on'; clearTimeout(nTm); nTm = setTimeout(() => { if (nEl) nEl.className = ''; }, 2600);
}

// ---------- panel ----------
let panel = null;
function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'achPanel';
  panel.innerHTML = `<div class="achCard" role="dialog" aria-label="Achievements"><div class="achHead"><div class="achHL">${TROPHY('big')}<div><h2>Achievements</h2><p class="achSub" id="achSub"></p></div></div><div class="achHR"><div class="achCount" id="achCount"></div><div class="achCash" id="achCash"></div></div></div>
    <div class="achBarAll"><i id="achAllBar"></i></div><div class="achGrid" id="achGrid"></div>
    <div class="achFoot"><span class="achNoteTx">Each trophy pays once into your shared wallet · Story, Survival and Quiet Falls</span><div class="achBtns"><button type="button" class="achAll" id="achClaimAll">Claim All</button><button type="button" class="back primary" id="achBack">Back</button></div></div></div>`;
  document.body.appendChild(panel);
  panel.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-ach]'); if (b) { e.preventDefault(); claimAch(b.getAttribute('data-ach')); return; }
    if (e.target.id === 'achClaimAll') { e.preventDefault(); claimAllAch(); return; }
    if (e.target.id === 'achBack' || e.target === panel) closeAch();
  });
  return panel;
}
export function openAch() { ensurePanel(); render(); panel.classList.add('on'); }
export function closeAch() { if (panel) panel.classList.remove('on'); }
export const achOpen = () => !!(panel && panel.classList.contains('on'));

function render() {
  const d = read(); const un = ACH.filter(a => d.un[a.id]).length, ready = readyIds(d);
  document.querySelectorAll('.achBadge').forEach(b => { b.textContent = ready.length ? String(ready.length) : ''; b.classList.toggle('on', !!ready.length); });
  const sub = document.getElementById('achPaneTxt'); if (sub) sub.textContent = ready.length ? ready.length + ' to claim' : un + '/' + ACH.length + ' trophies';
  if (!panel) return;
  panel.querySelector('#achSub').textContent = 'Lifetime trophies · Story · Survival · Quiet Falls';
  panel.querySelector('#achCount').innerHTML = '<b>' + un + '</b> / ' + ACH.length + ' unlocked';
  panel.querySelector('#achCash').innerHTML = 'Wallet <b>' + money(walletCash()) + '</b>';
  panel.querySelector('#achAllBar').style.width = Math.round(un / ACH.length * 100) + '%';
  panel.querySelector('#achGrid').innerHTML = ACH.map(a => {
    const got = !!d.un[a.id], paid = !!d.cl[a.id], p = progOf(a, d), pct = Math.round(p / a.need * 100);
    const act = paid ? '<span class="achDone">✓ Claimed</span>' : got ? `<button type="button" class="achClaim" data-ach="${esc(a.id)}">Claim ${money(a.reward)}</button>` : `<span class="achRew">${money(a.reward)}</span>`;
    return `<div class="achRow${got ? ' got' : ' locked'}${paid ? ' paid' : ''}" data-id="${esc(a.id)}"><div class="achIco">${TROPHY(got ? '' : 'dim')}</div><div class="achMain"><div class="achTop"><b>${esc(a.name)}</b>${got ? '' : `<span>${p} / ${a.need}</span>`}</div>
      <div class="achBar"><i style="width:${pct}%"></i></div><div class="achMeta" title="${esc(a.mode)}">${esc(a.how)}</div></div><div class="achAct">${act}</div></div>`;
  }).join('');
  const all = panel.querySelector('#achClaimAll'); const sum = ready.reduce((n, id) => n + ACH_BY_ID[id].reward, 0);
  all.disabled = !ready.length; all.textContent = ready.length ? 'Claim All ' + money(sum) : 'Claim All';
}
export const renderAch = () => render();

const CSS = `
#achPanel{position:fixed;inset:0;z-index:96;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.84);padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
#achPanel.on{display:flex}
#achPanel .achCard{width:min(860px,96vw);max-height:100%;display:flex;flex-direction:column;background:linear-gradient(180deg,rgba(14,26,16,.98),rgba(8,18,12,.98));border:1px solid #6b5620;border-radius:12px;padding:9px 12px;box-sizing:border-box;color:#e6efe8;box-shadow:0 8px 30px #000a}
#achPanel .achHead{display:flex;justify-content:space-between;align-items:center;gap:10px}
#achPanel .achHL{display:flex;align-items:center;gap:8px;min-width:0}
#achPanel h2{margin:0;color:#ffd34a;letter-spacing:.08em;font-size:18px;text-transform:uppercase}
#achPanel .achSub{margin:1px 0 0;font:11px system-ui;opacity:.75}
#achPanel .achHR{display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
#achPanel .achCount,#achPanel .achCash{font:12px system-ui;white-space:nowrap;padding:4px 9px;border-radius:999px;background:#0007;border:1px solid #3a3216}
#achPanel .achCount b{color:#ffd34a;font-size:13px}
#achPanel .achCash b{color:#9be37a;font-size:13px}
#achPanel .achBarAll{height:4px;border-radius:3px;background:#0008;overflow:hidden;margin:6px 0}
#achPanel .achBarAll i{display:block;height:100%;background:linear-gradient(90deg,#b9781a,#ffd34a);transition:width .3s}
#achPanel .achGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:5px;overflow-y:auto;min-height:0;flex:1;-webkit-overflow-scrolling:touch}
#achPanel .achRow{display:flex;align-items:center;gap:7px;padding:5px 7px;border-radius:9px;background:rgba(0,0,0,.3);border:1px solid #23331f;min-width:0}
#achPanel .achRow.got{border-color:#ffd34a;background:rgba(110,84,18,.26)}
#achPanel .achRow.paid{border-color:#3d5a2a;background:rgba(47,107,69,.16)}
#achPanel .achIco{width:30px;height:30px;flex-shrink:0}
#achPanel .achSvg{width:100%;height:100%;display:block}
#achPanel .achSvg.dim{filter:grayscale(1) brightness(.55);opacity:.7}
#achPanel .achSvg.big{width:30px;height:30px}
#achPanel .achMain{flex:1;min-width:0}
#achPanel .achTop{display:flex;justify-content:space-between;gap:6px;font:600 12.5px/1.2 system-ui}
#achPanel .achTop b{font-weight:750;color:#ffe9a8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#achPanel .achRow.locked .achTop b{color:#d8e4da}
#achPanel .achTop span{white-space:nowrap;opacity:.9}
#achPanel .achBar{height:5px;border-radius:4px;background:#0008;overflow:hidden;margin:3px 0 2px}
#achPanel .achBar i{display:block;height:100%;background:linear-gradient(90deg,#2f6b45,#7fd49a);transition:width .3s}
#achPanel .achRow.got .achBar i{background:linear-gradient(90deg,#b9781a,#ffd34a)}
#achPanel .achMeta{font:10.5px/1.2 system-ui;opacity:.72;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#achPanel .achAct{flex-shrink:0}
#achPanel .achRew{font:700 12.5px system-ui;color:#ffd34a;opacity:.85}
#achPanel .achDone{font:700 11.5px system-ui;color:#7fd49a}
#achPanel .achClaim{min-height:54px;min-width:54px;padding:4px 12px;border-radius:8px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 14px system-ui;cursor:pointer;margin:0;width:auto;flex-shrink:0} /* AQG-META: tap targets at least 54px */
#achPanel .achFoot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:7px;flex-shrink:0}
#achPanel .achNoteTx{font:10.5px system-ui;opacity:.65}
#achPanel .achBtns{display:flex;gap:8px;flex-shrink:0}
#achPanel .achAll{min-height:54px;min-width:54px;margin:0;width:auto;padding:6px 16px;border-radius:8px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 15px system-ui;cursor:pointer;flex-shrink:0}
#achPanel .achAll:disabled{opacity:.4;cursor:default}
#achPanel .achFoot .back{min-height:54px;min-width:54px;margin:0;width:auto;font:700 16px system-ui;color:#eafff0;background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));border:1px solid #7fd49a;border-radius:8px;padding:6px 18px;cursor:pointer;flex-shrink:0}
@media (max-height:430px){#achPanel .achCard{padding:7px 10px}#achPanel h2{font-size:16px}#achPanel .achFoot{margin-top:5px}}
@media (max-width:560px){#achPanel .achNoteTx{display:none}}
#achToast{position:fixed;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 6px);transform:translate(-50%,-140%);z-index:99;display:flex;align-items:center;gap:10px;min-width:min(380px,70vw);max-width:min(470px,74vw);padding:7px 14px 7px 9px;border-radius:14px;background:linear-gradient(180deg,rgba(40,30,6,.96),rgba(18,14,4,.96));border:1.5px solid #ffd34a;box-shadow:0 6px 24px #000b,0 0 18px rgba(255,211,74,.35);color:#fff3cf;pointer-events:none;opacity:0;transition:transform .35s cubic-bezier(.2,1.3,.4,1),opacity .3s;box-sizing:border-box}
#achToast.on{transform:translate(-50%,0);opacity:1}
#achToast.off{transform:translate(-50%,-140%);opacity:0}
#achToast .atIco{width:40px;height:40px;flex-shrink:0;filter:drop-shadow(0 0 6px rgba(255,211,74,.6))}
#achToast .achSvg{width:100%;height:100%;display:block}
#achToast .atTx{flex:1;min-width:0}
#achToast .atK{font:800 10.5px/1.1 system-ui;letter-spacing:.14em;text-transform:uppercase;color:#ffd34a}
#achToast .atN{font:800 16px/1.2 system-ui;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#achToast .atS{font:11px/1.2 system-ui;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#achToast .atR{flex-shrink:0;text-align:right;font:900 17px/1.1 system-ui;color:#9be37a}
#achToast .atR small{display:block;font:600 9.5px system-ui;color:#e8dcb0;opacity:.8;margin-top:2px}
#achNote{position:fixed;left:50%;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 8px);transform:translate(-50%,8px);z-index:99;max-width:min(70vw,460px);padding:5px 12px;border-radius:999px;background:rgba(6,20,12,.94);border:1px solid #9be37a;color:#d9ffd0;font:650 12px/1.25 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#achNote.on{opacity:1;transform:translate(-50%,0)}
.achBadge{display:none;position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#ffd34a;color:#1b1404;font:800 11px/18px system-ui;text-align:center;box-sizing:border-box}
.achBadge.on{display:block}
#btnAch{position:relative}
`;

// ---------- entry points ----------
function injectButtons() {
  const pane = document.getElementById('paneOnline');
  if (pane && !document.getElementById('btnAch')) {
    const b = document.createElement('button'); b.id = 'btnAch'; b.type = 'button';
    b.innerHTML = 'Achievements<small id="achPaneTxt">' + ACH.length + ' trophies</small><span class="achBadge"></span>';
    const after = document.getElementById('btnWeekly') || document.getElementById('btnRewards') || document.getElementById('btnDailies');
    if (after && after.nextSibling) pane.insertBefore(b, after.nextSibling); else pane.appendChild(b);
    b.addEventListener('click', () => openAch());
  }
}

// ---------- town hooks (polled, read-only): Keem Family Farm visit ----------
function watchTown() {
  setInterval(() => {
    const T = townApi(); if (!T) return; const me = T.me || {};
    if (me.x > FARM_R.x0 && me.x < FARM_R.x1 && me.z > FARM_R.z0 && me.z < FARM_R.z1 && !(read().st.farm > 0)) achBump('farm', 0, { max: 1 });
  }, 1000);
}

export function initAchievements() {
  if (document.getElementById('ach-css')) return;
  const st = document.createElement('style'); st.id = 'ach-css'; st.textContent = landCss(CSS); /* v1.9.209 QA: rotated-portrait copy, see landCss.js */ document.head.appendChild(st);
  injectButtons(); backfill(); render();
  // counters shared with Weekly Challenges (kills, headshots, nights, loot, jobs) and one-off town events (drops, revives, bounties, bosses, farm)
  addEventListener('atq:stat', ev => { const x = (ev && ev.detail) || {}; try { achBump(x.type, x.n, x.max != null ? { max: x.max } : {}); } catch (e) { /* ach */ } });
  watchTown();
  addEventListener('storage', e => { if (e.key === ACH_KEY) render(); });
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqAch = { get: getAch, bump: achBump, claim: claimAch, claimAll: claimAllAch, open: openAch, close: closeAch, render, ACH, total: ACH_TOTAL };
  }
}
