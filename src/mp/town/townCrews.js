// Town Crews (Keem t1271u): crews are the game's existing CLANS (name + 2–3 letter tag, invites, join requests, [TAG] over names, clan chat,
// clanmate revive, no friendly fire). This module adds what the online zombie town was missing:
//  * walk up to a player -> "Invite NAME to [TAG]" (leader / officer) or "Ask to join [TAG]" (no crew yet)
//  * a CREW button in the town HUD: your crew, a weekly CREW LEADERBOARD by zombie kills or cash earned, Crew Chat, quick help
//  * weekly crew stats: town zombie kills + cash earned are batched and sent to public.crew_week_add (server clamps + rate-limits them)
// Lone Keem Studios — original code.
import { refreshMine, myClanBrief, clanInvite, clanRequest, cleanClanTag, cleanNewClanTag, clanCreate, suggestClanTag, cleanClanName, CLAN_CREATE_PRICE, CLAN_CREATE_MIN_LV, CLAN_TAG_MIN, money as cmoney } from '../clans.js';

const FLUSH_MS = 60000;
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.max(0, Math.floor(+n || 0)).toLocaleString('en-US');
const CSS = `#crewWin{position:fixed;inset:0;z-index:92;display:none;align-items:center;justify-content:center;background:#0008;pointer-events:auto;font:600 13px/1.3 system-ui,sans-serif;color:#eef4ef}
#crewWin.on{display:flex}#crewWin .cw{width:min(560px,calc(100vw - 2*max(14px,env(safe-area-inset-left,0px))));max-height:calc(100dvh - 8px);display:flex;flex-direction:column;gap:4px;box-sizing:border-box;overflow:hidden;background:#10181ef5;border:2px solid #ffd76a;border-radius:16px;padding:6px 8px;box-shadow:0 8px 30px #000b}#crewWin .mid{overflow:auto;flex:1;min-height:0;display:flex;flex-direction:column;gap:4px}#crewWin h4,#crewWin .foot{flex-shrink:0}
#crewWin h4{margin:0;font-size:17px;color:#ffd76a;display:flex;align-items:center;gap:8px}#crewWin h4 b{flex:1}#crewWin .me{background:#ffffff12;border-radius:10px;padding:4px 8px}
#crewWin .tabs{display:flex;gap:6px}#crewWin button{font:700 14px system-ui,sans-serif;color:#fff;background:#2c3a46;border:1px solid #ffffff33;border-radius:12px;min-height:54px;padding:0 14px;cursor:pointer}
#crewWin .tabs button{flex:1}#crewWin .tabs button.sel{background:#8a6a1f;border-color:#ffd76a}#crewWin .rows{overflow:auto;flex:1;min-height:0;display:flex;flex-direction:column;gap:3px}
#crewWin .r{display:flex;gap:8px;align-items:center;background:#00000040;border-radius:8px;padding:4px 8px;min-height:30px}#crewWin .r.mine{background:#8a6a1f55;border:1px solid #ffd76a}#crewWin .r .n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#crewWin .r .k{color:#ffd76a;min-width:70px;text-align:right}
#crewWin .foot{display:flex;gap:8px}#crewWin .foot button{flex:1;min-height:54px}#crewWin .big{width:100%;min-height:54px;font-size:16px;background:#1f8a4c;border-color:#8ff0b8}#crewWin .tip{background:#ffd76a22;border:2px solid #ffd76a;border-radius:12px;padding:4px 8px;display:flex;gap:8px;align-items:center}#crewWin .tip span{flex:1}#crewWin .foot .chat{background:#1f6a8a}#crewWin .none{opacity:.7;padding:2px 4px}`;

/** ctx: { net, me, bag, remotes, toast, enabled(), signedIn(), cashGuard() -> {n} } */
export function attachTownCrews(ctx) {
  const { net, me, bag } = ctx; const stats = { kills: 0, cash: 0, flushes: 0, sentKills: 0, sentCash: 0, err: null, invites: 0, requests: 0 };
  const on = () => { try { return !!ctx.enabled(); } catch (e) { return false; } };
  const toast = (t, d) => { try { ctx.toast(t, d); } catch (e) { /* hud */ } };
  const mine = () => { try { return myClanBrief(); } catch (e) { return null; } };
  const myClanId = () => { const b = mine(); return (b && b.id) || (net.me && net.me.clan && net.me.clan.id) || null; };
  let pending = { kills: 0, cash: 0 }, lastCash = null, flushAt = performance.now(), ui = null, sort = 'kills', sbc = null; const asked = new Set();
  const rpc = async (fn, args) => { if (!sbc) { const m = await import('../online.js'); sbc = await m.sb(); } const { data, error } = await sbc.rpc(fn, args || {}); if (error) throw new Error((error.message || 'failed').replace(/^rejected:s*/i, '')); return data; };
  try { refreshMine(); } catch (e) { /* clans */ }

  // weekly crew kills: the same 'atq:clanpts' kill events the clan points use (town zombies fire them)
  const onPts = e => { try { const d = e.detail || {}; if (d.kind === 'kill' && on()) { const n = Math.max(0, Math.min(50, d.n == null ? 1 : d.n | 0)); pending.kills += n; stats.kills += n; } } catch (err) { /* ignore */ } };
  addEventListener('atq:clanpts', onPts);
  // cash earned in town = positive changes of the bag cash that the trade window did not cause
  function trackCash() {
    const c = bag.count('cash'); if (lastCash == null) { lastCash = c; return; } const d = c - lastCash; lastCash = c; if (d <= 0 || !on()) return;
    let g = 0; try { const G = ctx.cashGuard && ctx.cashGuard(); if (G && G.n > 0) { g = Math.min(G.n, d); G.n -= g; } } catch (e) { /* guard */ }
    const earned = Math.min(d - g, 25000); if (earned > 0) { pending.cash += earned; stats.cash += earned; }
  }
  async function flush(why) {
    flushAt = performance.now(); if (!pending.kills && !pending.cash) return; let signed = false; try { signed = !!(await ctx.signedIn()); } catch (e) { /* guest */ }
    if (!signed || !myClanId()) { pending = { kills: 0, cash: 0 }; return; } // guests / no crew: nothing to count
    const p = pending; pending = { kills: 0, cash: 0 }; stats.flushes++;
    try { await rpc('crew_week_add', { p_kills: Math.min(p.kills, 300), p_cash: Math.min(p.cash, 100000) }); stats.sentKills += p.kills; stats.sentCash += p.cash; }
    catch (e) { stats.err = e.message; if (!/not in a crew|sign in/i.test(e.message)) { pending.kills += p.kills; pending.cash += p.cash; } }
  }
  function update() { trackCash(); if (performance.now() - flushAt > FLUSH_MS) flush('tick'); }

  // walk-up actions
  function acts(px, pz) {
    if (!on() || me.dead > 0) return []; const b = mine(); const L = [];
    for (const [id, r] of ctx.remotes || []) { if (!r || !r.av) continue; const d = Math.hypot(r.x - px, r.z - pz); if (d > 3.6) continue; const p = net.peers.get(id); const pc = (p && p.clan) || null; const uid = (p && p.uid) || r.uid;
      if (!uid) continue;
      if (b && (b.role === 'leader' || b.role === 'officer') && !(pc && String(pc.id) === String(b.id)) && !asked.has('i' + uid)) L.push({ label: '🛡️ Invite ' + String(r.name || 'player').slice(0, 14) + ' to crew', d: d + .5, alt: 1, run: () => invite(uid, r.name) });
      else if (!b && pc && pc.id && !asked.has('r' + pc.id)) L.push({ label: '🛡️ Join [' + cleanClanTag(pc.tag || '') + '] crew', d: d + .5, alt: 1, run: () => join(pc) });
    }
    return L.slice(0, 1);
  }
  async function invite(uid, name) { const b = mine(); if (!b) return; asked.add('i' + uid); stats.invites++; try { await clanInvite(b.id, uid); toast('Crew invite sent to ' + String(name || 'player').slice(0, 16), 2.4); } catch (e) { toast(e.message, 2.6); } }
  async function join(pc) { asked.add('r' + pc.id); stats.requests++; try { await clanRequest(pc.id); toast('Join request sent to [' + cleanClanTag(pc.tag || '') + '] · you are in as soon as their leader taps yes', 3); } catch (e) { toast(e.message, 2.8); } }

  // one-tap crew: name + tag come from the player's name (they can rename it later in Online -> Clans)
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }; const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* storage */ } };
  const pname = () => String((net.me && net.me.name) || 'Survivor').replace(/[^A-Za-z0-9 ]/g, '').trim() || 'Survivor';
  const quickName = () => cleanClanName(pname().slice(0, 18) + ' Crew');
  const quickTag = () => { const t = cleanNewClanTag(suggestClanTag(pname())); return t.length >= CLAN_TAG_MIN ? t : cleanNewClanTag((t || 'C') + 'R'); };
  async function makeCrew(btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Making your crew…'; }
    let name = quickName(), tag = quickTag(), err = null;
    for (let i = 0; i < 4; i++) { try { await clanCreate({ name, tag, join: 'request' }); err = null; break; } catch (e) { err = e; if (/name.*taken/i.test(e.message)) name = cleanClanName(quickName().slice(0, 20) + ' ' + (2 + i)); else if (/tag.*taken|tag reserved|not allowed/i.test(e.message)) tag = (quickTag().slice(0, 2) + 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]); else break; } }
    if (err) { toast(err.message, 3.2); render(null); return load(); }
    try { await refreshMine(true); } catch (e) { /* cache */ } const b = mine(); try { if (b && net.me) { net.me.clan = { id: b.id, tag: b.tag, name: b.name }; net.hello && net.hello(null, true); } } catch (e) { /* hello */ }
    toast('Crew made: [' + tag + '] ' + name + ' · walk up to players to invite them', 3.2); render(null); load();
  }
  // CREW window
  const stop = el => { for (const ev of ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'mousedown']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true }); };
  function openWin() {
    if (!document.getElementById('crewCss')) { const s = document.createElement('style'); s.id = 'crewCss'; s.textContent = CSS; document.head.appendChild(s); }
    if (!ui) { ui = document.createElement('div'); ui.id = 'crewWin'; stop(ui); document.body.appendChild(ui); ui.addEventListener('click', onClick); }
    ui.classList.add('on'); render(null); flush('open').finally(load);
  }
  function closeWin() { if (ui) ui.classList.remove('on'); }
  async function load() { let d = null; try { d = await rpc('crew_week_board', { p_sort: sort, p_limit: 30 }); if (typeof d === 'string') d = JSON.parse(d); } catch (e) { d = { err: e.message }; } render(d); }
  function render(d) {
    if (!ui) return; const b = mine();
    const meLine = b ? '<div class="me">Your crew: <b>[' + esc(cleanClanTag(b.tag)) + '] ' + esc(b.name) + '</b> · ' + esc(b.role || 'member') + '<br><small>This week (not sent yet): ' + pending.kills + ' kills · ' + money(pending.cash) + '</small></div>'
      : '<div class="me">No crew yet. Tap below to make one, or walk up to a crew player and tap <b>Join</b>.</div><button class="big" data-k="make">➕ MAKE MY CREW · ' + esc('[' + quickTag() + '] ' + quickName()) + '</button><div class="none" style="padding:0 4px">Costs ' + cmoney(CLAN_CREATE_PRICE) + ' · Lv. ' + CLAN_CREATE_MIN_LV + ' · Google sign-in. Rename later in Online → Clans.</div>';
    const tip = !lsGet('atq.crew.tip') ? '<div class="tip"><span>💡 Crews team up: no friendly fire, revive, crew chat, and a weekly board. Walk up to a player to invite them.</span><button data-k="tip">Got it</button></div>' : '';
    let rows = '<div class="none">Loading…</div>';
    if (d && d.err) rows = '<div class="none">Could not load the board (' + esc(d.err) + ')</div>';
    else if (d) { const R = d.rows || []; rows = R.length ? R.map(r => '<div class="r' + (r.me ? ' mine' : '') + '"><b>#' + r.rank + '</b><span class="n">[' + esc(r.tag) + '] ' + esc(r.name) + '</span><span class="k">' + (sort === 'cash' ? money(r.cash) : (r.kills | 0).toLocaleString('en-US') + ' kills') + '</span></div>').join('') : '<div class="none">No crew has scored this week yet. Be the first!</div>'; }
    ui.innerHTML = '<div class="cw"><h4>🛡️ <b>CREWS · this week</b><button data-k="x">✖</button></h4><div class="mid">' + (b ? '' : tip) + meLine
      + '<div class="tabs"><button data-k="kills" class="' + (sort === 'kills' ? 'sel' : '') + '">🧟 Zombie kills</button><button data-k="cash" class="' + (sort === 'cash' ? 'sel' : '') + '">💵 Cash earned</button></div>'
      + '<div class="rows">' + rows + '</div></div><div class="foot">' + (b ? '<button class="chat" data-k="chat">💬 Crew Chat</button>' : '') + '<button data-k="x">Close</button></div></div>';
  }
  async function onClick(e) {
    const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k;
    if (k === 'x') return closeWin(); if (k === 'tip') { lsSet('atq.crew.tip', 1); return render(null), load(); } if (k === 'make') return void makeCrew(b); if (k === 'kills' || k === 'cash') { sort = k; render(null); return load(); }
    if (k === 'chat') { closeWin(); try { const W = await import('../worldChatUi.js'); W.openDrawer('clan'); } catch (err) { toast('Crew chat is in the chat drawer', 2); } }
  }
  function dispose() { try { removeEventListener('atq:clanpts', onPts); } catch (e) { /* ignore */ } flush('exit'); try { ui && ui.remove(); } catch (e) { /* dom */ } ui = null; }
  const api = { acts, update, flush, openWin, closeWin, dispose, stats, get pending() { return pending; } };
  try { window.__atqCrews = api; } catch (e) { /* debug */ }
  return api;
}
