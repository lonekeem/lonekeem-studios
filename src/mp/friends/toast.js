// FRIENDS-PARTY: Accept / Decline toast. Sits at the top center, never inside #touch.
const CSS = `
#atqInvites{position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);z-index:94;display:flex;flex-direction:column;gap:6px;width:min(420px,92vw);pointer-events:none}
#atqInvites .afToast{pointer-events:auto;display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:12px;background:rgba(8,16,12,.94);border:1px solid #ffd34a;color:#fff;font:600 13px/1.3 system-ui,sans-serif;box-shadow:0 8px 24px #000a}
#atqInvites .afToast b{display:block;font:800 13px system-ui}
#atqInvites .afToast span{display:block;font-weight:500;opacity:.8;font-size:12px}
#atqInvites .afToast .tx{flex:1;min-width:0}
#atqInvites .afToast button{min-height:32px;padding:4px 10px;border-radius:8px;border:1px solid #ffffff44;background:#243028;color:#fff;font:800 12px system-ui}
#atqInvites .afToast button.ok{background:#2f9a52;border-color:#9cf0b4;color:#04140a}
#atqInvites:empty{display:none}
`;

let box = null;
function root() {
  if (box) return box;
  if (!document.getElementById('atqInvites-css')) {
    const s = document.createElement('style'); s.id = 'atqInvites-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  box = document.createElement('div'); box.id = 'atqInvites'; document.body.appendChild(box);
  return box;
}

const open = new Set();

/** kind: 'party' | 'friend'. Returns false if this id is already on screen. */
export function showInviteToast({ id, kind, name, onAccept, onDecline }) {
  if (!id || open.has(id)) return false;
  open.add(id);
  const row = document.createElement('div');
  row.className = 'afToast';
  row.dataset.id = id;
  row.setAttribute('role', 'status');
  const who = String(name || 'A friend');
  const line = kind === 'friend' ? 'Friend request' : 'Party invite';
  const sub = kind === 'friend' ? (who + ' wants to be friends') : (who + ' invited you to a party');
  row.innerHTML = `<div class="tx"><b>${line}</b><span></span></div><button type="button" class="ok" data-a="yes">Accept</button><button type="button" data-a="no">Decline</button>`;
  row.querySelector('span').textContent = sub;
  const close = () => { open.delete(id); row.remove(); };
  row.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    row.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try {
      if (b.dataset.a === 'yes') await onAccept();
      else await onDecline();
      close();
    } catch (err) {
      row.querySelectorAll('button').forEach(x => { x.disabled = false; });
      row.querySelector('span').textContent = (err && err.message) || 'Try again';
    }
  });
  root().appendChild(row);
  return true;
}

export function inviteOpen(id) { return open.has(id); }
