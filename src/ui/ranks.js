// AQG-127 Rank Levels & Prestige Badges (Lone Keem Studios).
// Career XP from every mode feeds one persistent rank: Rookie (Lv 1-4) · Scout (5-9) · Survivor (10-14) · Hunter (15-19) · Veteran (20-29) · Elite (30-39) · Legend (40-99)
// · Grand Legend (100-249) · Mythic Legend (250-499) · Immortal Legend (500-749) · Eternal Legend (750-999) · Apex Legend (Lv 1000, AQG-134).
// Sources: the shared weekly-challenge event funnel (zombie kills, headshots, town jobs, nights survived, searches, missions, Survival waves; ui/weekly.js bump())
// plus window events atq:supply (supply drop opened), atq:boss (boss down: story bosses + world bosses), atq:pvpkill (PvP takedown).
// Level up -> gold "Rank Up!" banner + cash into the ONE shared wallet ($100 per level, $300 on a new tier). Stored in save.rank = { xp, paid }
// (local save + Google cloud save; mp/savemerge.js keeps the higher XP / paid level). Online: the level rides the existing 2.5 s hello (net.me.rk) -> no extra messages.
import { defaultSave, loadSave, writeSave } from '../game/data.js';
import { rankedBadgeHTML, onRanked } from '../mp/ranked.js'; // RANKED-HOOK: competitive badge beside the career level
import { XP, MAX_LV, levelOf, tierOf, progress, cashFor, cleanRank, badgeHTML, emblemSVG, BADGE_CSS, TIERS, totalFor, tierCash, CASH_LEVEL } from './rankCore.js';

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = BADGE_CSS + `
#rkUp{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translate(-50%,-140%);z-index:9600;pointer-events:none;display:flex;align-items:center;gap:12px;padding:9px 20px 9px 12px;border-radius:16px;
 background:linear-gradient(180deg,#fff2b3 0%,#f6cf55 38%,#d79a1c 100%);border:2px solid #fff6cf;box-shadow:0 0 0 2px #6b4600,0 8px 26px rgba(0,0,0,.55),0 0 34px rgba(255,205,70,.55);color:#3a2500;font-family:system-ui,sans-serif;transition:transform .42s cubic-bezier(.2,1.4,.4,1),opacity .3s;opacity:0;max-width:92vw}
#rkUp.on{transform:translate(-50%,0);opacity:1}
#rkUp .rkUpEm{width:46px;height:46px;flex:none;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 50% 40%,#2b2110,#0b0803);box-shadow:inset 0 0 0 2px #ffe58a,0 0 12px rgba(255,220,120,.8)}
#rkUp .rkUpT{display:flex;flex-direction:column;line-height:1.08;min-width:0}
#rkUp .rkUpH{font:900 22px/1 system-ui,sans-serif;letter-spacing:1.5px;text-transform:uppercase;text-shadow:0 1px 0 #fff7d6}
#rkUp .rkUpS{font:800 14px/1.2 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rkUp .rkUpC{font:900 18px/1 system-ui,sans-serif;color:#0f5b16;background:#fff8dc;border-radius:10px;padding:5px 9px;box-shadow:inset 0 0 0 1.5px #b88917;white-space:nowrap}
#rkUp.tier .rkUpH{color:#5a0f00}
.rkCard{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:4px;min-width:0}.rkCard .rkBar{flex:1;min-width:60px;max-width:150px;height:7px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden;box-shadow:inset 0 0 0 1px rgba(0,0,0,.4)}
.rkCard .rkBar i{display:block;height:100%;background:linear-gradient(90deg,var(--rkd),var(--rk));border-radius:4px}.rkCard .rkXp{font:700 11px system-ui,sans-serif;color:#cfd8e2;white-space:nowrap}
#rkHud{position:fixed;z-index:31;pointer-events:none;display:none;flex-direction:column;align-items:stretch;gap:2px;font:800 11px/1.2 system-ui,sans-serif;color:#fff}
#rkHud.on{display:flex}#rkHud .rkB{margin:0}#rkHud .rkHb{height:4px;border-radius:2px;background:rgba(0,0,0,.55);overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.35)}#rkHud .rkHb i{display:block;height:100%;background:var(--rk)}
#rkHud.pop .rkB{animation:rkPop .5s}@keyframes rkPop{40%{transform:scale(1.25)}}
.rkGBtn{pointer-events:auto;cursor:pointer;font:800 11px/1 system-ui,sans-serif;color:#ffe066;background:rgba(0,0,0,.5);border:1px solid rgba(255,224,102,.6);border-radius:9px;padding:4px 8px;min-height:24px;white-space:nowrap}
#rkGuide{position:fixed;inset:0;z-index:9700;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.72);font-family:system-ui,sans-serif;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left))}
#rkGuide.hidden{display:none}
#rkGuide .rgBox{width:min(520px,100%);max-height:100%;display:flex;flex-direction:column;background:linear-gradient(180deg,#1b1a22,#0e0d12);border:1px solid rgba(255,224,102,.55);border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.7);color:#e8ecf2;overflow:hidden}
#rkGuide .rgHd{display:flex;align-items:center;gap:10px;padding:10px 12px 8px;border-bottom:1px solid rgba(255,255,255,.1)}
#rkGuide .rgHd h3{margin:0;font:900 16px/1.1 system-ui,sans-serif;letter-spacing:.5px;color:#ffe066;flex:1;min-width:0}
#rkGuide .rgX{pointer-events:auto;cursor:pointer;font:900 16px/1 system-ui,sans-serif;color:#fff;background:rgba(255,255,255,.12);border:0;border-radius:8px;width:34px;height:34px;flex:none}
#rkGuide .rgMe{padding:8px 12px 6px;font:700 12px/1.35 system-ui,sans-serif;color:#cfd8e2;border-bottom:1px solid rgba(255,255,255,.08)}
#rkGuide .rgMe .rkCard{margin:0 0 4px}
#rkGuide .rgList{overflow:auto;-webkit-overflow-scrolling:touch;padding:6px 8px;display:flex;flex-direction:column;gap:4px;min-height:0}
#rkGuide .rgRow{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;padding:5px 8px;border-radius:9px;background:rgba(255,255,255,.05);border:1px solid transparent}
#rkGuide .rgRow.me{border-color:var(--rk);background:rgba(255,255,255,.1)}
#rkGuide .rgRow b{font:800 13px/1.15 system-ui,sans-serif;color:var(--rk)}#rkGuide .rgRow small{display:block;font:600 11px/1.25 system-ui,sans-serif;color:#aeb8c4}
#rkGuide .rgRow .rgLv{font:800 12px/1.2 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:#fff;white-space:nowrap;text-align:right}
#rkGuide .rgFt{padding:6px 12px 8px;font:600 11px/1.35 system-ui,sans-serif;color:#9aa6b3;border-top:1px solid rgba(255,255,255,.08)}
`;

// ---------- state ----------
function liveSave() { return (window.__atq && window.__atq.save) || null; }
function gameSave() { try { const g = window.__atq && window.__atq.game; return g && g.save && g.save !== liveSave() ? g.save : null; } catch (e) { return null; } }
function readRank() { const s = liveSave() || loadSave(LSo()); return cleanRank(s && s.rank); }
export function myRank() { const r = readRank(); return Object.assign(progress(r.xp), { paid: r.paid }); }
export function myLevel() { return levelOf(readRank().xp); }
/** put rank onto every live copy of the save (main's, a running story game's) */
function stampRank(r) {
  let s = liveSave(); const g = gameSave();
  if (!s) { s = loadSave(LSo()) || defaultSave(); s.rank = r; writeSave(LSo(), s); return null; }
  s.rank = Object.assign({}, r); if (g) g.rank = Object.assign({}, r); return s;
}
let saveT = 0;
function flush() { clearTimeout(saveT); saveT = 0; const s = liveSave(); if (s) writeSave(LSo(), s); }
function scheduleSave() { if (saveT) return; saveT = setTimeout(flush, 2500); }

// ---------- shared wallet (same rules as weekly.js) ----------
function townApi() { try { const T = window.__mpTown; return T && document.body.classList.contains('mptown') && T.bag ? T : null; } catch (e) { return null; } }
function payCash(n) {
  const T = townApi();
  if (T) { T.bag.add('cash', n); try { T.syncBagToSave && T.syncBagToSave(); } catch (e) { /* sync */ } return T.bag.count('cash') | 0; }
  const s = liveSave() || loadSave(LSo()) || defaultSave();
  s.cash = (s.cash | 0) + n; writeSave(LSo(), s);
  try { const g = gameSave(); if (g) g.cash = s.cash; } catch (e) { /* ignore */ }
  try { const sc = document.getElementById('shopCash'); if (sc) sc.innerHTML = 'Cash: $' + s.cash + '  ·  Level ' + (s.level || 1); const pc = document.getElementById('profCash'); if (pc) pc.textContent = '$' + s.cash; } catch (e) { /* ignore */ }
  return s.cash;
}

// ---------- XP ----------
const listeners = new Set();
export function onRankChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
let lastLv = 0;
/** add career XP; returns { lv, up } */
export function addXP(n, why) {
  n = Math.floor(+n || 0); if (n <= 0 || n > 5000) return null;
  const r = readRank(); const before = levelOf(r.xp); r.xp = Math.min(2e9, r.xp + n); const lv = levelOf(r.xp);
  let paid = 0, tiers = [];
  if (lv > r.paid) { const c = cashFor(r.paid, lv); paid = c.cash; tiers = c.tiers; r.paid = lv; }
  stampRank(r);
  if (paid) { payCash(paid); flush(); } else scheduleSave(); // payCash already wrote the save (rank included) — flush covers the story path
  if (lv > before) { banner(lv, paid, tiers.length > 0); applyNet(lv); }
  renderHud(lv > before); for (const f of listeners) { try { f({ lv, xp: r.xp, up: lv > before, why }); } catch (e) { /* listener */ } }
  lastLv = lv; return { lv, up: lv > before, paid };
}
/** one gameplay event -> XP (called from the weekly event funnel and the window events below) */
export function rankEvent(type, n = 1, opt = {}) {
  const per = XP[type]; if (!per) return;
  if (type === 'wave') { if (opt.max) addXP(per, type); return; } // one call per new wave reached
  if (!(n > 0)) return;
  addXP(per * Math.min(n, 200), type);
}

// ---------- online ----------
function applyNet(lv) {
  const T = townApi(); if (!T || !T.net || !T.net.me) return;
  if ((T.net.me.rk | 0) !== lv) { T.net.me.rk = lv; try { T.net.hello(); } catch (e) { /* hello */ } }
  try { T.retagMe && T.retagMe(); } catch (e) { /* tag */ }
}

// ---------- Rank Up banner ----------
let upEl = null, upTm = 0;
function banner(lv, cash, newTier) {
  if (!document.body) return; const t = tierOf(lv);
  if (!upEl) { upEl = document.createElement('div'); upEl.id = 'rkUp'; upEl.setAttribute('role', 'status'); document.body.appendChild(upEl); }
  upEl.className = newTier ? 'tier' : '';
  upEl.innerHTML = `<div class="rkUpEm">${emblemSVG(t, 32)}</div><div class="rkUpT"><span class="rkUpH">${newTier ? 'New Rank!' : 'Rank Up!'}</span><span class="rkUpS">Level ${lv} · ${esc(t.name)}</span></div>${cash ? `<span class="rkUpC">+$${cash.toLocaleString('en-US')}</span>` : ''}`;
  void upEl.offsetWidth; upEl.classList.add('on');
  try { const a = window.__atq && window.__atq.audio; a && a.ui && a.ui('confirm'); } catch (e) { /* sfx */ }
  clearTimeout(upTm); upTm = setTimeout(() => { if (upEl) upEl.classList.remove('on'); }, newTier ? 4200 : 3400);
}

// ---------- HUD chip (story / Survival / Quiet Falls) ----------
let hudEl = null;
function hudPlace() {
  // just under the health bar (#hpb, top-left; shared by story/Survival and Quiet Falls), never inside #touch
  const anchor = document.getElementById('hpb'); const r = anchor && anchor.getBoundingClientRect();
  if (!r || !r.width || !r.height) return false;
  // v1.9.209 QA: on Android browsers in portrait the page is drawn rotated (html.atq-css-land): screen rects must be mapped back to page coords
  const P = window.__atqPtr || ((x, y) => ({ x, y })); const a = P(r.left, r.top), b = P(r.right, r.bottom);
  hudEl.style.left = Math.round(Math.min(a.x, b.x)) + 'px'; hudEl.style.top = Math.round(Math.max(a.y, b.y) + 5) + 'px'; return true;
}
function hudWanted() {
  const hud = document.getElementById('hud'); if (!hud || hud.classList.contains('hidden') || getComputedStyle(hud).display === 'none') return false;
  const town = document.body.classList.contains('mptown');
  let story = false; try { const g = window.__atq && window.__atq.game; story = !!(g && g.running); } catch (e) { /* game */ }
  const blocked = document.body.classList.contains('atq-pause') || !!document.querySelector('#title:not(.hidden), #pause:not(.hidden)');
  return (town || story) && !blocked;
}
export function renderHud(pop) {
  if (!document.body) return;
  if (!hudEl) { hudEl = document.createElement('div'); hudEl.id = 'rkHud'; document.body.appendChild(hudEl); }
  const want = hudWanted() && hudPlace();
  hudEl.classList.toggle('on', !!want); if (!want) return;
  const p = myRank();
  hudEl.style.setProperty('--rk', p.tier.c); hudEl.style.setProperty('--rkd', p.tier.d);
  hudEl.innerHTML = `<span class="rkRow">${badgeHTML(p.lv)}${rankedBadgeHTML(false)}</span>` + `<span class="rkHb"><i style="width:${Math.round(p.pct * 100)}%"></i></span>`;
  if (pop) { hudEl.classList.remove('pop'); void hudEl.offsetWidth; hudEl.classList.add('pop'); }
}
/** profile card markup: badge with tier name + XP bar */
export function rankCardHTML() {
  const p = myRank();
  return `<div class="rkCard" data-rkguide="1" style="--rk:${p.tier.c};--rkd:${p.tier.d}">${badgeHTML(p.lv, true)}${rankedBadgeHTML(true)}<span class="rkBar"><i style="width:${Math.round(p.pct * 100)}%"></i></span><span class="rkXp">${p.need ? p.into.toLocaleString('en-US') + ' / ' + p.need.toLocaleString('en-US') + ' XP' : 'MAX LEVEL'}</span><button type="button" class="rkGBtn" data-rkguide="1" aria-label="Rank guide">Rank guide</button></div>`;
}

// ---------- Rank guide (every tier up to Level 1000) ----------
const tierEnd = i => (TIERS[i + 1] ? TIERS[i + 1].min - 1 : MAX_LV);
const fmt = n => Math.round(n).toLocaleString('en-US');
export function rankGuideHTML(lv) {
  lv = lv || 0; const cur = lv ? tierOf(lv).id : '';
  return TIERS.map((t, i) => { const a = t.min, b = tierEnd(i); const rng = a === b ? `Lv ${a}` : `Lv ${a}–${b}`;
    return `<div class="rgRow${t.id === cur ? ' me' : ''}" style="--rk:${t.c};--rkd:${t.d}" data-tier="${t.id}">${emblemSVG(t, 26)}<div><b>${esc(t.name)}</b><small>${fmt(totalFor(a))} career XP${i === 0 ? '' : ' · +$' + fmt(tierCash(t)) + ' tier bonus'}</small></div><span class="rgLv">${rng}${t.id === cur ? '<br>◀ you' : ''}</span></div>`; }).join('');
}
let guideEl = null;
export function openRankGuide() {
  if (!document.body) return null;
  if (!guideEl) {
    guideEl = document.createElement('div'); guideEl.id = 'rkGuide'; guideEl.setAttribute('role', 'dialog'); guideEl.setAttribute('aria-label', 'Rank guide'); document.body.appendChild(guideEl);
    guideEl.addEventListener('click', e => { if (e.target === guideEl || e.target.closest('.rgX')) closeRankGuide(); });
  }
  const p = myRank(); const next = TIERS.find(t => t.min > p.lv);
  guideEl.innerHTML = `<div class="rgBox"><div class="rgHd"><h3>Rank guide · Rookie to Apex Legend</h3><button type="button" class="rgX" aria-label="Close">✕</button></div>
    <div class="rgMe"><div class="rkCard" style="--rk:${p.tier.c};--rkd:${p.tier.d}">${badgeHTML(p.lv, true)}</div>${p.lv >= MAX_LV ? 'You are an Apex Legend — the top of the ladder!' : `Next level ${fmt(p.need - p.into)} XP away${next ? ` · ${esc(next.name)} at Lv ${next.min} (${fmt(Math.max(0, totalFor(next.min) - p.xp))} XP to go)` : ''}`}</div>
    <div class="rgList">${rankGuideHTML(p.lv)}</div>
    <div class="rgFt">Earn career XP in every mode: zombie kill +10 (headshot +5) · town job +40 · night survived +120 · mission +150 · boss +250 · PvP takedown +50. Every level pays $${CASH_LEVEL}; a new tier pays a bonus. Level ${MAX_LV} needs ${fmt(totalFor(MAX_LV))} XP.</div></div>`;
  guideEl.classList.remove('hidden');
  const cur = guideEl.querySelector('.rgRow.me'); if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest' }); } catch (e) { /* scroll */ } }
  return guideEl;
}
export function closeRankGuide() { if (guideEl) guideEl.classList.add('hidden'); }
export { badgeHTML };

/** floor for players who already had lifetime kills before ranks existed (and for a save that just came down from the cloud):
 *  career XP is never below lifetime kills x 10 (capped at Legend). Badge reflects history; those levels are marked paid (no back-pay). */
function floorFromKills(s) {
  const r = cleanRank(s.rank); const xp = Math.min(totalFor(40), Math.max(0, (s.kills | 0) * XP.kills));
  if (xp <= r.xp) return;
  r.xp = xp; r.paid = Math.max(r.paid, levelOf(xp)); s.rank = r; const g = gameSave(); if (g) g.rank = Object.assign({}, r); writeSave(LSo(), s);
}

export function initRanks() {
  if (document.getElementById('rk-css')) return;
  const st = document.createElement('style'); st.id = 'rk-css'; st.textContent = CSS; document.head.appendChild(st);
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-rkguide]'); if (b) { e.preventDefault(); openRankGuide(); } }, true);
  addEventListener('atq:supply', () => rankEvent('supply', 1));
  addEventListener('atq:boss', () => rankEvent('boss', 1));
  addEventListener('atq:pvpkill', () => rankEvent('pvp', 1));
  addEventListener('pagehide', () => { if (saveT) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveT) flush(); });
  let floored = null; setInterval(() => { const s = liveSave(); if (s && s !== floored) { floored = s; try { floorFromKills(s); } catch (e) { /* save */ } } renderHud(false); }, 700);
  try { onRanked(() => renderHud(false)); } catch (e) { /* ranked badge */ }
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqRank = { openRankGuide, closeRankGuide, MAX_LV, addXP, rankEvent, myRank, myLevel, TIERS, XP, totalFor, levelOf, flush, banner, renderHud, rankCardHTML };
  }
}
