// Character creator (mobile-first). Everything renders live on the real avatar; the look is plain JSON saved to localStorage (and later the account).
import * as THREE from 'three';
import { previewRendererOpts, previewPixelRatio, guardPreviewCanvas, disposeRenderer, acquireOverlayGL, releaseOverlayGL } from '../game/glRecover.js';
import { loadBase, Avatar } from './avatar.js';
import { dress } from './dress.js';
import { animate } from './anim.js';
import * as C from './catalog.js';
import * as K from './look.js';
import { MORPHS } from './morph.js';
import { getRole, getUser, signInGoogle, signOut } from './online.js';
import { googleAllowed } from '../ui/gate.js';
import * as COS from './cosmetics.js';
import { CATS, ICONS, HAIR_CATS, ITEM_DEFAULTS, NEW_IDS } from './styleExtra.js'; // Style Pack: categories, icons, NEW badges, first-pick defaults
import { voicePickerEl, resolveVoice, setPlayerVoice, KEEM_VOICE, bodyGender, DEFAULT_VOICE, voicesFor, keemLocked } from './voices.js';
import { commitAppearance, playableBase, getPlayLook, selFromLook } from './chars.js';

const CSS = `
#mpc{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;background:radial-gradient(120% 90% at 50% 30%,#3b4252 0%,#1c2029 70%);color:#eef0f4;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;touch-action:none;user-select:none}
#mpc *{box-sizing:border-box}#mpc .hd{display:flex;align-items:center;gap:6px;padding:6px 8px;background:#12151bcc;z-index:3}
#mpc .hd b{flex:1;font-size:15px;letter-spacing:.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#mpc button{font:inherit;color:inherit;background:#2a303c;border:1px solid #3a4352;border-radius:8px;padding:7px 10px;font-size:13px;cursor:pointer}
#mpc button:active{background:#3b4558}#mpc button.on{background:#d98a2b;border-color:#ffe08a;color:#1a1208;box-shadow:0 0 0 3px #ffe08a}#mpc button.pri{background:#2f8f5b;border-color:#49b97c}
#mpc .vlist{display:flex;flex-direction:column;gap:6px}#mpc .vrow{display:flex;align-items:stretch;gap:6px}#mpc .vrow .vpick{flex:1;min-height:44px;text-align:left;padding:7px 10px;border-radius:10px;border:1px solid #3a4352;background:#1b212c;color:#eef0f4}#mpc .vrow.on .vpick,#mpc .vrow .vpick.on{border-color:#49b97c;background:#1a3a28}#mpc .vrow .vpick b{display:block;font:700 13px system-ui}#mpc .vrow .vblurb{display:block;font:600 11px/1.25 system-ui;opacity:.75;margin-top:2px}#mpc .vrow .vprev{flex:none;min-width:64px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid #f0a94766;background:#12151bcc;color:#f0a947;font:700 11px system-ui}#mpc .vrow.soon{opacity:.58}#mpc .vrow.soon .vpick{border-color:#2a303c;background:#12151b;color:#9aa89e;cursor:default}#mpc .vrow.soon .vblurb{color:#f0a947;opacity:.95}
#mpc .stage{min-width:0;position:relative;flex:1 1 44%;min-height:150px}#mpc canvas{width:100%;height:100%;display:block}
#mpc .acct{position:absolute;left:8px;top:46px;z-index:3;display:flex;align-items:center;gap:6px;flex-wrap:wrap;max-width:92%;font-size:12px;background:#12151bcc;border-radius:8px;padding:4px 6px}#mpc .acct button{padding:5px 8px;font-size:12px}#mpc .acct .gsi{background:#fff;color:#222;border-color:#fff;font-weight:600}#mpc .cam{position:absolute;left:8px;bottom:8px;display:flex;flex-direction:row;flex-wrap:wrap;gap:5px;max-width:92%}#mpc .cam button{padding:5px 8px;font-size:12px;background:#12151bcc}
#mpc .nm{position:absolute;left:8px;top:8px}#mpc .nm input{background:#12151bcc;border:1px solid #3a4352;color:#fff;border-radius:8px;padding:6px 8px;width:140px;font-size:13px}
#mpc .pn{min-width:0;overflow:hidden;flex:1 1 56%;display:flex;flex-direction:column;background:#161a22;border-top:1px solid #2c3441;min-height:0}
#mpc .tabs{display:flex;flex-wrap:nowrap;margin:0;gap:4px;overflow-x:auto;padding:6px;scrollbar-width:none;flex:none}#mpc .tabs::-webkit-scrollbar{display:none}#mpc .tabs button{white-space:nowrap;flex:none;padding:6px 10px}
#mpc .stage,#mpc .stage canvas{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}#mpc .body{flex:1;overflow-y:auto;padding:6px 10px 18px;min-height:0;-webkit-overflow-scrolling:touch;touch-action:pan-y}
#mpc .row{display:flex;align-items:center;gap:8px;margin:7px 0;font-size:13px}#mpc .row label{width:116px;flex:none;color:#b8c0cf}#mpc .row input[type=range]{flex:1;min-width:0;accent-color:#d98a2b;height:26px}
#mpc .row .v{width:34px;text-align:right;color:#8c96a8;font-size:11px;flex:none}
#mpc h4{margin:12px 0 4px;font-size:12px;letter-spacing:.8px;text-transform:uppercase;color:#d98a2b}
#mpc .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px}#mpc .grid button{padding:8px 6px;font-size:12px;line-height:1.15;min-height:40px;text-align:center;position:relative}
#mpc .grid button .st{position:absolute;right:3px;top:1px;font-size:13px;opacity:.55}#mpc .grid button .st.f{opacity:1;color:#ffd24a}
#mpc .sw{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}#mpc .sw i{width:30px;height:30px;border-radius:50%;border:2px solid #0006;cursor:pointer;display:block;flex:none}#mpc .sw i.on{outline:3px solid #fff;outline-offset:1px}
#mpc .sw input[type=color]{width:34px;height:34px;padding:0;border:0;background:none;border-radius:50%}
#mpc .search{width:100%;background:#0f1218;border:1px solid #3a4352;color:#fff;border-radius:8px;padding:8px;font-size:14px;margin:4px 0}#mpc .chips{display:flex;gap:5px;flex-wrap:wrap;margin:4px 0}#mpc .chips button{padding:4px 9px;font-size:12px;border-radius:14px}
#mpc .cnt{font-size:11px;color:#8c96a8;margin:2px 0 4px}#mpc .note{font-size:12px;color:#8c96a8;margin:6px 0}
#mpc .grid button .pr{display:block;font-size:10px;color:#ffd24a;margin-top:2px}#mpc .grid button.try{box-shadow:inset 0 0 0 2px #49b97c}
#mpc .buybar{position:absolute;right:8px;top:8px;z-index:4;display:none;gap:6px;align-items:center;background:#12151ce6;border:1px solid #3a4352;border-radius:8px;padding:5px 8px;font-size:12px;max-width:62%}
#mpc .buybar.on{display:flex}#mpc .buybar b{font-weight:600}
@media (orientation:landscape) and (min-width:700px){#mpc{flex-direction:row}#mpc .hd{position:absolute;left:0;right:0;top:0;background:none}#mpc .stage{flex:1 1 55%}#mpc .pn{flex:0 0 45%;border-top:0;border-left:1px solid #2c3441;padding-top:44px}}
`;
const el = (t, p = {}, ...kids) => { const e = document.createElement(t); for (const k in p) { if (k === 'cls') e.className = p[k]; else if (k === 'on') for (const ev in p.on) e.addEventListener(ev, p.on[ev]); else if (k === 'html') e.innerHTML = p[k]; else e.setAttribute(k, p[k]); } for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const clone = o => JSON.parse(JSON.stringify(o));

export async function openCreator({ onClose, onPlay, look: initial } = {}) {
  if (!document.getElementById('mpc-css')) document.head.append(el('style', { id: 'mpc-css' }, CSS));
  let src = initial;
  if (!src) { try { src = getPlayLook(); } catch (e) { src = null; } }
  let look = src ? playableBase(src) : (K.loadLook() || K.defaultLook('mp_m1')); let favs = K.loadFavs(); const undo = [];
  const root = el('div', { id: 'mpc' }); const hd = el('div', { cls: 'hd' }); const stage = el('div', { cls: 'stage' }); const pn = el('div', { cls: 'pn' }); const tabsEl = el('div', { cls: 'tabs' }); const body = el('div', { cls: 'body' });
  pn.append(tabsEl, body); root.append(hd, stage, pn); document.body.append(root);
  const canvas = el('canvas'); stage.append(canvas);
  // buybar is created after helpers; attached below once defined
  let glHeld = false, closed = false, renderer = null;
  try { glHeld = true; acquireOverlayGL(); renderer = new THREE.WebGLRenderer(previewRendererOpts({ canvas, alpha: true })); } catch (e) { if (glHeld) { glHeld = false; releaseOverlayGL(); } root.remove(); throw e; }
  guardPreviewCanvas(canvas); renderer.setPixelRatio(previewPixelRatio(2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#dfe6ff', '#5a5448', 1.15)); const key = new THREE.DirectionalLight('#fff4e6', 2.3); key.position.set(1.6, 2.6, 3); scene.add(key); const rim = new THREE.DirectionalLight('#9bb4ff', .9); rim.position.set(-2, 2, -2.5); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(.9, 48), new THREE.MeshStandardMaterial({ color: '#2a303c', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.002; scene.add(floor);
  const cam = new THREE.PerspectiveCamera(30, 1, .05, 30); let av = null, spin = .35, zoom = 1, view = 'full', camY = .9, camD = 4.3, targetY = .9, targetD = 4.3, tx = 0; const hold = { down: false, x: 0 };
  const VIEWS = { full: () => [.92, 4.0], head: () => [av.head2 ? av.head2.C.y - .015 : av.tpl.lm.chinY + av.tpl.lm.hh * .5, 1.5], upper: () => [1.25, 2.9], hands: () => [.85, 1.9], feet: () => [.25, 2.2] };
  function setView(v) { view = v; const [y, d] = VIEWS[v](); targetY = y * (av.root.scale.y); targetD = d * Math.max(.9, av.root.scale.y); }
  async function rebuild(base) { if (av) { scene.remove(av.root); av.dispose(); av = null; } const tpl = await loadBase(base); av = new Avatar(tpl); scene.add(av.root); apply(); setView(view); }
  const wallet = () => (window.__atq && window.__atq.save) || {};
  const pieceId = (v) => (!v || v === 'none') ? null : (typeof v === 'string' ? v : v.id);
  const isUnpaid = (id) => !!(id && COS.priceOf(id) > 0 && !COS.ownedCosmetic(wallet(), id));
  function collectIds(L) {
    const ids = []; const w = L.worn || {}, a = L.acc || {};
    for (const k of Object.keys(w)) { const id = pieceId(w[k]); if (id) ids.push(id); }
    for (const k of Object.keys(a)) {
      const v = a[k];
      if (Array.isArray(v)) v.forEach(x => { const id = typeof x === 'string' ? x : pieceId(x); if (id) ids.push(id); });
      else { const id = pieceId(v); if (id) ids.push(id); }
    }
    return ids;
  }
  function stripUnpaid(L, base) {
    const o = clone(L), B = base || K.defaultLook(L.base);
    const revert = (group, slot) => {
      const id = pieceId(o[group] && o[group][slot]);
      if (!isUnpaid(id)) return;
      const prev = B[group] && B[group][slot];
      o[group][slot] = isUnpaid(pieceId(prev)) ? (slot === 'top' || slot === 'pants' || slot === 'shoes' ? (K.defaultLook(L.base)[group] || {})[slot] : null) : (prev == null ? null : clone(prev));
    };
    if (o.worn) for (const k of Object.keys(o.worn)) revert('worn', k);
    if (o.acc) {
      if (Array.isArray(o.acc.pierce)) o.acc.pierce = o.acc.pierce.filter(x => !isUnpaid(typeof x === 'string' ? x : pieceId(x)));
      for (const k of Object.keys(o.acc)) if (k !== 'pierce') revert('acc', k);
    }
    return o;
  }
  let ownedSnap = clone(look);
  let lastPreviewId = null;
  function currentPreview() { const ids = collectIds(look).filter(isUnpaid); return ids.length ? (ids.includes(lastPreviewId) ? lastPreviewId : ids[ids.length - 1]) : null; }
  const buybar = el('div', { cls: 'buybar' }); stage.append(buybar);
  function refreshBuyBar() {
    const id = currentPreview(); buybar.classList.toggle('on', !!id); buybar.innerHTML = '';
    if (!id) return;
    const p = COS.priceOf(id);
    buybar.append(el('span', {}, 'Trying on '), el('b', {}, COS.itemName(id)), el('span', {}, ' · $' + p),
      el('button', { cls: 'pri', on: { click: buyCurrent } }, 'Buy $' + p));
  }
  function buyCurrent() {
    const id = currentPreview(); if (!id) return;
    const W = wallet(), p = COS.priceOf(id);
    if ((W.cash | 0) < p) { alert('You need $' + p + '. Earn cash in Story, Survival or Online.'); return; }
    if (!COS.buyCosmetic(W, id)) return;
    try { if (window.__atq) { window.__atq.save = W; if (typeof window.__atq.persist === 'function') window.__atq.persist(); } } catch (e) { /* ignore */ }
    lastPreviewId = null; ownedSnap = stripUnpaid(clone(look), ownedSnap); K.saveLook(look); refreshBuyBar(); renderBody(true);
  }
  let dirty = false; function apply() { if (!av) return; try { dress(av, look); } catch (e) { console.error('dress failed', e); } if (!collectIds(look).some(isUnpaid)) { K.saveLook(look); ownedSnap = clone(look); } refreshBuyBar(); }
  const sched = () => { dirty = true; }; const push = () => { undo.push(clone(look)); if (undo.length > 40) undo.shift(); };
  const change = (fn, skipUndo) => { if (!skipUndo) push(); fn(); const ids = collectIds(look).filter(isUnpaid); if (ids.length) lastPreviewId = ids[ids.length - 1]; sched(); refreshHead(); };
  // ---- interaction
  // full 360° drag/swipe spin (no clamp, with a little inertia), two-finger pinch to zoom, double-tap = face close-up / back to full body
  const ptr = new Map(); let pinch0 = 0, spinV = 0, lastTap = 0, moved = 0;
  stage.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.acct,.cam')) return; ptr.set(e.pointerId, [e.clientX, e.clientY]); hold.down = ptr.size === 1; hold.x = e.clientX; spinV = 0; moved = 0; try { stage.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  stage.addEventListener('pointermove', e => { if (!ptr.has(e.pointerId)) return; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0 > 0) targetD = Math.min(7, Math.max(.8, targetD * (pinch0 / d))); pinch0 = d; return; }
    if (hold.down) { const dx = e.clientX - hold.x; spin += dx * .012; spinV = dx * .012 / Math.max(.008, 1 / 60); moved += Math.abs(dx); hold.x = e.clientX; } });
  const up = e => { ptr.delete(e.pointerId); if (!ptr.size) { if (hold.down && moved < 6) { const n = performance.now(); if (n - lastTap < 350) setView(view === 'head' ? 'full' : 'head'); lastTap = n; } hold.down = false; } else { const [p0] = [...ptr.values()]; hold.x = p0[0]; hold.down = true; } };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); targetD = Math.min(7, Math.max(.8, targetD * (1 + e.deltaY * .001))); }, { passive: false });
  let running = true, last = performance.now(), t = 0; const animMode = { v: 'idle' };
  function frame(now) { if (!running) return; const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt; const w = stage.clientWidth, h = stage.clientHeight; if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    if (dirty) { dirty = false; apply(); } camY += (targetY - camY) * Math.min(1, dt * 7); camD += (targetD - camD) * Math.min(1, dt * 7); if (!hold.down && Math.abs(spinV) > .02) { spin += spinV * dt; spinV *= Math.pow(.04, dt); } if (av) { av.root.rotation.y = spin; animate(av, t, animMode.v === 'walk' ? 1 : 0); } const aspect = cam.aspect; const dd = aspect < .8 ? camD * (1 + (.8 - aspect) * .55) : camD; cam.position.set(0, camY + .06, dd); cam.lookAt(0, camY, 0); renderer.render(scene, cam); requestAnimationFrame(frame); }
  // ---- UI builders
  const slider = (label, get, set, min = -1, max = 1, step = .01) => { const v = el('span', { cls: 'v' }, (+get()).toFixed(2)); const inp = el('input', { type: 'range', min, max, step, value: get() }); let pushed = false; inp.addEventListener('input', () => { if (!pushed) { push(); pushed = true; } set(+inp.value); v.textContent = (+inp.value).toFixed(2); sched(); }); inp.addEventListener('change', () => { pushed = false; }); return el('div', { cls: 'row' }, el('label', {}, label), inp, v); };
  const swatches = (list, cur, pick, allowPicker = true) => { const w = el('div', { cls: 'sw' }); const draw = c => { w.innerHTML = ''; for (const col of list) w.append(el('i', { style: 'background:' + col, cls: (col || '').toLowerCase() === (c || '').toLowerCase() ? 'on' : '', on: { click: () => { pick(col); draw(col); } } })); if (allowPicker) w.append(el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#888888', on: { input: e => { pick(e.target.value); }, change: e => { draw(e.target.value); } } })); }; draw(cur); return w; };
  const colorRow = (label, list, get, set) => [el('h4', {}, label), swatches(list, get(), c => change(() => set(c), false))];
  const choices = (names, cur, pick, o = {}) => { const g = el('div', { cls: 'grid' }); names.forEach((n, i) => g.append(el('button', { cls: cur === i ? 'on' : '', on: { click: () => { pick(i); [...g.children].forEach((b, j) => b.classList.toggle('on', j === i)); } } }, n))); return g; };
  // searchable catalog grid with gender filter + favourites
  function catalogGrid(list, curId, pick, o = {}) {
    const wrap = el('div'); const f = look.base.startsWith('mp_f') ? 'f' : 'm'; let q = '', gf = o.gender === false ? 'all' : f, onlyFav = false, cat = null; const cnt = el('div', { cls: 'cnt' }); const grid = el('div', { cls: 'grid' });
    const search = el('input', { cls: 'search', placeholder: 'Search ' + list.length + ' styles…', on: { input: e => { q = e.target.value.toLowerCase(); draw(); } } });
    const chips = el('div', { cls: 'chips' }); const mk = (lab, fn, on) => { const b = el('button', { cls: on ? 'on' : '', on: { click: () => { fn(b); draw(); } } }, lab); chips.append(b); return b; };
    if (o.gender !== false) { const all = mk('All', () => { gf = 'all'; sync(); }, gf === 'all'), mine = mk(f === 'f' ? 'Feminine' : 'Masculine', () => { gf = f; sync(); }, gf === f); var sync = () => { all.classList.toggle('on', gf === 'all'); mine.classList.toggle('on', gf === f); }; }
    const fb = mk('★ Favourites', b => { onlyFav = !onlyFav; b.classList.toggle('on', onlyFav); }, false);
    if (o.cats) for (const [lab, set] of [['All types', null], ...o.cats]) { const cb = mk(lab, b => { cat = set; [...chips.querySelectorAll('[data-cat]')].forEach(x => x.classList.remove('on')); b.classList.add('on'); }, !set); cb.dataset.cat = '1'; } // Style Pack category chips
    function draw() { grid.innerHTML = ''; let n = 0; for (const it of list) { const id = it[0], nm = it[1], gd = it[2]; if (o.gender !== false && gf !== 'all' && typeof gd === 'string' && gd.length === 1 && gd !== 'u' && gd !== gf) continue; const fk = (o.fav || 'x') + ':' + id; if (onlyFav && !favs.has(fk)) continue; if (q && !(nm.toLowerCase().includes(q) || id.includes(q))) continue; if (cat && !(typeof cat === 'function' ? cat(id, it) : cat instanceof RegExp ? cat.test(id) : cat.has(id))) continue; n++;
        const star = el('span', { cls: 'st' + (favs.has(fk) ? ' f' : ''), on: { click: e => { e.stopPropagation(); favs.has(fk) ? favs.delete(fk) : favs.add(fk); K.saveFavs(favs); star.className = 'st' + (favs.has(fk) ? ' f' : ''); star.textContent = favs.has(fk) ? '★' : '☆'; } } }, favs.has(fk) ? '★' : '☆');
        const price = COS.priceOf(id), unpaid = isUnpaid(id), trying = curId === id && unpaid;
        const tag = price && unpaid ? el('span', { cls: 'pr' }, trying ? 'Trying on · $' + price : '$' + price) : (price && !unpaid ? el('span', { cls: 'pr', style: 'color:#9ad' }, 'Owned') : null);
        const nw = o.isNew && o.isNew(id, it) ? el('span', { cls: 'pr', style: 'color:#7ee0a0' }, 'NEW') : null; grid.append(el('button', { cls: (curId === id ? 'on' : '') + (trying ? ' try' : ''), on: { click: () => { lastPreviewId = id; pick(id); curId = id; [...grid.children].forEach(b => { const on = b.dataset.id === id; b.classList.toggle('on', on); }); } }, 'data-id': id }, (o.icon ? o.icon + ' ' : '') + nm, star, tag, nw)); } cnt.textContent = n + ' of ' + list.length + ' shown'; }
    draw(); wrap.append(search, chips, cnt, grid); return wrap;
  }
  const worn = (slot, tbl, o = {}) => { // clothing slot panel: style grid + pattern + colours
    const p = look.worn[slot]; const f = [];
    f.push(el('div', { cls: 'row' }, el('button', { cls: !p ? 'on' : '', on: { click: () => { change(() => look.worn[slot] = null); renderBody(); } } }, 'None')));
    f.push(catalogGrid(tbl, p && p.id, id => { change(() => { const keep = look.worn[slot]; const dfl = ITEM_DEFAULTS[id]; look.worn[slot] = dfl ? { ...(keep || {}), id, c: dfl.c, c2: dfl.c2, p: dfl.p } : keep ? { ...keep, id } : { id, c: pickCol(), c2: '#ffffff', p: 0 }; }); renderBody(true); }, { fav: slot, cats: CATS[slot], icon: ICONS[slot], isNew: id => NEW_IDS.has(id) }));
    if (p && slot === 'shoes') {
      const pats = C.SHOE_PATTERNS || C.PATTERNS;
      const cur = p.sp != null ? p.sp : 0;
      f.push(el('h4', {}, 'Design (' + pats.length + ')'), el('div', { cls: 'chips' }, pats.map((n, i) => el('button', { cls: cur === i ? 'on' : '', on: { click: () => change(() => { look.worn[slot].sp = i; look.worn[slot].p = i; }) } }, n))));
      f.push(...colorRow('Main colour', C.SWATCH.cloth, () => p.c, c => { look.worn[slot].c = c; }));
      f.push(...colorRow('Accent colour', C.SWATCH.cloth, () => p.c2, c => { look.worn[slot].c2 = c; }));
      f.push(...colorRow('Sole colour', ['#f2f2f0', '#17181b', '#c8a27a', '#8a8f98', '#c0392b', '#2f5fa8', '#d9b44a', '#1b1c1f'], () => p.sole, c => { look.worn[slot].sole = c; }));
      f.push(...colorRow('Lace colour', ['#f2f2f0', '#17181b', '#c0392b', '#2f5fa8', '#e9b949', '#8a8f98', '#d9b44a', '#c8a27a'], () => p.lace || '#f2f2f0', c => { look.worn[slot].lace = c; }));
    } else if (p) { f.push(el('h4', {}, 'Fabric pattern (' + C.PATTERNS.length + ')'), el('div', { cls: 'chips' }, C.PATTERNS.map((n, i) => el('button', { cls: (p.p || 0) === i ? 'on' : '', on: { click: () => change(() => { look.worn[slot].p = i; }) , }}, n)))); f.push(...colorRow('Main colour', C.SWATCH.cloth, () => p.c, c => { look.worn[slot].c = c; }), ...colorRow('Pattern / accent colour', C.SWATCH.cloth, () => p.c2, c => { look.worn[slot].c2 = c; })); }
    return f;
  };
  const pickCol = () => C.SWATCH.cloth[Math.floor(Math.random() * C.SWATCH.cloth.length)];
  const accSlot = (slot, list, o = {}) => { // accessory slot: style grid + metal/gem/colour
    const p = look.acc[slot]; const f = [el('div', { cls: 'row' }, el('button', { cls: !p ? 'on' : '', on: { click: () => { change(() => look.acc[slot] = null); renderBody(true); } } }, 'None'), o.mirror ? el('button', { on: { click: () => { change(() => look.acc[o.mirror] = look.acc[slot] ? { ...look.acc[slot] } : null); } } }, 'Copy to other side') : null)];
    f.push(catalogGrid(list, p && p.id, id => { change(() => { const k = look.acc[slot]; const hd = slot === 'hat' && C.HAT_DEFAULTS[id]; look.acc[slot] = hd ? { ...(k || { m: 0, g: 0, p: 0 }), id, c: hd[0], c2: hd[1] } : k ? { ...k, id } : { id, m: 0, g: 0, c: pickCol(), c2: '#1a1a1a', p: 0 }; }); renderBody(true); }, { gender: false, fav: slot, icon: ICONS[slot === 'bag' ? 'bag' : slot], isNew: id => NEW_IDS.has(id) }));
    if (p) { if (o.metal !== false) f.push(el('h4', {}, 'Metal'), el('div', { cls: 'sw' }, C.SWATCH.metal.map((c, i) => el('i', { style: 'background:' + c, title: C.SWATCH.metalName[i], cls: (p.m || 0) === i ? 'on' : '', on: { click: () => { change(() => look.acc[slot].m = i); renderBody(true); } } })))); if (o.gem) f.push(el('h4', {}, o.gemLabel || 'Gem / lens colour'), el('div', { cls: 'sw' }, C.SWATCH.gem.map((c, i) => el('i', { style: 'background:' + c, cls: (p.g || 0) === i ? 'on' : '', on: { click: () => { change(() => look.acc[slot].g = i); renderBody(true); } } })))); if (o.color) f.push(...colorRow(o.colorLabel || 'Colour', C.SWATCH.cloth, () => p.c, c => { look.acc[slot].c = c; }), ...(o.color2 ? colorRow('Accent colour', C.SWATCH.cloth, () => p.c2, c => { look.acc[slot].c2 = c; }) : [])); }
    return f;
  };
  const ms = (grp) => MORPHS[grp].map(([k, lab]) => slider(lab, () => look.morph[k] || 0, v => { look.morph[k] = v; }));
  const TABS = [
    ['Body', () => [el('h4', {}, 'Base body (original models)'), el('div', { cls: 'grid' }, C.BASES.map(b => el('button', { cls: look.base === b.id ? 'on' : '', on: { click: async () => { if (look.base === b.id) return; push(); look.base = b.id; if (b.g !== (look.hair && C.HAIR.find(h => h[0] === look.hair.id)?.[2])) { const d = K.defaultLook(b.id); look.hair.id = d.hair.id; look.worn.top = d.worn.top; look.worn.pants = d.worn.pants; } const g = bodyGender(look); if (!voicesFor(g, { readyOnly: true }).some(v => v.id === look.voice)) { look.voice = DEFAULT_VOICE[g]; setPlayerVoice(look.voice, look); } await rebuild(b.id); renderBody(); } } }, b.label))),
      el('h4', {}, 'Proportions'), slider('Height', () => look.height, v => look.height = v), ...ms('body'), el('div', { cls: 'note' }, 'Sliders change the real mesh (muscle, belly, chest, shoulders, hips, legs, neck), not just a texture.')]],
    ['Voice', () => [el('h4', {}, 'Your voice'), voicePickerEl(el, look, { locked: keemLocked(look), onChange: id => { look.voice = id; setPlayerVoice(id, look); } })]],
    ['Skin', () => [el('h4', {}, 'Skin tone (' + C.SKIN_PRESETS.length + ' presets + slider)'), el('div', { cls: 'sw' }, C.SKIN_PRESETS.map(t => el('i', { style: 'background:#' + skinHex(t), cls: Math.abs(look.skin.t - t) < .01 ? 'on' : '', on: { click: () => { change(() => look.skin.t = t); renderBody(true); } } }))), slider('Tone (fine)', () => look.skin.t, v => look.skin.t = v, 0, 1), slider('Undertone', () => look.skin.u, v => look.skin.u = v), el('h4', {}, 'Details'),
      slider('Freckles', () => look.skinx.freckles, v => look.skinx.freckles = Math.round(v), 0, 3, 1), slider('Moles', () => look.skinx.moles, v => look.skinx.moles = Math.round(v), 0, 3, 1), slider('Age lines', () => look.skinx.age, v => look.skinx.age = v, 0, 1),
      el('h4', {}, 'Scars'), choices(C.MAKEUP.scars, look.skinx.scar, i => change(() => look.skinx.scar = i)), el('div', { cls: 'row' }, el('label', {}, 'Scar side'), el('button', { on: { click: () => change(() => look.skinx.scarSide *= -1) } }, 'Flip')), el('h4', {}, 'Tattoos'), choices(C.MAKEUP.tattoo, look.skinx.tattoo, i => change(() => look.skinx.tattoo = i)), ...colorRow('Ink colour', C.SWATCH.tattoo, () => look.skinx.tattooCol, c => look.skinx.tattooCol = c)]],
    ['Face', () => [el('h4', {}, 'Face shape'), ...ms('head'), el('h4', {}, 'Ear shape (' + C.EARS.length + ')'), choices(C.EARS, (look.ears && look.ears.s) || 0, i => change(() => { look.ears = look.ears || { s: 0 }; look.ears.s = i; })), ...ms('ears')]],
    ['Eyes', () => [el('h4', {}, 'Eye shape (' + C.EYES.length + ')'), choices(C.EYES.map(e => e[0]), look.eyes.s, i => change(() => look.eyes.s = i)), slider('Size', () => look.eyes.size, v => look.eyes.size = v), slider('Spacing', () => look.eyes.space, v => look.eyes.space = v), slider('Tilt', () => look.eyes.tilt, v => look.eyes.tilt = v), slider('Lashes', () => look.eyes.lash, v => look.eyes.lash = v, 0, 1), ...colorRow('Eye colour', C.SWATCH.eye, () => look.eyes.col, c => look.eyes.col = c)]],
    ['Brows', () => [el('h4', {}, 'Brow shape (' + C.BROWS.length + ')'), choices(C.BROWS.map(e => e[0]), look.brows.s, i => change(() => look.brows.s = i)), slider('Thickness', () => look.brows.thick, v => look.brows.thick = v), slider('Arch', () => look.brows.arch, v => look.brows.arch = v), el('h4', {}, 'Eyebrow slits'), choices(C.BROW_SLITS.map(s => s[1]), Math.max(0, C.BROW_SLITS.findIndex(s => s[2] === (look.brows.slit || 0) && s[3] === (look.brows.slitSide || 0))), i => change(() => { const s = C.BROW_SLITS[i]; look.brows.slit = s[2]; look.brows.slitSide = s[3]; })), ...colorRow('Brow colour (auto = hair)', C.SWATCH.hair, () => look.brows.col, c => look.brows.col = c), el('div', { cls: 'row' }, el('button', { on: { click: () => change(() => look.brows.col = null) } }, 'Match hair'))]],
    ['Nose & mouth', () => [el('h4', {}, 'Nose type (' + C.NOSES.length + ')'), choices(C.NOSES.map(e => e[0]), look.nose.s, i => change(() => look.nose.s = i)), ...ms('nose'), el('h4', {}, 'Mouth type (' + C.MOUTHS.length + ')'), choices(C.MOUTHS.map(e => e[0]), look.mouth.s, i => change(() => look.mouth.s = i)), slider('Lip fullness', () => look.mouth.full, v => look.mouth.full = v), slider('Mouth width', () => look.mouth.width, v => look.mouth.width = v), ...ms('mouth'), ...colorRow('Lip colour', C.SWATCH.lip, () => look.mouth.col, c => look.mouth.col = c), el('div', { cls: 'row' }, el('button', { on: { click: () => change(() => look.mouth.col = null) } }, 'Natural lips'))]],
    ['Makeup', () => [el('h4', {}, 'Eyeshadow'), choices(C.MAKEUP.shadow, look.makeup.shadow, i => change(() => look.makeup.shadow = i)), ...colorRow('Shadow colour', C.SWATCH.shadow, () => look.makeup.shadowCol, c => look.makeup.shadowCol = c), el('h4', {}, 'Eyeliner'), choices(C.MAKEUP.liner, look.makeup.liner, i => change(() => look.makeup.liner = i)), el('h4', {}, 'Blush'), choices(C.MAKEUP.blush, look.makeup.blush, i => change(() => look.makeup.blush = i)), el('h4', {}, 'Lipstick'), choices(C.MAKEUP.lipstick, look.makeup.lip, i => change(() => look.makeup.lip = i)), ...colorRow('Lipstick colour', C.SWATCH.lip, () => look.makeup.lipCol, c => look.makeup.lipCol = c)]],
    ['Hair', () => [catalogGrid(C.HAIR, look.hair.id, id => { change(() => look.hair.id = id); }, { fav: 'hair', icon: ICONS.hair, isNew: id => NEW_IDS.has(id), cats: [['NEW', (id, it) => (it[4] || 0) >= 3], ...HAIR_CATS, ['Short', (id, it) => C.hairLen(it) === 's'], ['Medium', (id, it) => C.hairLen(it) === 'm'], ['Long', (id, it) => C.hairLen(it) === 'l']] }), ...colorRow('Hair colour (' + C.SWATCH.hair.length + ' presets + picker)', C.SWATCH.hair, () => look.hair.c, c => look.hair.c = c), ...colorRow('Highlight / tips colour', C.SWATCH.hair, () => look.hair.c2, c => look.hair.c2 = c)]],
    ['Beard', () => [el('h4', {}, 'Beard style (' + C.BEARDS.length + ')'), choices(C.BEARDS.map(b => b[1]), C.BEARDS.findIndex(b => b[0] === look.beard.id), i => change(() => look.beard.id = C.BEARDS[i][0])), slider('Length', () => look.beard.len, v => look.beard.len = v, 0, 1), slider('Density', () => look.beard.dens, v => look.beard.dens = v, 0, 1), ...colorRow('Beard colour', C.SWATCH.hair, () => look.beard.c, c => look.beard.c = c), el('div', { cls: 'row' }, el('button', { on: { click: () => change(() => look.beard.c = null) } }, 'Match hair')),
      el('h4', {}, 'Mustache style (' + C.STACHES.length + ')'), choices(C.STACHES.map(b => b[1]), C.STACHES.findIndex(b => b[0] === look.stache.id), i => change(() => look.stache.id = C.STACHES[i][0])), slider('Length', () => look.stache.len, v => look.stache.len = v, 0, 1), slider('Density', () => look.stache.dens, v => look.stache.dens = v, 0, 1), ...colorRow('Mustache colour', C.SWATCH.hair, () => look.stache.c, c => look.stache.c = c)]],
    ['Tops', () => worn('top', C.TOPS)], ['Jackets', () => worn('jacket', C.JACKETS)], ['Pants', () => worn('pants', C.PANTS)], ['Shoes', () => worn('shoes', C.SHOES)], ['Gloves', () => worn('gloves', C.GLOVES.map(g => [g[0], g[1], 'u']))],
    ['Hats', () => accSlot('hat', C.HATS, { metal: false, color: true, color2: true, colorLabel: 'Hat colour' })],
    ['Glasses', () => accSlot('glasses', C.GLASSES_LIST, { gem: true, gemLabel: 'Lens tint (clear styles)' })],
    ['Ears', () => [el('h4', {}, 'Left ear'), ...accSlot('earL', C.EARRINGS, { gem: true, mirror: 'earR' }), el('h4', {}, 'Right ear'), ...accSlot('earR', C.EARRINGS, { gem: true, mirror: 'earL' })]],
    ['Piercings', () => [el('div', { cls: 'cnt' }, 'Tap to toggle. Metal for all piercings:'), el('div', { cls: 'sw' }, C.SWATCH.metal.map((c, i) => el('i', { style: 'background:' + c, cls: (look.pm ?? 1) === i ? 'on' : '', on: { click: () => { change(() => look.pm = i); renderBody(true); } } }))), el('div', { cls: 'grid' }, C.PIERCINGS.map(p => el('button', { cls: look.acc.pierce.includes(p[0]) ? 'on' : '', on: { click: e => { change(() => { const a = look.acc.pierce; const i = a.indexOf(p[0]); i >= 0 ? a.splice(i, 1) : a.push(p[0]); }); e.target.classList.toggle('on'); } } }, p[1])))]],
    ['Necklace', () => accSlot('neck', C.NECKLACES, { gem: true, gemLabel: 'Pendant / bead colour', color: true, colorLabel: 'Scarf / cord colour', gender: false })],
    ['Wrists', () => [el('h4', {}, 'Left wrist'), ...accSlot('wristL', C.WRISTS, { gem: true, color: true, colorLabel: 'Band colour', mirror: 'wristR' }), el('h4', {}, 'Right wrist'), ...accSlot('wristR', C.WRISTS, { gem: true, color: true, colorLabel: 'Band colour', mirror: 'wristL' })]],
    ['Rings', () => [el('h4', {}, 'Left hand'), ...accSlot('ringL', C.RINGS, { gem: true, mirror: 'ringR' }), el('h4', {}, 'Right hand'), ...accSlot('ringR', C.RINGS, { gem: true, mirror: 'ringL' })]],
    ['Bags & belts', () => [el('h4', {}, 'Bag'), ...accSlot('bag', C.BAGS, { color: true, color2: true, gender: false }), el('h4', {}, 'Belt'), ...accSlot('belt', C.BELTS, { color: true })]],
    ['Masks', () => [el('div', { cls: 'row' }, el('button', { cls: !look.mask ? 'on' : '', on: { click: () => { change(() => look.mask = null); renderBody(true); } } }, 'None')), el('div', { cls: 'grid' }, C.MASKS.map(m => el('button', { cls: look.mask && look.mask.id === m[0] ? 'on' : '', on: { click: () => { change(() => look.mask = { id: m[0], c: look.mask?.c || '#2a2f38', c2: '#ffffff' }); renderBody(true); } } }, m[1]))), ...(look.mask ? colorRow('Mask colour', C.SWATCH.cloth, () => look.mask.c, c => look.mask.c = c) : [])]],
    ['Looks', () => looksPanel()],
  ];
  const skinHex = t => { const c = new THREE.Color(); const S = ['#f7dcc9', '#f0c8a8', '#e2ad86', '#cf9468', '#b3774f', '#8f5a38', '#6d4128', '#4d2b1a', '#33190f']; const x = Math.min(.9999, t) * 8, i = Math.floor(x); return new THREE.Color(S[i]).lerp(new THREE.Color(S[i + 1]), x - i).getHexString(); };
  function looksPanel() {
    const slots = K.loadSlots(); const f = [el('div', { cls: 'row' }, el('button', { cls: 'pri', on: { click: () => { const s = K.loadSlots(); s.push(clone(look)); K.saveSlots(s); renderBody(true); } } }, 'Save this look to slots')), el('button', { on: { click: () => { const code = K.exportCode(look); navigator.clipboard?.writeText(code); prompt('Share code (copied if allowed):', code); } } }, 'Share code'), el('button', { on: { click: () => { const c = prompt('Paste a share code'); if (!c) return; const l = K.importCode(c); if (l) { push(); look = l; rebuild(look.base).then(() => renderBody()); } else alert('That code is not valid.'); } } }, 'Import'), el('h4', {}, 'Saved looks (' + slots.length + ')')];
    const g = el('div', { cls: 'grid' }); slots.forEach((l, i) => g.append(el('button', { on: { click: () => { push(); look = K.normalize(clone(l)); rebuild(look.base).then(() => renderBody()); } } }, (l.name || 'Look') + ' · ' + l.base.replace('mp_', '')), el('button', { on: { click: () => { const s = K.loadSlots(); s.splice(i, 1); K.saveSlots(s); renderBody(true); } } }, '🗑 delete'))); f.push(g);
    f.push(el('h4', {}, 'Catalog size'), ...Object.entries(C.COUNTS()).map(([k, v]) => el('div', { cls: 'cnt' }, k + ': ' + v.styles + ' styles · ' + v.items + ' items' + (v.combos ? ' · ' + v.combos.toLocaleString() + ' with colours' : ''))));
    return f;
  }
  let tab = 0, scrollKeep = 0;
  function renderTabs() { tabsEl.innerHTML = ''; TABS.forEach(([n], i) => tabsEl.append(el('button', { cls: i === tab ? 'on' : '', on: { click: () => { tab = i; scrollKeep = 0; renderTabs(); renderBody(); setView(viewFor(n)); } } }, n))); }
  const viewFor = n => ({ Face: 'head', Eyes: 'head', Brows: 'head', 'Nose & mouth': 'head', Makeup: 'head', Hair: 'head', Beard: 'head', Hats: 'head', Glasses: 'head', Ears: 'head', Piercings: 'head', Masks: 'head', Necklace: 'upper', Tops: 'upper', Jackets: 'upper', 'Bags & belts': 'upper', Shoes: 'feet', Pants: 'full', Wrists: 'hands', Rings: 'hands', Gloves: 'hands' }[n] || 'full');
  function renderBody(keep) { const sc = keep ? body.scrollTop : 0; body.innerHTML = ''; body.append(...TABS[tab][1]().flat().filter(Boolean)); body.scrollTop = sc; }
  function refreshHead() { /* name field etc. */ }
  // header
  const nameIn = el('input', { value: look.name, on: { input: e => { look.name = e.target.value; if (!collectIds(look).some(isUnpaid)) K.saveLook(look); } }, style: 'background:#12151bcc;border:1px solid #3a4352;color:#fff;border-radius:8px;padding:6px 8px;width:30%;min-width:90px;font-size:13px' });
  hd.append(el('button', { on: { click: close } }, '‹ Back'), el('b', {}, 'Character · Multiplayer (Beta)'), nameIn,
    el('button', { on: { click: () => { push(); look = K.randomLook(look.base.startsWith('mp_f') === (Math.random() < .5) ? look.base : undefined); rebuild(look.base).then(() => { renderBody(); nameIn.value = look.name; }); } } }, '🎲'), el('button', { on: { click: () => { const u = undo.pop(); if (u) { look = u; rebuild(look.base).then(() => renderBody()); } } } }, '↶'),
    el('button', { on: { click: () => { push(); look = K.defaultLook(look.base); rebuild(look.base).then(() => { renderBody(); nameIn.value = look.name; }); } } }, 'Reset'), el('button', { cls: 'pri', on: { click: () => { look = stripUnpaid(look, ownedSnap); if (keemLocked(look)) look.voice = KEEM_VOICE; else look.voice = resolveVoice(look); setPlayerVoice(look.voice, look); look.exact = true; try { commitAppearance(look, selFromLook(look)); } catch (e) { K.saveLook(look); } close(true); } } }, 'Save & enter'));
  stage.append(el('div', { cls: 'cam' }, ['full', 'upper', 'head', 'hands', 'feet'].map(v => el('button', { on: { click: () => setView(v) } }, v[0].toUpperCase() + v.slice(1))), el('button', { on: { click: e => { animMode.v = animMode.v === 'walk' ? 'idle' : 'walk'; e.target.classList.toggle('on'); } } }, 'Walk')));
  // account (Google sign-in; guests can still play) + admin-only 'Play as Keem' (his story voice, look and animations), shown only for the admin role
  const kb = el('button', { cls: 'pri', style: 'display:none;background:#b8741c;border-color:#e0a050', on: { click: () => { look = stripUnpaid(look, ownedSnap); K.saveLook(look); look = Object.assign({}, clone(look), { exclusive: 'skin.keem_story', name: 'Keem', outfit: look.outfit, voice: KEEM_VOICE }); close(true); } } }, 'Play as Keem'); hd.append(kb); window.__mpKeemBtn = kb;
  const acct = el('div', { cls: 'acct' }); stage.append(acct); window.__mpAcct = acct;
  const refreshAcct = async () => { const u = await getUser().catch(() => null); const r = u ? await getRole().catch(() => null) : null; const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    kb.style.display = (r === 'admin' || (local && window.__MP_FORCE_ADMIN)) ? '' : 'none'; acct.innerHTML = '';
    if (u) acct.append(el('span', {}, '● ' + ((u.user_metadata && u.user_metadata.name) || u.email || 'Signed in') + (r === 'admin' ? ' · admin' : r === 'moderator' ? ' · mod' : '')), el('button', { on: { click: async () => { await signOut().catch(() => {}); refreshAcct(); } } }, 'Sign out'));
    else { acct.append(el('span', {}, 'Guest')); if (googleAllowed()) acct.append(el('button', { cls: 'gsi', on: { click: async e => { e.target.disabled = true; e.target.textContent = 'Opening Google…'; try { await signInGoogle(); } catch (err) { e.target.disabled = false; e.target.textContent = 'Sign in with Google'; acct.append(el('span', { style: 'color:#f88' }, 'Sign-in unavailable: ' + (err.message || err))); } } } }, 'Sign in with Google')); } };
  window.__mpRefreshAcct = refreshAcct; refreshAcct();
  function close(play) { if (closed) return; closed = true; const out = play === true ? look : ownedSnap; running = false; try { av && av.dispose(); } catch (e) { /* av */ } try { disposeRenderer(renderer, canvas, scene); } catch (e) { /* gl */ } if (glHeld) { glHeld = false; releaseOverlayGL(); } root.remove(); (play === true ? onPlay : onClose)?.(out); }
  renderTabs();
  try { await rebuild(look.base); } catch (e) { close(false); throw e; }
  renderBody(); setView('full'); requestAnimationFrame(frame);
  return { get look() { return look; }, root, close, setLook: l => { look = K.normalize(l); return rebuild(look.base).then(() => renderBody()); }, setTab: i => { tab = i; renderTabs(); renderBody(); setView(viewFor(TABS[i][0])); }, tabs: TABS.map(t => t[0]), av: () => av, setView, spinTo: a => { spin = a; } };
}
