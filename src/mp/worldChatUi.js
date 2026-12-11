// AQG-147 Call of Duty-style World Chat + Quick Team drawer (Keem t1151u/t1152u).
// Collapsed: a dark-glass "World Chat" card in the bottom-left corner of the main title screen (left of the 3 characters,
// above the version line, clear of the Messages pill and the right-hand menu). Tap -> the full drawer:
//   left  = WORLD · FRIENDS · CLAN chat (avatar, name + [CLAN] + Lv rank badge, bubble, time; "Enter here" + SEND)
//   right = QUICK TEAM: live open games from the World Lobby presence list (JOIN), TEAM UP (create) and QUICK JOIN.
// Data: ./worldChat.js (Realtime broadcast + Auto-Mod), ./world.js (lobby presence + the normal join flow),
// ./dm.js + ./friends.js (friend chat = private messages), clans via list_social_friends. Never touches #touch or the title menu.
import * as WC from './worldChat.js';
import { onlineAllowed, googleAllowed } from '../ui/gate.js';
import { badgeHTML } from '../ui/rankCore.js';
import { myLevel } from '../ui/ranks.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hue = n => [...String(n || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) * 47 % 360;
const avHTML = (name, url, cls = 'wcAvI') => url ? `<img class="${cls}" src="${esc(url)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : `<span class="${cls} wcIni" style="background:hsl(${hue(name)} 38% 30%)">${esc((String(name || '?').trim()[0] || '?').toUpperCase())}</span>`;
const ago = at => { const t = typeof at === 'number' ? at : new Date(at).getTime(); if (!t) return ''; const d = Date.now() - t; if (d < 45e3) return 'now'; if (d < 3600e3) return Math.max(1, Math.floor(d / 60e3)) + 'm'; if (d < 86400e3) return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }); };
const tagH = t => t ? `<span class="wcTag">[${esc(t)}]</span>` : '';
const world = () => import('./world.js');
const isLocal = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

const CSS = `
#title .wcBar{position:absolute;z-index:3;left:12px;bottom:30px;width:240px;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;padding:8px 30px 8px 10px;border-radius:14px;text-align:left;cursor:pointer;
 color:#eafff0;background:linear-gradient(180deg,rgba(14,24,20,.78),rgba(6,12,9,.86));border:1px solid rgba(127,212,154,.55);box-shadow:0 0 16px rgba(127,212,154,.22),0 6px 18px rgba(0,0,0,.45);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);font:500 12px/1.25 system-ui,sans-serif;-webkit-user-select:none;user-select:none;transition:transform .15s,opacity .2s}
#title .wcBar:active{transform:scale(.97)}#title .wcBar.hide{opacity:0;pointer-events:none}
#title .wcBar .wcBH{display:flex;align-items:center;gap:6px;min-width:0}
#title .wcBar .wcBH b{font:800 12px/1 system-ui,sans-serif;letter-spacing:.12em;color:#c8efd4;white-space:nowrap}
#title .wcBar .wcBIco{font-size:14px;line-height:1}
#title .wcLive{display:inline-flex;align-items:center;gap:4px;font:800 9.5px/1 system-ui,sans-serif;letter-spacing:.1em;color:#7fd49a;padding:2px 6px;border-radius:999px;background:rgba(127,212,154,.12);border:1px solid rgba(127,212,154,.35)}
#title .wcLive i{width:6px;height:6px;border-radius:50%;background:#45e07a;box-shadow:0 0 6px #45e07a;animation:wcPulse 1.6s infinite}
#title .wcLive.off{color:#c9a7a7;background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.18)}#title .wcLive.off i{background:#9a6b6b;box-shadow:none;animation:none}
@keyframes wcPulse{50%{opacity:.35}}
#title .wcBar .wcUn{margin-left:auto;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#ffd34a;color:#2a1d00;font:900 11px/18px system-ui,sans-serif;text-align:center}
#title .wcBar .wcLn{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.92}
#title .wcBar .wcLn b{color:#ffd34a;font-weight:700}#title .wcBar .wcLn.dim{opacity:.6;font-style:italic}
#title .wcBar .wcChev{position:absolute;right:8px;top:50%;transform:translateY(-50%);font:700 24px/1 system-ui,sans-serif;color:#7fd49a}
#title .wcBar.compact{width:auto;max-width:min(240px,62vw);padding:7px 28px 7px 10px}#title .wcBar.compact .wcLn+.wcLn{display:none}

#wcDrawer{position:fixed;inset:0;z-index:44;display:none;align-items:stretch;justify-content:stretch;box-sizing:border-box;background:rgba(2,6,4,.82);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#e6efe8;
 padding:max(6px,env(safe-area-inset-top,0px)) max(8px,env(safe-area-inset-right,0px),var(--atq-safe-right,0px)) max(6px,env(safe-area-inset-bottom,0px)) max(8px,env(safe-area-inset-left,0px),var(--atq-safe-left,0px))}
#wcDrawer.on{display:flex}
#wcDrawer .wcPanel{flex:1;display:flex;gap:8px;min-width:0;min-height:0;max-width:1180px;max-height:780px;margin:auto;width:100%;height:100%;transform-origin:0 100%;animation:wcOpen .24s cubic-bezier(.2,.9,.3,1)}
@keyframes wcOpen{from{transform:scale(.35);opacity:0}to{transform:none;opacity:1}}
#wcDrawer section{display:flex;flex-direction:column;min-width:0;min-height:0;border-radius:14px;overflow:hidden;background:linear-gradient(180deg,#121c18,#080e0b);border:1px solid rgba(127,212,154,.35);box-shadow:0 10px 30px rgba(0,0,0,.6)}
#wcDrawer .wcChat{flex:58 1 0}#wcDrawer .wcTeam{flex:42 1 0}
#wcDrawer button{font-family:inherit;cursor:pointer}
#wcDrawer .wcTabs{display:flex;align-items:stretch;gap:2px;padding:6px 6px 0;background:rgba(0,0,0,.35);border-bottom:1px solid rgba(127,212,154,.25)}
#wcDrawer .wcTabs .wcT{position:relative;flex:0 1 auto;min-width:0;padding:8px 14px 9px;border:0;border-radius:10px 10px 0 0;background:transparent;color:#9fb5a7;font:800 13px/1 system-ui,sans-serif;letter-spacing:.12em;white-space:nowrap}
#wcDrawer .wcTabs .wcT.on{color:#1b1200;background:linear-gradient(180deg,#ffe27a,#e7b52c);box-shadow:inset 0 -2px 0 #9a6f08}
#wcDrawer .wcTabs .wcT .wcDot{position:absolute;top:4px;right:4px;width:7px;height:7px;border-radius:50%;background:#ff5a4f;box-shadow:0 0 6px #ff5a4f}
#wcDrawer .wcTabs .wcTeamTab{display:none}
#wcDrawer .wcTabs .wcSp{flex:1}
#wcDrawer .wcStat{align-self:center;font:700 11px system-ui,sans-serif;color:#7fd49a;white-space:nowrap;padding:0 6px;overflow:hidden;text-overflow:ellipsis}#wcDrawer .wcStat.off{color:#d9a3a3}
#wcDrawer .wcX{flex:none;align-self:center;min-width:36px;height:32px;margin:0 0 4px 4px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.07);color:#fff;font:700 16px/1 system-ui,sans-serif}
#wcDrawer .wcChat .wcX{display:none}
#wcDrawer .wcSub{padding:5px 12px;font:600 11.5px/1.3 system-ui,sans-serif;color:#b9cbbf;background:rgba(127,212,154,.07);border-bottom:1px solid rgba(255,255,255,.06);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wcDrawer .wcSub:empty{display:none}
#wcDrawer .wcFeed{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:8px 10px;display:flex;flex-direction:column;gap:9px}
#wcDrawer .wcMsg{display:flex;gap:8px;align-items:flex-start}
#wcDrawer .wcAv{flex:none;padding:0;border:0;background:none;border-radius:10px;line-height:0}
#wcDrawer .wcAvI{display:inline-grid;place-items:center;width:38px;height:38px;border-radius:10px;object-fit:cover;border:1.5px solid rgba(255,211,74,.55);box-sizing:border-box;font:800 17px/1 system-ui,sans-serif;color:#fff}
#wcDrawer .wcBody{min-width:0;flex:1;display:flex;flex-direction:column;align-items:flex-start;gap:3px}
#wcDrawer .wcWho{display:flex;align-items:center;gap:4px;min-width:0;max-width:100%;font:700 12.5px/1.2 system-ui,sans-serif}
#wcDrawer .wcName{padding:0;border:0;background:none;color:#ffd34a;font:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}
#wcDrawer .wcTag{color:#7fd49a;font-weight:800;margin-right:2px}
#wcDrawer .wcWho .rkB{margin:0;transform:scale(.92);transform-origin:left center}
#wcDrawer .wcTime{font:600 10.5px system-ui,sans-serif;color:#8ea396;white-space:nowrap}
#wcDrawer .wcBub{position:relative;max-width:100%;box-sizing:border-box;padding:7px 11px;border-radius:4px 12px 12px 12px;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.1);font:500 13.5px/1.35 system-ui,sans-serif;color:#f1f6f2;word-wrap:break-word;overflow-wrap:anywhere}
#wcDrawer .wcMsg.me .wcBub{background:linear-gradient(180deg,rgba(64,140,92,.55),rgba(30,84,52,.55));border-color:rgba(127,212,154,.55)}
#wcDrawer .wcMsg.me .wcName{color:#9ff0bb}
#wcDrawer .wcUnr{min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:#ff5a4f;color:#fff;font:800 10px/16px system-ui,sans-serif;text-align:center}
#wcDrawer .wcSys{align-self:center;max-width:94%;text-align:center;font:600 12px/1.35 system-ui,sans-serif;color:#b9cbbf;padding:6px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px dashed rgba(255,255,255,.14)}
#wcDrawer .wcEmpty{margin:auto;text-align:center;max-width:320px;font:600 13px/1.45 system-ui,sans-serif;color:#c9d8ce;display:flex;flex-direction:column;align-items:center;gap:10px}
#wcDrawer .wcEmpty .big{font-size:30px}
#wcDrawer .wcBtn{min-height:38px;padding:8px 16px;border-radius:10px;border:1px solid #7fd49a;background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));color:#eafff0;font:800 13px/1 system-ui,sans-serif;letter-spacing:.06em}
#wcDrawer .wcBtn.gold{border-color:#fff1b0;background:linear-gradient(180deg,#ffe27a,#e2a91e);color:#2a1a00}
#wcDrawer .wcBtn:disabled{opacity:.5}
#wcDrawer .wcNote{margin:0 10px 6px;padding:6px 10px;border-radius:9px;font:700 12px/1.3 system-ui,sans-serif;background:rgba(255,90,79,.16);border:1px solid rgba(255,90,79,.55);color:#ffd2cc}
#wcDrawer .wcNote.ok{background:rgba(127,212,154,.12);border-color:rgba(127,212,154,.5);color:#d8ffe4}
#wcDrawer .wcNote.hidden{display:none}
#wcDrawer .wcIn{display:flex;gap:6px;padding:7px 8px;background:rgba(0,0,0,.4);border-top:1px solid rgba(127,212,154,.2)}
#wcDrawer .wcIn input{flex:1;min-width:0;height:38px;box-sizing:border-box;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#fff;font:500 14px system-ui,sans-serif;outline:none}
#wcDrawer .wcIn input:focus{border-color:#ffd34a}
#wcDrawer .wcIn input:disabled{opacity:.55}
#wcDrawer .wcIn .wcSend{flex:none;min-width:76px;height:38px;border-radius:10px;border:1px solid #fff1b0;background:linear-gradient(180deg,#ffe27a,#e2a91e);color:#2a1a00;font:900 14px/1 system-ui,sans-serif;letter-spacing:.1em}
#wcDrawer .wcIn .wcSend:disabled{opacity:.5}
#wcDrawer .wcTo{flex:none;align-self:center;max-width:110px;font:700 11px system-ui,sans-serif;color:#ffd34a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wcDrawer .wcChips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 6px;flex:none;scrollbar-width:none}
#wcDrawer .wcChip{flex:none;display:flex;align-items:center;gap:6px;padding:4px 9px 4px 4px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#eaf3ec;font:700 12px/1 system-ui,sans-serif}
#wcDrawer .wcChip .wcAvI{width:26px;height:26px;border-radius:50%;font-size:12px}
#wcDrawer .wcChip.sel{border-color:#ffd34a;background:rgba(255,211,74,.16)}
#wcDrawer .wcChip .on{width:7px;height:7px;border-radius:50%;background:#45e07a;box-shadow:0 0 5px #45e07a}
#wcDrawer .wcChip .wcCJ{padding:3px 7px;border-radius:7px;background:#ffd34a;color:#2a1a00;font:900 10px/1 system-ui,sans-serif}
#wcDrawer .wcTeamHead{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 12px;background:rgba(0,0,0,.35);border-bottom:1px solid rgba(127,212,154,.25);min-height:44px;box-sizing:border-box}
#wcDrawer .wcTeamHead b{font:900 14px/1 system-ui,sans-serif;letter-spacing:.14em;color:#ffd34a}
#wcDrawer .wcTeamHead .wcCnt{flex:1;font:700 11px system-ui,sans-serif;color:#9fb5a7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wcDrawer .wcTeamHead .wcRef{min-width:36px;height:32px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.07);color:#fff;font:700 17px/1 system-ui,sans-serif}
#wcDrawer .wcTeamHead .wcX{margin:0}
#wcDrawer .wcRooms{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:8px;display:flex;flex-direction:column;gap:7px}
#wcDrawer .wcRoom{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;padding:7px 8px;border-radius:12px;background:linear-gradient(90deg,rgba(255,255,255,.08),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.1)}
#wcDrawer .wcRoom .wcAvI{width:40px;height:40px}
#wcDrawer .wcRI{min-width:0;display:flex;flex-direction:column;gap:3px}
#wcDrawer .wcRH{display:flex;align-items:center;gap:4px;min-width:0;font:700 12.5px/1.2 system-ui,sans-serif;color:#fff}
#wcDrawer .wcRH .nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wcDrawer .wcRH .rkB{margin:0;transform:scale(.9);transform-origin:left center}
#wcDrawer .wcRM{font:600 11.5px/1.2 system-ui,sans-serif;color:#b9cbbf;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wcDrawer .wcRM .pc{color:#7fd49a;font-weight:800;margin-right:6px}#wcDrawer .wcRM .pc.full{color:#ff8a80}
#wcDrawer .wcJoin{min-width:64px;height:34px;border-radius:9px;border:1px solid #fff1b0;background:linear-gradient(180deg,#ffe27a,#e2a91e);color:#2a1a00;font:900 13px/1 system-ui,sans-serif;letter-spacing:.08em}
#wcDrawer .wcJoin:disabled{border-color:rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#aaa}
#wcDrawer .wcTeamAct{display:flex;gap:8px;padding:8px;background:rgba(0,0,0,.4);border-top:1px solid rgba(127,212,154,.2)}
#wcDrawer .wcTeamAct button{flex:1;min-height:42px;border-radius:11px;font:900 14px/1 system-ui,sans-serif;letter-spacing:.1em}
#wcDrawer #wcTeamUp{border:1px solid #7fd49a;background:linear-gradient(180deg,rgba(64,140,92,.95),rgba(30,84,52,.95));color:#eafff0}
#wcDrawer #wcQuick{border:1px solid #fff1b0;background:linear-gradient(180deg,#ffe27a,#e2a91e);color:#2a1a00}
/* narrow (portrait phones / small windows): one column, QUICK TEAM becomes a 4th tab */
#wcDrawer.narrow .wcTabs .wcTeamTab{display:block}
#wcDrawer.narrow .wcChat .wcX{display:block}
#wcDrawer.narrow .wcTeam .wcX{display:none}
#wcDrawer.narrow .wcTabs .wcT{padding:8px 9px 9px;font-size:12px;letter-spacing:.06em}
#wcDrawer.narrow .wcStat{display:none}
#wcDrawer.narrow .wcPanel{flex-direction:column}
#wcDrawer.narrow.team .wcChat{flex:0 0 auto}#wcDrawer.narrow.team .wcChat>:not(.wcTabs){display:none}
#wcDrawer.narrow:not(.team) .wcTeam{display:none}
#wcDrawer.narrow.team .wcTeam{flex:1}
@media (max-height:430px){#wcDrawer .wcTabs .wcT{padding:7px 12px 8px;font-size:12px}#wcDrawer .wcFeed{gap:7px;padding:6px 8px}#wcDrawer .wcAvI{width:32px;height:32px;font-size:15px}#wcDrawer .wcBub{padding:5px 10px;font-size:13px}#wcDrawer .wcIn{padding:5px 6px}#wcDrawer .wcIn input,#wcDrawer .wcIn .wcSend{height:34px}#wcDrawer .wcTeamAct{padding:6px}#wcDrawer .wcTeamAct button{min-height:36px;font-size:13px}#wcDrawer .wcRoom{padding:5px 7px}#wcDrawer .wcRoom .wcAvI{width:34px;height:34px}#wcDrawer .wcTeamHead{min-height:38px;padding:4px 6px 4px 10px}#wcDrawer .wcSub{padding:4px 10px}}
`;

// ---------- state ----------
const S = { tab: 'world', open: false, bar: null, root: null, unread: 0, rooms: [], people: 0, roomsState: 'idle', roomsErr: '', unwatch: null, social: null, socialAt: 0, inbox: [], friendRooms: {}, peer: null, status: null, statusAt: 0, titleOn: false, connectT: 0 };
const pv = () => WC.preview();
const clanKey = () => (S.social && S.social.my_clan && S.social.my_clan.id) ? 'clan:' + S.social.my_clan.id : null;

async function currentUser() { try { const DM = await import('./dm.js'); return await DM.currentUser(); } catch (e) { return null; } }
async function social(force) {
  if (!force && S.social && Date.now() - S.socialAt < 30e3) return S.social;
  try { const F = await import('./friends.js'); S.social = await F.listFriends(); } catch (e) { S.social = { signed_in: false, friends: [], my_clan: null, error: e && e.message }; }
  S.socialAt = Date.now(); return S.social;
}
async function myIdentity() {
  const W = await world(); const p = await W.profile().catch(() => ({ name: 'Survivor' })); const u = await currentUser();
  let lv = 0; try { lv = myLevel(); } catch (e) { /* ranks */ }
  const so = S.social || {}; const ctag = (so.my_clan && so.my_clan.tag) || '';
  return { uid: u ? u.id : null, name: p.name || 'Survivor', lv, ctag, av: p.avatar || null, signedIn: !!u };
}
async function myStatusCached() {
  if (S.status && Date.now() - S.statusAt < 120e3) return S.status;
  try { const M = await import('./mod.js'); S.status = await M.myStatus(); } catch (e) { S.status = null; } S.statusAt = Date.now(); return S.status;
}

// ---------- collapsed bar on the title screen ----------
function mountBar() {
  const title = document.getElementById('title'); if (!title) return null;
  let b = document.getElementById('wcBar'); if (b) return b;
  b = document.createElement('button'); b.type = 'button'; b.id = 'wcBar'; b.className = 'wcBar'; b.setAttribute('aria-label', 'World Chat. Tap to open chat and Quick Team');
  b.innerHTML = '<span class="wcBH"><span class="wcBIco" aria-hidden="true">🌐</span><b>WORLD CHAT</b><span class="wcLive off"><i></i><span class="wcLiveT">…</span></span><span class="wcUn" hidden></span></span><span class="wcLines"></span><span class="wcChev" aria-hidden="true">›</span>';
  b.addEventListener('click', () => openDrawer());
  title.append(b); S.bar = b;
  const re = () => placeBar(); addEventListener('resize', re); addEventListener('orientationchange', () => setTimeout(re, 300));
  try { const menu = title.querySelector('.menu.mm'); if (menu && window.ResizeObserver) new ResizeObserver(re).observe(menu); } catch (e) { /* ignore */ }
  renderBar(); placeBar();
  return b;
}
// offset of el inside #title (layout coordinates: unaffected by the Android CSS rotation)
function rel(el, root) { let x = 0, y = 0, e = el; while (e && e !== root) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; }
/** Bottom-left placement that never covers the characters: the title art is a 1920x1080 cover image whose characters stand in x 565..1315 / faces y 225..440. */
export function charBox(W, H) { const s = Math.max(W / 1920, H / 1080), ox = (W - 1920 * s) / 2, oy = (H - 1080 * s) * 0.28; return { left: 565 * s + ox, right: 1315 * s + ox, top: 225 * s + oy, faceBottom: 440 * s + oy }; }
function placeBar() {
  const b = S.bar, title = document.getElementById('title'); if (!b || !title) return;
  const W = title.clientWidth, H = title.clientHeight; if (!W || !H) return;
  const menu = title.querySelector('.menu.mm'), foot = document.getElementById('foot'), msg = document.getElementById('btnMessages');
  const m = menu ? rel(menu, title) : { x: W, y: H, w: 0, h: 0 }; const f = foot ? rel(foot, title) : { y: H };
  const left = msg ? Math.max(8, msg.offsetLeft) : 12; const topMin = msg ? msg.offsetTop + msg.offsetHeight + 8 : 60;
  const cb = charBox(W, H);
  const w = Math.min(300, Math.floor(cb.left - 10 - left), Math.floor(m.x - 12 - left));
  b.classList.remove('hide');
  if (w >= 150) { // landscape / desktop: left column beside the characters, just above the version line
    b.classList.remove('compact'); b.style.width = w + 'px'; b.style.left = left + 'px'; b.style.bottom = Math.max(6, Math.round(H - f.y + 4)) + 'px';
  } else { // portrait: the characters fill the width, so a compact card sits under their faces, just above the menu panel
    b.classList.add('compact'); b.style.width = ''; b.style.left = left + 'px'; b.style.bottom = Math.round(H - m.y + 8) + 'px';
  }
  const top = H - parseFloat(b.style.bottom) - b.offsetHeight; if (top < topMin) b.classList.add('hide');
}
function renderBar() {
  const b = S.bar; if (!b) return;
  const st = WC.stateOf('world'); const live = st === 'live';
  const lv = b.querySelector('.wcLive'); lv.classList.toggle('off', !live); lv.querySelector('.wcLiveT').textContent = live ? 'LIVE' : st === 'connecting' ? '…' : 'OFFLINE';
  const un = b.querySelector('.wcUn'); un.hidden = !S.unread; un.textContent = S.unread > 99 ? '99+' : String(S.unread || '');
  const last = WC.messages('world').slice(-2);
  b.querySelector('.wcLines').innerHTML = last.length ? last.reverse().map(m => `<span class="wcLn"><b>${esc(m.me ? 'You' : m.name)}:</b> ${esc(m.t)}</span>`).join('')
    : `<span class="wcLn dim">${live ? 'Say hi to survivors worldwide' : (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'Offline · tap to see Quick Team' : 'Tap to chat & team up'}</span>`;
  b.setAttribute('aria-label', 'World Chat' + (S.unread ? `, ${S.unread} new` : '') + '. Tap to open chat and Quick Team');
}

// ---------- drawer ----------
function build() {
  if (!document.getElementById('wcCss')) document.head.append(Object.assign(document.createElement('style'), { id: 'wcCss', textContent: CSS }));
  const r = document.createElement('div'); r.id = 'wcDrawer'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'World Chat and Quick Team');
  r.innerHTML = `<div class="wcPanel">
    <section class="wcChat">
      <div class="wcTabs" role="tablist"><button type="button" class="wcT on" data-t="world" role="tab">WORLD</button><button type="button" class="wcT" data-t="friends" role="tab">FRIENDS</button><button type="button" class="wcT" data-t="clan" role="tab">CLAN</button><button type="button" class="wcT wcTeamTab" data-t="team" role="tab">QUICK TEAM</button><span class="wcSp"></span><span class="wcStat" id="wcStat"></span><button type="button" class="wcX" aria-label="Close chat">✕</button></div>
      <div class="wcSub" id="wcSub"></div>
      <div class="wcFeed" id="wcFeed" aria-live="polite"></div>
      <div class="wcNote hidden" id="wcNote" role="status"></div>
      <form class="wcIn" id="wcForm" autocomplete="off"><span class="wcTo" id="wcTo" hidden></span><input id="wcText" maxlength="${WC.MAX_LEN}" placeholder="Enter here" enterkeyhint="send" autocomplete="off"><button type="submit" class="wcSend" id="wcSend">SEND</button></form>
    </section>
    <section class="wcTeam">
      <div class="wcTeamHead"><b>QUICK TEAM</b><span class="wcCnt" id="wcCnt"></span><button type="button" class="wcRef" id="wcRef" aria-label="Refresh open games">↻</button><button type="button" class="wcX" aria-label="Close chat">✕</button></div>
      <div class="wcRooms" id="wcRooms"></div>
      <div class="wcTeamAct"><button type="button" id="wcTeamUp">TEAM UP</button><button type="button" id="wcQuick">QUICK JOIN</button></div>
    </section></div>`;
  document.body.append(r); S.root = r;
  const q = s => r.querySelector(s);
  r.querySelectorAll('.wcX').forEach(x => x.onclick = () => closeDrawer());
  r.addEventListener('click', e => { if (e.target === r) closeDrawer(); });
  q('.wcTabs').addEventListener('click', e => { const t = e.target.closest('.wcT'); if (t) setTab(t.dataset.t); });
  q('#wcForm').addEventListener('submit', e => { e.preventDefault(); onSend(); });
  q('#wcFeed').addEventListener('click', onFeedClick);
  q('#wcRef').onclick = () => refreshRooms(true);
  q('#wcRooms').addEventListener('click', e => { const b = e.target.closest('.wcJoin'); if (b && !b.disabled) joinRoom(S.rooms.find(x => x.room === b.dataset.room)); });
  q('#wcTeamUp').onclick = () => teamUp();
  q('#wcQuick').onclick = () => quickJoin();
  const fit = () => { if (!S.root) return; const w = S.root.clientWidth, h = S.root.clientHeight; S.root.classList.toggle('narrow', w < 600 || (h > w && w < 820)); };
  addEventListener('resize', fit); fit();
  return r;
}
export function openDrawer(tab) {
  if (!onlineAllowed()) return;
  if (!S.root) build(); S.root.classList.add('on'); S.open = true;
  S.root.classList.toggle('narrow', S.root.clientWidth < 600 || (S.root.clientHeight > S.root.clientWidth && S.root.clientWidth < 820));
  S.unread = 0; renderBar();
  WC.connect('world').then(() => { renderStatus(); renderBar(); });
  setTab(tab || S.tab || 'world');
  refreshRooms(); social().then(() => { if (S.open) { renderTabDots(); if (S.tab !== 'world') renderTab(); } });
}
export function closeDrawer() {
  if (!S.root) return; S.root.classList.remove('on'); S.open = false;
  if (S.unwatch) { try { S.unwatch(); } catch (e) { /* ignore */ } S.unwatch = null; }
  const ck = clanKey(); if (ck) WC.disconnect(ck);
  if (!S.titleOn) WC.disconnect('world');
  note(''); renderBar();
}
export const drawerOpen = () => S.open;

function setTab(t) {
  S.tab = t; const r = S.root; if (!r) return;
  r.querySelectorAll('.wcT').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  r.classList.toggle('team', t === 'team');
  note(''); renderTab();
}
function renderTabDots() {
  const r = S.root; if (!r) return; const fd = r.querySelector('.wcT[data-t=friends]');
  const un = (S.inbox || []).reduce((a, x) => a + (x.unread || 0), 0); let d = fd.querySelector('.wcDot');
  if (un && !d) { d = document.createElement('span'); d.className = 'wcDot'; fd.append(d); } else if (!un && d) d.remove();
}
function renderStatus() {
  const s = S.root && S.root.querySelector('#wcStat'); if (!s) return;
  if (S.tab === 'clan' && !clanKey()) { s.textContent = ''; return; }
  const st = WC.stateOf(S.tab === 'clan' ? clanKey() : 'world');
  const live = st === 'live'; s.classList.toggle('off', !live && st !== 'connecting');
  s.textContent = S.tab === 'friends' ? '● Private' : live ? ('● Live' + (S.people ? ` · ${S.people} online` : '')) : st === 'connecting' ? '○ Connecting…' : '○ Offline';
}
function note(t, ok) { const n = S.root && S.root.querySelector('#wcNote'); if (!n) return; n.textContent = t || ''; n.classList.toggle('hidden', !t); n.classList.toggle('ok', !!ok); clearTimeout(n._t); if (t) { n._t = setTimeout(() => n.classList.add('hidden'), 5000); const f = S.root.querySelector('#wcFeed'); if (f && S.tab !== 'friends') f.scrollTop = f.scrollHeight; } }
function setInput({ enabled, placeholder, to }) {
  const r = S.root; const i = r.querySelector('#wcText'), s = r.querySelector('#wcSend'), toEl = r.querySelector('#wcTo');
  i.disabled = !enabled; s.disabled = !enabled; i.placeholder = placeholder || 'Enter here';
  toEl.hidden = !to; toEl.textContent = to ? 'To ' + to + ':' : '';
}

function msgHTML(m) {
  return `<div class="wcMsg${m.me ? ' me' : ''}" data-id="${esc(m.id)}"><button type="button" class="wcAv" data-pc="${esc(m.id)}" aria-label="View ${esc(m.name)}'s profile">${avHTML(m.name, m.av)}</button>
    <div class="wcBody"><div class="wcWho">${tagH(m.ctag)}<button type="button" class="wcName" data-pc="${esc(m.id)}">${esc(m.me ? m.name + ' (you)' : m.name)}</button>${m.lv ? badgeHTML(m.lv) : ''}<span class="wcTime" data-at="${m.at}">${ago(m.at)}</span></div><div class="wcBub">${esc(m.t)}</div></div></div>`;
}
const signInHTML = what => `<div class="wcEmpty"><span class="big">🔒</span><span>Sign in with Google to ${esc(what)}.<br><span style="opacity:.75;font-weight:500">You can still read World Chat and join open games.</span></span>${googleAllowed() ? '<button type="button" class="wcBtn gold" data-act="signin">Sign in with Google</button>' : ''}</div>`;

async function renderTab() {
  const r = S.root; if (!r) return; const feed = r.querySelector('#wcFeed'), sub = r.querySelector('#wcSub'); const tab = S.tab;
  renderStatus();
  if (tab === 'team') return;
  if (tab === 'world') {
    sub.textContent = 'Worldwide · be kind · Auto-Mod is on';
    const ms = WC.messages('world');
    feed.innerHTML = ms.length ? ms.map(msgHTML).join('') : `<div class="wcEmpty"><span class="big">🌐</span><span>No messages yet.<br><span style="opacity:.75;font-weight:500">Say hi to survivors around the world!</span></span></div>`;
    feed.scrollTop = feed.scrollHeight;
    const u = await currentUser(); if (S.tab !== tab) return;
    setInput(u ? { enabled: true, placeholder: 'Enter here' } : { enabled: false, placeholder: 'Sign in to chat' });
    if (!u) feed.insertAdjacentHTML('beforeend', `<div class="wcSys">Sign in with Google to send messages. ${googleAllowed() ? '<button type="button" class="wcBtn gold" data-act="signin" style="margin-left:6px;min-height:30px;padding:5px 10px">Sign in</button>' : ''}</div>`); feed.scrollTop = feed.scrollHeight;
    return;
  }
  if (tab === 'friends') {
    sub.textContent = 'Friends · private messages';
    feed.innerHTML = '<div class="wcSys">Loading friends…</div>'; setInput({ enabled: false, placeholder: 'Pick a friend above' });
    const u = await currentUser(); if (S.tab !== tab) return;
    if (!u) { feed.innerHTML = signInHTML('chat with friends'); sub.textContent = ''; return; }
    const so = await social(); let inbox = [];
    try { const DM = await import('./dm.js'); inbox = await DM.inbox(); } catch (e) { inbox = []; }
    try { const FR = await import('./friendRooms.js'); S.friendRooms = await FR.fetchFriendRooms(); } catch (e) { S.friendRooms = {}; }
    if (S.tab !== tab) return; S.inbox = inbox || []; renderTabDots();
    const friends = (so && so.friends) || [];
    const fIds = new Set(friends.map(f => f.id));
    if (!S.peer || !friends.some(f => f.id === S.peer.id)) { const top = S.inbox.find(x => fIds.has(x.user_id)); const f0 = top ? friends.find(f => f.id === top.user_id) : friends[0]; S.peer = f0 ? { id: f0.id, name: f0.name } : null; }
    if (!friends.length && !S.inbox.length) { feed.innerHTML = `<div class="wcEmpty"><span class="big">👥</span><span>No friends yet.<br><span style="opacity:.75;font-weight:500">Add players from the World Lobby or a Player Profile.</span></span><button type="button" class="wcBtn" data-act="friends">Find Friends</button></div>`; setInput({ enabled: false, placeholder: 'Add a friend to chat' }); return; }
    const online = friends.filter(f => f.online).length;
    sub.textContent = `Friends · ${friends.length} friend${friends.length === 1 ? '' : 's'}${online ? ` · ${online} online` : ''} · private messages`;
    const chips = friends.slice().sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0)).map(f => { const fr = S.friendRooms[f.id]; return `<button type="button" class="wcChip${S.peer && S.peer.id === f.id ? ' sel' : ''}" data-peer="${esc(f.id)}">${avHTML(f.name, f.avatar)}${f.online ? '<i class="on"></i>' : ''}${esc(f.name)}${fr ? `<span class="wcCJ" data-fjoin="${esc(f.id)}">JOIN</span>` : ''}</button>`; }).join('');
    const rows = S.inbox.slice().sort((a, b) => (fIds.has(b.user_id) ? 1 : 0) - (fIds.has(a.user_id) ? 1 : 0) || String(b.at).localeCompare(String(a.at))).slice(0, 30).map(x => {
      const f = friends.find(y => y.id === x.user_id) || {};
      return `<div class="wcMsg" data-dm="${esc(x.user_id)}"><button type="button" class="wcAv" data-dm="${esc(x.user_id)}">${avHTML(x.name, x.avatar)}</button><div class="wcBody"><div class="wcWho">${tagH(f.clan_tag)}<button type="button" class="wcName" data-dm="${esc(x.user_id)}">${esc(x.name)}</button>${f.online ? '<span class="wcTime" style="color:#45e07a">● online</span>' : ''}<span class="wcTime">${ago(x.at)}</span>${x.unread ? `<span class="wcUnr">${x.unread}</span>` : ''}</div><div class="wcBub" data-dm="${esc(x.user_id)}">${x.last_mine ? '<b style="opacity:.7">You: </b>' : ''}${esc(x.last_body || '')}</div></div></div>`;
    }).join('');
    feed.innerHTML = (friends.length ? `<div class="wcChips">${chips}</div>` : '') + (rows || '<div class="wcSys">No messages yet. Pick a friend above and say hi!</div>');
    feed.scrollTop = 0;
    setInput(S.peer ? { enabled: true, placeholder: 'Enter here', to: S.peer.name } : { enabled: false, placeholder: 'Pick a friend above' });
    return;
  }
  if (tab === 'clan') {
    sub.textContent = ''; feed.innerHTML = '<div class="wcSys">Loading clan…</div>'; setInput({ enabled: false, placeholder: 'Clan members only' });
    const u = await currentUser(); if (S.tab !== tab) return;
    if (!u) { feed.innerHTML = signInHTML('use Clan Chat'); return; }
    const so = await social(); if (S.tab !== tab) return;
    const c = so && so.my_clan;
    if (!c) { feed.innerHTML = `<div class="wcEmpty"><span class="big">🛡️</span><span>Join or create a clan to use Clan Chat</span><button type="button" class="wcBtn" data-act="clans">Find or Create a Clan</button></div>`; return; }
    sub.innerHTML = `<span class="wcTag">[${esc(c.tag)}]</span> ${esc(c.name)} · Clan Chat${c.members ? ` · ${c.members} members` : ''}`;
    const key = 'clan:' + c.id;
    const draw = () => { const ms = WC.messages(key); feed.innerHTML = ms.length ? ms.map(msgHTML).join('') : `<div class="wcEmpty"><span class="big">🛡️</span><span>Clan Chat is quiet.<br><span style="opacity:.75;font-weight:500">Rally your clan for tonight's horde!</span></span></div>`; feed.scrollTop = feed.scrollHeight; };
    draw(); setInput({ enabled: true, placeholder: 'Enter here' });
    WC.connect(key).then(() => { if (S.tab === 'clan') renderStatus(); });
  }
}

function onFeedClick(e) {
  const a = e.target.closest('[data-act]'); if (a) { doAct(a.dataset.act, a); return; }
  const fj = e.target.closest('[data-fjoin]'); if (fj) { e.stopPropagation(); const id = fj.dataset.fjoin; const fr = S.friendRooms[id]; const f = ((S.social || {}).friends || []).find(x => x.id === id) || {}; if (fr) { const p = pv(); if (p) { (p.joins = p.joins || []).push({ friend: id, room: fr.room }); return; } closeDrawer(); world().then(W => W.joinFriendRoom({ room: fr.room, mission: fr.mission, name: f.name })); } return; }
  const chip = e.target.closest('[data-peer]'); if (chip) { const f = ((S.social || {}).friends || []).find(x => x.id === chip.dataset.peer); if (f) { S.peer = { id: f.id, name: f.name }; S.root.querySelectorAll('.wcChip').forEach(c => c.classList.toggle('sel', c === chip)); setInput({ enabled: true, placeholder: 'Enter here', to: f.name }); S.root.querySelector('#wcText').focus(); } return; }
  const dm = e.target.closest('[data-dm]'); if (dm) { const id = dm.dataset.dm; if (window.__atqMessages) window.__atqMessages.open(id); else import('./dmui.js').then(m => m.openMessages({ with: id })); return; }
  const pc = e.target.closest('[data-pc]'); if (pc) {
    const key = S.tab === 'clan' ? clanKey() : 'world'; const m = key && WC.messages(key).find(x => x.id === pc.dataset.pc); if (!m) return;
    import('./playerCard.js').then(P => P.openPlayerCard(m.me ? { self: true, name: m.name, avatar: m.av } : { uid: m.uid || undefined, name: m.name, avatar: m.av, board: 'all' })).catch(() => {});
  }
}
async function doAct(act, btn) {
  if (act === 'signin') { btn.disabled = true; try { localStorage.setItem('atq.wchat.resume', String(Date.now())); const o = await import('./online.js'); await o.signInGoogle('online'); } catch (e) { btn.disabled = false; note('Google sign-in unavailable: ' + ((e && e.message) || e)); } return; }
  if (act === 'clans' || act === 'friends') { closeDrawer(); const W = await world(); W.openOnline(act === 'clans' ? 'clans' : 'friends'); }
}

async function onSend() {
  const r = S.root; const inp = r.querySelector('#wcText'); const text = inp.value; const tab = S.tab;
  if (!String(text).trim()) return;
  const sev = WC.modCheck(text);
  if (sev) { WC.stats.blockedOut++; note(sev === 'severe' ? 'Auto-Mod blocked that message. Slurs, threats and explicit messages are not allowed.' : 'Auto-Mod blocked that message. Keep chat clean.'); inp.select(); return; }
  const st = await myStatusCached();
  if (st && st.banned) { note('Your account is restricted from online chat right now.'); return; }
  if (st && st.muted) { note('You are muted right now' + (st.mute_reason ? ': ' + st.mute_reason : '.')); return; }
  const send = r.querySelector('#wcSend'); send.disabled = true;
  try {
    if (tab === 'friends') {
      if (!S.peer) { note('Pick a friend above first.'); return; }
      const DM = await import('./dm.js'); await DM.send(S.peer.id, WC.cleanText(text)); inp.value = ''; note('Sent to ' + S.peer.name, true);
      if (S.tab === 'friends') renderTab();
      return;
    }
    const key = tab === 'clan' ? clanKey() : 'world'; if (!key) return;
    const me = await myIdentity(); if (!me.signedIn) { note('Sign in with Google to chat.'); return; }
    await WC.send(key, text, me); inp.value = '';
  } catch (e) { note((e && e.message) || 'Message did not send.'); }
  finally { send.disabled = false; }
}

// ---------- QUICK TEAM ----------
async function refreshRooms(force) {
  const p = pv();
  if (p) { S.rooms = (p.rooms || []).slice(); S.people = p.people || 0; S.roomsState = p.offline ? 'error' : 'live'; S.roomsErr = p.offline ? 'You are offline.' : ''; renderRooms(); renderStatus(); return; }
  if (S.unwatch && !force) { renderRooms(); return; }
  if (S.unwatch) { try { S.unwatch(); } catch (e) { /* ignore */ } S.unwatch = null; }
  S.roomsState = 'loading'; renderRooms();
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline.');
    const W = await world();
    S.unwatch = await W.watchOpenRooms((rooms, people) => { S.rooms = rooms.slice(); S.people = people; S.roomsState = 'live'; if (S.open) { renderRooms(); renderStatus(); } });
    if (!S.open) { S.unwatch(); S.unwatch = null; }
  } catch (e) { S.roomsState = 'error'; S.roomsErr = (e && e.message) || 'Could not reach the lobby.'; renderRooms(); }
}
let RM = null; // world.js helpers once loaded (roomCapacity / roomModeLabel)
function renderRooms() {
  const r = S.root; if (!r) return; const el = r.querySelector('#wcRooms'), cnt = r.querySelector('#wcCnt');
  if (!RM && !pv()) world().then(W => { RM = W; renderRooms(); }).catch(() => {});
  const cap = x => (RM ? RM.roomCapacity(x) : (x.mission ? 4 : 8));
  const mode = x => (x.modeLabel || (RM ? RM.roomModeLabel(x) : (x.mission ? 'Co-op Mission' : 'Quiet Falls · free roam')));
  if (S.roomsState === 'loading') { el.innerHTML = '<div class="wcSys">Finding open games…</div>'; cnt.textContent = ''; return; }
  if (S.roomsState === 'error') { el.innerHTML = `<div class="wcEmpty"><span class="big">📡</span><span>Can't reach the online lobby.<br><span style="opacity:.75;font-weight:500">${esc(S.roomsErr)}</span></span><button type="button" class="wcBtn" id="wcRetry">Retry</button></div>`; cnt.textContent = 'offline'; const b = el.querySelector('#wcRetry'); if (b) b.onclick = () => refreshRooms(true); return; }
  const rooms = S.rooms || []; const open = rooms.filter(x => (x.players || []).length < cap(x)).length;
  cnt.textContent = rooms.length ? `${open} open · ${rooms.length} game${rooms.length === 1 ? '' : 's'}` : '';
  if (!rooms.length) { el.innerHTML = `<div class="wcEmpty"><span class="big">🧟</span><span>No open games right now.<br><span style="opacity:.75;font-weight:500">Tap <b>TEAM UP</b> to start one and others can join you.</span></span></div>`; return; }
  el.innerHTML = rooms.map(x => { const n = (x.players || []).length, mx = cap(x), full = n >= mx; return `<div class="wcRoom" data-room="${esc(x.room)}">${avHTML(x.host, x.avatar)}<div class="wcRI"><div class="wcRH">${tagH(x.ctag)}<span class="nm">${esc(x.host || 'Survivor')}</span>${x.rk ? badgeHTML(x.rk) : ''}</div><div class="wcRM"><span class="pc${full ? ' full' : ''}">👥 ${n}/${mx}</span>${esc(mode(x))}</div><div class="wcRM" style="opacity:.8">${esc(x.title || (x.host || 'Survivor') + "'s game")}</div></div><button type="button" class="wcJoin" data-room="${esc(x.room)}" ${full ? 'disabled' : ''}>${full ? 'FULL' : 'JOIN'}</button></div>`; }).join('');
}
function joinRoom(room) {
  if (!room) return; const p = pv(); if (p) { (p.joins = p.joins || []).push({ room: room.room, via: 'join' }); note('Joining ' + (room.host || 'Survivor') + "'s game…", true); return; }
  closeDrawer(); world().then(W => W.joinOpenRoom(room));
}
async function teamUp() {
  const p = pv(); if (p) { p.teamUp = (p.teamUp || 0) + 1; note('Creating your team room…', true); return; }
  closeDrawer(); const W = await world(); const made = await W.createGameFlow().catch(() => false); if (!made && S.titleOn) openDrawer('world');
}
async function quickJoin() {
  const p = pv(); if (p) { const cap = x => (x.mission ? 4 : 8); const best = (p.rooms || []).filter(x => (x.players || []).length < cap(x))[0]; (p.joins = p.joins || []).push({ room: best ? best.room : 'new', via: 'quick' }); note(best ? 'Quick Join: ' + (best.host || 'Survivor') + "'s game" : 'No open games, starting a new one…', true); return; }
  closeDrawer(); const W = await world(); W.quickJoinFrom(S.rooms);
}

// ---------- boot ----------
function onTitle(on) {
  S.titleOn = on;
  if (S.bar) { if (on) setTimeout(placeBar, 50); }
  clearTimeout(S.connectT);
  if (on) S.connectT = setTimeout(() => { if (S.titleOn) WC.connect('world').then(renderBar); }, pv() ? 100 : 3000);
  else { if (S.open) closeDrawer(); WC.disconnect('world'); }
}
export function bootWorldChat() {
  if (!onlineAllowed() || document.getElementById('wcBar')) return;
  if (!document.getElementById('wcCss')) document.head.append(Object.assign(document.createElement('style'), { id: 'wcCss', textContent: CSS }));
  mountBar();
  WC.onMessage((key, m) => {
    if (key === 'world') { if (!S.open && !m.me) S.unread++; renderBar(); }
    if (S.open && ((key === 'world' && S.tab === 'world') || (key === clanKey() && S.tab === 'clan'))) {
      const feed = S.root.querySelector('#wcFeed'); const near = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
      const empty = feed.querySelector('.wcEmpty'); if (empty) empty.remove();
      feed.insertAdjacentHTML('beforeend', msgHTML(m)); if (near || m.me) feed.scrollTop = feed.scrollHeight;
    }
  });
  WC.onState((key) => { if (key === 'world') renderBar(); if (S.open) renderStatus(); });
  const title = document.getElementById('title');
  const vis = () => !!title && !title.classList.contains('hidden');
  let was = null; const chk = () => { const v = vis(); if (v !== was) { was = v; onTitle(v); } };
  if (title) new MutationObserver(chk).observe(title, { attributes: true, attributeFilter: ['class'] }); chk();
  setInterval(() => { if (S.open) S.root.querySelectorAll('.wcTime[data-at]').forEach(t => { t.textContent = ago(+t.dataset.at); }); }, 30e3);
  addEventListener('online', () => { if (S.titleOn) WC.connect('world').then(renderBar); });
  try { const t = +localStorage.getItem('atq.wchat.resume'); if (t) { localStorage.removeItem('atq.wchat.resume'); if (Date.now() - t < 10 * 60e3) setTimeout(() => { if (S.titleOn) openDrawer('world'); }, 1500); } } catch (e) { /* ignore */ }
}
// localhost-only test hooks (Playwright proofs inject mock lines here; never used in the app)
if (typeof window !== 'undefined' && isLocal()) window.__atqWorldChat = { open: openDrawer, close: closeDrawer, isOpen: drawerOpen, setTab: t => setTab(t), inject: (key, m) => WC.addMessage(key, m), stats: WC.stats, resetThrottle: WC._resetThrottle, placeBar, charBox, refreshRooms: () => refreshRooms(true), messages: WC.messages };
