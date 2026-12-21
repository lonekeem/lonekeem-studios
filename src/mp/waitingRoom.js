// AQG-138: 3D Room Waiting Lobby (pre-game staging room).
// Creating a room, or joining one that has not started yet (4-digit code, invite, room list), now lands in a small 3D farm courtyard at dusk
// instead of dropping straight into Quiet Falls. Everyone in the room stands side by side with their real character (Story Keem or their
// custom modular avatar, hair, outfits, shop bag), with a name tag, Host crown and Ready check. Players can customize their character
// (everyone sees the change live), dance, chat, toggle Ready; the host taps Start Game and every client goes into the town together.
//
// Traffic: its own tiny channel 'atq-wr-<room>' (Supabase Realtime broadcast online, BroadcastChannel for local / test rooms). A keep-alive
// hello every 3 s (the 1.4 KB look only rides along when it changed or for a new peer), plus one message per chat line / dance / ready / start,
// so it stays far below the 24 msg/s game budget. Nothing is written to any table.
// In-progress rooms: a joiner first listens on the town channel 'atq-mp-<room>' (the town says hello every 2.5 s). If the game is already
// running they go straight into Quiet Falls as before.
// v1.9.210 (AQG-138 finish): tags show the rank badge, [CLAN] tag and server-verified staff check; equipped Cosmetics Shop gear (look.cos) is worn
// like in town; the host's Start Match runs a synced 3-2-1 countdown (host can cancel); an Invite panel shares the code and sends game invites to friends.
// Voice chat hook: window.__atqWaitingRoom + 'atq:waiting-room-enter' / 'atq:waiting-room-leave' events with { channel, room, peers, hostEl }.
import * as THREE from 'three';
import { previewRendererOpts, previewPixelRatio, guardPreviewCanvas, disposeRenderer } from '../game/glRecover.js';
import { loadBase, Avatar } from './avatar.js';
import { dress } from './dress.js';
import { makeMotion, driveRemote, makeKeemChar } from './motion.js';
import { withShopBag } from '../game/bags.js';
import { isKeemCustomLook } from './keemCustom.js';
import { codeOfRoom, copyText } from './roomcode.js';
import { applyCosLook, cosStoryTints, lookCos } from '../game/cosItems.js'; // AQG-121 equipped cosmetics (same as town)
import { applyStoryTints, storyTints } from './keemStory.js';
import { badgeHTML, BADGE_CSS, netLv } from '../ui/rankCore.js'; // AQG-127 rank badges
import { myLevel } from '../ui/ranks.js';
import { checkHTML, ensureCheckCss, rolesFor } from './badges.js'; // AQG-126 staff checks (roles only from the server)

const FILTER = import.meta.glob('./filter.js'); // Auto-Mod word filter, used when that module ships (optional)
const HELLO_MS = 3000, GONE_MS = 10000, PROBE_MS = 3200, MAX_CHAT = 100, CHAT_GAP = 700, COUNTDOWN = 3;
export const WR_DANCES = [
  { id: 'twostep', label: 'Groove' },
  { id: 'wave', label: 'Wave' },
  { id: 'cheer', label: 'Jump Cheer' },
  { id: 'madeit', label: 'Victory' },
];
const rid = () => Math.random().toString(36).slice(2, 9);
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cleanName = n => String(n || 'Survivor').replace(/[<>]/g, '').slice(0, 16) || 'Survivor';
const cleanTag = t => String(t || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5);
const lvOf = p => netLv(p && p.rk) || 1; // every player shows a level badge, Level 1 included (older clients that send no rank show Lv 1)
const myLv = () => { try { return netLv(myLevel()); } catch (e) { return 0; } };
const cosNow = () => { try { const sv = (window.__atq && window.__atq.save) || JSON.parse(localStorage.getItem('atq3_save') || 'null'); return lookCos(sv) || {}; } catch (e) { return {}; } };
const withCos = L => { if (!L) return L; const c = cosNow(); const o = Object.assign({}, L); if (Object.keys(c).length) o.cos = c; else delete o.cos; return o; };
const cleanText = t => String(t || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT);
const CROWN = '<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M2 14 L3 4 L8 9 L12 2 L16 9 L21 4 L22 14 Z" fill="#ffd34d" stroke="#7a5200" stroke-width="1.2" stroke-linejoin="round"/></svg>';

const CSS = `#wroom{position:fixed;inset:0;z-index:70;background:#1a1a24;font-family:system-ui,-apple-system,sans-serif;color:#fff;user-select:none;-webkit-user-select:none;touch-action:none;overflow:hidden}
#wroom canvas.wr3d{position:absolute;inset:0;width:100%;height:100%;display:block}
#wroom .wrtop{position:absolute;left:calc(8px + env(safe-area-inset-left));right:calc(8px + env(safe-area-inset-right));top:8px;display:flex;align-items:flex-start;gap:8px;pointer-events:none}
#wroom .wrtop>*{pointer-events:auto}
#wroom button{font:inherit;color:#fff;border:1px solid #ffffff3a;border-radius:11px;background:#151922d9;padding:7px 12px;font-size:13px;font-weight:600;cursor:pointer;touch-action:manipulation}
#wroom button:active{transform:scale(.97)}
#wroom .wrleave{flex:0 0 auto}
#wroom .wrmid{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}
#wroom .wrcode{display:flex;align-items:center;gap:8px;background:linear-gradient(180deg,#2a2236ee,#17131ff0);border:1px solid #ffd34d88;border-radius:13px;padding:4px 6px 4px 12px;box-shadow:0 3px 14px #0007}
#wroom .wrcode .l{font-size:10px;letter-spacing:.12em;opacity:.8;text-transform:uppercase;line-height:1.1}
#wroom .wrcode b{font-size:22px;letter-spacing:.18em;color:#ffd34d;font-variant-numeric:tabular-nums;line-height:1}
#wroom .wrcode button{background:#ffd34d;color:#2a1d00;border-color:#ffd34d;padding:6px 10px;font-size:12px}
#wroom .wrcode .btns{display:flex;gap:5px}
#wroom .wrcode button.wrinvb{background:#59d18a;border-color:#7dffb0;color:#04351a}
#wroom .wrcode button.ok{background:#59d18a;border-color:#59d18a;color:#062}
#wroom .wrcode.pub b{font-size:15px;letter-spacing:.02em;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#wroom .wrsub{font-size:11.5px;text-shadow:0 1px 3px #000;opacity:.92;white-space:nowrap}
#wroom .wrright{flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:4px}
#wroom .wrcount{background:#151922d9;border:1px solid #ffffff3a;border-radius:11px;padding:7px 10px;font-size:13px;font-weight:700}
#wroom .wrvoice:empty{display:none}
#wroom .wrtags{position:absolute;inset:0;pointer-events:none}
#wroom .wrtag{position:absolute;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;gap:2px;white-space:nowrap;transition:opacity .2s}
#wroom .wrtag .crown{width:22px;height:15px;filter:drop-shadow(0 1px 1px #000)}
#wroom .wrtag .crown svg{width:100%;height:100%}
#wroom .wrtag .bd{display:flex;align-items:center;gap:3px;min-height:0}
#wroom .wrtag .bd:empty{display:none}
#wroom .rkB{background:#0b0d12eb}
#wroom .rkB.rk-rookie{color:#eef1f4;border-color:#cfd5dc}
#wroom .wrtag .bd .rkB{margin:0;font-size:12px;padding:1px 7px 1px 4px}
#wroom .wrlist{position:absolute;left:calc(8px + env(safe-area-inset-left));top:calc(52px + env(safe-area-inset-top));width:min(224px,30vw);display:flex;flex-direction:column;gap:3px;background:#0d1017a8;border:1px solid #ffffff26;border-radius:12px;padding:6px;pointer-events:none}
#wroom .wrlist .h{font-size:10px;letter-spacing:.12em;text-transform:uppercase;opacity:.75;padding:0 2px}
#wroom .wrlist .r{display:flex;align-items:center;gap:3px;font-size:12px;font-weight:700;min-width:0;white-space:nowrap}
#wroom .wrlist .r .rkB{margin:0;flex:none}
#wroom .wrlist .r .ct{color:#9fd8ff;font-size:10.5px;font-weight:800;flex:none}
#wroom .wrlist .r .n{overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}
#wroom .wrlist .r.me .n{color:#fff6d6}
#wroom .wrlist .r .s{margin-left:auto;flex:none;font-size:10px;font-weight:800;border-radius:6px;padding:0 5px}
#wroom .wrlist .r .s.host{background:#ffd34d;color:#3a2800}#wroom .wrlist .r .s.rdy{background:#2fbf6a}#wroom .wrlist .r .s.wait{background:#3b404c;color:#d6dae2}
#wroom .wrtag .ct{background:#0d1017cc;border:1px solid #7dc8ff66;color:#9fd8ff;border-radius:8px;padding:0 6px;font-size:10.5px;font-weight:800;letter-spacing:.04em;line-height:1.5}
#wroom .wrtag .nm .vchk{margin-right:-2px}
#wroom .wrtag .nm{display:flex;align-items:center;background:#0d1017cc;border:1px solid #ffffff33;border-radius:9px;padding:2px 8px;font-size:12.5px;font-weight:700;max-width:140px}
#wroom .wrtag .nm .t{overflow:hidden;text-overflow:ellipsis;min-width:0}
#wroom .wrtag.me .nm{border-color:#ffd34d;color:#fff6d6}
#wroom .wrtag .st{font-size:10.5px;font-weight:800;letter-spacing:.06em;border-radius:8px;padding:1px 7px}
#wroom .wrtag .st.host{background:#ffd34d;color:#3a2800}
#wroom .wrtag .st.rdy{background:#2fbf6a;color:#fff}
#wroom .wrtag .st.wait{background:#3b404c;color:#d6dae2}
#wroom .wrchat{position:absolute;left:calc(8px + env(safe-area-inset-left));bottom:8px;width:min(250px,32vw);display:flex;flex-direction:column;gap:5px}
#wroom .wrfeed{max-height:96px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;font-size:12px;line-height:1.3}
#wroom .wrfeed div{background:#0d1017b8;border-radius:8px;padding:3px 7px;word-wrap:break-word;overflow-wrap:anywhere}
#wroom .wrfeed div.sys{background:#2a2236b8;color:#ffe9a8;font-style:italic}
#wroom .wrfeed b{color:#ffd34d}
#wroom form.wrin{display:flex;gap:5px}
#wroom form.wrin input{flex:1;min-width:0;font:inherit;font-size:13px;color:#fff;background:#0d1017d9;border:1px solid #ffffff44;border-radius:10px;padding:7px 9px;outline:none;user-select:text;-webkit-user-select:text}
#wroom form.wrin input:focus{border-color:#ffd34d}
#wroom form.wrin button{padding:7px 10px}
#wroom .wracts{position:absolute;right:calc(8px + env(safe-area-inset-right));bottom:8px;display:flex;flex-direction:column;align-items:stretch;gap:6px;width:150px}
#wroom .wracts button{padding:9px 10px;font-size:14px}
#wroom .wracts .wrcust{background:#23305bd9;border-color:#7d9cff88}
#wroom .wracts .wrdance{background:#4a2457d9;border-color:#d68cff88}
#wroom .wracts .wrready{background:#3b404cd9}
#wroom .wracts .wrready.on{background:#2fbf6a;border-color:#7dffb0}
#wroom .wracts .wrstart{background:linear-gradient(180deg,#ffd34d,#f0a81c);color:#2a1d00;border-color:#ffe28a;font-size:15px;font-weight:800;padding:11px 10px}
#wroom .wracts .wrstart.cd{background:#5a2a2a;color:#ffd9d9;border-color:#ff8a8a}
#wroom .wracts .wrstart.glow{box-shadow:0 0 0 2px #ffe28a,0 0 16px #ffd34daa;animation:wrglow 1.4s ease-in-out infinite}
@keyframes wrglow{50%{box-shadow:0 0 0 2px #ffe28a,0 0 26px #ffd34d}}
#wroom .wrhint{font-size:11px;text-align:center;text-shadow:0 1px 3px #000;opacity:.92}
#wroom .wrpick{position:absolute;right:calc(166px + env(safe-area-inset-right));bottom:8px;display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#12141bee;border:1px solid #ffffff33;border-radius:13px;padding:8px;width:220px}
#wroom .wrpick.hidden,#wroom .hidden{display:none!important}
#wroom .wrpick .t{grid-column:1/3;font-size:11px;letter-spacing:.1em;text-transform:uppercase;opacity:.75}
#wroom .wrpick button{padding:9px 6px;font-size:13px}
#wroom .wrpick button.on{background:#d68cff;color:#2a0838;border-color:#f0c8ff}
#wroom .wrpick .stop{grid-column:1/3;background:#3b404c}
#wroom .wrcurtain{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#141019;font-size:16px;font-weight:700;letter-spacing:.04em;transition:opacity .35s}
#wroom .wrcurtain.go{opacity:0;pointer-events:none}
#wroom .wrcd{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;text-shadow:0 3px 14px #000c}
#wroom .wrcd b{font-size:min(22vh,120px);line-height:1;color:#ffd34d;font-weight:900;-webkit-text-stroke:3px #3a2400;paint-order:stroke fill;animation:wrpop .9s ease-out}
#wroom .wrcd span{font-size:15px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;background:#0d1017b0;border-radius:10px;padding:3px 12px}
@keyframes wrpop{0%{transform:scale(1.45);opacity:.55}25%{transform:scale(1);opacity:1}100%{transform:scale(.94);opacity:1}}
#wroom .wrinv{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#0008;z-index:3;padding:10px}
#wroom .wrinv .box{width:min(360px,100%);max-height:calc(100% - 20px);display:flex;flex-direction:column;gap:8px;background:linear-gradient(180deg,#232031f7,#15131df7);border:1px solid #ffd34d66;border-radius:16px;padding:12px;box-shadow:0 8px 30px #000a}
#wroom .wrinv .hd{display:flex;align-items:center;justify-content:space-between;gap:8px}
#wroom .wrinv .hd b{font-size:16px}
#wroom .wrinv .cd{font-size:13px;opacity:.9}
#wroom .wrinv .cd b{color:#ffd34d;letter-spacing:.14em;font-size:18px}
#wroom .wrinv .share{background:#ffd34d;color:#2a1d00;border-color:#ffd34d;font-weight:800}
#wroom .wrinv .fl{overflow:auto;display:flex;flex-direction:column;gap:5px;min-height:40px;touch-action:pan-y}
#wroom .wrinv .fr{display:flex;align-items:center;gap:8px;background:#0d1017aa;border-radius:10px;padding:6px 8px}
#wroom .wrinv .fr .w{flex:1;min-width:0;display:flex;flex-direction:column}
#wroom .wrinv .fr .w b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#wroom .wrinv .fr .w i{font-style:normal;font-size:11px;opacity:.7}
#wroom .wrinv .fr .w i.on{color:#7fe39a;opacity:1}
#wroom .wrinv .fr button{background:#59d18a;border-color:#7dffb0;color:#04351a;padding:6px 10px;font-size:12px}
#wroom .wrinv .fr button:disabled{background:#3b404c;border-color:#ffffff3a;color:#d6dae2}
#wroom .wrinv .note{font-size:12px;opacity:.85;text-align:center;padding:6px}
#wroom .wrcredit{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);font-size:10px;opacity:.55;text-shadow:0 1px 2px #000;pointer-events:none;white-space:nowrap}
/* true portrait only (desktop / iOS web); Android portrait is CSS-rotated to landscape by main.js (html.atq-css-land) */
@media (orientation:portrait) and (max-width:640px){
html:not(.atq-css-land) #wroom .wracts{left:calc(8px + env(safe-area-inset-left));right:calc(8px + env(safe-area-inset-right));width:auto;bottom:calc(24px + env(safe-area-inset-bottom));display:grid;grid-template-columns:1fr 1fr 1fr}
html:not(.atq-css-land) #wroom .wracts .wrhint{grid-column:1/4}
html:not(.atq-css-land) #wroom .wracts .wrstart,html:not(.atq-css-land) #wroom .wracts .wrready{grid-column:1/4}
html:not(.atq-css-land) #wroom .wrchat{right:calc(8px + env(safe-area-inset-right));width:auto;bottom:calc(var(--wracts-h,150px) + 32px + env(safe-area-inset-bottom))}
html:not(.atq-css-land) #wroom .wrfeed{max-height:88px}
html:not(.atq-css-land) #wroom .wrpick{right:calc(8px + env(safe-area-inset-right));left:calc(8px + env(safe-area-inset-left));width:auto;grid-template-columns:1fr 1fr 1fr 1fr;bottom:calc(var(--wracts-h,150px) + 32px + env(safe-area-inset-bottom))}
html:not(.atq-css-land) #wroom .wrpick .t,html:not(.atq-css-land) #wroom .wrpick .stop{grid-column:1/5}
html:not(.atq-css-land) #wroom.pickopen .wrchat{visibility:hidden}
html:not(.atq-css-land) #wroom .wrlist{width:min(210px,56vw);top:calc(96px + env(safe-area-inset-top))}
html:not(.atq-css-land) #wroom .wrtop{flex-wrap:wrap;top:calc(8px + env(safe-area-inset-top))}
html:not(.atq-css-land) #wroom .wrcredit{bottom:calc(5px + env(safe-area-inset-bottom))}
}
@media (max-height:360px){#wroom .wrfeed{max-height:70px}#wroom .wracts button{padding:7px 8px}#wroom .wracts .wrstart{padding:9px 8px}}`;

// ---------- transports ----------
class LocalTp { // BroadcastChannel (local rooms / tests)
  constructor(name) { this.bc = new BroadcastChannel(name); this.bc.onmessage = e => this.onmessage && this.onmessage(e.data); this.ok = true; }
  async connect() { return true; }
  send(m) { try { this.bc.postMessage(m); } catch (e) { /* closed */ } }
  close() { try { this.bc.close(); } catch (e) { /* ignore */ } }
}
class RtTp { // Supabase Realtime broadcast (no presence, no table)
  constructor(client, name) { this.client = client; this.name = name; this.ok = false; this.onmessage = null; }
  connect(timeout = 8000) {
    const ch = this.client.channel(this.name, { config: { broadcast: { self: false, ack: false } } }); this.ch = ch;
    ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (ch === this.ch) this.onmessage && this.onmessage(payload); });
    return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timed out')), timeout); ch.subscribe(st => { if (st === 'SUBSCRIBED') { clearTimeout(t); this.ok = true; res(true); } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') { clearTimeout(t); this.ok = false; rej(new Error(st)); } else if (st === 'CLOSED') this.ok = false; }); });
  }
  send(m) { if (this.ok) try { this.ch.send({ type: 'broadcast', event: 'm', payload: m }); } catch (e) { /* ignore */ } }
  close() { this.ok = false; try { this.ch && this.client.removeChannel(this.ch); } catch (e) { /* ignore */ } this.ch = null; }
}
async function openTp(name, local) {
  if (!local) {
    try { if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline'); const { sb } = await import('./online.js'); const c = await sb(); const tp = new RtTp(c, name); await tp.connect(); return tp; } catch (e) { console.warn('[waiting room] realtime unavailable, local channel:', e && e.message); }
  }
  const tp = new LocalTp(name); await tp.connect(); return tp;
}

// Is the town for this room already running? Listen on the town channel for its 2.5 s hello. Resolves 'town' | 'wait' | 'empty'.
async function probeRoom(room, local, wrHeard) {
  let tp = null; try { tp = await openTp('atq-mp-' + room, local); } catch (e) { return 'empty'; }
  return await new Promise(res => {
    let done = false; const fin = v => { if (done) return; done = true; clearTimeout(t); clearInterval(iv); try { tp.close(); } catch (e) { /* ignore */ } res(v); };
    tp.onmessage = m => { if (m && (m.k === 'hello' || m.k === 'st' || m.k === 'zed')) fin('town'); };
    const iv = setInterval(() => { if (wrHeard()) fin('wait'); }, 120);
    const t = setTimeout(() => fin(wrHeard() ? 'wait' : 'empty'), PROBE_MS);
  });
}

// ---------- 3D: farm courtyard at dusk ----------
function canvasTex(draw, w = 128, h = 128) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function buildScene(scene) {
  const disp = [];
  const M = (c, o = {}) => { const m = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .9, metalness: 0 }, o)); disp.push(m); return m; };
  const G = g => { disp.push(g); return g; };
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(G(geo), mat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  // sky dome (dusk gradient)
  const skyT = canvasTex((g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1d2350'); gr.addColorStop(.45, '#6a4a7a'); gr.addColorStop(.72, '#e08a5a'); gr.addColorStop(1, '#f6c07a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, 8, 256); disp.push(skyT);
  const sky = new THREE.Mesh(G(new THREE.SphereGeometry(60, 24, 12)), new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide, fog: false, depthWrite: false })); disp.push(sky.material); sky.position.y = -8; scene.add(sky);
  scene.fog = new THREE.Fog(0x4a3a52, 14, 46);
  scene.add(new THREE.HemisphereLight(0xffd9b0, 0x3a3048, 1.25));
  const sun = new THREE.DirectionalLight(0xffc690, 1.35); sun.position.set(-6, 7, 8); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8aa0ff, .55); rim.position.set(5, 4, -6); scene.add(rim);
  // ground: grass + packed-dirt yard
  const grassT = canvasTex((g, w, h) => { g.fillStyle = '#4f6a34'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = ['#5d7a3c', '#45602d', '#6a8644'][i % 3]; g.fillRect(Math.random() * w, Math.random() * h, 2, 3); } }, 128, 128); grassT.wrapS = grassT.wrapT = THREE.RepeatWrapping; grassT.repeat.set(18, 18); disp.push(grassT);
  add(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), M(0xffffff, { map: grassT }), 0, 0, 0);
  const dirtT = canvasTex((g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(150,112,72,1)'); gr.addColorStop(.75, 'rgba(132,98,62,.95)'); gr.addColorStop(1, 'rgba(120,90,58,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, 128, 128); disp.push(dirtT);
  const dirt = add(new THREE.PlaneGeometry(13, 8).rotateX(-Math.PI / 2), M(0xffffff, { map: dirtT, transparent: true, depthWrite: false }), 0, .01, .4); dirt.renderOrder = 1;
  // farmhouse porch backdrop
  const wood = M(0x8a5a36), woodD = M(0x5e3b22), wall = M(0xb9a27c), roof = M(0x5a2a26), white = M(0xe9e2d0);
  add(new THREE.BoxGeometry(14, 4.2, .4), wall, 0, 2.1, -4.6);
  for (let i = -6; i <= 6; i += .7) add(new THREE.BoxGeometry(.05, 4.2, .02), woodD, i, 2.1, -4.39);
  add(new THREE.BoxGeometry(14.6, .25, 3), roof, 0, 3.9, -3.35).rotation.x = .18;
  add(new THREE.BoxGeometry(14, .3, 2.6), wood, 0, .15, -3.3);
  for (const x of [-6.6, -3.3, 0, 3.3, 6.6]) add(new THREE.BoxGeometry(.2, 3.6, .2), white, x, 1.95, -2.15);
  add(new THREE.BoxGeometry(13.4, .1, .08), white, 0, 1.05, -2.15); add(new THREE.BoxGeometry(13.4, .08, .08), white, 0, .55, -2.15);
  // windows with warm light + door
  const glow = new THREE.MeshBasicMaterial({ color: 0xffc46a, fog: false }); disp.push(glow);
  for (const x of [-4.5, 4.5]) { add(new THREE.BoxGeometry(1.6, 1.2, .05), glow, x, 2.2, -4.38); add(new THREE.BoxGeometry(1.8, .1, .08), white, x, 2.85, -4.36); add(new THREE.BoxGeometry(1.8, .1, .08), white, x, 1.55, -4.36); }
  add(new THREE.BoxGeometry(1.2, 2.3, .06), woodD, 0, 1.45, -4.37);
  // string lights along the porch roof
  const bulbM = new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false }); disp.push(bulbM); const bulbG = G(new THREE.SphereGeometry(.06, 8, 6));
  for (let i = 0; i < 26; i++) { const x = -6.5 + i * .52; const b = new THREE.Mesh(bulbG, bulbM); b.position.set(x, 3.25 - Math.sin(i * .52 * 1.2) * .06 - ((i % 4) ? .05 : 0), -2.05); scene.add(b); }
  // fence + hay bales + barrels
  for (let x = -14; x <= 14; x += 1.6) { if (Math.abs(x) < 7.4) continue; add(new THREE.BoxGeometry(.14, 1.1, .14), wood, x, .55, -2.6); }
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(6.6, .1, .06), wood, s * 10.6, .9, -2.6); add(new THREE.BoxGeometry(6.6, .1, .06), wood, s * 10.6, .5, -2.6); }
  const hay = M(0xd9b45a), hayD = M(0xb8933e);
  const bale = (x, z, ry, y = .35) => { const b = add(new THREE.BoxGeometry(1.1, .7, .7), hay, x, y, z, ry); add(new THREE.BoxGeometry(.06, .72, .72), hayD, x + Math.cos(ry) * .3, y, z - Math.sin(ry) * .3, ry); add(new THREE.BoxGeometry(.06, .72, .72), hayD, x - Math.cos(ry) * .3, y, z + Math.sin(ry) * .3, ry); return b; };
  bale(-5.6, -1.2, .2); bale(-4.6, -1.5, -.1); bale(-5.1, -1.35, .05, 1.05); bale(5.4, -1.1, -.3); bale(6.4, -1.0, .15);
  const barrel = M(0x6b4428); for (const [x, z] of [[-7.4, .2], [7.3, .5]]) { add(new THREE.CylinderGeometry(.42, .42, 1, 14), barrel, x, .5, z); add(new THREE.TorusGeometry(.43, .03, 6, 18).rotateX(Math.PI / 2), woodD, x, .78, z); add(new THREE.TorusGeometry(.43, .03, 6, 18).rotateX(Math.PI / 2), woodD, x, .22, z); }
  // trees far back
  const leaf = M(0x2f4a2a), trunk = M(0x4a3020);
  for (const [x, z, s] of [[-12, -9, 1.3], [-8, -12, 1.6], [10, -10, 1.4], [14, -7, 1.1], [3, -14, 1.8], [-16, -4, 1.2], [17, -2, 1.3]]) { add(new THREE.CylinderGeometry(.18 * s, .25 * s, 2 * s, 7), trunk, x, s, z); add(new THREE.ConeGeometry(1.4 * s, 3.2 * s, 8), leaf, x, 3.2 * s, z); }
  // campfire just behind the lineup
  const fire = new THREE.Group(); fire.position.set(-2.3, 0, -1.25); scene.add(fire); // behind and left of the lineup so it never covers a player or the HUD
  const stone = M(0x7a7470); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const s = new THREE.Mesh(G(new THREE.DodecahedronGeometry(.16, 0)), stone); s.position.set(Math.cos(a) * .5, .1, Math.sin(a) * .5); s.rotation.set(a, a * 2, 0); fire.add(s); }
  for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(G(new THREE.CylinderGeometry(.06, .07, .8, 7)), woodD); l.rotation.z = Math.PI / 2; l.rotation.y = i * Math.PI / 4; l.position.y = .12; fire.add(l); }
  const flM = new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: .9, fog: false }); const flM2 = new THREE.MeshBasicMaterial({ color: 0xffe07a, transparent: true, opacity: .95, fog: false }); disp.push(flM, flM2);
  const fl = new THREE.Mesh(G(new THREE.ConeGeometry(.26, .75, 8)), flM); fl.position.y = .45; fire.add(fl); const fl2 = new THREE.Mesh(G(new THREE.ConeGeometry(.14, .45, 8)), flM2); fl2.position.y = .36; fire.add(fl2);
  const fireL = new THREE.PointLight(0xff8a3a, 6, 9, 1.6); fireL.position.set(0, .9, 2.2); scene.add(fireL);
  // soft blob shadow texture for players
  const blobT = canvasTex((g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, 64, 64); disp.push(blobT);
  const blobM = new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false }); disp.push(blobM); const blobG = G(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2));
  const tick = t => { const f = 1 + Math.sin(t * 17) * .08 + Math.sin(t * 7.3) * .06; fl.scale.set(1, f, 1); fl2.scale.set(1, 2 - f, 1); fl.rotation.y = t * 2; fireL.intensity = 5.2 + Math.sin(t * 13) * .6 + Math.sin(t * 5.1) * .5; };
  return { tick, blob: () => { const b = new THREE.Mesh(blobG, blobM); b.renderOrder = 2; return b; }, dispose: () => disp.forEach(d => { try { d.dispose(); } catch (e) { /* ignore */ } }) };
}

async function mkAvatar(lk, { local: isLocal = false } = {}) { // same rules as the town (town.js mkAvatar), incl. AQG-121 equipped cosmetics
  const raw = lk ? Object.assign({}, lk, lk.acc ? { acc: Object.assign({}, lk.acc) } : {}) : {};
  const L0 = isLocal ? withShopBag(raw) : raw; const bare = !L0.exclusive && !L0.skin && !L0.v; const storyDefault = L0.exclusive === 'skin.keem_story' && !isKeemCustomLook(L0);
  let L = L0; try { L = applyCosLook(L0, storyDefault || bare) || L0; } catch (e) { console.warn('[waiting room] cosmetics', e); }
  let av = null; if (storyDefault || bare) { try { av = await makeKeemChar(bare ? null : L); } catch (e) { console.warn('[waiting room] keem', e); } }
  if (!av) { const base = L.base || 'mp_m1'; const tpl = await loadBase(base); av = new Avatar(tpl); try { dress(av, Object.assign({ base }, L, { exclusive: undefined })); } catch (e) { console.warn('[waiting room] dress', e); } try { av.motion = await makeMotion(av); } catch (e) { console.warn('[waiting room] motion', e); } if (L.exclusive === 'skin.keem_story') av.isKeem = true; }
  try { const { applyBackBag } = await import('./bagWear.js'); await applyBackBag(av, L); } catch (e) { /* bag optional */ }
  try { const tk = (storyDefault || bare) ? cosStoryTints(L.cos) : {}; if (Object.keys(tk).length && av.skin) applyStoryTints(av, { sk: Object.assign(storyTints(L), tk) }); av._cos = L.cos || null; } catch (e) { console.warn('[waiting room] cosmetics tint', e); }
  return av;
}
const el = (t, cls, html) => { const e = document.createElement(t); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const blockedHook = (uid, name) => { try { if (window.__atqIsBlocked) return !!window.__atqIsBlocked(uid, name); const a = JSON.parse(localStorage.getItem('atq.mp.blocked') || '[]'); return Array.isArray(a) && a.some(x => x && (x === uid || x === name || x.uid === uid || x.name === name)); } catch (e) { return false; } };

/**
 * Open the waiting room. Resolves { action: 'start', look, inProgress } or { action: 'leave' }.
 * opts: { room, title, look, local, created, charId, customize(look) -> Promise<look|null>, uid, mission }
 */
export function openWaitingRoom(opts) {
  return new Promise(resolve => { run(opts, resolve).catch(e => { console.warn('[waiting room] failed, going straight in:', e); resolve({ action: 'start', look: opts.look, error: String(e && e.message || e) }); }); });
}

async function run({ room, title, look, local = false, created = false, customize = null, uid = null, mission = null }, resolve) {
  if (!document.getElementById('wroom-css')) { const s = document.createElement('style'); s.id = 'wroom-css'; s.textContent = CSS + '\n' + BADGE_CSS; document.head.append(s); } ensureCheckCss();
  try { window.__atq && window.__atq.hideLoading && window.__atq.hideLoading(); } catch (e) { /* ignore */ }
  const code = codeOfRoom(room);
  const isPH = !code && /^(w-ph|test-ph|w-test-ph)/i.test(String(room || '')); // v1.9.241: Prop Hunt Quick Match rooms are hidden from the World Lobby; players join from Prop Hunt > Quick Match
  const root = el('div'); root.id = 'wroom'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Room waiting lobby');
  const canvas = el('canvas', 'wr3d'); const tags = el('div', 'wrtags');
  const top = el('div', 'wrtop'); const leaveB = el('button', 'wrleave', '‹ Leave Room'); leaveB.type = 'button';
  const mid = el('div', 'wrmid'); const codeBox = el('div', 'wrcode' + (code ? '' : ' pub'));
  if (code) codeBox.innerHTML = `<div><div class="l">Room code</div><b>${code}</b></div><div class="btns"><button type="button" class="wrcopy" aria-label="Copy room code ${code}">Copy Code</button><button type="button" class="wrinvb">Invite</button></div>`;
  else codeBox.innerHTML = `<div><div class="l">${mission ? 'Co-op room' : 'Public room'}</div><b>${esc(title || 'Quiet Falls')}</b></div><div class="btns"><button type="button" class="wrinvb">Invite</button></div>`;
  const sub = el('div', 'wrsub', code ? 'Send this code to friends · Waiting for the host to start' : (isPH ? 'Open Prop Hunt match · Players join from Quick Match' : 'Listed in the World Lobby') + ' · Waiting for the host to start');
  mid.append(codeBox, sub);
  const right = el('div', 'wrright'); const count = el('div', 'wrcount', '1 / 8'); const voiceSlot = el('div', 'wrvoice'); right.append(count, voiceSlot);
  top.append(leaveB, mid, right);
  const chat = el('div', 'wrchat'); const feed = el('div', 'wrfeed'); feed.setAttribute('aria-live', 'polite');
  const form = el('form', 'wrin', '<input type="text" maxlength="100" placeholder="Say something…" aria-label="Room chat" enterkeyhint="send" autocomplete="off"><button type="submit">Send</button>');
  chat.append(feed, form); const inp = form.querySelector('input');
  const acts = el('div', 'wracts'); const custB = el('button', 'wrcust', 'Customize'); const danceB = el('button', 'wrdance', 'Dance'); const readyB = el('button', 'wrready', 'Ready'); const startB = el('button', 'wrstart', 'Start Match'); const hint = el('div', 'wrhint', '');
  [custB, danceB, readyB, startB].forEach(b => { b.type = 'button'; }); acts.append(hint, custB, danceB, readyB, startB);
  const pick = el('div', 'wrpick hidden', '<div class="t">Dance</div>' + WR_DANCES.map(d => `<button type="button" data-em="${d.id}">${esc(d.label)}</button>`).join('') + '<button type="button" class="stop" data-em="">Stop</button>');
  const list = el('div', 'wrlist'); list.setAttribute('aria-label', 'Players in this room');
  const cdBox = el('div', 'wrcd hidden'); cdBox.setAttribute('aria-live', 'assertive');
  const curtain = el('div', 'wrcurtain', created ? 'Opening your room…' : 'Joining room…');
  const credit = el('div', 'wrcredit', 'After the Quiet · Lone Keem Studios');
  root.append(canvas, tags, list, cdBox, top, chat, acts, pick, credit, curtain); document.body.append(root);
  const stopKeys = e => e.stopPropagation(); root.addEventListener('keydown', stopKeys); root.addEventListener('keyup', stopKeys);

  // ---- state ----
  look = withShopBag(withCos(look) || {}); const me = { id: rid(), name: cleanName(look && look.name), look, ready: false, at: Date.now(), cr: created ? 1 : 0, em: '', uid, rk: myLv() || 1, ct: cleanTag(look && look.clan && look.clan.tag), role: null };
  const peers = new Map(); // id -> { id, name, look, ready, at, cr, em, seen, uid }
  let closed = false, started = false, heardWr = false, lookSig = '', lookAt = 0, cd = null; // cd = { end, by, iv, to } while the Start Match countdown runs
  const hostId = () => { const all = [me, ...peers.values()]; all.sort((a, b) => (b.cr | 0) - (a.cr | 0) || (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1)); return all[0].id; };
  const amHost = () => hostId() === me.id;
  const tp = await openTp('atq-wr-' + room, local);
  const stats = { sent: 0, recv: 0, t0: performance.now() };
  const send = m => { if (closed) return; stats.sent++; tp.send(Object.assign({ id: me.id }, m)); };
  const listeners = new Set(); let api = null;
  const hello = (to, full, need) => { const sig = JSON.stringify(me.look || null); const now = performance.now(); const withLook = !!(full || to || sig !== lookSig || now - lookAt > 20000); me.rk = myLv() || me.rk || 1; const m = { k: 'hi', name: me.name, ready: me.ready ? 1 : 0, at: me.at, cr: me.cr, em: me.em || '', uid: me.uid || null, rk: me.rk || 0, ct: me.ct || '' }; if (to) m.to = to; if (need) m.need = 1; if (withLook) { m.look = me.look; if (!to) { lookSig = sig; lookAt = now; } } send(m); };

  // ---- 3D ----
  const renderer = new THREE.WebGLRenderer(previewRendererOpts({ canvas }));
  guardPreviewCanvas(canvas);
  renderer.setPixelRatio(previewPixelRatio(1.5)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(38, 1, .1, 120); const world = buildScene(scene);
  const figs = new Map(); // id -> { av, P, blob, tag, x, gen, sig }
  const resize = () => { const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); layout(); };
  function order() { const h = hostId(); return [me, ...peers.values()].sort((a, b) => (a.id === h ? -1 : b.id === h ? 1 : 0) || (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1)); }
  function layout() {
    const list = order(); const n = list.length; const gap = n <= 2 ? 1.25 : n <= 4 ? 1.1 : .95;
    list.forEach((p, i) => { const f = figs.get(p.id); if (f) { f.tx = (i - (n - 1) / 2) * gap; f.tz = -Math.abs(i - (n - 1) / 2) * .12; } });
    const span = Math.max(1, (n - 1) * gap + 1.2); const aspect = cam.aspect || 2; const vfov = cam.fov * Math.PI / 180;
    const distW = (span / 2) / (Math.tan(vfov / 2) * aspect) / .62; const dist = Math.max(5.9, distW);
    // feet low in the frame (between the chat and the buttons), heads + tags in the middle band, clear of the top bar
    cam.position.set(0, 1.7 + dist * .03, dist); cam.lookAt(0, 1.38, 0);
    count.textContent = n + ' / 8';
  }
  async function ensureFig(p) {
    const sig = JSON.stringify(p.look || null); let f = figs.get(p.id);
    if (f && f.sig === sig) return; if (!f) { f = { x: 0, z: 0, tx: 0, tz: 0, gen: 0, tag: el('div', 'wrtag') }; f.x = null; figs.set(p.id, f); tags.append(f.tag); layout(); }
    f.sig = sig; const g = ++f.gen; let av = null;
    try { av = await mkAvatar(p.look, { local: p.id === me.id }); } catch (e) { console.warn('[waiting room] avatar', e); return; }
    if (closed || g !== f.gen || !figs.has(p.id)) { try { av.dispose && av.dispose(); } catch (e) { /* ignore */ } return; }
    const old = f.av; f.av = av; f.P = av.motion || av; f.baseS = av.root.scale.x || 1; scene.add(av.root); if (!f.blob) { f.blob = world.blob(); scene.add(f.blob); }
    if (old) { scene.remove(old.root); try { old.dispose && old.dispose(); } catch (e) { /* ignore */ } f.pop = 1; }
    if (f.x == null) { f.x = f.tx; f.z = f.tz; }
    av.root.position.set(f.x, 0, f.z); av.root.rotation.y = 0;
    f.hb = null; try { av.root.traverse(o => { if (!f.hb && o.isBone && /^head$/i.test(o.name)) f.hb = o; }); } catch (e) { /* no rig */ } // tags follow the head bone (also while dancing)
    try { f.P.play && f.P.play('Idle_Loop', { force: true, fade: 0 }); } catch (e) { /* ignore */ }
  }
  function dropFig(id) { const f = figs.get(id); if (!f) return; figs.delete(id); f.gen++; try { f.tag.remove(); } catch (e) { /* ignore */ } if (f.av) { scene.remove(f.av.root); try { f.av.dispose && f.av.dispose(); } catch (e) { /* ignore */ } } if (f.blob) scene.remove(f.blob); layout(); }
  const v3 = new THREE.Vector3();
  function drawTags() {
    const h = hostId(); const w = root.clientWidth, hh = root.clientHeight;
    for (const p of [me, ...peers.values()]) {
      const f = figs.get(p.id); if (!f) continue; const isH = p.id === h;
      const ct = cleanTag(p.ct || (p.look && p.look.clan && p.look.clan.tag));
      const bd = badgeHTML(lvOf(p)) + (ct ? `<span class="ct">[${esc(ct)}]</span>` : '');
      const html = (isH ? `<div class="crown">${CROWN}</div>` : '') + `<div class="bd">${bd}</div>` + `<div class="nm"><span class="t">${esc(p.name)}${p.id === me.id ? ' (You)' : ''}</span>${checkHTML(p.role)}</div>` + (isH ? '<div class="st host">HOST</div>' : p.ready ? '<div class="st rdy">✓ READY</div>' : '<div class="st wait">NOT READY</div>');
      if (f._html !== html) { f.tag.innerHTML = html; f._html = html; f.tag.classList.toggle('me', p.id === me.id); f.tag.dataset.id = p.id; f.tag.dataset.host = isH ? '1' : ''; f.tag.dataset.ready = p.ready ? '1' : ''; f.tag.dataset.rk = p.rk || ''; f.tag.dataset.ct = ct; f.tag.dataset.role = p.role || ''; }
      if (f.hb && f.av) { f.hb.getWorldPosition(v3); v3.y += .36 * (f.baseS || 1); } else v3.set(f.x == null ? f.tx : f.x, 1.6 * (f.baseS || 1), f.z == null ? f.tz : f.z); v3.project(cam);
      f.tag.style.left = ((v3.x + 1) / 2 * w).toFixed(1) + 'px'; f.tag.style.top = ((1 - v3.y) / 2 * hh).toFixed(1) + 'px'; f.tag.style.opacity = f.av ? '1' : '.6';
    }
  }
  // player list (left): level badge for everyone, [CLAN], name, staff check, host / ready
  function drawList() {
    const h = hostId(); const rows = order().map(p => { const ct = cleanTag(p.ct || (p.look && p.look.clan && p.look.clan.tag)); return `<div class="r${p.id === me.id ? ' me' : ''}" data-id="${esc(p.id)}" data-lv="${lvOf(p)}">${badgeHTML(lvOf(p))}${ct ? `<span class="ct">[${esc(ct)}]</span>` : ''}<span class="n">${esc(p.name)}</span>${checkHTML(p.role)}${p.id === h ? '<span class="s host">HOST</span>' : p.ready ? '<span class="s rdy">READY</span>' : '<span class="s wait">WAIT</span>'}</div>`; }).join('');
    const html = `<div class="h">Players ${peers.size + 1} / 8</div>` + rows; if (list._html !== html) { list.innerHTML = html; list._html = html; }
  }
  // ---- UI state ----
  function refreshUI() {
    const host = amHost(); const n = peers.size + 1; const ready = [...peers.values()].filter(p => p.ready && p.id !== hostId()).length + (me.ready && !host ? 1 : 0); const others = n - 1;
    startB.classList.toggle('hidden', !host); readyB.classList.toggle('hidden', host);
    startB.classList.toggle('cd', !!cd); startB.textContent = cd ? 'Cancel Start' : 'Start Match'; startB.classList.toggle('glow', !cd && host && others > 0 && ready === others);
    readyB.classList.toggle('on', me.ready); readyB.textContent = me.ready ? '✓ Ready' : 'Ready';
    hint.textContent = cd ? 'Match starting…' : host ? (others ? `${ready} / ${others} ready · tap Start Match` : 'Invite friends, then tap Start') : (me.ready ? 'Waiting for the host…' : 'Tap Ready when you are set');
    try { root.style.setProperty('--wracts-h', Math.ceil(acts.offsetHeight || 150) + 'px'); } catch (e) { /* ignore */ }
    sub.textContent = (code ? 'Send this code to friends · ' : (isPH ? 'Open Prop Hunt match · Players join from Quick Match' : 'Listed in the World Lobby') + ' · ') + (host ? 'You are the host' : 'Waiting for the host to start');
    pick.querySelectorAll('button').forEach(b => b.classList.toggle('on', !!b.dataset.em && b.dataset.em === me.em));
  }
  function sys(text) { line(null, text); }
  function line(name, text) { const d = el('div', name ? '' : 'sys'); d.innerHTML = name ? `<b>${esc(name)}:</b> ${esc(text)}` : esc(text); feed.append(d); while (feed.children.length > 6) feed.firstChild.remove(); }
  // ---- staff checks: roles only from the server (mp_staff_badges / mp_my_status), never from a broadcast ----
  function resolveRole(p) {
    p.roleFor = p.uid; const uid = p.uid;
    import('./mod.js').then(M => rolesFor([uid], M.staffBadges)).then(map => { if (p.uid === uid) { p.role = (map && map[uid]) || null; } }).catch(() => {});
  }
  // ---- Start Match countdown (host-driven; everyone shows 3-2-1; the host sends 'start' at zero) ----
  function sendStart() { send({ k: 'start', at: Date.now() }); setTimeout(() => { if (!closed) send({ k: 'start', at: Date.now() }); }, 150); go(true); }
  function startCountdown(by, n) {
    if (cd) clearCd(); const end = performance.now() + n * 1000; cd = { by, end, n, iv: 0, to: 0 };
    const draw = () => { if (!cd) return; const left = Math.max(0, Math.ceil((cd.end - performance.now()) / 1000)); if (left !== cd.shown) { cd.shown = left; cdBox.innerHTML = left > 0 ? `<b>${left}</b><span>Match starting</span>` : '<b>GO!</b><span>Heading into Quiet Falls</span>'; } };
    cdBox.classList.remove('hidden'); draw(); cd.iv = setInterval(draw, 100);
    if (by === me.id) cd.to = setTimeout(() => { if (cd && cd.by === me.id && amHost()) { clearCd(true); sendStart(); } }, n * 1000);
    else cd.to = setTimeout(() => { if (cd && cd.by === by && !started) stopCountdown(); }, n * 1000 + 6000); // host never sent 'start'
    sys(by === me.id ? 'Starting the match in ' + n + '…' : 'The host is starting the match!'); refreshUI();
  }
  function clearCd(keepBox) { if (!cd) return; clearInterval(cd.iv); clearTimeout(cd.to); cd = null; if (!keepBox) { cdBox.classList.add('hidden'); cdBox.innerHTML = ''; } }
  function stopCountdown(msg) { clearCd(); if (msg) sys(msg); refreshUI(); }
  const fire = (type, extra) => { try { window.dispatchEvent(new CustomEvent(type, { detail: Object.assign({ channel: api, room, peers, hostEl: voiceSlot }, extra || {}) })); } catch (e) { /* ignore */ } };

  // ---- messages ----
  tp.onmessage = m => {
    if (closed || !m || m.id === me.id || (m.to && m.to !== me.id)) return; stats.recv++;
    let p = peers.get(m.id);
    if (m.k === 'hi') {
      heardWr = true; const fresh = !p; if (!p) { p = { id: m.id }; peers.set(m.id, p); }
      p.name = cleanName(m.name); p.ready = !!m.ready; p.at = +m.at || Date.now(); p.cr = m.cr ? 1 : 0; p.uid = m.uid || null; p.seen = performance.now(); p.em = String(m.em || '').slice(0, 20); p.rk = netLv(m.rk); p.ct = cleanTag(m.ct); if (p.uid && p.roleFor !== p.uid) resolveRole(p);
      if (m.look) p.look = m.look; if (fresh || m.need) hello(m.id, true); if (fresh && ui) sys(p.name + ' joined the room');
      if (p.look) ensureFig(p); else if (fresh) send({ k: 'hi', to: m.id, need: 1, name: me.name, ready: me.ready ? 1 : 0, at: me.at, cr: me.cr, em: me.em, uid: me.uid, look: me.look });
      layout(); refreshUI(); if (fresh && ui) fire('atq:waiting-room-peer', { peer: p });
    } else if (!p) { if (m.k !== 'bye') send({ k: 'hi', to: m.id, need: 1, name: me.name, ready: me.ready ? 1 : 0, at: me.at, cr: me.cr, em: me.em, uid: me.uid, look: me.look }); }
    else if (m.k === 'chat') { p.seen = performance.now(); const t = cleanText(m.text); if (t && !blockedHook(p.uid, p.name) && !(ui && ui.muted && ui.muted.has(p.id))) line(p.name, t); }
    else if (m.k === 'em') { p.seen = performance.now(); p.em = String(m.em || '').slice(0, 20); }
    else if (m.k === 'rdy') { p.seen = performance.now(); p.ready = !!m.on; refreshUI(); }
    else if (m.k === 'start') { if (m.id === hostId()) go(false); }
    else if (m.k === 'cd') { p.seen = performance.now(); if (m.id === hostId() && !started) startCountdown(m.id, Math.max(1, Math.min(5, +m.n || COUNTDOWN))); }
    else if (m.k === 'cdx') { if (cd && cd.by === m.id) stopCountdown('The host cancelled the start.'); }
    else if (m.k === 'bye') { peers.delete(m.id); if (cd && cd.by === m.id) stopCountdown('The host left, start cancelled.'); dropFig(m.id); sys(p.name + ' left the room'); refreshUI(); fire('atq:waiting-room-peer-left', { peer: p }); }
    if (m.k === 'x') listeners.forEach(fn => { try { fn(m.d, m.id); } catch (e) { /* ignore */ } });
  };
  let ui = null;

  // ---- in progress? (joiners only) ----
  hello(null, true, true);
  if (!created) {
    const r = await probeRoom(room, local, () => heardWr);
    if (r === 'town' && !heardWr) { finish({ action: 'start', look: me.look, inProgress: true }); return; }
  }
  ui = { muted: new Set() };
  curtain.classList.add('go'); setTimeout(() => curtain.remove(), 400);
  ensureFig(me); layout(); refreshUI();
  import('./mod.js').then(M => M.myStatus()).then(st => { if (!closed && st && st.role) { me.role = (st.role === 'admin' || st.role === 'moderator') ? st.role : null; } }).catch(() => {});
  sys(created ? (code ? 'Room open! Share code ' + code + ' with friends.' : 'Room open! Players can join from ' + (isPH ? 'Prop Hunt > Quick Match.' : 'the World Lobby.')) : 'You joined the room.');

  // ---- actions ----
  const copyB = codeBox.querySelector('.wrcopy');
  if (copyB) copyB.onclick = async () => { const ok = await copyText(code); copyB.textContent = ok ? 'Copied ✓' : 'Copy failed'; copyB.classList.toggle('ok', ok); setTimeout(() => { copyB.textContent = 'Copy Code'; copyB.classList.remove('ok'); }, 1600); };
  let lastChat = 0;
  form.onsubmit = async e => {
    e.preventDefault(); const t = cleanText(inp.value); if (!t) return; const now = performance.now(); if (now - lastChat < CHAT_GAP) return; lastChat = now;
    try { const f = FILTER['./filter.js']; if (f) { const mod = await f(); const sev = mod.chatSeverity && mod.chatSeverity(t); if (sev) { sys(sev === 'severe' ? 'That message was blocked.' : 'Keep it friendly. That message was blocked.'); inp.value = ''; return; } } } catch (x) { /* filter optional */ }
    inp.value = ''; line(me.name, t); send({ k: 'chat', text: t });
  };
  const setDance = id => { me.em = id || ''; send({ k: 'em', em: me.em }); refreshUI(); };
  danceB.onclick = () => { pick.classList.toggle('hidden'); root.classList.toggle('pickopen', !pick.classList.contains('hidden')); };
  pick.onclick = e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.em || ''; setDance(id === me.em ? '' : id); if (!id) { pick.classList.add('hidden'); root.classList.remove('pickopen'); } };
  readyB.onclick = () => { me.ready = !me.ready; send({ k: 'rdy', on: me.ready ? 1 : 0 }); refreshUI(); };
  startB.onclick = () => {
    if (!amHost() || started) return;
    if (cd) { send({ k: 'cdx' }); stopCountdown('Start cancelled.'); return; }
    if (!peers.size) { sendStart(); return; } // alone: no one to count down for
    send({ k: 'cd', n: COUNTDOWN }); startCountdown(me.id, COUNTDOWN);
  };
  leaveB.onclick = () => { if (cd && cd.by === me.id) send({ k: 'cdx' }); finish({ action: 'leave' }); };
  // ---- Invite panel: share the code / room, and send game invites to friends (signed-in) ----
  let inv = null;
  const shareText = () => code ? `Join my After the Quiet room! Code: ${code} (World Lobby → Join with Code)` : `Join my After the Quiet game "${title || 'Quiet Falls'}" in ${isPH ? 'Prop Hunt > Quick Match' : 'the World Lobby'}!`;
  async function shareRoom(btn) {
    const text = shareText(); let ok = false;
    try { if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) { const { Share } = await import('@capacitor/share'); await Share.share({ title: 'After the Quiet', text, dialogTitle: 'Invite friends' }); ok = true; } } catch (e) { ok = !!(e && /cancel/i.test(e.message || '')); }
    if (!ok) try { if (navigator.share && !window.__atqNoShare) { await navigator.share({ title: 'After the Quiet', text }); ok = true; } } catch (e) { ok = !!(e && e.name === 'AbortError'); }
    if (!ok) { ok = await copyText(code || text); if (btn) { btn.textContent = ok ? 'Copied ✓' : 'Copy failed'; setTimeout(() => { if (btn.isConnected) btn.textContent = code ? 'Share Code' : 'Share Room'; }, 1600); } }
  }
  function closeInv() { if (inv) { inv.remove(); inv = null; } }
  async function openInv() {
    if (inv) { closeInv(); return; } pick.classList.add('hidden'); root.classList.remove('pickopen');
    inv = el('div', 'wrinv'); inv.setAttribute('role', 'dialog'); inv.setAttribute('aria-label', 'Invite friends');
    inv.innerHTML = `<div class="box"><div class="hd"><b>Invite Friends</b><button type="button" class="x" aria-label="Close">✕</button></div>${code ? `<div class="cd">Room code <b>${code}</b></div>` : `<div class="cd">${esc(title || 'Quiet Falls')} · listed in ${isPH ? 'Prop Hunt > Quick Match' : 'the World Lobby'}</div>`}<button type="button" class="share">${code ? 'Share Code' : 'Share Room'}</button><div class="fl"><div class="note">Loading friends…</div></div></div>`;
    root.append(inv); const box = inv; const fl = inv.querySelector('.fl');
    inv.onclick = e => { if (e.target === box) closeInv(); }; inv.querySelector('.x').onclick = closeInv; inv.querySelector('.share').onclick = e => shareRoom(e.currentTarget);
    let d = null; try { const { getUser } = await import('./online.js'); const u = await getUser().catch(() => null); if (!u) d = { signed_in: false }; else { const F = await import('./friends.js'); d = await F.listFriends(); } } catch (e) { d = { error: e && e.message }; }
    if (inv !== box) return;
    const fr = (d && Array.isArray(d.friends)) ? d.friends.slice().sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || String(a.name).localeCompare(String(b.name))) : [];
    if (!d || d.signed_in === false || (d.error && !fr.length)) { fl.innerHTML = `<div class="note">${d && d.signed_in === false ? 'Sign in with Google in the World Lobby to invite friends.' : 'Friends list is not available right now.'}<br>Share the ${code ? 'code' : 'room'} instead.</div>`; return; }
    if (!fr.length) { fl.innerHTML = '<div class="note">No friends yet. Add friends from the Friends tab in the World Lobby.</div>'; return; }
    const here = new Set([...peers.values()].map(p => p.uid).filter(Boolean));
    fl.innerHTML = fr.slice(0, 50).map(f => `<div class="fr"><div class="w"><b>${esc(f.name || 'Survivor')}${f.clan_tag ? ` <span style="color:#9fd8ff">[${esc(cleanTag(f.clan_tag))}]</span>` : ''}</b><i class="${f.online ? 'on' : ''}">${here.has(f.id) ? 'In this room' : f.online ? 'Online' : 'Offline'}</i></div><button type="button" data-uid="${esc(f.id)}"${here.has(f.id) ? ' disabled' : ''}>${here.has(f.id) ? 'Here' : 'Invite'}</button></div>`).join('');
    fl.querySelectorAll('button[data-uid]').forEach(b => b.onclick = async () => {
      b.disabled = true; b.textContent = 'Sending…';
      try { const F = await import('./friends.js'); await F.sendGameInvite(b.dataset.uid, room, title || null); b.textContent = 'Sent ✓'; }
      catch (e) { b.disabled = false; b.textContent = 'Retry'; sys((e && e.message) || 'Could not send the invite.'); }
    });
  }
  codeBox.querySelectorAll('.wrinvb').forEach(b => { b.onclick = openInv; });
  let custBusy = false; let paused = false;
  const setLook = async (L, why) => { if (!L) return false; L = Object.assign({}, withCos(L), { name: me.name, clan: (me.look && me.look.clan) || L.clan }); if (JSON.stringify(L) === JSON.stringify(me.look)) return false; me.look = L; me.ct = cleanTag(L.clan && L.clan.tag) || me.ct; hello(); await ensureFig(me); if (why !== 'quiet') sys('You updated your character.'); return true; };
  custB.onclick = async () => {
    if (custBusy || !customize) { if (!customize) sys('Customizing is not available here.'); return; } custBusy = true; paused = true; root.style.visibility = 'hidden';
    try { const L = await customize(me.look); if (L) await setLook(L); } catch (e) { console.warn('[waiting room] customize', e); } finally { custBusy = false; paused = false; root.style.visibility = ''; resize(); }
  };

  // ---- loop ----
  let last = performance.now(), t = 0, raf = 0;
  const helloIv = setInterval(() => { hello(); const now = performance.now(); for (const [id, p] of peers) if (now - (p.seen || 0) > GONE_MS) { peers.delete(id); if (cd && cd.by === id) stopCountdown('The host disconnected, start cancelled.'); dropFig(id); sys(p.name + ' disconnected'); refreshUI(); } }, HELLO_MS);
  function frame() {
    if (closed) return; raf = requestAnimationFrame(frame); if (paused) return;
    const now = performance.now(); const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
    world.tick(t);
    for (const p of [me, ...peers.values()]) {
      const f = figs.get(p.id); if (!f || !f.av) continue;
      f.x += (f.tx - f.x) * Math.min(1, dt * 5); f.z += (f.tz - f.z) * Math.min(1, dt * 5);
      f.av.root.position.set(f.x, 0, f.z); f.av.root.rotation.y = Math.sin(t * .5 + f.tx) * .06;
      if (f.pop) { f.pop = Math.max(0, f.pop - dt * 3); const s = 1 + Math.sin(f.pop * Math.PI) * .08; f.av.root.scale.setScalar(s * (f.baseS || 1)); }
      if (f.blob) f.blob.position.set(f.x, .02, f.z);
      try { driveRemote(f.P, dt, { spd: 0, f: 0, em: p.em || '' }); } catch (e) { /* anim */ }
      try { f.av.update && f.av.update(dt); } catch (e) { /* ignore */ }
    }
    drawTags(); drawList(); renderer.render(scene, cam);
  }
  addEventListener('resize', resize); resize(); frame();

  // ---- voice-chat / test hook ----
  api = {
    room, code, me, peers, hostEl: voiceSlot, root, stats,
    isHost: amHost, hostId, send: (d) => send({ k: 'x', d }), on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    setLook: L => setLook(L), dance: id => setDance(id), ready: on => { if (!!on !== me.ready) readyB.click(); }, start: () => startB.click(), leave: () => leaveB.click(), invite: () => openInv(), countdown: () => cd && { by: cd.by, left: Math.max(0, (cd.end - performance.now()) / 1000) },
    chat: text => { inp.value = text; form.requestSubmit ? form.requestSubmit() : form.onsubmit(new Event('submit')); }, mute: id => ui.muted.add(id),
    figs: () => [...figs.entries()].map(([id, f]) => ({ id, ready: !!f.av, x: f.x, em: (id === me.id ? me.em : (peers.get(id) || {}).em) || '', anim: f.P && f.P.curName || '' })),
    rate: () => { const s = (performance.now() - stats.t0) / 1000 || 1; return { sentPerSec: +(stats.sent / s).toFixed(2), recvPerSec: +(stats.recv / s).toFixed(2) }; },
  };
  window.__atqWaitingRoom = api; fire('atq:waiting-room-enter');

  function go(mine) { if (started) return; started = true; sys(mine ? 'Starting the game…' : 'The host started the game!'); const c = el('div', 'wrcurtain', 'Heading into Quiet Falls…'); c.style.opacity = '0'; root.append(c); requestAnimationFrame(() => { c.style.opacity = '1'; }); setTimeout(() => finish({ action: 'start', look: me.look }), 650); }
  function finish(res) {
    if (closed) return; closed = true; try { if (res.action === 'leave' || res.inProgress) tp.send({ k: 'bye', id: me.id }); } catch (e) { /* ignore */ }
    try { clearCd(true); } catch (e) { /* ignore */ } try { clearInterval(helloIv); } catch (e) { /* ignore */ } try { cancelAnimationFrame(raf); } catch (e) { /* ignore */ } removeEventListener('resize', resize);
    // let the host's 'start' go out before the channel closes
    setTimeout(() => { try { tp.close(); } catch (e) { /* ignore */ } }, res.action === 'start' ? 500 : 0);
    for (const id of [...figs.keys()]) dropFig(id); try { world.dispose(); } catch (e) { /* ignore */ } try { disposeRenderer(renderer, canvas, scene); } catch (e) { /* ignore */ }
    root.remove(); if (window.__atqWaitingRoom === api) delete window.__atqWaitingRoom; if (ui) fire('atq:waiting-room-leave', { action: res.action });
    resolve(res);
  }
}
