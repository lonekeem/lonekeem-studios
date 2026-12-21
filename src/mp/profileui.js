import { googleAllowed } from '../ui/gate.js';
// v1.9.28 Profile + character creator screen. First time online: Sign in with Google (load a saved profile) or Create profile, then a
// step-by-step creator (name -> skin & eyes -> face -> hair -> outfit -> extras) with a big rotating preview of the multiplayer avatar.
// Later visits open the same screen in edit mode (steps become tabs). All data goes through profile.js (getProfile / saveProfile).
import * as THREE from 'three';
import { previewRendererOpts, previewPixelRatio, guardPreviewCanvas, disposeRenderer, acquireOverlayGL, releaseOverlayGL } from '../game/glRecover.js';
import { loadBase, Avatar } from './avatar.js';
import { dress } from './dress.js';
import { animate } from './anim.js';
import * as K from './look.js';
import { applySel, patchLook, ALL_PARTS, LEGACY_HAIR } from './storeLook.js';
import { getProfile, saveProfile, hasProfile, pullProfile, DEFAULT_SEL } from './profile.js';
import { upsertChar, setActiveId, getChar, KEEM_ID, editTargetId } from './chars.js';
import { keemDefaultLook, KEEM_DEFAULT_SEL, isDefaultKeemDress, isKeemCustomLook, loadKeemCustom, saveKeemCustom, clearKeemCustom, selFromKeemLook } from './keemCustom.js';
import { voicePickerEl, VOICE_PICKER_CSS, resolveVoice, setPlayerVoice, KEEM_VOICE, bodyGender, DEFAULT_VOICE, voicesFor } from './voices.js';
import { OUTFITS, OUTFIT, HAIRS, HAIR_COLORS, SKINS, FACES, BEARDS, EYES } from '../game/looks.js';
import * as COS from './cosmetics.js';
import * as C from './catalog.js';
import { poseChair } from './chair.js';
import { KEEM_SKIN, STORY_TINTS, STORY_SWATCHES, storyTints, applyStoryTints } from './keemStory.js';
import { writeSave } from '../game/data.js';
import { BAG_TIERS, BAG_STYLES, BAG_COLORS, BAG_MATS, bagCapText, hasShopBag, ownedBagIds, bestBagTier, buyBagTier, setBagStyle, setBagColor, setBagAccent, setBagMat, matchBagToOutfit, shopBagAcc } from '../game/bags.js';

const CSS = `
#prof{position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;background:radial-gradient(120% 100% at 30% 20%,#23332b 0%,#0d1411 70%);color:#eef2ee;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;user-select:none}
#prof *{box-sizing:border-box}#prof button{font:inherit;color:inherit;cursor:pointer}
#prof .top{display:flex;align-items:center;gap:10px;padding:10px 14px 6px}#prof .top h2{margin:0;font-size:19px;letter-spacing:.4px;color:#9fe0b4;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#prof .cash{background:#16241c;border:1px solid #2f5a40;border-radius:999px;padding:5px 12px;font-weight:700;color:#ffd77a;font-size:14px;white-space:nowrap}
#prof .x{background:none;border:1px solid #2f4a3a;border-radius:10px;padding:6px 12px}
#prof .steps{display:flex;gap:6px;padding:0 14px 8px;overflow-x:auto;scrollbar-width:none}#prof .steps::-webkit-scrollbar{display:none}
#prof .steps button{flex:none;background:#14201a;border:1px solid #2a3e32;border-radius:999px;padding:6px 12px;font-size:13px;color:#b9cbbf}
#prof .steps button.on{background:#3d8f5c;border-color:#5fc086;color:#fff;font-weight:700}#prof .steps button.done{color:#8fd8a8}
#prof .main{flex:1;display:flex;min-height:0;gap:10px;padding:0 14px 10px}
#prof .stage{flex:1 1 48%;position:relative;min-width:0;border-radius:18px;background:radial-gradient(90% 80% at 50% 40%,#2e4638 0%,#121c17 75%);border:1px solid #24382c;overflow:hidden}
#prof .stage canvas{width:100%;height:100%;display:block;touch-action:none}#prof .stage .hint{position:absolute;bottom:8px;left:0;right:0;text-align:center;font-size:12px;color:#8aa596;pointer-events:none}
#prof .stage .nm{position:absolute;top:10px;left:12px;font-weight:800;font-size:16px;text-shadow:0 2px 6px #000;background:#0008;border-radius:8px;padding:3px 10px}#prof .stage .nm:empty{display:none}
#prof .side{flex:1 1 52%;display:flex;flex-direction:column;min-width:0;min-height:0;background:#101a15;border:1px solid #22362a;border-radius:18px}
#prof .side h3{margin:0;padding:12px 14px 2px;font-size:16px}#prof .side .sub{padding:0 14px 8px;font-size:12.5px;color:#8fa898}
#prof .body{flex:1;overflow-y:auto;padding:4px 12px 12px;min-height:0}
#prof .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px}
#prof .card{position:relative;text-align:left;background:#17251d;border:1.5px solid #2a4033;border-radius:12px;padding:8px 9px;min-height:48px;display:flex;flex-direction:column;gap:5px}
#prof .card.on{border-color:#ffe08a;background:#243628;box-shadow:0 0 0 3px #ffe08a}#prof .card.lock{opacity:.62}
#prof .card,#prof .welcome button,#prof .steps button{color:#eef2ee;opacity:1}#prof .welcome .g{color:#222}#prof .card b{font-size:13.5px;line-height:1.15}#prof .chips{display:flex;height:12px;border-radius:4px;overflow:hidden;border:1px solid #0006}#prof .chips i{flex:1}
#prof .tag{font-style:normal;opacity:1;align-self:flex-start;font-size:11px;font-weight:700;border-radius:999px;padding:2px 8px;background:#2a3a31;color:#c9d6ce}
#prof .tag.wear{background:#3d8f5c;color:#fff}#prof .tag.price{background:#4a3a12;color:#ffd77a}#prof .tag.lockt{background:#4a1e1e;color:#ffb0a8}#prof .tag.own{background:#23402f;color:#9fe0b4}
#prof .lbl{margin:12px 2px 6px;font-size:12px;letter-spacing:.6px;text-transform:uppercase;color:#8fa898}
#prof .sws{display:flex;flex-wrap:wrap;gap:8px}#prof .sw{width:38px;height:38px;border-radius:50%;border:3px solid #0000;box-shadow:0 0 0 1px #0008 inset}#prof .sw.on{border-color:#ffe08a;box-shadow:0 0 0 3px #ffe08a}
#prof .foot{opacity:1;font:inherit;text-align:center;flex:none;display:flex;gap:8px;padding:10px 12px;border-top:1px solid #22362a}#prof .foot button{flex:1;border-radius:12px;padding:11px;font-weight:700;font-size:15px;background:#1d2b23;border:1px solid #2f4a3a;color:#eef2ee;opacity:1}
#prof .foot button.pri{background:#3d8f5c;border-color:#5fc086;color:#fff}#prof input.name{width:100%;font:inherit;font-size:20px;font-weight:700;color:#fff;background:#0c1410;border:1.5px solid #2f5a40;border-radius:12px;padding:12px 14px;outline:none}
#prof .welcome{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;text-align:center}
#prof .welcome h1{margin:0;font-size:28px;color:#9fe0b4}#prof .welcome p{margin:0 0 6px;color:#9fb3a6;max-width:420px}
#prof .welcome button{width:min(340px,90%);border-radius:14px;padding:14px;font-size:16px;font-weight:700;background:#1d2b23;border:1px solid #2f4a3a}
#prof .welcome .g{background:#fff;color:#222;border-color:#fff}#prof .welcome .pri{background:#3d8f5c;border-color:#5fc086}#prof .welcome .note{font-size:12.5px;color:#7f998a}
#prof .subs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px}#prof .subs button{background:#14201a;border:1px solid #2a3e32;border-radius:999px;padding:5px 10px;font-size:12px;color:#b9cbbf}#prof .subs button.on{background:#3d8f5c;border-color:#5fc086;color:#fff;font-weight:700}#prof .hairsubs{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding-bottom:2px}#prof .hairsubs::-webkit-scrollbar{display:none}#prof .hairsubs button{flex:0 0 auto;white-space:nowrap}#prof .hairlen{margin-top:-2px}
@media (orientation:portrait){#prof .main{flex-direction:column}#prof .stage{flex:0 0 40%}#prof .grid{grid-template-columns:repeat(auto-fill,minmax(110px,1fr))}}
@media (orientation:landscape) and (max-height:520px){#prof .top{padding:4px 10px 2px}#prof .top h2{font-size:16px}#prof .cash{padding:4px 10px;font-size:13px}#prof .x{padding:5px 10px}#prof .steps{padding:0 10px 4px}#prof .steps button{padding:5px 10px;font-size:12px}#prof .main{gap:6px;padding:0 8px 4px}#prof .side h3{padding:4px 10px 0;font-size:14px}#prof .side .sub{padding:0 10px 2px;font-size:11px;line-height:1.25}#prof .body{padding:0 10px 6px}#prof .sw{width:28px;height:28px}#prof .sws{gap:6px}#prof .grid{grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:5px}#prof .card{min-height:34px;padding:5px 6px}#prof .card b{font-size:12px}#prof .foot{padding:6px 10px}#prof .foot button{padding:7px;font-size:13px}#prof .foot .matchBtn{padding:7px 10px;font-size:12px}#prof .lbl{margin:5px 2px 3px;font-size:11px}}
#prof .foot .matchBtn{flex:0 1 auto;min-width:0;white-space:nowrap;margin:0;border-radius:12px;padding:11px 12px;font-weight:700;font-size:13px;background:#1d2b23;border:1px solid #2f4a3a;color:#eef2ee}#prof .foot .matchBtn.on{background:#3d8f5c;border-color:#5fc086;color:#fff}
#prof .vlist{display:flex;flex-direction:column;gap:6px}#prof .vrow{display:flex;align-items:stretch;gap:6px}#prof .vrow .vpick{flex:1;min-height:44px;text-align:left;padding:7px 10px;border-radius:10px;border:1px solid #2a3e32;background:#14201a;color:#e8f0ea}#prof .vrow.on .vpick,#prof .vrow .vpick.on{border-color:#5fc086;background:#1a3a28}#prof .vrow .vpick b{display:block;font:700 13px system-ui}#prof .vrow .vblurb{display:block;font:600 11px/1.25 system-ui;opacity:.75;margin-top:2px}#prof .vrow .vprev{flex:none;min-width:64px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid #ffd34a66;background:#1c2029ee;color:#ffe9a8;font:700 11px system-ui}#prof .vrow.soon{opacity:.58}#prof .vrow.soon .vpick{border-color:#24332b;background:#101610;color:#9aa89e;cursor:default}#prof .vrow.soon .vblurb{color:#f0c070;opacity:.95}
`;
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'cls') e.className = v; else if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (k === 'style') e.style.cssText = v; else e[k] = v; } for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); return e; };
// AQG-137: length (s/m/l) + who it's styled for (m/f/u) for the classic story styles, used by the hair filter pills
const HAIR_KIND = { crop: 'sm', buzz: 'su', pixie: 'sf', hightop: 'sm', afro: 'mu', curls: 'su', wavy: 'lf', curly: 'lf', puffs: 'mf', braids: 'lf', cornrows: 'su', locs: 'mu', waves: 'sm', short: 'su', slick: 'sm', long: 'lf', bun: 'mu', ponytail: 'mu', mohawk: 'su', balding: 'sm', bald: 'su' };
const STEPS = [['name', 'Name'], ['skin', 'Skin & eyes'], ['voice', 'Voice'], ['face', 'Face'], ['hair', 'Hair'], ['outfit', 'Outfits'], ['clothes', 'Clothes'], ['gear', 'Gear'], ['extra', 'Accessories']];
const SUB = { name: 'This is what other players see above your head.', skin: 'Pick a skin tone and eye colour. You can also pick a body.', voice: 'Pick the voice other players hear when you talk. You can preview each one.', face: 'Face shape, eyes, brows, nose, mouth, makeup and facial hair.', hair: 'Hairstyle and colour, including dyed looks.', outfit: 'Ready-made outfits. Free ones plus ones you buy with shared cash.', clothes: 'Shirts, jackets, pants and shoes. Some are free, some you buy in the Store.', gear: 'Match your bag to your outfit. Saves with your shared cash.', extra: 'Hats, glasses, earrings, piercings, chains, a wheelchair and build.' };
const NAMES = ['Ash', 'Rook', 'Juno', 'Dex', 'Nova', 'Kai', 'Mars', 'Sage', 'Rio', 'Zuri', 'Blaze', 'Echo', 'Onyx', 'Ivy', 'Jett', 'Remy'];
const CLOSE = { skin: 1, face: 1, hair: 1, extra: 1 };

// mode: 'auto' (welcome + create when there is no profile, else edit) | 'create' | 'edit'.  Resolves with the saved profile or null (closed).
export function openProfile({ mode = 'auto', onSignIn, slotId, asNew } = {}) {
  return new Promise(async (resolve) => {
    if (!document.getElementById('prof-css')) document.head.append(el('style', { id: 'prof-css' }, CSS));
    // v1.9.233 fix: "My Character" (title / pause / Armory) opened this screen without a slot, so every Save added a NEW roster copy
    // (up to 8, then nothing saved at all) while Online kept spawning the older active character in its old clothes. Edit the character
    // that Online actually plays instead (the active custom one, else the most recent one); only a player with no characters makes a new one.
    if (!asNew && !slotId && hasProfile()) { try { slotId = editTargetId() || undefined; } catch (e) { /* roster */ } }
    if (mode === 'auto' && !asNew && !slotId) mode = hasProfile() ? 'edit' : 'welcome';
    const P0 = getProfile(); let sel = Object.assign({}, DEFAULT_SEL, (P0 && P0.sel) || readOldSel()); let name = (P0 && P0.name) || ''; let base = (P0 && P0.look) || K.loadLook() || K.defaultLook('mp_m1');
    let step = 0; const done = new Set();
    let storyAdmin = false; // v1.9.103: the admin may give a saved character the real Story Keem body (set once the role is known)
    if (asNew) { mode = 'create'; sel = Object.assign({}, DEFAULT_SEL); name = ''; base = K.defaultLook('mp_m1'); }
    else if (slotId && slotId !== KEEM_ID) { const ch = getChar(slotId); if (ch) { mode = mode === 'auto' ? 'edit' : mode; sel = Object.assign({}, DEFAULT_SEL, ch.sel || {}); name = ch.name || name; base = ch.look || base; } }
    const editingKeem = slotId === KEEM_ID;
    if (editingKeem) {
      mode = 'edit';
      name = 'Keem';
      const saved = loadKeemCustom();
      base = saved ? saved : keemDefaultLook();
      sel = selFromKeemLook(base);
    }
    const cloneO = (o) => JSON.parse(JSON.stringify(o));
    // The preview is the saved mesh. Re-applying the short sel list on open used to replace clothes, colours, and the face.
    let live = (editingKeem || (base && base.exact && base.worn)) ? cloneO(base) : applySel(base, sel, ALL_PARTS, OUTFIT);
    let ownedLive = cloneO(live), ownedSel = cloneO(sel);
    const storyAtOpen = !!sel.story; const storyOK = () => storyAdmin || storyAtOpen;
    const wallet = () => { const s = (window.__atq && window.__atq.save) || {}; return s; };
    const root = el('div', { id: 'prof' }); document.body.append(root);
    let renderer = null, canvasRef = null, glHeld = false, finished = false, scene, cam, av = null, gen = 0, running = true, rot = 0, swayT = 0, drag = null, zoom = 0, t = 0, last = performance.now(), auto = true;
    const finish = (p) => { if (finished) return; finished = true; running = false; try { av && av.dispose(); } catch (e) { /* ignore */ } try { if (renderer) disposeRenderer(renderer, canvasRef, scene); } catch (e) { /* ignore */ } renderer = null; canvasRef = null; scene = null; if (glHeld) { glHeld = false; releaseOverlayGL(); } root.remove(); resolve(p); };

    function welcome() { root.innerHTML = '';
      const w = el('div', { cls: 'welcome' }, el('h1', {}, 'Play online'), el('p', {}, 'Make a profile for your own survivor. Your character, cash and items save to it.'));
      const gBtn = googleAllowed() ? el('button', { cls: 'g', on: { click: async () => { gBtn.disabled = true; gBtn.textContent = 'Opening Google…'; try { if (onSignIn) await onSignIn(); else { const o = await import('./online.js'); await o.signInGoogle(); } } catch (e) { gBtn.disabled = false; gBtn.textContent = 'Sign in with Google'; note.textContent = 'Google sign-in is not available right now. You can still create a profile on this device.'; } } } }, 'Sign in with Google') : null;
      const note = el('div', { cls: 'note' }, googleAllowed() ? 'Signed in: your profile loads on any phone or computer. Guest: it saves on this device only.' : 'This profile saves on this device only.');
      w.append(...[gBtn, el('button', { cls: 'pri', on: { click: () => { mode = 'create'; build(); } } }, 'Create profile'), el('button', { on: { click: () => finish(null) } }, 'Not now'), note].filter(Boolean)); root.append(w);
      if (googleAllowed()) import('./online.js').then(async o => { const u = await o.getUser().catch(() => null); if (!u || !running) return; const p = await pullProfile(u).catch(() => null); if (p && running) { finish(p); return; }
        if (gBtn) { gBtn.textContent = '✓ Signed in as ' + ((u.user_metadata && u.user_metadata.name) || u.email || 'Google'); gBtn.disabled = true; } if (!name && u.user_metadata && u.user_metadata.name) name = String(u.user_metadata.name).split(' ')[0]; }).catch(() => {});
    }
    if (mode === 'welcome') { welcome(); return; }
    build();

    function build() { root.innerHTML = '';
      const top = el('div', { cls: 'top' }, el('h2', {}, editingKeem ? 'Customize Lone Keem' : (mode === 'create' ? 'Create your profile' : 'Your profile')), el('div', { cls: 'cash', id: 'profCash' }), el('button', { cls: 'x', on: { click: () => finish(null) } }, mode === 'create' ? 'Cancel' : 'Close'));
      { // admin (Keem's own account) only: play online as the real story Keem (story look + voice) instead of the custom character; the custom one is saved and kept, so he can switch back on any visit
        const kb = el('button', { cls: 'keemBtn', style: 'display:none;background:#b8741c;border:1px solid #e0a050;color:#fff;border-radius:8px;padding:6px 12px;font-weight:700;margin-left:auto;margin-right:8px', on: { click: () => { const p = saveProfile({ name: name || 'Survivor', sel, look: look() }); finish(Object.assign({}, p, { playAsKeem: true, look: Object.assign({}, p.look, { exclusive: 'skin.keem_story', name: 'Keem', outfit: sel.outfit, voice: KEEM_VOICE }) })); } } }, '★ Play as Keem');
        top.insertBefore(kb, top.lastChild); window.__profKeemBtn = kb;
        import('./online.js').then(async o => { const u = await o.getUser().catch(() => null); const r = u ? await o.getRole().catch(() => null) : null; const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
          if (r === 'admin' || (local && window.__MP_FORCE_ADMIN)) { kb.style.display = ''; storyAdmin = true; if (running && STEPS[step][0] === 'skin') render(); } }).catch(() => {}); }
      const stepsEl = el('div', { cls: 'steps' }); const stage = el('div', { cls: 'stage' }); const canvas = el('canvas'); const nm = el('div', { cls: 'nm' }); stage.append(canvas, nm, el('div', { cls: 'hint' }, 'Drag to turn'));
      const side = el('div', { cls: 'side' }); const h3 = el('h3'); const sub = el('div', { cls: 'sub' }); const body = el('div', { cls: 'body' }); const foot = el('div', { cls: 'foot' }); side.append(h3, sub, body, foot);
      root.append(top, stepsEl, el('div', { cls: 'main' }, stage, side));
      canvasRef = canvas; if (!glHeld) { glHeld = true; acquireOverlayGL(); } try { renderer = new THREE.WebGLRenderer(previewRendererOpts({ canvas, alpha: true })); } catch (e) { if (glHeld) { glHeld = false; releaseOverlayGL(); } finish(null); return; } guardPreviewCanvas(canvas); renderer.setPixelRatio(previewPixelRatio(2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
      scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#e8f0ff', '#4a5248', 1.05)); const k = new THREE.DirectionalLight('#fff4e6', 2.05); k.position.set(1.4, 2.5, 3); scene.add(k); const fill = new THREE.DirectionalLight('#c9e4ff', .7); fill.position.set(-2.2, 1.8, 1.6); scene.add(fill); const rim = new THREE.DirectionalLight('#ffe6d2', 1.35); rim.position.set(-1.2, 2.2, -3.2); scene.add(rim); const bagFill = new THREE.DirectionalLight('#fff8f2', 0); bagFill.position.set(0.15, 1.7, -3.4); scene.add(bagFill);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(.7, 48), new THREE.MeshStandardMaterial({ color: '#1f3328', roughness: 1 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
      cam = new THREE.PerspectiveCamera(30, 1, .05, 30);
      canvas.addEventListener('pointerdown', e => { drag = e.clientX; auto = false; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', e => { if (drag != null) { rot += (e.clientX - drag) * .012; drag = e.clientX; } }); canvas.addEventListener('pointerup', () => { drag = null; });
      const frame = (now) => { if (!running) return; requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
        if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
        const onGear = STEPS[step] && STEPS[step][0] === 'gear'; bagFill.intensity = onGear ? 2.15 : 0; if (auto) { swayT += dt; rot = (onGear ? Math.PI : 0) + .45 * Math.sin(swayT * .5); } /* gear shows the back so the bag is visible; other tabs stay on the front */ const zf = CLOSE[STEPS[step][0]] && !(av && av.isKeem && STEPS[step][0] === 'skin') ? 1 : 0; /* Story Keem colours: show the whole outfit */ zoom += (zf - zoom) * Math.min(1, dt * 5); const s = av ? av.root.scale.y : 1; const fit = Math.max(1, .9 / cam.aspect);
        if (av) { av.root.rotation.y = rot; if (av.isKeem) { try { av.mixer.update(dt); } catch (e) { /* ignore */ } } else { try { animate(av, t, 0); } catch (e) { /* ignore */ } try { if (look().acc && look().acc.chair) poseChair(av, t); } catch (e) { /* ignore */ } } } cam.position.set(0, (1.0 + zoom * .56) * s, (3.9 - zoom * 2.0) * fit); cam.lookAt(0, (.9 + zoom * .6) * s, 0); renderer.render(scene, cam); };
      requestAnimationFrame(frame);
      const look = (opts = {}) => { const L = cloneO(live); L.name = editingKeem ? 'Keem' : (name || 'Survivor');
        if (editingKeem) {
          L.exclusive = KEEM_SKIN; L.name = 'Keem'; L.base = 'mp_m1';
          if (L.acc && L.acc.hat && L.acc.hat.id === 'hijab') L.acc.hat = null;
          L.keemCustom = !isDefaultKeemDress(L);
          if (!L.keemCustom) delete L.keemCustom;
          L.voice = KEEM_VOICE;
          if (sel.outfit) L.outfit = sel.outfit;
          return attachBag(L, opts);
        }
        if (sel.story && storyOK()) { L.exclusive = KEEM_SKIN; L.outfit = sel.outfit; L.voice = KEEM_VOICE; const tt = storyTints({ sk: sel.sk }); if (Object.keys(tt).length) L.sk = tt; else delete L.sk; } else { delete L.exclusive; delete L.sk; if (['mp_m1', 'mp_m2', 'mp_f1', 'mp_f2'].includes(sel.base)) L.base = sel.base; if (sel.outfit) L.outfit = sel.outfit; L.voice = resolveVoice(Object.assign({}, L, { voice: sel.voice || L.voice || (base && base.voice) })); } return attachBag(L, opts); };
      const persistBag = () => { const s = wallet(); try { const LS = (typeof window !== 'undefined' && window.__atq && window.__atq.LS) || localStorage; writeSave(LS, s); } catch (e) { /* ignore */ } try { if (window.__mpTown && window.__mpTown.applyShopBag) window.__mpTown.applyShopBag(); } catch (e) { /* visual */ } };
      const attachBag = (L, opts = {}) => { if (opts.preview === false || opts.forSave) return L; try { const s = wallet(); const preview = hasShopBag(s) || (STEPS[step] && STEPS[step][0] === 'gear'); const bag = shopBagAcc(s, { preview }); if (bag) L.acc = Object.assign({}, L.acc || {}, { bag }); } catch (e) { /* bag */ } return L; };
      const wearBagOnAv = async (A, L) => { try { const { applyBackBag } = await import('./bagWear.js'); await applyBackBag(A, L, wallet()); } catch (e) { /* bag */ } };
      const rebuild = async () => { const L = look(); const g = ++gen;
        const useStoryMesh = L.exclusive === KEEM_SKIN && !isKeemCustomLook(L) && !(editingKeem && L.keemCustom);
        if (useStoryMesh) { L.outfit = sel.outfit; if (av && av.isKeem) { try { applyStoryTints(av, L); } catch (e) {} try { const { applyStoryShopLook } = await import('../game/shopVisuals.js'); applyStoryShopLook(av, { outfitId: sel.outfit, baseLook: L }); } catch (e) {} if (g === gen && running) await wearBagOnAv(av, L); return; } const { makeKeemChar } = await import('./motion.js'); const P = await makeKeemChar(L); if (g !== gen || !running) { P.dispose(); return; } if (av) { scene.remove(av.root); av.dispose(); } av = P; P.play('Idle_Loop', { fade: 0 }); scene.add(av.root); if (g === gen && running) await wearBagOnAv(av, L); return; }
        const tpl = await loadBase(L.base); if (g !== gen || !running) return; if (!av || av.isKeem || av.tpl !== tpl) { if (av) { scene.remove(av.root); av.dispose(); } av = new Avatar(tpl); scene.add(av.root); } try { dress(av, L); } catch (e) { console.error('dress', e); } if (g === gen && running) await wearBagOnAv(av, L); };
      const selHasUnpaid = () => {
        if (sel.outfit) { const o = OUTFITS.find(x => x.id === sel.outfit); if (o && o.price && !owned(o)) return true; }
        const parts = sel.parts || {};
        for (const k of Object.keys(parts)) {
          if (k === 'pierce') { if ((Array.isArray(parts.pierce) ? parts.pierce : []).some(isUnpaid)) return true; continue; }
          const id = typeof parts[k] === 'string' ? parts[k] : parts[k] && parts[k].id;
          if (isUnpaid(id)) return true;
        }
        return false;
      };
      const remember = () => { if (!selHasUnpaid()) { ownedLive = cloneO(live); ownedSel = cloneO(sel); } };
      let clothTouch = null;
      const set = (part, fn) => {
        if (fn() === false) return;
        const patchSel = Object.assign({}, sel);
        if (part === 'clothes' && clothTouch) {
          const only = {};
          for (const k of clothTouch) only[k] = sel.parts[k];
          patchSel.parts = only;
        }
        live = patchLook(live, patchSel, part, OUTFIT);
        if (part === 'clothes' && clothTouch) {
          for (const slot of clothTouch) {
            if (slot === 'pierce' || slot === 'chair') continue;
            const src = (live.worn && slot in (live.worn || {}) && live.worn[slot]) || (live.acc && live.acc[slot]);
            if (sel.parts[slot] === 'none' || sel.parts[slot] == null) sel.parts[slot] = 'none';
            else if (src && src.id) sel.parts[slot] = { id: src.id, c: src.c, c2: src.c2, p: src.p || 0, sole: src.sole, lace: src.lace, sp: src.sp, m: src.m, g: src.g };
          }
        }
        clothTouch = null;
        if (sel.voice) live.voice = sel.voice;
        if (['mp_m1', 'mp_m2', 'mp_f1', 'mp_f2'].includes(sel.base)) live.base = sel.base;
        remember();
        rebuild();
        render();
      };
      const card = (title, { on, tag, tagCls = '', chips, lock, click, pick }) => { const b = el('button', { cls: 'card' + (on ? ' on' : '') + (lock ? ' lock' : ''), on: { click } }, chips ? el('div', { cls: 'chips' }, chips.map(c => el('i', { style: 'background:' + c }))) : null, el('b', {}, title), tag ? el('span', { cls: 'tag ' + tagCls }, tag) : null); if (pick) b.dataset.pick = pick; return b; };
      const swatches = (key, arr, part) => el('div', { cls: 'sws' }, arr.map(c => el('button', { cls: 'sw' + (sel[key] === c ? ' on' : ''), style: 'background:' + c, title: c, on: { click: () => set(part, () => { sel[key] = c; }) } })));
      const owned = (o) => !o.price || ((wallet().outfits || []).includes(o.id));
      sel.parts = sel.parts || {};
      let clothSub = 'top', accSub = 'hat', faceSub = 'shape', hairSub = 'all', hairLen = 'any';
      const buyPiece = (id) => { const W = wallet(); if (COS.ownedCosmetic(W, id)) return true; const p = COS.priceOf(id); if ((W.cash | 0) < p) { toast(`You need $${p}. Earn cash in Story, Survival or Online.`); return false; } if (!confirm(`Buy ${COS.itemName(id)} for $${p} (in-game cash)?`)) return false; COS.buyCosmetic(W, id); saveProfile({ cash: W.cash, cosmetics: W.cosmetics }, { silent: true }); persistBag(); flushCloud(); try { window.__atq.audio.pickup(); } catch (e) { /* ignore */ } return true; };
      // v1.9.268: what the player is trying on. An outfit preview is kept apart from a single piece, because some outfit ids are also
      // piece ids (the 'work' outfit is the Work Jacket, but 'work' is also the Work boots), so the Buy button used to sell the boots.
      let preview = null; // { kind: 'outfit' | 'piece', id }
      const isUnpaid = (id) => !!(id && id !== 'none' && COS.priceOf(id) > 0 && !COS.ownedCosmetic(wallet(), id));
      const outfitById = (id) => OUTFITS.find(x => x.id === id) || null;
      const outfitUnpaid = (id) => { const o = outfitById(id); return !!(o && o.price && !owned(o)); };
      const flushCloud = () => { try { import('./cloud.js').then(m => m.flushCloudSave && m.flushCloudSave()).catch(() => {}); } catch (e) { /* ignore */ } };
      const buyOutfit = (id) => { const o = outfitById(id); if (!o) return false; const W = wallet(); if (owned(o)) return true;
        if (o.lvl && (W.level || 1) < o.lvl) { toast(`Reach level ${o.lvl} to keep the ${o.name}.`); return false; }
        const p = o.price | 0; if ((W.cash | 0) < p) { toast(`You need $${p}. Earn cash in Story, Survival or Online.`); return false; }
        if (!confirm(`Buy ${o.name} for $${p} (in-game cash)?`)) return false;
        W.cash = (W.cash | 0) - p; W.outfits = [...new Set(['classic', ...(W.outfits || []), id])];
        saveProfile({ cash: W.cash, owned: [id] }, { silent: true }); persistBag(); flushCloud();
        try { window.__atq.audio.pickup(); } catch (e) { /* ignore */ } return true; };
      // Everything previewed that is not owned yet: the picked outfit (if it is not owned) plus any single pieces tried on.
      const unpaidList = () => { const out = [];
        if (sel.outfit && outfitUnpaid(sel.outfit)) out.push({ kind: 'outfit', id: sel.outfit });
        const parts = sel.parts || {};
        for (const k of Object.keys(parts)) {
          const vals = k === 'pierce' ? (Array.isArray(parts.pierce) ? parts.pierce : [parts.pierce]) : [parts[k]];
          for (const v of vals) { const id = typeof v === 'string' ? v : v && v.id; if (isUnpaid(id) && !out.some(x => x.kind === 'piece' && x.id === id)) out.push({ kind: 'piece', id }); }
        }
        return out; };
      const buyLabel = (x) => x.kind === 'outfit' ? [(outfitById(x.id) || {}).name || x.id, (outfitById(x.id) || {}).price | 0] : [COS.itemName(x.id), COS.priceOf(x.id)];
      const buyOne = (x) => x.kind === 'outfit' ? buyOutfit(x.id) : buyPiece(x.id);
      // Save with something tried on that is not owned: offer to buy it in one tap, otherwise go back to the last owned look.
      const settleUnpaid = () => { const list = unpaidList(); if (!list.length) return;
        const names = list.map(x => buyLabel(x)[0]).join(' + '), total = list.reduce((n, x) => n + buyLabel(x)[1], 0), W = wallet();
        let bought = false;
        if ((W.cash | 0) >= total && confirm(`You have not bought ${names} yet. Buy ${names} for $${total} (in-game cash) to wear it?`)) {
          bought = true;
          for (const x of list) {
            if (x.kind === 'outfit') { const o = outfitById(x.id); if (owned(o)) continue; if (o.lvl && (W.level || 1) < o.lvl) { bought = false; toast(`Reach level ${o.lvl} to keep the ${o.name}.`); break; }
              W.cash = (W.cash | 0) - (o.price | 0); W.outfits = [...new Set(['classic', ...(W.outfits || []), x.id])]; saveProfile({ cash: W.cash, owned: [x.id] }, { silent: true }); }
            else { if (COS.ownedCosmetic(W, x.id)) continue; if (!COS.buyCosmetic(W, x.id)) { bought = false; break; } saveProfile({ cash: W.cash, cosmetics: W.cosmetics }, { silent: true }); }
          }
          if (bought) { persistBag(); flushCloud(); preview = null; remember(); try { window.__atq.audio.pickup(); } catch (e) { /* ignore */ } }
        }
        if (!bought || unpaidList().length) { live = cloneO(ownedLive); sel = cloneO(ownedSel); preview = null; }
      };
      const wearId = (slot) => { const v = sel.parts[slot]; if (v == null) return null; return typeof v === 'string' ? v : v.id; };
      const pickPiece = (slot, id, extra) => { clothTouch = [slot]; if (extra && extra.mirror) clothTouch.push(extra.mirror); return set('clothes', () => { sel.parts = sel.parts || {}; sel.parts[slot] = (id == null || id === 'none') ? 'none' : id; if (extra && extra.mirror) sel.parts[extra.mirror] = sel.parts[slot]; if (slot === 'glasses') sel.glasses = id !== 'none'; preview = isUnpaid(id) ? { kind: 'piece', id } : null; }); };
      const pieceCards = (list, slot, { none = true, current, extra } = {}) => {
        const W = wallet(); const cur = current != null ? current : wearId(slot); const items = [];
        if (none) items.push(['none', 'None']);
        for (const row of list) items.push([row[0], row[1]]);
        return el('div', { cls: 'grid' }, items.map(([id, label]) => { const p = COS.priceOf(id), own = COS.ownedCosmetic(W, id), on = (id === 'none' ? (cur == null || cur === 'none') : cur === id);
          const trying = on && !own && p; const tag = trying ? 'Trying on · $' + p : (on ? 'Wearing' : own || !p ? (id === 'none' ? '' : 'Free') : '$' + p);
          const b = card(label, { on, lock: false, pick: id, tag: tag || undefined, tagCls: trying ? 'price' : (on ? 'wear' : (!own && p ? 'price' : 'own')), click: () => pickPiece(slot, id, extra) }); return b; }));
      };
      const PAGES = {
        name: () => { const inp = el('input', { cls: 'name', value: name, maxLength: 18, placeholder: 'Your name', on: { input: e => { name = e.target.value; nm.textContent = name; } } }); setTimeout(() => { try { inp.focus(); } catch (e) { /* ignore */ } }, 50);
          return [inp, el('div', { cls: 'lbl' }, 'Ideas'), el('div', { cls: 'grid' }, NAMES.slice(0, 8).map(n => card(n, { click: () => { name = n; inp.value = n; nm.textContent = n; } })))]; },
        skin: () => { const story = !!(sel.story && storyOK());
          const bodies = editingKeem ? el('div', { cls: 'note', style: 'font-size:13px;color:#cfe6d6;margin:0 0 8px' }, 'This is Lone Keem. Change his skin tone, eyes, hair, clothes and hat — the original look is still the default until you save a change.') : el('div', { cls: 'grid' }, [['mp_m1', 'Guy'], ['mp_m2', 'Guy 2'], ['mp_f1', 'Girl'], ['mp_f2', 'Girl 2'], ['mp_c_m1', 'Classic Lean'], ['mp_c_m2', 'Classic Strong'], ['mp_c_f1', 'Classic Slim'], ['mp_c_f2', 'Classic Curvy']].map(([id, n]) => card(n, { on: !story && (sel.base || 'mp_m1') === id, click: () => set('skin', () => { sel.story = false; sel.base = id; base = Object.assign({}, base, { base: id }); const g = /_f\d*$/.test(id) ? 'female' : 'male'; const cur = sel.voice || base.voice; if (!voicesFor(g, { readyOnly: true }).some(v => v.id === cur)) { sel.voice = DEFAULT_VOICE[g]; base.voice = sel.voice; } }) })),
            storyOK() ? card('Story Keem', { on: story, tag: story ? 'Wearing' : 'Real model', tagCls: story ? 'wear' : 'own', click: () => set('skin', () => { sel.story = true; }) }) : null);
          if (!story) return [el('div', { cls: 'lbl' }, 'Body'), bodies, el('div', { cls: 'lbl' }, 'Skin tone'), swatches('skin', SKINS, 'skin'), el('div', { cls: 'lbl' }, 'Eye colour'), swatches('eyes', EYES, 'skin')];
          const sk = sel.sk || {}; const out = [el('div', { cls: 'lbl' }, 'Body'), bodies, el('div', { cls: 'note storyNote', style: 'font-size:12px;opacity:.85;margin:6px 0' }, "The real Story Mode Keem. His face, hair, beard, cap and glasses are sculpted into the model, so you change his colours here.")];
          for (const [k, label, def] of STORY_TINTS) {
            out.push(el('div', { cls: 'lbl' }, label), el('div', { cls: 'sws sk-' + k }, [el('button', { cls: 'sw' + (!sk[k] ? ' on' : ''), style: 'background:' + def + ';outline:1px dashed #9ab', title: 'Original', on: { click: () => set('skin', () => { const n = Object.assign({}, sel.sk || {}); delete n[k]; sel.sk = n; }) } }),
              ...STORY_SWATCHES.filter(c => c !== def).map(c => el('button', { cls: 'sw' + (sk[k] === c ? ' on' : ''), style: 'background:' + c, title: c, on: { click: () => set('skin', () => { sel.sk = Object.assign({}, sel.sk || {}, { [k]: c }); }) } }))]));
          }
          return out; },
        voice: () => {
          const L = look();
          return [voicePickerEl(el, L, { locked: editingKeem || !!(sel.story && storyOK()), onChange: id => { sel.voice = id; live.voice = id; if (base) base.voice = id; setPlayerVoice(id, L); remember(); } })];
        },
        face: () => { const tabs = [['shape', 'Shape'], ['eyes', 'Eyes'], ['brows', 'Brows'], ['nose', 'Nose'], ['mouth', 'Mouth'], ['makeup', 'Makeup'], ['hairf', 'Facial hair']];
          const faceIdx = () => ({ keem: 0, soft: 1, strong: 2, narrow: 3, round: 4, sharp: 5, elder: 6 }[sel.face] );
          const curEye = sel.eyeShape != null ? sel.eyeShape : ({ keem: 0, soft: 1, strong: 11, narrow: 3, round: 7, sharp: 9, elder: 6 }[sel.face] || 0);
          const curBrow = sel.browStyle != null ? sel.browStyle : ({ keem: 3, soft: 0, strong: 8, narrow: 1, round: 0, sharp: 6, elder: 5 }[sel.face] || 0);
          const curNose = sel.noseStyle != null ? sel.noseStyle : ({ keem: 2, soft: 1, strong: 4, narrow: 7, round: 1, sharp: 7, elder: 3 }[sel.face] || 0);
          const curMouth = sel.mouthStyle != null ? sel.mouthStyle : ({ keem: 1, soft: 3, strong: 0, narrow: 2, round: 8, sharp: 7, elder: 2 }[sel.face] || 0);
          const mk = sel.makeup || { shadow: 0, liner: 0, blush: 0, lip: 0 };
          const section = {
            shape: () => [el('div', { cls: 'lbl' }, 'Face shape'), el('div', { cls: 'grid' }, Object.entries(FACES).map(([k, f]) => card(f.name === 'Keem' ? 'Classic' : f.name, { on: sel.face === k, click: () => set('face', () => { sel.face = k; sel.eyeShape = sel.browStyle = sel.noseStyle = sel.mouthStyle = undefined; }) })))],
            eyes: () => [el('div', { cls: 'lbl' }, 'Eye shape'), el('div', { cls: 'grid' }, C.EYES.map((e, i) => card(e[0], { on: curEye === i, click: () => set('face', () => { sel.eyeShape = i; }) }))),
              el('div', { cls: 'lbl' }, 'Eye size'), el('div', { cls: 'grid' }, [[-0.25, 'Small'], [0, 'Average'], [0.45, 'Large'], [0.8, 'Huge']].map(([v, n]) => card(n, { on: (sel.eyeSize || 0) === v, click: () => set('face', () => { sel.eyeSize = v; }) }))),
              el('div', { cls: 'lbl' }, 'Eye colour'), swatches('eyes', [...new Set([...(C.SWATCH.eye || []), ...EYES])], 'skin')],
            brows: () => [el('div', { cls: 'lbl' }, 'Brow shape'), el('div', { cls: 'grid' }, C.BROWS.map((e, i) => card(e[0], { on: curBrow === i, click: () => set('face', () => { sel.browStyle = i; }) })))],
            nose: () => [el('div', { cls: 'lbl' }, 'Nose'), el('div', { cls: 'grid' }, C.NOSES.map((e, i) => card(e[0], { on: curNose === i, click: () => set('face', () => { sel.noseStyle = i; }) })))],
            mouth: () => [el('div', { cls: 'lbl' }, 'Mouth'), el('div', { cls: 'grid' }, C.MOUTHS.map((e, i) => card(e[0], { on: curMouth === i, click: () => set('face', () => { sel.mouthStyle = i; }) })))],
            makeup: () => [el('div', { cls: 'lbl' }, 'Eyeshadow'), el('div', { cls: 'grid' }, C.MAKEUP.shadow.map((n, i) => card(n, { on: (mk.shadow || 0) === i, click: () => set('face', () => { sel.makeup = Object.assign({}, mk, { shadow: i }); }) }))),
              el('div', { cls: 'lbl' }, 'Eyeliner'), el('div', { cls: 'grid' }, C.MAKEUP.liner.map((n, i) => card(n, { on: (mk.liner || 0) === i, click: () => set('face', () => { sel.makeup = Object.assign({}, mk, { liner: i }); }) }))),
              el('div', { cls: 'lbl' }, 'Blush'), el('div', { cls: 'grid' }, C.MAKEUP.blush.map((n, i) => card(n, { on: (mk.blush || 0) === i, click: () => set('face', () => { sel.makeup = Object.assign({}, mk, { blush: i }); }) }))),
              el('div', { cls: 'lbl' }, 'Lipstick'), el('div', { cls: 'grid' }, C.MAKEUP.lipstick.map((n, i) => card(n, { on: (mk.lip || 0) === i, click: () => set('face', () => { sel.makeup = Object.assign({}, mk, { lip: i }); }) })))],
            hairf: () => [el('div', { cls: 'lbl' }, 'Beard'), el('div', { cls: 'grid' }, [['none', 'None'], ['stubble', 'Stubble'], ['mustache', 'Mustache'], ['goatee', 'Goatee'], ['full', 'Full beard'], ['boxed', 'Short boxed'], ['lumber', 'Big beard'], ['circle', 'Circle beard'], ['soul', 'Soul patch'], ['strap', 'Chin strap'], ['curtain', 'Chin curtain']].map(([k, n]) => card(n, { on: (sel.beard || 'none') === k, click: () => set('face', () => { sel.beard = k; }) }))),
              el('div', { cls: 'lbl' }, 'Mustache'), el('div', { cls: 'grid' }, C.STACHES.map(s => card(s[1], { on: (sel.stache || (sel.beard === 'mustache' ? 'chevron' : 'none')) === s[0], click: () => set('face', () => { sel.stache = s[0]; if (s[0] !== 'none' && (!sel.beard || sel.beard === 'none')) sel.beard = 'mustache'; }) })))],
          };
          return [el('div', { cls: 'subs' }, tabs.map(([k, n]) => el('button', { cls: faceSub === k ? 'on' : '', on: { click: () => { faceSub = k; render(); } } }, n))), ...section[faceSub]()]; },
        hair: () => { // AQG-137 v2: 21 classic story styles + every v2 style (Keem's newest sheets first). Two compact filter rows (who / length) that scroll sideways on phones
          const legacy = new Set(Object.values(LEGACY_HAIR)); const v2 = C.HAIR_ALL.filter(h => !legacy.has(h[0]));
          const list = [...Object.entries(HAIRS).map(([k, n]) => [k, n, HAIR_KIND[k] || 'su', 0]), ...v2.filter(h => h[4] === 2), ...v2.filter(h => h[4] === 1), ...v2.filter(h => !h[4])].map(h => h.length === 4 ? h : [h[0], h[1], h[3] + h[2], h[4]]);
          const who = ([, , kd, nw]) => hairSub === 'all' || (hairSub === 'new' ? nw === 2 : hairSub === 'men' ? kd[1] !== 'f' : kd[1] !== 'm');
          const len = ([, , kd]) => hairLen === 'any' || kd[0] === hairLen; const shown = list.filter(h => who(h) && len(h));
          const pill = (cur, k, n, fn) => el('button', { cls: cur === k ? 'on' : '', title: k, on: { click: () => { fn(k); render(); } } }, n);
          const cnt = f => list.filter(h => f(h) && len(h)).length;
          return [el('div', { cls: 'lbl' }, 'Colour'), swatches('hairColor', HAIR_COLORS, 'hair'), el('div', { cls: 'lbl' }, 'Style · ' + shown.length + ' shown'),
            el('div', { cls: 'subs hairsubs' }, [['all', 'All'], ['men', "Men's"], ['women', "Women's"], ['new', 'New']].map(([k, n]) => pill(hairSub, k, n + ' ' + cnt(h => (k === 'all' || (k === 'new' ? h[3] === 2 : k === 'men' ? h[2][1] !== 'f' : h[2][1] !== 'm'))), v => { hairSub = v; }))),
            el('div', { cls: 'subs hairsubs hairlen' }, [['any', 'Any length'], ['s', 'Short'], ['m', 'Medium'], ['l', 'Long']].map(([k, n]) => pill(hairLen, k, n, v => { hairLen = v; }))),
            shown.length ? el('div', { cls: 'grid' }, shown.map(([k, n, , nw]) => { const b = card(n, { on: sel.hair === k, tag: nw === 2 ? 'NEW' : null, tagCls: 'own', click: () => set('hair', () => { sel.hair = k; }) }); b.dataset.hair = k; return b; })) : el('div', { cls: 'lbl' }, 'No styles match — try another filter.')]; },
        outfit: () => { const W = wallet(); const sorted = [...OUTFITS].sort((a, b) => (owned(b) - owned(a)) || ((a.price || 0) - (b.price || 0)));
          return [el('div', { cls: 'grid' }, sorted.map(o => { const own = owned(o), lockLv = !own && o.lvl && (W.level || 1) < o.lvl, wear = sel.outfit === o.id && !Object.keys(sel.parts || {}).length;
            return card(o.name, { on: wear, lock: !own, pick: o.id, chips: [o.jacket || o.shirt, o.shirt, o.pants, o.shoes], tag: wear ? 'Wearing' : own ? 'Owned' : lockLv ? '🔒 Level ' + o.lvl : '$' + o.price, tagCls: wear ? 'wear' : own ? 'own' : lockLv ? 'lockt' : 'price',
              click: () => set('outfit', () => { if (lockLv && !own) { toast(`You can try it on. Reach level ${o.lvl} to keep it.`); } preview = (!own && o.price) ? { kind: 'outfit', id: o.id } : null; sel.outfit = o.id; sel.parts = {}; }) }); }))]; },
        clothes: () => { const tabs = [['top', 'Shirts'], ['jacket', 'Jackets'], ['pants', 'Pants'], ['shoes', 'Shoes']];
          const lists = { top: COS.catalogEntries('TOPS'), jacket: COS.catalogEntries('JACKETS'), pants: COS.catalogEntries('PANTS'), shoes: COS.catalogEntries('SHOES') };
          return [el('div', { cls: 'subs' }, tabs.map(([k, n]) => el('button', { cls: clothSub === k ? 'on' : '', on: { click: () => { clothSub = k; render(); } } }, n))), pieceCards(lists[clothSub], clothSub, { none: clothSub === 'jacket' })]; },
        gear: () => {
          const s = wallet();
          const have = new Set(ownedBagIds(s));
          const best = bestBagTier(s);
          const owned = hasShopBag(s);
          const nodes = [];
          if (!owned) nodes.push(el('div', { cls: 'note', style: 'font-size:12px;color:#c9d6ce;margin:0 0 6px' }, 'Buy a bag with shared cash to wear it in the game. You can try a look on the preview first.'));
          else nodes.push(el('div', { cls: 'note', style: 'font-size:11px;color:#c9d6ce;margin:0 0 4px' }, (best ? best.name : 'Bag') + ' · ' + bagCapText(best ? best.cap : 26) + ' kg'));
          nodes.push(el('div', { cls: 'lbl' }, 'Style'));
          nodes.push(el('div', { cls: 'grid' }, BAG_STYLES.map(st => {
            const on = (s.bagStyle || 'backpack') === st.id;
            return card(st.name, { on, tag: on ? 'Wearing' : '', tagCls: 'wear', click: () => { if (setBagStyle(s, st.id)) { persistBag(); rebuild(); render(); } } });
          })));
          const swatchRow = (label, currentId, customHex, setter) => [
            el('div', { cls: 'lbl' }, label),
            el('div', { cls: 'sws' }, BAG_COLORS.map(c => el('button', { cls: 'sw' + (!customHex && currentId === c.id ? ' on' : ''), style: 'background:' + c.c, title: c.name, on: { click: () => { if (setter(s, c.id)) { persistBag(); rebuild(); render(); } } } }))),
          ];
          nodes.push(...swatchRow('Bag colour', s.bagColor || 'olive', s.bagColorHex, setBagColor));
          nodes.push(...swatchRow('Strap / accent colour', s.bagAccent || '', s.bagAccentHex, setBagAccent));
          nodes.push(el('div', { cls: 'lbl' }, 'Material'));
          nodes.push(el('div', { cls: 'grid' }, BAG_MATS.map(m => {
            const on = (s.bagMat || 'canvas') === m.id;
            return card(m.name, { on, tag: on ? 'Using' : '', tagCls: 'wear', click: () => { if (setBagMat(s, m.id)) { persistBag(); rebuild(); render(); } } });
          })));
          const buyOne = (id) => { const t = BAG_TIERS.find(x => x.id === id); if (!t) return; if ((s.cash | 0) < t.price) { toast('You need $' + t.price + '. Earn cash in Story, Survival or Online.'); return; } if (!confirm('Buy ' + t.name + ' for $' + t.price + ' (in-game cash)?')) return; s.cash -= t.price; if (buyBagTier(s, t.id)) { persistBag(); try { window.__atq && window.__atq.audio && window.__atq.audio.pickup(); } catch (e) {} rebuild(); render(); } };
          nodes.push(el('div', { cls: 'lbl' }, 'Upgrade bag'));
          nodes.push(el('div', { cls: 'grid' }, BAG_TIERS.map(tier => {
            const own = have.has(tier.id) || (best && tier.cap <= best.cap);
            const eq = !!(best && best.id === tier.id);
            const tag = own ? (eq ? 'Using' : 'Owned') : '$' + tier.price;
            return card(tier.name, { on: eq, tag, tagCls: own ? (eq ? 'wear' : 'own') : 'price', click: () => { if (own) return; buyOne(tier.id); } });
          })));
          return nodes;
        },
        extra: () => { const tabs = [['hat', 'Hats'], ['glasses', 'Glasses'], ['earL', 'Earrings'], ['pierce', 'Piercings'], ['neck', 'Chains'], ['chair', 'Mobility']];
          const lists = { hat: COS.catalogEntries('HATS'), glasses: COS.catalogEntries('GLASSES_LIST'), earL: COS.catalogEntries('EARRINGS'), pierce: COS.catalogEntries('PIERCINGS'), neck: COS.catalogEntries('NECKLACES'), chair: [['chair', 'Wheelchair']] };
          const pier = () => { const cur = new Set(Array.isArray(sel.parts.pierce) ? sel.parts.pierce : (sel.parts.pierce ? [sel.parts.pierce] : [])); const W = wallet();
            return el('div', { cls: 'grid' }, [['none', 'None'], ...lists.pierce.map(r => [r[0], r[1]])].map(([id, label]) => {
              const on = id === 'none' ? cur.size === 0 : cur.has(id), p = COS.priceOf(id), own = COS.ownedCosmetic(W, id);
              return card(label, { on, lock: !own && p, tag: on ? 'On' : own || !p ? (id === 'none' ? '' : 'Free') : '$' + p, tagCls: on ? 'wear' : (!own && p ? 'price' : 'own'),
                click: () => { clothTouch = ['pierce']; set('clothes', () => { if (id === 'none') { sel.parts.pierce = []; return; } if (!buyPiece(id)) return false; const a = new Set(Array.isArray(sel.parts.pierce) ? sel.parts.pierce : []); if (a.has(id)) a.delete(id); else a.add(id); sel.parts.pierce = [...a]; }); } }); })); };
          return [
            el('div', { cls: 'subs' }, tabs.map(([k, n]) => el('button', { cls: accSub === k ? 'on' : '', on: { click: () => { accSub = k; render(); } } }, n))),
            accSub === 'pierce' ? pier() : pieceCards(lists[accSub], accSub, { none: true, extra: accSub === 'earL' ? { mirror: 'earR' } : null }),
            el('div', { cls: 'lbl' }, 'Also'),
            el('div', { cls: 'grid' }, card('Backpack', { on: sel.pack, tag: sel.pack ? 'On' : 'Off', tagCls: sel.pack ? 'wear' : '', click: () => set('extra', () => { sel.pack = !sel.pack; }) })),
            el('div', { cls: 'lbl' }, 'Build'), el('div', { cls: 'grid' }, [[.92, 'Slim'], [1, 'Average'], [1.1, 'Stocky']].map(([v, n]) => card(n, { on: sel.build === v, click: () => set('extra', () => { sel.build = v; }) })))
          ]; },
      };
      let toastT = 0; const toast = (m) => { sub.textContent = m; sub.style.color = '#ffb0a8'; clearTimeout(toastT); toastT = setTimeout(() => { sub.style.color = ''; sub.textContent = SUB[STEPS[step][0]]; }, 2600); };
      const save = () => {
        persistBag();
        try { import('./cloud.js').then(m => m.flushCloudSave && m.flushCloudSave()).catch(() => {}); } catch (e) { /* ignore */ }
        if (sel.story && !storyOK()) sel.story = false;
        settleUnpaid();
        const L = look({ forSave: true });
        L.exact = true;
        L.name = editingKeem ? 'Keem' : (name || 'Survivor');
        if (editingKeem) {
          L.name = 'Keem'; L.exclusive = KEEM_SKIN; L.base = 'mp_m1';
          if (L.acc && L.acc.hat && L.acc.hat.id === 'hijab') L.acc.hat = null;
          const saved = isDefaultKeemDress(L) ? clearKeemCustom() : saveKeemCustom(L);
          setActiveId(KEEM_ID);
          finish({ name: 'Keem', sel, look: Object.assign({}, saved || { exclusive: KEEM_SKIN, name: 'Keem', base: 'mp_m1' }, { voice: KEEM_VOICE }), slotId: KEEM_ID, playAsKeem: true });
          return;
        }
        L.name = name || 'Survivor';
        let slot = upsertChar({ id: (slotId && slotId !== KEEM_ID) ? slotId : undefined, name: L.name, sel, look: L });
        if (!slot && !asNew) { try { const tid = editTargetId(); if (tid) slot = upsertChar({ id: tid, name: L.name, sel, look: L }); } catch (e) { /* roster full */ } } // roster full: dress the played character instead of dropping the save
        if (slot) setActiveId(slot.id);
        // Editing a slot should not rename the account when they already have a profile name
        const p = (asNew || slotId) && hasProfile() ? saveProfile({ sel, look: L }) : saveProfile({ name: L.name, sel, look: L });
        finish(Object.assign({}, p || {}, { name: L.name, sel, look: L, slotId: slot && slot.id }));
      };
      const resetKeem = () => {
        if (!editingKeem) return;
        clearKeemCustom();
        base = keemDefaultLook();
        live = cloneO(base);
        sel = selFromKeemLook(base);
        ownedLive = cloneO(live);
        ownedSel = cloneO(sel);
        preview = null;
        rebuild().then(render);
      };
      function render() { const [key, label] = STEPS[step]; const W = wallet(); document.getElementById('profCash').textContent = '$' + (W.cash | 0); nm.textContent = name;
        stepsEl.innerHTML = ''; STEPS.forEach(([k, n], i) => stepsEl.append(el('button', { cls: (i === step ? 'on' : '') + (done.has(i) ? ' done' : ''), on: { click: () => { if (mode === 'create' && i > step && !name.trim()) return; const was = STEPS[step][0]; step = i; if (STEPS[i][0] === 'gear') { auto = true; swayT = 0; } render(); if (was === 'gear' || STEPS[i][0] === 'gear') rebuild(); } } }, (mode === 'create' ? (i + 1) + '. ' : '') + n)));
        h3.textContent = (mode === 'create' ? `Step ${step + 1} of ${STEPS.length} · ` : '') + label; sub.textContent = SUB[key]; const sc = body.scrollTop; body.innerHTML = ''; if (editingKeem && key !== 'name') body.append(el('div', { cls: 'note storyNote', style: 'font-size:12px;color:#f0c070;margin:2px 0 8px' }, 'Default is the original v1.9.70 look. Hair, brows, clothes, hats and earrings are real swaps. Earrings hide when hair covers the ears. Reset to go back to the original.')); else if (sel.story && storyOK() && !/^(skin|name)$/.test(key)) body.append(el('div', { cls: 'note storyNote', style: 'font-size:12px;color:#f0c070;margin:2px 0 8px' }, 'Wearing the Story Keem body. Outfits you own can be worn on Keem — his face, hair, cap and glasses stay the same. Colour tints are in Skin & eyes.')); body.append(...PAGES[key]()); body.scrollTop = sc; foot.innerHTML = '';
        let bx = preview && (preview.kind === 'outfit' ? outfitUnpaid(preview.id) : isUnpaid(preview.id)) ? preview : null;
        if (!bx) { const ul = unpaidList(); if (ul.length === 1) bx = ul[0]; }
        if (bx) { const [bn, bp] = buyLabel(bx); const b = el('button', { cls: 'pri', on: { click: () => { if (buyOne(bx)) { preview = null; remember(); render(); } } } }, 'Buy ' + bn + ' \u2013 $' + bp); b.id = 'profBuy'; foot.append(b); }
        else { const ul = unpaidList(); if (ul.length > 1) { const total = ul.reduce((n, x) => n + buyLabel(x)[1], 0); const b = el('button', { cls: 'pri', on: { click: () => { for (const x of ul) { if (!(x.kind === 'outfit' ? outfitUnpaid(x.id) : isUnpaid(x.id))) continue; if (!buyOne(x)) break; } preview = null; remember(); render(); } } }, 'Buy ' + ul.length + ' items \u2013 $' + total); b.id = 'profBuy'; foot.append(b); } }
        if (mode === 'create') {
          if (key === 'gear') { const s = wallet(); const matchOn = !!(s && s.bagMatchOutfit); foot.append(el('button', { cls: 'matchBtn' + (matchOn ? ' on' : ''), on: { click: () => { if (matchBagToOutfit(s, look())) { persistBag(); rebuild(); render(); } } } }, matchOn ? 'Matched ✓' : 'Match outfit')); }
          foot.append(el('button', { on: { click: () => { if (step) { step--; body.scrollTop = 0; render(); } else finish(null); } } }, step ? '‹ Back' : 'Cancel'),
            el('button', { cls: 'pri', on: { click: () => { if (key === 'name' && !name.trim()) { toast('Type a name first (or tap an idea).'); return; } done.add(step); if (step < STEPS.length - 1) { step++; body.scrollTop = 0; render(); } else save(); } } }, step < STEPS.length - 1 ? 'Next ›' : 'Finish ✓')); }
        else { if (editingKeem) foot.append(el('button', { on: { click: resetKeem }, id: 'btnKeemReset' }, 'Reset to original'));
          if (key === 'gear') { const s = wallet(); const matchOn = !!(s && s.bagMatchOutfit); foot.append(el('button', { cls: 'matchBtn' + (matchOn ? ' on' : ''), on: { click: () => { if (matchBagToOutfit(s, look())) { persistBag(); rebuild(); render(); } } } }, matchOn ? 'Matched ✓' : 'Match outfit')); }
          foot.append(el('button', { on: { click: () => finish(null) } }, 'Cancel'), el('button', { cls: 'pri', on: { click: save } }, 'Save')); }
      }
      window.__profUI = { get step() { return step; }, setStep: i => { const was = STEPS[step][0]; step = i; if (STEPS[i] && STEPS[i][0] === 'gear') { auto = true; swayT = 0; } render(); if (was === 'gear' || (STEPS[i] && STEPS[i][0] === 'gear')) rebuild(); }, get sel() { return sel; }, rot: v => { rot = v; auto = false; }, av: () => av, look, resetKeem, editingKeem, apply: (o, parts = ALL_PARTS) => { Object.assign(sel, o); if (o.parts) sel.parts = Object.assign({}, sel.parts || {}, o.parts); for (const p of parts) live = patchLook(live, p === 'clothes' ? Object.assign({}, sel, { parts: o.parts || sel.parts }) : sel, p, OUTFIT); if (['mp_m1', 'mp_m2', 'mp_f1', 'mp_f2'].includes(sel.base)) live.base = sel.base; remember(); return rebuild().then(render); } }; // test hook
      rebuild(); render();
    }
  });
}
function readOldSel() { try { return JSON.parse(localStorage.getItem('atq3.look') || 'null') || {}; } catch (e) { return {}; } }
