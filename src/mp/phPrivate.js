// Paint & Prop Hunt private rooms (4-letter codes) + the Prop Hunt menu tabs (PLAY / PRIVATE / LEADERBOARD) + ?ph=CODE invite links.
// A private room is the normal Prop Hunt room id 'w-phpv-<code>' (test previews: 'test-phpv-<code>'), so it still matches
// /^(w-ph|test-ph|w-test-ph)/ and rides the existing realtime channel 'atq-mp-' + room. Private rooms are never listed in the
// public lobby and Quick Match never picks them (world.js checks isPrivPhRoom).
import { renderPhBoard } from './phBoard.js';

export const PH_CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no O / 0 / I / 1
export const PH_INVITE_BASE = 'https://lonekeem.github.io/lonekeem-studios/';
export const cleanPhCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').split('').filter(c => PH_CODE_ABC.includes(c)).join('').slice(0, 4);
export function randomPhCode() { const a = new Uint32Array(4); crypto.getRandomValues(a); let s = ''; for (const v of a) s += PH_CODE_ABC[v % PH_CODE_ABC.length]; return s; }
export const isPrivPhRoom = room => /^(w-|test-|w-test-)phpv-[a-z2-9]{4}$/i.test(String(room || ''));
export const codeOfPhRoom = room => { const m = /phpv-([a-z2-9]{4})$/i.exec(String(room || '')); return m && isPrivPhRoom(room) ? m[1].toUpperCase() : null; };
export const phRoomOfCode = (code, test = false) => (test ? 'test-phpv-' : 'w-phpv-') + cleanPhCode(code).toLowerCase();
export const phInviteUrl = code => PH_INVITE_BASE + '?ph=' + cleanPhCode(code);
const isLocal = () => { try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname); } catch (e) { return false; } };
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };

/** share sheet (phone) or copy to clipboard: the code + an invite link that auto-joins */
export async function sharePhCode(code) {
  const c = cleanPhCode(code), url = phInviteUrl(c), text = 'Join my Paint & Prop Hunt room in After the Quiet! Code: ' + c;
  try { if (isNative()) { const { Share } = await import('@capacitor/share'); await Share.share({ title: 'Paint & Prop Hunt', text, url, dialogTitle: 'Invite friends' }); return 'shared'; } } catch (e) { if (/cancel/i.test(String(e && (e.message || e)))) return 'cancel'; }
  try { if (navigator.share && !window.__atqNoShare) { await navigator.share({ title: 'Paint & Prop Hunt', text, url }); return 'shared'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  const ok = await copyPh(text + ' ' + url); return ok ? 'copied' : 'fail';
}
export async function copyPh(text) {
  try { if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) { await navigator.clipboard.writeText(text); window.__phCopied = text; return true; } } catch (e) { /* fall through */ }
  try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); if (ok) window.__phCopied = text; return ok; } catch (e) { return false; }
}

const CSS = '.phTabs{display:flex;gap:6px;width:100%;margin:2px 0 4px}.phTabs button{flex:1;min-height:42px;border-radius:12px;border:2px solid #fff4;background:#16222e;color:#fff;font:900 12px system-ui;letter-spacing:.5px}.phTabs button.on{background:#e91e63;border-color:#fff}'
  + '.phPane{width:100%;display:flex;flex-direction:column;gap:8px;align-items:center}.phPane[hidden]{display:none!important}'
  + '.phCodeBig{font:900 40px/1 system-ui;letter-spacing:10px;color:#ffd23a;padding:6px 14px;border-radius:12px;background:#061018;border:2px solid #3f7fb0}'
  + '.phCodeIn{width:220px;text-align:center;font:900 30px system-ui;letter-spacing:8px;text-transform:uppercase;padding:8px;border-radius:12px;border:2px solid #3f7fb0;background:#061018;color:#fff}'
  + '.phBtns{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.phBtns button{min-height:48px;min-width:120px;font:800 15px system-ui;border-radius:12px}.phMsg{min-height:16px;font:600 12px system-ui;opacity:.9}.phMsg.warn{color:#f0b07a}';

/**
 * Adds the PLAY / PRIVATE / LEADERBOARD tabs to a Prop Hunt menu container. Everything already in the container stays on the PLAY tab.
 * api: { create(code), join(code) } — world.js passes its joinRoom wrappers.
 */
export function mountPhTabs(box, api = {}) {
  if (!box || box.querySelector('.phTabs')) return null;
  if (!document.getElementById('phpv-css')) { const s = document.createElement('style'); s.id = 'phpv-css'; s.textContent = CSS; document.head.append(s); }
  const head = box.querySelector(':scope > b'); const play = document.createElement('div'); play.className = 'phPane'; play.dataset.p = 'play';
  for (const n of [...box.childNodes]) if (n !== head) play.append(n);
  const tabs = document.createElement('div'); tabs.className = 'phTabs'; tabs.innerHTML = '<button type="button" data-t="play" class="on" id="phTabPlay">PLAY</button><button type="button" data-t="priv" id="phTabPriv">PRIVATE</button><button type="button" data-t="lb" id="phTabLb">LEADERBOARD</button>';
  const priv = document.createElement('div'); priv.className = 'phPane'; priv.dataset.p = 'priv'; priv.hidden = true;
  const lb = document.createElement('div'); lb.className = 'phPane'; lb.dataset.p = 'lb'; lb.hidden = true; lb.id = 'phLbPane';
  box.append(tabs, play, priv, lb);
  const show = t => { for (const b of tabs.children) b.classList.toggle('on', b.dataset.t === t); play.hidden = t !== 'play'; priv.hidden = t !== 'priv'; lb.hidden = t !== 'lb'; if (t === 'lb') renderPhBoard(lb); if (t === 'priv') renderPriv(); };
  tabs.querySelectorAll('button').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); show(b.dataset.t); }));
  function renderPriv() {
    priv.innerHTML = '<span class="small">Make a private room and send your friends the code, or type a friend\'s code.</span>'
      + '<div class="phBtns"><button type="button" class="primary" id="phPvCreate">Create Private Room</button></div>'
      + '<input class="phCodeIn" id="phPvIn" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="4-letter room code">'
      + '<div class="phBtns"><button type="button" id="phPvJoin" disabled>Join with Code</button></div><div class="phMsg" id="phPvMsg" role="status"></div>';
    const inp = priv.querySelector('#phPvIn'), go = priv.querySelector('#phPvJoin'), msg = priv.querySelector('#phPvMsg');
    inp.addEventListener('input', () => { const v = cleanPhCode(inp.value); if (inp.value !== v) inp.value = v; go.disabled = v.length !== 4; msg.textContent = ''; });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !go.disabled) go.click(); });
    go.addEventListener('click', e => { e.stopPropagation(); const v = cleanPhCode(inp.value); if (v.length !== 4) { msg.textContent = 'Codes are 4 letters / numbers'; msg.classList.add('warn'); return; } try { api.join && api.join(v); } catch (err) { msg.textContent = 'Could not join'; } });
    priv.querySelector('#phPvCreate').addEventListener('click', e => { e.stopPropagation(); const code = randomPhCode(); try { api.create && api.create(code); } catch (err) { msg.textContent = 'Could not create a room'; } });
  }
  return { show };
}

/** ?ph=CODE invite link: once the title screen is up, open the lobby and join that private Prop Hunt room */
export function bootPhInvite(joinFn) {
  let code = null; try { code = cleanPhCode(new URLSearchParams(location.search).get('ph')); } catch (e) { /* no url */ }
  if (!code || code.length !== 4) return false;
  try { const u = new URL(location.href); u.searchParams.delete('ph'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* keep url */ }
  let n = 0; const tick = () => { const t = document.getElementById('title'); if (t && !t.classList.contains('hidden') && window.__atqBooted) { Promise.resolve(joinFn(code)).catch(e => console.warn('[ph invite]', e && e.message)); return; } if (++n < 240) setTimeout(tick, 500); };
  setTimeout(tick, 800); return true;
}
export const phLocalTest = () => isLocal() && !!window.__ATQ_PH_LOCAL;
