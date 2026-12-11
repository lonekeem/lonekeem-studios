// Staff panel inside the Online screen. Visible only after the server says the account is admin or moderator.
import {
  isStaffRole, friendlyModError, myStatus, searchPlayers, listStaff, setRole, auditLog,
  mutePlayer, unmutePlayer, banPlayer, unbanPlayer, kickPlayer, resetName,
  resetClanBanner, resetClanName, listReports, resolveReport, deleteChat, emitStaff,
  adminRoster, setTester, reportCount, listenStaff,
} from './mod.js';
import { checkHTML, ensureCheckCss } from './badges.js';
import { getRole, onAuthChange } from './online.js';

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const preview = () => (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.__MP_FAKE_AUTH && window.__MP_FAKE_AUTH.preview) || null;
const MUTE_OPTS = [['15 m', 15], ['1 h', 60], ['24 h', 1440], ['7 d', 10080]];
const BAN_OPTS = [['24 h', 1440], ['7 d', 10080], ['30 d', 43200], ['Permanent', 0]];

function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

function roleChip(r) {
  if (r === 'admin') return '<span class="stchip stadmin">Admin</span>';
  if (r === 'moderator') return '<span class="stchip stmod">Mod</span>';
  if (r === 'banned') return '<span class="stchip stban">Banned</span>';
  if (r === 'muted') return '<span class="stchip stmute">Muted</span>';
  return '';
}

export function attachStaff(root, ctx) {
  const q = s => root.querySelector(s);
  const flash = ctx.flash || (() => {});
  let role = null, view = 'reports', signed = false, picked = false;
  let roster = null, rFilter = 'all', rTerm = '';

  const seg = q('.wseg:not(.wsort)');
  if (seg && !seg.querySelector('[data-t="staff"]')) {
    const b = document.createElement('button');
    b.dataset.t = 'staff'; b.setAttribute('role', 'tab'); b.id = 'wStaffTab';
    b.textContent = 'Staff'; b.className = 'hidden';
    seg.append(b);
  }
  if (!q('#wStaff')) {
    const body = el(`<div class="wbody hidden" id="wStaff">
      <div class="sthead"><h3 id="stTitle">Staff</h3><p class="small" id="stBlurb"></p></div>
      <div class="wseg wsort stviews" id="stViews">
        <button data-v="roster" id="stRosterTab" class="hidden">Players &amp; Testers</button>
        <button data-v="reports" class="sel">Reports</button>
        <button data-v="players">Players</button>
        <button data-v="mods" id="stModsTab" class="hidden">Moderators</button>
        <button data-v="log" id="stLogTab" class="hidden">Log</button>
      </div>
      <div id="stMain" class="stmain"></div>
    </div>`);
    const panel = q('.wpanel') || root;
    panel.append(body);
  }

  function showTab(on) {
    const tab = q('#wStaffTab') || q('button[data-t="staff"]');
    if (tab) tab.classList.toggle('hidden', !on);
    if (seg) {
      const n = [...seg.querySelectorAll('button')].filter(b => !b.classList.contains('hidden')).length;
      seg.classList.toggle('staffon', on);
      if (n) seg.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    }
  }

  let roleGen = 0;
  async function refreshRole() {
    const g = ++roleGen;
    let next = null;
    try { next = await getRole(); } catch (e) { next = null; }
    if (g !== roleGen) return isStaffRole(role);
    role = next;
    const st = isStaffRole(role);
    signed = st;
    showTab(st);
    if (st) startPoll(); else stopPoll();
    const mods = q('#stModsTab'), log = q('#stLogTab');
    if (mods) mods.classList.toggle('hidden', role !== 'admin');
    const ros = q('#stRosterTab'); if (ros) ros.classList.toggle('hidden', role !== 'admin');
    if (role === 'admin' && !picked) view = 'roster';
    if (role !== 'admin') { roster = null; if (view === 'roster') view = 'reports'; }
    if (log) log.classList.toggle('hidden', role !== 'admin');
    if (q('#stTitle')) q('#stTitle').textContent = role === 'admin' ? 'Admin' : 'Moderator';
    if (q('#stBlurb')) q('#stBlurb').textContent = role === 'admin'
      ? 'Promote moderators, handle reports, and review the audit log. Every action is checked on the server.'
      : 'Handle reports, mute, kick, ban, and remove chat or clan banners. Every action is checked on the server.';
    if (view === 'mods' || view === 'log' || view === 'roster') { if (role !== 'admin') view = 'reports'; }
    if (q('#wStaff') && !q('#wStaff').classList.contains('hidden') && st) render();
    return st;
  }

  // ---- AQG-126 live report badge + new-report banner (admin & moderators only) ----
  ensureCheckCss();
  const SEEN_KEY = 'atq.staff.seenReport';
  let pollIv = null, lastCount = null, staffOffFn = null, pollBusy = false;
  const seenId = () => { try { return localStorage.getItem(SEEN_KEY) || ''; } catch (e) { return ''; } };
  function markSeen(rows) { const top = rows && rows[0]; if (top && top.id) try { localStorage.setItem(SEEN_KEY, top.id); } catch (e) { /* ls */ } hideAlert(); }
  function setBadge(node, n) {
    if (!node) return;
    let i = node.querySelector('.stbadge');
    if (!n) { if (i) i.remove(); return; }
    if (!i) { i = document.createElement('i'); i.className = 'stbadge'; node.append(i); }
    i.textContent = n > 99 ? '99+' : String(n);
  }
  function hideAlert() { const a = document.getElementById('stAlert'); if (a) a.remove(); }
  function showAlert(c) {
    hideAlert();
    const a = document.createElement('div'); a.id = 'stAlert'; a.setAttribute('role', 'status');
    a.innerHTML = `<span class="stalic">${c.latest_automod ? '🛡️' : '🚩'}</span><span class="staltx"><b>${c.latest_automod ? 'Auto-Mod flag' : 'New player report'}</b> ${esc(c.latest_name || 'A player')} · ${c.open | 0} open</span><button type="button" class="stalgo">Review</button><button type="button" class="stalx" aria-label="Dismiss">✕</button>`;
    document.body.append(a);
    a.querySelector('.stalx').onclick = () => { try { localStorage.setItem(SEEN_KEY, c.latest_id || ''); } catch (e) { /* ls */ } hideAlert(); };
    a.querySelector('.stalgo').onclick = () => {
      hideAlert();
      const tab = q('#wStaffTab'); const vis = root.offsetParent !== null || getComputedStyle(root).display !== 'none';
      if (tab && vis) { tab.click(); setView('reports'); } else flash('Open Online → Staff → Reports to review.');
    };
    clearTimeout(showAlert.tm); showAlert.tm = setTimeout(hideAlert, 12000);
  }
  async function pollReports() {
    if (!isStaffRole(role) || pollBusy) return;
    pollBusy = true;
    try {
      const c = await reportCount();
      if (!c || !isStaffRole(role)) return;
      const n = c.open | 0;
      setBadge(q('#wStaffTab'), n);
      setBadge(q('#stViews button[data-v="reports"]'), n);
      if (n && c.latest_id && c.latest_id !== seenId() && !(view === 'reports' && q('#wStaff') && !q('#wStaff').classList.contains('hidden'))) showAlert(c);
      if (lastCount != null && n !== lastCount && view === 'reports' && q('#wStaff') && !q('#wStaff').classList.contains('hidden')) render();
      lastCount = n;
    } finally { pollBusy = false; }
  }
  function startPoll() {
    if (pollIv) return;
    pollReports();
    pollIv = setInterval(() => { if (!document.hidden) pollReports(); }, 20000);
    if (!staffOffFn) listenStaff(m => { if (m && (m.t === 'report' || m.t === 'kick')) setTimeout(pollReports, 600); }).then(off => { staffOffFn = off; }).catch(() => {});
  }
  function stopPoll() {
    if (pollIv) clearInterval(pollIv); pollIv = null; lastCount = null;
    setBadge(q('#wStaffTab'), 0); setBadge(q('#stViews button[data-v="reports"]'), 0); hideAlert();
  }

  function setView(v) {
    picked = true;
    if (v === 'mods' || v === 'log' || v === 'roster') { if (role !== 'admin') v = 'reports'; }
    view = v;
    q('#stViews') && q('#stViews').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.v === view));
    render();
  }
  q('#stViews') && q('#stViews').querySelectorAll('button').forEach(b => { b.onclick = () => setView(b.dataset.v); });

  function playerRow(p, extra = '') {
    const flags = [p.role && p.role !== 'player' ? roleChip(p.role) : '', p.banned ? roleChip('banned') : '', p.muted ? roleChip('muted') : ''].join('');
    return `<div class="strow" data-id="${esc(p.user_id)}">
      <div class="stnm"><b>${esc(p.name || 'Survivor')}</b>${checkHTML(p.role)}${flags}</div>
      <div class="stacts">${extra}</div>
    </div>`;
  }

  async function run(fn, okMsg) {
    try { const d = await fn(); if (okMsg) flash(okMsg); return d; }
    catch (e) { flash(friendlyModError(e)); return null; }
  }

  function punishButtons(p) {
    if (p.role === 'admin') return '<span class="small">Admin</span>';
    const mute = MUTE_OPTS.map(([l, m]) => `<button type="button" data-act="mute" data-mins="${m}" data-id="${esc(p.user_id)}">Mute ${l}</button>`).join('');
    const ban = BAN_OPTS.map(([l, m]) => `<button type="button" data-act="ban" data-mins="${m}" data-id="${esc(p.user_id)}">Ban ${l}</button>`).join('');
    return `${p.muted ? `<button type="button" data-act="unmute" data-id="${esc(p.user_id)}">Unmute</button>` : mute}
      <button type="button" data-act="kick" data-id="${esc(p.user_id)}">Kick</button>
      ${p.banned ? `<button type="button" data-act="unban" data-id="${esc(p.user_id)}">Unban</button>` : ban}
      <button type="button" data-act="rname" data-id="${esc(p.user_id)}">Reset name</button>${modButton(p.user_id, p.role)}`;
  }
  // AQG-126: one-tap Make Mod / Remove Mod, rendered for the admin only (the server also refuses everyone else).
  function modButton(uid, r) {
    if (role !== 'admin' || !uid || r === 'admin') return '';
    return r === 'moderator'
      ? `<button type="button" class="stmodbtn on" data-act="demote" data-id="${esc(uid)}">Remove Mod</button>`
      : `<button type="button" class="stmodbtn" data-act="promote" data-id="${esc(uid)}">Make Mod</button>`;
  }

  async function renderReports() {
    const main = q('#stMain'); main.innerHTML = '<p class="small">Loading reports…</p>';
    const rows = (preview() && preview().reports && preview().reports.filter(r => (r.status || 'open') === 'open')) || await run(() => listReports('open')) || [];
    markSeen(rows);
    if (!rows.length) { main.innerHTML = '<p class="small">No open reports. Auto-Mod flags and player reports show up here.</p>'; return; }
    main.innerHTML = rows.map(r => {
      const auto = !!(r.automod || r.source === 'automod');
      const tr = r.target_role || 'player';
      const canPunish = r.target_user && tr !== 'admin' && !(tr === 'moderator' && role !== 'admin');
      const kind = auto ? `<span class="stchip stauto">Auto-Mod</span>${r.severity === 'severe' ? '<span class="stchip stsev">Severe</span>' : '<span class="stchip stwarn">Strike</span>'}` : '<span class="stchip stprep">Player report</span>';
      const kicked = auto ? (r.auto_kicked ? '<span class="stchip stkicked">Auto-kicked</span>' : '<span class="stchip stnotk">Warned · not kicked</span>') : '';
      const clan = r.clan ? `<div class="small">Clan [${esc(r.clan.tag || '')}] ${esc(r.clan.name || '')}${r.clan.banner_hidden ? ' · hidden' : ''}</div>` : '';
      const said = auto ? r.flagged_text : (r.chat && r.chat.text);
      const quote = said ? `<div class="stquote${auto ? ' blocked' : ''}"><b>${esc(auto ? (r.target_name || 'Player') : r.chat.name)}${checkHTML(tr)}:</b> “${esc(said)}”${auto ? ' <i>(blocked, never sent)</i>' : (r.chat && r.chat.deleted ? ' <i>(removed)</i>' : '')}</div>` : '';
      const acts = [];
      if (canPunish) {
        acts.push(`<button type="button" class="stk" data-act="kick" data-id="${esc(r.target_user)}">Kick</button>`);
        acts.push(r.target_muted ? `<button type="button" data-act="unmute" data-id="${esc(r.target_user)}">Unmute</button>` : `<button type="button" class="stm" data-act="mute" data-mins="60" data-id="${esc(r.target_user)}">Mute 1h</button>`);
        acts.push(r.target_banned ? `<button type="button" data-act="unban" data-id="${esc(r.target_user)}">Unban</button>` : `<button type="button" class="stb" data-act="ban" data-mins="1440" data-id="${esc(r.target_user)}">Ban 24h</button>`);
      }
      if (r.type === 'chat' && r.target_chat && !(r.chat && r.chat.deleted)) acts.push(`<button type="button" data-act="dchat" data-id="${esc(r.target_chat)}">Delete Chat</button>`);
      else if (auto) acts.push('<button type="button" disabled title="Auto-Mod already blocked it">Chat blocked</button>');
      if (r.target_user && !auto && canPunish) acts.push(`<button type="button" data-act="rname" data-id="${esc(r.target_user)}">Reset name</button>`);
      if (r.target_clan) {
        acts.push(`<button type="button" data-act="rbanner" data-id="${esc(r.target_clan)}">Reset banner</button>`);
        if (r.type === 'clan_name' || r.type === 'banner') acts.push(`<button type="button" data-act="rclan" data-id="${esc(r.target_clan)}">Reset name</button>`);
      }
      acts.push(`<button type="button" class="str" data-act="resolve" data-id="${esc(r.id)}" data-src="${esc(r.source || 'reports')}">Resolve</button>`);
      acts.push(`<button type="button" data-act="dismiss" data-id="${esc(r.id)}">Dismiss</button>`);
      const who = esc(r.target_name || (r.type || '').replace('_', ' '));
      const when = r.at ? new Date(r.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
      return `<div class="strep${auto ? ' auto' : ''}">
        <div class="stnm">${kind}${kicked}<b>${who}</b>${checkHTML(tr)}<span class="small">${auto ? 'flagged by Auto-Mod' : 'from ' + esc(r.reporter || 'Player')}${r.room ? ' · ' + esc(r.room) : ''}${when ? ' · ' + esc(when) : ''}</span></div>
        <div class="small">${esc(auto ? (r.reason || '') + (r.detail ? ' · ' + r.detail : '') : [(r.type || '').replace('_', ' '), r.reason, r.detail].filter(Boolean).join(' · '))}</div>
        ${quote}${clan}
        <div class="stacts">${acts.join('')}</div>
      </div>`;
    }).join('');
    bindActs(main);
  }

  async function renderPlayers() {
    const main = q('#stMain');
    main.innerHTML = `<form class="stsearch" id="stSearch"><input maxlength="24" placeholder="Search player by name" autocomplete="off"><button class="primary" type="submit">Search</button></form><div id="stResults" class="stlist"><p class="small">Type a name to find a player.</p></div>`;
    const form = q('#stSearch'), box = q('#stResults');
    form.onsubmit = async ev => {
      ev.preventDefault();
      const qv = form.querySelector('input').value.trim();
      if (qv.length < 1) return;
      box.innerHTML = '<p class="small">Searching…</p>';
      const rows = (preview() && preview().players) || await run(() => searchPlayers(qv)) || [];
      if (!rows.length) { box.innerHTML = '<p class="small">No players by that name.</p>'; return; }
      box.innerHTML = rows.map(p => playerRow(p, punishButtons(p))).join('');
      bindActs(box);
    };
  }

  async function renderMods() {
    const main = q('#stMain');
    if (role !== 'admin') { main.innerHTML = '<p class="small">Only the admin can promote moderators.</p>'; return; }
    main.innerHTML = `<form class="stsearch" id="stModSearch"><input maxlength="24" placeholder="Search a player to promote" autocomplete="off"><button class="primary" type="submit">Search</button></form>
      <div id="stModFind" class="stlist"></div>
      <h4 class="stsub">Current staff</h4>
      <div id="stStaff" class="stlist"><p class="small">Loading…</p></div>`;
    const staff = (preview() && preview().staff) || await run(() => listStaff()) || [];
    q('#stStaff').innerHTML = staff.length
      ? staff.map(p => playerRow(p, p.role === 'admin' ? '<span class="small">You · cannot be demoted</span>' : `<button type="button" class="stmodbtn on" data-act="demote" data-id="${esc(p.user_id)}">Remove Mod</button>`)).join('')
      : '<p class="small">No staff listed.</p>';
    bindActs(q('#stStaff'));
    q('#stModSearch').onsubmit = async ev => {
      ev.preventDefault();
      const qv = ev.target.querySelector('input').value.trim();
      const box = q('#stModFind');
      if (qv.length < 1) return;
      box.innerHTML = '<p class="small">Searching…</p>';
      const rows = await run(() => searchPlayers(qv)) || [];
      box.innerHTML = rows.length
        ? rows.map(p => playerRow(p, p.role === 'admin' ? '<span class="small">Admin</span>' : p.role === 'moderator'
          ? `<button type="button" class="stmodbtn on" data-act="demote" data-id="${esc(p.user_id)}">Remove Mod</button>`
          : `<button type="button" class="stmodbtn" data-act="promote" data-id="${esc(p.user_id)}">Make Moderator</button>`)).join('')
        : '<p class="small">No players by that name.</p>';
      bindActs(box);
    };
  }

  // ---- AQG-119 Players & Testers (admin only; the server refuses everyone else) ----
  const PLAT = { android: 'Android', ios: 'iPhone', web: 'Web' };
  const CHAN = { debug: 'test APK', release: 'Play release', dev: 'dev build' };
  const hue = n => [...String(n || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) * 47 % 360;
  function ago(t) {
    if (!t) return 'not recorded';
    const s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + 'm ago';
    if (s < 86400) return Math.round(s / 3600) + 'h ago';
    if (s < 86400 * 14) return Math.round(s / 86400) + 'd ago';
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  const day = t => t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : 'unknown';
  const recent = r => r.last_seen && Date.now() - new Date(r.last_seen).getTime() < 86400e3;
  function rosterRow(r) {
    const name = r.name || 'Survivor';
    const chips = [
      r.role === 'admin' ? '<span class="stchip stadmin">Admin</span>' : r.role === 'moderator' ? '<span class="stchip stmod">Mod</span>' : '',
      r.is_tester ? `<span class="stchip sttest">Tester</span>` : '',
      r.first_seen && Date.now() - new Date(r.first_seen).getTime() < 3 * 86400e3 ? '<span class="stchip stnew">New</span>' : '',
    ].join('');
    const plats = (r.platforms && r.platforms.length ? r.platforms : (r.platform ? [r.platform] : [])).map(p => PLAT[p] || p);
    const where = [plats.join(' + ') || (r.kind === 'google' ? 'Signed in before check-ins' : 'Older version'), r.app_version ? 'v' + r.app_version : '', CHAN[r.channel] || ''].filter(Boolean).join(' · ');
    const who = [r.kind === 'google' ? 'Google account' : 'Guest', r.devices > 1 ? r.devices + ' devices' : '', r.sessions ? r.sessions + (r.sessions === 1 ? ' session' : ' sessions') : ''].filter(Boolean).join(' · ');
    const why = r.is_tester ? (r.tester_flag === true ? 'marked by you' : 'auto: test build') : (r.tester_flag === false && r.auto_tester ? 'unmarked by you' : '');
    return `<div class="rsrow${r.is_tester ? ' istest' : ''}" data-id="${esc(r.id)}">
      <span class="rsav" style="background:hsl(${hue(name)} 35% 32%)">${esc((name.trim()[0] || '?').toUpperCase())}</span>
      <div class="rsmeta">
        <div class="rsnm"><b>${esc(name)}</b>${checkHTML(r.role)}${chips}</div>
        <div class="rssub">${esc(where)}</div>
        <div class="rswhen">Joined ${esc(day(r.first_seen))} · Active ${esc(ago(r.last_seen))}${who ? ' · ' + esc(who) : ''}</div>
      </div>
      <div class="rsact">${modButton(r.user_id || (r.kind === 'google' ? r.id : null), r.role)}<button type="button" class="rstog${r.is_tester ? ' on' : ''}" data-tog="${esc(r.id)}" aria-pressed="${r.is_tester ? 'true' : 'false'}">${r.is_tester ? '✓ Tester' : '+ Tester'}</button>${why ? `<span class="rswhy">${esc(why)}</span>` : ''}</div>
    </div>`;
  }
  function rosterList() {
    const rows = (roster && roster.rows) || [];
    const t = rTerm.toLowerCase();
    return rows.filter(r => rFilter === 'testers' ? r.is_tester : rFilter === 'regular' ? !r.is_tester : rFilter === 'recent' ? recent(r) : true)
      .filter(r => !t || String(r.name || '').toLowerCase().includes(t) || String(r.id || '').toLowerCase().includes(t) || String(r.user_id || '').toLowerCase().includes(t) || String(r.app_version || '').includes(t));
  }
  function paintRoster() {
    const main = q('#stMain'); if (!main || view !== 'roster') return;
    const rows = (roster && roster.rows) || [], sm = (roster && roster.summary) || {};
    const testers = rows.filter(r => r.is_tester).length;
    const n = { all: rows.length, testers, regular: rows.length - testers, recent: rows.filter(recent).length };
    const st = (v, l, cls = '') => `<div class="rsstat${cls}"><b>${esc(String(v == null ? 0 : v))}</b><span>${esc(l)}</span></div>`;
    const pill = (k, l) => `<button type="button" data-rf="${k}" class="${rFilter === k ? 'sel' : ''}">${l} <i>${n[k]}</i></button>`;
    const list = rosterList();
    const box = main.querySelector('#rsList');
    if (box && main.querySelector('#rsTools')) {
      main.querySelector('#rsStats').innerHTML = st(rows.length, 'Total users') + st(testers, 'Testers', ' t') + st(sm.active24 ?? n.recent, 'Active 24h') + st(sm.active7, 'Active 7d');
      main.querySelector('#rsPills').innerHTML = pill('all', 'All') + pill('testers', 'Testers') + pill('regular', 'Regular') + pill('recent', 'Recent');
    } else {
      main.innerHTML = `<div class="rsstats" id="rsStats">${st(rows.length, 'Total users') + st(testers, 'Testers', ' t') + st(sm.active24 ?? n.recent, 'Active 24h') + st(sm.active7, 'Active 7d')}</div>
        <div class="rstools" id="rsTools">
          <div class="rspills" id="rsPills" role="tablist">${pill('all', 'All') + pill('testers', 'Testers') + pill('regular', 'Regular') + pill('recent', 'Recent')}</div>
          <input id="rsSearch" type="search" maxlength="40" placeholder="Search name or ID" autocomplete="off" value="${esc(rTerm)}">
          <button type="button" id="rsRefresh" aria-label="Refresh list">↻ Refresh</button>
        </div>
        <div id="rsList" class="rslist"></div>
        <p class="small rsfoot" id="rsFoot"></p>`;
      const si = main.querySelector('#rsSearch');
      si.oninput = () => { rTerm = si.value.trim(); paintRoster(); };
      main.querySelector('#rsRefresh').onclick = () => loadRoster(true);
      main.querySelector('#rsPills').onclick = ev => { const b = ev.target.closest('button[data-rf]'); if (!b) return; rFilter = b.dataset.rf; paintRoster(); };
      main.querySelector('#rsList').onclick = async ev => {
        const mb = ev.target.closest('button[data-act="promote"],button[data-act="demote"]');
        if (mb && !mb.disabled) {
          const uid = mb.dataset.id, up = mb.dataset.act === 'promote';
          const rr = ((roster && roster.rows) || []).filter(x => (x.user_id || (x.kind === 'google' ? x.id : null)) === uid);
          mb.disabled = true;
          const res = await run(() => setRole(uid, up ? 'moderator' : 'player'), up ? `${(rr[0] && rr[0].name) || 'Player'} is now a moderator.` : `${(rr[0] && rr[0].name) || 'Player'} is no longer a moderator.`);
          if (res) rr.forEach(x => { x.role = up ? 'moderator' : 'player'; });
          paintRoster(); return;
        }
        const b = ev.target.closest('button[data-tog]'); if (!b || b.disabled) return;
        const r = ((roster && roster.rows) || []).find(x => x.id === b.dataset.tog); if (!r) return;
        b.disabled = true;
        const res = await run(() => setTester(r.id, !r.is_tester), r.is_tester ? `${r.name || 'Player'} is no longer a tester.` : `${r.name || 'Player'} is now a tester.`);
        if (res) { r.is_tester = !!res.is_tester; r.tester_flag = res.tester_flag; }
        paintRoster();
      };
    }
    const lb = main.querySelector('#rsList');
    const emptyMsg = { testers: 'No testers yet. Tap “+ Tester” on anyone to add them.', regular: 'Everyone here is a tester.', recent: 'Nobody opened the game in the last 24 hours.' };
    lb.innerHTML = list.length ? list.map(rosterRow).join('') : `<p class="small rsempty">${rTerm ? 'No one matches that search.' : emptyMsg[rFilter] || 'No players yet.'}</p>`;
    main.querySelector('#rsFoot').textContent = rows.length
      ? `Android ${sm.android | 0} · iPhone ${sm.ios | 0} · Web ${sm.web | 0} · Google accounts ${sm.signed_in | 0}${roster.at ? ' · updated ' + new Date(roster.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}`
      : '';
  }
  async function loadRoster(force) {
    const main = q('#stMain'); if (!main) return;
    if (!roster || force) {
      if (!roster) main.innerHTML = '<p class="small">Loading players…</p>';
      const rb = main.querySelector('#rsRefresh'); if (rb) { rb.disabled = true; rb.textContent = '↻ Loading…'; }
      const d = await run(() => adminRoster());
      if (view !== 'roster') return;
      if (d) roster = d; else if (!roster) { main.innerHTML = '<p class="small">Could not load the player list. <button type="button" id="rsRetry">Retry</button></p>'; const r = q('#rsRetry'); if (r) r.onclick = () => loadRoster(true); return; }
      const rb2 = main.querySelector('#rsRefresh'); if (rb2) { rb2.disabled = false; rb2.textContent = '↻ Refresh'; }
    }
    paintRoster();
  }
  async function renderRoster() {
    const main = q('#stMain');
    if (role !== 'admin') { main.innerHTML = '<p class="small">Only the admin can see the player list.</p>'; return; }
    main.innerHTML = '';
    return loadRoster(!roster);
  }

  async function renderLog() {
    const main = q('#stMain');
    if (role !== 'admin') { main.innerHTML = '<p class="small">Only the admin can view the audit log.</p>'; return; }
    main.innerHTML = '<p class="small">Loading log…</p>';
    const rows = (preview() && preview().audit) || await run(() => auditLog()) || [];
    if (!rows.length) { main.innerHTML = '<p class="small">No staff actions yet.</p>'; return; }
    main.innerHTML = `<div class="stlist">${rows.map(a => `<div class="stlog"><b>${esc(a.action)}</b> · ${esc(a.actor || 'Staff')}
      <span class="small">${esc(a.target_name || a.target_type || '')} · ${esc(a.at ? new Date(a.at).toLocaleString() : '')}</span></div>`).join('')}</div>`;
  }

  function bindActs(node) {
    if (!node) return;
    node.querySelectorAll('button[data-act]').forEach(b => {
      b.onclick = async () => {
        const act = b.dataset.act, id = b.dataset.id, mins = +b.dataset.mins;
        b.disabled = true;
        let ok = null;
        if (act === 'mute') ok = await run(() => mutePlayer(id, mins), 'Muted.');
        else if (act === 'unmute') ok = await run(() => unmutePlayer(id), 'Unmuted.');
        else if (act === 'ban') ok = await run(() => banPlayer(id, mins), mins === 0 ? 'Permanently banned.' : 'Banned.');
        else if (act === 'unban') ok = await run(() => unbanPlayer(id), 'Ban lifted.');
        else if (act === 'kick') { ok = await run(() => kickPlayer(id, null, ''), 'Kicked.'); if (ok) emitStaff({ t: 'kick', user: id }); }
        else if (act === 'rname') ok = await run(() => resetName(id), 'Name reset to Survivor.');
        else if (act === 'rbanner') ok = await run(() => resetClanBanner(id), 'Banner reset.');
        else if (act === 'rclan') ok = await run(() => resetClanName(id), 'Clan name reset.');
        else if (act === 'dchat') { ok = await run(() => deleteChat(id), 'Message removed.'); if (ok) emitStaff({ t: 'chatdel', id }); }
        else if (act === 'resolve') ok = await run(() => resolveReport(id, 'resolved'), 'Report closed.');
        else if (act === 'dismiss') ok = await run(() => resolveReport(id, 'dismissed'), 'Report dismissed.');
        else if (act === 'promote') ok = await run(() => setRole(id, 'moderator'), 'Promoted to moderator.');
        else if (act === 'demote') ok = await run(() => setRole(id, 'player'), 'Moderator removed.');
        b.disabled = false;
        if (ok && (act === 'promote' || act === 'demote') && roster) (roster.rows || []).forEach(x => { if ((x.user_id || (x.kind === 'google' ? x.id : null)) === id) x.role = act === 'promote' ? 'moderator' : 'player'; });
        if (ok) { render(); pollReports(); }
      };
    });
  }

  function render() {
    const main = q('#stMain'); if (!main) return;
    if (!isStaffRole(role)) { main.innerHTML = '<p class="small">Staff only.</p>'; showTab(false); return; }
    q('#stViews') && q('#stViews').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.v === view));
    if (view === 'roster') return renderRoster();
    if (view === 'players') return renderPlayers();
    if (view === 'mods') return renderMods();
    if (view === 'log') return renderLog();
    return renderReports();
  }

  const api = {
    show() { refreshRole().then(on => { if (on) { const body = q('#wStaff'); if (body && !body.classList.contains('hidden')) render(); } }); },
    refresh: refreshRole,
    isStaff: () => isStaffRole(role),
    role: () => role,
    pollReports,
  };
  const stopAuth = onAuthChange((event) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' || event === 'SIGNED_OUT') refreshRole();
  });
  api._stop = stopAuth;
  // If the first lookup runs before a restored session is ready, try again shortly so the tab appears without a reopen.
  refreshRole().then(on => { if (!on) setTimeout(() => refreshRole().then(on2 => { if (!on2) setTimeout(() => refreshRole(), 800); }), 400); });
  return api;
}
