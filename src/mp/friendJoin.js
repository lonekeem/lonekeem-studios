// 1-Tap Join Friend: a green "Join" button next to each friend in the Friends list who is in an active Quiet Falls room right now
// (a public World Lobby room or a 4-digit friend room). One tap drops you straight into their room through the normal join flow
// (world.js joinFriendRoom -> joinRoom: profile, character pick, ban check, lobby listing / friend code chip all unchanged).
// It decorates the Friends rows (.frow[data-id] inside #fMain) whenever they render, so the Friends screen itself needs no changes.
import { fetchFriendRooms } from './friendRooms.js';
import { statusText, warmNames } from './friends/status.js';

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
#online .fbtn.fjoin{background:linear-gradient(#5be087,#26924a)!important;border:1px solid #9cf0b4!important;color:#03200d!important;font-weight:800!important;box-shadow:0 0 10px rgba(61,220,110,.45);min-width:64px}
#online .fbtn.fjoin:active{filter:brightness(.92)}
#online .fwho .finroom{color:#7fe39a;font-weight:700}`;
let rooms = {}, at = 0, inflight = null;
async function getRooms(force) {
  if (!force && Date.now() - at < 15000) return rooms;
  if (inflight) return inflight;
  inflight = fetchFriendRooms().then(r => { rooms = r || {}; at = Date.now(); return rooms; }).catch(() => rooms).finally(() => { inflight = null; });
  return inflight;
}
const where = r => statusText({ room: r.room, mission: r.mission, mode: r.mode, online: true });

function decorate(main, map, onJoin) {
  main.querySelectorAll('.flist .frow[data-id]').forEach(row => {
    const id = row.dataset.id, r = map[id], facts = row.querySelector('.facts'); if (!facts) return;
    let b = facts.querySelector('.fjoin');
    // FRIENDS-PARTY: in-game line ("In Prop Hunt") plus Join, and a one-tap party Invite on every friend.
    if (!r) {
      if (b) b.remove();
      const st0 = row.querySelector('.fwho .small');
      if (st0 && st0.querySelector('.finroom')) { st0.textContent = 'Online'; st0.classList.add('fon'); }
    } else {
      const name = (row.querySelector('.fwho b') && row.querySelector('.fwho b').textContent || '').trim();
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'fbtn fjoin'; b.textContent = 'Join'; facts.insertBefore(b, facts.firstChild); }
      b.dataset.room = r.room; b.dataset.mission = r.mission || ''; b.setAttribute('aria-label', 'Join ' + (name || 'friend') + "'s game");
      b.onclick = e => { e.preventDefault(); e.stopPropagation(); if (b.disabled) return; b.disabled = true; b.textContent = 'Joining…'; try { onJoin({ room: r.room, mission: r.mission || null, name }); } finally { setTimeout(() => { b.disabled = false; b.textContent = 'Join'; }, 2500); } };
      const st = row.querySelector('.fwho .small'); if (st) { st.innerHTML = `<span class="finroom">${esc(where(r))}</span>`; st.classList.add('fon'); }
      const dot = row.querySelector('.fdot'); if (dot) dot.classList.add('on');
    }
    let inv = facts.querySelector('.fpinv');
    if (!inv) {
      inv = document.createElement('button'); inv.type = 'button'; inv.className = 'fbtn fpinv'; inv.textContent = 'Invite';
      const join = facts.querySelector('.fjoin');
      facts.insertBefore(inv, join ? join.nextSibling : facts.firstChild);
    }
    inv.onclick = e => {
      e.preventDefault(); e.stopPropagation(); if (inv.disabled) return;
      inv.disabled = true; const old = inv.textContent; inv.textContent = '…';
      import('./friends/party.js').then(P => P.invite(id)).then(() => { inv.textContent = 'Sent'; }).catch(err => { inv.disabled = false; inv.textContent = old; inv.title = (err && err.message) || 'Invite failed'; });
    };
  });
}

/** Watch the Online screen for Friends rows and add Join buttons. `onJoin({ room, mission, name })` does the actual join. */
export function installFriendJoin(root, { onJoin } = {}) {
  if (!root || root.__fjoin || typeof onJoin !== 'function') return;
  root.__fjoin = true;
  if (!document.getElementById('fjoin-css')) { const st = document.createElement('style'); st.id = 'fjoin-css'; st.textContent = CSS; document.head.appendChild(st); }
  warmNames().catch(() => {});
  let busy = false, again = false;
  const run = async () => {
    if (busy) { again = true; return; } busy = true;
    try {
      do {
        again = false;
        const main = root.querySelector('#fMain'); if (!main || !main.querySelector('.flist .frow[data-id]')) continue;
        const map = await getRooms(false);
        mo.disconnect(); try { decorate(main, map, onJoin); } finally { mo.observe(root, { childList: true, subtree: true }); }
      } while (again);
    } finally { busy = false; }
  };
  const mo = new MutationObserver(() => run());
  mo.observe(root, { childList: true, subtree: true });
  // keep it fresh while the Friends list is on screen (friends hop between rooms)
  setInterval(() => { const f = root.querySelector('#wFriends'); if (!root.classList.contains('hidden') && f && !f.classList.contains('hidden')) getRooms(true).then(() => run()); }, 30000);
  run();
}
