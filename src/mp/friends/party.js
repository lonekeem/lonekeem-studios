// FRIENDS-PARTY: a party of up to 6. The leader picks Town, Prop Hunt, or any co-op mode box,
// then everyone joins that one room through the normal join flow.
import { partyInvite, partyLaunch, loadHome, explain } from './api.js';
import { warmNames, PARTY_MAX, modeOf } from './status.js';
import { ping } from './live.js';

export { PARTY_MAX };

const tail = () => Math.random().toString(36).slice(2, 8);

export async function invite(id) {
  const r = await partyInvite(id);
  ping(id);
  return r;
}

export function roomFor(mode) {
  if (mode === 'prophunt') return { room: 'w-ph' + tail(), mission: null, propHunt: true };
  const mission = mode === 'town' ? null : mode;
  return { room: 'w-' + tail(), mission, propHunt: false };
}

/** Leader only. Stores the room, then opens it as host. Members follow party.room. */
export async function launch(mode) {
  const home = await loadHome();
  const party = home && home.party;
  if (!party) throw new Error('Invite a friend first. That starts your party.');
  if (party.leader_id !== home.me) throw new Error('Only the party leader can start the game.');
  const spec = roomFor(mode);
  await partyLaunch(modeOf(spec.room, spec.mission) === 'prophunt' ? 'prophunt' : (spec.mission || 'town'), spec.room, spec.mission);
  const W = await import('../world.js');
  const title = mode === 'prophunt' ? 'Prop Hunt' : mode === 'town' ? 'Town' : ((await warmNames()).get(mode) || 'Party');
  await W.startSharedRoom({ room: spec.room, mode: mode === 'prophunt' ? 'prophunt' : 'town', mission: spec.mission, title: 'Party · ' + title, propHunt: spec.propHunt });
  return spec;
}

const CSS = `
#atqPartyPick{position:fixed;inset:0;z-index:88;background:#050b08ee;display:flex;align-items:center;justify-content:center;padding:8px;box-sizing:border-box}
#atqPartyPick .box{width:min(640px,96vw);max-height:100%;overflow:auto;background:linear-gradient(#1d2b22,#121a15);border:1px solid #ffd34a88;border-radius:16px;padding:10px 12px;color:#fff;font-family:system-ui,sans-serif}
#atqPartyPick h2{margin:0 0 4px;font:800 15px system-ui;color:#ffd34a}
#atqPartyPick .sub{margin:0 0 8px;font-size:12px;opacity:.75}
#atqPartyPick .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#atqPartyPick button.mode{text-align:left;color:#fff;background:#ffffff12;border:1px solid #ffffff2a;border-radius:12px;padding:8px 10px;min-height:52px;font:inherit}
#atqPartyPick button.mode b{display:block;font-size:14px}
#atqPartyPick button.mode span{display:block;font-size:11px;opacity:.75}
#atqPartyPick button.mode.big{border-color:#7cf29a66}
#atqPartyPick .row{display:flex;justify-content:flex-end;margin-bottom:6px}
#atqPartyPick .row button{min-height:32px;padding:4px 12px;border-radius:8px;border:1px solid #ffffff44;background:#2b3a30;color:#fff;font:700 13px system-ui}
`;

/** Resolves a mode id ('town', 'prophunt', or a mission id) or null. */
export function pickMode() {
  return warmNames().then(names => new Promise(res => {
    if (!document.getElementById('atqPartyPick-css')) {
      const s = document.createElement('style'); s.id = 'atqPartyPick-css'; s.textContent = CSS; document.head.appendChild(s);
    }
    const el = document.createElement('div'); el.id = 'atqPartyPick'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Pick a mode');
    const missions = [...names.entries()];
    const btn = (id, icon, name, blurb, big) => `<button type="button" class="mode${big ? ' big' : ''}" data-m="${id}"><b>${icon} ${name}</b><span>${blurb}</span></button>`;
    el.innerHTML = `<div class="box"><div class="row"><button type="button" data-x="1">Cancel</button></div>
      <h2>PARTY · PICK A MODE</h2>
      <p class="sub">Everyone in the party joins this room. Up to ${PARTY_MAX} friends.</p>
      <div class="grid">
        ${btn('town', '🏘️', 'Town', 'Quiet Falls, free roam', true)}
        ${btn('prophunt', '🎨', 'Prop Hunt', 'Paint, hide and hunt', true)}
        ${missions.map(([id, name]) => btn(id, '🎯', name, 'Co-op mission', false)).join('')}
      </div></div>`;
    const done = v => { el.remove(); res(v); };
    el.addEventListener('click', e => {
      if (e.target === el) return done(null);
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.x) return done(null);
      if (b.dataset.m) done(b.dataset.m);
    });
    document.body.appendChild(el);
  })).catch(e => { throw new Error(explain(e)); });
}
