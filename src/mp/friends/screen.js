// FRIENDS-PARTY: the easy Friends screen. One list, friend code, Join / Invite / Remove / Block, party play.
// Guests get a sign-in prompt and never call Supabase.
import { googleAllowed } from '../../ui/gate.js';
import { signInGoogle, getUser } from '../online.js';
import { loadHome, addByCode, removeFriend, blockFriend, unblockFriend, respondFriend, partyRespond, explain } from './api.js';
import { statusText, warmNames, inGame, PARTY_MAX } from './status.js';
import { invite, launch, pickMode } from './party.js';
import { liveOf } from './live.js';

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `
#atqFriends{position:fixed;inset:0;z-index:82;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.72);padding:8px;box-sizing:border-box;font-family:system-ui,sans-serif;color:#fff}
#atqFriends.on{display:flex}
#atqFriends .card{width:min(760px,96vw);height:min(560px,94vh);display:flex;flex-direction:column;background:linear-gradient(#1b2a22,#101712);border:1px solid #ffd34a77;border-radius:16px;box-shadow:0 12px 40px #000a;overflow:hidden}
#atqFriends header{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #ffffff22}
#atqFriends header h2{flex:1;margin:0;font:800 16px system-ui;color:#ffd34a;letter-spacing:.04em}
#atqFriends header button,.afBtn{min-height:32px;padding:4px 10px;border-radius:8px;border:1px solid #ffffff3a;background:#243028;color:#fff;font:700 12px system-ui}
#atqFriends .pri{background:#2f9a52;border-color:#9cf0b4;color:#04140a;font-weight:800}
#atqFriends .no{background:#3a2424;border-color:#e7a0a0}
#atqFriends .body{flex:1;overflow:auto;padding:8px 10px;-webkit-overflow-scrolling:touch}
#atqFriends .code{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
#atqFriends .code b{color:#ffd34a;letter-spacing:.12em}
#atqFriends .code input{flex:1;min-width:120px;min-height:32px;border-radius:8px;border:1px solid #ffffff44;background:#0c1410;color:#fff;padding:4px 8px;font:700 14px system-ui;letter-spacing:.08em}
#atqFriends .party{display:flex;gap:6px;align-items:center;flex-wrap:wrap;background:#ffffff10;border:1px solid #ffd34a55;border-radius:12px;padding:6px 8px;margin-bottom:8px}
#atqFriends .party .who{flex:1;min-width:140px;font-size:13px}
#atqFriends .row{display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid #ffffff14}
#atqFriends .av{width:36px;height:36px;border-radius:50%;background:#2a4034;display:grid;place-items:center;font:800 14px system-ui;position:relative;flex:none}
#atqFriends .av i{position:absolute;right:-1px;bottom:-1px;width:10px;height:10px;border-radius:50%;background:#667;border:2px solid #142018}
#atqFriends .av i.on{background:#3dde78}
#atqFriends .who{flex:1;min-width:0}
#atqFriends .who b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#atqFriends .who span{display:block;font-size:12px;opacity:.8}
#atqFriends .who span.live{color:#8cf0ae;font-weight:700;opacity:1}
#atqFriends .acts{display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end}
#atqFriends .empty{padding:18px 8px;text-align:center}
#atqFriends .empty b{display:block;font-size:16px;margin-bottom:6px}
#atqFriends .note{font-size:12px;opacity:.8;margin:4px 0 8px}
#atqFriends .err{color:#ffb4b4}
#atqFriends details{margin-top:8px;font-size:13px}
#atqFriends .foot{display:flex;justify-content:flex-end;padding:0 0 4px}

#atqFriends .mine{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#ffffff0d;border:1px solid #ffd34a55;border-radius:12px;padding:8px 10px;margin-bottom:8px}
#atqFriends .mine .lbl{font:700 13px system-ui;opacity:.9}
#atqFriends .mine b{flex:1;min-width:120px;color:#ffd34a;font:900 26px/1.1 system-ui;letter-spacing:.18em}
#atqFriends .mine button{min-height:54px;min-width:96px;font:800 16px system-ui;border-radius:12px}
#atqFriends .addf{background:#ffffff0d;border:2px solid #9cf0b466;border-radius:12px;padding:8px 10px 10px;margin-bottom:8px}
#atqFriends .addf h3{margin:0 0 6px;font:800 15px system-ui;color:#9cf0b4}
#atqFriends .addrow{display:flex;gap:8px;align-items:stretch}
#atqFriends .addrow input{flex:1;min-width:0;min-height:54px;height:54px;border-radius:12px;border:2px solid #ffffff55;background:#0c1410;color:#fff;padding:4px 12px;font:800 22px system-ui;letter-spacing:.2em;text-transform:uppercase;box-sizing:border-box}
#atqFriends .addrow button{min-height:54px;min-width:104px;font:900 18px system-ui;border-radius:12px;border:1px solid #9cf0b4;background:#2f9a52;color:#04140a}
#atqFriends .addf .hint{font-size:12px;opacity:.75;margin-top:5px}
#atqFriends .pinv{background:#3a3218;border:1px solid #ffd34a88;border-radius:12px;padding:4px 8px;margin-bottom:8px}
#atqFriends .pinv .row:last-child{border-bottom:0}
#atqFriends .note.ok{color:#9cf0b4;opacity:1;font-weight:700}
#atqFriends .note.err{opacity:1;font-weight:700}
`;

let root = null, note = '';

function ensure() {
  if (root) return root;
  if (!document.getElementById('atqFriends-css')) {
    const s = document.createElement('style'); s.id = 'atqFriends-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  root = document.createElement('div');
  root.id = 'atqFriends';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Friends');
  root.innerHTML = '<div class="card"><header><h2>FRIENDS</h2><button type="button" id="afClose">Close</button></header><div class="body" id="afBody"></div></div>';
  root.querySelector('#afClose').addEventListener('click', closeFriends);
  root.addEventListener('click', e => { if (e.target === root) closeFriends(); });
  document.body.appendChild(root);
  return root;
}

let noteKind = '';
function say(t, kind) { note = t || ''; noteKind = kind || (note && /fail|full|block|not|slow|offline|sign in|could|own code|wrong|enter/i.test(note) ? 'err' : ''); const n = root && root.querySelector('#afNote'); if (n) { n.textContent = note; n.classList.toggle('err', noteKind === 'err'); n.classList.toggle('ok', noteKind === 'ok'); } }

function merged(f) {
  const live = liveOf(f.id);
  if (!live || (!live.room && !live.mode)) return f;
  return Object.assign({}, f, { online: true, room: live.room || f.room, mission: live.mission || f.mission, mode: live.mode || f.mode });
}

function paint(home) {
  const body = root.querySelector('#afBody');
  if (!home || !home.signed_in) {
    body.innerHTML = `<div class="empty"><b>Sign in to use Friends</b><p class="note">Add friends with one tap or a short code, see who is in Prop Hunt or in town, and party up (6 players). Guests can still play. Friends are saved to your account.</p>${googleAllowed() ? '<button type="button" class="pri" id="afSign">Sign in with Google</button>' : '<p class="note">Google sign-in is off for this age setting.</p>'}</div>`;
    const b = body.querySelector('#afSign'); if (b) b.onclick = () => signInGoogle('online').catch(e => say(explain(e)));
    return;
  }
  const friends = (home.friends || []).map(merged);
  const party = home.party;
  const members = (party && party.members) || [];
  const leader = party && party.leader_id === home.me;
  const names = members.map(m => (m.id === home.me ? 'You' : (m.name || 'Friend'))).join(', ');
  const rows = friends.map(f => {
    const st = statusText(f);
    const live = st !== 'Offline' && st !== 'Online';
    const letter = esc((f.name || '?').slice(0, 1).toUpperCase());
    const join = inGame(f) ? `<button type="button" class="afBtn pri" data-join="${esc(f.id)}">Join</button>` : '';
    const inParty = members.some(m => m.id === f.id);
    const inv = inParty ? '<button type="button" class="afBtn" disabled>In party</button>' : `<button type="button" class="afBtn" data-inv="${esc(f.id)}">Invite</button>`;
    return `<div class="row"><div class="av">${letter}<i class="${f.online || live ? 'on' : ''}"></i></div><div class="who"><b>${esc(f.name || 'Survivor')}</b><span class="${live || f.online ? 'live' : ''}">${esc(st)}</span></div><div class="acts">${join}${inv}<button type="button" class="afBtn" data-rm="${esc(f.id)}">Remove</button><button type="button" class="afBtn no" data-bl="${esc(f.id)}">Block</button></div></div>`;
  }).join('');
  const incoming = (home.incoming || []).map(p => `<div class="row"><div class="who"><b>${esc(p.name || 'Survivor')}</b><span>Wants to be friends</span></div><div class="acts"><button type="button" class="afBtn pri" data-acc="${esc(p.req_id || p.id)}">Accept</button><button type="button" class="afBtn no" data-dec="${esc(p.req_id || p.id)}">Decline</button></div></div>`).join('');
  const blocks = home.blocks || [];
  const pinv = (home.party_invites || []).length ? `<div class="pinv">${(home.party_invites || []).map(p => `<div class="row"><div class="who"><b>${esc(p.name || 'A friend')}</b><span>Invited you to a party</span></div><div class="acts"><button type="button" class="afBtn pri" data-pacc="${esc(p.id)}">Accept</button><button type="button" class="afBtn no" data-pdec="${esc(p.id)}">Decline</button></div></div>`).join('')}</div>` : '';
  const keepCode = (body.querySelector('#afCode') || {}).value || '';
  body.innerHTML = `
    <div class="mine"><span class="lbl">Your friend code</span> <b id="afMyCode">${esc(home.code || '——————')}</b>
      <button type="button" class="afBtn" id="afCopy">Copy</button></div>
    <div class="addf"><h3>Add Friend</h3>
      <div class="addrow"><input id="afCode" maxlength="12" placeholder="Type or paste a code" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="send" aria-label="Friend code">
      <button type="button" id="afAdd">Add</button></div>
      <div class="hint">Ask your friend for their 6-letter code and type it here.</div>
      <p class="note ${noteKind}" id="afNote">${esc(note)}</p></div>
    ${pinv}
    ${home.legacy ? '<p class="note">Party and friend codes turn on when the server update is applied. You can still add friends here.</p>' : ''}
    ${party ? `<div class="party"><div class="who"><b>Party ${members.length}/${PARTY_MAX}</b><span>${esc(names)}</span></div>${leader ? '<button type="button" class="pri" id="afPlay">Play</button>' : '<span class="note">Waiting for the leader</span>'}<button type="button" class="afBtn" id="afLeave">Leave</button></div>` : '<p class="note">Invite a friend to start a party. The leader picks Town, Prop Hunt, or a mission and you all join together.</p>'}
    ${home.error ? `<p class="note err">${esc(home.error)}</p>` : ''}
    ${incoming}
    ${rows || '<div class="empty"><b>No friends yet</b><p class="note">Tap Add Friend on a player in town, or enter their code above.</p></div>'}
    ${blocks.length ? `<details><summary>Blocked (${blocks.length})</summary>${blocks.map(b => `<div class="row"><div class="who"><b>${esc(b.name || 'Survivor')}</b></div><div class="acts"><button type="button" class="afBtn" data-un="${esc(b.id)}">Unblock</button></div></div>`).join('')}</details>` : ''}
    <div class="foot"><button type="button" class="afBtn" id="afClan">Clan invites</button></div>`;
  const copy = body.querySelector('#afCopy'); if (copy) copy.onclick = () => copyCode(home.code);
  const add = body.querySelector('#afAdd'); const ci = body.querySelector('#afCode');
  if (ci) { ci.value = keepCode; ci.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addCode(ci); } }); }
  if (add) add.onclick = () => addCode(ci);
  body.querySelectorAll('[data-pacc]').forEach(b => b.onclick = () => act(() => partyRespond(b.dataset.pacc, true), 'You joined the party.'));
  body.querySelectorAll('[data-pdec]').forEach(b => b.onclick = () => act(() => partyRespond(b.dataset.pdec, false), 'Party invite declined.'));
  const play = body.querySelector('#afPlay'); if (play) play.onclick = () => playParty();
  const leave = body.querySelector('#afLeave'); if (leave) leave.onclick = () => act(() => import('./api.js').then(m => m.partyLeave()), 'Left the party.');
  const clan = body.querySelector('#afClan'); if (clan) clan.onclick = () => openClan();
  body.querySelectorAll('[data-join]').forEach(b => b.onclick = () => join(friends.find(f => f.id === b.dataset.join)));
  body.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => act(() => invite(b.dataset.inv), 'Invite sent.'));
  body.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
    const f = friends.find(x => x.id === b.dataset.rm);
    if (!window.confirm('Remove ' + (f ? f.name : 'this player') + ' from your friends?')) return;
    act(() => removeFriend(b.dataset.rm), 'Friend removed.');
  });
  body.querySelectorAll('[data-bl]').forEach(b => b.onclick = () => {
    const f = friends.find(x => x.id === b.dataset.bl);
    if (!window.confirm('Block ' + (f ? f.name : 'this player') + '? They cannot friend you or invite you.')) return;
    act(() => blockFriend(b.dataset.bl, f && f.name), 'Player blocked.');
  });
  body.querySelectorAll('[data-un]').forEach(b => b.onclick = () => act(() => unblockFriend(b.dataset.un), 'Unblocked.'));
  body.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => act(() => respondFriend(b.dataset.acc, true), 'Friend added.'));
  body.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => act(() => respondFriend(b.dataset.dec, false), 'Request declined.'));
}

async function copyCode(code) {
  if (!code) { say('Your code is not ready yet.'); return; }
  try { await navigator.clipboard.writeText(code); say('Code copied.'); }
  catch (e) { say('Your code is ' + code); }
}
const cleanCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
async function addCode(input) {
  const v = cleanCode(input ? input.value : '');
  if (v.length !== 6) { say('Enter the 6-character friend code.', 'err'); return; }
  const mine = cleanCode((root.querySelector('#afMyCode') || {}).textContent);
  if (mine && v === mine) { say('That is your own code. Ask a friend for theirs.', 'err'); return; }
  try {
    const r = await addByCode(v);
    if (input) input.value = '';
    if (r && r.status === 'accepted') say('You are now friends!', 'ok'); else say('Friend request sent!', 'ok');
  } catch (e) {
    const m = explain(e);
    say(/not found/i.test(m) ? 'Code not found. Check the code and try again.' : /already friends/i.test(m) ? 'You are already friends with that player.' : m, 'err');
  }
  await refresh(true);
}
async function playParty() {
  try {
    const mode = await pickMode(); if (!mode) return;
    closeFriends();
    await launch(mode);
  } catch (e) { say(explain(e)); if (root) root.classList.add('on'); }
}
async function join(f) {
  if (!f || !f.room) return;
  closeFriends();
  try {
    const W = await import('../world.js');
    await W.joinFriendRoom({ room: f.room, mission: f.mission || null, name: f.name || 'Friend' });
  } catch (e) { say(explain(e)); }
}
async function openClan() {
  closeFriends();
  try {
    const W = await import('../world.js');
    const ui = W.openOnline ? W.openOnline('friends') : null;
    if (ui && ui.friendsTo) ui.friendsTo('inbox');
  } catch (e) { /* lobby */ }
}
async function act(fn, ok) {
  try { await fn(); if (ok) say(ok); } catch (e) { say(explain(e)); }
  await refresh();
}

export async function refresh(force) {
  if (!root || !root.classList.contains('on')) return null;
  // A typed code must survive the background refresh. An Add / Enter has to rebuild the list even while the box is still focused.
  if (!force && document.activeElement && document.activeElement.id === 'afCode') return null;
  await warmNames();
  const home = await loadHome();
  paint(home);
  return home;
}

export async function openFriends() {
  ensure();
  root.classList.add('on');
  const u = await getUser().catch(() => null);
  if (!u) { paint({ signed_in: false }); return; }
  root.querySelector('#afBody').innerHTML = '<p class="note">Loading friends…</p>';
  try { await refresh(); } catch (e) { say(explain(e)); }
}

export function closeFriends() { if (root) root.classList.remove('on'); }
export const friendsOpen = () => !!(root && root.classList.contains('on'));
