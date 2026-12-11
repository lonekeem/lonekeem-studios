// AQG-123: Friends & Invites panel inside the Online screen (Call of Duty-style).
// Tabs: Friends (online dot, clan tag, Invite to Clan / Message / Remove) · Requests (friend requests + clan invites) · Add Friend (search).
import { getUser } from './online.js';
import {
  listFriends, searchPlayers, sendFriendRequest, respondFriendRequest, removeFriend,
  listClanInvites, sendClanInvite, respondClanInvite, cancelClanInvite, setBadge, onBadge, lastSeenText,
} from './friends.js';
import { forgetMine } from './clans.js';
const netWhy = e => { const m = (e && e.message) || String(e || ''); return /Failed to fetch|NetworkError|Load failed|ERR_INTERNET|ERR_NETWORK/i.test(m) ? 'You are offline. Check your connection and try again.' : (m || 'Something went wrong. Try again.'); }; // v1.9.209 QA: no raw 'TypeError: Failed to fetch'
import { rkSlot } from './rankSlots.js'; // AQG-134 everyone's level

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = html => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
const isLocal = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const fakeSignedIn = () => isLocal() && window.__MP_FAKE_AUTH && window.__MP_FAKE_AUTH.preview && window.__MP_FAKE_AUTH.preview.social;
// AQG-121 private messages: use its opener when the build has it.
// AQG-121 private messages expose window.__atqMessages.open(peer) ({ user_id, name, avatar }). Also accept __atq.openDM.
export const dmOpener = () => {
  try {
    const m = window.__atqMessages;
    if (m && typeof m.open === 'function') return peer => m.open(peer);
    const a = window.__atq || {};
    if (typeof a.openDM === 'function') return peer => a.openDM(peer);
    if (typeof a.openDm === 'function') return peer => a.openDm(peer);
  } catch (e) { /* ignore */ }
  return null;
};

export function attachFriends(root, ctx) {
  const q = s => root.querySelector(s);
  const { avatarHTML, flash, requireSignIn } = ctx;
  const seg = q('#wTabs');
  if (seg && !seg.querySelector('[data-t="friends"]')) {
    const b = el('<button data-t="friends" role="tab" id="wFriendsTab">Friends<span class="fbadge" data-friends-badge hidden></span></button>');
    const staff = seg.querySelector('[data-t="staff"]');
    seg.insertBefore(b, staff || null);
  }
  if (!q('#wFriends')) {
    root.querySelector('.wpanel').append(el(`<div class="wbody hidden" id="wFriends">
      <div class="fnav wseg wsort" id="fNav" role="tablist">
        <button data-f="friends" class="sel">Friends <span class="fcnt" id="fCntFriends"></span></button>
        <button data-f="inbox">Requests <span class="fbadge" id="fCntInbox" hidden></span></button>
        <button data-f="add">+ Add Friend</button>
      </div>
      <div class="fmain" id="fMain"></div>
    </div>`));
  }
  let view = 'friends', data = null, invites = null, results = [], lastQ = '', busy = false, signed = false, loadErr = '';

  const nav = q('#fNav');
  nav.querySelectorAll('button').forEach(b => b.onclick = () => { view = b.dataset.f; render(); if (view === 'add') setTimeout(() => { const i = q('#fSearch'); if (i && !isTouch()) i.focus(); }, 30); });
  const isTouch = () => { try { return matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } };

  onBadge((n, b) => {
    const ib = q('#fCntInbox'); if (ib) { ib.textContent = n ? String(n) : ''; ib.hidden = !n; }
  });

  const myClan = () => (data && data.my_clan) || (invites && invites.my_clan) || null;
  const invitedIds = () => new Set(((invites && invites.outgoing) || []).map(i => i.invitee_id));
  const canInviteTo = p => { const c = myClan(); return !!(c && c.can_invite && !(p.clan_id && p.clan_id === c.id) && !p.same_clan); };

  function av(p) {
    const dot = `<i class="fdot ${p.online ? 'on' : ''}" aria-label="${p.online ? 'online' : 'offline'}"></i>`;
    return `<span class="fav">${avatarHTML(p.name, p.avatar, 'wav')}${dot}</span>`;
  }
  function who(p, extra) {
    return `<div class="fwho"><b>${rkSlot(p.id)}${esc(p.name)}${p.clan_tag ? ` <span class="ctag">[${esc(p.clan_tag)}]</span>` : ''}</b><span class="small ${p.online ? 'fon' : ''}">${esc(extra != null ? extra : lastSeenText(p))}</span></div>`;
  }
  function inviteBtn(p) {
    if (!canInviteTo(p)) return '';
    return invitedIds().has(p.id) ? '<button type="button" class="fbtn" disabled>Invited ✓</button>' : `<button type="button" class="fbtn primary" data-cinv="${esc(p.id)}">Invite to Clan</button>`;
  }

  function renderFriends(main) {
    const fr = (data && data.friends) || [];
    const on = fr.filter(f => f.online).length;
    const dm = dmOpener();
    main.innerHTML = fr.length ? `<div class="fhead small">${on} online · ${fr.length} friend${fr.length === 1 ? '' : 's'}${myClan() ? ` · Your clan <span class="ctag">[${esc(myClan().tag)}]</span>` : ''}</div>
      <div class="flist">${fr.map(f => `<div class="frow" data-id="${esc(f.id)}">${av(f)}${who(f)}
        <div class="facts">${inviteBtn(f)}${dm ? `<button type="button" class="fbtn" data-dm="${esc(f.id)}">Message</button>` : ''}<button type="button" class="fbtn fno" data-rm="${esc(f.id)}" aria-label="Remove ${esc(f.name)}">Remove</button></div></div>`).join('')}</div>`
      : `<div class="wempty">No friends yet.<br><span class="small">Search players by name and send a friend request.</span><br><button type="button" class="primary" id="fGoAdd">+ Add Friend</button></div>`;
    const ga = q('#fGoAdd'); if (ga) ga.onclick = () => { view = 'add'; render(); };
    main.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
      const f = fr.find(x => x.id === b.dataset.rm); if (!window.confirm(`Remove ${f ? f.name : 'this player'} from your friends?`)) return;
      act(() => removeFriend(b.dataset.rm), 'Friend removed.');
    });
    main.querySelectorAll('[data-dm]').forEach(b => b.onclick = () => { const f = fr.find(x => x.id === b.dataset.dm); const o = dmOpener(); if (o && f) { try { o({ id: f.id, user_id: f.id, name: f.name, avatar: f.avatar }); } catch (e) { flash('Messages are not available right now.'); } } });
    bindInvite(main);
  }

  function renderInbox(main) {
    const inc = (data && data.incoming) || [], out = (data && data.outgoing) || [];
    const cin = (invites && invites.incoming) || [];
    main.innerHTML = `<div class="fcols">
      <div class="fsec"><div class="clbl">Friend Requests${inc.length ? ` <span class="fbadge">${inc.length}</span>` : ''}</div>
        ${inc.length ? `<div class="flist">${inc.map(p => `<div class="frow">${av(p)}${who(p, 'Wants to be friends')}<div class="facts"><button type="button" class="fbtn primary" data-facc="${esc(p.req_id)}">Accept</button><button type="button" class="fbtn fno" data-fdec="${esc(p.req_id)}">Decline</button></div></div>`).join('')}</div>` : '<div class="fnone small">No friend requests.</div>'}
        ${out.length ? `<div class="clbl">Sent</div><div class="flist">${out.map(p => `<div class="frow">${av(p)}${who(p, 'Request sent')}<div class="facts"><button type="button" class="fbtn fno" data-fcan="${esc(p.id)}">Cancel</button></div></div>`).join('')}</div>` : ''}
      </div>
      <div class="fsec"><div class="clbl">Clan Invites${cin.length ? ` <span class="fbadge">${cin.length}</span>` : ''}</div>
        ${cin.length ? `<div class="flist">${cin.map(i => `<div class="frow fclan"><span class="fcb">${esc(i.clan_tag)}</span><div class="fwho"><b><span class="ctag">[${esc(i.clan_tag)}]</span> ${esc(i.clan_name)}</b><span class="small">From ${esc(i.inviter)} · ${i.members | 0}/30</span></div>
          <div class="facts"><button type="button" class="fbtn primary" data-jacc="${esc(i.id)}">Join Clan</button><button type="button" class="fbtn fno" data-jdec="${esc(i.id)}">Decline</button></div></div>`).join('')}</div>` : '<div class="fnone small">No clan invites.</div>'}
      </div></div>`;
    main.querySelectorAll('[data-facc]').forEach(b => b.onclick = () => act(() => respondFriendRequest(b.dataset.facc, true), 'Friend added.'));
    main.querySelectorAll('[data-fdec]').forEach(b => b.onclick = () => act(() => respondFriendRequest(b.dataset.fdec, false), 'Request declined.'));
    main.querySelectorAll('[data-fcan]').forEach(b => b.onclick = () => act(() => removeFriend(b.dataset.fcan), 'Request cancelled.'));
    main.querySelectorAll('[data-jdec]').forEach(b => b.onclick = () => act(() => respondClanInvite(b.dataset.jdec, false), 'Clan invite declined.'));
    main.querySelectorAll('[data-jacc]').forEach(b => b.onclick = () => joinClan(cin.find(i => i.id === b.dataset.jacc)));
  }

  async function joinClan(inv) {
    if (!inv) return;
    try { await respondClanInvite(inv.id, true, false); afterJoin(inv); }
    catch (e) {
      if (e && e.needSwitch) {
        if (!window.confirm(`You're in [${e.fromTag}]. Leave it and join [${inv.clan_tag}] ${inv.clan_name}?`)) return;
        try { await respondClanInvite(inv.id, true, true); afterJoin(inv, e.fromTag); } catch (e2) { flash(e2.message || String(e2)); }
        return;
      }
      flash(netWhy(e));
    }
  }
  async function afterJoin(inv, from) {
    flash(from ? `Left [${from}] and joined [${inv.clan_tag}] ${inv.clan_name}.` : `Joined [${inv.clan_tag}] ${inv.clan_name}!`);
    try { forgetMine(); ctx.onClanChange && ctx.onClanChange(); } catch (e) { /* ignore */ }
    await load();
  }

  function renderAdd(main) {
    main.innerHTML = `<div class="fsearch"><input id="fSearch" maxlength="24" placeholder="Search players by name" autocomplete="off" enterkeyhint="search" value="${esc(lastQ)}"><button type="button" id="fSearchGo" class="primary">Search</button></div>
      <div class="flist" id="fResults"></div>`;
    const inp = q('#fSearch');
    let t = null;
    inp.oninput = () => { clearTimeout(t); t = setTimeout(() => runSearch(inp.value), 280); };
    inp.onkeydown = ev => { if (ev.key === 'Enter') { clearTimeout(t); runSearch(inp.value); } };
    q('#fSearchGo').onclick = () => runSearch(inp.value);
    paintResults();
  }
  function relBtn(p) {
    if (p.relation === 'friends') return '<button type="button" class="fbtn" disabled>Friends ✓</button>';
    if (p.relation === 'outgoing') return '<button type="button" class="fbtn" disabled>Pending</button>';
    if (p.relation === 'incoming') return `<button type="button" class="fbtn primary" data-facc="${esc(p.req_id || '')}">Accept</button>`;
    return `<button type="button" class="fbtn primary" data-add="${esc(p.id)}">+ Add Friend</button>`;
  }
  function paintResults() {
    const box = q('#fResults'); if (!box) return;
    if (lastQ.trim().length < 2) { box.innerHTML = '<div class="fnone small">Type at least 2 letters of a player name.</div>'; return; }
    if (!results.length) { box.innerHTML = `<div class="fnone small">No players named “${esc(lastQ)}”.</div>`; return; }
    const ids = invitedIds();
    box.innerHTML = results.map(p => `<div class="frow">${av(p)}${who(p, p.same_clan ? 'In your clan' : lastSeenText(p))}<div class="facts">${relBtn(p)}${canInviteTo(p) ? (ids.has(p.id) || p.invited ? '<button type="button" class="fbtn" disabled>Invited ✓</button>' : `<button type="button" class="fbtn" data-cinv="${esc(p.id)}">Invite to Clan</button>`) : ''}</div></div>`).join('');
    box.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { const r = await sendFriendRequest(b.dataset.add); flash(r && r.status === 'accepted' ? 'You are now friends!' : 'Friend request sent.'); const p = results.find(x => x.id === b.dataset.add); if (p) p.relation = r && r.status === 'accepted' ? 'friends' : 'outgoing'; await load(true); }
      catch (e) { flash(netWhy(e)); b.disabled = false; }
    });
    box.querySelectorAll('[data-facc]').forEach(b => b.onclick = () => act(async () => { await respondFriendRequest(b.dataset.facc, true); const p = results.find(x => x.req_id === b.dataset.facc); if (p) p.relation = 'friends'; }, 'Friend added.'));
    bindInvite(box);
  }
  async function runSearch(v) {
    lastQ = String(v || '').trim();
    if (lastQ.length < 2) { results = []; paintResults(); return; }
    const my = lastQ;
    try { const r = await searchPlayers(my); if (my !== lastQ) return; results = Array.isArray(r) ? r : []; }
    catch (e) { results = []; flash(netWhy(e)); }
    paintResults();
  }

  function bindInvite(scope) {
    scope.querySelectorAll('[data-cinv]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { const r = await sendClanInvite(b.dataset.cinv); flash(`Clan invite sent${r && r.tag ? ' to join [' + r.tag + ']' : ''}.`); await load(true); }
      catch (e) { flash(netWhy(e)); b.disabled = false; }
    });
  }

  function render() {
    nav.querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.f === view));
    const cf = q('#fCntFriends'); if (cf) cf.textContent = data && data.friends && data.friends.length ? `(${data.friends.length})` : '';
    const main = q('#fMain'); if (!main) return;
    if (!signed) {
      main.innerHTML = `<div class="wempty">Sign in with Google to add friends, see who's online, and send clan invites.<br><button type="button" class="primary" id="fSignIn">Sign in with Google</button></div>`;
      const s = q('#fSignIn'); if (s) s.onclick = () => requireSignIn && requireSignIn();
      return;
    }
    if (!data && loadErr) { main.innerHTML = `<div class="wempty">Can't load friends.<br><span class="small">${esc(loadErr)}</span><br><button type="button" id="fRetry">Retry</button></div>`; q('#fRetry').onclick = () => load(); return; }
    if (!data) { main.innerHTML = '<div class="wempty small">Loading friends…</div>'; return; }
    if (view === 'inbox') renderInbox(main);
    else if (view === 'add') renderAdd(main);
    else renderFriends(main);
  }

  async function load() {
    const u = await getUser().catch(() => null);
    signed = !!(u && u.id) || !!fakeSignedIn();
    if (!signed) { data = null; invites = null; setBadge({}); render(); return; }
    try {
      const [d, i] = await Promise.all([listFriends(), listClanInvites()]);
      data = d; invites = i; loadErr = '';
      setBadge({ friend_requests: ((d && d.incoming) || []).length, clan_invites: ((i && i.incoming) || []).length });
    } catch (e) { loadErr = netWhy(e); }
    if (view === 'add' && lastQ.length >= 2) { const keep = q('#fSearch'); if (keep) { paintResults(); return; } }
    render();
  }
  async function act(fn, ok) {
    if (busy) return; busy = true;
    try { await fn(); if (ok) flash(ok); } catch (e) { flash(netWhy(e)); }
    busy = false; await load();
  }

  return {
    show(sub) { if (sub) view = sub; render(); load(); },
    reload: load,
    view: () => view,
    friends: () => (data && data.friends) || [],
    invitedIds,
  };
}
