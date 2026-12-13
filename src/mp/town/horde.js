// AQG-96 HORDE NIGHTS for Quiet Falls (solo, co-op and the online town).
// Rhythm: night 3 is the first horde night, then roughly every 3rd night (a seeded 2-4 night gap), tiers rotate Horde -> Big -> Massive.
// The zombie host owns the state (same election as zedSync.js); it rides in every zombie snapshot as `hz` (a 9-number row) so guests
// see the same warning, waves, banner and dawn reward. Guests never spawn anything; they only render the host's zombies.
// Dusk warning (about 2.5 real minutes) -> siren -> waves of zombies that stream in out of sight and converge on every player
// (safehouse occupants get besieged: the normal safehouse / campfire spawn cut is OFF) -> optional "clear" -> dawn reward.
// Phone budget: concurrent zombies are capped per device (CAPS below), waves stream in 1-2 at a time, far zombies get cheap AI,
// lost stragglers are recycled instead of re-created (zombies.js hordeSpawn).
import { TOWN_CYCLE, clockText } from './townNight.js';
import { resolveQuality } from '../../game/quality.js';

export const TIERS = [
  { name: 'HORDE NIGHT', waves: [8, 10, 12, 14, 16], gap: 60, tank: [0, 0, 1, 1, 2], reward: 400 },
  { name: 'BIG HORDE NIGHT', waves: [8, 10, 12, 14, 16, 20], gap: 55, tank: [0, 0, 1, 1, 2, 2], reward: 550 },
  { name: 'MASSIVE HORDE NIGHT', waves: [8, 10, 12, 14, 16, 18, 22], gap: 50, tank: [0, 1, 1, 2, 2, 3, 3], reward: 700 },
];
/** active zombies (all kinds, whole town) this device will simulate / draw at once */
export const CAPS = { low: 30, med: 40, high: 48, ultra: 56 }; // AQG-124: was 20 / 28 / 34 / 40
/** AQG-124 multiplayer free roam: how many zombies the town holds at once. Day 30 (+2 per extra player, max 36), night 44 (+3 per extra player, max 52), both held under the device cap (day <= 80% of it). nightK 0..1 = how dark it is. */
export function zombieCaps(q = 'med', players = 1, nightK = 0, scale = 1) {
  const horde = Math.max(12, Math.round((CAPS[q] || CAPS.med) * scale)), n = Math.max(1, players | 0) - 1;
  const day = Math.max(10, Math.min(36, 30 + 2 * n, Math.round(horde * .8))), night = Math.max(day, Math.min(52, 44 + 3 * n, horde));
  const k = Math.max(0, Math.min(1, nightK)); return { day, night, horde, now: Math.round(day + (night - day) * k) };
}
export const HORDE_MUL = 1.6; // AQG-124: horde nights bring 1.6x the infected (waves stream in at 2-3 per tick)
/** zombies drawn at once during a horde night (nearest first); each skinned zombie is ~40 draw calls */
export const DRAWS = { low: 14, med: 20, high: 26, ultra: 34 };
export const WARN_P = .66, START_P = .78, DAWN_P = .25, FIRST_HORDE = 3;
const MODE = { NONE: 0, WARN: 1, WAVES: 2, CLEAR: 3, DAWN: 4 };
const LS_KEY = 'atq.town.horde.v1';
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const hashB = b => ((Math.imul(b + 7, 2654435761) >>> 13) & 1);

/** Pure schedule: is night number n (1 = the first dusk you see) a horde night? Block b = nights 3b+1..3b+3; the horde is night 3 in block 0, then night 2 or 3 of each later block (gaps of 2-4 nights, 3 on average). */
export function hordeNightFor(n) {
  if (!(n >= FIRST_HORDE)) return null;
  const b = Math.floor((n - 1) / 3), pos = b === 0 ? 2 : 1 + hashB(b);
  if ((n - 1) % 3 !== pos) return null;
  return { block: b, tier: b % 3 };
}
export const tierTotal = (t, players = 1) => { const T = TIERS[t] || TIERS[0]; const k = 1 + .25 * Math.min(3, Math.max(0, players - 1)); return Math.round(T.waves.reduce((a, b) => Math.round(a) + Math.round(b * HORDE_MUL), 0) * k); };

const CSS = `#hzBanner{position:absolute;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 100px);transform:translate(-50%,-6px);z-index:9;pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;text-align:center;color:#ffe3d6;font:800 14px/1.2 system-ui,sans-serif;text-shadow:0 1px 3px #000;max-width:min(78vw,520px)}
#hzBanner.on{opacity:1;transform:translate(-50%,0)}
#hzBanner .hzt{display:block;padding:5px 16px;border-radius:9px;background:linear-gradient(180deg,rgba(120,18,14,.93),rgba(70,8,8,.93));border:1px solid #ff6a3d;letter-spacing:.09em;font-size:17px;box-shadow:0 0 18px rgba(255,70,30,.45)}
#hzBanner .hzs{display:block;margin-top:4px;padding:3px 12px;border-radius:999px;background:rgba(10,10,12,.82);border:1px solid #ff6a3d88;font-weight:650;font-size:12px;letter-spacing:.02em}
#hzBanner.ok .hzt{background:linear-gradient(180deg,rgba(24,92,44,.94),rgba(10,52,26,.94));border-color:#9be37a;box-shadow:0 0 18px rgba(120,255,120,.35)}
#hzBanner.ok .hzs{border-color:#9be37a88}
#obj .dnclk.hz{color:#ff9a7a;font-weight:700}
@media (max-height:430px){#hzBanner{top:calc(max(4px,env(safe-area-inset-top)) + 92px)}#hzBanner .hzt{font-size:15px;padding:4px 12px}#hzBanner .hzs{font-size:11px}}`;

export function attachHorde({ DN, Z, getMe, getPlayers, toast, aud, root, payCash, blocked, turfSpawn, resolve = resolveQuality }) {
  const ST = { n: 0, mode: MODE.NONE, tier: 0, wave: 0, rem: 0, killed: 0, total: 0, timer: 0 };
  try { const d = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (d && d.n >= 0) ST.n = d.n | 0; } catch (e) { /* private mode */ }
  let armed = false, spawnAcc = 0, tanksLeft = 0, banT = 0, dawnT = 0, died = false, inHorde = false, paid = 0, capScale = 1, sirenT = 0, lastHzAt = 0, kills0 = 0;
  const lsWrite = () => { try { localStorage.setItem(LS_KEY, JSON.stringify({ n: ST.n, paid })); } catch (e) { /* private mode */ } };
  try { const d = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (d && d.paid) paid = d.paid | 0; } catch (e) { /* ignore */ }
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const bn = document.createElement('div'); bn.id = 'hzBanner'; bn.innerHTML = '<span class="hzt"></span><span class="hzs"></span>'; (root || document.body).appendChild(bn);
  const bT = bn.querySelector('.hzt'), bS = bn.querySelector('.hzs');
  function banner(title, sub, sec = 5, ok = false) { bT.textContent = title; bS.textContent = sub || ''; bS.style.display = sub ? '' : 'none'; bn.classList.toggle('ok', !!ok); bn.classList.add('on'); banT = sec; }
  const T = () => TIERS[ST.tier] || TIERS[0];
  const killedNow = () => (Z && Z.authority) ? Math.max(0, ((Z.stats && Z.stats().hordeKilled) || 0) - kills0) : (ST.killed | 0);
  const players = () => { try { return Math.max(1, (getPlayers && getPlayers().length) || 1); } catch (e) { return 1; } };
  const total = () => ST.total || tierTotal(ST.tier, players());
  const capNow = () => { let q = 'med'; try { q = resolve().Q.name; } catch (e) { /* default */ } return Math.max(12, Math.round((CAPS[q] || CAPS.med) * capScale)); };
  const drawCap = () => { let q = 'med'; try { q = resolve().Q.name; } catch (e) { /* default */ } return Math.max(8, Math.round((DRAWS[q] || DRAWS.med) * capScale)); };
  const siren = (kind) => { try { aud && aud.hordeSiren && aud.hordeSiren(kind); } catch (e) { /* sfx */ } };
  const active = () => ST.mode === MODE.WARN || ST.mode === MODE.WAVES || ST.mode === MODE.CLEAR;
  const lock = () => ST.mode === MODE.WARN || ST.mode === MODE.WAVES; // the bed cannot skip the night until the last wave is down

  function setMode(m, silent) {
    if (ST.mode === m) return; const prev = ST.mode; ST.mode = m;
    const hz = Z && Z.setHorde; if (hz) Z.setHorde(m === MODE.WAVES || m === MODE.CLEAR);
    if (m === MODE.WARN) { ST.timer = 0; if (!silent) { banner(T().name + ' TONIGHT', 'Board up your safehouse. They come at ' + clockText(START_P) + '.', 7); siren('warn'); sirenT = 0; try { toast && toast('A siren wails in the distance. Something is coming tonight.', 3.2); } catch (e) { /* toast */ } } }
    if (m === MODE.WAVES) { inHorde = true; if (prev !== MODE.CLEAR) { died = false; kills0 = (Z && Z.stats && Z.stats().hordeKilled) || 0; } if (!silent) { banner('THE HORDE IS HERE', T().name + ' · ' + total() + ' infected are coming.', 6); siren('start'); } }
    if (m === MODE.CLEAR) { banner('HORDE CLEARED', 'Hold on until sunrise. Don\'t get comfortable.', 5); }
    if (m === MODE.DAWN) { dawnT = 0; onDawn(); }
    if (m === MODE.NONE) { inHorde = false; if (hz) Z.setHorde(false); }
  }

  function onDawn() {
    if (!inHorde) { banner('SUNRISE', 'The horde is gone.', 4, true); return; }
    const killed = Math.max(0, ((Z && Z.stats && Z.stats().hordeKilled) || 0) - kills0, ST.killed);
    if (died) { banner('YOU DIDN\'T MAKE IT', 'You went down during the horde. Survive the next one for the reward.', 6); inHorde = false; return; }
    const amt = T().reward + Math.min(300, 2 * killed);
    if (paid !== ST.n) { paid = ST.n; lsWrite(); try { payCash && payCash(amt, 'Survived horde night'); } catch (e) { /* wallet */ } try { dispatchEvent(new CustomEvent('atq:horde', { detail: { n: ST.n, tier: ST.tier, killed } })); } catch (e) { /* weekly */ } }
    banner('SURVIVED HORDE NIGHT', '+$' + amt + (killed ? ' · ' + killed + ' infected put down' : '') + ' · counts double toward your weekly nights', 8, true);
    inHorde = false;
  }

  // ---------- host: schedule, waves, streaming spawns ----------
  function hostTick(dt, p) {
    if (ST.mode === MODE.NONE) {
      if (p > .3 && p < .6) armed = true;
      if (armed && p >= WARN_P && p < START_P && !(blocked && blocked())) { /* AQG-97: a story mission is running in the lobby: skip this dusk (the night counter is NOT used up, the horde comes on the next dusk) */ armed = false; ST.n++; lsWrite(); let h = hordeNightFor(ST.n); try { const q = new URLSearchParams(location.search).get('horde'); if (!h && q != null) h = { block: 0, tier: Math.max(0, Math.min(2, parseInt(q, 10) || 0)) }; /* ?horde=0|1|2 makes every dusk a horde night (testing) */ } catch (e) { /* no url */ } if (h) { ST.tier = h.tier; ST.wave = 0; ST.rem = 0; ST.total = tierTotal(h.tier, players()); ST.killed = 0; setMode(MODE.WARN); } }
    } else if (ST.mode === MODE.WARN) {
      if (p >= START_P) { ST.total = tierTotal(ST.tier, players()); ST.wave = 0; ST.rem = 0; ST.timer = 0; spawnAcc = 0; setMode(MODE.WAVES); }
      else if (p < .6) setMode(MODE.NONE);
      else { sirenT += dt; if (sirenT > 75) { sirenT = 0; siren('warn'); } }
    } else if (ST.mode === MODE.WAVES || ST.mode === MODE.CLEAR) {
      if (p >= DAWN_P && p < .6) { setMode(MODE.DAWN); return; }
      if (ST.mode === MODE.WAVES) {
        ST.timer += dt; const T0 = T();
        if (ST.wave < T0.waves.length && ST.timer >= ST.wave * T0.gap) { const k = 1 + .25 * Math.min(3, players() - 1); const n = Math.round(T0.waves[ST.wave] * HORDE_MUL * k); ST.rem += n; tanksLeft += Math.min(n, T0.tank[ST.wave] | 0); ST.wave++; if (ST.wave > 1) { banner('WAVE ' + ST.wave + ' OF ' + T0.waves.length, n + ' more are coming in.', 4); try { aud && aud.hordeSiren && ST.wave === T0.waves.length && siren('start'); } catch (e) { /* sfx */ } } }
        spawnAcc += dt; const alive = (Z.stats && Z.stats().alive) || 0, cap = capNow();
        if (spawnAcc >= .7 && ST.rem > 0) { spawnAcc = 0; let can = Math.min(cap - alive, alive < cap * .5 ? 3 : 2); /* AQG-124: 3 / 2 per tick (was 2 / 1) */ while (can-- > 0 && ST.rem > 0) { const wi = Math.max(0, ST.wave - 1); let kind = 'walker'; const r = Math.random(); if (tanksLeft > 0 && r < tanksLeft / Math.max(1, ST.rem)) { kind = 'tank'; tanksLeft--; } else if (r < .22 + .05 * wi) kind = 'runner'; /* v1.9.231: no Spitters in Online Multiplayer (late waves stay walkers / runners / tanks) */ if ((turfSpawn && turfSpawn(kind)) || Z.hordeSpawn(kind)) ST.rem--; else break; /* AQG-160: part of the horde pushes on claimed clan safehouses */ } }
        if (ST.wave >= T0.waves.length && ST.rem <= 0 && Z.hordeAlive() === 0) { setMode(MODE.CLEAR); }
      }
    } else if (ST.mode === MODE.DAWN) { dawnT += dt; if (dawnT > 30) setMode(MODE.NONE); }
  }

  // ---------- guest: follow the host's row ----------
  function apply(h) {
    if (!Array.isArray(h) || h[0] !== 1) return;
    lastHzAt = performance.now();
    const [, n, mode, tier, wave, rem, killed, tot, timer] = h;
    const pw = ST.wave; ST.n = n | 0; ST.tier = tier | 0; ST.wave = wave | 0; ST.rem = rem | 0; ST.killed = killed | 0; ST.total = tot | 0; if (typeof timer === 'number') ST.timer = timer;
    if (mode === MODE.WAVES && ST.mode === MODE.WAVES && ST.wave > pw && ST.wave > 1) banner('WAVE ' + ST.wave + ' OF ' + T().waves.length, 'More are coming in.', 4); // guests see the host's wave calls too
    if (mode !== ST.mode) { if (mode === MODE.WAVES && ST.mode !== MODE.CLEAR) { inHorde = true; } setMode(mode | 0, ST.mode === MODE.NONE && mode === MODE.WAVES); }
  }
  const snap = () => [1, ST.n | 0, ST.mode, ST.tier, ST.wave, Math.max(0, ST.rem | 0), Math.max(0, ((Z && Z.stats && Z.stats().hordeKilled) || 0) - kills0), ST.total | 0, Math.round(ST.timer)];

  let lastDead = 0;
  function update(dt) {
    const p = DN.phase(), me = getMe && getMe();
    if (Z && Z.authority) hostTick(dt, p);
    else if (ST.mode !== MODE.NONE && !(Z && Z.authority) && lastHzAt && performance.now() - lastHzAt > 20000) { /* the host went silent: let the dawn clock close it */ if (p >= DAWN_P && p < .6 && ST.mode !== MODE.DAWN) setMode(MODE.DAWN); }
    if (me && (ST.mode === MODE.WAVES || ST.mode === MODE.CLEAR)) { const d = me.dead > 0; if (d && !lastDead) died = true; lastDead = d ? 1 : 0; }
    if (banT > 0) { banT -= dt; if (banT <= 0) bn.classList.remove('on'); }
  }
  /** text for the top banner (#obj) */
  function status() {
    try { const p = DN.phase();
      if (ST.mode === MODE.WARN) return ` · <i class="dnclk hz">🧟 ${T().name} · starts in ${mmss(Math.max(0, (START_P - p)) * TOWN_CYCLE)}</i>`;
      if (ST.mode === MODE.WAVES) return ` · <i class="dnclk hz">🧟 HORDE · wave ${Math.max(1, ST.wave)}/${T().waves.length} · ${Math.max(0, total() - killedNow())} left</i>`;
      if (ST.mode === MODE.CLEAR) return ` · <i class="dnclk hz">🧟 Horde cleared · hold till dawn</i>`;
      if (ST.mode === MODE.DAWN) return ` · <i class="dnclk hz">🌅 Survived horde night</i>`;
    } catch (e) { /* hud */ }
    return '';
  }
  /** text for the Jobs panel */
  function forecast() { if (ST.mode === MODE.WARN || ST.mode === MODE.WAVES || ST.mode === MODE.CLEAR) return 'Tonight is a ' + T().name + '.'; let m = ST.n + 1; for (let k = 0; k < 12; k++, m++) { const h = hordeNightFor(m); if (h) { const d = m - ST.n; return (d === 1 ? 'The next dusk' : 'In ' + d + ' nights') + ' is a ' + TIERS[h.tier].name + '.'; } } return ''; }
  function dispose() { try { bn.remove(); style.remove(); } catch (e) { /* dom */ } try { Z && Z.setHorde && Z.setHorde(false); } catch (e) { /* z */ } }
  return { update, apply, snap, status, dispose, active, lock, state: ST, capNow, drawCap, forecast, setCapScale: (k) => { capScale = Math.max(.4, Math.min(1, k)); },
    get mode() { return ST.mode; }, get inHorde() { return inHorde; }, get died() { return died; },
    // test / proof hooks (no effect unless called): jump the schedule
    debug: { force: (tier = 0, mode = MODE.WARN) => { ST.tier = tier; ST.total = tierTotal(tier, players()); ST.wave = 0; ST.rem = 0; ST.timer = 0; ST.killed = 0; ST.n = Math.max(ST.n, FIRST_HORDE); armed = false; setMode(MODE.NONE, true); setMode(mode); }, setMode: (m) => setMode(m), MODE, hordeNightFor, TIERS } };
}
