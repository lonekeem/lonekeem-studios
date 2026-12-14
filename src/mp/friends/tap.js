// FRIENDS-PARTY: one tap on a nearby player in town or a match sends Add Friend.
// The chip is a DOM button at the top center of the town root. It is not inside #touch and adds no lights.
// dispose() on town exit drops the button and the animation frame.
import { addFriend, loadHome, friendCache, explain } from './api.js';
import { getUser } from '../online.js';

const REACH = 6;

export function attachFriendTap({ root, cam, remotes, me, toast }) {
  if (!root) return { dispose() {} };
  const chip = document.createElement('div');
  chip.id = 'atqAddFriend';
  chip.style.cssText = 'position:absolute;left:50%;top:78px;transform:translateX(-50%);z-index:40;display:none;pointer-events:auto;text-align:center';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Add Friend';
  btn.style.cssText = 'min-height:36px;padding:6px 14px;border-radius:999px;border:1px solid #9cf0b4;background:#1c6b38;color:#fff;font:800 14px system-ui,sans-serif;box-shadow:0 4px 14px #000a';
  chip.appendChild(btn);
  root.appendChild(chip);

  let raf = 0, target = null, busy = false, stopped = false;
  const cacheAt = () => { if (Date.now() - friendCache().at > 15000) loadHome().catch(() => {}); };

  function place() {
    if (stopped) return;
    raf = requestAnimationFrame(place);
    cacheAt();
    const camera = cam && cam();
    let r = null;
    if (camera && remotes && me && !(me.dead > 0) && !document.body.classList.contains('atq-pause')) {
      let bd = REACH;
      for (const q of remotes.values()) {
        if (!q || !q.uid || !q.av) continue;
        const d = Math.hypot((q.x || 0) - me.x, (q.z || 0) - me.z);
        if (d < bd) { bd = d; r = q; }
      }
    }
    const known = friendCache();
    if (r && known.signed && (known.ids.has(r.uid) || known.blocked.has(r.uid))) r = null;
    target = r;
    if (!r) { chip.style.display = 'none'; return; }
    chip.style.display = '';
    btn.textContent = 'Add Friend';
    btn.setAttribute('aria-label', 'Add Friend ' + (r.name || ''));
  }

  btn.addEventListener('click', async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const r = target; if (!r || busy) return;
    let u = null; try { u = await getUser(); } catch (e) { u = null; }
    if (!u) {
      try { toast && toast('Sign in with Google to add friends.', 2.8); } catch (e) { /* toast */ }
      try {
        const scr = await import('./screen.js');
        scr.openFriends();
      } catch (e) { /* screen */ }
      return;
    }
    busy = true; btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const res = await addFriend(r.uid);
      const sent = res && res.status === 'accepted' ? 'You are now friends.' : 'Friend request sent.';
      try { toast && toast(sent, 2.2); } catch (e) { /* toast */ }
      btn.textContent = 'Sent';
      await loadHome().catch(() => {});
    } catch (e) {
      try { toast && toast(explain(e), 2.6); } catch (e2) { /* toast */ }
      btn.textContent = 'Add Friend';
    }
    btn.disabled = false; busy = false;
  });

  raf = requestAnimationFrame(place);
  return {
    dispose() {
      stopped = true;
      cancelAnimationFrame(raf);
      try { chip.remove(); } catch (e) { /* gone with the town root */ }
    },
  };
}
