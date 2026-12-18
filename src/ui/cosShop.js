// AQG-121 Cosmetics & Weapon Skins Shop (Lone Keem Studios).
// Spend the shared wallet (Story / Survival / Quiet Falls cash) on weapon skins, jackets & hoodies, hats and backpacks.
// Opened from Multiplayer → Cosmetics Shop on the title menu, the Armory / Store header, and the Quiet Falls pause menu.
// Bought ids ride in save.cosmetics, worn ids in save.cosEq (local save + the Google cloud save, merged in mp/savemerge.js).
// In-game cash only: there are no real-money purchases.
import { defaultSave, loadSave, writeSave } from '../game/data.js';
import { SKINS, JACKETS, HATS, PACKS, DOGS, DOG_MAX, itemOf, ownsItem, equippedOf, buyAndEquip, unequipSlot } from '../game/cosItems.js';
import { landCss } from './landCss.js';

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + (n | 0).toLocaleString('en-US');

// ---------- shared wallet ----------
function townApi() { try { const T = window.__mpTown; return T && document.body.classList.contains('mptown') && T.bag ? T : null; } catch (e) { return null; } }
function liveSave() { const s = (window.__atq && window.__atq.save) || loadSave(LSo()) || defaultSave(); if (!Array.isArray(s.cosmetics)) s.cosmetics = []; return s; }
function walletCash() { const T = townApi(); if (T) return T.bag.count('cash') | 0; return liveSave().cash | 0; }
function pay(n) {
  const T = townApi();
  if (T) { if ((T.bag.count('cash') | 0) < n) return false; if (!T.bag.remove('cash', n)) return false; return true; } // Quiet Falls: the town bag is the wallet (synced back to save.cash below)
  const s = liveSave(); if ((s.cash | 0) < n) return false; s.cash = (s.cash | 0) - n; return true;
}
function commit(s) {
  const T = townApi();
  if (T) { try { const sv = window.__atq && window.__atq.save; if (sv && sv !== s) { sv.cosmetics = s.cosmetics; sv.cosEq = s.cosEq; sv.cosEqAt = s.cosEqAt; } T.syncBagToSave && T.syncBagToSave(); } catch (e) { /* town */ } }
  writeSave(LSo(), (window.__atq && window.__atq.save) || s); // also pushes the Google cloud save (data.js after-write hook)
  try { const sc = document.getElementById('shopCash'); if (sc && /Cash: \$/.test(sc.textContent || '')) sc.firstChild && (sc.firstChild.nodeType === 3 ? (sc.firstChild.textContent = sc.firstChild.textContent.replace(/Cash: \$-?\d+/, 'Cash: $' + walletCash())) : 0); } catch (e) { /* armory line */ }
  try { const pc = document.getElementById('profCash'); if (pc) pc.textContent = '$' + walletCash(); } catch (e) { /* profile */ }
  if (T && T.applyCosmetics) { try { T.applyCosmetics(); } catch (e) { console.warn('cosmetics', e); } }
  try { const G = window.__atq && window.__atq.game; if (G && G.survival && G.refreshSurvivorLook) G.refreshSurvivorLook(); } catch (e) { console.warn('surv cosmetics', e); }
}

// ---------- actions ----------
let tab = 'skins', from = 'title', panel = null, busy = false;
export function buy(id) { // buy if needed + equip
  if (busy) return null; const it = itemOf(id); if (!it) return null;
  busy = true;
  try {
    const s = liveSave(); const had = ownsItem(s, id);
    if (!had && walletCash() < (it.price | 0)) { toast('Not enough cash · ' + it.name + ' costs ' + money(it.price) + '. Earn cash in Story, Survival or Quiet Falls.'); render(); return { ok: false, why: 'cash' }; }
    const r = buyAndEquip(s, id, pay);
    if (r.ok) {
      commit(s); try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('confirm'); } catch (e) { /* sfx */ }
      if (it.slot === 'd') toast((r.bought ? 'Adopted · ' : 'Bringing · ') + it.name + (r.bought && it.price ? ' · −' + money(it.price) : '') + ' · joins you in Quiet Falls & Survival');
      else toast((r.bought ? 'Bought & equipped · ' : 'Equipped · ') + it.name + (r.bought && it.price ? ' · −' + money(it.price) : ''));
    }
    render(); return r;
  } finally { busy = false; }
}
export function takeOff(slot) { const s = liveSave(); const had = equippedOf(s)[slot]; unequipSlot(s, slot); commit(s); toast(slot === 'd' ? (had ? 'Going solo · your dog waits safely at home' : 'Going solo') : 'Taken off'); render(); }

// ---------- icons ----------
function swDefs(id, sw) {
  const [a, b, c, d] = [sw[0], sw[1] || sw[0], sw[2] || sw[1] || sw[0], sw[3] || sw[1] || sw[0]];
  return `<defs><pattern id="cp_${id}" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="${a}"/><path d="M2 3c5-2 8 1 7 5s-6 4-8 1z" fill="${b}"/><path d="M12 12c4-1 8 1 7 5s-5 4-8 2-3-6 1-7z" fill="${c}"/><path d="M14 1c3 0 5 2 3 4s-5 0-3-4zM1 15c2-1 4 1 3 3s-4 1-3-3z" fill="${d}"/></pattern>
  <linearGradient id="cg_${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".55" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
  <pattern id="cc_${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${a}"/><rect width="4" height="4" fill="${b}"/><rect x="4" y="4" width="4" height="4" fill="${b}"/></pattern></defs>`;
}
let pvGun = (() => { try { return localStorage.getItem('atq.cos.pvGun') || 'rifle'; } catch (e) { return 'rifle'; } })();
let PV = null; let DPV = null; // ./dogPreview.js once loaded (3D guard dog pictures) // ./gunPreview.js once loaded (three.js renderer for the real gun pictures)
const PV_GUNS = [['rifle', 'Rifle'], ['pistol', 'Pistol'], ['shotgun', 'Shotgun'], ['smg', 'SMG']];
export function cosIcon(it) { return icon(it); }
function icon(it) {
  const sw = it.sw || ['#555'];
  if (it.slot === 's') {
    const url = PV && PV.previewCached(pvGun, it.id);
    if (url) return `<img class="csGun" src="${url}" alt="${esc(it.name)} on the ${pvGun}" draggable="false">`;
    const fill = it.id === 'ws_std' ? '#2c2f33' : it.mode === 1 ? `url(#cg_${it.id})` : it.mode === 2 ? `url(#cc_${it.id})` : `url(#cp_${it.id})`;
    return `<svg class="csSvg" viewBox="0 0 120 56" aria-hidden="true">${swDefs(it.id, sw)}<path d="M6 20h62l4-6h20l2 6h20v9H96l-3 4H74l-6 18H52l5-18H34l-6 10H14l3-14H6z" fill="${fill}" stroke="#0b0c0d" stroke-width="2" stroke-linejoin="round"/><rect x="66" y="9" width="22" height="5" rx="2" fill="#1a1b1e"/><circle cx="104" cy="24.5" r="2" fill="#0b0c0d"/></svg>`;
  }
  const a = sw[0], b = sw[1] || sw[0];
  if (it.slot === 'd') {
    const url = DPV && DPV.dogCached(it.id);
    if (url) return `<img class="csDog" src="${url}" alt="${esc(it.name)}" draggable="false">`;
    return `<svg viewBox="0 0 96 64" aria-hidden="true"><path d="M18 30c8-4 30-4 46-2l8-12 4 4 2-8 6 10c4 2 6 6 4 9l-10 3-4 10v18h-7l-2-15H34l-4 15h-7l1-17c-6-2-8-6-6-13z" fill="${a}" stroke="#0b0c0d" stroke-width="2" stroke-linejoin="round"/><path d="M18 30c-6-2-10-8-8-14" fill="none" stroke="${a}" stroke-width="5" stroke-linecap="round"/><path d="M40 28c8 2 18 2 24 0" stroke="${b}" stroke-width="5"/><circle cx="80" cy="25" r="1.8" fill="#0b0c0d"/></svg>`;
  }
  const fill = it.id === 'cj_camo_jacket' || it.id === 'cp_scout_camo' ? `url(#cp_${it.id})` : a;
  if (it.slot === 'j') return `<svg viewBox="0 0 80 64" aria-hidden="true">${swDefs(it.id, sw)}<path d="M28 6c4 5 20 5 24 0l14 6 10 26-9 4-6-14v32H19V28l-6 14-9-4 10-26z" fill="${fill}" stroke="#0b0c0d" stroke-width="2" stroke-linejoin="round"/><path d="M30 6c2 9 18 9 20 0" fill="none" stroke="${b}" stroke-width="3"/><path d="M40 13v45" stroke="${b}" stroke-width="2"/><path d="M36 14v10M44 14v10" stroke="${b}" stroke-width="1.6"/></svg>`;
  if (it.slot === 'h') {
    if (/crown/.test(it.id)) return `<svg viewBox="0 0 80 64" aria-hidden="true"><path d="M12 48 8 16l18 14 14-22 14 22 18-14-4 32z" fill="${a}" stroke="#0b0c0d" stroke-width="2" stroke-linejoin="round"/><rect x="12" y="46" width="56" height="9" rx="2" fill="${a}" stroke="#0b0c0d" stroke-width="2"/><circle cx="40" cy="38" r="4" fill="#c0262d" stroke="#0b0c0d" stroke-width="1.4"/><circle cx="25" cy="40" r="3" fill="#2f6bd0"/><circle cx="55" cy="40" r="3" fill="#2f6bd0"/><path d="M16 50h48" stroke="${b}" stroke-width="2"/></svg>`;
    if (/beanie/.test(it.id)) return `<svg viewBox="0 0 80 64" aria-hidden="true"><path d="M14 44c0-22 12-32 26-32s26 10 26 32z" fill="${a}" stroke="#0b0c0d" stroke-width="2"/><rect x="11" y="42" width="58" height="12" rx="4" fill="${a}" stroke="#0b0c0d" stroke-width="2"/><path d="M20 44v10M28 44v10M36 44v10M44 44v10M52 44v10M60 44v10" stroke="#0005" stroke-width="2"/>${/orange/.test(it.id) ? `<circle cx="40" cy="10" r="7" fill="${b}" stroke="#0b0c0d" stroke-width="2"/>` : ''}</svg>`;
    if (/bucket/.test(it.id)) return `<svg viewBox="0 0 80 64" aria-hidden="true"><path d="M22 40l4-22c1-5 27-5 28 0l4 22z" fill="${a}" stroke="#0b0c0d" stroke-width="2"/><ellipse cx="40" cy="44" rx="34" ry="9" fill="${a}" stroke="#0b0c0d" stroke-width="2"/><path d="M23 36h34" stroke="${b}" stroke-width="4"/></svg>`;
    const back = /back/.test(it.id);
    return `<svg viewBox="0 0 80 64" aria-hidden="true"><path d="M14 42c0-18 10-28 26-28s26 10 26 28z" fill="${a}" stroke="#0b0c0d" stroke-width="2"/><path d="${back ? 'M14 42c-6 0-12 2-12 6h18z' : 'M66 42c8 0 14 2 14 6H46z'}" fill="${b}" stroke="#0b0c0d" stroke-width="2"/><circle cx="40" cy="14" r="3" fill="${b}"/><path d="M40 15v26M27 18l6 23M53 18l-6 23" stroke="#0004" stroke-width="1.5"/></svg>`;
  }
  return `<svg viewBox="0 0 80 64" aria-hidden="true">${swDefs(it.id, sw)}<rect x="20" y="10" width="40" height="48" rx="12" fill="${fill}" stroke="#0b0c0d" stroke-width="2"/><rect x="26" y="34" width="28" height="18" rx="5" fill="${b}" stroke="#0b0c0d" stroke-width="1.6"/><path d="M30 10c0-8 20-8 20 0" fill="none" stroke="#0b0c0d" stroke-width="3"/><path d="M26 34h28" stroke="#0b0c0d" stroke-width="1.4"/><rect x="36" y="31" width="8" height="6" rx="1.5" fill="#c9a227"/></svg>`;
}

// ---------- panel ----------
function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'cosShop'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Cosmetics Shop');
  document.body.appendChild(panel);
  panel.addEventListener('click', e => {
    const t = e.target && e.target.closest ? e.target.closest('button') : null; if (!t) return; e.preventDefault(); e.stopPropagation();
    if (t.id === 'csClose') return closeCosShop();
    if (t.dataset.pv) { pvGun = t.dataset.pv; try { localStorage.setItem('atq.cos.pvGun', pvGun); } catch (e) { /* private mode */ } render(); return; }
    if (t.dataset.tab) { tab = t.dataset.tab; render(); const g = panel.querySelector('.csBody'); if (g) g.scrollTop = 0; return; }
    if (t.dataset.tn) { closeCosShop(); import('./tournamentUi.js').then(m => m.openTournament('shop')).catch(e => console.warn('tournament', e)); return; }
    if (t.dataset.buy) return void buy(t.dataset.buy);
    if (t.dataset.off) return void takeOff(t.dataset.off);
  });
  return panel;
}
export function openCosShop(f) { from = f || 'title'; ensurePanel(); render(); panel.classList.add('on'); document.body.classList.add('cosopen'); }
export function closeCosShop() { if (!panel) return; panel.classList.remove('on'); document.body.classList.remove('cosopen'); }
export const cosShopOpen = () => !!(panel && panel.classList.contains('on'));

function card(it, s, eq) {
  const own = ownsItem(s, it.id); const on = it.slot === 's' ? (eq.s || 'ws_std') === it.id : eq[it.slot] === it.id;
  const cash = walletCash(); const short = !own && cash < (it.price | 0);
  const badge = on ? '<i class="csBadge eq">EQUIPPED</i>' : own ? '<i class="csBadge own">OWNED</i>' : '';
  const price = it.trophy ? `<span class="csPrice tr">${own ? 'Unlocked · trophy' : 'Not for sale'}</span>` : it.price ? (own ? '<span class="csPrice own">Owned</span>' : `<span class="csPrice">${money(it.price)}</span>`) : '<span class="csPrice own">Free</span>';
  const inf = it.from === 'infection'; const ffa = it.src === 'ffa';
  let btn;
  if (it.trophy && !own) btn = inf ? `<button type="button" class="csBtn" disabled>☣ Infection reward</button>` : it.earn === 'town' ? `<button type="button" class="csBtn tn" disabled>Win in town</button>` : it.src === 'ffa' ? `<button type="button" class="csBtn tn" disabled>Free-for-all reward</button>` : `<button type="button" class="csBtn tn" data-tn="1">🏆 Weekend Tournament</button>`;
  else if (on) btn = it.slot === 's' || it.id === 'ws_std' ? '<button type="button" class="csBtn done" disabled>Equipped ✓</button>' : `<button type="button" class="csBtn off" data-off="${it.slot}">Take off</button>`;
  else if (own) btn = `<button type="button" class="csBtn eqb" data-buy="${it.id}">Equip</button>`;
  else btn = `<button type="button" class="csBtn buy" data-buy="${it.id}"${short ? ' disabled' : ''}>${short ? 'Need ' + money(it.price) : 'Buy & Equip'}</button>`;
  const trophyTag = inf ? '☣ Infection' : it.earn === 'town' ? 'Town co-op' : it.src === 'ffa' ? '🎯 Free-for-all' : '🏆 Tournament Trophy';
  return `<div class="csCard${on ? ' on' : ''}${it.trophy ? ' trophy' : ''}" data-id="${it.id}">${badge}<div class="csIc">${icon(it)}</div>${it.trophy ? `<i class="csTrophy">${trophyTag}</i>` : ''}<b>${esc(it.name)}</b><span class="csBl">${esc(it.blurb)}</span><div class="csRow">${price}${btn}</div></div>`;
}
const DOG_NONE = { id: 'gd_none', name: 'No Dog', blurb: 'Go solo. Your dogs wait safely at home.' };
function dogStats(it) {
  const st = it.st; const rows = [['Speed', st.spd / DOG_MAX.spd, st.spd.toFixed(1) + ' m/s'], ['Bite', (st.bite / st.cd) / DOG_MAX.dps, st.bite + ' / ' + st.cd + 's'], ['Alert', st.alert / DOG_MAX.alert, st.alert + ' m']];
  return `<div class="csSt">${rows.map(([n, f, v]) => `<div class="csStR"><span>${n}</span><i><u style="width:${Math.max(8, Math.round(f * 100))}%"></u></i><em>${v}</em></div>`).join('')}</div>`;
}
function dogCard(it, s, eq) {
  if (it === DOG_NONE) {
    const on = !eq.d;
    return `<div class="csCard csDogC${on ? ' on' : ''}" data-id="gd_none">${on ? '<i class="csBadge eq">SELECTED</i>' : ''}<div class="csIc"><svg viewBox="0 0 80 64" aria-hidden="true"><path d="M12 32 40 10l28 22v24H12z" fill="#3a4a3e" stroke="#0b0c0d" stroke-width="2" stroke-linejoin="round"/><rect x="33" y="38" width="14" height="18" rx="2" fill="#20291f" stroke="#0b0c0d" stroke-width="2"/><g fill="#9be37a"><circle cx="58" cy="44" r="3"/><circle cx="64" cy="40" r="2"/><circle cx="66" cy="47" r="2"/><circle cx="60" cy="51" r="2"/></g></svg></div><b>${DOG_NONE.name}</b><span class="csBl">${DOG_NONE.blurb}</span><div class="csSt csSolo">Solo run · no companion</div><div class="csRow"><span class="csPrice own">Free</span>${on ? '<button type="button" class="csBtn done" disabled>Going solo ✓</button>' : '<button type="button" class="csBtn eqb" data-off="d">Go solo</button>'}</div></div>`;
  }
  const own = ownsItem(s, it.id), on = eq.d === it.id, short = !own && walletCash() < (it.price | 0);
  const badge = on ? '<i class="csBadge eq">WITH YOU</i>' : own ? '<i class="csBadge own">OWNED</i>' : '';
  const price = own ? '<span class="csPrice own">Owned</span>' : `<span class="csPrice">${money(it.price)}</span>`;
  const btn = on ? '<button type="button" class="csBtn off" data-off="d">Leave at home</button>' : own ? `<button type="button" class="csBtn eqb" data-buy="${it.id}">Bring this dog</button>` : `<button type="button" class="csBtn buy" data-buy="${it.id}"${short ? ' disabled' : ''}>${short ? 'Need ' + money(it.price) : 'Adopt & Bring'}</button>`;
  return `<div class="csCard csDogC${on ? ' on' : ''}" data-id="${it.id}">${badge}<div class="csIc">${icon(it)}</div><b>${esc(it.name)} <span class="csTier" title="Tier ${it.tier}">${'★'.repeat(it.tier)}</span></b><span class="csBl">${esc(it.blurb)}</span>${dogStats(it)}<div class="csRow">${price}${btn}</div></div>`;
}
function render() {
  if (!panel) return;
  const s = liveSave(); const eq = equippedOf(s); for (const k of Object.keys(eq)) if (!ownsItem(s, eq[k])) delete eq[k];
  const sec = (name, list) => `<h3>${name}</h3><div class="csGrid">${list.map(it => card(it, s, eq)).join('')}</div>`;
  const body = tab === 'dogs'
    ? `<p class="csNote">Bring a loyal guard dog into Quiet Falls (Online Multiplayer) and Survival, or go solo. It barks when a zombie sneaks up behind you and bites walkers near you. Better dogs run faster, bite harder and faster, and spot sneak attacks from farther away. Other players see your dog too.</p><div class="csGrid csDogs">${[DOG_NONE, ...DOGS].map(it => dogCard(it, s, eq)).join('')}</div>`
    : tab === 'skins'
    ? `<div class="csPvRow"><span class="csPvL">Preview on</span>${PV_GUNS.map(([id, n]) => `<button type="button" data-pv="${id}" class="csPv${pvGun === id ? ' on' : ''}">${n}</button>`).join('')}</div><p class="csNote">One skin covers every gun you hold, first and third person, in Survival and Quiet Falls (other players see it too). Story Mode keeps the factory look.</p><div class="csGrid csSkins">${SKINS.map(it => card(it, s, eq)).join('')}</div>`
    : `<p class="csNote">Wear them in Quiet Falls; other players see your look. Nothing changes your character unless you equip it. Backpacks are look-only (carry space still comes from Armory bags).</p>${sec('Jackets &amp; Hoodies', JACKETS)}${sec('Hats &amp; Caps', HATS)}${sec('Backpacks', PACKS)}`;
  const keepScroll = panel.querySelector('.csBody'); const st = keepScroll ? keepScroll.scrollTop : 0;
  panel.innerHTML = `<div class="csCard0"><div class="csHead"><h2>Cosmetics Shop</h2><span class="csCash" id="csCash">${money(walletCash())}</span><button type="button" id="csClose" aria-label="Close">✕</button></div>
    <div class="csTabs"><button type="button" data-tab="skins" class="${tab === 'skins' ? 'on' : ''}">Weapon Skins</button><button type="button" data-tab="gear" class="${tab === 'gear' ? 'on' : ''}">Outfits &amp; Gear</button><button type="button" data-tab="dogs" class="${tab === 'dogs' ? 'on' : ''}">Guard Dogs</button><span class="csHint">Shared cash · in-game money only</span></div>
    <div class="csBody">${body}</div></div>`;
  const nb = panel.querySelector('.csBody'); if (nb && st) nb.scrollTop = st;
  if (tab === 'skins') fillGuns();
  if (tab === 'dogs') fillDogs();
}
let dpvBusy = 0;
function fillDogs() {
  const ids = DOGS.map(x => x.id); if (DPV && ids.every(id => DPV.dogCached(id))) return;
  const tok = ++dpvBusy;
  import('./dogPreview.js').then(m => { DPV = m; return m.renderDogPreviews(ids); }).then(urls => {
    if (!panel || tok !== dpvBusy || tab !== 'dogs') return;
    for (const id of ids) { const u = urls[id]; const box = panel.querySelector(`.csCard[data-id="${id}"] .csIc`); if (u && box) box.innerHTML = `<img class="csDog" src="${u}" alt="${esc(itemOf(id).name)}" draggable="false">`; }
  }).catch(e => console.warn('dog preview', e));
}
// real 3D gun pictures (rendered once per gun + skin, then cached); the flat icon shows until they are ready or if WebGL is off
let pvBusy = 0;
function fillGuns() {
  const gun = pvGun; const ids = SKINS.map(x => x.id);
  if (PV && ids.every(id => PV.previewCached(gun, id))) return;
  const tok = ++pvBusy;
  import('./gunPreview.js').then(m => { PV = m; return m.renderSkinPreviews(gun, ids); }).then(urls => {
    if (!panel || tok !== pvBusy || gun !== pvGun || tab !== 'skins') return;
    for (const id of ids) { const u = urls[id]; const box = panel.querySelector(`.csCard[data-id="${id}"] .csIc`); if (u && box) { const it = itemOf(id); box.innerHTML = `<img class="csGun" src="${u}" alt="${esc(it.name)} on the ${gun}" draggable="false">`; } }
  }).catch(e => console.warn('gun preview', e));
}

// ---------- toast ----------
let tEl = null, tTm = 0;
function toast(msg) { if (!document.body) return; if (!tEl) { tEl = document.createElement('div'); tEl.id = 'csToast'; document.body.appendChild(tEl); } tEl.textContent = msg; tEl.className = 'on'; clearTimeout(tTm); tTm = setTimeout(() => { if (tEl) tEl.className = ''; }, 3200); }

const CSS = `
#cosShop{position:fixed;inset:0;z-index:120;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.88);padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));box-sizing:border-box}
#cosShop.on{display:flex}
#cosShop .csCard0{width:min(900px,100%);height:min(640px,100%);display:flex;flex-direction:column;gap:6px;background:linear-gradient(170deg,rgba(14,34,22,.98),rgba(8,20,13,.98));border:1px solid #2f6b45;border-radius:14px;padding:8px 12px;box-sizing:border-box;color:var(--tx,#e6efe8);box-shadow:0 10px 36px #000b}
#cosShop .csHead{display:flex;align-items:center;gap:10px}
#cosShop h2{margin:0;flex:1;color:#ffd34a;font:800 18px/1.2 system-ui,sans-serif;letter-spacing:.04em}
#cosShop .csCash{font:800 16px system-ui,sans-serif;color:#9be37a;background:rgba(0,0,0,.35);border:1px solid #2f6b45;border-radius:999px;padding:4px 12px}
#cosShop #csClose{width:44px;height:40px;min-height:0;margin:0;padding:0;border-radius:10px;border:1px solid #2f6b45;background:rgba(0,0,0,.3);color:#e6efe8;font:700 18px system-ui;cursor:pointer}
#cosShop .csTabs{display:flex;gap:6px;align-items:center}
#cosShop .csTabs button{width:auto;margin:0;min-height:38px;padding:4px 16px;border-radius:9px;border:1px solid #2f6b45;background:rgba(0,0,0,.28);color:#cfe3d5;font:700 14px system-ui,sans-serif;cursor:pointer}
#cosShop .csTabs button.on{background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;border-color:#ffd34a}
#cosShop .csHint{margin-left:auto;font:12px system-ui,sans-serif;opacity:.7}
#cosShop .csBody{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding-right:2px}
#cosShop .csNote{margin:0 0 6px;font:12px/1.3 system-ui,sans-serif;opacity:.8}
#cosShop h3{margin:8px 0 5px;font:800 13px system-ui,sans-serif;color:#7fd49a;letter-spacing:.06em;text-transform:uppercase}
#cosShop .csGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:7px}
#cosShop .csCard{position:relative;display:flex;flex-direction:column;gap:3px;padding:7px 8px 8px;border-radius:11px;background:rgba(0,0,0,.32);border:1px solid #2f6b45;min-width:0}
#cosShop .csCard.on{border-color:#ffd34a;box-shadow:0 0 0 1px #ffd34a55 inset}
#cosShop .csIc{height:58px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:radial-gradient(circle,rgba(230,240,232,.16),rgba(230,240,232,.03) 70%)}
#cosShop .csIc svg{height:100%;max-width:100%}
#cosShop .csSkins .csIc{height:66px;background:radial-gradient(ellipse at 50% 55%,rgba(230,240,232,.26),rgba(230,240,232,.04) 72%)}
#cosShop .csIc img.csGun{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;-webkit-user-drag:none}
#cosShop .csPvRow{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:0 0 5px}
#cosShop .csPvL{font:700 12px system-ui,sans-serif;opacity:.8;margin-right:2px}
#cosShop .csPv{width:auto;margin:0;min-height:32px;padding:2px 12px;border-radius:999px;border:1px solid #2f6b45;background:rgba(0,0,0,.28);color:#cfe3d5;font:700 12.5px system-ui,sans-serif;cursor:pointer}
#cosShop .csPv.on{background:#2f6b45;border-color:#7fd49a;color:#fff}
#cosShop .csCard b{font:800 13.5px/1.2 system-ui,sans-serif;color:#fff}
#cosShop .csBl{font:11px/1.25 system-ui,sans-serif;opacity:.78;flex:1}
#cosShop .csRow{display:flex;flex-direction:column;align-items:stretch;gap:4px;margin-top:2px;min-width:0}
#cosShop .csPrice{font:800 14px system-ui,sans-serif;color:#ffd34a;min-width:0}
#cosShop .csPrice.own{color:#9be37a;font-size:12.5px}
#cosShop .csBtn{display:block;box-sizing:border-box;width:100%;max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;margin:0;min-height:36px;padding:3px 8px;border-radius:9px;font:800 12.5px system-ui,sans-serif;cursor:pointer;white-space:nowrap;border:1px solid #2f6b45;background:rgba(0,0,0,.3);color:#e6efe8}
#cosShop .csBtn.buy{background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;border-color:#ffd34a}
#cosShop .csBtn.eqb{background:#2f6b45;border-color:#7fd49a}
#cosShop .csBtn:disabled{opacity:.55;cursor:default}
#cosShop .csBtn.done{opacity:1;color:#ffd34a;border-color:#ffd34a}
#cosShop .csDogs .csIc{height:70px;background:radial-gradient(ellipse at 50% 70%,rgba(230,240,232,.24),rgba(230,240,232,.03) 72%)}
#cosShop .csIc img.csDog{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;-webkit-user-drag:none}
#cosShop .csTier{color:#ffd34a;font-size:10.5px;letter-spacing:-.5px;white-space:nowrap}
#cosShop .csSt{display:flex;flex-direction:column;gap:2px;margin-top:1px}
#cosShop .csSolo{font:700 11px/1.3 system-ui,sans-serif;color:#9fc4aa;min-height:42px;justify-content:center}
#cosShop .csStR{display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:5px;font:700 10.5px/1.2 system-ui,sans-serif;min-width:0}
#cosShop .csStR span{opacity:.8}
#cosShop .csStR i{display:block;height:6px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}
#cosShop .csStR u{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#7fd49a,#ffd34a)}
#cosShop .csStR em{font-style:normal;color:#e6efe8;opacity:.92;white-space:nowrap;font-size:10px}
#cosShop .csBadge{position:absolute;top:5px;right:6px;font:900 9.5px system-ui,sans-serif;font-style:normal;letter-spacing:.06em;padding:2px 6px;border-radius:999px;z-index:1}
#cosShop .csBadge.eq{background:#ffd34a;color:#1b1404}
#cosShop .csBadge.own{background:#2f6b45;color:#dff5e6}
#cosShop .csCard.trophy{border-color:#c9a227;background:linear-gradient(170deg,rgba(60,44,8,.55),rgba(0,0,0,.4))}
#cosShop .csCard.trophy.on{border-color:#ffd34a}
#cosShop .csTrophy{align-self:flex-start;max-width:100%;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:900 9px/1.4 system-ui,sans-serif;font-style:normal;letter-spacing:0;text-transform:uppercase;padding:1px 6px;border-radius:999px;background:linear-gradient(#ffd34a,#c9a227);color:#1b1404}
#cosShop .csPrice.tr{color:#ffd34a;font-size:12px}
#cosShop .csBtn.tn{background:rgba(201,162,39,.16);border-color:#c9a227;color:#ffe9a8}
@media (max-height:430px){#cosShop .csCard0{padding:6px 10px;gap:5px}#cosShop h2{font-size:16px}#cosShop .csTabs button{min-height:34px;padding:3px 12px}#cosShop .csIc{height:46px}#cosShop .csSkins .csIc{height:58px}#cosShop .csDogs .csIc{height:54px}#cosShop .csTabs button{padding:3px 10px}#cosShop .csPv{min-height:30px}#cosShop .csBl{display:none}#cosShop .csGrid{grid-template-columns:repeat(auto-fill,minmax(136px,1fr))}}
#csToast{position:fixed;left:50%;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 10px);transform:translate(-50%,8px);z-index:121;max-width:min(88vw,620px);padding:6px 14px;border-radius:999px;background:rgba(6,20,12,.96);border:1px solid #ffd34a;color:#ffe9a8;font:650 12.5px/1.25 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#csToast.on{opacity:1;transform:translate(-50%,0)}`;

export function initCosShop() {
  if (document.getElementById('cs-css')) return;
  const st = document.createElement('style'); st.id = 'cs-css'; st.textContent = landCss(CSS); /* v1.9.209 QA: rotated-portrait copy, see landCss.js */ document.head.appendChild(st);
  const wire = (id, f) => { const b = document.getElementById(id); if (b) b.addEventListener('click', e => { e.preventDefault(); openCosShop(typeof f === 'function' ? f() : f); }); };
  wire('btnCosShop', () => (document.getElementById('shop') && document.getElementById('shop').classList.contains('town-overlay') ? 'town' : 'shop'));
  wire('btnCosMenu', 'title');
  if (typeof window !== 'undefined') window.__atqCos = { open: openCosShop, close: closeCosShop, buy, takeOff, isOpen: cosShopOpen, cash: walletCash, state: () => { const s = liveSave(); return { cash: walletCash(), owned: (s.cosmetics || []).filter(id => itemOf(id)), eq: equippedOf(s) }; } };
}
