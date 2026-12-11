// AQG-120 New Player Welcome Starter Pack (Lone Keem Studios). One-time popup on the title screen:
//   $500 cash (shared wallet = save.cash) · 9mm Pistol + 48 rounds (save.owned / save.ammo.light / save.mags, equipped if nothing else is)
//   · 1 Medkit (save.meds) · "Day One Survivor" title (ui/weekly.js grantTitle -> equipped when the player never picked a title).
// One-time guard: localStorage 'atq.welcome.v1' AND save.welcomePackClaimed (the save rides the existing Google cloud save and merges "claimed stays claimed"
// in mp/savemerge.js), the flag is written BEFORE anything is paid, and the claim re-reads storage, so a refresh / double tap / second tab can never pay twice.
import { WEAPONS, defaultSave, loadSave, writeSave } from '../game/data.js';
import { weaponIcon } from './weaponBar.js';
import { grantTitle } from './weekly.js';

export const WELCOME_KEY = 'atq.welcome.v1';
export const PACK = { cash: 500, weapon: 'pistol', ammoKind: 'light', ammo: 48, meds: 1, title: 'day_one', titleName: 'Day One Survivor' };
const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wname = () => (WEAPONS[PACK.weapon] && WEAPONS[PACK.weapon].name) || '9mm Pistol';

function lsFlag() { try { const j = JSON.parse(LSo().getItem(WELCOME_KEY) || 'null'); return !!(j && j.claimed); } catch (e) { return false; } }
function saveNow() { return loadSave(LSo()) || (window.__atq && window.__atq.save) || null; }
/** Claimed on this device (localStorage) or on the account (the cloud-synced save carries the flag). Heals whichever copy is missing. */
export function isClaimed() {
  const sv = saveNow(); const sf = !!(sv && sv.welcomePackClaimed === true), lf = lsFlag();
  if (sf && !lf) { try { LSo().setItem(WELCOME_KEY, JSON.stringify({ claimed: 1, at: Date.now() })); } catch (e) { /* private mode */ } }
  return sf || lf;
}

// ---------- shared wallet ----------
function townApi() { try { const T = window.__mpTown; return T && document.body.classList.contains('mptown') && T.bag ? T : null; } catch (e) { return null; } }
function walletCash() { const T = townApi(); if (T) return T.bag.count('cash') | 0; const s = saveNow() || defaultSave(); return s.cash | 0; }
function stamp(dst, s) { // copy the changed fields onto another live copy of the save (main's `save`, a running game's save)
  if (!dst || dst === s) return; dst.cash = s.cash; dst.owned = s.owned.slice(); dst.ammo = Object.assign(dst.ammo || {}, s.ammo); dst.mags = Object.assign(dst.mags || {}, s.mags); dst.meds = s.meds; dst.cur = s.cur; dst.welcomePackClaimed = true;
}
/** Pay the pack out. Returns what was granted. */
function payout() {
  const W = WEAPONS[PACK.weapon]; const T = townApi();
  const s = loadSave(LSo()) || (window.__atq && window.__atq.save) || defaultSave();
  s.owned = Array.isArray(s.owned) ? s.owned : ['fists']; s.ammo = s.ammo || {}; s.mags = s.mags || {};
  const had = s.owned.includes(PACK.weapon);
  s.cash = (s.cash | 0) + PACK.cash;
  if (!had) s.owned.push(PACK.weapon);
  s.ammo[PACK.ammoKind] = (s.ammo[PACK.ammoKind] | 0) + PACK.ammo;
  s.mags[PACK.weapon] = Math.max(+s.mags[PACK.weapon] || 0, W.mag | 0); // a full magazine in the gun
  s.meds = (s.meds | 0) + PACK.meds;
  const equipped = !s.cur || s.cur === 'fists'; if (equipped) s.cur = PACK.weapon;
  s.welcomePackClaimed = true;
  const t = grantTitle(PACK.title, true); // title first so the save write below pushes it to the cloud together
  writeSave(LSo(), s);
  stamp(window.__atq && window.__atq.save, s); try { stamp(window.__atq && window.__atq.game && window.__atq.game.save, s); } catch (e) { /* no game yet */ }
  if (T) { // opened from inside Quiet Falls: the town bag is the wallet, mirror the grant into it
    try { T.bag.add('cash', PACK.cash); if (!T.bag.count(PACK.weapon)) (T.bag.give || T.bag.add).call(T.bag, PACK.weapon, 1); T.bag.add('ammo_light', PACK.ammo); T.bag.add('medkit', PACK.meds); T.syncBagToSave && T.syncBagToSave(); T.seedLoadout && T.seedLoadout(); } catch (e) { /* bag */ }
  }
  try { const sc = document.getElementById('shopCash'); if (sc) sc.innerHTML = 'Cash: $' + s.cash + '  ·  Level ' + (s.level || 1); const pc = document.getElementById('profCash'); if (pc) pc.textContent = '$' + s.cash; } catch (e) { /* ignore */ }
  return { cash: s.cash, hadWeapon: had, equipped, title: t };
}
let last = null;
/** Claim once. Re-reads storage and writes the flag BEFORE paying, so a double tap / second tab can never pay twice. */
export function claim() {
  if (isClaimed()) { render(); return null; }
  try { LSo().setItem(WELCOME_KEY, JSON.stringify({ claimed: 1, at: Date.now() })); } catch (e) { /* private mode */ }
  const r = payout();
  last = r;
  try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('confirm'); } catch (e) { /* sfx */ }
  toast('Starter Pack claimed · +$' + PACK.cash + ' · ' + wname() + ' · Medkit · ' + PACK.titleName);
  render(); return r;
}

// ---------- toast ----------
let tEl = null, tTm = 0;
function toast(msg) { if (!document.body) return; if (!tEl) { tEl = document.createElement('div'); tEl.id = 'wpToast'; document.body.appendChild(tEl); } tEl.textContent = msg; tEl.className = 'on'; clearTimeout(tTm); tTm = setTimeout(() => { if (tEl) tEl.className = ''; }, 5200); }

// ---------- popup ----------
const ICON_CASH = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="5" y="16" width="54" height="32" rx="4" fill="#3f8f4f" stroke="#1a1410" stroke-width="2"/><rect x="10" y="21" width="44" height="22" rx="2" fill="none" stroke="#a9e6b0" stroke-width="1.6"/><circle cx="32" cy="32" r="8" fill="#ffd34a" stroke="#1a1410" stroke-width="2"/><text x="32" y="37" text-anchor="middle" font-family="system-ui" font-weight="800" font-size="13" fill="#1a1410">$</text></svg>';
const ICON_MED = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="16" width="52" height="38" rx="6" fill="#e9eef0" stroke="#1a1410" stroke-width="2"/><path d="M22 16v-4c0-2 1-3 3-3h14c2 0 3 1 3 3v4" fill="none" stroke="#1a1410" stroke-width="2"/><path d="M27 26h10v8h8v8h-8v8H27v-8h-8v-8h8z" fill="#d6372f" stroke="#1a1410" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const ICON_TITLE = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6l7.5 15.6 17 2.4-12.3 12 3 17L32 44.8 16.8 53l3-17-12.3-12 17-2.4z" fill="#ffd34a" stroke="#1a1410" stroke-width="2" stroke-linejoin="round"/><path d="M32 17l3.6 7.6 8.3 1.2-6 5.9 1.4 8.3L32 36l-7.3 4 1.4-8.3-6-5.9 8.3-1.2z" fill="#fff0a8"/></svg>';
let panel = null;
function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'welcomePack'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'New Player Starter Pack');
  document.body.appendChild(panel);
  panel.addEventListener('click', e => { const t = e.target && e.target.closest ? e.target.closest('button') : null; if (!t) return; e.preventDefault(); if (t.id === 'wpClaim') claim(); else if (t.id === 'wpLater' || t.id === 'wpDone') closeWelcome(); });
  return panel;
}
export function openWelcome() { ensurePanel(); render(); panel.classList.add('on'); }
export function closeWelcome() { if (panel) panel.classList.remove('on'); last = null; }
export const welcomeOpen = () => !!(panel && panel.classList.contains('on'));
function render() {
  if (!panel) return;
  const done = isClaimed(); const wn = esc(wname());
  const tile = (cls, icon, big, sub) => `<div class="wpTile ${cls}${done ? ' got' : ''}"><div class="wpIc">${icon}</div><b>${big}</b><span>${sub}</span>${done ? '<i class="wpTick">✓</i>' : ''}</div>`;
  const msg = done
    ? (last ? '<b>Starter Pack claimed!</b> Wallet <b>$' + walletCash().toLocaleString('en-US') + '</b> · ' + wn + ' is ' + (last.equipped ? 'equipped' : 'in your loadout') + ' · “' + esc(PACK.titleName) + '” ' + (last.title && last.title.equipped ? 'is now your title' : 'unlocked (pick it in Weekly Challenges → Titles)') + '.' : '<b>Starter Pack already claimed</b> on this account. Enjoy Quiet Falls!')
    : 'One-time gift from Lone Keem Studios. Everything goes straight into your game.';
  panel.innerHTML = `<div class="wpCard"><div class="wpHead"><h2>Welcome to Quiet Falls! <em>— New Player Starter Pack</em></h2></div>
    <div class="wpGrid">${tile('cash', ICON_CASH, '$' + PACK.cash + ' Cash', 'Shared wallet, every mode')}${tile('gun', weaponIcon(PACK.weapon), 'Starter Weapon + Ammo', wn + ' · ' + PACK.ammo + ' rounds')}${tile('med', ICON_MED, 'Medkit', 'Heals 50 HP · in your bag')}${tile('ttl', ICON_TITLE, '“' + esc(PACK.titleName) + '” Title', 'Gold, above your name online')}</div>
    <div class="wpFoot"><span class="wpMsg" id="wpMsg">${msg}</span>${done ? '<button type="button" class="wpClaim" id="wpDone">Let’s go</button>' : '<button type="button" class="wpLater" id="wpLater">Later</button><button type="button" class="wpClaim" id="wpClaim">Claim Starter Pack</button>'}</div></div>`;
}

const CSS = `
#welcomePack{position:fixed;inset:0;z-index:98;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.88);padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));box-sizing:border-box}
#welcomePack.on{display:flex}
#welcomePack .wpCard{width:min(780px,96vw);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:10px;background:linear-gradient(170deg,rgba(14,34,22,.98),rgba(8,20,13,.98));border:1px solid #c9a227;border-radius:14px;padding:12px 16px;box-sizing:border-box;color:var(--tx,#e6efe8);box-shadow:0 0 0 1px #0008,0 10px 36px #000b,0 0 26px #ffd34a22}
#welcomePack h2{margin:0;color:#ffd34a;letter-spacing:.04em;font:800 19px/1.2 system-ui,sans-serif;text-align:center}
#welcomePack h2 em{font-style:normal;color:var(--g,#7fd49a);font-weight:700}
#welcomePack .wpGrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
#welcomePack .wpTile{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 6px 9px;border-radius:11px;background:rgba(0,0,0,.32);border:1px solid #2f6b45;text-align:center;min-width:0}
#welcomePack .wpTile.ttl{border-color:#c9a227;background:linear-gradient(160deg,rgba(60,48,8,.5),rgba(14,50,52,.4))}
#welcomePack .wpTile.got{border-color:#9be37a;background:rgba(47,107,69,.3)}
#welcomePack .wpIc{width:52px;height:52px;border-radius:50%;background:radial-gradient(circle,rgba(230,240,232,.2),rgba(230,240,232,.05) 70%);padding:4px;box-sizing:border-box}
#welcomePack .wpIc svg{width:100%;height:100%;display:block}
#welcomePack .wpTile b{font:800 14px/1.2 system-ui,sans-serif;color:#ffd34a}
#welcomePack .wpTile span{font:11.5px/1.25 system-ui,sans-serif;opacity:.88}
#welcomePack .wpTick{position:absolute;top:4px;right:7px;font:900 16px system-ui;font-style:normal;color:#9be37a}
#welcomePack .wpFoot{display:flex;align-items:center;gap:10px}
#welcomePack .wpMsg{flex:1;font:12.5px/1.35 system-ui,sans-serif;opacity:.95}#welcomePack .wpMsg b{color:#ffd34a}
#welcomePack .wpClaim{min-height:48px;padding:6px 24px;border-radius:10px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 16px system-ui,sans-serif;cursor:pointer;margin:0;width:auto;white-space:nowrap;box-shadow:0 0 16px #ffd34a55}
#welcomePack .wpLater{min-height:40px;min-width:70px;margin:0;width:auto;font:600 13px system-ui,sans-serif;color:#cfe3d5;background:transparent;border:1px solid #2f6b45;border-radius:9px;padding:4px 12px;cursor:pointer}
@media (max-height:430px){#welcomePack .wpCard{padding:8px 14px;gap:7px}#welcomePack h2{font-size:17px}#welcomePack .wpIc{width:44px;height:44px;padding:3px}#welcomePack .wpTile{padding:6px 5px 7px;gap:2px}#welcomePack .wpTile b{font-size:13px}#welcomePack .wpTile span{font-size:11px}#welcomePack .wpClaim{min-height:44px}}
@media (max-width:620px){#welcomePack .wpGrid{grid-template-columns:repeat(2,1fr)}#welcomePack .wpFoot{flex-wrap:wrap}}
#wpToast{position:fixed;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 14px);transform:translate(-50%,-8px);z-index:99;max-width:min(88vw,620px);padding:6px 14px;border-radius:999px;background:rgba(6,20,12,.95);border:1px solid #ffd34a;color:#ffe9a8;font:650 12.5px/1.25 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wpToast.on{opacity:1;transform:translate(-50%,0)}`;

const visible = el => { if (!el || el.classList.contains('hidden')) return false; try { const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden'; } catch (e) { return true; } };
let autoDone = false;
const qsHas = re => { try { return re.test(location.search); } catch (e) { return false; } };
/** Pop the pack once per app start: title screen is up and nothing else (age gate, intro, sign-in, profile) is in the way. It sits ABOVE the tutorial offer (which
 *  shows right after), never during gameplay, and never for automated browsers / test URLs (webdriver, ?noprologue=1, ?step=, ?prologue, ?nowelcome) unless ?welcome=1 forces it. */
function autoOpen() {
  if (autoDone || welcomeOpen()) return;
  const force = qsHas(/[?&]welcome=1\b/);
  if (!force) {
    if (typeof navigator !== 'undefined' && navigator.webdriver) { autoDone = true; return; }
    if (qsHas(/[?&](nowelcome|noprologue|prologue|step|god)\b/)) { autoDone = true; return; }
  }
  if (isClaimed()) { autoDone = true; return; }
  if (!visible(document.getElementById('title'))) return;
  if (['#gateIntro', '#gateAge', '#gateAgree', '#gateKids', '#warning', '#accountGate', '#charSel', '#prof', '#mpc', '#online', '#stage:not(.hidden)', '#loginRw.on', '#whatsNew.on'].some(q => visible(document.querySelector(q)))) return;
  if (document.querySelector('.gate:not(.hidden), #gate:not(.hidden)')) return;
  autoDone = true; openWelcome();
}

export function initWelcome() {
  if (document.getElementById('wp-css')) return;
  const st = document.createElement('style'); st.id = 'wp-css'; st.textContent = CSS; document.head.appendChild(st);
  const ai = setInterval(() => { autoOpen(); if (autoDone) clearInterval(ai); }, 900);
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqWelcome = { claimed: isClaimed, claim, open: openWelcome, close: closeWelcome, PACK, reset: () => { LSo().removeItem(WELCOME_KEY); const s = loadSave(LSo()); if (s) { delete s.welcomePackClaimed; writeSave(LSo(), s); } render(); } };
  }
}
