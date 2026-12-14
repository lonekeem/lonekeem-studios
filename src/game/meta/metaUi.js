// AQG-META screens (Lone Keem Studios): small Season Pass button on the title screen, the Season Pass screen (30 tiers), the Profile & Badges page,
// and the tier-up toast. Self-contained DOM + CSS; never touches the main menu boxes or the #touch layout.
import { loadPass, passSummary, claimTier, claimAllTiers, equipCosmetic, onPassChange, walletCash, currentSeason } from './seasonPass.js';
import { rewardsFor, rewardText, cosmeticById, badgeById, titleNameOf, XP_SOURCES, TIERS, tierAt } from './passCore.js';
import { ACH, ACH_BY_ID } from '../../ui/achCore.js';
import { getAch, openAch } from '../../ui/achievements.js';
import { BASE_BADGES } from './achList.js';
import { equippedTitle } from '../../ui/weekly.js';
import { titleName } from '../../ui/weeklyCore.js';
import { landCss } from '../../ui/landCss.js';

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + (n | 0).toLocaleString('en-US');
const sfx = k => { try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui(k); } catch (e) { /* sfx */ } };
const THEME_COL = { winter: ['#8fd3ff', '#16304f'], spring: ['#ff9cc8', '#3a2440'], summer: ['#ffb43f', '#4a2a10'], fall: ['#ff8c1a', '#3a1c0c'] };
const col = th => THEME_COL[th] || THEME_COL.winter;
function playerName() { try { const p = JSON.parse(localStorage.getItem('atq.mp.profile') || 'null'); if (p && p.name) return String(p.name).slice(0, 20); } catch (e) { /* profile */ } return 'Survivor'; }

// ---------- reward visual ----------
function rewardIcon(r) {
  if (!r) return '';
  if (r.badge) { const b = badgeById(r.badge); return '<span class="smIco badge">' + esc(b ? b.icon : '🏅') + '</span>'; }
  if (r.title) return '<span class="smIco title">TITLE</span>';
  if (r.pattern) { const p = cosmeticById(r.pattern); return '<span class="smIco sw" style="background:' + esc(p ? p.css : '#333') + '"></span>'; }
  if (r.color) { const c = cosmeticById(r.color); return '<span class="smIco sw round" style="background:' + esc(c ? c.hex : '#888') + '"></span>'; }
  if (r.cash) return '<span class="smIco cash">$</span>';
  return '';
}
function rewardShort(r) {
  if (!r) return '';
  if (r.title) return '"' + titleNameOf(r.title) + '"';
  if (r.badge) { const b = badgeById(r.badge); return (b ? b.name : 'Badge') + ' badge'; }
  if (r.pattern) { const p = cosmeticById(r.pattern); return p ? p.name : 'Pattern'; }
  if (r.color) { const c = cosmeticById(r.color); return p0(c ? c.name : 'Color'); }
  return money(r.cash);
}
const p0 = s => s;

// ---------- Season Pass screen ----------
let pass = null, scrolled = false;
function ensurePass() {
  if (pass) return pass;
  pass = document.createElement('div'); pass.id = 'seasonPass';
  pass.innerHTML = '<div class="smCard" role="dialog" aria-label="Season Pass"><div class="smHead"><div class="smHL"><div class="smSeasonIco" id="smIco"></div><div><h2 id="smName">Season Pass</h2><p id="smSub"></p></div></div>'
    + '<div class="smHR"><div class="smTier" id="smTier"></div><div class="smWallet" id="smWallet"></div></div></div>'
    + '<div class="smXp"><div class="smXpBar"><i id="smBar"></i></div><div class="smXpTx"><span id="smXpTx"></span><span id="smNext"></span></div></div>'
    + '<div class="smStrip" id="smStrip"></div><div class="smEarn" id="smEarn"></div>'
    + '<div class="smFoot"><button type="button" class="smGhost" id="smProfile">🏅 Profile &amp; Badges</button><div class="smBtns"><button type="button" class="smAll" id="smAll">Claim All</button><button type="button" class="smBack" id="smBack">Back</button></div></div></div>';
  document.body.appendChild(pass);
  pass.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-tier]'); if (b) { e.preventDefault(); const r = claimTier(+b.getAttribute('data-tier')); if (r) { sfx('confirm'); note(claimNote(r)); } renderPass(); return; }
    if (e.target.id === 'smAll') { e.preventDefault(); const r = claimAllTiers(); if (r) { sfx('confirm'); note(claimNote(r)); } renderPass(); return; }
    if (e.target.id === 'smProfile') { e.preventDefault(); closePassScreen(); openProfile(); return; }
    if (e.target.id === 'smBack' || e.target === pass) closePassScreen();
  });
  return pass;
}
function claimNote(r) { const bits = r.rewards.map(rewardText).filter(Boolean); return 'Claimed Tier' + (r.tiers.length > 1 ? 's ' + r.tiers[0] + '–' + r.tiers[r.tiers.length - 1] : ' ' + r.tiers[0]) + ' · ' + (r.tiers.length > 2 ? r.tiers.length + ' rewards' + (r.cash ? ' · +' + money(r.cash) : '') : bits.join(' · ')); }
export function openPassScreen() { ensurePass(); scrolled = false; renderPass(); pass.classList.add('on'); document.body.classList.add('smOpen'); sfx('click'); }
export function closePassScreen() { if (pass) pass.classList.remove('on'); document.body.classList.remove('smOpen'); }
export const passScreenOpen = () => !!(pass && pass.classList.contains('on'));
function renderPass() {
  renderButton(); if (!pass) return;
  const S = passSummary(); const R = rewardsFor(S.theme); const [c1, c2] = col(S.theme);
  pass.style.setProperty('--sm1', c1); pass.style.setProperty('--sm2', c2);
  pass.querySelector('#smIco').textContent = S.season.icon || '🎟️';
  pass.querySelector('#smName').textContent = S.season.name + ' Pass';
  pass.querySelector('#smSub').textContent = 'Free for everyone · 30 tiers · ' + (S.daysLeft > 1 ? S.daysLeft + ' days left' : S.daysLeft === 1 ? 'last day' : 'ends today') + ' · resets next season';
  pass.querySelector('#smTier').innerHTML = '<small>TIER</small><b>' + S.tier + '</b><small>/ ' + TIERS + '</small>';
  pass.querySelector('#smWallet').innerHTML = 'Wallet <b>' + money(walletCash()) + '</b>';
  pass.querySelector('#smBar').style.width = S.pct + '%';
  pass.querySelector('#smXpTx').textContent = S.max ? 'Season complete · ' + S.xp.toLocaleString('en-US') + ' XP' : S.into.toLocaleString('en-US') + ' / ' + S.need.toLocaleString('en-US') + ' XP';
  pass.querySelector('#smNext').textContent = S.max ? 'All 30 tiers reached' : 'Next: Tier ' + (S.tier + 1) + ' · ' + rewardText(R[S.tier + 1]);
  let h = '';
  for (let n = 1; n <= TIERS; n++) {
    const r = R[n]; const got = n <= S.tier, paid = S.claimed.includes(n), big = n % 10 === 0;
    const act = paid ? '<span class="smDone">✓</span>' : got ? '<button type="button" class="smClaim" data-tier="' + n + '">Claim</button>' : '<span class="smLock">🔒 ' + (tierAt(n) - S.xp).toLocaleString('en-US') + ' XP</span>';
    h += '<div class="smT' + (got ? ' got' : '') + (paid ? ' paid' : '') + (big ? ' big' : '') + (n === S.tier + 1 ? ' next' : '') + '" data-n="' + n + '"><div class="smN">' + n + '</div>' + rewardIcon(r) + '<div class="smR">' + esc(rewardShort(r)) + '</div>' + (r.cash && (r.title || r.badge || r.pattern || r.color) ? '<div class="smR2">+ ' + money(r.cash) + '</div>' : '') + '<div class="smA">' + act + '</div></div>';
  }
  pass.querySelector('#smStrip').innerHTML = h;
  pass.querySelector('#smEarn').innerHTML = '<b>Earn Season XP in every mode:</b> Story · Survival · Quiet Falls · Prop Hunt · daily login' + (Object.keys(S.src).length ? ' <span class="smSrc">(this season: ' + Object.entries(S.src).map(([k, v]) => esc(XP_SOURCES[k] || k) + ' ' + v.toLocaleString('en-US')).join(' · ') + ')</span>' : '');
  const all = pass.querySelector('#smAll'); all.disabled = !S.ready.length; all.textContent = S.ready.length ? 'Claim All (' + S.ready.length + ')' : 'Claim All';
  if (!scrolled && pass.classList.contains('on')) { scrolled = true; requestAnimationFrame(() => { try { const n = S.ready.length ? S.ready[0] : Math.min(TIERS, S.tier + 1); const el = pass.querySelector('.smT[data-n="' + n + '"]'); const st = pass.querySelector('#smStrip'); if (el && st) st.scrollLeft = Math.max(0, el.offsetLeft - st.clientWidth / 2 + el.clientWidth / 2); } catch (e) { /* scroll */ } }); }
}

// ---------- Profile & Badges ----------
let prof = null;
function ensureProfile() {
  if (prof) return prof;
  prof = document.createElement('div'); prof.id = 'metaProfile';
  prof.innerHTML = '<div class="mpCard" role="dialog" aria-label="Profile and badges"><div class="mpBanner" id="mpBanner"><div class="mpAv" id="mpAv"></div><div class="mpWho"><b id="mpName"></b><span id="mpTitle"></span></div><div class="mpStats" id="mpStats"></div></div>'
    + '<div class="mpBody"><div class="mpSec"><h3>Badges <small id="mpBadgeCount"></small></h3><div class="mpBadges" id="mpBadges"></div></div>'
    + '<div class="mpSec"><h3>Season colors &amp; patterns <small>tap to show on your profile</small></h3><div class="mpSw" id="mpSw"></div></div>'
    + '<div class="mpSec"><h3>Season history</h3><div class="mpHist" id="mpHist"></div></div></div>'
    + '<div class="mpFoot"><button type="button" class="smGhost" id="mpAch">🏆 Achievements</button><button type="button" class="smGhost" id="mpPass">🎟️ Season Pass</button><button type="button" class="smBack" id="mpBack">Back</button></div></div>';
  document.body.appendChild(prof);
  prof.addEventListener('click', e => {
    const s = e.target.closest && e.target.closest('[data-eq]'); if (s) { e.preventDefault(); const [k, id] = s.getAttribute('data-eq').split('|'); const cur = loadPass().eq[k]; equipCosmetic(k, cur === id ? '' : id); sfx('click'); renderProfile(); return; }
    if (e.target.id === 'mpAch') { closeProfile(); openAch(); return; }
    if (e.target.id === 'mpPass') { closeProfile(); openPassScreen(); return; }
    if (e.target.id === 'mpBack' || e.target === prof) closeProfile();
  });
  return prof;
}
export function openProfile() { ensureProfile(); renderProfile(); prof.classList.add('on'); sfx('click'); }
export function closeProfile() { if (prof) prof.classList.remove('on'); }
export const profileOpen = () => !!(prof && prof.classList.contains('on'));
function renderProfile() {
  if (!prof) return;
  const p = loadPass(); const S = passSummary(); const A = getAch();
  const eqC = cosmeticById(p.eq.color), eqP = cosmeticById(p.eq.pattern), eqB = badgeById(p.eq.badge);
  prof.querySelector('#mpBanner').style.background = eqP ? eqP.css : 'linear-gradient(135deg,' + (eqC ? eqC.hex : '#1d3a2a') + ',#0b1410)';
  const av = prof.querySelector('#mpAv'); av.textContent = eqB ? eqB.icon : (playerName()[0] || 'S').toUpperCase(); av.style.borderColor = eqC ? eqC.hex : '#ffd34a';
  prof.querySelector('#mpName').textContent = playerName();
  let tn = ''; try { tn = titleName(equippedTitle()); } catch (e) { /* titles */ } prof.querySelector('#mpTitle').textContent = tn || 'No title equipped';
  const un = ACH.filter(a => A.un[a.id]).length;
  prof.querySelector('#mpStats').innerHTML = '<div><b>' + un + '</b><small>/ ' + ACH.length + ' trophies</small></div><div><b>' + S.tier + '</b><small>season tier</small></div><div><b>' + p.owned.badges.length + '</b><small>season badges</small></div>';
  const sb = p.owned.badges.map(id => { const b = badgeById(id); return b ? '<button type="button" class="mpB season' + (p.eq.badge === id ? ' eq' : '') + '" data-eq="badge|' + esc(id) + '" title="' + esc(b.name) + '"><span>' + esc(b.icon) + '</span><small>' + esc(b.name) + '</small></button>' : ''; }).join('');
  const ab = ACH.map(a => { const got = !!A.un[a.id]; const ic = a.badge || BASE_BADGES[a.id] || '🏅'; return '<div class="mpB' + (got ? ' got' : ' lock') + '" title="' + esc(a.name + ' · ' + a.how) + '"><span>' + esc(got ? ic : '🔒') + '</span><small>' + esc(a.name) + '</small></div>'; }).join('');
  prof.querySelector('#mpBadges').innerHTML = sb + ab;
  prof.querySelector('#mpBadgeCount').textContent = (un + p.owned.badges.length) + ' earned';
  const sw = [...p.owned.colors.map(id => ['color', cosmeticById(id)]), ...p.owned.patterns.map(id => ['pattern', cosmeticById(id)])].filter(x => x[1]);
  prof.querySelector('#mpSw').innerHTML = sw.length ? sw.map(([k, c]) => '<button type="button" class="mpS' + (p.eq[k] === c.id ? ' eq' : '') + (k === 'color' ? ' round' : '') + '" data-eq="' + k + '|' + esc(c.id) + '" title="' + esc(c.name) + '"><i style="background:' + esc(k === 'color' ? c.hex : c.css) + '"></i><small>' + esc(c.name) + '</small></button>').join('') : '<p class="mpEmpty">Claim Season Pass tiers to unlock colors and patterns.</p>';
  const hist = Object.entries(p.hist).sort((a, b) => b[0].localeCompare(a[0]));
  prof.querySelector('#mpHist').innerHTML = '<span class="mpH now">' + esc(S.season.name) + ' · Tier ' + S.tier + ' (now)</span>' + hist.map(([id, t]) => { const k = id.split('-')[2] || ''; return '<span class="mpH">' + esc(k.charAt(0).toUpperCase() + k.slice(1) + ' ' + id.slice(0, 4)) + ' · Tier ' + t + '</span>'; }).join('');
}

// ---------- title-screen button (small, under the top-left stack; never inside the menu boxes) ----------
let btn = null;
function ensureButton() {
  const title = document.getElementById('title'); if (!title) return null;
  if (btn && btn.isConnected) return btn;
  btn = document.createElement('button'); btn.type = 'button'; btn.id = 'btnSeasonPass'; btn.setAttribute('aria-label', 'Season Pass');
  btn.innerHTML = '<span class="sbIco"></span><span class="sbTx"><b>SEASON PASS</b><small></small></span><span class="sbDot"></span>';
  btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openPassScreen(); });
  title.appendChild(btn); placeButton(); return btn;
}
function placeButton() {
  if (!btn) return; const title = document.getElementById('title'); if (!title || title.classList.contains('hidden')) return;
  const tr = title.getBoundingClientRect(); let left = null, bottom = 0;
  const ids = ['atqDmBtn', 'dmBtn', 'btnMessages', 'atqShareQrBtn', 'btnShareQr', 'btnInstall'];
  const cands = [...document.querySelectorAll('button, a')].filter(el => el !== btn && el.offsetParent !== null && (ids.includes(el.id) || /^(Messages|QR|Get the App)/.test((el.textContent || '').trim())));
  for (const el of cands) { const r = el.getBoundingClientRect(); if (r.width < 10 || r.left > tr.width * 0.35 || r.top > tr.height * 0.6) continue; if (left == null || r.left < left) left = r.left; bottom = Math.max(bottom, r.bottom); }
  if (left == null) { btn.style.left = ''; btn.style.top = ''; return; }
  btn.style.left = Math.round(left - tr.left) + 'px'; btn.style.top = Math.round(bottom - tr.top + 8) + 'px';
}
function renderButton() {
  if (!btn) return; const S = passSummary();
  btn.querySelector('.sbIco').textContent = S.season.icon || '🎟️';
  btn.querySelector('small').textContent = S.ready.length ? S.ready.length + ' to claim' : 'Tier ' + S.tier + ' / ' + TIERS;
  btn.classList.toggle('ready', !!S.ready.length);
  const [c1] = col(S.theme); btn.style.setProperty('--sb', c1);
}

// ---------- toasts ----------
let tq = [], tEl = null, busy = false;
export function tierToast(tier, reward) { tq.push({ tier, reward }); pump(); }
function pump() {
  if (busy || !tq.length || !document.body) return; busy = true; const it = tq.shift();
  if (!tEl) { tEl = document.createElement('div'); tEl.id = 'smToast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl); }
  const S = currentSeason();
  tEl.innerHTML = '<div class="stIco">' + esc(S.icon || '🎟️') + '</div><div class="stTx"><div class="stK">Season Pass · Tier ' + it.tier + '</div><div class="stN">' + esc(rewardText(it.reward) || 'Reward') + '</div><div class="stS">Ready to claim · Season Pass</div></div>';
  tEl.className = ''; void tEl.offsetWidth; tEl.className = 'on'; sfx('confirm');
  setTimeout(() => { if (tEl) tEl.className = 'off'; setTimeout(() => { busy = false; pump(); }, 380); }, 3400);
}
let nEl = null, nTm = 0;
export function note(msg) { if (!document.body) return; if (!nEl) { nEl = document.createElement('div'); nEl.id = 'smNote'; document.body.appendChild(nEl); } nEl.textContent = msg; nEl.className = 'on'; clearTimeout(nTm); nTm = setTimeout(() => { if (nEl) nEl.className = ''; }, 3000); }

const CSS = `
#btnSeasonPass{position:absolute;left:max(14px,env(safe-area-inset-left));top:calc(max(6px,env(safe-area-inset-top)) + 150px);z-index:6;display:flex;align-items:center;gap:7px;width:auto;min-width:0;min-height:40px;margin:0;padding:5px 12px 5px 8px;border-radius:999px;border:1.5px solid var(--sb,#8fd3ff);background:linear-gradient(180deg,rgba(14,30,44,.92),rgba(6,14,22,.92));color:#eaf6ff;cursor:pointer;box-shadow:0 3px 12px #0008;font:inherit;text-align:left;letter-spacing:0}
#btnSeasonPass .sbIco{font-size:18px;line-height:1}
#btnSeasonPass .sbTx{display:flex;flex-direction:column;line-height:1.05}
#btnSeasonPass b{font:800 12.5px system-ui;letter-spacing:.08em;color:var(--sb,#8fd3ff)}
#btnSeasonPass small{font:600 10.5px system-ui;opacity:.85;margin-top:2px}
#btnSeasonPass .sbDot{display:none;width:9px;height:9px;border-radius:50%;background:#ffd34a;box-shadow:0 0 8px #ffd34a;margin-left:2px}
#btnSeasonPass.ready .sbDot{display:block}
#seasonPass,#metaProfile{position:fixed;inset:0;z-index:97;display:none;align-items:center;justify-content:center;background:rgba(2,6,10,.86);padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
#seasonPass.on,#metaProfile.on{display:flex}
#seasonPass .smCard,#metaProfile .mpCard{width:min(900px,96vw);max-height:100%;display:flex;flex-direction:column;background:linear-gradient(180deg,var(--sm2,#16304f) 0%,rgba(8,14,20,.98) 38%);border:1.5px solid var(--sm1,#8fd3ff);border-radius:14px;padding:9px 12px;box-sizing:border-box;color:#eef6ff;box-shadow:0 10px 34px #000b}
#seasonPass .smHead{display:flex;justify-content:space-between;align-items:center;gap:10px}
#seasonPass .smHL{display:flex;align-items:center;gap:9px;min-width:0}
#seasonPass .smSeasonIco{font-size:28px;filter:drop-shadow(0 0 8px var(--sm1))}
#seasonPass h2{margin:0;font:900 18px system-ui;letter-spacing:.08em;text-transform:uppercase;color:var(--sm1,#8fd3ff)}
#seasonPass .smHL p{margin:1px 0 0;font:11px system-ui;opacity:.8}
#seasonPass .smHR{display:flex;align-items:center;gap:7px}
#seasonPass .smTier{display:flex;align-items:baseline;gap:4px;padding:3px 11px;border-radius:10px;background:#0008;border:1px solid var(--sm1)}
#seasonPass .smTier b{font:900 22px system-ui;color:#fff}
#seasonPass .smTier small{font:700 10px system-ui;opacity:.8;letter-spacing:.08em}
#seasonPass .smWallet{font:12px system-ui;padding:4px 10px;border-radius:999px;background:#0007;border:1px solid #2b3a48;white-space:nowrap}
#seasonPass .smWallet b{color:#9be37a}
#seasonPass .smXp{margin:6px 0 5px}
#seasonPass .smXpBar{height:9px;border-radius:6px;background:#000a;overflow:hidden;border:1px solid #ffffff1a}
#seasonPass .smXpBar i{display:block;height:100%;background:linear-gradient(90deg,var(--sm1),#fff);transition:width .4s}
#seasonPass .smXpTx{display:flex;justify-content:space-between;gap:8px;font:11px system-ui;opacity:.85;margin-top:3px}
#seasonPass .smXpTx span:last-child{text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#seasonPass .smStrip{display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;padding:4px 2px 8px;-webkit-overflow-scrolling:touch;scroll-behavior:smooth;min-height:0}
#seasonPass .smT{flex:0 0 104px;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 5px;border-radius:11px;background:rgba(0,0,0,.4);border:1px solid #ffffff1c;text-align:center;position:relative;box-sizing:border-box}
#seasonPass .smT.big{background:linear-gradient(180deg,rgba(255,211,74,.16),rgba(0,0,0,.45));border-color:#ffd34a88}
#seasonPass .smT.got{border-color:var(--sm1);box-shadow:inset 0 0 14px rgba(255,255,255,.06)}
#seasonPass .smT.paid{opacity:.62}
#seasonPass .smT.next{outline:2px dashed var(--sm1);outline-offset:-3px}
#seasonPass .smN{font:900 12px system-ui;color:var(--sm1);letter-spacing:.06em}
#seasonPass .smT.big .smN{color:#ffd34a}
.smIco{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:9px;box-sizing:border-box}
.smIco.cash{background:radial-gradient(circle at 35% 30%,#c7ff9a,#3f9a2a);color:#0b2a06;font:900 22px system-ui;border:2px solid #1f5a14}
.smIco.sw{border:2px solid #fff8;box-shadow:0 2px 6px #0008}
.smIco.sw.round{border-radius:50%}
.smIco.badge{font-size:28px;background:radial-gradient(circle,#ffffff22,#0000);border-radius:50%}
.smIco.title{font:900 10px system-ui;letter-spacing:.12em;color:#1b1404;background:linear-gradient(#ffe98a,#e0a91f);border:1px solid #7a5a10;width:58px;height:26px;margin:7px 0}
#seasonPass .smR{font:700 11px/1.15 system-ui;min-height:26px;display:flex;align-items:center;justify-content:center}
#seasonPass .smR2{font:700 10px system-ui;color:#9be37a;margin-top:-3px}
#seasonPass .smA{margin-top:auto}
#seasonPass .smClaim{min-height:30px;padding:3px 12px;margin:0;width:auto;border-radius:8px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 12px system-ui;cursor:pointer}
#seasonPass .smDone{font:800 14px system-ui;color:#7fd49a}
#seasonPass .smLock{font:600 9.5px system-ui;opacity:.7;white-space:nowrap}
#seasonPass .smEarn{font:10.5px/1.3 system-ui;opacity:.78}
#seasonPass .smEarn .smSrc{opacity:.85}
#seasonPass .smFoot,#metaProfile .mpFoot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:7px}
#seasonPass .smBtns{display:flex;gap:8px}
.smGhost{min-height:38px;margin:0;width:auto;padding:6px 13px;border-radius:9px;border:1px solid #ffffff40;background:#ffffff12;color:#eef6ff;font:700 13px system-ui;cursor:pointer}
#seasonPass .smAll{min-height:38px;margin:0;width:auto;padding:6px 16px;border-radius:9px;border:1px solid #ffd34a;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 14px system-ui;cursor:pointer}
#seasonPass .smAll:disabled{opacity:.4;cursor:default}
.smBack{min-height:38px;min-width:96px;margin:0;width:auto;font:700 14px system-ui;color:#eafff0;background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));border:1px solid #7fd49a;border-radius:9px;padding:6px 18px;cursor:pointer}
#metaProfile .mpCard{--sm1:#ffd34a;--sm2:#2a2310}
#metaProfile .mpBanner{display:flex;align-items:center;gap:11px;padding:9px 12px;border-radius:11px;border:1px solid #ffffff33;position:relative;overflow:hidden;min-height:62px;box-sizing:border-box}
#metaProfile .mpBanner::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.25) 60%,rgba(0,0,0,.6));pointer-events:none}
#metaProfile .mpBanner>*{position:relative;z-index:1}
#metaProfile .mpAv{width:46px;height:46px;border-radius:50%;border:3px solid #ffd34a;background:#0009;display:flex;align-items:center;justify-content:center;font:900 24px system-ui;flex-shrink:0}
#metaProfile .mpWho{display:flex;flex-direction:column;min-width:0;flex:1}
#metaProfile .mpWho b{font:900 18px system-ui;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#metaProfile .mpWho span{font:800 11px system-ui;color:#ffd34a;letter-spacing:.08em;text-transform:uppercase}
#metaProfile .mpStats{display:flex;gap:6px}
#metaProfile .mpStats div{display:flex;flex-direction:column;align-items:center;padding:3px 9px;border-radius:9px;background:#000a;min-width:54px}
#metaProfile .mpStats b{font:900 16px system-ui}
#metaProfile .mpStats small{font:600 9px system-ui;opacity:.8;white-space:nowrap}
#metaProfile .mpBody{overflow-y:auto;min-height:0;flex:1;-webkit-overflow-scrolling:touch;margin-top:6px}
#metaProfile h3{margin:6px 0 4px;font:800 12px system-ui;letter-spacing:.1em;text-transform:uppercase;color:#ffd34a}
#metaProfile h3 small{font:600 10px system-ui;text-transform:none;letter-spacing:0;color:#cfd8e0;opacity:.8;margin-left:6px}
#metaProfile .mpBadges{display:grid;grid-template-columns:repeat(auto-fill,minmax(70px,1fr));gap:5px}
#metaProfile .mpB{display:flex;flex-direction:column;align-items:center;gap:2px;padding:5px 3px;border-radius:10px;background:#0006;border:1px solid #ffffff18;margin:0;width:auto;min-height:0;color:inherit;font:inherit;cursor:default}
#metaProfile .mpB span{font-size:24px;line-height:1.1;width:38px;height:38px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe98a55,#b9781a33);border:2px solid #ffd34a}
#metaProfile .mpB.lock span{filter:grayscale(1);opacity:.45;border-color:#555;background:#0005;font-size:16px}
#metaProfile .mpB.season{cursor:pointer;border-color:#8fd3ff66}
#metaProfile .mpB.season span{border-color:#8fd3ff;background:radial-gradient(circle,#8fd3ff33,#0000)}
#metaProfile .mpB.eq,#metaProfile .mpS.eq{outline:2px solid #ffd34a;outline-offset:-1px}
#metaProfile .mpB small,#metaProfile .mpS small{font:600 9.5px/1.1 system-ui;text-align:center;opacity:.85;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#metaProfile .mpB.lock small{opacity:.5}
#metaProfile .mpSw{display:flex;flex-wrap:wrap;gap:6px}
#metaProfile .mpS{display:flex;flex-direction:column;align-items:center;gap:2px;width:68px;padding:4px 2px;margin:0;min-height:0;border-radius:9px;background:#0006;border:1px solid #ffffff18;color:inherit;font:inherit;cursor:pointer}
#metaProfile .mpS i{display:block;width:40px;height:30px;border-radius:7px;border:2px solid #fff7}
#metaProfile .mpS.round i{width:30px;border-radius:50%}
#metaProfile .mpEmpty{font:11px system-ui;opacity:.7;margin:2px 0}
#metaProfile .mpHist{display:flex;flex-wrap:wrap;gap:5px}
#metaProfile .mpH{font:700 11px system-ui;padding:3px 9px;border-radius:999px;background:#0007;border:1px solid #ffffff22}
#metaProfile .mpH.now{border-color:#ffd34a;color:#ffd34a}
#smToast{position:fixed;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 58px);transform:translate(-50%,-180%);z-index:99;display:flex;align-items:center;gap:10px;min-width:min(340px,66vw);max-width:min(460px,72vw);padding:6px 14px 6px 9px;border-radius:14px;background:linear-gradient(180deg,rgba(10,26,44,.96),rgba(4,10,20,.96));border:1.5px solid #8fd3ff;box-shadow:0 6px 24px #000b,0 0 18px rgba(143,211,255,.35);color:#eaf6ff;pointer-events:none;opacity:0;transition:transform .35s cubic-bezier(.2,1.3,.4,1),opacity .3s;box-sizing:border-box}
#smToast.on{transform:translate(-50%,0);opacity:1}
#smToast.off{transform:translate(-50%,-180%);opacity:0}
#smToast .stIco{font-size:28px}
#smToast .stTx{min-width:0}
#smToast .stK{font:800 10.5px system-ui;letter-spacing:.14em;text-transform:uppercase;color:#8fd3ff}
#smToast .stN{font:800 14.5px/1.2 system-ui;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#smToast .stS{font:11px system-ui;opacity:.75}
#smNote{position:fixed;left:50%;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 52px);transform:translate(-50%,8px);z-index:99;max-width:min(76vw,520px);padding:5px 12px;border-radius:999px;background:rgba(6,14,24,.95);border:1px solid #8fd3ff;color:#e3f4ff;font:650 12px/1.25 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#smNote.on{opacity:1;transform:translate(-50%,0)}
@media (max-height:430px){#seasonPass .smCard,#metaProfile .mpCard{padding:7px 10px}#seasonPass h2{font-size:16px}#seasonPass .smT{flex-basis:96px;padding:5px 4px}.smIco{width:34px;height:34px}#seasonPass .smFoot,#metaProfile .mpFoot{margin-top:5px}}
@media (max-width:560px){#seasonPass .smWallet{display:none}#metaProfile .mpStats div:last-child{display:none}}
`;

export function installMetaUi() {
  if (document.getElementById('meta-css')) return;
  const st = document.createElement('style'); st.id = 'meta-css'; st.textContent = landCss(CSS); document.head.appendChild(st);
  ensureButton(); renderButton();
  const re = () => { ensureButton(); placeButton(); renderButton(); };
  setTimeout(re, 600); setTimeout(re, 2000); setTimeout(re, 5000);
  addEventListener('resize', () => setTimeout(re, 120)); addEventListener('orientationchange', () => setTimeout(re, 300));
  try { const t = document.getElementById('title'); if (t) new MutationObserver(() => { if (!t.classList.contains('hidden')) setTimeout(re, 60); }).observe(t, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* observer */ }
  onPassChange((why, x) => {
    if (why === 'tier' && x) tierToast(x.tier, x.reward);
    if (why === 'rollover' && x) note((x.season.icon || '') + ' ' + x.season.name + ' started · new 30-tier Season Pass' + (x.carried && x.carried.length ? ' · unclaimed cosmetics from last season were added to your profile' : ''));
    renderPass(); if (profileOpen()) renderProfile();
  });
  // "Profile & Badges" next to Claim All in the Achievements panel (built lazily by ui/achievements.js)
  document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('#btnAch')) setTimeout(() => { const box = document.querySelector('#achPanel .achBtns'); if (box && !document.getElementById('achProfBtn')) { const b = document.createElement('button'); b.type = 'button'; b.id = 'achProfBtn'; b.className = 'smGhost'; b.textContent = '🏅 Badges'; b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); document.getElementById('achPanel').classList.remove('on'); openProfile(); }); box.insertBefore(b, box.firstChild); } }, 60); }, true);
  setInterval(renderButton, 30000);
}
