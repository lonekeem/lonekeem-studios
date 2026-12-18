// v1.9.164 Weekly Challenges: 6 challenges a week (same set for everyone, new set Mondays 12:00 AM New York time).
// Progress is local (atq.weekly.v1) and rides along with the existing cloud save for Google accounts (own-row RLS profile_save).
// Rewards go into the ONE shared wallet (story / Survival / town cash). Each challenge can be claimed once per week.
// No server writes of its own, no scores posted, no lobby traffic.
import { defaultSave, loadSave, writeSave } from '../game/data.js';
import { rankEvent } from './ranks.js'; // AQG-127 career XP rides the same event funnel
import { weekKey, resetText, freshState, defOf, fmtProg, mergeWeekly, POOL, CHAMP_NEED, CHAMP_REWARD, TITLES, TITLE_BY_ID, titleName, freshTitles, syncTitles, titleProg } from './weeklyCore.js';

export const WEEKLY_KEY = 'atq.weekly.v1';
const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ISLES = [['heron', 1000, 1360, -280, 280], ['otter', -1340, -980, -220, 220], ['gull', -240, 240, 920, 1180], ['cinder', -280, 320, -1180, -940]]; // = islands.js ISLAND_LANDS
const ISLE_NAME = { heron: 'Heron Isle', otter: 'Otter Cay', gull: 'Gull Rock', cinder: 'Cinder Key' };

let state = null;
function read() { try { return JSON.parse(LSo().getItem(WEEKLY_KEY) || 'null'); } catch (e) { return null; } }
function load() {
  const wk = weekKey();
  let d = read();
  const valid = d && d.week === wk && Array.isArray(d.items) && d.items.length && d.items.every(it => it && defOf(it.id));
  if (!valid) { const pt = d && d.pt; d = freshState(wk); if (pt) d.pt = pt; write(d); } // AQG-118: titles + lifetime stats carry over to the new week
  if (!d.pt) { d.pt = freshTitles(); }
  state = d; return d;
}
// ---------- AQG-118 titles ----------
// NOTE: load() re-reads localStorage (new object each call), so always pass the caller's own state object here.
function titles(d = load()) { const r = syncTitles(d.pt); d.pt = r.pt; return d.pt; }
function life(stat, n = 1, opt = {}) {
  if (!n && opt.max == null) return;
  const d = load(); const pt = titles(d); const before = +pt.life[stat] || 0;
  pt.life[stat] = opt.max != null ? Math.max(before, opt.max) : before + n;
  if (pt.life[stat] === before) return;
  const got = syncTitles(pt).got; write(d);
  for (const id of got) titleUnlocked(id);
  if (got.length) render();
}
function titleUnlocked(id) { const t = TITLE_BY_ID[id]; if (t) { toast('New title unlocked · ' + t.name + ' · pick it in Weekly Challenges → Titles', 'done'); try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('confirm'); } catch (e) { /* sfx */ } } }
/** Equipped title id ('' = no title shown). */
export function equippedTitle() { try { const pt = titles(); return pt.equipped && pt.unlocked.includes(pt.equipped) ? pt.equipped : ''; } catch (e) { return ''; } }
export function equipTitle(id) {
  const d = load(); const pt = titles(d);
  if (id && !(TITLE_BY_ID[id] && pt.unlocked.includes(id))) return false;
  pt.equipped = id || null; pt.eqAt = Date.now(); write(d);
  try { applyTitleToNet(); } catch (e) { /* net */ }
  render(); return true;
}
/** AQG-120: unlock a title outright (e.g. the Starter Pack's Day One Survivor). `auto` equips it only when the player never picked a title
 *  themselves (nothing equipped, or still the default Quiet Survivor with no choice recorded); eqAt = 1 so any real choice on any device still wins. */
export function grantTitle(id, auto = false) {
  if (!TITLE_BY_ID[id]) return { ok: false };
  const d = load(); const pt = titles(d); let newly = false, equipped = false;
  if (!pt.unlocked.includes(id)) { pt.unlocked.push(id); newly = true; }
  if (auto && (!pt.equipped || (pt.equipped === 'quiet_survivor' && !pt.eqAt))) { pt.equipped = id; pt.eqAt = Math.max(+pt.eqAt || 0, 1); equipped = true; }
  write(d);
  try { applyTitleToNet(); } catch (e) { /* net */ }
  try { render(); } catch (e) { /* panel */ }
  return { ok: true, newly, equipped, now: pt.equipped };
}
/** Put the equipped title on our broadcast look (rides the existing hello look only when it changes; no extra messages). */
function applyTitleToNet() {
  const T = townApi(); if (!T || !T.net || !T.net.me || !T.net.me.look) return;
  const id = equippedTitle() || null;
  if ((T.net.me.look.wtitle || null) === id) return;
  T.net.me.look.wtitle = id; try { T.net.hello(); } catch (e) { /* hello */ }
}
/** Weekly Champion bonus: finish CHAMP_NEED challenges this week -> $500 + Weekly Champion title, once per week. */
export function claimChampion() {
  const d = load(); const done = d.items.filter(x => x.done).length;
  if (done < CHAMP_NEED || (d.champ && d.champ.claimed)) return 0;
  d.champ = { claimed: true }; const pt = titles(d); pt.champs = (+pt.champs || 0) + 1; const got = syncTitles(pt).got; write(d);
  const cash = payCash(CHAMP_REWARD);
  toast('+$' + CHAMP_REWARD + ' · Weekly Champion · wallet $' + (cash | 0).toLocaleString('en-US'), 'ok');
  try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('confirm'); } catch (e) { /* sfx */ }
  setTimeout(() => { for (const id of got) titleUnlocked(id); }, 2600);
  render(); return CHAMP_REWARD;
}
function write(d) { d.at = Date.now(); state = d; try { LSo().setItem(WEEKLY_KEY, JSON.stringify(d)); } catch (e) { /* private mode */ } }
export function getWeekly() { return load(); }

// ---------- shared wallet ----------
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
/** Claim one finished challenge. Re-reads storage first so two taps / two tabs can never pay twice. */
export function claimWeekly(id) {
  const d = load(); const it = d.items.find(x => x.id === id); const def = defOf(id);
  if (!it || !def || !it.done || it.claimed) return 0;
  it.claimed = true; write(d); // mark first, then pay
  const cash = payCash(def.reward);
  toast('+$' + def.reward.toLocaleString('en-US') + ' · ' + def.label + ' · wallet $' + (cash | 0).toLocaleString('en-US'), 'ok');
  try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('confirm'); } catch (e) { /* sfx */ }
  render(); return def.reward;
}

// ---------- progress ----------
let lastToastAt = 0;
function bump(type, n = 1, opt = {}) {
  if (!n && !opt.max) return;
  try { dispatchEvent(new CustomEvent('atq:wkbump', { detail: { type, n, max: opt.max } })); } catch (e) { /* AQG-SP Survivor Pass XP */ }
  try { rankEvent(type, n, opt); } catch (e) { /* ranks */ }
  try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type, n, max: opt.max } })); } catch (e) { /* AQG-139 achievements */ }
  const d = load(); let changed = false;
  for (const it of d.items) {
    const def = defOf(it.id); if (!def || it.done) continue;
    const before = it.have || 0;
    if (def.type === 'townRun') { // AQG-118: 3 town jobs OR 5 containers
      if (type === 'jobs') it.tj = (it.tj || 0) + n; else if (type === 'loot') it.tl = (it.tl || 0) + n; else continue;
      it.have = ((it.tj || 0) >= def.jobs || (it.tl || 0) >= def.loot) ? 1 : 0;
    } else if (def.type === 'nightStay') { // AQG-118: 2 nights OR 10 minutes in Quiet Falls
      if (type === 'nights') it.tn = (it.tn || 0) + n; else if (type === 'townTime') it.ts = Math.max(it.ts || 0, (it.ts || 0) + n); else continue;
      it.have = ((it.tn || 0) >= def.nights || (it.ts || 0) >= def.secs) ? 1 : 0;
    } else {
      if (def.type !== type) continue;
      it.have = opt.max != null ? Math.max(before, opt.max) : before + n;
    }
    if (it.have >= def.need) { it.have = def.need; it.done = true; toast('Weekly challenge done · ' + def.label + ' · claim $' + def.reward + ' in Challenges', 'done'); }
    else {
      const q0 = Math.floor((before / def.need) * 4), q1 = Math.floor((it.have / def.need) * 4);
      if (q1 > q0 && q1 > 0 && Date.now() - lastToastAt > 15000) toast('Weekly · ' + def.label + ' · ' + fmtProg(def, it));
    }
    if (it.have !== before || it.done) changed = true;
  }
  if (changed) { write(d); render(); }
  // AQG-118 lifetime stats for titles
  try {
    if (['kills', 'headshots', 'nights', 'loot', 'jobs', 'farmKills'].includes(type)) life(type, n, opt);
  } catch (e) { /* titles */ }
}
export const weeklyBump = (type, n, opt) => bump(type, n, opt);
const want = type => { const d = load(); return d.items.some(it => { const def = defOf(it.id); return def && def.type === type && !it.done; }); };

// ---------- small toast (top centre, never blocks touch) ----------
let tEl = null, tTm = 0;
function toast(msg, kind) {
  lastToastAt = Date.now();
  if (!document.body) return;
  if (!tEl) { tEl = document.createElement('div'); tEl.id = 'wkToast'; document.body.appendChild(tEl); }
  tEl.innerHTML = '<span class="wki">★</span>' + esc(msg);
  tEl.className = 'on' + (kind ? ' ' + kind : '');
  clearTimeout(tTm); tTm = setTimeout(() => { if (tEl) tEl.className = ''; }, kind === 'done' ? 3600 : 2400);
}

// ---------- panel ----------
let panel = null, from = null, tab = 'ch';
function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'weekly'; panel.className = 'wkWrap';
  panel.innerHTML = `<div class="wkPanel" role="dialog" aria-label="Weekly Challenges"><div class="wkHead"><div><h2>Weekly Challenges</h2><p class="wkSub" id="wkReset"></p></div><div class="wkHeadR"><div class="wkTabs" role="tablist"><button type="button" class="wkTab on" data-tab="ch" role="tab">Challenges</button><button type="button" class="wkTab" data-tab="ti" role="tab">Titles<span class="wkTitleNow" id="wkTitleNow"></span></button><button type="button" class="wkTab wkTrophy" data-achopen="1">🏆 Trophies</button></div><div class="wkCash" id="wkCash"></div></div></div>
    <div class="wkList" id="wkList"></div><div class="wkTitles" id="wkTitles" hidden></div><div class="wkFoot"><span class="wkNote">Rewards go to your shared wallet · Story, Survival and Quiet Falls</span><button type="button" class="back primary" id="wkBack">Back</button></div></div>`;
  document.body.appendChild(panel);
  panel.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-claim]'); if (b) { e.preventDefault(); claimWeekly(b.getAttribute('data-claim')); return; }
    if (e.target.closest && e.target.closest('[data-achopen]')) { e.preventDefault(); import('./achievements.js').then(m => m.openAch()).catch(() => {}); return; } // AQG-139
    const tb = e.target.closest && e.target.closest('[data-tab]'); if (tb) { e.preventDefault(); tab = tb.getAttribute('data-tab'); render(); return; }
    if (e.target.closest && e.target.closest('[data-champ]')) { e.preventDefault(); claimChampion(); return; }
    const eq = e.target.closest && e.target.closest('[data-equip]'); if (eq) { e.preventDefault(); equipTitle(eq.getAttribute('data-equip') || null); try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('click'); } catch (x) { /* sfx */ } return; }
    if (e.target.id === 'wkBack' || e.target === panel) closeWeekly();
  });
  return panel;
}
export function openWeekly(src, t) {
  ensurePanel(); from = src || null; if (t) tab = t; render(); panel.classList.add('on');
}
export function closeWeekly() { if (panel) panel.classList.remove('on'); from = null; }
export const weeklyOpen = () => !!(panel && panel.classList.contains('on'));

function render() {
  const d = state || load();
  const done = d.items.filter(i => i.done).length, ready = d.items.filter(i => i.done && !i.claimed).length;
  document.querySelectorAll('.wkBadge').forEach(b => { b.textContent = ready ? String(ready) : ''; b.classList.toggle('on', !!ready); });
  const sub = document.getElementById('wkPaneTxt'); if (sub) sub.textContent = ready ? ready + ' to claim' : done + '/' + d.items.length + ' this week';
  if (!panel) return;
  panel.querySelector('#wkReset').textContent = resetText();
  panel.querySelector('#wkCash').innerHTML = 'Wallet <b>$' + walletCash().toLocaleString('en-US') + '</b>';
  panel.querySelector('#wkList').innerHTML = d.items.map(it => {
    const def = defOf(it.id); if (!def) return '';
    let pct = Math.max(0, Math.min(100, Math.round(((it.have || 0) / def.need) * 100)));
    let prog = fmtProg(def, it);
    if (def.type === 'townRun') { const j = Math.min(it.tj || 0, def.jobs), l = Math.min(it.tl || 0, def.loot); pct = it.done ? 100 : Math.round(Math.max(j / def.jobs, l / def.loot) * 100); prog = j + '/' + def.jobs + ' jobs · ' + l + '/' + def.loot + ' loot'; }
    if (def.type === 'nightStay') { const nn = Math.min(it.tn || 0, def.nights), ss = Math.min(it.ts || 0, def.secs); pct = it.done ? 100 : Math.round(Math.max(nn / def.nights, ss / def.secs) * 100); prog = nn + '/' + def.nights + ' nights · ' + Math.floor(ss / 60) + '/' + Math.round(def.secs / 60) + ' min'; }
    let extra = def.src;
    if (def.type === 'islands') { const got = Object.keys(d.isles || {}).filter(k => ISLE_NAME[k]); if (got.length) extra = got.map(k => ISLE_NAME[k]).join(', '); }
    const btn = it.claimed ? '<span class="wkClaimed">✓ Claimed</span>' : it.done ? `<button type="button" class="wkClaim" data-claim="${esc(it.id)}">Claim $${def.reward}</button>` : `<span class="wkRew">$${def.reward}</span>`;
    return `<div class="wkRow${it.done ? ' done' : ''}${it.claimed ? ' claimed' : ''}"><div class="wkMain"><div class="wkTop"><b>${def.name ? '<span class="wkName">' + esc(def.name) + '</span> · ' : ''}${esc(def.label)}</b><span>${esc(prog)}</span></div>
      <div class="wkBar"><i style="width:${pct}%"></i></div><div class="wkMeta">${esc(extra)}</div></div><div class="wkAct">${btn}</div></div>`;
  }).join('') + champRow(d);
  panel.querySelector('#wkList').hidden = tab !== 'ch';
  const tt = panel.querySelector('#wkTitles'); tt.hidden = tab !== 'ti';
  panel.querySelectorAll('.wkTab').forEach(b => b.classList.toggle('on', b.getAttribute('data-tab') === tab));
  const pt = titles(); const tn = panel.querySelector('#wkTitleNow'); if (tn) tn.textContent = pt.equipped ? ' · ' + titleName(pt.equipped) : ' · none';
  if (tab === 'ti') tt.innerHTML = `<div class="wkTPrev">Shown above your name in online town: <b>${pt.equipped ? esc(titleName(pt.equipped)) : 'no title'}</b></div>` + TITLES.filter(t => !t.ffa || pt.unlocked.includes(t.id)).map(t => { /* Free-for-all removed: legacy title only shown to players who already earned it */
    const un = pt.unlocked.includes(t.id), on = pt.equipped === t.id;
    const act = on ? '<span class="wkClaimed">✓ Equipped</span>' : un ? `<button type="button" class="wkEquip" data-equip="${esc(t.id)}">Equip</button>` : '<span class="wkLock">🔒 Locked</span>';
    return `<div class="wkTRow${un ? '' : ' locked'}${on ? ' on' : ''}${t.rare ? ' rare' : ''}"><div class="wkMain"><div class="wkTName">${t.rare ? '<span class="wkRare">RARE</span> ' : ''}${esc(t.name)}</div><div class="wkMeta">${esc(t.how)}${un ? '' : ' · ' + esc(titleProg(t, pt))}</div></div><div class="wkAct">${act}</div></div>`;
  }).join('') + `<div class="wkTRow"><div class="wkMain"><div class="wkTName">No title</div><div class="wkMeta">Show only your name</div></div><div class="wkAct">${pt.equipped ? '<button type="button" class="wkEquip" data-equip="">Use</button>' : '<span class="wkClaimed">✓</span>'}</div></div>`;
}
function champRow(d) {
  const done = d.items.filter(x => x.done).length, have = Math.min(done, CHAMP_NEED), claimed = !!(d.champ && d.champ.claimed), ready = done >= CHAMP_NEED;
  const btn = claimed ? '<span class="wkClaimed">✓ Claimed</span>' : ready ? `<button type="button" class="wkClaim" data-champ="1">Claim $${CHAMP_REWARD}</button>` : `<span class="wkRew">$${CHAMP_REWARD}</span>`;
  return `<div class="wkRow wkChamp${ready ? ' done' : ''}${claimed ? ' claimed' : ''}"><div class="wkMain"><div class="wkTop"><b><span class="wkName gold">Weekly Champion</span> · Complete ${CHAMP_NEED} weekly challenges</b><span>${have} / ${CHAMP_NEED}</span></div>
    <div class="wkBar"><i style="width:${Math.round(have / CHAMP_NEED * 100)}%"></i></div><div class="wkMeta">Bonus cash + unlocks the Weekly Champion title</div></div><div class="wkAct">${btn}</div></div>`;
}
export const renderWeekly = () => render();

const CSS = `
#weekly{position:fixed;inset:0;z-index:95;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.82);padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
#weekly.on{display:flex}
#weekly .wkPanel{width:min(620px,94vw);max-height:100%;display:flex;flex-direction:column;background:rgba(8,22,14,.96);border:1px solid var(--gd,#2f6b45);border-radius:12px;padding:10px 14px 10px;box-sizing:border-box;color:var(--tx,#e6efe8);box-shadow:0 8px 30px #000a}
#weekly .wkHeadR{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}
#weekly .wkTabs{display:flex;gap:4px;background:#0006;border:1px solid #1d3a28;border-radius:999px;padding:2px}
#weekly .wkTab{margin:0;width:auto;min-height:30px;padding:3px 11px;border-radius:999px;border:0;background:transparent;color:var(--tx,#e6efe8);font:650 12px system-ui;cursor:pointer}
#weekly .wkTab.on{background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));color:#eafff0}
#weekly .wkTitleNow{font-weight:500;opacity:.8}
#weekly .wkName{color:#bfeecf;font-weight:800}
#weekly .wkName.gold{color:#ffd34a}
#weekly .wkChamp{grid-column:1/-1;border-color:#6b5620;background:rgba(80,62,14,.22)}
#weekly .wkChamp.done{border-color:#ffd34a}
#weekly .wkTitles{display:grid;grid-template-columns:1fr 1fr;gap:6px;overflow-y:auto;min-height:0;flex:1;-webkit-overflow-scrolling:touch}
#weekly .wkTitles[hidden],#weekly .wkList[hidden]{display:none}
#weekly .wkTPrev{grid-column:1/-1;font:12px system-ui;opacity:.85;padding:2px 2px 0}
#weekly .wkTPrev b{color:#ffd34a}
#weekly .wkTRow{display:flex;align-items:center;gap:8px;padding:6px 9px;border-radius:9px;background:rgba(0,0,0,.28);border:1px solid #1d3a28;min-width:0}
#weekly .wkTRow.on{border-color:#ffd34a;background:rgba(120,92,20,.22)}
#weekly .wkTRow.locked{opacity:.62}
#weekly .wkTRow.rare{border-color:#c9a227;background:linear-gradient(160deg,rgba(90,70,10,.42),rgba(0,0,0,.28))}
#weekly .wkTRow.rare .wkTName,#weekly .wkTRow.rare.on .wkTName{color:#ffd34a;text-shadow:0 0 6px rgba(255,200,60,.35)}
#weekly .wkRare{display:inline-block;font:800 9px/1 system-ui;letter-spacing:.08em;color:#2a1c00;background:linear-gradient(180deg,#ffe17a,#d9a520);border-radius:4px;padding:2px 4px;vertical-align:1px}
#weekly .wkTName{font:750 13px/1.2 system-ui;color:#eafff0}
#weekly .wkTRow.on .wkTName{color:#ffe9a8}
#weekly .wkEquip{min-height:32px;padding:4px 12px;border-radius:8px;border:1px solid var(--g,#7fd49a);background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));color:#eafff0;font:750 12px system-ui;cursor:pointer;margin:0;width:auto}
#weekly .wkLock{font:650 11px system-ui;opacity:.8;white-space:nowrap}
@media (max-width:620px){#weekly .wkTitles{grid-template-columns:1fr}}
#weekly .wkHead{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px}
#weekly h2{margin:0;color:var(--g,#7fd49a);letter-spacing:.08em;font-size:18px}
#weekly .wkSub{margin:2px 0 0;font:11px system-ui;opacity:.75}
#weekly .wkCash{font:12px system-ui;white-space:nowrap;padding:4px 9px;border-radius:999px;background:#0007;border:1px solid #1d3a28}
#weekly .wkCash b{color:#9be37a;font-size:13px}
#weekly .wkList{display:grid;grid-template-columns:1fr 1fr;gap:6px;overflow-y:auto;min-height:0;flex:1;-webkit-overflow-scrolling:touch}
#weekly .wkRow{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:9px;background:rgba(0,0,0,.28);border:1px solid #1d3a28;min-width:0}
#weekly .wkRow.done{border-color:var(--g,#7fd49a);background:rgba(47,107,69,.24)}
#weekly .wkRow.claimed{opacity:.62}
#weekly .wkMain{flex:1;min-width:0}
#weekly .wkTop{display:flex;justify-content:space-between;gap:6px;font:600 12.5px/1.2 system-ui}
#weekly .wkTop b{font-weight:650;overflow:hidden;text-overflow:ellipsis}
#weekly .wkTop span{white-space:nowrap;opacity:.9;font-weight:600}
#weekly .wkBar{height:5px;border-radius:4px;background:#0008;overflow:hidden;margin:4px 0 3px}
#weekly .wkBar i{display:block;height:100%;background:linear-gradient(90deg,#2f6b45,#7fd49a);transition:width .3s}
#weekly .wkMeta{font:10.5px/1.2 system-ui;opacity:.68;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#weekly .wkAct{flex-shrink:0}
#weekly .wkRew{font:700 13px system-ui;color:#ffd34a}
#weekly .wkClaim{min-height:34px;padding:4px 10px;border-radius:8px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 12.5px system-ui;cursor:pointer;margin:0;width:auto}
#weekly .wkClaimed{font:700 11.5px system-ui;color:var(--g,#7fd49a)}
#weekly .wkFoot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px}
#weekly .wkNote{font:10.5px system-ui;opacity:.65}
#weekly .wkFoot .back{min-height:38px;min-width:110px;margin:0;width:auto;font:600 15px system-ui;color:#eafff0;background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));border:1px solid var(--g,#7fd49a);border-radius:8px;padding:6px 18px;cursor:pointer}
@media (max-width:620px){#weekly .wkList{grid-template-columns:1fr}}
@media (max-height:430px){#weekly .wkPanel{padding:8px 12px}#weekly h2{font-size:16px}#weekly .wkRow{padding:5px 8px}#weekly .wkFoot{margin-top:6px}}
#wkToast{position:fixed;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 44px);transform:translate(-50%,-8px);z-index:94;max-width:min(64vw,460px);padding:4px 11px;border-radius:999px;background:rgba(6,20,12,.9);border:1px solid #2f6b45;color:#e6efe8;font:650 11.5px/1.25 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wkToast.on{opacity:1;transform:translate(-50%,0)}
#wkToast.done{border-color:#ffd34a;color:#ffe9a8}
#wkToast.ok{border-color:#9be37a;color:#d9ffd0}
#wkToast .wki{color:#ffd34a;margin-right:6px}
.wkBadge{display:none;position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#ffd34a;color:#1b1404;font:800 11px/18px system-ui;text-align:center;box-sizing:border-box}
.wkBadge.on{display:block}
#btnWeekly{position:relative}
`;

// ---------- entry points ----------
function injectButtons() {
  const pane = document.getElementById('paneOnline');
  if (pane && !document.getElementById('btnWeekly')) {
    const b = document.createElement('button'); b.id = 'btnWeekly'; b.type = 'button';
    b.innerHTML = 'Weekly Challenges<small id="wkPaneTxt">6 this week</small><span class="wkBadge"></span>';
    const after = document.getElementById('btnRewards') || document.getElementById('btnDailies');
    if (after && after.nextSibling) pane.insertBefore(b, after.nextSibling); else pane.appendChild(b);
    b.addEventListener('click', () => openWeekly('title'));
  }
  const pz = document.querySelector('#pause .panel');
  if (pz && !document.getElementById('btnPWeekly')) {
    const b = document.createElement('button'); b.id = 'btnPWeekly'; b.type = 'button';
    b.innerHTML = 'Weekly Challenges<span class="wkBadge"></span>'; b.style.position = 'relative'; b.style.gridColumn = '1/-1';
    const before = document.getElementById('btnQuit');
    if (before) pz.insertBefore(b, before); else pz.appendChild(b);
    b.addEventListener('click', () => openWeekly('pause'));
  }
}

// ---------- story engine (Story + Survival) ----------
export function attachWeekly(g) {
  if (!g || g.__weeklyTracked) return; g.__weeklyTracked = true;
  const kz = g.killZ.bind(g);
  g.killZ = function (z, dir, o = {}) {
    const wasDead = z && z.dead; const out = kz(z, dir, o);
    if (z && !wasDead && z.dead && (!(o || {}).ai || z.playerHit)) { bump('kills', 1); if ((o || {}).head) bump('headshots', 1); if (z.boss) try { rankEvent('boss', 1); } catch (e) { /* ranks */ } }
    return out;
  };
  let lastW = 0, night = null, prevNight = null;
  const iv = setInterval(() => {
    if (!g.running && !g.survival) { clearInterval(iv); return; }
    if (!g.survival) { night = null; prevNight = null; return; }
    const w = (g.stepData && g.stepData.wave) || 0; if (w > lastW) { lastW = w; bump('wave', 0, { max: w }); }
    if (g.dying) { night = null; prevNight = null; return; }
    const isN = !!g.dnNight;
    if (isN) { if (!night && prevNight === false) night = { t: Date.now() }; } // only nights you saw fall count
    else if (night) { if (Date.now() - night.t > 20000) bump('nights', 1); night = null; }
    prevNight = isN;
  }, 700);
}

// ---------- Quiet Falls town / co-op (polled, read-only) ----------
const FARM_R = { x0: 505 - 12, x1: 675 + 12, z0: -600 - 12, z1: -440 + 12 }; // = farm.js FARM_RECT (+ a little margin)
const readJobs = () => { try { return JSON.parse(LSo().getItem('atq.town.jobs') || '{}') || {}; } catch (e) { return {}; } };
let townTick = 0;
function watchTown() {
  let T0 = null, K = null;
  const reset = T => ({ T, kills: null, loot: -1, drv: null, clean: 0, crash: null, hp: null, emote: 0, night: null, Z: null, jobs: readJobs(), play: 0, at: Date.now() });
  townTick = setInterval(() => {
    const T = townApi();
    if (!T) { T0 = null; K = null; return; }
    if (T !== T0) { T0 = T; K = reset(T); }
    const me = T.me || {};
    try { applyTitleToNet(); } catch (e) { /* title */ } // AQG-118
    try { // AQG-118: time played in Quiet Falls (Night Survivor alt goal), capped per tick so a sleeping tab can't add hours
      const now = Date.now(), dt = Math.min(2, Math.max(0, (now - K.at) / 1000)); K.at = now;
      if (!(me.dead > 0) && !document.hidden) { K.play += dt; if (K.play >= 15) { bump('townTime', Math.floor(K.play)); K.play -= Math.floor(K.play); } }
    } catch (e) { /* time */ }
    try { // AQG-118: town jobs finished (activities.js stamps atq.town.jobs)
      const J = readJobs(); let n = 0; for (const k of Object.keys(J)) if (J[k] !== K.jobs[k]) n++; K.jobs = J; if (n) bump('jobs', n);
    } catch (e) { /* jobs */ }
    try { // kills + headshots
      const Z = T.Z;
      if (Z && Z.stats) { const k = Z.stats().killed | 0; if (K.kills != null && k > K.kills) { const dk = Math.min(50, k - K.kills); bump('kills', dk); if (me.x > FARM_R.x0 && me.x < FARM_R.x1 && me.z > FARM_R.z0 && me.z < FARM_R.z1) life('farmKills', dk); } K.kills = k; }
      if (Z && Z.hurt && !Z.__wkWrap) { const h = Z.hurt; Z.hurt = function (z, dmg, dir, o) { const was = z && z.dead; const r = h.apply(this, arguments); try { if (o && o.head && z && !was) bump('headshots', 1); } catch (e) { /* ignore */ } return r; }; Z.__wkWrap = 1; }
    } catch (e) { /* zombies */ }
    try { // searches
      const lc = ((T.W && T.W.containers) || []).reduce((n, c) => n + (c.looted ? 1 : 0), 0);
      if (K.loot >= 0 && lc > K.loot) bump('loot', lc - K.loot); K.loot = lc;
    } catch (e) { /* loot */ }
    try { // driving + clean driving (one trip, no crash, no damage)
      const crash = T.getCrashN ? T.getCrashN() | 0 : 0, hp = +me.hp || 0;
      if (me.drv && !(me.dead > 0)) {
        if (K.drv) {
          const dd = Math.hypot(me.x - K.drv[0], me.z - K.drv[1]);
          if (dd < 40) { K.dAcc = (K.dAcc || 0) + dd; if (K.dAcc >= 25) { bump('drive', K.dAcc); K.dAcc = 0; }
            if ((K.crash != null && crash > K.crash) || (K.hp != null && hp < K.hp - 0.5)) { if (K.clean > 160 && want('cleanDrive')) toast('Scratched! Clean drive reset'); K.clean = 0; }
            else { K.clean += dd; if (want('cleanDrive')) bump('cleanDrive', 0, { max: K.clean }); } }
        }
        K.drv = [me.x, me.z];
      } else { if (K.dAcc) { bump('drive', K.dAcc); K.dAcc = 0; } K.drv = null; K.clean = 0; }
      K.crash = crash; K.hp = hp;
    } catch (e) { /* driving */ }
    try { // islands
      for (const [id, x0, x1, z0, z1] of ISLES) if (me.x > x0 && me.x < x1 && me.z > z0 && me.z < z1) {
        const d = load(); d.isles = d.isles || {}; if (!d.isles[id]) { d.isles[id] = 1; write(d); bump('islands', 0, { max: Object.keys(d.isles).length }); render(); }
      }
    } catch (e) { /* islands */ }
    try { // dances / emotes while online
      const em = me.emote || 0; const on = T.online && T.online();
      if (em && em !== K.emote && on) bump('dancesOnline', 1); K.emote = em;
    } catch (e) { /* emotes */ }
    try { // survive a night (dusk to sunrise without going down)
      const S = T.DN && T.DN.state; const nk = S ? +S.nightK || 0 : 0;
      if (me.dead > 0 || !S) { K.night = null; K.prevN = null; }
      else { const isN = nk > 0.6;
        if (isN) { if (!K.night && K.prevN === false) K.night = { t: Date.now() }; } // only nights you saw fall count
        else if (K.night) { if (Date.now() - K.night.t > 20000) { bump('nights', 1); try { dispatchEvent(new CustomEvent('atq:clanpts', { detail: { kind: 'night', n: 1 } })); } catch (e) { /* clan points */ } } K.night = null; }
        K.prevN = isN; }
    } catch (e) { /* night */ }
  }, 400);
}

export function initWeekly() {
  if (document.getElementById('wk-css')) return;
  const st = document.createElement('style'); st.id = 'wk-css'; st.textContent = CSS; document.head.appendChild(st);
  load(); injectButtons(); render();
  addEventListener('atq:mission', ev => { const d = (ev && ev.detail) || {}; bump('missions', 1); if (d.island) bump('islandMissions', 1); });
  addEventListener('atq:horde', () => { bump('nights', 1); }); // AQG-96: surviving a horde night counts as an extra night (the normal dusk-to-sunrise tracker already gave one)
  addEventListener('atq:pvpkill', () => { try { life('pvpKills', 1); } catch (e) { /* AQG-130 career PvP kills (Player Profile) */ } });
  watchTown();
  setInterval(() => { const wk = weekKey(); if (!state || state.week !== wk) { load(); render(); } else if (weeklyOpen()) render(); }, 15000);
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqWeekly = { get: getWeekly, bump, claim: claimWeekly, open: openWeekly, close: closeWeekly, render, toast, weekKey, POOL, merge: mergeWeekly,
      reset: () => { LSo().removeItem(WEEKLY_KEY); state = null; load(); render(); return getWeekly(); },
      titles: () => titles(), equip: equipTitle, equipped: equippedTitle, champ: claimChampion, life, TITLES, applyTitleToNet };
  }
}
