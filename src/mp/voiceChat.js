// Multiplayer voice chat (AQG voice): free peer-to-peer WebRTC audio between players in the same room.
// - Signaling rides the room's existing Net events (Supabase Realtime broadcast online, BroadcastChannel in local/test rooms):
//   vc_state (my mic on/off, sent only on change or to a newcomer), vc_offer / vc_answer (one each per connection), vc_ice (candidates batched every 300 ms).
//   Audio itself never touches Supabase. Speaking is detected locally from each received stream, so talking costs zero messages.
// - Public Google STUN only (no TURN server): works on Wi-Fi / most mobile networks; strict carrier NATs may not connect.
// - Muted by default. Mic On asks for the microphone; Mic Off releases it. Mute All silences every incoming voice.
// - Push-to-talk (drawer toggle, saved in atq.vc.ptt): the mic stays connected but only transmits while the mic pill is held (or V is held on a keyboard).
// - No mic / permission denied / unsupported WebView: the pill turns red (Mic Blocked) and listening still works; tapping it asks again.
// - Per player: Mute (local), Block (atq.blocked.v1, hides voice + chat), Report (mp_report -> Staff Reports queue).
// UI: #vcBar (mic pill + players pill) flows as the last row inside #hudTop (under the QUIET FALLS objective, grows down with it, never on the
//     locked #touch controls; quick-chat already avoids #hudTop). #vcPanel drawer + #vcReport reason picker live on <body> above the #touch layer.
//     Sizes use % (not vw) so the rotated portrait layout (html.atq-css-land) gets the landscape width.
import { fileReport, friendlyModError } from './mod.js';
import { isBlocked, blockPlayer, unblockPlayer, blockedList, BLOCK_API } from './blocklist.js';

export const VC_ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
export const VC_REASONS = [['voice_harassment', 'Voice Harassment'], ['hate_speech', 'Hate Speech'], ['spam', 'Spam'], ['cheating', 'Cheating']];
export const VC_MIC_CONSTRAINTS = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
const SPEAK_RMS = 0.035, SPEAK_HOLD = 380; // speaking threshold (0..1 RMS) and hold time (ms)
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIC_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg>';
const MIC_OFF_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M19 11h-2a5 5 0 0 1-.7 2.54l1.46 1.46A6.96 6.96 0 0 0 19 11zM15 11V5a3 3 0 0 0-5.94-.6L15 10.34V11zM4.27 3 3 4.27l6 6V11a3 3 0 0 0 4.52 2.58l1.65 1.65A5 5 0 0 1 7 11H5a7 7 0 0 0 6 6.92V21h2v-3.08a6.9 6.9 0 0 0 3.32-1.33L19.73 21 21 19.73z"/></svg>';
const PPL_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05A4.22 4.22 0 0 1 17 16.5V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>';
const SPK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05A4.47 4.47 0 0 0 16.5 12z"/></svg>';

let cssOn = false;
function css() {
  if (cssOn) return; cssOn = true; const st = document.createElement('style'); st.id = 'vcCss';
  st.textContent = `
#vcBar{position:fixed;z-index:13;display:flex;gap:5px;pointer-events:auto;left:calc(50% - 66px);top:calc(52px + env(safe-area-inset-top,0px))}
#hudTop>#vcBar{position:relative;left:auto;top:auto;z-index:auto;flex:none}
#hudTop>#vcBar button{height:24px}
#vcBar button{display:flex;align-items:center;gap:4px;height:26px;padding:0 9px;border-radius:13px;border:1px solid #ffffff38;background:rgba(14,16,22,.72);color:#e8ecef;font:700 11px system-ui;letter-spacing:.02em;cursor:pointer;box-shadow:0 2px 8px #0005;-webkit-tap-highlight-color:transparent}
#vcBar #vcMic.on{background:rgba(22,120,62,.9);border-color:#5ef08f;color:#fff}
#vcBar #vcMic.on.sp{box-shadow:0 0 0 2px #5ef08faa,0 0 12px #5ef08f}
#vcBar #vcMic.denied{background:rgba(120,30,30,.85);border-color:#ff8a8a}
#vcBar #vcMic.asking{opacity:.75}
#vcBar #vcMic.ptt{background:rgba(30,60,96,.88);border-color:#7cc4ff;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#vcBar #vcMic.ptt.held{background:rgba(22,120,62,.95);border-color:#5ef08f}
#vcBar #vcPpl .n{min-width:10px;text-align:center}
#vcBar #vcPpl.sp{border-color:#5ef08f;color:#9dffbe}
#vcBar #vcPpl.mall{color:#ffb3b3}
#vcPanel{position:fixed;z-index:60;display:none;left:50%;top:calc(82px + env(safe-area-inset-top,0px));transform:translateX(-50%);width:min(390px,62%);max-height:calc(100% - 92px);overflow:auto;box-sizing:border-box;padding:9px 10px 10px;border-radius:14px;background:rgba(14,16,22,.95);border:1px solid #ffffff2a;color:#e8ecef;font:600 12px system-ui;box-shadow:0 8px 28px #000a;pointer-events:auto;-webkit-overflow-scrolling:touch}
#vcPanel.on{display:block}
#vcPanel .vch{display:flex;align-items:center;gap:6px;margin-bottom:7px}
#vcPanel .vch b{font:800 13px system-ui;flex:1}
#vcPanel .vch .x{width:28px;height:28px;border-radius:14px;border:1px solid #ffffff30;background:#232833;color:#fff;font:700 14px system-ui;cursor:pointer}
#vcPanel .vctop{display:flex;gap:6px;margin-bottom:8px}
#vcPanel .vctop button{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;height:30px;border-radius:9px;border:1px solid #ffffff30;background:#232833;color:#e8ecef;font:700 11px system-ui;cursor:pointer}
#vcPanel .vctop button.on{background:#167a3e;border-color:#5ef08f}
#vcPanel .vctop button.warn{background:#7a2323;border-color:#ff8a8a}
#vcPanel .vcrow{display:flex;align-items:center;gap:6px;padding:6px 6px;border-radius:9px;background:#ffffff0d;margin-bottom:5px}
#vcPanel .vcrow .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:700 12px system-ui}
#vcPanel .vcrow .nm small{display:block;font:600 9px system-ui;color:#aab3bd}
#vcPanel .vcrow .ic{width:20px;height:20px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:#ffffff14;color:#8b949e;flex:none}
#vcPanel .vcrow .ic.sp{background:#1fae55;color:#fff;box-shadow:0 0 8px #5ef08f}
#vcPanel .vcrow .ic.live{color:#5ef08f}
#vcPanel .vcrow button{height:26px;padding:0 8px;border-radius:8px;border:1px solid #ffffff30;background:#232833;color:#e8ecef;font:700 10px system-ui;cursor:pointer;flex:none}
#vcPanel .vcrow button.act{background:#7a5a10;border-color:#ffd34a}
#vcPanel .vcrow button.blk{border-color:#ff8a8a88;color:#ffc2c2}
#vcPanel .vcrow button.rep{border-color:#ffd34a88;color:#ffe9a8}
#vcPanel .vcempty{padding:8px 4px;color:#aab3bd;font:600 11px system-ui;text-align:center}
#vcPanel .vclbl{margin:8px 2px 4px;font:800 10px system-ui;letter-spacing:.06em;color:#aab3bd;text-transform:uppercase}
#vcPanel .vcptt{display:flex;align-items:center;gap:8px;padding:6px 6px;margin-bottom:8px;border-radius:9px;background:#ffffff0d}
#vcPanel .vcptt span{flex:1;min-width:0;font:700 11px system-ui}
#vcPanel .vcptt span small{display:block;font:600 9px system-ui;color:#aab3bd}
#vcPanel .vcptt button{height:26px;min-width:52px;padding:0 10px;border-radius:13px;border:1px solid #ffffff30;background:#232833;color:#e8ecef;font:800 10px system-ui;cursor:pointer;flex:none}
#vcPanel .vcptt button.on{background:#1e3c60;border-color:#7cc4ff;color:#fff}
#vcPanel .vcnote{margin-top:6px;font:600 9px/1.3 system-ui;color:#8b949e}
#vcReport{position:fixed;inset:0;z-index:70;display:none;align-items:center;justify-content:center;background:#0008;pointer-events:auto}
#vcReport.on{display:flex}
#vcReport .box{width:min(330px,70%);box-sizing:border-box;padding:12px;border-radius:14px;background:#151922;border:1px solid #ffd34a55;color:#e8ecef;font:600 12px system-ui;box-shadow:0 10px 30px #000c}
#vcReport .box b{display:block;font:800 13px system-ui;margin-bottom:8px}
#vcReport .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#vcReport .grid button{height:34px;border-radius:9px;border:1px solid #ffd34a66;background:#2a2410;color:#ffe9a8;font:700 11px system-ui;cursor:pointer}
#vcReport .cancel{margin-top:8px;width:100%;height:30px;border-radius:9px;border:1px solid #ffffff30;background:#232833;color:#e8ecef;font:700 11px system-ui;cursor:pointer}
#vcReport .done{text-align:center;padding:8px 0;color:#9dffbe;font:700 12px system-ui}
#vcAudio{position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none}
`;
  document.head.appendChild(st);
}

/**
 * attachVoiceChat(api, opts)
 * opts: { net, root, toast, remotes (Map id -> remote), THREE, scene, room, myTag: () => sprite, myName: () => string, mount?: element }
 * Returns { onEvt(e, from) -> bool, close(), isBlockedPeer(id, uid, name), state() }.
 */
export function attachVoiceChat(api, o) {
  const { net } = o; const remotes = o.remotes || new Map(); const toast = o.toast || (() => {});
  css(); try { window.__atq = window.__atq || {}; window.__atq.blocked = BLOCK_API; } catch (e) { /* ignore */ }
  let pttSaved = false; try { pttSaved = localStorage.getItem('atq.vc.ptt') === '1'; } catch (e) { /* ignore */ }
  const S = { mic: 'off', ptt: pttSaved, held: false, muteAll: false, stream: null, track: null, peers: new Map(), lvl: 0, sp: false, spAt: 0, open: false, seen: new Set(), closed: false, stats: { sent: 0 } };
  let actx = null, localAn = null;
  const audioCtx = () => { if (actx) return actx; try { const C = window.AudioContext || window.webkitAudioContext; actx = new C(); } catch (e) { actx = null; } return actx; };
  const wake = () => { try { const c = audioCtx(); if (c && c.state === 'suspended') c.resume().catch(() => {}); } catch (e) { /* ignore */ } for (const p of S.peers.values()) if (p.audio && p.audio.paused && p.audio.srcObject) p.audio.play().catch(() => {}); };
  const onGesture = () => wake(); document.addEventListener('pointerdown', onGesture, true);
  const send = e => { S.stats.sent++; try { net.evt(e); } catch (err) { /* ignore */ } };
  const remoteOf = id => remotes.get(id) || null;
  const peerInfo = id => { const np = net.peers && net.peers.get(id); const r = remoteOf(id); return { uid: (r && r.uid) || (np && np.uid) || null, name: (r && r.name) || (np && np.name) || 'Survivor' }; };
  const blockedPeer = id => { const i = peerInfo(id); return isBlocked(i.uid, i.name); };
  const peer = id => { let p = S.peers.get(id); if (!p) { p = { id, pc: null, audio: null, an: null, buf: null, lvl: 0, sp: false, spAt: 0, mute: false, rmic: false, iceOut: [], iceIn: [], iceT: 0, nextTry: 0, offerAt: 0, state: 'idle', icon: null }; S.peers.set(id, p); } return p; };
  const amOfferer = id => String(net.id) < String(id);

  // ---------- audio out ----------
  let audioBox = document.getElementById('vcAudio'); if (!audioBox) { audioBox = document.createElement('div'); audioBox.id = 'vcAudio'; document.body.appendChild(audioBox); }
  const applyMute = p => { if (p.audio) p.audio.muted = !!(S.muteAll || p.mute || blockedPeer(p.id)); };
  function attachRemote(p, stream) {
    if (!p.audio) { p.audio = document.createElement('audio'); p.audio.autoplay = true; p.audio.setAttribute('playsinline', ''); p.audio.dataset.peer = p.id; audioBox.appendChild(p.audio); }
    if (p.audio.srcObject !== stream) { p.audio.srcObject = stream; applyMute(p); p.audio.play().catch(() => {}); }
    try { const c = audioCtx(); if (c) { if (p.src) try { p.src.disconnect(); } catch (e) { /* ignore */ } p.src = c.createMediaStreamSource(stream); p.an = c.createAnalyser(); p.an.fftSize = 512; p.buf = new Float32Array(p.an.fftSize); p.src.connect(p.an); } } catch (e) { p.an = null; }
  }
  const rms = (an, buf) => { try { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); } catch (e) { return 0; } };

  // ---------- peer connections ----------
  function closePeer(p, keepAudio) {
    try { p.pc && p.pc.close(); } catch (e) { /* ignore */ } p.pc = null; p.state = 'idle'; p.iceOut = []; p.iceIn = []; p.sp = false;
    try { p.src && p.src.disconnect(); } catch (e) { /* ignore */ } p.src = null; p.an = null;
    if (!keepAudio && p.audio) { try { p.audio.srcObject = null; p.audio.remove(); } catch (e) { /* ignore */ } p.audio = null; }
  }
  function makePc(p, offerer) {
    closePeer(p, true);
    const pc = new RTCPeerConnection({ iceServers: VC_ICE }); p.pc = pc; p.state = 'connecting'; p.offerAt = performance.now();
    if (offerer) { const tx = pc.addTransceiver('audio', { direction: 'sendrecv' }); if (S.track) tx.sender.replaceTrack(S.track).catch(() => {}); }
    pc.ontrack = ev => { if (p.pc !== pc) return; attachRemote(p, (ev.streams && ev.streams[0]) || new MediaStream([ev.track])); };
    pc.onicecandidate = ev => { if (p.pc !== pc || !ev.candidate) return; p.iceOut.push(ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate); if (!p.iceT) p.iceT = setTimeout(() => flushIce(p), 300); };
    pc.onconnectionstatechange = () => {
      if (p.pc !== pc) return; const st = pc.connectionState; p.state = st === 'connected' ? 'live' : st;
      if (st === 'failed' || st === 'closed') { closePeer(p, false); p.nextTry = performance.now() + 6000; }
      render();
    };
    return pc;
  }
  function flushIce(p) { p.iceT = 0; if (!p.iceOut.length) return; const c = p.iceOut.splice(0, 12); send({ t: 'vc_ice', to: p.id, c }); if (p.iceOut.length) p.iceT = setTimeout(() => flushIce(p), 300); }
  async function startOffer(p) {
    const pc = makePc(p, true);
    try { const off = await pc.createOffer(); if (p.pc !== pc) return; await pc.setLocalDescription(off); send({ t: 'vc_offer', to: p.id, sdp: pc.localDescription.sdp }); }
    catch (e) { console.warn('[voice] offer', e); closePeer(p); p.nextTry = performance.now() + 8000; }
  }
  async function onOffer(p, sdp) {
    if (blockedPeer(p.id)) return; // blocked players never get a connection from us
    const pc = makePc(p, false);
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp }); if (p.pc !== pc) return;
      const tx = pc.getTransceivers().find(t => t.receiver && t.receiver.track && t.receiver.track.kind === 'audio') || pc.getTransceivers()[0];
      if (tx) { try { tx.direction = 'sendrecv'; } catch (e) { /* ignore */ } if (S.track) await tx.sender.replaceTrack(S.track).catch(() => {}); }
      await drainIce(p);
      const ans = await pc.createAnswer(); await pc.setLocalDescription(ans); send({ t: 'vc_answer', to: p.id, sdp: pc.localDescription.sdp });
    } catch (e) { console.warn('[voice] answer', e); closePeer(p); }
  }
  async function drainIce(p) { const pc = p.pc; if (!pc || !pc.remoteDescription) return; const q = p.iceIn.splice(0); for (const c of q) { try { await pc.addIceCandidate(c); } catch (e) { /* stale */ } } }
  const setTrackAll = () => { for (const p of S.peers.values()) { if (!p.pc) continue; const tx = p.pc.getTransceivers()[0]; if (tx && tx.sender) tx.sender.replaceTrack(S.track || null).catch(() => {}); } };

  // push-to-talk: the track stays attached to every connection; only its enabled flag changes (no renegotiation, no signaling)
  const txOn = () => S.mic === 'on' && (!S.ptt || S.held);
  const applyTx = () => { if (S.track) try { S.track.enabled = txOn(); } catch (e) { /* ignore */ } if (!txOn()) S.sp = false; };
  function setHeld(v) { v = !!v && S.ptt && S.mic === 'on'; if (S.held === v) return; S.held = v; applyTx(); render(); }
  function setPtt(v) { S.ptt = !!v; S.held = false; try { localStorage.setItem('atq.vc.ptt', S.ptt ? '1' : '0'); } catch (e) { /* ignore */ } applyTx(); render(true); if (S.mic === 'on') toast(S.ptt ? 'Push-to-talk on — hold the mic button to talk.' : 'Push-to-talk off — your mic is open.', 2); }

  // ---------- mic ----------
  function broadcastMic(to) { const m = { t: 'vc_state', mic: S.mic === 'on' ? 1 : 0 }; if (to) m.to = to; send(m); }
  async function micOn() {
    if (S.mic === 'on' || S.mic === 'asking') return; wake();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { S.mic = 'denied'; render(); toast('Voice chat is not supported on this device.'); return; }
    S.mic = 'asking'; render();
    try {
      const st = await navigator.mediaDevices.getUserMedia(VC_MIC_CONSTRAINTS);
      if (S.closed) { st.getTracks().forEach(t => t.stop()); return; }
      S.stream = st; S.track = st.getAudioTracks()[0] || null; S.mic = 'on'; S.held = false; applyTx();
      if (S.track) S.track.onended = () => { if (S.track && S.mic === 'on') { micOff(); toast('Microphone disconnected.', 2); } };
      try { const c = audioCtx(); if (c) { const src = c.createMediaStreamSource(st); localAn = c.createAnalyser(); localAn.fftSize = 512; localAn.buf = new Float32Array(512); src.connect(localAn); localAn.src = src; } } catch (e) { localAn = null; }
      setTrackAll(); broadcastMic(); toast(S.ptt ? 'Mic ready — hold the mic button to talk.' : 'Mic on — others in the room can hear you.', 1.8);
    } catch (e) { if (S.closed) return; S.mic = 'denied'; const m = (e && (e.name + ' ' + e.message)) || ''; toast(/NotAllowed|Permission|denied|Security/i.test(m) ? 'Microphone permission denied. Allow it in your phone settings to talk — you can still hear others.' : (/NotFound|DevicesNotFound|Overconstrained/i.test(m) ? 'No microphone found — you can still hear others.' : 'Could not start the microphone — you can still hear others.'), 3); }
    render();
  }
  function micOff(quiet) {
    const was = S.mic === 'on'; S.mic = S.mic === 'denied' && quiet ? 'denied' : 'off';
    try { localAn && localAn.src && localAn.src.disconnect(); } catch (e) { /* ignore */ } localAn = null;
    if (S.stream) S.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* ignore */ } }); S.stream = null; S.track = null; S.sp = false; S.held = false;
    setTrackAll(); if (was) broadcastMic(); render();
  }
  const toggleMic = () => { if (S.mic === 'on') micOff(); else micOn(); };
  const setMuteAll = v => { S.muteAll = !!v; for (const p of S.peers.values()) applyMute(p); render(); };
  const setPeerMute = (id, v) => { const p = peer(id); p.mute = !!v; applyMute(p); render(); };
  function block(id) {
    const i = peerInfo(id); blockPlayer(i.uid, i.name); const p = S.peers.get(id); if (p) { if (!p.mute) p.bm = true; p.mute = true; closePeer(p); }
    toast(i.name + ' blocked — you won\'t hear them or see their chat.', 2.6); try { o.onBlock && o.onBlock(id, i); } catch (e) { /* ignore */ } render();
  }
  function unblock(key) { unblockPlayer(key); for (const p of S.peers.values()) { const i = peerInfo(p.id); if (p.bm && !isBlocked(i.uid, i.name)) { p.mute = false; p.bm = false; } /* the block muted them; unblocking gives their voice back (a manual Mute stays) */ applyMute(p); p.nextTry = 0; } try { o.onBlock && o.onBlock(null, null); } catch (e) { /* ignore */ } render(); }

  // ---------- report ----------
  let repEl = null;
  function openReport(id) {
    const i = peerInfo(id);
    if (!repEl) { repEl = document.createElement('div'); repEl.id = 'vcReport'; document.body.appendChild(repEl); /* body level: #mpt sits under the #touch layer (z 3 < 5), so a modal inside it would be covered by #stickZone */ repEl.addEventListener('pointerdown', ev => { if (ev.target === repEl) closeReport(); }); }
    repEl.innerHTML = `<div class="box"><b>Report ${esc(i.name)}</b><div class="grid">${VC_REASONS.map(([k, l]) => `<button type="button" data-r="${k}">${l}</button>`).join('')}</div><button type="button" class="cancel">Cancel</button></div>`;
    repEl.querySelector('.cancel').onclick = closeReport;
    repEl.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => submitReport(id, b.dataset.r, b.textContent); });
    repEl.classList.add('on');
  }
  function closeReport() { if (repEl) repEl.classList.remove('on'); }
  async function submitReport(id, key, label) {
    const i = peerInfo(id); const box = repEl && repEl.querySelector('.box');
    if (!i.uid) { if (box) box.innerHTML = `<b>Report ${esc(i.name)}</b><div class="done" style="color:#ffd9a8">This player is a guest (not signed in), so the report can't reach staff. You can Block them instead.</div><button type="button" class="cancel">OK</button>`; if (box) box.querySelector('.cancel').onclick = closeReport; return; }
    if (box) box.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      await fileReport({ type: 'player', user: i.uid, reason: 'voice: ' + label, detail: 'Voice chat report (' + label + ') from room ' + String(o.room || '').slice(0, 40) + ' · name ' + i.name });
      if (box) box.innerHTML = `<b>Report ${esc(i.name)}</b><div class="done">✓ Report sent to staff (${esc(label)}). Thanks for keeping Quiet Falls safe.</div><button type="button" class="cancel">Done</button>`;
    } catch (e) { if (box) box.innerHTML = `<b>Report ${esc(i.name)}</b><div class="done" style="color:#ffb3b3">${esc(friendlyModError(e))}</div><button type="button" class="cancel">OK</button>`; }
    if (box) box.querySelector('.cancel').onclick = closeReport;
  }

  // ---------- UI ----------
  const mount = o.mount || document.body;
  const bar = document.createElement('div'); bar.id = 'vcBar';
  bar.innerHTML = `<button type="button" id="vcMic" aria-label="Microphone">${MIC_OFF_SVG}<span class="t">Mic Off</span></button><button type="button" id="vcPpl" aria-label="Voice players">${PPL_SVG}<span class="n">0</span></button>`;
  const hudTop = document.getElementById('hudTop'); (hudTop || mount).appendChild(bar);
  const micBtn = bar.querySelector('#vcMic'), pplBtn = bar.querySelector('#vcPpl');
  const stop = ev => { ev.stopPropagation(); };
  ['pointerdown', 'touchstart', 'mousedown'].forEach(t => bar.addEventListener(t, stop, { passive: true }));
  micBtn.onclick = ev => { ev.preventDefault(); if (S.ptt && S.mic === 'on') return; /* push-to-talk: press-and-hold handles it */ toggleMic(); };
  micBtn.addEventListener('pointerdown', ev => { if (!(S.ptt && S.mic === 'on')) return; ev.preventDefault(); try { micBtn.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } setHeld(true); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => micBtn.addEventListener(t, () => setHeld(false)));
  micBtn.addEventListener('contextmenu', ev => ev.preventDefault());
  const typing = t => !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));
  const onKey = ev => { if (S.closed || !S.ptt || S.mic !== 'on' || (ev.key !== 'v' && ev.key !== 'V') || typing(ev.target)) return; if (ev.type === 'keydown') { if (!ev.repeat) setHeld(true); } else setHeld(false); };
  const onBlur = () => setHeld(false);
  const onHide = () => { if (document.visibilityState === 'hidden') setHeld(false); };
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey); window.addEventListener('blur', onBlur); document.addEventListener('visibilitychange', onHide);
  pplBtn.onclick = ev => { ev.preventDefault(); setOpen(!S.open); };
  const panel = document.createElement('div'); panel.id = 'vcPanel'; document.body.appendChild(panel); // body level, above #touch (see #vcReport)
  ['pointerdown', 'touchstart', 'mousedown'].forEach(t => panel.addEventListener(t, stop, { passive: true }));
  function setOpen(v) { S.open = !!v; panel.classList.toggle('on', S.open); if (S.open) render(true); }
  panel.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return; ev.preventDefault();
    const id = b.dataset.id;
    if (b.classList.contains('x')) setOpen(false);
    else if (b.id === 'vcpMic') toggleMic();
    else if (b.id === 'vcpAll') setMuteAll(!S.muteAll);
    else if (b.id === 'vcpPtt') setPtt(!S.ptt);
    else if (b.dataset.a === 'mute') setPeerMute(id, !peer(id).mute);
    else if (b.dataset.a === 'block') block(id);
    else if (b.dataset.a === 'report') openReport(id);
    else if (b.dataset.a === 'unblock') unblock(b.dataset.key);
  });
  const roomIds = () => { const ids = new Set(); try { for (const id of (net.peers ? net.peers.keys() : [])) ids.add(id); } catch (e) { /* ignore */ } for (const [id, r] of remotes) if (r && r.av) ids.add(id); return [...ids]; };
  let lastSig = '';
  function render(force) {
    const pttOn = S.ptt && S.mic === 'on';
    const micT = pttOn ? (S.held ? 'Talking' : 'Hold to Talk') : ({ on: 'Mic On', off: 'Mic Off', denied: 'Mic Blocked', asking: 'Mic…' }[S.mic] || 'Mic Off');
    const cls = S.mic + (pttOn ? ' ptt' + (S.held ? ' held' : '') : '') + (S.mic === 'on' && S.sp ? ' sp' : '');
    const html = (S.mic === 'on' && (!S.ptt || S.held) ? MIC_SVG : MIC_OFF_SVG) + '<span class="t">' + micT + '</span>';
    if (micBtn.className !== cls) micBtn.className = cls; if (micBtn.__h !== html) { micBtn.innerHTML = html; micBtn.__h = html; }
    micBtn.setAttribute('aria-pressed', S.mic === 'on' && (!S.ptt || S.held) ? 'true' : 'false');
    const ids = roomIds(); const anySp = ids.some(id => { const p = S.peers.get(id); return p && p.sp; });
    pplBtn.className = (anySp ? 'sp ' : '') + (S.muteAll ? 'mall' : ''); pplBtn.querySelector('.n').textContent = String(ids.length + 1);
    if (!S.open) return;
    const rows = ids.map(id => { const p = S.peers.get(id); const i = peerInfo(id); const bl = isBlocked(i.uid, i.name); return { id, i, bl, p, sp: !!(p && p.sp && !bl), live: !!(p && p.state === 'live'), rmic: !!(p && p.rmic), mute: !!(p && p.mute) }; });
    const bls = blockedList();
    const sig = JSON.stringify([S.mic, S.sp, S.ptt, S.held, S.muteAll, rows.map(r => [r.id, r.i.name, r.bl, r.sp, r.live, r.rmic, r.mute]), bls.map(b => b.key)]);
    if (!force && sig === lastSig) return; lastSig = sig;
    const meRow = `<div class="vcrow"><span class="ic${S.sp && S.mic === 'on' ? ' sp' : ''}">${S.mic === 'on' ? MIC_SVG : MIC_OFF_SVG}</span><span class="nm">${esc((o.myName && o.myName()) || 'You')} (you)<small>${S.mic === 'on' ? (S.sp ? 'Talking' : (S.ptt ? (S.held ? 'Transmitting' : 'Push-to-talk · hold mic') : 'Mic on')) : (S.mic === 'denied' ? 'Mic blocked · listening only' : 'Mic off')}</small></span></div>`;
    const list = rows.filter(r => !r.bl).map(r => {
      const status = r.mute ? 'Muted by you' : (r.sp ? 'Talking' : (r.live ? (r.rmic ? 'Voice connected · mic on' : 'Voice connected · mic off') : (r.rmic ? 'Mic on · connecting' : 'Mic off')));
      return `<div class="vcrow" data-row="${esc(r.id)}"><span class="ic${r.sp ? ' sp' : (r.live && r.rmic ? ' live' : '')}">${r.mute ? SPK_SVG : (r.rmic ? MIC_SVG : MIC_OFF_SVG)}</span><span class="nm">${esc(r.i.name)}<small>${status}</small></span>`
        + `<button type="button" data-a="mute" data-id="${esc(r.id)}" class="${r.mute ? 'act' : ''}">${r.mute ? 'Unmute' : 'Mute'}</button>`
        + `<button type="button" data-a="block" data-id="${esc(r.id)}" class="blk">Block</button>`
        + `<button type="button" data-a="report" data-id="${esc(r.id)}" class="rep">Report</button></div>`;
    }).join('');
    const blk = bls.length ? `<div class="vclbl">Blocked players</div>` + bls.map(b => `<div class="vcrow"><span class="ic">${MIC_OFF_SVG}</span><span class="nm">${esc(b.name)}<small>Blocked · voice, chat and invites hidden</small></span><button type="button" data-a="unblock" data-key="${esc(b.key)}">Unblock</button></div>`).join('') : '';
    panel.innerHTML = `<div class="vch"><b>Voice Chat</b><button type="button" class="x" aria-label="Close">✕</button></div>`
      + `<div class="vctop"><button type="button" id="vcpMic" class="${S.mic === 'on' ? 'on' : (S.mic === 'denied' ? 'warn' : '')}">${S.mic === 'on' ? MIC_SVG + ' Mic On' : MIC_OFF_SVG + (S.mic === 'denied' ? ' Mic Blocked' : ' Mic Off')}</button><button type="button" id="vcpAll" class="${S.muteAll ? 'warn' : ''}">${SPK_SVG} ${S.muteAll ? 'All Voice Muted' : 'Mute All Voice'}</button></div>`
      + `<div class="vcptt"><span>Push-to-talk<small>${S.ptt ? 'Hold the mic button (or V on a keyboard) to talk' : 'Off · your mic is open while Mic On'}</small></span><button type="button" id="vcpPtt" class="${S.ptt ? 'on' : ''}" aria-pressed="${S.ptt}">${S.ptt ? 'On' : 'Off'}</button></div>`
      + meRow + (list || '<div class="vcempty">No other players in this room yet.</div>') + blk
      + `<div class="vcnote">Mics start muted. Block hides a player's voice and chat for you; Report sends them to staff.</div>`;
  }

  // ---------- 3D speaking icon over name tags ----------
  let iconTex = null;
  function iconSprite() {
    const THREE = o.THREE; if (!THREE) return null;
    if (!iconTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#1fae55'; g.beginPath(); g.arc(32, 32, 29, 0, 7); g.fill(); g.strokeStyle = '#d9ffe6'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#fff'; const p = new Path2D('M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z'); g.translate(14, 13); g.scale(1.5, 1.5); g.fill(p); iconTex = new THREE.CanvasTexture(c); try { iconTex.colorSpace = THREE.SRGBColorSpace; } catch (e) { /* old three */ } }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex, depthTest: false, transparent: true, fog: false })); sp.renderOrder = 21; sp.scale.set(.26, .26, 1); sp.name = 'vcSpeak'; sp.visible = false; return sp;
  }
  function placeIcon(holder, tag, on) {
    if (!o.scene || !tag) { if (holder.icon) holder.icon.visible = false; return; }
    if (!holder.icon) { holder.icon = iconSprite(); if (!holder.icon) return; o.scene.add(holder.icon); }
    const ic = holder.icon; ic.visible = !!(on && tag.visible !== false);
    if (ic.visible) { const h = (tag.scale && tag.scale.y) || .2; ic.position.set(tag.position.x, tag.position.y + h * .5 + .17, tag.position.z); }
  }
  const myHolder = { icon: null };
  let raf = 0;
  const frame = () => { if (S.closed) return; raf = requestAnimationFrame(frame); try { for (const [id, p] of S.peers) { const r = remoteOf(id); if (r && r.tag) placeIcon(p, r.tag, p.sp); else if (p.icon) p.icon.visible = false; } placeIcon(myHolder, o.myTag && o.myTag(), S.sp && S.mic === 'on'); } catch (e) { /* ignore */ } };
  raf = requestAnimationFrame(frame);

  // ---------- 10 Hz tick: levels, connections, newcomers ----------
  const tick = () => {
    if (S.closed) return; const now = performance.now();
    if (localAn && txOn()) { const v = rms(localAn, localAn.buf); S.lvl = v; if (v > SPEAK_RMS) { S.sp = true; S.spAt = now; } else if (now - S.spAt > SPEAK_HOLD) S.sp = false; } else S.sp = false;
    const ids = new Set(roomIds());
    for (const id of ids) {
      if (!S.seen.has(id)) { S.seen.add(id); if (S.mic === 'on') broadcastMic(id); }
      const p = peer(id); const bl = blockedPeer(id);
      if (bl) { if (p.pc) closePeer(p); p.sp = false; continue; }
      const need = S.mic === 'on' || p.rmic;
      if (need && !p.pc && amOfferer(id) && now >= p.nextTry) startOffer(p);
      if (p.pc && p.state === 'connecting' && now - p.offerAt > 20000) { closePeer(p); p.nextTry = now + 10000; }
      if (p.an && !S.muteAll && !p.mute) { const v = rms(p.an, p.buf); p.lvl = v; if (v > SPEAK_RMS) { p.sp = true; p.spAt = now; } else if (now - p.spAt > SPEAK_HOLD) p.sp = false; } else p.sp = false;
    }
    for (const [id, p] of S.peers) if (!ids.has(id)) { closePeer(p); if (p.icon) { try { p.icon.parent && p.icon.parent.remove(p.icon); p.icon.material.dispose(); } catch (e) { /* ignore */ } } S.peers.delete(id); S.seen.delete(id); }
    render();
  };
  const iv = setInterval(tick, 100);

  function onEvt(e, from) {
    if (!e || typeof e.t !== 'string' || !e.t.startsWith('vc_')) return false;
    if (e.to && e.to !== net.id) return true;
    if (S.closed) return true;
    const p = peer(from);
    if (e.t === 'vc_state') { const was = p.rmic; p.rmic = !!e.mic; if (!e.to && S.mic === 'on' && !S.seen.has(from)) { S.seen.add(from); broadcastMic(from); } if (was !== p.rmic) render(); }
    else if (e.t === 'vc_offer' && typeof e.sdp === 'string') onOffer(p, e.sdp);
    else if (e.t === 'vc_answer' && typeof e.sdp === 'string') { if (p.pc && p.pc.signalingState === 'have-local-offer') p.pc.setRemoteDescription({ type: 'answer', sdp: e.sdp }).then(() => drainIce(p)).catch(err => console.warn('[voice] answer in', err)); }
    else if (e.t === 'vc_ice' && Array.isArray(e.c)) { p.iceIn.push(...e.c.slice(0, 16)); drainIce(p); }
    return true;
  }
  function close() {
    if (S.closed) return; micOff(true); S.closed = true; clearInterval(iv); cancelAnimationFrame(raf); document.removeEventListener('pointerdown', onGesture, true); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('blur', onBlur); document.removeEventListener('visibilitychange', onHide);
    for (const p of S.peers.values()) { closePeer(p); try { p.icon && p.icon.parent && p.icon.parent.remove(p.icon); } catch (e) { /* ignore */ } }
    try { myHolder.icon && myHolder.icon.parent && myHolder.icon.parent.remove(myHolder.icon); } catch (e) { /* ignore */ }
    S.peers.clear(); try { bar.remove(); panel.remove(); repEl && repEl.remove(); } catch (e) { /* ignore */ } try { actx && actx.close(); } catch (e) { /* ignore */ }
  }
  render(true);
  const H = {
    onEvt, close, toggleMic, micOn, micOff, setPtt, setHeld, setMuteAll, setPeerMute, block, unblock, openReport, setOpen,
    isBlockedPeer: (id, uid, name) => !!((id && blockedPeer(id)) || ((uid || name) && isBlocked(uid, name))),
    state: () => ({ mic: S.mic, ptt: S.ptt, held: S.held, tx: !!(S.track && S.track.enabled), muteAll: S.muteAll, sp: S.sp, lvl: +S.lvl.toFixed(3), open: S.open, sent: S.stats.sent, peers: [...S.peers.values()].map(p => ({ id: p.id, state: p.state, pc: p.pc ? p.pc.connectionState : null, rmic: p.rmic, mute: p.mute, sp: p.sp, lvl: +(p.lvl || 0).toFixed(3), audioMuted: p.audio ? p.audio.muted : null, hasAudio: !!(p.audio && p.audio.srcObject), blocked: blockedPeer(p.id), icon: !!(p.icon && p.icon.visible) })) }),
  };
  return H;
}
