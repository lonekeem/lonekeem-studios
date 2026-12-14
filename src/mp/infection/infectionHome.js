// INFECTION home screen (opened from its own green box on the main menu): Quick Match, Friend Room (code), Back.
import { isInfRoom } from './rooms.js';
let EL = null;
const CSS = '#infHome{z-index:36;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 30%,#12301a 0%,#030a05 72%);padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}'
  + '#infHome.hidden{display:none}#infHome .ihCard{display:flex;flex-direction:column;align-items:center;gap:10px;width:min(460px,92vw);max-height:100%;overflow:auto;box-sizing:border-box;padding:16px 18px;border-radius:18px;background:rgba(6,18,8,.94);border:2px solid #5fd16a;box-shadow:0 0 30px rgba(95,209,106,.35);color:#eaffe8;text-align:center;font-family:system-ui,sans-serif}'
  + '#infHome h2{margin:0;font:900 26px/1.1 system-ui,sans-serif;letter-spacing:.12em;color:#b6ff8a;text-shadow:0 0 14px #46ff3a88}#infHome .ihOwn{font:800 11px/1 system-ui;letter-spacing:.14em;text-transform:uppercase;color:#1b1404;background:#ffd34a;border-radius:999px;padding:4px 10px}'
  + '#infHome p{margin:0;font-size:13.5px;line-height:1.4;opacity:.92}#infHome ul{margin:0;padding:0;list-style:none;font-size:12.5px;line-height:1.45;text-align:left;opacity:.9}#infHome .ihMsg:empty{display:none}#infHome .ihMsg{color:#f0b07a}'
  + '#infHome .ihBtns{display:flex;flex-direction:column;gap:8px;width:100%;margin-top:4px}#infHome .ihBtns button{min-height:56px;border-radius:12px;font:700 17px/1.1 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#eafff0;border:1px solid #7fd49a;background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));cursor:pointer}'
  + '#infHome .ihBtns button.ihPrimary{background:linear-gradient(180deg,#4fbf3a,#1f6e17);border-color:#b6ff8a;color:#fff;box-shadow:0 0 14px #46ff3a55}#infHome .ihBtns button.ihBack{background:rgba(20,40,24,.9);border-color:#4a7a52;font-size:15px}'
  + '@media (max-height:430px){#infHome .ihCard{gap:6px;padding:10px 16px;width:min(620px,92vw)}#infHome h2{font-size:21px}#infHome p,#infHome ul{font-size:12px}#infHome .ihBtns{flex-direction:row;flex-wrap:wrap}#infHome .ihBtns button{min-height:54px;font-size:15px;flex:1 1 40%}#infHome .ihBtns button.ihBack{flex:1 1 100%}}';
function build() {
  if (EL) return EL; if (!document.getElementById('infHomeCss')) { const s = document.createElement('style'); s.id = 'infHomeCss'; s.textContent = CSS; document.head.append(s); }
  const el = document.createElement('div'); el.id = 'infHome'; el.className = 'screen hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Infection');
  el.innerHTML = '<div class="ihCard"><span class="ihOwn">New online mode</span><h2>☣ INFECTION</h2>'
    + '<p>One random player turns into the <b>first infected</b>. Every survivor they kill joins the horde.</p>'
    + '<ul><li>🧍 <b>Survivors</b>: stick together and use your guns. Last one standing gets a buff.</li><li>🧟 <b>Infected</b>: faster, claw up close and LUNGE to pounce.</li><li>⏱ Survive 4:00 to win. Bots fill empty spots, so you can play solo.</li></ul>'
    + '<p class="ihMsg" id="infHomeMsg" role="status"></p>'
    + '<div class="ihBtns"><button type="button" class="ihPrimary" id="infHomeQuick">Quick Match</button><button type="button" id="infHomeFriend">Friend Room (code)</button><button type="button" class="ihBack" id="infHomeBack">‹ Back</button></div></div>';
  document.body.appendChild(el);
  const hide = () => el.classList.add('hidden'); const title = () => { const t = document.getElementById('title'); if (t) t.classList.remove('hidden'); };
  const msg = t => { const m = el.querySelector('#infHomeMsg'); if (m) m.textContent = t || ''; };
  el.querySelector('#infHomeBack').onclick = () => { hide(); title(); };
  el.querySelector('#infHomeQuick').onclick = () => quickMatch(el);
  el.querySelector('#infHomeFriend').onclick = async () => { const b = el.querySelector('#infHomeFriend'); if (b.disabled) return; b.disabled = true; try { const W = await import('../world.js'); const RC = await import('../roomcode.js'); let code; try { ({ code } = await RC.newRoomCode()); } catch (e) { code = String(Math.floor(Math.random() * 10000)).padStart(4, '0'); } const p = await W.profile(); hide();
      await W.joinModeRoom(RC.roomOfCode(code), (p.name || 'Survivor') + "'s Infection room", { friendCode: code, created: true, infection: true }); } catch (e) { console.warn('[infection] friend room', e); msg("Couldn't make a room code. Try again."); el.classList.remove('hidden'); } finally { b.disabled = false; } };
  EL = el; return el;
}
// One tap from the menu: look at the lobby for a moment, then join or start. The home screen stays hidden unless that fails.
async function quickMatch(el) {
  if (!el) return; el.classList.add('hidden');
  const t = document.getElementById('title'); if (t) t.classList.add('hidden');
  const msg = tx => { const m = el.querySelector('#infHomeMsg'); if (m) m.textContent = tx || ''; };
  try {
    const W = await import('../world.js');
    let rooms = []; let off = null;
    const watchP = W.watchOpenRooms(r => { rooms = r || []; }).then(o => { off = o; }).catch(() => {});
    await Promise.race([watchP, new Promise(res => setTimeout(res, 400))]);
    try { off && off(); } catch (e) { /* ignore */ }
    const open = (rooms || []).filter(r => isInfRoom(r.room) && r.players && r.players.length < W.roomCapacity(r));
    const o = { infection: true, waitingRoom: false };
    const lookP = (async () => { const { profiles } = await import('../cloud.js'); const { getActiveId, getPlayLook } = await import('../chars.js'); const PR = await profiles(); if (PR.hasProfile()) { const id = getActiveId(); const look = getPlayLook(id); if (look) { o.look = look; o.charId = id; } } })().catch(() => {});
    await Promise.race([lookP, new Promise(res => setTimeout(res, 400))]);
    if (open.length) await W.joinModeRoom(open[0].room, open[0].title, o);
    else { let name = 'Survivor'; try { const p = await Promise.race([W.profile(), new Promise(res => setTimeout(() => res(null), 300))]); if (p && p.name) name = p.name; } catch (e) { /* guest */ } o.created = true; await W.joinModeRoom('w-inf' + Math.random().toString(36).slice(2, 8), name + "'s Infection", o); }
  } catch (e) { console.warn('[infection] join', e); msg("Couldn't start a game. Check your connection and try again."); el.classList.remove('hidden'); }
}
export async function openInfectionHome() {
  try { const G = await import('../../ui/gate.js'); if (G.onlineAllowed && !G.onlineAllowed()) { G.showKidsOnlineBlock && G.showKidsOnlineBlock(); return null; } } catch (e) { /* gate optional */ }
  // Keem: one tap from the green box straight into a match. Bots fill empty spots. The home screen only shows if that fails.
  const el = build(); quickMatch(el); return el;
}
