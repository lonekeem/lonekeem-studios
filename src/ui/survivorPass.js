// AQG-SP Free Survivor Pass (Lone Keem Studios): a 20-tier XP track for Story, Survival and Quiet Falls.
// Pass XP: zombie kills, headshots, town jobs, surviving nights, supply drops, bosses, PvP takedowns, missions, Survival waves.
// State: localStorage 'atq.pass.v1' (rides the Google cloud save as payload.pass, merged in mp/savemerge.js + mp/cloud.js) AND a mirror on the
// save itself (save.passXp = high-water mark, save.passClaimed = claimed tiers, union-merged), so a tier can never pay twice on any device.
// A tier is marked claimed (both copies) BEFORE anything is paid, and every claim re-reads storage first (double tap / second tab safe).
import { defaultSave, loadSave, writeSave } from '../game/data.js';
import { grantTitle } from './weekly.js';
import { PASS_KEY, PASS_TIERS, XP, XP_SRC, REWARDS, PASS_TITLES, CLAIM_ALL_CASH_CAP, tierAt, tierCost, tierOf, progress, freshPass, cleanPass, mergePass, readyTiers, rewardText, MAX_XP } from './survivorPassCore.js';
import { landCss } from './landCss.js';

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = k => { try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui(k); } catch (e) { /* sfx */ } };

// ---------- state ----------
function readLs() { try { return JSON.parse(LSo().getItem(PASS_KEY) || 'null'); } catch (e) { return null; } }
function saveNow() { return loadSave(LSo()) || (window.__atq && window.__atq.save) || null; }
function fromSave(s) { return s ? { xp: +s.passXp || 0, claimed: Array.isArray(s.passClaimed) ? s.passClaimed : [] } : null; }
/** Current pass state: this device's copy merged with the save mirror (the save comes back from the cloud on a new phone). */
export function load() { return cleanPass(mergePass(readLs(), fromSave(saveNow())) || freshPass()); }
function writeLs(p) { p.at = Date.now(); try { LSo().setItem(PASS_KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } }
function stampSave(dst, s) { if (!dst || dst === s) return; dst.passXp = s.passXp; dst.passClaimed = s.passClaimed.slice(); }
/** Copy the pass onto the save (and onto any live in-memory save) so it rides the cloud save. */
function mirrorToSave(p, mut) {
  const s = loadSave(LSo()) || (window.__atq && window.__atq.save) || defaultSave();
  s.passXp = Math.max(+s.passXp || 0, p.xp);
  s.passClaimed = [...new Set([...(Array.isArray(s.passClaimed) ? s.passClaimed : []), ...p.claimed])].sort((a, b) => a - b);
  if (mut) mut(s);
  writeSave(LSo(), s);
  stampSave(window.__atq && window.__atq.save, s); try { stampSave(window.__atq && window.__atq.game && window.__atq.game.save, s); } catch (e) { /* no game */ }
  return s;
}

// ---------- XP ----------
let lastMirror = 0, mirrorTm = 0;
export function addXp(n, why) {
  n = Math.floor(+n || 0); if (n <= 0) return 0;
  try { window.__atqMeta && window.__atqMeta.addPassXP(n, why); } catch (e) { /* AQG-META: every Survivor Pass XP source also feeds the Season Pass */ }
  const p = load(); if (p.xp >= MAX_XP) return 0;
  const t0 = tierOf(p.xp); p.xp = Math.min(MAX_XP, p.xp + n); const t1 = tierOf(p.xp);
  writeLs(p);
  if (t1 > t0) {
    toast('Survivor Pass · Tier ' + t1 + ' reached · ' + rewardText(REWARDS[t1]) + ' ready to claim', 'done'); sfx('confirm');
    mirrorToSave(p); lastMirror = Date.now();
  } else if (Date.now() - lastMirror > 60000) { clearTimeout(mirrorTm); mirrorTm = setTimeout(() => { lastMirror = Date.now(); try { mirrorToSave(load()); } catch (e) { /* save */ } }, 1500); }
  try { window.dispatchEvent(new CustomEvent('atq:passxp', { detail: { n, why, xp: p.xp, tier: t1 } })); } catch (e) { /* ignore */ }
  render(); return n;
}
function onWeeklyBump(ev) {
  const d = (ev && ev.detail) || {}; const n = +d.n || 0;
  switch (d.type) {
    case 'kills': return addXp(n * XP.kills, 'kill');
    case 'headshots': return addXp(n * XP.headshots, 'headshot');
    case 'nights': return addXp(n * XP.nights, 'night');
    case 'jobs': return addXp(n * XP.jobs, 'job');
    case 'loot': return addXp(n * XP.loot, 'loot');
    case 'missions': return addXp(n * XP.missions, 'mission');
    case 'islandMissions': return addXp(n * XP.islandMissions, 'island mission');
    case 'wave': return addXp(XP.wave, 'wave');
    default: return 0;
  }
}

// ---------- paying ----------
function townApi() { try { const T = window.__mpTown; return T && document.body.classList.contains('mptown') && T.bag ? T : null; } catch (e) { return null; } }
function walletCash() { const T = townApi(); if (T) return T.bag.count('cash') | 0; const s = saveNow() || defaultSave(); return s.cash | 0; }
/** Mark tiers claimed (both copies) then pay their combined rewards. Returns the combined reward. */
function payTiers(tiers) {
  const p = load(); const ok = tiers.filter(n => n >= 1 && n <= tierOf(p.xp) && !p.claimed.includes(n));
  if (!ok.length) return null;
  p.claimed = [...new Set([...p.claimed, ...ok])].sort((a, b) => a - b); writeLs(p); // mark first, then pay
  const R = { cash: 0, ammo: 0, meds: 0, titles: [], tiers: ok };
  for (const n of ok) { const r = REWARDS[n] || {}; R.cash += r.cash | 0; R.ammo += r.ammo | 0; R.meds += r.meds | 0; if (r.title) R.titles.push(r.title); }
  const T = townApi();
  const s = mirrorToSave(p, sv => { // story wallet / Survival / title screen (and the town save, which the bag re-syncs from below)
    if (T) return; // inside Quiet Falls the bag is the wallet; it writes the save itself
    sv.cash = (sv.cash | 0) + R.cash; sv.ammo = sv.ammo || {}; sv.ammo.light = (sv.ammo.light | 0) + R.ammo; sv.meds = (sv.meds | 0) + R.meds;
  });
  if (!T) { const live = [window.__atq && window.__atq.save]; try { live.push(window.__atq && window.__atq.game && window.__atq.game.save); } catch (e) { /* no game */ }
    for (const d of live) if (d && d !== s) { d.cash = s.cash; d.ammo = Object.assign(d.ammo || {}, s.ammo); d.meds = s.meds; } }
  if (T) { try { if (R.cash) T.bag.add('cash', R.cash); if (R.ammo) T.bag.add('ammo_light', R.ammo); if (R.meds) T.bag.add('medkit', R.meds); T.syncBagToSave && T.syncBagToSave(); T.seedLoadout && T.seedLoadout(); } catch (e) { /* bag */ } }
  for (const id of R.titles) { try { grantTitle(id, false); } catch (e) { /* titles */ } }
  try { const sc = document.getElementById('shopCash'); if (sc) sc.innerHTML = 'Cash: $' + s.cash + '  ·  Level ' + (s.level || 1); const pc = document.getElementById('profCash'); if (pc) pc.textContent = '$' + s.cash; } catch (e) { /* ignore */ }
  return R;
}
function rText(R) { const parts = []; if (R.cash) parts.push('+$' + R.cash.toLocaleString('en-US')); if (R.ammo) parts.push(R.ammo + ' rounds'); if (R.meds) parts.push(R.meds + ' medkit' + (R.meds > 1 ? 's' : '')); for (const id of R.titles) { const t = PASS_TITLES.find(x => x.id === id); if (t) parts.push('"' + t.name + '"'); } return parts.join(' · '); }
export function claimTier(n) {
  const R = payTiers([n | 0]); if (!R) { render(); return null; }
  toast('Tier ' + n + ' claimed · ' + rText(R), 'ok'); sfx('confirm'); render(); return R;
}
/** Claim every ready tier, up to CLAIM_ALL_CASH_CAP cash per tap (the rest stays claimable). */
export function claimAll() {
  const ready = readyTiers(load()); if (!ready.length) { render(); return null; }
  const pick = []; let cash = 0;
  for (const n of ready) { const c = (REWARDS[n] && REWARDS[n].cash) | 0; if (pick.length && cash + c > CLAIM_ALL_CASH_CAP) continue; pick.push(n); cash += c; }
  const R = payTiers(pick); if (!R) { render(); return null; }
  const left = readyTiers(load()).length;
  toast('Claimed ' + R.tiers.length + ' tier' + (R.tiers.length > 1 ? 's' : '') + ' · ' + rText(R) + (left ? ' · ' + left + ' more to claim' : ''), 'ok'); sfx('confirm'); render(); return R;
}
export const passReady = () => readyTiers(load()).length;

// ---------- toast ----------
let tEl = null, tTm = 0;
function toast(msg, kind) {
  if (!document.body) return;
  if (!tEl) { tEl = document.createElement('div'); tEl.id = 'spToast'; document.body.appendChild(tEl); }
  tEl.innerHTML = '<span class="spi">◆</span>' + esc(msg); tEl.className = 'on' + (kind ? ' ' + kind : '');
  clearTimeout(tTm); tTm = setTimeout(() => { if (tEl) tEl.className = ''; }, 4200);
}

// ---------- panel ----------
const ICON = {
  cash: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="5" y="16" width="54" height="32" rx="4" fill="#3f8f4f" stroke="#1a1410" stroke-width="2"/><rect x="10" y="21" width="44" height="22" rx="2" fill="none" stroke="#a9e6b0" stroke-width="1.6"/><circle cx="32" cy="32" r="8" fill="#ffd34a" stroke="#1a1410" stroke-width="2"/><text x="32" y="37" text-anchor="middle" font-family="system-ui" font-weight="800" font-size="13" fill="#1a1410">$</text></svg>',
  meds: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="16" width="52" height="38" rx="6" fill="#e9eef0" stroke="#1a1410" stroke-width="2"/><path d="M27 26h10v8h8v8h-8v8H27v-8h-8v-8h8z" fill="#d6372f" stroke="#1a1410" stroke-width="1.6"/></svg>',
  ammo: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="22" width="48" height="32" rx="4" fill="#5b6b3a" stroke="#1a1410" stroke-width="2"/><g fill="#e0b54a" stroke="#1a1410" stroke-width="1.4"><path d="M18 22v-8a4 4 0 0 1 8 0v8z"/><path d="M28 22v-8a4 4 0 0 1 8 0v8z"/><path d="M38 22v-8a4 4 0 0 1 8 0v8z"/></g><rect x="14" y="32" width="36" height="8" rx="2" fill="#ffd34a" stroke="#1a1410" stroke-width="1.4"/></svg>',
  title: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6l7.5 15.6 17 2.4-12.3 12 3 17L32 44.8 16.8 53l3-17-12.3-12 17-2.4z" fill="#ffd34a" stroke="#1a1410" stroke-width="2" stroke-linejoin="round"/><path d="M32 17l3.6 7.6 8.3 1.2-6 5.9 1.4 8.3L32 36l-7.3 4 1.4-8.3-6-5.9 8.3-1.2z" fill="#fff0a8"/></svg>',
};
const mainIcon = r => r.title ? ICON.title : r.cash ? ICON.cash : r.ammo ? ICON.ammo : ICON.meds;
let panel = null, scrolled = false;
function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'survPass'; panel.className = 'spWrap';
  panel.innerHTML = `<div class="spPanel" role="dialog" aria-label="Survivor Pass">
    <div class="spHead"><div class="spTitle"><h2>Survivor Pass</h2><span class="spFree">FREE · 20 TIERS</span></div><div class="spCash" id="spCash"></div></div>
    <div class="spProg"><div class="spTier" id="spTier"></div><div class="spBarW"><div class="spBarTop"><span id="spXpTxt"></span><span id="spNext"></span></div><div class="spBar"><i id="spBar"></i></div></div></div>
    <div class="spStrip" id="spStrip" role="list"></div>
    <div class="spEarn" id="spEarn"></div>
    <div class="spFoot"><span class="spNote">Rewards go to your shared wallet · Story, Survival and Quiet Falls</span><div class="spBtns"><button type="button" class="spAll" id="spAll">Claim All</button><button type="button" class="back primary" id="spBack">Back</button></div></div></div>`;
  document.body.appendChild(panel);
  panel.addEventListener('click', e => {
    const c = e.target.closest && e.target.closest('[data-claim]'); if (c) { e.preventDefault(); claimTier(+c.getAttribute('data-claim')); return; }
    if (e.target.closest && e.target.closest('#spAll')) { e.preventDefault(); claimAll(); return; }
    if (e.target.id === 'spBack' || e.target === panel) closePass();
  });
  return panel;
}
export function openPass() { ensurePanel(); scrolled = false; render(); panel.classList.add('on'); document.body.classList.add('spOpen'); const p = load(); if (p.seen !== tierOf(p.xp)) { p.seen = tierOf(p.xp); writeLs(p); } scrollToCurrent(); }
export function closePass() { if (panel) panel.classList.remove('on'); document.body.classList.remove('spOpen'); }
export const passOpen = () => !!(panel && panel.classList.contains('on'));
function scrollToCurrent() {
  if (!panel || scrolled) return; scrolled = true;
  requestAnimationFrame(() => { try { const strip = panel.querySelector('#spStrip'); const p = load(); const ready = readyTiers(p); const n = ready.length ? ready[0] : Math.min(PASS_TIERS, tierOf(p.xp) + 1);
    const el = strip.querySelector('[data-tier="' + n + '"]'); if (el) strip.scrollLeft = Math.max(0, el.offsetLeft - strip.clientWidth / 2 + el.offsetWidth / 2); } catch (e) { /* scroll */ } });
}
function render() {
  const p = load(); const pr = progress(p.xp); const ready = readyTiers(p);
  document.querySelectorAll('.spBadge').forEach(b => { b.textContent = ready.length ? String(ready.length) : ''; b.classList.toggle('on', !!ready.length); });
  const sub = document.getElementById('spPaneTxt'); if (sub) sub.textContent = ready.length ? 'Tier ' + pr.tier + ' · ' + ready.length + ' to claim' : pr.max ? 'Tier 20 · complete' : 'Tier ' + pr.tier + ' · ' + pr.pct + '% to Tier ' + (pr.tier + 1);
  if (!panel) return;
  panel.querySelector('#spCash').innerHTML = 'Wallet <b>$' + walletCash().toLocaleString('en-US') + '</b>';
  panel.querySelector('#spTier').innerHTML = '<small>TIER</small><b>' + pr.tier + '</b>';
  panel.querySelector('#spXpTxt').textContent = pr.max ? 'Pass complete · ' + p.xp.toLocaleString('en-US') + ' XP' : pr.into.toLocaleString('en-US') + ' / ' + pr.need.toLocaleString('en-US') + ' XP';
  panel.querySelector('#spNext').textContent = pr.max ? 'All 20 tiers reached' : 'Next: Tier ' + (pr.tier + 1) + ' · ' + rewardText(REWARDS[pr.tier + 1]);
  panel.querySelector('#spBar').style.width = pr.pct + '%';
  let h = '';
  for (let n = 1; n <= PASS_TIERS; n++) {
    const r = REWARDS[n]; const reached = pr.tier >= n, claimed = p.claimed.includes(n), cur = !reached && n === pr.tier + 1;
    const ttl = r.title ? PASS_TITLES.find(x => x.id === r.title) : null;
    const act = claimed ? '<span class="spDone">✓ Claimed</span>' : reached ? `<button type="button" class="spClaim" data-claim="${n}">Claim</button>` : `<span class="spLock">${cur ? pr.pct + '%' : '🔒 ' + tierAt(n).toLocaleString('en-US') + ' XP'}</span>`;
    h += `<div class="spCard${reached ? ' got' : ''}${claimed ? ' claimed' : ''}${reached && !claimed ? ' ready' : ''}${cur ? ' cur' : ''}${ttl ? ' gold' : ''}" data-tier="${n}" role="listitem">
      <div class="spN">TIER ${n}</div><div class="spIc">${mainIcon(r)}</div>
      ${ttl ? `<div class="spTt">${esc(ttl.name)}</div>` : ''}<div class="spRw">${esc(rewardText(Object.assign({}, r, { title: null })))}</div><div class="spAct">${act}</div></div>`;
  }
  panel.querySelector('#spStrip').innerHTML = h;
  panel.querySelector('#spEarn').innerHTML = '<b>Earn Pass XP:</b> ' + XP_SRC.map(([k, v]) => esc(k) + ' <i>+' + v + '</i>').join(' · ');
  const all = panel.querySelector('#spAll'); all.disabled = !ready.length; all.textContent = ready.length ? 'Claim All (' + ready.length + ')' : 'Claim All';
}
export const renderPass = () => render();

const CSS = `
#survPass{position:fixed;inset:0;z-index:95;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.84);padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
#survPass.on{display:flex}
#survPass .spPanel{width:min(760px,96vw);max-height:100%;display:flex;flex-direction:column;gap:6px;background:linear-gradient(180deg,rgba(26,20,6,.97),rgba(8,20,12,.97));border:1px solid #8a6d22;border-radius:12px;padding:9px 13px;box-sizing:border-box;color:#eef3ea;box-shadow:0 8px 30px #000a;min-height:0}
#survPass .spHead{display:flex;justify-content:space-between;align-items:center;gap:10px}
#survPass .spTitle{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
#survPass h2{margin:0;color:#ffd34a;letter-spacing:.08em;font-size:18px;text-shadow:0 1px 0 #000}
#survPass .spFree{font:800 10px system-ui;letter-spacing:.12em;color:#1b1404;background:#9be37a;border-radius:999px;padding:2px 8px}
#survPass .spCash{font:12px system-ui;white-space:nowrap;padding:4px 9px;border-radius:999px;background:#0007;border:1px solid #3a3416}
#survPass .spCash b{color:#9be37a;font-size:13px}
#survPass .spProg{display:flex;align-items:center;gap:10px}
#survPass .spTier{flex-shrink:0;width:52px;height:52px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe9a8,#e0a91f 60%,#8a6012);border:2px solid #1a1410;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#1b1404;box-shadow:0 0 12px #ffd34a55}
#survPass .spTier small{font:800 8.5px system-ui;letter-spacing:.1em;margin-bottom:-2px}
#survPass .spTier b{font:900 22px/1 system-ui}
#survPass .spBarW{flex:1;min-width:0}
#survPass .spBarTop{display:flex;justify-content:space-between;gap:8px;font:650 12px system-ui;margin-bottom:4px}
#survPass .spBarTop span:last-child{opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
#survPass .spBar{height:10px;border-radius:6px;background:#0009;border:1px solid #3a3416;overflow:hidden}
#survPass .spBar i{display:block;height:100%;background:linear-gradient(90deg,#b8860b,#ffd34a);transition:width .35s}
#survPass .spStrip{display:flex;gap:7px;overflow-x:auto;overflow-y:hidden;padding:3px 2px 6px;-webkit-overflow-scrolling:touch;scroll-snap-type:x proximity;min-height:0;flex:1 1 auto;touch-action:pan-x}
#survPass .spCard{flex:0 0 108px;scroll-snap-align:center;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 6px 7px;border-radius:10px;background:rgba(0,0,0,.34);border:1px solid #2b3a22;box-sizing:border-box;text-align:center;min-height:0}
#survPass .spCard.gold{border-color:#6b5620;background:rgba(80,62,14,.28)}
#survPass .spCard.got{border-color:#7fd49a}
#survPass .spCard.ready{border-color:#ffd34a;box-shadow:0 0 0 1px #ffd34a inset,0 0 10px #ffd34a44}
#survPass .spCard.claimed{opacity:.6}
#survPass .spCard.cur{border-color:#cfd8c8;border-style:dashed}
#survPass .spN{font:800 10.5px system-ui;letter-spacing:.1em;color:#cfe8d4}
#survPass .spCard.gold .spN{color:#ffd34a}
#survPass .spIc svg{width:38px;height:38px;display:block}
#survPass .spTt{font:800 11.5px/1.1 system-ui;color:#ffd34a}
#survPass .spRw{font:600 11px/1.2 system-ui;opacity:.9;min-height:13px}
#survPass .spAct{margin-top:auto}
#survPass .spClaim{min-height:32px;padding:3px 14px;border-radius:8px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 12.5px system-ui;cursor:pointer;margin:0;width:auto}
#survPass .spDone{font:700 11.5px system-ui;color:#7fd49a}
#survPass .spLock{font:650 10.5px system-ui;opacity:.75;white-space:nowrap}
#survPass .spEarn{font:10.5px/1.3 system-ui;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#survPass .spEarn i{font-style:normal;color:#ffd34a;font-weight:700}
#survPass .spFoot{display:flex;align-items:center;justify-content:space-between;gap:10px}
#survPass .spNote{font:10.5px system-ui;opacity:.65}
#survPass .spBtns{display:flex;gap:8px;flex-shrink:0}
#survPass .spAll{min-height:38px;padding:6px 16px;border-radius:8px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 14px system-ui;cursor:pointer;margin:0;width:auto}
#survPass .spAll:disabled{opacity:.4;cursor:default}
#survPass .spFoot .back{min-height:38px;min-width:96px;margin:0;width:auto;font:600 15px system-ui;color:#eafff0;background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));border:1px solid #7fd49a;border-radius:8px;padding:6px 16px;cursor:pointer}
@media (max-height:430px){#survPass .spPanel{padding:7px 11px;gap:4px}#survPass h2{font-size:16px}#survPass .spTier{width:44px;height:44px}#survPass .spTier b{font-size:19px}#survPass .spIc svg{width:32px;height:32px}#survPass .spCard{flex-basis:100px;padding:5px 5px 6px}}
@media (max-width:620px){#survPass .spNote{display:none}}
#spToast{position:fixed;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 70px);transform:translate(-50%,-8px);z-index:96;max-width:min(70vw,520px);padding:4px 12px;border-radius:999px;background:rgba(26,20,6,.94);border:1px solid #ffd34a;color:#ffe9a8;font:650 11.5px/1.25 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
body.spOpen #spToast{top:calc(max(4px,env(safe-area-inset-top)) + 4px)}
#spToast.on{opacity:1;transform:translate(-50%,0)}
#spToast.ok{border-color:#9be37a;color:#d9ffd0}
#spToast .spi{color:#ffd34a;margin-right:6px}
.spBadge{display:none;position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#ff5a3c;color:#fff;font:800 11px/18px system-ui;text-align:center;box-sizing:border-box;box-shadow:0 0 0 2px #1a1410}
.spBadge.on{display:block}
#btnPass,#btnPPass{position:relative}
`;

// ---------- entry points ----------
function injectButtons() {
  const pane = document.getElementById('paneOnline');
  if (pane && !document.getElementById('btnPass')) {
    const b = document.createElement('button'); b.id = 'btnPass'; b.type = 'button';
    b.innerHTML = 'Survivor Pass<small id="spPaneTxt">Free · 20 tiers</small><span class="spBadge"></span>';
    const before = document.getElementById('btnCustom'); // half-width, sits beside Daily Rewards above My Character
    if (before) pane.insertBefore(b, before); else pane.appendChild(b);
    b.addEventListener('click', () => openPass());
  }
  const pz = document.querySelector('#pause .panel');
  if (pz && !document.getElementById('btnPPass')) {
    const b = document.createElement('button'); b.id = 'btnPPass'; b.type = 'button';
    b.innerHTML = 'Survivor Pass<span class="spBadge"></span>'; b.style.gridColumn = '1/-1';
    const before = document.getElementById('btnQuit');
    if (before) pz.insertBefore(b, before); else pz.appendChild(b);
    b.addEventListener('click', () => openPass());
  }
}

export function initPass() {
  if (document.getElementById('sp-css')) return;
  const st = document.createElement('style'); st.id = 'sp-css'; st.textContent = landCss(CSS); /* v1.9.209 QA: rotated-portrait copy, see landCss.js */ document.head.appendChild(st);
  injectButtons(); setTimeout(injectButtons, 1500);
  addEventListener('atq:wkbump', onWeeklyBump);
  addEventListener('atq:supplydrop', () => addXp(XP.supply, 'supply drop'));
  addEventListener('atq:boss', () => addXp(XP.boss, 'boss'));
  addEventListener('atq:pvpkill', () => addXp(XP.pvp, 'pvp'));
  // a claimed tier from another device (cloud pull) or a fresh save: keep the mirror healed
  try { const p = load(); const s = saveNow(); if (s && (p.xp > (+s.passXp || 0) || p.claimed.some(n => !(s.passClaimed || []).includes(n)))) mirrorToSave(p); } catch (e) { /* save */ }
  render();
  setInterval(() => { render(); }, 20000);
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqPass = { load, addXp, claim: claimTier, claimAll, open: openPass, close: closePass, render, ready: passReady, tierAt, tierCost, tierOf, REWARDS, XP, MAX_XP, merge: mergePass,
      reset: () => { LSo().removeItem(PASS_KEY); const s = loadSave(LSo()); if (s) { delete s.passXp; delete s.passClaimed; writeSave(LSo(), s); } render(); return load(); } };
  }
}
