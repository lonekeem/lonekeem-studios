// v1.9.164 Weekly Challenges: 6 challenges a week (same set for everyone, new set Mondays 12:00 AM New York time).
// Progress is local (atq.weekly.v1) and rides along with the existing cloud save for Google accounts (own-row RLS profile_save).
// Rewards go into the ONE shared wallet (story / Survival / town cash). Each challenge can be claimed once per week.
// No server writes of its own, no scores posted, no lobby traffic.
import { defaultSave, loadSave, writeSave } from '../game/data.js';
import { weekKey, resetText, freshState, defOf, fmtProg, mergeWeekly, POOL } from './weeklyCore.js';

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
  if (!valid) { d = freshState(wk); write(d); }
  state = d; return d;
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
  const d = load(); let changed = false;
  for (const it of d.items) {
    const def = defOf(it.id); if (!def || def.type !== type || it.done) continue;
    const before = it.have || 0;
    it.have = opt.max != null ? Math.max(before, opt.max) : before + n;
    if (it.have >= def.need) { it.have = def.need; it.done = true; toast('Weekly challenge done · ' + def.label + ' · claim $' + def.reward + ' in Challenges', 'done'); }
    else {
      const q0 = Math.floor((before / def.need) * 4), q1 = Math.floor((it.have / def.need) * 4);
      if (q1 > q0 && q1 > 0 && Date.now() - lastToastAt > 15000) toast('Weekly · ' + def.label + ' · ' + fmtProg(def, it));
    }
    if (it.have !== before || it.done) changed = true;
  }
  if (changed) { write(d); render(); }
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
let panel = null, from = null;
function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'weekly'; panel.className = 'wkWrap';
  panel.innerHTML = `<div class="wkPanel" role="dialog" aria-label="Weekly Challenges"><div class="wkHead"><div><h2>Weekly Challenges</h2><p class="wkSub" id="wkReset"></p></div><div class="wkCash" id="wkCash"></div></div>
    <div class="wkList" id="wkList"></div><div class="wkFoot"><span class="wkNote">Rewards go to your shared wallet · Story, Survival and Quiet Falls</span><button type="button" class="back primary" id="wkBack">Back</button></div></div>`;
  document.body.appendChild(panel);
  panel.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-claim]'); if (b) { e.preventDefault(); claimWeekly(b.getAttribute('data-claim')); return; }
    if (e.target.id === 'wkBack' || e.target === panel) closeWeekly();
  });
  return panel;
}
export function openWeekly(src) {
  ensurePanel(); from = src || null; render(); panel.classList.add('on');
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
    const pct = Math.max(0, Math.min(100, Math.round(((it.have || 0) / def.need) * 100)));
    let extra = def.src;
    if (def.type === 'islands') { const got = Object.keys(d.isles || {}).filter(k => ISLE_NAME[k]); if (got.length) extra = got.map(k => ISLE_NAME[k]).join(', '); }
    const btn = it.claimed ? '<span class="wkClaimed">✓ Claimed</span>' : it.done ? `<button type="button" class="wkClaim" data-claim="${esc(it.id)}">Claim $${def.reward}</button>` : `<span class="wkRew">$${def.reward}</span>`;
    return `<div class="wkRow${it.done ? ' done' : ''}${it.claimed ? ' claimed' : ''}"><div class="wkMain"><div class="wkTop"><b>${esc(def.label)}</b><span>${esc(fmtProg(def, it))}</span></div>
      <div class="wkBar"><i style="width:${pct}%"></i></div><div class="wkMeta">${esc(extra)}</div></div><div class="wkAct">${btn}</div></div>`;
  }).join('');
}
export const renderWeekly = () => render();

const CSS = `
#weekly{position:fixed;inset:0;z-index:95;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.82);padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
#weekly.on{display:flex}
#weekly .wkPanel{width:min(620px,94vw);max-height:100%;display:flex;flex-direction:column;background:rgba(8,22,14,.96);border:1px solid var(--gd,#2f6b45);border-radius:12px;padding:10px 14px 10px;box-sizing:border-box;color:var(--tx,#e6efe8);box-shadow:0 8px 30px #000a}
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
    if (z && !wasDead && z.dead && (!(o || {}).ai || z.playerHit)) { bump('kills', 1); if ((o || {}).head) bump('headshots', 1); }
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
let townTick = 0;
function watchTown() {
  let T0 = null, K = null;
  const reset = T => ({ T, kills: null, loot: -1, drv: null, clean: 0, crash: null, hp: null, emote: 0, night: null, Z: null });
  townTick = setInterval(() => {
    const T = townApi();
    if (!T) { T0 = null; K = null; return; }
    if (T !== T0) { T0 = T; K = reset(T); }
    const me = T.me || {};
    try { // kills + headshots
      const Z = T.Z;
      if (Z && Z.stats) { const k = Z.stats().killed | 0; if (K.kills != null && k > K.kills) bump('kills', Math.min(50, k - K.kills)); K.kills = k; }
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
        else if (K.night) { if (Date.now() - K.night.t > 20000) bump('nights', 1); K.night = null; }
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
  watchTown();
  setInterval(() => { const wk = weekKey(); if (!state || state.week !== wk) { load(); render(); } else if (weeklyOpen()) render(); }, 15000);
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqWeekly = { get: getWeekly, bump, claim: claimWeekly, open: openWeekly, close: closeWeekly, render, toast, weekKey, POOL, merge: mergeWeekly,
      reset: () => { LSo().removeItem(WEEKLY_KEY); state = null; load(); render(); return getWeekly(); } };
  }
}
