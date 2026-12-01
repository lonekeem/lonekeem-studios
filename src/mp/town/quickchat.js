// Premade voiced quick-chat wheel for multiplayer town. Reuses #mpt .chatui (no #touch changes).
// Gender is picked in Settings (qcVoice: male|female). Lines are lazy-loaded from sfx/qc/.
// When someone talks to you, reply chips appear. Opening a door or looting offers a tied line.

export const QC_LINES = [
  { id: 'behind', label: 'Behind you!', text: 'Behind you!' },
  { id: 'follow', label: 'Follow me', text: 'Follow me!' },
  { id: 'thanks', label: 'Thanks', text: 'Thanks.' },
  { id: 'help', label: 'Need help', text: 'I need help!' },
  { id: 'here', label: 'Over here', text: 'Over here!' },
  { id: 'reload', label: 'Reloading', text: 'Reloading!' },
  { id: 'clear', label: 'All clear', text: "It's clear." },
  { id: 'wait', label: 'Wait up', text: 'Wait up!' },
  { id: 'move', label: "Let's move", text: "Let's move!" },
  { id: 'sorry', label: 'Sorry', text: 'Sorry.' },
  { id: 'yes', label: 'Yes', text: 'Yeah.' },
  { id: 'no', label: 'No', text: 'No.' },
  { id: 'open', label: "It's open!", text: "It's open!", interact: 'door' },
  { id: 'look', label: 'Check this out', text: 'Check this out!', interact: 'loot' },
];

export const QC_REPLIES = {
  behind: ['thanks', 'here', 'yes'],
  follow: ['yes', 'wait', 'no'],
  thanks: ['yes', 'sorry'],
  help: ['here', 'move', 'wait'],
  here: ['yes', 'wait', 'move'],
  reload: ['wait', 'here', 'yes'],
  clear: ['yes', 'move', 'follow'],
  wait: ['yes', 'sorry', 'move'],
  move: ['yes', 'wait', 'follow'],
  sorry: ['yes', 'thanks'],
  yes: ['thanks', 'follow'],
  no: ['sorry', 'wait'],
  open: ['thanks', 'move', 'yes'],
  look: ['thanks', 'here', 'yes'],
};

const CSS = `#mpt .chatui .qcbar{display:flex;gap:4px;align-items:center}
#mpt .chatui .qcbtn{flex:none;min-width:44px;min-height:32px;padding:0 8px;border-radius:8px;border:1px solid #ffffff44;background:#1c2029cc;color:#dbe7df;font:700 12px system-ui}
#mpt .chatui .qcbtn.on{border-color:#ffd34a;background:#ffd34a22;color:#ffe9a8}
#mpt .qcwheel{display:none;position:absolute;left:0;top:100%;margin-top:4px;width:100%;box-sizing:border-box;background:#14171fee;border:1px solid #ffd34a66;border-radius:12px;padding:6px;z-index:10;display:none;grid-template-columns:1fr 1fr;gap:4px}
#mpt .qcwheel.on{display:grid}
#mpt .qcwheel button{min-height:36px;padding:4px 6px;font:650 11.5px system-ui;color:#fff;background:#ffffff14;border:1px solid #ffffff2a;border-radius:8px;text-align:center}
#mpt .qcwheel button:active,#mpt .qcwheel button.sug{border-color:#ffd34a;background:#ffd34a24}
#mpt .qcreply{display:none;flex-wrap:wrap;gap:4px;margin-top:2px}
#mpt .qcreply.on{display:flex}
#mpt .qcreply span{font:600 10px system-ui;opacity:.8;align-self:center;margin-right:2px;color:#cfead6}
#mpt .qcreply button{min-height:28px;padding:0 8px;font:650 11px system-ui;color:#fff;background:#1c2029cc;border:1px solid #ffffff44;border-radius:8px}`;

export function qcVoiceOf() {
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
    return s.qcVoice === 'female' ? 'female' : 'male';
  } catch (e) { return 'male'; }
}

export function setQcVoice(v) {
  const voice = v === 'female' ? 'female' : 'male';
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
    s.qcVoice = voice;
    localStorage.setItem('atq3.settings', JSON.stringify(s));
  } catch (e) { /* ignore */ }
  return voice;
}

export function lineById(id) { return QC_LINES.find(l => l.id === id) || null; }

export function attachQuickChat(T, { net, me, aud, root, myName }) {
  if (!document.getElementById('qc-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'qc-css', textContent: CSS }));
  const chat = root.querySelector('.chatui'); if (!chat) return { send() {}, dispose() {} };
  const form = chat.querySelector('.chatform');
  const bar = document.createElement('div'); bar.className = 'qcbar';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'qcbtn'; btn.textContent = 'Say'; btn.title = 'Voiced quick chat';
  const inp = form && form.querySelector('input');
  if (form) { form.style.display = 'flex'; form.style.gap = '4px'; if (inp) inp.style.flex = '1'; form.append(btn); }
  else chat.append(bar, btn);

  const wheel = document.createElement('div'); wheel.className = 'qcwheel'; wheel.setAttribute('role', 'menu');
  const reply = document.createElement('div'); reply.className = 'qcreply';
  chat.style.position = chat.style.position || 'absolute';
  chat.append(wheel, reply);

  const paintWheel = (suggest) => {
    wheel.innerHTML = QC_LINES.map(l => `<button type="button" data-q="${l.id}" class="${suggest === l.id ? 'sug' : ''}">${esc(l.label)}</button>`).join('');
  };
  paintWheel();

  let open = false, replyFrom = null, lastSend = 0, suggestT = 0, suggestId = '';
  const setOpen = (v) => { open = v; wheel.classList.toggle('on', open); btn.classList.toggle('on', open); };
  btn.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); setOpen(!open); });

  const play = (voice, id, pos) => {
    if (!aud) return;
    const name = 'qc/' + voice + '_' + id;
    try {
      if (aud.play) {
        if (pos) aud.at && aud.at(pos);
        aud.play(name, { bus: aud.voiceBus || undefined, jit: 0, pos: pos || null, flat: !pos, ref: 4, maxD: 52, vol: 1 });
      }
    } catch (e) { /* missing file is fine; text still shows */ }
  };

  const pushText = (name, text, self) => {
    try { if (T.pushChat) T.pushChat(name, text, self); else if (window.__mpChat && window.__mpChat.send && self) { /* already in log via send */ } }
    catch (e) { /* ignore */ }
  };

  const showReply = (fromName, lineId) => {
    const ids = QC_REPLIES[lineId] || ['yes', 'no', 'thanks'];
    reply.innerHTML = `<span>Reply to ${esc(fromName)}</span>` + ids.map(id => {
      const l = lineById(id); return l ? `<button type="button" data-q="${id}">${esc(l.label)}</button>` : '';
    }).join('');
    reply.classList.add('on');
    replyFrom = { name: fromName, line: lineId, at: performance.now() };
  };

  const send = (id, reason) => {
    const l = lineById(id); if (!l) return;
    const now = performance.now(); if (now - lastSend < 700) return; lastSend = now;
    const voice = qcVoiceOf();
    const name = (typeof myName === 'function' ? myName() : myName) || 'Survivor';
    const pos = { x: me.x, y: 1.2, z: me.z };
    play(voice, id, null); // local is non-positional (you said it)
    try { net.evt({ t: 'qc', v: voice, line: id, text: l.text, x: me.x, z: me.z, name, why: reason || '' }); } catch (e) { /* ignore */ }
    try { if (T.pushChat) T.pushChat(name, l.text, true); } catch (e) { /* ignore */ }
    setOpen(false);
    reply.classList.remove('on');
    if (id === suggestId) { suggestId = ''; paintWheel(); }
  };

  wheel.addEventListener('click', ev => { const b = ev.target.closest('button[data-q]'); if (!b) return; ev.preventDefault(); send(b.getAttribute('data-q')); });
  reply.addEventListener('click', ev => { const b = ev.target.closest('button[data-q]'); if (!b) return; ev.preventDefault(); send(b.getAttribute('data-q'), 'reply'); });

  const suggest = (id) => {
    suggestId = id; suggestT = performance.now(); paintWheel(id); setOpen(true);
  };

  const prev = net.onEvt;
  net.onEvt = (e, id) => {
    if (e && e.t === 'qc' && e.line) {
      const self = id === net.id || (e.name && T && false);
      if (id !== net.id) {
        play(e.v === 'female' ? 'female' : 'male', e.line, { x: e.x, y: 1.2, z: e.z });
        try { if (T.pushChat) T.pushChat(e.name || 'Survivor', e.text || (lineById(e.line) || {}).text || e.line, false); } catch (err) { /* ignore */ }
        // "talks to you" if they are nearby
        const d = Math.hypot((e.x || 0) - me.x, (e.z || 0) - me.z);
        if (d < 28) showReply(e.name || 'Survivor', e.line);
      }
      return;
    }
    if (prev) return prev(e, id);
  };

  // interaction hooks: door open / loot
  const onDoor = () => suggest('open');
  const onLoot = () => suggest('look');

  // preload the chosen gender lazily after a short delay (small files; skip the other gender)
  const warm = () => {
    const v = qcVoiceOf();
    QC_LINES.forEach(l => { try { aud && aud.load && aud.load('qc/' + v + '_' + l.id); } catch (e) { /* ignore */ } });
  };
  setTimeout(warm, 1800);

  return { send, suggest, onDoor, onLoot, dispose() { setOpen(false); net.onEvt = prev; }, setVoice: setQcVoice, voiceOf: qcVoiceOf };
}

function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
