// FRIENDS-PARTY: small party bar on the title menu. Hidden during a match because it lives inside #title.
// Never touches #touch.
import { PARTY_MAX } from './status.js';

const CSS = `
#atqPartyBar{position:absolute;z-index:6;left:max(10px,env(safe-area-inset-left),var(--atq-safe-left,0px));bottom:max(118px,calc(env(safe-area-inset-bottom) + 108px));display:flex;align-items:center;gap:6px;max-width:min(440px,78vw);padding:4px 6px 4px 10px;border-radius:14px;background:rgba(6,16,10,.92);border:1px solid #ffd34a;color:#fff;font:700 12px/1.2 system-ui,sans-serif;box-shadow:0 6px 18px #0008}
#atqPartyBar[hidden]{display:none!important}
#atqPartyBar .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#atqPartyBar .nm b{color:#ffd34a;font-weight:800}
#atqPartyBar button{min-height:28px;padding:3px 10px;border-radius:8px;border:1px solid #ffffff44;background:#243028;color:#fff;font:800 12px system-ui}
#atqPartyBar button.play{background:#2f9a52;border-color:#9cf0b4;color:#04140a}
@media (max-aspect-ratio:1/1){#atqPartyBar{left:50%;bottom:auto;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%)}}
`;

let bar = null;
let handlers = { onPlay: null, onLeave: null };

function ensure() {
  const title = document.getElementById('title');
  if (!title) return null;
  if (!document.getElementById('atqPartyBar-css')) {
    const s = document.createElement('style'); s.id = 'atqPartyBar-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'atqPartyBar';
    bar.hidden = true;
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<div class="nm"></div><button type="button" class="play" hidden>Play</button><button type="button" class="leave">Leave</button>';
    bar.querySelector('.play').addEventListener('click', () => handlers.onPlay && handlers.onPlay());
    bar.querySelector('.leave').addEventListener('click', () => handlers.onLeave && handlers.onLeave());
    title.appendChild(bar);
  }
  return bar;
}

export function bindPartyBar(h) { handlers = Object.assign(handlers, h || {}); }

/** home is friends_home JSON, or null to hide. */
export function paintPartyBar(home) {
  const el = ensure(); if (!el) return;
  const party = home && home.party;
  const members = (party && party.members) || [];
  if (!party || !members.length) { el.hidden = true; return; }
  el.hidden = false;
  const me = home.me;
  const leader = party.leader_id === me;
  const names = members.map(m => (m.id === me ? 'You' : (m.name || 'Friend'))).join(', ');
  el.querySelector('.nm').innerHTML = `<b>Party ${members.length}/${PARTY_MAX}</b> · ${escape(names)}`;
  const play = el.querySelector('.play');
  play.hidden = !leader;
  play.textContent = 'Play';
}

function escape(t) {
  return String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
