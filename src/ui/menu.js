// Title menu: Continue, Multiplayer (front and center), Story, Survival, Settings,
// plus a real-score leaderboard panel. Every original button keeps its id.
import { survivalOpen, loadSurvChar, readSurvCk } from './survivalGate.js';
import { onlineAllowed } from './gate.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const LSget = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, LSset = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
const world = () => import('../mp/world.js');
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function currentSave() {
  try { if (window.__atq && window.__atq.save) return window.__atq.save; } catch (e) { /* ignore */ }
  try { return JSON.parse(localStorage.getItem('atq3_save') || localStorage.getItem('atq3_save.bak') || 'null') || {}; } catch (e) { return {}; }
}

export function renderSurvivalBtn() {
  const btn = $('#btnSurvival'), sub = $('#survBestTxt'); if (!btn) return survivalOpen(currentSave(), localStorage);
  const acc = survivalOpen(currentSave(), localStorage);
  const best = +(LSget('atq3.survBest') || 0);
  btn.classList.toggle('locked', !acc.ok);
  if (sub) {
    if (!acc.ok) sub.textContent = 'Finish Chapter 5 to unlock';
    else {
      const ck = readSurvCk(localStorage);
      if (ck && ck.wave >= 1) sub.textContent = 'Resume from wave ' + ck.wave + (best ? ' · best: wave ' + best : '');
      else sub.textContent = best ? 'Endless waves · your best: wave ' + best : 'Endless waves · pick a character';
    }
  }
  try {
    const rb = document.getElementById('btnSurvResume');
    const ck = acc.ok ? readSurvCk(localStorage) : null;
    if (rb) {
      rb.hidden = !(ck && ck.wave >= 1);
      if (ck && ck.wave >= 1) rb.textContent = 'Resume Survival from wave ' + ck.wave;
    }
  } catch (e) { /* ignore */ }
  let lock = btn.querySelector('.lockI');
  if (!acc.ok) { if (!lock) { lock = document.createElement('span'); lock.className = 'lockI'; lock.textContent = '🔒'; btn.insertBefore(lock, btn.firstChild); } }
  else if (lock) lock.remove();
  try { const badge = document.getElementById('survBadge'); if (badge && !acc.ok) badge.hidden = true; } catch (e) { /* ignore */ }
  return acc;
}

async function fillTitleBoard() {
  const box = $('#titleBoardRows'); if (!box) return;
  if (!onlineAllowed()) { box.innerHTML = '<div class="tempty">Leaderboard is turned off with this age setting.</div>'; return; }
  box.innerHTML = '<div class="tempty">Loading…</div>';
  try {
    const m = await world();
    const d = await m.topPlayers('wave', { real: true });
    const rows = (d && Array.isArray(d.rows) ? d.rows : []).slice(0, 5);
    if (!rows.length) { box.innerHTML = '<div class="tempty">No scores yet.<br>Finish a Survival run to be the first on the board.</div>'; return; }
    box.innerHTML = rows.map(r => {
      const wave = r.best_wave | 0, name = esc(r.name || 'Survivor');
      const rk = r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : (r.rank || '');
      return `<div class="trow${r.me ? ' me' : ''}"><span class="trk">${rk}</span><span class="tnm">${name}</span><span class="twv">wave ${wave}</span></div>`;
    }).join('');
  } catch (e) {
    box.innerHTML = `<div class="tempty">Can't load the leaderboard.<br>${esc((e && e.message) || 'Try again later.')}</div>`;
  }
}

async function fillSurvPicker() {
  const nameEl = $('#survMpName');
  try {
    const chars = await import('../mp/chars.js');
    const slots = (chars.listSlots && chars.listSlots()) || [];
    const id = chars.getActiveId && chars.getActiveId();
    const mine = slots.find(s => s.id === id) || slots[0];
    if (nameEl) nameEl.textContent = mine && mine.name ? mine.name : 'Create one';
    try {
      const keemBtn = document.getElementById('btnSurvKeem');
      const small = keemBtn && keemBtn.querySelector('small');
      if (small) {
        const L = chars.getPlayLook && chars.getPlayLook(chars.KEEM_ID);
        small.textContent = (L && L.keemCustom) ? 'Your look' : 'Story look';
      }
    } catch (e) { /* ignore */ }
    return { slots, mine, chars };
  } catch (e) { if (nameEl) nameEl.textContent = 'Create one'; return { slots: [], mine: null }; }
}

export function initMenu() {
  const toggle = t => {
    const pane = $('#title [data-pane="' + t + '"]'); if (!pane) return;
    const on = !pane.classList.contains('on');
    $$('#title .mpane').forEach(p => p.classList.remove('on'));
    $$('#title .mplay.open').forEach(b => b.classList.remove('open'));
    if (on) {
      pane.classList.add('on');
      const btn = t === 'story' ? $('#btnStory') : t === 'online' ? $('#btnOnline') : t === 'surv' ? $('#btnSurvival') : null;
      if (btn) btn.classList.add('open');
    }
  };
  $('#btnStory').addEventListener('click', () => toggle('story'));
  $('#btnOnline').addEventListener('click', () => toggle('online'));
  $('#btnSurvival').addEventListener('click', ev => {
    const acc = renderSurvivalBtn();
    if (!acc.ok) { ev.preventDefault(); ev.stopImmediatePropagation(); $$('#title .mpane').forEach(p => p.classList.remove('on')); $$('#title .mplay.open').forEach(b => b.classList.remove('open')); const sub = $('#survBestTxt'); if (sub) sub.textContent = 'Finish Chapter 5 to unlock'; return; }
    ev.preventDefault(); ev.stopImmediatePropagation();
    fillSurvPicker();
    toggle('surv');
  }, true);
  const play = $('#btnPlay'); if (play) play.addEventListener('click', () => $('#btnNew').click());
  const bph = $('#btnPropHuntMenu'); if (bph) bph.addEventListener('click', () => world().then(m => m.openPropHunt && m.openPropHunt())); // v1.9.240: Prop Hunt, its own mode
  const binf = $('#btnInfectionMenu'); if (binf) binf.addEventListener('click', () => import('../mp/infection/infectionHome.js').then(m => m.openInfectionHome())); // INFECTION: its own mode
  const bpets = $('#btnPets'); if (bpets) bpets.addEventListener('click', () => import('./pets.js').then(m => m.openPets())); // PETS: main menu
  const bpetsC = $('#btnPetsChar'); if (bpetsC) bpetsC.addEventListener('click', () => import('./pets.js').then(m => m.openPets())); // PETS: My Character
  const bgg = $('#btnGunGameMenu'); if (bgg) bgg.addEventListener('click', () => world().then(m => m.openGunGame && m.openGunGame())); // GUN GAME: one tap into a match
  const btd = $('#btnTdmMenu'); if (btd) btd.addEventListener('click', () => world().then(m => m.openTdm && m.openTdm())); // TDM: one tap into a quick match
  const bffa = $('#btnFfaMenu'); if (bffa) bffa.addEventListener('click', () => world().then(m => m.openFfa && m.openFfa())); // Free-for-all, one tap into a match
  $('#btnLobby').addEventListener('click', () => world().then(m => m.openOnline('games')));
  $('#btnBoard').addEventListener('click', () => world().then(m => m.openOnline('board')));
  const more = $('#btnBoardMore'); if (more) more.addEventListener('click', () => world().then(m => m.openOnline('board')));
  const lb = $('#btnLeaderboard'); if (lb) lb.addEventListener('click', () => world().then(m => m.openOnline('board')));
  const bc = $('#btnClans'); if (bc) bc.addEventListener('click', () => world().then(m => m.openOnline('clans')));
  // FRIENDS-PARTY: easy Friends screen (codes, party, block). The lobby Friends tab still has clan invites.
  const bfr = $('#btnFriends'); if (bfr) bfr.addEventListener('click', () => {
    if (!onlineAllowed()) { world().then(m => m.openOnline('friends')); return; }
    import('../mp/friends/boot.js').then(m => m.openFriends()).catch(() => world().then(w => w.openOnline('friends')));
  });
  // AQG-123: green online dot + Friends badge (friend requests + clan invites). Signed-in players only; guests never load Supabase for this.
  setTimeout(() => import('../mp/friends.js').then(m => m.startSocialPresence()).catch(() => {}), 2500);
  setTimeout(() => import('../mp/friends/boot.js').then(m => m.startFriends()).catch(() => {}), 2600);
  const refresh = () => { renderSurvivalBtn(); fillTitleBoard(); fillSurvPicker(); };
  refresh();
  const title = $('#title');
  if (title) new MutationObserver(() => { if (!title.classList.contains('hidden')) refresh(); }).observe(title, { attributes: true, attributeFilter: ['class'] });
  setTimeout(() => import('../mp/cloud.js').then(m => { m.watchTitle(); m.autoSync().catch(() => {}); }).catch(() => {}), 1500);
  if ((window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) || LSget('atq.online.resume') || LSget('atq.mp.live')) world().then(m => m.bootOnline()).catch(() => {});
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) world().catch(() => {});
}

// Survival stats for the worldwide Survival leaderboard: kills, headshots and wave of each run (counted here, no game.js changes).
// All-modes lifetime kills are tracked separately in src/mp/lifetime.js and do not change these Survival posts.
export function trackGame(g, isSurvivalStep) {
  if (!g || g.__lbTracked) return; g.__lbTracked = true; let run = null; g.__lbRun = () => run; // (debug/test hook)
  g.noteSurvClear = (w) => { if (run && !run.sent) run.cleared = Math.max(run.cleared || 0, w | 0); };
  const finish = why => { if (!run || run.sent) return; const r = { kills: Math.max(0, (g.save.kills || 0) - run.k0), hs: run.hs, wave: run.cleared | 0, secs: (performance.now() - run.t0) / 1000 }; run.sent = true;
    // Only waves actually cleared this session count. Resuming at wave N does not post wave N.
    if (r.kills <= 0 && r.wave <= 0) return;
    world().then(m => m.submitRun(r)).then(d => { LSset('atq.lbLast', JSON.stringify({ at: Date.now(), ...r, rank: d && d.rank })); }).catch(e => { console.warn('[leaderboard] submit failed (' + why + '):', e.message); LSset('atq.lbPending', JSON.stringify(r)); }); };
  const ls = g.loadStep.bind(g); g.loadStep = function (i, ...a) { if (run) finish('restart'); run = null; const out = ls(i, ...a); if (isSurvivalStep(i)) run = { k0: g.save.kills || 0, hs: 0, t0: performance.now(), sent: false, cleared: 0 }; return out; };
  const kz = g.killZ.bind(g); g.killZ = function (z, dir, o = {}) { if (run && !run.sent && z && !z.dead && (o || {}).head && (!(o || {}).ai || z.playerHit)) run.hs++; return kz(z, dir, o); };
  const od = g.onDeath; g.onDeath = function (...a) { if (g.survival) finish('death'); return od && od.apply(this, a); };
  $('#btnQuit').addEventListener('click', () => { if (g.survival) finish('quit'); }, true);
  try { const p = JSON.parse(LSget('atq.lbPending') || 'null'); if (p) { localStorage.removeItem('atq.lbPending'); world().then(m => m.submitRun(p)).catch(() => LSset('atq.lbPending', JSON.stringify(p))); } } catch (e) { /* ignore */ }
}
