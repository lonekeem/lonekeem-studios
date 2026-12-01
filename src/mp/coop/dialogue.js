// Chapter-style talk + choice UI for co-op story missions.
// First player to tap a choice wins; the host writes it into coS and everyone else locks in.
// Does not touch #touch or #dlg (story box). Lives under #coopUI / #mpt.
import { vhash } from '../../audio.js';

const CSS = `#mpDlg{position:absolute;left:50%;top:18%;transform:translateX(-50%);pointer-events:auto;z-index:9;width:min(520px,86vw);max-height:min(70%,calc(100% - 120px));display:none;flex-direction:column;gap:8px;background:linear-gradient(#1d2b22f4,#121a15f4);border:1px solid #ffd34a88;border-radius:16px;padding:12px 14px 14px;box-shadow:0 8px 28px #000a;color:#fff;font-family:system-ui,sans-serif;box-sizing:border-box}
#mpDlg.on{display:flex}#mpDlg .who{font:800 12px system-ui;letter-spacing:.16em;color:#ffd34a;text-transform:uppercase}
#mpDlg .line{font:600 15px/1.35 system-ui;margin:0}#mpDlg .hint{font:600 11px system-ui;opacity:.75;margin:0}
#mpDlg .choices{display:flex;flex-direction:column;gap:6px;margin-top:4px}
#mpDlg .choices button{text-align:left;font:650 13.5px/1.3 system-ui;color:#fff;background:#ffffff14;border:1px solid #ffffff33;border-radius:12px;min-height:44px;padding:8px 12px}
#mpDlg .choices button:active,#mpDlg .choices button:focus-visible{border-color:#ffd34a;background:#ffd34a28}
#mpDlg .choices button[disabled]{opacity:.55}#mpDlg .choices button.picked{border-color:#ffd34a;background:#ffd34a22}
#mpDlg .pickedby{font:600 11px system-ui;color:#cfead6;margin:0}`;

export function mountDialogue(T, { net, aud } = {}) {
  if (!document.getElementById('mpDlg-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'mpDlg-css', textContent: CSS }));
  let box = document.getElementById('mpDlg');
  if (!box) {
    box = document.createElement('div'); box.id = 'mpDlg'; box.setAttribute('role', 'dialog');
    (document.getElementById('mpt') || document.getElementById('coopUI') || document.body).append(box);
  }
  let cur = null, lastHash = '', onPick = null, voiced = '';

  const hide = () => { box.classList.remove('on'); box.innerHTML = ''; cur = null; voiced = ''; try { aud && aud.stopVoice && aud.stopVoice(); } catch (e) { /* ignore */ } };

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
    cur = st;
    if (pick && talk.reply) playLine(st.who, talk.reply);
    else playLine(st.who, st.line);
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
