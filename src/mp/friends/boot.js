// FRIENDS-PARTY: start the party bar, invite toasts, and live status. Safe to call twice.
// Guests do nothing but keep the Friends button able to open the sign-in prompt.
import { loadHome, respondFriend, partyRespond, explain } from './api.js';
import { showInviteToast } from './toast.js';
import { paintPartyBar, bindPartyBar } from './bar.js';
import { openFriends, closeFriends, refresh, friendsOpen } from './screen.js';
import { pickMode, launch } from './party.js';
import { startLive, onLive } from './live.js';
import { partyLeave } from './api.js';

let started = false, followed = '';

async function onPlay() {
  try {
    const mode = await pickMode(); if (!mode) return;
    closeFriends();
    await launch(mode);
  } catch (e) {
    try { console.warn('[friends]', explain(e)); } catch (x) { /* ignore */ }
  }
}

async function follow(home) {
  const party = home && home.party;
  if (!party || !party.room || party.leader_id === home.me) return;
  const key = party.room + '|' + (party.launched_at || '');
  if (key === followed) return;
  try { if (window.__mpTown && window.__mpTown.room === party.room) { followed = key; return; } } catch (e) { /* town */ }
  followed = key;
  closeFriends();
  try {
    const leader = (party.members || []).find(m => m.id === party.leader_id);
    const W = await import('../world.js');
    await W.joinFriendRoom({ room: party.room, mission: party.mission || null, name: (leader && leader.name) || 'Party' });
  } catch (e) { /* join */ }
}

function toasts(home) {
  if (!home || !home.signed_in) return;
  for (const inv of home.party_invites || []) {
    showInviteToast({
      id: 'p-' + inv.id, kind: 'party', name: inv.name,
      onAccept: async () => { await partyRespond(inv.id, true); await refresh(); },
      onDecline: async () => { await partyRespond(inv.id, false); await refresh(); },
    });
  }
  for (const req of home.incoming || []) {
    const id = req.req_id || req.id;
    showInviteToast({
      id: 'f-' + id, kind: 'friend', name: req.name,
      onAccept: async () => { await respondFriend(id, true); await refresh(); },
      onDecline: async () => { await respondFriend(id, false); await refresh(); },
    });
  }
}

export async function tick() {
  const home = await loadHome();
  paintPartyBar(home);
  toasts(home);
  if (friendsOpen()) refresh().catch(() => {});
  follow(home);
  return home;
}

export function startFriends() {
  if (started || typeof window === 'undefined') return;
  started = true;
  bindPartyBar({
    onPlay: () => onPlay(),
    onLeave: () => partyLeave().then(() => tick()).catch(() => tick()),
  });
  onLive(() => { if (friendsOpen()) refresh().catch(() => {}); });
  const run = () => { tick().catch(() => {}); startLive(); };
  setTimeout(run, 400);
  setInterval(() => { if (document.visibilityState === 'hidden') return; tick().catch(() => {}); }, 8000);
}

export { openFriends, closeFriends };
