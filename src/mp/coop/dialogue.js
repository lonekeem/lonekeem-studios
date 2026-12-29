// Chapter-style talk + choice UI for co-op story missions.
// First player to tap a choice wins; the host writes it into coS and everyone else locks in.
// Does not touch #touch or #dlg (story box). Lives under #coopUI / #mpt.
import { vhash } from '../../audio.js';
import { qcVoiceOf } from '../town/quickchat.js';
import { missionWho, missionFallbackWho } from '../voices.js';

const CSS = `#mpDlg{position:absolute;left:50%;top:max(52px,calc(env(safe-area-inset-top) + 48px));transform:translateX(-50%);pointer-events:auto;z-index:40;width:min(520px,calc(100% - 24px));max-height:calc(100% - 100px);display:none;flex-direction:column;gap:6px;background:linear-gradient(#1d2b22f4,#121a15f4);border:1px solid #ffd34a88;border-radius:16px;padding:10px 12px 12px;box-shadow:0 8px 28px #000a;color:#fff;font-family:system-ui,sans-serif;box-sizing:border-box;overflow:auto}
#mpDlg.on{display:flex}#mpDlg .who{font:800 12px system-ui;letter-spacing:.16em;color:#ffd34a;text-transform:uppercase;flex:none}
#mpDlg .line{font:600 15px/1.35 system-ui;margin:0}#mpDlg .hint{font:600 11px system-ui;opacity:.75;margin:0}
#mpDlg .choices{display:flex;flex-direction:column;gap:6px;margin-top:4px}
#mpDlg .choices button{text-align:left;font:650 13.5px/1.3 system-ui;color:#fff;background:#ffffff14;border:1px solid #ffffff33;border-radius:12px;min-height:44px;padding:8px 12px}
#mpDlg .choices button:active,#mpDlg .choices button:focus-visible{border-color:#ffd34a;background:#ffd34a28}
#mpDlg .choices button[disabled]{opacity:.55}#mpDlg .choices button.picked{border-color:#ffd34a;background:#ffd34a22}
#mpDlg .pickedby{font:600 11px system-ui;color:#cfead6;margin:0}
@media (max-height:420px){#mpDlg{top:max(46px,calc(env(safe-area-inset-top) + 42px));max-height:calc(100% - 80px);padding:8px 10px 10px;gap:4px}#mpDlg .line{font:600 14px/1.3 system-ui}#mpDlg .choices button{min-height:40px;padding:7px 10px;font:650 12.5px/1.25 system-ui}}
/* While a co-op dialogue is open, hide the minimap and non-essential HUD so they cannot cover the text. Locked #touch positions are unchanged (visibility only). */
body.mpdlg #mini,body.mpdlg #hudr2,body.mpdlg #tJump,body.mpdlg #tRoll,body.mpdlg #tReload,body.mpdlg #tAtk,body.mpdlg #tUse,body.mpdlg #tAim,body.mpdlg #wbar,body.mpdlg #mpt .chatui,body.mpdlg #prompt,body.mpdlg #wp,body.mpdlg #obj{visibility:hidden!important;pointer-events:none!important}`;

export function mountDialogue(T, { net, aud } = {}) {
  if (!document.getElementById('mpDlg-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'mpDlg-css', textContent: CSS }));
  let box = document.getElementById('mpDlg');
  if (!box) {
    box = document.createElement('div'); box.id = 'mpDlg'; box.setAttribute('role', 'dialog');
    (document.getElementById('stage') || document.getElementById('mpt') || document.getElementById('coopUI') || document.body).append(box);
  }
  let cur = null, lastHash = '', onPick = null, voiced = '';

  const hide = () => { box.classList.remove('on'); box.innerHTML = ''; cur = null; voiced = ''; try { document.body.classList.remove('mpdlg'); } catch (e) { /* ignore */ } try { aud && aud.stopVoice && aud.stopVoice(); } catch (e) { /* ignore */ } };

  const playLine = (who, text) => {
    if (!aud || !aud.voice || !who || !text) return;
    const key = who + '|' + text;
    if (voiced === key) return;
    voiced = key;
    try { aud.voice(who, text); } catch (e) { /* ignore */ }
  };

  const render = (st, talk, opts = {}) => {
    if (!st || st.kind !== 'talk') { hide(); return; }
    const pick = talk && talk.pick;
    const locked = !!pick;
    const by = (talk && (talk.byName || talk.by)) || '';
    const html = `<div class="who">${esc(opts.npcName || st.who || 'Survivor')}</div>
      <p class="line">${esc(pick && talk.reply ? talk.reply : st.line)}</p>
      <p class="hint">${esc(locked ? (by ? (by + ' chose.') : 'A choice was made.') : (st.prompt || 'First to choose decides.'))}</p>
      <div class="choices">${(st.choices || []).map(c => `<button data-c="${esc(c.id)}" ${locked ? 'disabled' : ''} class="${pick === c.id ? 'picked' : ''}">${esc(c.say)}</button>`).join('')}</div>
      ${locked && by ? `<p class="pickedby">${esc(by)} decided for the team.</p>` : ''}`;
    const hash = html;
    if (hash !== lastHash) { box.innerHTML = html; lastHash = hash; }
    box.classList.add('on');
    try { document.body.classList.add('mpdlg'); } catch (e) { /* ignore */ }
    cur = st;
    if (pick && talk.reply) {
      const say = talk.say || ((st.choices || []).find(c => c.id === pick) || {}).say;
      const pVoice = missionWho(talk.voice || qcVoiceOf());
      const key = (pVoice || '') + '|' + (say || '') + '|' + (st.who || '') + '|' + talk.reply;
      if (voiced !== key) {
        voiced = key;
        if (say && aud && aud.voice) {
          // Use the chosen voice's clip; if that file is missing, fall back to the old male/female clip.
          const fb = missionFallbackWho(pVoice);
          const has = (who) => Promise.resolve(aud.load('v/' + vhash(who + '|' + say))).then(buf => !!buf).catch(() => false);
          const pick = (pVoice !== fb && aud.load)
            ? has(pVoice).then(ok => {
              if (ok) return pVoice;
              // Old generic male/female clip if it exists, otherwise the default voice for that gender (Miles / Sia).
              return has(fb).then(ok2 => (ok2 ? fb : (fb === 'female' ? 'sia' : 'miles')));
            })
            : Promise.resolve(pVoice);
          pick.then(who => aud.voice(who, say)).then(dur => {
            const wait = Math.max(180, ((dur || 0) * 1000) + 120);
            setTimeout(() => { try { aud.voice(st.who, talk.reply); } catch (e) { /* ignore */ } }, wait);
          }).catch(() => { try { aud.voice(st.who, talk.reply); } catch (e) { /* ignore */ } });
        } else {
          playLine(st.who, talk.reply);
        }
      }
    } else playLine(st.who, st.line);
  };

  box.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-c]');
    if (!b || b.disabled || !cur) return;
    ev.preventDefault(); ev.stopPropagation();
    if (onPick) onPick(b.getAttribute('data-c'), cur);
  });

  return {
    show: render,
    hide,
    setOnPick: fn => { onPick = fn; },
    el: box,
    vhash: (who, text) => vhash(who + '|' + text),
  };
}

function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export function choiceOf(st, id) { return (st && st.choices || []).find(c => c.id === id) || null; }
