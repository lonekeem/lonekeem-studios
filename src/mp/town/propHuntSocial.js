// Paint & Prop Hunt social features (Lone Keem Studios): whistle timer, map voting, Share a Clip, private-room code chip, weekly board submit.
// Kept out of propHunt.js on purpose: propHunt.js only calls a few marked hooks (PH-SOCIAL). Everything here is created lazily and freed in reset().
// Phone budget: no lights, one shared ring geometry + one sprite texture for whistle pings (8 pooled meshes), ONE MediaRecorder at a time,
// clip buffer = a tiny header chunk + the last 8 one-second chunks (older chunks dropped), capped bytes.
import * as THREE from 'three';
import { PH_ARENAS, arenaById, addPhArena } from './propHuntArenas.js';
import { isPrivPhRoom, codeOfPhRoom, sharePhCode } from '../phPrivate.js';
import { phSubmitRound } from '../phBoard.js';

export const SOCIAL = { WHISTLE_EVERY: 30, WARN_S: 3, VOTE_S: 10, CLIP_S: 8, CLIP_FPS: 20, CLIP_BPS: 1000000, CLIP_MAX_BYTES: 6 * 1024 * 1024, CLIP_RESTART_S: 90, PING_S: 1.5, NEAR_M: 8, NEAR_EVERY: 4 };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hash = s => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
const isLocal = () => { try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname); } catch (e) { return false; } };
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; } };

const CSS = '#phVote{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:320;display:none;flex-direction:column;align-items:center;gap:6px;background:#111c;border:1px solid #fff3;border-radius:16px;padding:8px 10px;font-family:system-ui;color:#fff;max-width:96vw}'
  + '#phVote .h{font:900 15px system-ui;letter-spacing:.5px}#phVote .h i{font-style:normal;color:#ffd23a}#phVote .cards{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}'
  + '#phVote button{width:128px;min-height:92px;border-radius:14px;border:3px solid #fff4;background:#1c2028;color:#fff;padding:0;overflow:hidden;display:flex;flex-direction:column;touch-action:manipulation}'
  + '#phVote button .th{height:54px;display:flex;align-items:center;justify-content:center;font-size:30px}#phVote button .nm{font:800 12px system-ui;padding:4px 4px 0}#phVote button .ct{font:900 11px system-ui;color:#ffd23a;padding-bottom:4px}'
  + '#phVote button.mine{border-color:#ffd23a;box-shadow:0 0 0 2px #ffd23a55}#phVote button.win{border-color:#7dff8a;box-shadow:0 0 0 3px #7dff8a77}'
  + '#phClipBtn{position:fixed;right:12px;top:150px;z-index:330;display:none;min-height:50px;padding:0 16px;border-radius:14px;border:2px solid #fff;background:#e91e63;color:#fff;font:900 14px system-ui;box-shadow:0 3px 10px #0008;touch-action:manipulation}'
  + '#phRes .clip{background:#e91e63!important;border-color:#fff!important}'
  + '#phCode{position:absolute;left:74px;top:36px;z-index:31;display:none;align-items:center;gap:6px;padding:3px 4px 3px 10px;border-radius:10px;background:#000a;color:#fff;font:800 12px system-ui}#phCode b{color:#ffd23a;letter-spacing:2px;font-size:14px}'
  + '#phCode button{min-height:32px;padding:0 10px;border-radius:9px;border:2px solid #fff6;background:#1565c0;color:#fff;font:900 11px system-ui;touch-action:manipulation}'
  + '.phArrow{position:fixed;z-index:31;width:0;height:0;pointer-events:none;display:none;border-top:14px solid transparent;border-bottom:14px solid transparent;border-left:26px solid #ffd23a;filter:drop-shadow(0 0 4px #000)}'
  + '#phCue{position:fixed;left:50%;top:26%;transform:translateX(-50%);z-index:31;display:none;pointer-events:none;padding:5px 14px;border-radius:12px;background:#000b;color:#ffd23a;font:900 15px system-ui;text-shadow:0 1px 3px #000}'
  + '#phWarn{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);z-index:31;display:none;pointer-events:none;font:900 26px system-ui;color:#ffd23a;text-shadow:0 2px 6px #000}';

export function attachPhSocial(api) {
  const { scene, me, room, toast, send, R, PH, mount } = api;
  const now = () => performance.now(); const myId = () => api.myId();
  const stats = { whistles: 0, whistleSpots: 0, warns: 0, pings: 0, votesOpened: 0, mapsApplied: 0, map: PH_ARENAS[0].id, clips: 0, clipBytes: 0, clipErr: null, recording: false, chunks: 0, saves: 0, submits: 0, lastWhistle: [], creaks: 0, nearCues: 0, arrows: 0, youWhistled: 0 };
  let cur = PH_ARENAS[0].id; const priv = isPrivPhRoom(room) ? codeOfPhRoom(room) : null;
  const D = {}; let lastPh = '', wK = 0, warnK = 0, pings = null, V = null, mapSendT = 0;
  const el = (id, tag = 'div') => { if (D[id]) return D[id]; if (!document.getElementById('phsoc-css')) { const s = document.createElement('style'); s.id = 'phsoc-css'; s.textContent = CSS; document.head.append(s); } const e = document.createElement(tag); e.id = id; mount.append(e); for (const ev of ['pointerdown', 'touchstart']) e.addEventListener(ev, q => q.stopPropagation(), { passive: true }); D[id] = e; return e; };

  // ---------- 1. whistle timer ----------
  const actx = () => { try { const c = api.aud && api.aud.ctx; return c && c.state !== 'closed' ? c : null; } catch (e) { return null; } };
  /** a short funny whistle / squeak, panned + faded by where it is from my camera */
  function whistleSound(x, z, kind) {
    const c = actx(); if (!c) return false; try { if (c.state === 'suspended') c.resume(); } catch (e) { /* audio */ }
    const cam = api.cam(); const cp = cam.position; const d = Math.hypot(x - cp.x, z - cp.z); const vol = Math.max(.1, 1 - d / 50) * .32;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion); const dx = x - cp.x, dz = z - cp.z, L = Math.hypot(dx, dz) || 1; const pan = Math.max(-1, Math.min(1, (dx * right.x + dz * right.z) / L));
    const out = c.createGain(); out.gain.value = vol; let node = out; try { const p = c.createStereoPanner(); p.pan.value = pan * .85; out.connect(p); node = p; } catch (e) { /* old Safari: no panner */ } node.connect(c.destination);
    const t = c.currentTime + .02; const o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(out); g.gain.setValueAtTime(0, t);
    if (kind === 0) { o.type = 'sine'; o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(2100, t + .32); o.frequency.exponentialRampToValueAtTime(900, t + .55); g.gain.linearRampToValueAtTime(1, t + .03); g.gain.setValueAtTime(1, t + .5); g.gain.linearRampToValueAtTime(0, t + .6); o.start(t); o.stop(t + .62); } // slide whistle
    else if (kind === 1) { o.type = 'square'; for (const k of [0, .17]) { o.frequency.setValueAtTime(1500, t + k); o.frequency.exponentialRampToValueAtTime(2600, t + k + .06); o.frequency.exponentialRampToValueAtTime(1200, t + k + .13); g.gain.setValueAtTime(0, t + k); g.gain.linearRampToValueAtTime(.45, t + k + .015); g.gain.linearRampToValueAtTime(0, t + k + .14); } o.start(t); o.stop(t + .34); } // rubber duck squeak x2
    else if (kind === 2) { o.type = 'triangle'; o.frequency.setValueAtTime(1180, t); o.frequency.setValueAtTime(940, t + .2); g.gain.linearRampToValueAtTime(1, t + .02); g.gain.linearRampToValueAtTime(.2, t + .17); g.gain.linearRampToValueAtTime(1, t + .21); g.gain.linearRampToValueAtTime(0, t + .45); o.start(t); o.stop(t + .47); } // cuckoo
    else { o.type = 'sawtooth'; o.frequency.setValueAtTime(330, t); o.frequency.linearRampToValueAtTime(440, t + .18); o.frequency.linearRampToValueAtTime(300, t + .4); const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 28; lg.gain.value = 25; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + .44); g.gain.linearRampToValueAtTime(.35, t + .03); g.gain.linearRampToValueAtTime(0, t + .42); o.start(t); o.stop(t + .44); } // kazoo
    setTimeout(() => { try { out.disconnect(); node.disconnect(); } catch (e) { /* gc */ } }, 900); return true;
  }
  let noiseBuf = null;
  /** proximity tell: a small creak / rattle / squeak from the prop (quieter than the whistle) */
  function tellSound(x, z, kind) {
    const c = actx(); if (!c) return false; const cam = api.cam(); const cp = cam.position; const d = Math.hypot(x - cp.x, z - cp.z); const vol = Math.max(.05, 1 - d / 22) * .22;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion); const L = d || 1; const pan = Math.max(-1, Math.min(1, ((x - cp.x) * right.x + (z - cp.z) * right.z) / L));
    const out = c.createGain(); out.gain.value = vol; let node = out; try { const p = c.createStereoPanner(); p.pan.value = pan * .85; out.connect(p); node = p; } catch (e) { /* no panner */ } node.connect(c.destination); const t = c.currentTime + .01;
    if (kind === 1) { // rattle: a few filtered noise ticks
      if (!noiseBuf) { noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * .05), c.sampleRate); const ch = noiseBuf.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length); }
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 3; bp.connect(out); for (let i = 0; i < 4; i++) { const s = c.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = .8 + Math.random() * .5; s.connect(bp); s.start(t + i * .07); } }
    else { const o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(out); g.gain.setValueAtTime(0, t);
      if (kind === 0) { o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(95, t + .35); const lf = c.createOscillator(), lg = c.createGain(); lf.frequency.value = 17; lg.gain.value = 30; lf.connect(lg); lg.connect(o.frequency); lf.start(t); lf.stop(t + .4); g.gain.linearRampToValueAtTime(.5, t + .05); g.gain.linearRampToValueAtTime(0, t + .38); o.start(t); o.stop(t + .4); } // creak
      else { o.type = 'sine'; o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(3000, t + .05); o.frequency.exponentialRampToValueAtTime(1500, t + .1); g.gain.linearRampToValueAtTime(.6, t + .01); g.gain.linearRampToValueAtTime(0, t + .11); o.start(t); o.stop(t + .12); } } // squeak
    setTimeout(() => { try { out.disconnect(); node.disconnect(); } catch (e) { /* gc */ } }, 700); return true;
  }
  let cueT = 0; function cue(txt, s = 1.6) { const c = el('phCue'); c.textContent = txt; c.style.display = 'block'; clearTimeout(cueT); cueT = setTimeout(() => { c.style.display = 'none'; }, s * 1000); }
  const nearNext = new Map(); // hider id -> next allowed tell time
  /** every client runs the same rule: a hidden hider with a hunter within NEAR_M makes a small noise every ~4 s (sound only, no marker) */
  function nearTick() {
    if (R.ph !== 'hunt') { nearNext.clear(); return; } const hunters = api.participants().filter(id => R.tm[id] === 'H' && !R.out[id]).map(id => api.posOf(id)).filter(Boolean); if (!hunters.length) return; const t = now();
    for (const id of liveHiders()) { const p = api.posOf(id); if (!p) continue; let dmin = 1e9; for (const h of hunters) dmin = Math.min(dmin, Math.hypot(h.x - p.x, h.z - p.z)); if (dmin > SOCIAL.NEAR_M) { nearNext.delete(id); continue; }
      const due = nearNext.get(id); if (due == null) { nearNext.set(id, t + 1200 + (hash(String(id)) % 1500)); continue; } if (t < due) continue;
      nearNext.set(id, t + SOCIAL.NEAR_EVERY * 1000 + (hash(id + Math.floor(t / 1000)) % 1200)); tellSound(p.x, p.z, hash(String(id)) % 3); stats.creaks++;
      if (id === myId()) { stats.nearCues++; cue('👂 Hunter nearby — you\'re making noise!', 1.8); } }
  }
  // off-screen direction arrows for whistle pings (hunters only, fade with the ping)
  const _pv = new THREE.Vector3(); const arrows = [];
  function arrowTick() { if (!pings) return; const cam = api.cam(); let n = 0; for (const it of pings.items) { let a = arrows[n]; if (it.t <= 0) continue; _pv.copy(it.ring.position); _pv.y += 1; _pv.project(cam); const behind = _pv.z > 1; let x = _pv.x, y = _pv.y; if (behind) { x = -x; y = -y; }
      if (!behind && Math.abs(x) < .92 && Math.abs(y) < .92) continue; if (!a) { a = arrows[n] = el('phArrow' + n); a.className = 'phArrow'; } n++; const m = Math.max(Math.abs(x), Math.abs(y)) || 1; x /= m; y /= m; const W = innerWidth, H = innerHeight;
      const sx = (x * .9 + 1) / 2 * W, sy = (1 - (y * .86 + 1) / 2) * H; a.style.left = (sx - 13) + 'px'; a.style.top = (sy - 14) + 'px'; a.style.transform = 'rotate(' + Math.atan2(-y, x) + 'rad)'; a.style.opacity = String(Math.min(1, it.t / SOCIAL.PING_S * 1.6)); if (a.style.display !== 'block') { a.style.display = 'block'; stats.arrows++; } }
    for (let i = n; i < arrows.length; i++) if (arrows[i]) arrows[i].style.display = 'none'; }
  function pingPool() {
    if (pings) return pings; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
    x.fillStyle = '#ffd23a'; x.beginPath(); x.arc(32, 32, 26, 0, 6.283); x.fill(); x.fillStyle = '#16181c'; x.font = '900 40px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 32, 34);
    const tex = new THREE.CanvasTexture(cv); const ringGeo = new THREE.RingGeometry(.45, .62, 28).rotateX(-Math.PI / 2); const items = [];
    for (let i = 0; i < 8; i++) { const sm = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }); const sp = new THREE.Sprite(sm); sp.scale.set(.7, .7, .7); sp.renderOrder = 40; sp.visible = false;
      const rm = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }); const ring = new THREE.Mesh(ringGeo, rm); ring.visible = false; ring.renderOrder = 39; scene.add(sp, ring); items.push({ sp, ring, t: 0 }); }
    pings = { tex, ringGeo, items, i: 0 }; return pings;
  }
  function ping(x, y, z) { const P = pingPool(); const it = P.items[P.i++ % P.items.length]; it.t = SOCIAL.PING_S; it.sp.position.set(x, y + 2.2, z); it.ring.position.set(x, y + .05, z); it.sp.visible = it.ring.visible = true; stats.pings++; }
  function pingTick(dt) { if (!pings) return; for (const it of pings.items) { if (it.t <= 0) continue; it.t -= dt; const k = Math.max(0, it.t / SOCIAL.PING_S); it.sp.material.opacity = Math.min(1, k * 2); it.ring.material.opacity = k * .9; const s = 1 + (1 - k) * 2.2; it.ring.scale.set(s, 1, s); it.sp.position.y += dt * .3; if (it.t <= 0) it.sp.visible = it.ring.visible = false; } }
  const liveHiders = () => api.participants().filter(id => R.tm[id] === 'S' && !R.out[id]);
  /** every client runs the same 30 s clock off the synced hunt timer, so no extra network traffic is needed */
  function whistleNow() {
    const hs = liveHiders(); const t = api.myTeam(); const spots = [];
    for (const id of hs) { const p = api.posOf(id); if (!p) continue; spots.push({ id, x: +p.x.toFixed(1), z: +p.z.toFixed(1) }); whistleSound(p.x, p.z, hash(String(id)) % 4); if (t !== 'S' || R.out[myId()]) ping(p.x, 0, p.z); }
    stats.whistles++; stats.whistleSpots += spots.length; stats.lastWhistle = spots;
    if (spots.some(q => q.id === myId())) { stats.youWhistled++; cue('📢 You whistled! Hunters heard where you are', 1.8); }
    if (spots.length) try { api.feed('<i>WHISTLE</i>📢 ' + spots.length + ' hider' + (spots.length > 1 ? 's' : '') + ' made a noise!'); } catch (e) { /* feed */ }
  }
  function whistleTick() {
    if (R.ph !== 'hunt') { wK = 0; warnK = 0; if (D.phWarn) D.phWarn.style.display = 'none'; return; }
    const left = Math.max(0, (R.end - now()) / 1000), el2 = PH.HUNT_S - left, k = Math.floor(el2 / SOCIAL.WHISTLE_EVERY), into = el2 - k * SOCIAL.WHISTLE_EVERY;
    if (!wK) wK = k + 1; // round start (or joined mid-hunt): wait for the next 30 s mark
    if (k >= wK && k >= 1 && left > .5) { wK = k + 1; whistleNow(); }
    const meHider = api.myTeam() === 'S' && !R.out[myId()]; const toNext = SOCIAL.WHISTLE_EVERY - into;
    if (meHider && toNext <= SOCIAL.WARN_S && left > toNext) { const sec = Math.ceil(toNext); if (warnK !== k * 10 + sec) { warnK = k * 10 + sec; stats.warns++; try { api.SFX.play('hide_tick', .8); } catch (e) { /* sfx */ } const w = el('phWarn'); w.textContent = '📢 Whistle in ' + sec + '…'; w.style.display = 'block'; } }
    else if (D.phWarn) D.phWarn.style.display = 'none';
  }

  // ---------- 3. map voting (host decides, syncs the result) ----------
  const canVote = () => PH_ARENAS.length >= 2;
  function openVote() {
    if (!canVote()) return; const ids = PH_ARENAS.map(a => a.id); V = { v: (V ? V.v : 0) + 1, end: now() + SOCIAL.VOTE_S * 1000, votes: {}, ids, mine: null, done: false };
    R.end = Math.max(R.end, V.end + 900); try { api.broadcastRound(); } catch (e) { /* round */ } stats.votesOpened++;
    send({ t: 'phvote', v: V.v, ids, ms: SOCIAL.VOTE_S * 1000 }); renderVote();
  }
  function tally() { const c = {}; for (const id of (V ? V.ids : [])) c[id] = 0; if (V) for (const k of Object.values(V.votes)) if (k in c) c[k]++; return c; }
  function castVote(id) { if (!V || V.done || !V.ids.includes(id)) return; V.mine = id; if (api.isHost()) { V.votes[myId()] = id; send({ t: 'phvt', v: V.v, c: tally() }); } else send({ t: 'phv', v: V.v, id }); renderVote(); }
  function closeVote() { if (!V || V.done) return; V.done = true; const c = tally(); const top = Math.max(...Object.values(c)); const tied = V.ids.filter(id => c[id] === top); const pick = tied[Math.floor(Math.random() * tied.length)];
    V.win = pick; send({ t: 'phmap', id: pick, v: V.v, c }); applyMap(pick); renderVote(c); setTimeout(() => { if (V && V.done && D.phVote) D.phVote.style.display = 'none'; }, 1800); }
  function applyMap(id) { const a = arenaById(id); if (!a || a.id === cur) { stats.map = cur; return false; } cur = a.id; stats.map = cur; stats.mapsApplied++; try { api.rebuild(); } catch (e) { console.warn('[ph social] arena swap', e); } toast('🗺️ Next map: ' + a.name, 2.5); return true; }
  function renderVote(cnt) {
    if (!V) return; const B = el('phVote'); const c = cnt || V.c || tally(); const left = Math.max(0, Math.ceil((V.end - now()) / 1000));
    const key = [V.v, V.mine, V.done, V.win, left, JSON.stringify(c)].join('|'); if (B.dataset.k === key) return; B.dataset.k = key;
    B.innerHTML = '<div class="h">' + (V.done ? '🗺️ Next map: <i>' + esc(arenaById(V.win).name) + '</i>' : '🗳️ Vote for the next map · <i>' + left + ' s</i>') + '</div><div class="cards">'
      + V.ids.map(id => { const a = arenaById(id); return '<button type="button" data-id="' + esc(id) + '" class="' + (V.mine === id ? 'mine ' : '') + (V.done && V.win === id ? 'win' : '') + '"><span class="th" style="background:' + esc(a.thumb || '#333') + '">' + esc(a.icon || '🗺️') + '</span><span class="nm">' + esc(a.name) + '</span><span class="ct">' + (c[id] | 0) + ' vote' + ((c[id] | 0) === 1 ? '' : 's') + '</span></button>'; }).join('') + '</div>';
    B.querySelectorAll('button').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); castVote(b.dataset.id); }));
    B.style.display = 'flex';
  }
  function voteTick() {
    if (!V) return; if (!V.done) { renderVote(); if (api.isHost() && now() >= V.end) closeVote(); else if (!api.isHost() && now() > V.end + 4000) { V.done = true; if (D.phVote) D.phVote.style.display = 'none'; } }
    if ((R.ph === 'hide' || R.ph === 'hunt') && D.phVote && D.phVote.style.display !== 'none') { D.phVote.style.display = 'none'; V.done = true; }
  }

  // ---------- 4. Share a Clip (rolling ~8 s) ----------
  const C = { rec: null, mime: '', head: null, chunks: [], bytes: 0, t0: 0, restartT: 0, clip: null, btnT: 0, ok: null };
  function clipSupported() { if (C.ok != null) return C.ok; let ok = false; try { const cv = api.canvas(); ok = !!(cv && cv.captureStream && typeof MediaRecorder !== 'undefined') && localStorage.getItem('atq.ph.clip') !== '0' && !((navigator.deviceMemory || 8) <= 2); } catch (e) { ok = false; } C.ok = ok; return ok; }
  function pickMime() { const L = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']; try { for (const m of L) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* old */ } return ''; }
  function recStart() {
    if (C.rec || !clipSupported()) return; try {
      const cv = api.canvas(); const stream = cv.captureStream(SOCIAL.CLIP_FPS); C.mime = C.mime || pickMime();
      const rec = new MediaRecorder(stream, C.mime ? { mimeType: C.mime, videoBitsPerSecond: SOCIAL.CLIP_BPS } : { videoBitsPerSecond: SOCIAL.CLIP_BPS }); C.mime = rec.mimeType || C.mime || 'video/webm';
      C.head = null; C.chunks = []; C.bytes = 0; C.t0 = now(); C.restartT = now() + SOCIAL.CLIP_RESTART_S * 1000; C.stream = stream;
      rec.ondataavailable = e => { if (!e.data || !e.data.size) return; if (!C.head) { C.head = e.data; return; } C.chunks.push(e.data); C.bytes += e.data.size; stats.chunks++;
        while (C.chunks.length > SOCIAL.CLIP_S || (C.bytes > SOCIAL.CLIP_MAX_BYTES && C.chunks.length > 1)) C.bytes -= C.chunks.shift().size; if (C.want) { const w = C.want; C.want = null; w(); } };
      rec.onerror = e => { stats.clipErr = String((e && e.error && e.error.message) || 'recorder error'); recStop(); C.ok = false; };
      rec.start(1000); setTimeout(() => { try { if (C.rec === rec && rec.state === 'recording') rec.requestData(); } catch (e) { /* header */ } }, 80); // tiny first chunk = the file header
      C.rec = rec; stats.recording = true;
    } catch (e) { stats.clipErr = (e && e.message) || String(e); C.ok = false; C.rec = null; stats.recording = false; }
  }
  function recStop() { const r = C.rec; C.rec = null; stats.recording = false; C.want = null; try { if (r && r.state !== 'inactive') { r.ondataavailable = null; r.stop(); } } catch (e) { /* stop */ } try { C.stream && C.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* tracks */ } C.stream = null; C.head = null; C.chunks = []; C.bytes = 0; }
  /** freeze the last ~8 s into a clip (after a short tail so the moment itself is in it) */
  function snapClip(why, tailMs = 1200) {
    if (!C.rec) return false; const take = () => { if (!C.head || !C.chunks.length) return; const b = new Blob([C.head, ...C.chunks], { type: C.mime.split(';')[0] }); if (!b.size) return;
      C.clip = { blob: b, why, name: 'PropHunt-' + new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19) + (C.mime.includes('mp4') ? '.mp4' : '.webm') }; C.clipAt = now(); stats.clips++; stats.clipBytes = b.size; showClipBtn(); };
    setTimeout(() => { if (!C.rec) { take(); return; } C.want = take; try { C.rec.requestData(); } catch (e) { C.want = null; take(); } }, tailMs); return true;
  }
  function showClipBtn() { const inRes = mount.querySelector('#phRes .row'); if (inRes && R.ph === 'res') { addResBtn(inRes); return; } const b = el('phClipBtn', 'button'); b.type = 'button'; b.textContent = '🎬 SAVE CLIP'; b.onclick = e => { e.stopPropagation(); saveClip(); }; b.style.display = 'block'; clearTimeout(C.btnT); C.btnT = setTimeout(() => { b.style.display = 'none'; }, 12000); }
  function addResBtn(row) { if (!C.clip || row.querySelector('#phSaveClip')) return; const b = document.createElement('button'); b.type = 'button'; b.id = 'phSaveClip'; b.className = 'clip'; b.textContent = '🎬 SAVE CLIP'; b.onclick = e => { e.stopPropagation(); saveClip(); }; row.prepend(b); if (D.phClipBtn) D.phClipBtn.style.display = 'none'; }
  /** share sheet with the file when the phone supports it (called inside the tap), else download; native app: cache file + Share plugin */
  function saveClip() {
    const c = C.clip; if (!c) { toast('No clip yet', 1.5); return 'none'; } stats.saves++; window.__phLastClip = { name: c.name, size: c.blob.size, type: c.blob.type };
    if (isNative()) { saveNative(c); return 'native'; }
    const file = typeof File !== 'undefined' ? new File([c.blob], c.name, { type: c.blob.type }) : null;
    if (file && navigator.canShare && navigator.share && !window.__atqNoShare) { let ok = false; try { ok = navigator.canShare({ files: [file] }); } catch (e) { ok = false; }
      if (ok) { navigator.share({ files: [file], title: 'Paint & Prop Hunt' }).then(() => toast('🎬 Clip shared', 1.5), e => { if (!(e && e.name === 'AbortError')) download(c); }); return 'share'; } }
    download(c); return 'download';
  }
  function download(c) { try { const u = URL.createObjectURL(c.blob), a = document.createElement('a'); a.href = u; a.download = c.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 8000); toast('🎬 Clip saved', 1.5); window.__phLastSave = 'download:' + c.name; } catch (e) { toast('Could not save the clip on this device', 2); } }
  async function saveNative(c) {
    try { const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
      const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(fr.error); fr.readAsDataURL(c.blob); });
      const r = await Filesystem.writeFile({ path: c.name, data: b64, directory: Directory.Cache }); await Share.share({ title: 'Paint & Prop Hunt', files: [r.uri], dialogTitle: 'Save or share your clip' }); window.__phLastSave = 'native:' + c.name;
    } catch (e) { if (/cancel/i.test(String(e && (e.message || e)))) return; console.warn('[ph clip] native save', e && e.message); toast('Could not save the clip on this device', 2); }
  }
  function clipTick() { const want = api.active() && (R.ph === 'hide' || R.ph === 'hunt'); if (want && !C.rec) recStart(); else if (!want && C.rec && R.ph !== 'res') recStop(); if (C.rec && now() > C.restartT && R.ph === 'hide') { recStop(); recStart(); } }

  // ---------- 2. private-room code chip ----------
  function codeChip() { if (!priv) return; const c = el('phCode'); if (!c.dataset.k) { c.dataset.k = '1'; c.innerHTML = '🔒 Room <b>' + esc(priv) + '</b><button type="button" id="phCodeShare">SHARE</button>'; c.querySelector('button').onclick = e => { e.stopPropagation(); sharePhCode(priv).then(r => { if (r === 'copied') toast('📋 Code + invite link copied', 2); else if (r === 'fail') toast('Room code: ' + priv, 3); }); }; } c.style.display = 'flex'; }

  // ---------- hooks from propHunt.js ----------
  function update(dt) {
    if (!api.active()) return; const ph = R.ph;
    if (ph !== lastPh) { const prev = lastPh; lastPh = ph; if (api.isHost() && (ph === 'lobby' || (ph === 'res' && prev === 'hunt'))) openVote(); if (ph === 'res' && C.rec) { snapClipOnRes(); } }
    whistleTick(); nearTick(); pingTick(dt); arrowTick(); voteTick(); clipTick(); codeChip();
    if (api.isHost() && !(V && !V.done) && now() > mapSendT) { mapSendT = now() + 6000; if (canVote()) send({ t: 'phmap', id: cur }); }
  }
  function snapClipOnRes() { setTimeout(() => { if (R.ph === 'res') recStop(); }, 1500); } // onResults already froze a survivor clip
  function onEvt(e, from) {
    if (e.t === 'phvote') { if (api.isHost() && from !== myId()) return true; V = { v: e.v, end: now() + (+e.ms || 10000), votes: {}, ids: (e.ids || []).filter(id => PH_ARENAS.some(a => a.id === id)), mine: null, done: false, c: null }; renderVote(); return true; }
    if (e.t === 'phv') { if (api.isHost() && V && !V.done && V.v === e.v && V.ids.includes(e.id)) { V.votes[from] = e.id; V.c = tally(); send({ t: 'phvt', v: V.v, c: V.c }); renderVote(); } return true; }
    if (e.t === 'phvt') { if (V && V.v === e.v) { V.c = e.c || {}; renderVote(V.c); } return true; }
    if (e.t === 'phmap') { if (V && e.v === V.v && !V.done) { V.done = true; V.win = e.id; renderVote(e.c || V.c); setTimeout(() => { if (D.phVote) D.phVote.style.display = 'none'; }, 1800); } applyMap(e.id); return true; }
    return false;
  }
  function onOut(e) { if (e.by === myId() || e.id === myId()) snapClip(e.by === myId() ? 'catch' : 'caught'); }
  /** results screen: weekly board submit + SAVE CLIP for a survivor (or a catch clip still waiting) */
  function onResults({ team, survived, catches }) {
    const row = mount.querySelector('#phRes .row');
    if (survived && C.rec) snapClip('survived', 0); else if (C.clip && row && now() - (C.clipAt || 0) < 60000) addResBtn(row);
    if (team === 'H' || team === 'S') { stats.submits++; phSubmitRound({ catches: team === 'H' ? catches : 0, survived: team === 'S' && survived }).catch(() => {}); }
  }
  function reset() { recStop(); nearNext.clear(); arrows.length = 0; clearTimeout(cueT); C.clip = null; V = null; lastPh = ''; wK = 0; warnK = 0; if (pings) { for (const it of pings.items) { scene.remove(it.sp, it.ring); it.sp.material.dispose(); it.ring.material.dispose(); } pings.tex.dispose(); pings.ringGeo.dispose(); pings = null; } for (const k of Object.keys(D)) { try { D[k].remove(); } catch (e) { /* dom */ } delete D[k]; } clearTimeout(C.btnT); }
  function dispose() { reset(); try { const s = document.getElementById('phsoc-css'); if (s) s.remove(); } catch (e) { /* css */ } }
  const SOC = { SOCIAL, stats, update, onEvt, onOut, onResults, reset, dispose, arenaBuild: () => arenaById(cur).build, arenaId: () => cur, privCode: () => priv,
    test: { addArena: (id, name, icon, thumb) => addPhArena({ id, name, icon, thumb, build: PH_ARENAS[0].build }), whistleNow, openVote, castVote, closeVote, applyMap, snapClip, saveClip, clip: () => C.clip, rec: () => ({ on: !!C.rec, mime: C.mime, chunks: C.chunks.length, bytes: C.bytes, head: !!C.head }), vote: () => V && { v: V.v, ids: V.ids, done: V.done, win: V.win, c: V.c || tally(), mine: V.mine }, clipSupported } };
  if (isLocal()) window.__phSocial = SOC;
  return SOC;
}
