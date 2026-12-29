import * as THREE from 'three';
import { padMode, padHint, useGlyph } from '../ui/padnav.js';
import { survivalDN } from './daynight.js';
import { tickWater } from './water.js';
import { partnerEnter, partnerUpdate, ventUse } from './partner.js';
import { glowUpdate, keyModel, cardModel } from './glow.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { townUpdate, townReset } from './townlife.js';
import { buildWorld } from './world.js';
import { keemHouseRests } from './interiors.js';
import { attachBarricadesSP } from './barricadesSP.js'; // AQG-143
import { nearestSeat, occupy, release, slotWorld, applySit, applySleep, clearPose, besideSeat, playStand, restLabel, HEAL_PS, pickRestCam } from '../mp/town/rest.js';
import { CAST, randomLook, raiderLook, DEFAULT_LOOK, zVoiceAssign } from './looks.js';
import { applyStoryShopLook, currentStoreOutfitId, attachArmorVisual } from './shopVisuals.js';
import { resolveKind, applyKindLook, kindStats, dressKind, tickSpecialZed, tickKindFx, poseKindBones, kindMinimapColor, kindKillXP, knockFrom } from './zedKinds.js';
import { segHitList } from './los.js'; // AQG-141 wall line-of-sight
import { bossProp, wrap, walkie } from './props.js';
import { CharLib, Char, backpack, weaponMesh, makeDog, makeRabbit } from './chars.js';
import { mountHeld, getHold } from './hands.js';
import { alignHeldPistols } from './holdPose.js';
import { buildPickup, buildWeapon } from './gear.js';
import { loadRigs, loadMoreRigs, RIG_CORE, RIG_REST } from './avatar.js';
import { loadMeshyZeds, pickMeshy, applyMeshy, poseMeshy } from './meshyZeds.js';
import { WEAPONS, WEAPON_ORDER, stat, perk, xpFor, PERKS, writeSave, armorAbsorb } from './data.js';
import { applySuppressor, wbSil, SIL_AGGRO } from './workbench.js'; // AQG-114
import { V3, clamp, lerp, rnd, angLerp, bloodTex } from './util.js';
import { clampHudMarker } from './layout.js';
import { Input, getSharedInput } from './input.js';
import { stepMove, startRoll, tryJump, stepVehicle, stepFollowCam, clampCamToPlayer, CAM } from './pctl.js';
import { updateScopeUI, scopeLookScale, SNIPER_SCOPE_FOV, ADS_ZOOM } from './scope.js'; // v1.9.279 CoD-style scope / ADS
import { makeViewmodel, setViewWeapon, updateViewmodel, attachViewmodel, tintViewmodel } from './viewmodel.js';
import { setCockpitOn, updateCockpit, cockpitEyeWorld } from './cockpit.js';
import { syncWounds, addWound, bloodyMouth, makePool, tickPools, setHandBlood } from './gore.js';
import { STORY, LOOT, chOf, TOTAL_PAGES, SPEAKER_NAMES, CH_START } from './story.js';
import { buddyUpdate, buddyReset } from './biscuitBuddy.js';
import { survivalDogUpdate, survivalDogReset } from './guardDog.js'; // Loyal Survivor Dogs in Survival
import { petStoryUpdate, petStoryReset } from './pets/story.js'; // PETS: companion in story / survival
import { lookCos, applyCosLook } from './cosItems.js';
import { withShopBag } from './bags.js';
import { photoApply } from './photoMode.js';
import { diffOf, diffId, loadRun, saveRun, newRun } from './difficulty.js';
import { onDialogueLine, tickDialogueFace, endDialogueFace, resetDialogueFace } from './dialogueFace.js';
import { hitChar, capsOf, updateAimPose, placeShotFx, muzzleWorld, stepAimAssist } from './aim.js';
import { attachGameWeaponBar, syncWeaponBar } from '../ui/weaponBar.js';
import { holdMed, keepMedInHand, useHeldMed, tickMed, resetMed, medQuick } from './medkitHold.js'; // AQG-142 equippable med kit
import { yieldPaint, yieldOnce, yieldIfNeeded, resetBudget } from '../ui/loading.js';
import { setupPost, disposePost, initGfxFx, tickGfx, impactFx, ejectCasing, levelLook } from './gfx.js';
import { resolveQuality, pixelRatioFor, shadowMapFor, applyAnisotropy, markRendererBoot, armBootClear } from './quality.js';
import { createGov } from './perfGov.js';
import { installContextRecovery, recoverTextures, heartbeatBootClear, memSnap, hasOverlayGL } from './glRecover.js';
import { writeCrumb, installCrumbHooks } from './crumbs.js';
import { installMemPressure, memPressureTick } from './memPressure.js';
import { fmtDist } from './units.js';
export { PRESETS, autoQuality, resolveQuality, pixelRatioFor } from './quality.js';

const $ = (s) => document.querySelector(s);
export const LOOKS = CAST; let ZSEED = 1;
// Strong language: lines carry {explicit|clean} pairs. on = uncensored, bleep = voiced explicit with a bleep + masked subtitle, clean = alternate words.
export function langLine(raw, mode) { const re = /\{([^|}]*)\|([^}]*)\}/g; const voice = raw.replace(re, mode === 'clean' ? '$2' : '$1');
  const sub = mode === 'bleep' ? raw.replace(re, (m, a) => a.replace(/[A-Za-z]/g, (ch, i) => (i === 0 || !/[A-Za-z]/.test(a[i - 1] || '') ? ch : '*'))) : voice;
  const bleeps = []; if (mode === 'bleep') { let pos = 0, out = 0; raw.replace(re, (m, a, b, off) => { const st = off - pos + out; bleeps.push([st, st + a.trimEnd().length]); out = st + a.length; pos = off + m.length; return m; });
    const len = voice.length || 1; bleeps.forEach(b => { b[0] /= len; b[1] /= len; }); } return { sub, voice, bleeps }; }
export function playerLook() { return DEFAULT_LOOK; } // v1.9.28: story Keem always keeps his canon look (customization now dresses the multiplayer character)

async function compileScene(r, scene, cam, light = false) {
  try {
    // Phones: a few real start-view frames compile only what's on screen, with yields
    // between them. compileAsync on the whole town was a 20s+ GPU spike that killed WebView.
    if (light) {
      for (let i = 0; i < 3; i++) {
        try { r.render(scene, cam); } catch (e) { /* ignore */ }
        await yieldOnce();
      }
      return;
    }
    if (r && r.compileAsync) await r.compileAsync(scene, cam);
    else { await yieldOnce(); if (r && r.compile) r.compile(scene, cam); }
  } catch (e) { /* compile can fail on a mid-dispose frame */ }
}
function initAllTextures(r, root) {
  if (!r || !r.initTexture || !root) return;
  const seen = new Set();
  const one = (t) => { if (t && t.isTexture && !seen.has(t)) { seen.add(t); try { r.initTexture(t); } catch (e) { /* ignore */ } } };
  root.traverse(o => {
    const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of ms) {
      if (!m) continue;
      for (const k in m) one(m[k]);
      const u = m.userData && m.userData.u;
      if (u) for (const k in u) { const v = u[k] && (u[k].value !== undefined ? u[k].value : u[k]); one(v); }
    }
  });
  if (root.environment) one(root.environment);
  if (root.background && root.background.isTexture) one(root.background);
}

// v1.9.2: touch wording for objective hints on phones
const touchHint = (h) => h.replace(/\(WASD \/ left stick\)/g, '(left stick)').replace(/\bE \/ ✋/g, '✋ hand button').replace(/\bPress E\b/g, 'Tap ✋').replace(/GAS\/BRAKE \+ ◀ ▶ \([^)]*\)/g, 'GAS/BRAKE + ◀ ▶').replace(/\bWASD\b/g, 'left stick');
export class Game {
  constructor(opts) { addEventListener('atq:padmode', () => { if (this._obj) this.objective(...this._obj); }); Object.assign(this, opts); this.t = 0; this.paused = true; this.running = false; this.timeScale = 1; this.hitstop = 0; this.trauma = 0; }
  async load(progress) {
    try { if (this.audio) this.audio._sfxHold = true; } catch (e) { /* ignore */ }
    const S = this.settings; const Q = this.Q = resolveQuality(S).Q;
    let canvas = $('#gl');
    // Replace #gl if a previous evicted Game called forceContextLoss() on it (a context-lost canvas cannot yield a live WebGL context).
    if (!canvas || canvas.dataset.atqGlUsed === '1') {
      const fresh = document.createElement('canvas'); fresh.id = 'gl';
      if (canvas) { fresh.className = canvas.className; fresh.style.cssText = canvas.style.cssText; if (canvas.parentNode) canvas.parentNode.replaceChild(fresh, canvas); try { canvas.width = 1; canvas.height = 1; } catch (e) {} }
      else { const st = document.getElementById('stage'); if (st) st.insertBefore(fresh, st.firstChild); }
      canvas = fresh;
    }
    canvas.dataset.atqGlUsed = '1';
    canvas.style.display = '';
    markRendererBoot(Q.name);
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !!Q.aa, powerPreference: 'high-performance' });
    installContextRecovery(canvas, this._glHooks());
    installMemPressure({
      renderer: () => this.renderer,
      frameMs: () => (this._frameMs || 0),
      dropQuality: (n) => {
        // Hidden cuts only — do not rename or persist the chosen High/Medium tier.
        try {
          if (this.renderer && n >= 2) {
            const cap = Math.min(this.basePR || this.pr || 1.25, 1.15);
            this.renderer.setPixelRatio(cap);
            this.pr = cap;
          }
          if (this.Q) {
            this.Q.rain = Math.min(this.Q.rain || 0, n >= 2 ? 900 : 1400);
            if (this.Q.motes) this.Q.motes = Math.min(this.Q.motes, n >= 2 ? 80 : 120);
          }
        } catch (e) { /* ignore */ }
      },
      dropFar: () => {
        try { this.unloadIdleZones && this.unloadIdleZones(this.survival ? 2 : chOf(this.step)); } catch (e) { /* ignore */ }
      },
      runningFor: () => (this._runT0 ? (performance.now() - this._runT0) : 0),
    });
    this.basePR = pixelRatioFor(Q); this.pr = this.basePR; r.setPixelRatio(this.pr);
    r.setSize(innerWidth, innerHeight, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = Q.shadows; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = this.scene = new THREE.Scene(); scene.fog = new THREE.FogExp2('#141c1a', Q.fog); scene.background = new THREE.Color('#0f1614');
    const cam = this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, Q.camFar || 260); scene.add(cam);
    let staged = 0;
    const setLoad = (p) => { staged = Math.max(staged, Math.min(1, +p || 0)); progress && progress(staged); };
    const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('Timed out loading ' + label)), ms))]);
    const mgr = new THREE.LoadingManager();
    // Keep early asset progress from jumping the bar to 100% (and sitting there) while later work is still running.
    mgr.onProgress = (u, a, b) => { if (b > 0) setLoad(Math.min(0.48, (a / b) * 0.48)); };
    const base = './'; const tl = new THREE.TextureLoader(mgr);
    const [gltf, hdr] = await Promise.all([
      withTimeout(new GLTFLoader(mgr).loadAsync(base + 'models/AnimationLibrary_Godot_Standard.gltf'), 45000, 'animations'),
      new HDRLoader(mgr).loadAsync(base + 'tex/sky.hdr').catch(() => null),
    ]);
    if (hdr) { const pm = new THREE.PMREMGenerator(r); const envRT = pm.fromEquirectangular(hdr); this._envRT = envRT; const env = envRT.texture; scene.environment = env; scene.environmentIntensity = 0.32; scene.background = env; scene.backgroundIntensity = 0.06; scene.backgroundBlurriness = 0.35; pm.dispose(); hdr.dispose(); }
    // night lighting
    const GRADE = /[?&]grade=1/.test(location.search); // optional visual-only night grade (test shots): cooler moon, warmer fill, slightly lifted fog
    scene.add(this.hemi = GRADE ? new THREE.HemisphereLight('#4a5f78', '#2a2418', 0.85) : new THREE.HemisphereLight('#3a4a5a', '#151a12', 0.55));
    if (GRADE) { scene.fog.color.set('#1b2628'); scene.fog.density *= .8; scene.background = new THREE.Color('#16201f'); }
    const moon = this.moon = new THREE.DirectionalLight(GRADE ? '#a9c0e0' : '#9fb4d0', GRADE ? 1.25 : 0.9); moon.position.set(-30, 50, 20); moon.castShadow = Q.shadows; moon.shadow.mapSize.set(shadowMapFor(Q), shadowMapFor(Q));
    const sc = moon.shadow.camera; sc.left = sc.bottom = -26; sc.right = sc.top = 26; sc.near = 1; sc.far = 140; moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.03; scene.add(moon, moon.target);
    const CK = ['debris-tire', 'debris-door', 'debris-bumper']; const CM = {};
    try {
      const { buildKenneyCarModels } = await import('../mp/town/kenneyCars.js');
      Object.assign(CM, await buildKenneyCarModels(Q, base));
    } catch (e) {
      try { console.warn('[kenneyCars]', e); } catch (err) { /* ignore */ }
      try { const kit = await import('../mp/town/carKit.js'); Object.assign(CM, kit.buildCarModels(Q)); } catch (err) { try { console.warn('[cars]', err); } catch (x) { /* ignore */ } }
    }
    for (let i = 0; i < CK.length; i += 3) {
      await Promise.all(CK.slice(i, i + 3).map(k => new GLTFLoader().loadAsync(base + 'models/cars/' + k + '.glb').then(g => { CM[k] = g.scene; }).catch(() => { })));
      await yieldOnce();
    }
    setLoad(0.55); await yieldPaint();
    resetBudget();
    this.world = await buildWorld(scene, Q, tl, base, CM, yieldPaint); if (Q._ios || Q._phone) { try { scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) o.castShadow = false; }); } catch (e) { /* ignore */ } } if (this.world.env && !/[?&]sky=0/.test(location.search)) { scene.background = null; scene.fog.color.copy(this.world.env.fogColor); } // v2.1 procedural sky dome + matching fog
    try { this.world.seats = keemHouseRests(); } catch (e) { this.world.seats = []; }
    setLoad(0.72); await yieldPaint();
    this.lib = new CharLib(gltf); this.lib.rigs = await loadRigs(base, RIG_CORE, yieldPaint); try { loadMeshyZeds(base); } catch (e) { /* meshy zombies load in the background */ }
    setLoad(0.84); await yieldPaint();
    // Remaining story/survival rigs used to block first load for a long sit at ~80%. Chapter 1 only needs RIG_CORE; the rest load in the background.
    { const rigs = this.lib.rigs; /* keep a local ref: entering multiplayer frees the story game (this.lib = null) while these still load, and the old `this.lib.rigs` threw "Cannot read properties of null (reading 'rigs')" */ this._rigsRest = loadMoreRigs(rigs, base, RIG_REST, yieldPaint).then(() => { this._rigsRestDone = true; if (!this.lib || this.lib.rigs !== rigs) { for (const k in rigs) delete rigs[k]; this._rigsRest = null; } /* freed meanwhile: let late rigs go */ return rigs; }).catch(() => { this._rigsRestDone = true; return rigs; }); }
    // World textures use fire-and-forget loader.load(), so the manager can sit short of itemsTotal. Do not block first load for them.
    await new Promise(res => { if (mgr.itemsLoaded >= mgr.itemsTotal) res(); else { mgr.onLoad = res; mgr.onError = res; setTimeout(res, 1500); } });
    // drive buttons (touch / mouse)
    [['#dGas', 'gas'], ['#dBrake', 'brake'], ['#dL', 'l'], ['#dR', 'r']].forEach(([id, k]) => { const e = $(id); if (!e) return; const on = (v) => (ev) => { ev.preventDefault(); this.drv = this.drv || {}; this.drv[k] = v; e.classList.toggle('on', v); };
      e.addEventListener('pointerdown', on(true)); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => e.addEventListener(t, on(false))); });
    { const e = $('#dHorn'); if (e && !e.__atqHorn) { e.__atqHorn = 1; const down = (ev) => { ev.preventDefault(); this.drv = this.drv || {}; if (this.drv._hornOn) return; this.drv._hornOn = 1; e.classList.add('on'); this._honkTruck && this._honkTruck(); }; const up = () => { if (this.drv) this.drv._hornOn = 0; e.classList.remove('on'); }; e.addEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => e.addEventListener(t, up)); } }

    // player
    this.pack = backpack(); this.hand = new THREE.Group(); this.makePlayer();
    // flashlight
    const fl = this.flash = new THREE.SpotLight('#fff4dc', 17, 26, 0.42, 0.5, 1.6); fl.castShadow = Q.shadows && (Q.name === 'high' || Q.name === 'ultra'); fl.shadow.mapSize.set(Q.name === 'ultra' ? 1024 : 512, Q.name === 'ultra' ? 1024 : 512); scene.add(fl, fl.target);
    // FP viewmodel (arms + weapon)
    this.vm = makeViewmodel({ look: (this.player && this.player.look) || { outfit: 'varsityB', skin: '#6a4430' } }); attachViewmodel(cam, this.vm); this.vm.visible = false;
    this.weaponMeshes = {}; WEAPON_ORDER.forEach(id => { const m = weaponMesh(id); this.weaponMeshes[id] = m; });
    // FX pools
    this.initFX(); initGfxFx(this); this.input = getSharedInput(this); attachGameWeaponBar(this);
    this.zombies = []; this.npcs = {}; this.pickups = []; this.props = [];
    // post
    setupPost(this, Q); // v1.9.52: medium = bloom + grade, high = + GTAO; low = no post (CSS vignette)
    addEventListener('resize', () => this.resize()); this.resize();
    this.cam = { yaw: Math.PI / 2, pitch: -0.12, dist: CAM.dist, fp: !!S.fp, shake: V3() };
    this.fpsAcc = 0; this.fpsN = 0; this.fpsT = 0; armBootClear();
    // Upload textures now; full shader / character warmup runs under the chapter loading overlay (not behind the title menu)
    setLoad(0.92); await yieldPaint();
    // Phones: skip a full-scene GPU upload here. Uploading every town texture at once
    // was a Survival-load spike; the first start-view frames init what is on screen.
    if (!(Q._ios || Q._phone)) initAllTextures(r, scene);
    setLoad(1);
    try { if (this.audio) { this.audio._sfxHold = false; this.audio._pumpSfx && this.audio._pumpSfx(); } } catch (e) { /* ignore */ }
  }
  // v1.9.104: while the online town runs, the story game sits idle but kept its GPU copy of every texture/mesh plus full-screen
  // render targets (~190 textures, 20 rigs). On iPhone that left the town with too little memory and iOS restarted the page (players saw
  // themselves dropped out of the game, usually on a death/respawn spike). park() frees the GPU side only (images stay in memory, three
  // re-uploads them on the next story frame); unpark() puts the screen size back.
  _glHooks() {
    return {
      name: 'story',
      qual: () => (this.Q && this.Q.name) || (this.settings && this.settings.qual) || 'med',
      isAlive: () => !!(this.running && this.renderer && this.renderer.domElement && this.renderer.domElement.isConnected),
      shouldHold: () => !this._parked && !!this.running,
      onLost: () => { this._glLost = true; this._glWasPaused = this.paused; if (this.running && !this._parked) this.paused = true; try { writeCrumb(this, 'contextlost'); } catch (e) { /* ignore */ } try { this.audio && this.audio.suspendAll && this.audio.suspendAll(); } catch (e) { /* ignore */ } },
      recover: () => {
        try { this.resize(); } catch (e) { /* ignore */ }
        try { recoverTextures(this.renderer, this.scene); } catch (e) { /* ignore */ }
        try { if (this.composer) { disposePost(this); setupPost(this, this.Q || resolveQuality().Q); } } catch (e) { /* ignore */ }
      },
      rebuild: () => {
        if (this._parked || !this.running) return;
        this.rebuildRenderer();
        try { recoverTextures(this.renderer, this.scene); } catch (e) { /* ignore */ }
        this._glLost = false; this._glDead = false;
        if (this.running) this.paused = !!this._glWasPaused;
      },
      onRestored: () => { this._glLost = false; this._glDead = false; if (this.running) this.paused = !!this._glWasPaused; },
    };
  }
  rebuildRenderer() {
    const Q = this.Q || resolveQuality(this.settings).Q; this.Q = Q;
    if (this.composer) { try { disposePost(this); } catch (e) { /* ignore */ } this._needPost = true; }
    if (this._envRT) { try { this._envRT.dispose(); } catch (e) { /* ignore */ } this._envRT = null; this._needEnv = true; }
    if (this.scene && this.scene.environment && this.scene.environment.isRenderTargetTexture) { this.scene.environment = null; }
    if (this.scene && this.scene.background && this.scene.background.isRenderTargetTexture) { this.scene.background = new THREE.Color('#0f1614'); }
    const old = this.renderer, oldC = old && old.domElement;
    const canvas = document.createElement('canvas'); canvas.id = 'gl';
    if (oldC) { canvas.className = oldC.className; canvas.style.cssText = oldC.style.cssText; if (oldC.parentNode) oldC.parentNode.replaceChild(canvas, oldC); try { oldC.width = 1; oldC.height = 1; } catch (e) { /* ignore */ } }
    else { const stage = document.getElementById('stage'); if (stage) stage.insertBefore(canvas, stage.firstChild); }
    try { if (old) { if (old.renderLists && old.renderLists.dispose) old.renderLists.dispose(); old.dispose(); } } catch (e) { /* ignore */ }
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !!Q.aa, powerPreference: 'high-performance' });
    installContextRecovery(canvas, this._glHooks());
    this.basePR = pixelRatioFor(Q); this.pr = this.basePR; r.setPixelRatio(this._parked ? 1 : this.pr);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = !!Q.shadows; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this._needTex = true; this._glLost = false; this._glDead = false;
    if (!this._parked) { try { this.resize(); } catch (e) { /* ignore */ } }
    if (this._needPost) { try { if (Q.post) setupPost(this, Q); this._needPost = false; } catch (e) { /* ignore */ } }
    return r;
  }
  park() { if (this._parked) return; this._parked = true; const seen = new Set(), r = this.renderer;
    const free = o => { if (!o) return; if (o.geometry && o.geometry.dispose && !(o.geometry.userData && o.geometry.userData.shared) && !seen.has(o.geometry)) { seen.add(o.geometry); try { o.geometry.dispose(); } catch (e) { /* ignore */ } }
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []); for (const m of ms) { if (!m || (m.userData && m.userData.shared)) continue; for (const k in m) { const v = m[k]; if (v && v.isTexture && !(v.userData && v.userData.shared) && !seen.has(v)) { seen.add(v); try { v.dispose(); } catch (e) { /* ignore */ } } } } };
    try { this.scene && this.scene.traverse(free); } catch (e) { /* ignore */ }
    try {
      if (this.moon && this.moon.shadow && this.moon.shadow.map) { this.moon.shadow.map.dispose(); this.moon.shadow.map = null; }
      if (this.flash && this.flash.shadow && this.flash.shadow.map) { this.flash.shadow.map.dispose(); this.flash.shadow.map = null; }
    } catch (e) { /* ignore */ }
    try { if (this.composer) { disposePost(this); this._needPost = true; } } catch (e) { /* ignore */ }
    try {
      if (this._envRT) { try { this._envRT.dispose(); } catch (e) { /* ignore */ } this._envRT = null; }
      if (this.scene && this.scene.environment && this.scene.environment.dispose) { this.scene.environment.dispose(); this.scene.environment = null; this._needEnv = true; }
      if (this.scene && this.scene.background && this.scene.background.isTexture) { try { this.scene.background.dispose(); } catch (e) { /* ignore */ } this.scene.background = new THREE.Color('#0f1614'); this._needEnv = true; }
    } catch (e) { /* ignore */ }
    try { if (r) { r.renderLists.dispose(); r.setPixelRatio(1); r.setSize(1, 1, false); r.forceContextLoss(); this._glDead = true; } } catch (e) { /* ignore */ }
    this._parkFreed = seen.size; return seen.size; }
  // v1.9.133: drop the parked story world from the JS heap while town runs. Next Story play reloads it.
  // v1.9.140: drop chapter maps that are not the active one (3–11 were ~5,900 geos sitting hidden in Survival).
  unloadIdleZones(keepCh) {
    const zs = this.world && this.world.zones;
    if (!zs) return;
    const keep = +keepCh;
    for (const k of Object.keys(zs)) {
      if (k.startsWith('_')) continue;
      if (+k === keep) continue;
      const zg = zs[k];
      if (!zg || !zg.isObject3D) continue;
      try { if (zg.userData && zg.userData.unloadExtras) zg.userData.unloadExtras(); } catch (e) { /* ignore */ }
      try { this.scene.remove(zg); } catch (e) { /* ignore */ }
      try { this.disposeTree(zg, true); } catch (e) { /* ignore */ }
      delete zs[k];
    }
  }
  evictForTown() {
    try { petStoryReset(this); } catch (e) { /* PETS: drop the companion before scene geometries are freed */ }
    try { this.running = false; } catch (e) { /* ignore */ }
    try { this.park(); } catch (e) { /* ignore */ }
    const drop = (root) => {
      if (!root || !root.traverse) return;
      root.traverse(o => {
        if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) {
          try { o.geometry.dispose(); } catch (e) { /* ignore */ }
          o.geometry = null;
        }
        const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of ms) {
          if (!m || (m.userData && m.userData.shared)) continue;
          for (const k in m) {
            const v = m[k];
            if (v && v.isTexture && !(v.userData && (v.userData.shared || v.userData.keepCpu))) {
              try {
                const img = v.image || (v.source && v.source.data);
                if (img && img instanceof HTMLCanvasElement) { img.width = 1; img.height = 1; }
                else if (img && img.src) { img.src = ''; }
                else if (img && img.data) img.data = null;
              } catch (e) { /* ignore */ }
              try { v.dispose(); } catch (e) { /* ignore */ }
            }
          }
        }
      });
      try { root.clear && root.clear(); } catch (e) { /* ignore */ }
    };
    try { drop(this.scene); } catch (e) { /* ignore */ }
    try { if (this.lib && this.lib.gltf && this.lib.gltf.scene) drop(this.lib.gltf.scene); } catch (e) { /* ignore */ }
    try { if (this.lib && this.lib.rigs) for (const k in this.lib.rigs) drop(this.lib.rigs[k] && (this.lib.rigs[k].scene || this.lib.rigs[k])); } catch (e) { /* ignore */ }
    // Replace the context-lost #gl canvas with a clean one so the next Story/Survival launch gets a fresh WebGL context.
    try {
      const r = this.renderer, oldC = r && r.domElement;
      if (r && r.dispose) r.dispose();
      if (oldC && oldC.parentNode) {
        const fresh = document.createElement('canvas'); fresh.id = 'gl';
        fresh.className = oldC.className; fresh.style.cssText = oldC.style.cssText; fresh.style.display = '';
        oldC.parentNode.replaceChild(fresh, oldC);
        try { oldC.width = 1; oldC.height = 1; } catch (e) {}
      }
    } catch (e) { /* ignore */ }
    this.renderer = null;
    this.world = null;
    this.lib = null;
    this.player = null;
    this.composer = null;
    return true;
  }
  unpark() { if (!this._parked) return; this._parked = false; if (this._glDead || this._glLost) { try { this.rebuildRenderer(); } catch (e) { console.warn('[gl] rebuild failed', e); } } this._needTex = true; try { this.resize(); } catch (e) { /* ignore */ } }
  resize() { if (this._parked) return; const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.composer) this.composer.setSize(w, h); if (this._grade) this._grade.uniforms.uAsp.value = w / Math.max(1, h); this._xh = null; if (document.documentElement.classList.contains('atq-css-land') && this.renderer && this.renderer.domElement) { this.renderer.domElement.style.width = w + 'px'; this.renderer.domElement.style.height = h + 'px'; } }
  // AQG-103: frame cap + Auto quality drop (render only). Level 0 is the chosen preset.
  ensureGov() { if (this.gov) return this.gov; const R = resolveQuality(this.settings); this.gov = createGov({ Q: this.Q || R.Q, auto: R.auto, apply: (lv, L) => this.applyGov(L) }); try { window.__atqGov = this.gov; window.__atqPerf = () => { const r = this.renderer; const c = r && r.domElement; return Object.assign(this.gov.stats(), { where: 'story', pr: r && r.getPixelRatio(), px: c ? c.width * c.height : 0, calls: r && r.info.render.calls, tris: r && r.info.render.triangles, shadows: !!(r && r.shadowMap.enabled) }); }; } catch (e) { /* ignore */ } return this.gov; }
  applyGov(L) { const r = this.renderer, Q = this.Q; if (!r || !Q) return; this.basePR = pixelRatioFor(Q) * L.pr; this.pr = Math.max(.55, this.basePR); r.setPixelRatio(this.pr); const sh = !!Q.shadows && L.shadows; r.shadowMap.enabled = sh; if (this.moon) this.moon.castShadow = sh; if (this.camera) { this.camera.far = (Q.camFar || 260) * L.far; this.camera.updateProjectionMatrix(); } this.fxK = L.fx; try { globalThis.__atqFxK = L.fx; } catch (e) { /* ignore */ } try { if (this._motes && this._motes.geometry) { const n = this._motes.geometry.attributes.position.count; this._motes.geometry.setDrawRange(0, Math.floor(n * L.fx)); } } catch (e) { /* ignore */ } this.resize(); }
  // Live quality: resolution, shadows, fog, view distance, anisotropy, post. Trees/grass/normals/MSAA need a reload.
  applyQuality() {
    if (!this.renderer) return false;
    const prev = this.Q && this.Q.name; const Q = this.Q = resolveQuality(this.settings).Q; const r = this.renderer;
    markRendererBoot(Q.name); armBootClear();
    this.basePR = pixelRatioFor(Q); this.pr = this.basePR; r.setPixelRatio(this.pr);
    r.shadowMap.enabled = Q.shadows;
    if (this.moon) {
      this.moon.castShadow = Q.shadows;
      const sm = shadowMapFor(Q);
      if (this.moon.shadow.map && this.moon.shadow.mapSize.x !== sm) { try { this.moon.shadow.map.dispose(); } catch (e) { /* ignore */ } this.moon.shadow.map = null; }
      this.moon.shadow.mapSize.set(sm, sm);
    }
    if (this.flash) {
      this.flash.castShadow = Q.shadows && (Q.name === 'high' || Q.name === 'ultra');
      if (this.flash.shadow && this.flash.shadow.map) { try { this.flash.shadow.map.dispose(); } catch (e) { /* ignore */ } this.flash.shadow.map = null; }
    }
    const indoor = this.world && this.world.flags && this.world.flags.indoor;
    if (this._L0) this._L0.fog = Q.fog;
    if (this.scene && this.scene.fog && this.scene.fog.isFogExp2 && !indoor) this.scene.fog.density = Q.fog;
    if (this.camera) { this.camera.far = Q.camFar || 260; }
    try { applyAnisotropy(this.scene, Q.aniso, r.capabilities && r.capabilities.getMaxAnisotropy && r.capabilities.getMaxAnisotropy()); } catch (e) { /* ignore */ }
    try { disposePost(this); setupPost(this, Q); if (this.stepData) levelLook(this, this.stepData); } catch (e) { /* ignore */ }
    this.resize();
    try { this.ensureGov(); this.gov.reset(Q, resolveQuality(this.settings).auto); } catch (e) { /* gov */ }
    return { prev, now: Q.name };
  }

  // ---------- run state ----------
  _disposeCustomPlayer(old) {
    try { if (old && old.avatar && old.avatar.dispose) old.avatar.dispose(); } catch (e) { /* ignore */ }
  }
  makePlayer() { const L = playerLook(), old = this.player; this._lookKey = JSON.stringify(L); this._survWorn = false; this._survLookSig = null;
    const P = this.player = new Char(this.lib, L, 0.9); this.scene.add(P.root);
    if (old) { P.root.position.copy(old.root.position); P.root.rotation.y = old.root.rotation.y; this.scene.remove(old.root); this._disposeCustomPlayer(old); }
    P.attach('DEF-spine.003', this.pack); this.pack.position.set(0, 0.12, -0.2); this.pack.rotation.set(0.1, 0, 0); if (P.skin) { this.pack.scale.setScalar(.6); this.pack.position.set(0, -0.03, -0.05); } else this.pack.scale.setScalar(1);
    mountHeld(P, this.hand, (this.save && this.save.cur) || 'fists');
    this.pack.visible = !!(P.wantsPack || (this.save && this.save.items.includes('backpack'))); return P; }
  // Survival-only: dress the player as the shared multiplayer-created character (same creator / roster).
  // Story mode always stays canon Keem. Cleared whenever a non-survival step starts.
  async wearSurvivor(look) {
    if (!look || (look.rig === 'keem' && !look.base)) return;
    if (look.exclusive === 'skin.keem_story' && !look.keemCustom) return;
    const gen = (this._survAvGen = (this._survAvGen || 0) + 1);
    try {
      const [{ loadBase, Avatar }, { dress }, { makeMotion }, { normalize }, { applyBackBag }] = await Promise.all([
        import('../mp/avatar.js'),
        import('../mp/dress.js'),
        import('../mp/motion.js'),
        import('../mp/look.js'),
        import('../mp/bagWear.js'),
      ]);
      const raw = Object.assign({}, look, look.acc ? { acc: Object.assign({}, look.acc) } : {});
      const cos = lookCos(this.save);
      if (Object.keys(cos).length) raw.cos = cos; else delete raw.cos;
      withShopBag(raw, this.save);
      let L = applyCosLook(raw, false) || raw;
      try {
        const norm = normalize(L);
        for (const k of ['exclusive', 'keemCustom', 'cos', 'sk', 'voice', 'exact', 'outfit']) if (L[k] !== undefined) norm[k] = L[k];
        if (L.acc && L.acc.bag) norm.acc.bag = Object.assign({}, L.acc.bag);
        L = norm;
      } catch (e) { /* keep L */ }
      const tpl = await loadBase(L.base || 'mp_m1');
      const av = new Avatar(tpl);
      dress(av, Object.assign({ base: L.base || 'mp_m1' }, L, { exclusive: undefined }));
      try { await applyBackBag(av, L, this.save); } catch (e) { console.warn('[surv] bag', e); }
      const P = await makeMotion(av);
      if (this._survAvGen !== gen || !this.survival) { try { av.dispose(); } catch (e) { /* stale */ } return; }
      const old = this.player;
      if (old && old.root) {
        P.root.position.copy(old.root.position);
        P.root.rotation.y = old.root.rotation.y;
        try { this.scene.remove(old.root); } catch (e) { /* ignore */ }
        this._disposeCustomPlayer(old);
      }
      this.player = P; P.look = L; if (L.exclusive === 'skin.keem_story') P.isKeem = true;
      this._survWorn = true; this._survLookSig = JSON.stringify(L); this._lookKey = this._survLookSig;
      this.scene.add(P.root);
      const hasCustomBag = !!(L.acc && L.acc.bag && L.acc.bag.id);
      try {
        if (hasCustomBag) {
          this.pack.visible = false;
          if (this.pack.parent) this.pack.parent.remove(this.pack);
        } else {
          P.attach('Spine02', this.pack);
          this.pack.position.set(0, 0.02, -0.14); this.pack.rotation.set(0.08, 0, 0); this.pack.scale.setScalar(0.85);
          this.pack.visible = !!(P.wantsPack || (this.save && this.save.items.includes('backpack')));
        }
      } catch (e) { /* pack */ }
      try { mountHeld(P, this.hand, (this.save && this.save.cur) || 'fists'); } catch (e) { /* hold */ }
      try { attachArmorVisual(P, this.save && this.save.armor); } catch (e) { /* armor */ }
      try { tintViewmodel(this.vm, L); } catch (e) { /* vm */ }
    } catch (e) { console.warn('[surv] character look', e); }
  }
  async refreshSurvivorLook() {
    if (!this.survival) return;
    try {
      const chars = await import('../mp/chars.js');
      let L = null;
      if (this.survPick === 'mp') {
        const slots = (chars.listSlots && chars.listSlots()) || [];
        const activeId = chars.getActiveId && chars.getActiveId();
        let targetId = this.survCharId;
        if (!targetId || targetId === chars.KEEM_ID || !slots.some(s => s.id === targetId)) {
          targetId = (activeId && activeId !== chars.KEEM_ID && slots.some(s => s.id === activeId)) ? activeId : (slots[0] && slots[0].id);
        }
        if (targetId) {
          this.survCharId = targetId;
          L = chars.getPlayLook(targetId);
        }
      } else if (this.survPick === 'keem') {
        const kl = chars.getPlayLook(chars.KEEM_ID);
        if (kl && kl.keemCustom) L = kl;
      }
      if (L) {
        const probe = Object.assign({}, L, L.acc ? { acc: Object.assign({}, L.acc) } : {});
        const cos = lookCos(this.save);
        if (Object.keys(cos).length) probe.cos = cos; else delete probe.cos;
        withShopBag(probe, this.save);
        const applied = applyCosLook(probe, false) || probe;
        const sig = JSON.stringify(applied);
        if (!this._survWorn || this._survLookSig !== sig) await this.wearSurvivor(L);
      } else if (this._survWorn) {
        this.makePlayer();
      }
    } catch (e) { console.warn('[surv] look', e); }
  }
  isDriving() { return !!(this.truck && this.truck.driving); }
  async start(step, opts = {}) { const gen = (this._gen = (this._gen || 0) + 1); if (this._parked) this.unpark(); if (this._needEnv) { this._needEnv = false; try { await this.restoreEnv(); } catch (e) { /* ignore */ } } if (this._needTex) { this._needTex = false; try { initAllTextures(this.renderer, this.scene); } catch (e) { /* ignore */ } } step = step || 0; const surv = !!(STORY[step] && STORY[step].survival); this.survPick = surv ? ((opts && opts.survPick) || 'keem') : null; this.survCharId = surv ? ((opts && opts.survCharId) || null) : null; this._survResume = !!(surv && opts && opts.survResume); if (!surv && (this._survWorn || this._lookKey !== JSON.stringify(playerLook()))) this.makePlayer(); if (!this.holdSave && !this.replay && !surv) { this.save.step = step; this.save.played = true; this._restoreCk = !!(this.save.ck && this.save.ck.step === step); if (!this._restoreCk) this.save.ck = null; try { writeSave(this.LS, this.save); } catch (e) {} } this.beginRun(step); await this.loadStep(step, { overlay: opts.overlay !== false }); if (this._gen !== gen) return; if (surv) await this.refreshSurvivorLook(); this.paused = !!(typeof window !== 'undefined' && window.__atq && window.__atq.isAway && window.__atq.isAway()); if (!this.running) { this.running = true; this.last = performance.now(); this._runT0 = this._runT0 || performance.now(); requestAnimationFrame((t) => this.frame(t)); } await yieldOnce(); }
  async restoreEnv() {
    if (!this.renderer || !this.scene) return;
    try {
      const hdr = await new HDRLoader().loadAsync('./tex/sky.hdr');
      const pm = new THREE.PMREMGenerator(this.renderer);
      const env = pm.fromEquirectangular(hdr).texture;
      this.scene.environment = env; this.scene.environmentIntensity = 0.32;
      this.scene.background = env; this.scene.backgroundIntensity = 0.06; this.scene.backgroundBlurriness = 0.35;
      try { hdr.dispose(); } catch (e) { /* ignore */ }
      try { pm.dispose(); } catch (e) { /* ignore */ }
    } catch (e) { /* hdr optional */ }
  }
  // v1.9.85: chapter run stats for star ratings (time in play, damage taken, deaths, lowest difficulty used)
  beginRun(step) { const st = STORY[step]; if (!st || st.survival || this.holdSave) { this.run = null; return; } const ch = chOf(step), d = diffId(this.save), RANK = { easy: 0, normal: 1, hard: 2 };
    let r = this.run || loadRun(this.LS); if (!r || r.ch !== ch || step === CH_START[ch] || !!r.replay !== !!this.replay) r = newRun(ch, d, this.replay); else if (RANK[d] < RANK[r.diff]) r.diff = d;
    this.run = r; saveRun(this.LS, r); }
  leave() {
    this._gen = (this._gen || 0) + 1;
    try { this.checkpoint(); } catch (e) { /* ignore */ }
    this.paused = true; this.running = false; this.cut = null;
    this.stepTok = (this.stepTok || 0) + 1;
    try { resetMed(this); } catch (e) { /* AQG-142 */ }
    try { if (this.truck && this.truck.driving) this.exitTruck(); } catch (e) { /* ignore */ }
    try { this.audio && this.audio.stopGameplay && this.audio.stopGameplay(); } catch (e) { /* ignore */ }
  }
  // v1.9.1 leak fix: actors removed on retry/step change free their GPU geometry/materials/textures (world + pooled fx are kept)
  keepSet() { const K = this._keep = new WeakSet(); const add = (m) => { if (!m) return; K.add(m); for (const k in m) { const v = m[k]; if (v && v.isTexture) K.add(v); } const u = m.userData && m.userData.u; if (u) for (const k in u) { const v = u[k] && u[k].value; if (v && v.isTexture) K.add(v); } };
    this.scene.traverse(o => { if (o.geometry) K.add(o.geometry); (Array.isArray(o.material) ? o.material : [o.material]).forEach(add); }); this.lib.gltf.scene.traverse(o => { if (o.geometry) K.add(o.geometry); }); }
  disposeTree(root, force = false) { if (!root) return; const K = this._keep; const skel = new Set();
    root.traverse(o => {
      if (o.isSkinnedMesh && o.skeleton && !skel.has(o.skeleton)) {
        skel.add(o.skeleton);
        try { o.skeleton.dispose(); } catch (e) { /* ignore */ }
      }
      if (o.geometry && o.geometry.dispose && !(o.geometry.userData && o.geometry.userData.shared) && (force || !K || !K.has(o.geometry))) { try { o.geometry.dispose(); } catch (e) { /* ignore */ } }
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      ms.forEach(m => { if (!m || m.userData && m.userData.shared || (!force && K && K.has(m))) return; const dropTex = (v) => { if (v && v.isTexture && !(v.userData && v.userData.shared) && (force || !K || !K.has(v))) { try { v.dispose(); } catch (e) { /* ignore */ } } }; for (const k in m) dropTex(m[k]); const u = m.userData && m.userData.u; if (u) for (const k in u) dropTex(u[k] && u[k].value); try { m.dispose(); } catch (e) { /* ignore */ } });
    }); }
  // Re-parent loot / mission pickups off a corpse so dispose does not take them with it.
  detachCarry(z) {
    const root = z && z.root; if (!root) return;
    const rehome = (obj) => {
      if (!obj || !obj.parent) return;
      try { obj.updateWorldMatrix(true, false); } catch (e) { /* ignore */ }
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      try { obj.matrixWorld.decompose(p, q, s); } catch (e) { return; }
      try { this.scene.add(obj); obj.position.copy(p); obj.quaternion.copy(q); obj.scale.copy(s); } catch (e) { /* ignore */ }
    };
    const under = (obj) => { let o = obj; while (o) { if (o === root) return true; o = o.parent; } return false; };
    try { if (this.pickups) for (const p of this.pickups) if (p && p.mesh && under(p.mesh)) rehome(p.mesh); } catch (e) { /* ignore */ }
  }
  retireZ(z) {
    if (!z || z._retired) return;
    z._retired = true; z.dead = true; z._sink = 0;
    try { this.detachCarry(z); } catch (e) { /* ignore */ }
    try { if (z.mixer) { z.mixer.stopAllAction(); if (z.model) z.mixer.uncacheRoot(z.model); } } catch (e) { /* ignore */ }
    try { if (z.root && z.root.parent) this.scene.remove(z.root); } catch (e) { /* ignore */ }
    try { this.disposeTree(z.root); } catch (e) { /* ignore */ }
  }
  // Stay on the ground ~20s, then sink + fade ~2.5s, then fully dispose. Phone cap of 8 starts the
  // fade on the oldest body instead of popping it. Same hold/fade in every mode.
  beginSink(z) {
    if (!z || z._sink || z._retired || !z.root) return;
    z._sink = 1; z._sinkT = 0; z._sinkY0 = z.root.position.y;
    try { this.detachCarry(z); } catch (e) { /* ignore */ }
    const clones = new Map();
    z.root.traverse((o) => {
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      if (!ms.length) return;
      const out = ms.map((m) => {
        if (!m) return m;
        let mm = m;
        if (m.userData && m.userData.kit) return m; /* AQG-149: shared zombie-kit parts (plates, belly, eye halo) sink with the body; never clone or fade them */
        if (m.userData && m.userData.shared) {
          if (!clones.has(m)) {
            const c = m.clone();
            c.userData = Object.assign({}, m.userData, { shared: 0, _sinkClone: 1 });
            clones.set(m, c);
          }
          mm = clones.get(m);
        }
        mm.transparent = true;
        if (mm.opacity == null || mm.opacity > 1) mm.opacity = 1;
        return mm;
      });
      o.material = out.length === 1 ? out[0] : out;
    });
  }
  stepSink(z, dt) {
    if (!z || !z._sink || z._retired || !z.root) return false;
    z._sinkT = (z._sinkT || 0) + dt;
    const t = Math.min(1, z._sinkT / 1.5);
    const k = t * t * (3 - 2 * t);
    z.root.position.y = (z._sinkY0 || 0) - k * 1.2;
    const op = 1 - k;
    z.root.traverse((o) => {
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        if (!m || (m.userData && m.userData.shared)) continue;
        m.transparent = true;
        m.opacity = op;
      }
    });
    return t >= 1;
  }
  trimCorpses(dt = 0) {
    const Z = this.zombies; if (!Z || !Z.length) return;
    const phone = !!(this.Q && (this.Q._phone || this.Q._ios)) || (typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || ''));
    const maxDead = phone ? 6 : 10; /* AQG-149: fewer bodies on the ground (was 8 / 16): a mowed-down horde no longer piles up in memory */
    const HOLD = 6.5; /* AQG-149: a body lies ~6.5 s, then sinks away in 1.5 s (was 20 s + 2.5 s) */
    const dead = [];
    for (let i = 0; i < Z.length; i++) if (Z[i] && Z[i].dead && !Z[i]._retired) dead.push(Z[i]);
    if (!dead.length) return;
    for (const z of dead) if (!z._sink && (z.deadT || 0) >= HOLD) this.beginSink(z);
    // Cap is a backstop: a 9th body on phones fades the oldest, it does not pop away.
    const onGround = dead.filter((z) => !z._retired);
    if (onGround.length > maxDead) {
      const oldest = onGround.filter((z) => !z._sink).sort((a, b) => (b.deadT || 0) - (a.deadT || 0));
      let extra = onGround.length - maxDead;
      for (const z of oldest) { if (extra <= 0) break; this.beginSink(z); extra--; }
    }
    if (dt > 0) for (const z of dead) if (z._sink && this.stepSink(z, dt)) this.retireZ(z);
    this.zombies = Z.filter((z) => z && !z._retired);
  }
  async readyRigs({ wait = true, ms = 20000 } = {}) {
    if (this._rigsRestDone || !this._rigsRest) return;
    if (!wait) return;
    try { await Promise.race([this._rigsRest, new Promise(r => setTimeout(r, ms))]); } catch (e) { /* later-chapter rigs fall back to the mannequin if a file fails */ }
  }
  async prewarm(keys, onP, opts = {}) { // create lazily-built fx / weapon / rig up front: a light or first zombie added mid-fight recompiles shaders
    if (!this._boomL) { this._boomL = new THREE.PointLight('#ff9040', 0, 60, 2); this.scene.add(this._boomL); this._ballGeo = new THREE.SphereGeometry(1, 12, 8); }
    while (this.booms.length < 4) { const b = { ball: new THREE.Mesh(this._ballGeo, new THREE.MeshBasicMaterial({ color: '#ffb050', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })) }; b.ball.visible = false; this.scene.add(b.ball); this.booms.push(b); }
    if (!this.flames) { this.flameAt(V3(0, -50, 0), 1); this.flames.forEach(f => { f.life = 0; f.s.visible = false; }); }
    if (!this._grenG) { this._grenG = new THREE.CylinderGeometry(.05, .05, .2, 8); this._grenM = new THREE.MeshStandardMaterial({ color: '#444' }); const gm = new THREE.Mesh(this._grenG, this._grenM); gm.visible = false; gm.name = 'grenWarm'; this.scene.add(gm); }
    { const gm = new THREE.Mesh(this._gibGeo || (this._gibGeo = new THREE.BoxGeometry(.09, .075, .09)), new THREE.MeshStandardMaterial({ color: '#5a1010', roughness: .4 })); gm.visible = false; this.scene.add(gm); }
    if (this.player && this.player.mat) { const LG = this._limbG || (this._limbG = [new THREE.CapsuleGeometry(.05, .35, 3, 6), new THREE.CapsuleGeometry(.07, .45, 3, 6)]); const lm = new THREE.Mesh(LG[0], this.player.mat); lm.visible = false; this.scene.add(lm); } // severed limbs = body shader without skinning
    if (!this.faceL) { this.faceL = new THREE.PointLight('#ffe6cc', 0, 4.5, 1.6); this.faceL.castShadow = false; this.scene.add(this.faceL); }
    this.rFx();
    const light = !!(opts && opts.light);
    const extras = [];
    if (!light) {
      const wg = new THREE.Group(); wg.name = 'warmWeapons'; wg.position.set(0, -80, 0);
      WEAPON_ORDER.forEach(id => { const src = this.weaponMeshes && this.weaponMeshes[id]; if (!src) return; const m = src.clone(true); m.visible = true; wg.add(m); });
      this.scene.add(wg); extras.push(wg);
    }
    const rigs = (this.lib && this.lib.rigs) || {};
    const want = (keys && keys.length) ? keys : (light ? ['zombie2', 'zombie_male'] : RIG_CORE);
    const list = want.filter(k => rigs[k]);
    list.forEach(k => { if (rigs[k]) initAllTextures(this.renderer, rigs[k]); });
    const dummies = [];
    resetBudget();
    const n = Math.max(1, list.length + (light ? 0 : 2)); let i = 0;
    const mk = async (look) => {
      try {
        const c = new Char(this.lib, look, 1);
        c.root.position.set(0, -80, 0);
        this.scene.add(c.root);
        dummies.push(c);
      } catch (e) { /* a missing clip/rig should not abort warmup */ }
      i++; if (onP) try { onP(0.74 + 0.20 * (i / n)); } catch (e) { /* ignore */ }
      try { memPressureTick(true); } catch (e) { /* ignore */ }
      await yieldPaint(); // one character per frame so processHands cannot freeze the loader
    };
    if (!light) await mk(Object.assign({}, randomLook((ZSEED++) | 0, true), { rig: null }));
    for (const rig of list) await mk(Object.assign({}, randomLook((ZSEED++) | 0, true), { rig }));
    if (!light && rigs.raider && list.includes('raider')) await mk(raiderLook((ZSEED++) | 0));
    // Compile the current (already visible) chapter only. Forcing every zone visible compiled 24 chapters on first launch and sat the bar at 90–100% for a long time.
    const R = this.renderer, L = this.mLight, li = L ? L.intensity : 0;
    if (L) L.intensity = 6; if (this.muzzle) this.muzzle.visible = true; if (this.tracer) this.tracer.visible = true; if (this.faceL) this.faceL.intensity = 0.7;
    if (!light) initAllTextures(R, this.scene);
    await yieldPaint();
    try { await compileScene(R, this.scene, this.camera, light); } catch (e) { }
    if (L) L.intensity = li; if (this.muzzle) this.muzzle.visible = false; if (this.tracer) this.tracer.visible = false; if (this.faceL) this.faceL.intensity = 0;
    await yieldPaint();
    extras.forEach(o => { try { this.scene.remove(o); this.disposeTree(o, true); } catch (e) { /* ignore */ } });
    dummies.forEach(c => {
      try { this.scene.remove(c.root); } catch (e) { /* ignore */ }
      try { if (c.mixer) { c.mixer.stopAllAction(); if (c.model) c.mixer.uncacheRoot(c.model); } } catch (e) { /* ignore */ }
      try { this.disposeTree(c.root); } catch (e) { /* ignore */ }
    });
  }
  clearActors() { buddyReset(this); survivalDogReset(this); try { petStoryReset(this); } catch (e) { /* PETS */ } townReset(this); this.zombies.forEach(z => { this.scene.remove(z.root); z.mixer.stopAllAction(); z.mixer.uncacheRoot(z.model); this.disposeTree(z.root); }); this.zombies = []; for (const k in this.npcs) { const n = this.npcs[k]; this.scene.remove(n.root); n.mixer.stopAllAction(); n.mixer.uncacheRoot(n.model); this.disposeTree(n.root); } this.npcs = {};
    this.pickups.forEach(p => this.scene.remove(p.mesh)); this.pickups = []; this.props.forEach(p => { this.scene.remove(p); this.disposeTree(p); }); this.props = []; this.decalN = 0; this.decals.forEach(d => d.visible = false); (this.pools || []).forEach(o => { this.scene.remove(o); o.material.dispose(); }); this.pools = [];
    if (this.truck) this.truck.driving = false; document.body.classList.remove('driving'); $('#drive')?.classList.add('hidden'); this.drv = {}; this.boss = null; $('#boss').classList.add('hidden'); this.dlgQ = []; this.dlgCur = null; $('#dlg').classList.remove('on'); }
  // v1.9.17: lighting modes for the hospital chapters. null = the usual night; 'dark' = Sublevel B (flashlight + emergency lights); 'ward' = lit upper floors.
  setLight(mode) { const S = this.scene, f = this.world.flags, sky = this.world.env && this.world.env.sky; if (!this._L0) this._L0 = { moon: this.moon.intensity, hemi: this.hemi.intensity, hc: this.hemi.color.clone(), hg: this.hemi.groundColor.clone(), env: S.environmentIntensity, fog: S.fog.density, fc: S.fog.color.clone() };
    const o = this._L0, ind = !!mode; if (f) f.indoor = ind; if (sky) sky.visible = !ind; this.moon.visible = !ind; this.moon.intensity = ind ? 0 : o.moon;
    if (!ind) { this.hemi.intensity = o.hemi; this.hemi.color.copy(o.hc); this.hemi.groundColor.copy(o.hg); S.environmentIntensity = o.env; S.fog.density = o.fog; S.fog.color.copy(o.fc); S.background = this.world.env && sky ? null : S.background; return; }
    if (mode === 'dark') { this.hemi.intensity = 1.0; this.hemi.color.set('#5a7a78'); this.hemi.groundColor.set('#2a3634'); S.environmentIntensity = .1; S.fog.density = o.fog * .55; S.fog.color.set('#0a1214'); }
    else if (mode === 'lab') { this.hemi.intensity = .5; this.hemi.color.set('#cfe2ee'); this.hemi.groundColor.set('#3e3a36'); S.environmentIntensity = .2; S.fog.density = o.fog * .3; S.fog.color.set('#1a2226'); } // v1.9.52: Level 9 lab: darker fill so the ceiling lights and lamps carry the room
    else { this.hemi.intensity = 1.25; this.hemi.color.set('#e8f2f4'); this.hemi.groundColor.set('#7a6e60'); S.environmentIntensity = .28; S.fog.density = o.fog * .22; S.fog.color.set('#c4ceca'); }
    S.background = new THREE.Color(S.fog.color); }
  async loadStep(i, opts = {}) {
    const overlay = !!opts.overlay;
    const setP = (p) => { if (!overlay) return; try { const a = window.__atq; a && a.setProgress && a.setProgress(p); } catch (e) { /* ignore */ } };
    if (!this._keep) this.keepSet(); this.clearActors(); resetDialogueFace(this); const st = STORY[i]; if (this.step !== i) this._bossRetry = false; this.step = i; this.stuckT = 0; const tok = this.stepTok = (this.stepTok || 0) + 1; this.stepData = {}; const P = this.player; this.dead = false; this.dying = null; this.cut = null;
    const yn = async (p) => { setP(p); if (overlay) await yieldPaint(); return this.stepTok === tok; };
    this.maxHp = 100 + (perk(this.save, 2) ? 20 : 0) + (perk(this.save, 9) ? 20 : 0) + (this.settings.qteEasy ? 50 : 0); this.hp = this.maxHp;
    this.state = { roll: 0, atk: 0, atkHit: 0, combo: 0, comboT: 0, vy: 0, y: 0, crouch: false, run: false, aim: false, reload: 0, fireCd: 0, stun: 0 };
    P.root.visible = true; P.model.visible = true; for (const k in P.bones) P.bones[k].scale.set(1, 1, 1);
    const ck = (this._restoreCk && this.save && this.save.ck && this.save.ck.step === i) ? this.save.ck : null; this._restoreCk = false; const cp = ck ? [ck.x, ck.z, ck.yaw] : st.cp; P.root.position.set(cp[0], 0, cp[1]); P.root.rotation.y = cp[2] || 0; this.cam.yaw = (cp[2] || 0) + Math.PI; this.cam.pitch = -0.1;
    this.pack.visible = this.save.items.includes('backpack') || !!this.player.wantsPack; this.equip(this.save.cur || 'fists', true); try { this.refreshShopVisuals(); } catch (e) {}
    if (!(await yn(0.2))) return;
    this.survival = !!st.survival; const ch = chOf(i);
    // Chapter 1 and Survival start on core rigs. Waiting for the rest of the
    // character set (and compiling it) spiked memory at Survival load on phones.
    if (!this.survival && ch > 1 && !(this.Q && this.Q._phone)) await this.readyRigs({ wait: true, ms: 20000 });
    if (this.stepTok !== tok) return;
    try { if (this.world && this.world.ensureZone) this.world.ensureZone(ch); } catch (e) { /* ignore */ }
    try { this.unloadIdleZones(ch); } catch (e) { /* ignore */ }
    const zs = this.world.zones || {}; for (const k in zs) if (zs[k] && zs[k].isObject3D) zs[k].visible = +k === ch; if (ch > (this.save.ch || 1) && !st.survival) this.save.ch = ch;
    if (!st.survival) LOOT.forEach(l => { const lc = chOf(l.minStep || 0); if (!this.save.loot.includes(l.id) && (l.minStep || 0) <= i + 1 && (lc === ch || (ch <= 2 && lc <= 2))) this.addPickup(l); });
    this.world.frontDoor.rotation.y = i >= 3 ? -1.6 : 0; this.setDoor(i >= 3);
    this.setTruck(i);
    if (!(await yn(0.45))) return;
    this.slowMul = 1; this.setLight(st.light || null); try { levelLook(this, st); this.audio && this.audio.bedsFor && this.audio.bedsFor({ indoor: !!st.light, mood: st.mood, rain: !!st.rain, survival: !!st.survival }); } catch (e) { /* look + ambience only */ } st.enter(this); this.objective(st.obj, st.hint);
    try { this.audio.beginSession && this.audio.beginSession('story'); } catch (e) { /* ignore */ }
    this.audio.setMood(st.mood || 'night'); this.audio.rain && this.audio.rain(st.rain !== false && st.mood !== 'day'); this.audio.beat(st.beat || 0);
    partnerEnter(this); this.checkpoint(); this.grace = 1.5;
    if (!(await yn(0.72))) return;
    try { if (this.audio) this.audio._sfxHold = true; } catch (e) { /* ignore */ }
    initAllTextures(this.renderer, this.scene);
    if (!this._warm) {
      this._warm = 1;
      const phone = !!(this.Q && this.Q._phone);
      const keys = (this.survival || phone) ? ['zombie2', 'zombie_male'] : RIG_CORE;
      await this.prewarm(keys, (p) => setP(p), { light: !!(this.survival || phone) });
    }
    else if (!this.survival && ch > 1 && !(this.Q && this.Q._phone) && !this._warmRest) { this._warmRest = 1; await this.prewarm(RIG_REST, (p) => setP(p)); }
    else await yieldPaint();
    try { if (this.audio) { this.audio._sfxHold = false; this.audio._pumpSfx && this.audio._pumpSfx(); } } catch (e) { /* ignore */ }
    if (this.stepTok !== tok) return;
    // Warm the real start view (and post-process) now so hideLoading is not stuck at 100% waiting on the first game-loop frame.
    setP(0.96);
    try { this.render(0); } catch (e) { /* first draw can throw if a mesh is mid-load */ }
    await yieldPaint();
    if (this.stepTok !== tok) return;
    try { this.render(0); } catch (e) { /* ignore */ }
    setP(1);
    this.last = performance.now(); }

  // v1.6.3 failsafes: unstick player/targets, respawn a missing boss, offer an objective skip after 3 min stuck
  inCol(x, z, r = .3) { return this.world.colliders.some(c => !c.skip && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r); }
  freeNear(x, z) { if (!this.inCol(x, z)) return [x, z]; for (let d = 1; d < 30; d += 1) for (let a = 0; a < 16; a++) { const nx = x + Math.cos(a / 16 * 6.283) * d, nz = z + Math.sin(a / 16 * 6.283) * d; if (!this.inCol(nx, nz)) return [nx, nz]; } return [x, z]; }
  failsafe(dt) { if (this.cut || this.dlgCur) return; this.stuckT = (this.stuckT || 0) + dt; this.fsT = (this.fsT || 0) + dt; if (this.fsT < 2) return; this.fsT = 0; this.alive().forEach(z => { const q = z.root.position; if (this.inCol(q.x, q.z, 0)) { const f = this.freeNear(q.x, q.z); q.x = f[0]; q.z = f[1]; } });
    const P = this.player.root.position; if (!this.isDriving() && this.inCol(P.x, P.z, 0)) { const [x, z] = this.freeNear(P.x, P.z); P.x = x; P.z = z; }
    const w = this.wpTarget; if (w && this.inCol(w[0], w[2], 0)) { const [x, z] = this.freeNear(w[0], w[2]); this.wpTarget = [x, w[1], z]; }
    const st = STORY[this.step]; if (/^(Kill|Defeat)/.test(st.obj || '') && !this.boss && !this.stepData.won && this.stuckT > 6 && !this._bossRetry) { this._bossRetry = true; this.loadStep(this.step); return; }
    const sk = document.getElementById('skipObj'); if (sk) sk.classList.toggle('hidden', !(this.stuckT > 180)); }
  skipObjective() { const D = this.stepData, P = this.player.root.position; this.stuckT = 120; this.toast && this.toast('Objective skipped');
    const sp = this.pickups.find(p => p.l.story); if (sp) { P.x = sp.mesh.position.x; P.z = sp.mesh.position.z; this.takePickup(sp); return; }
    const u = D.uses && D.uses.find(x => !/lever|trap|chicken|squeeze/i.test(x.label || '')); if (u) { P.x = u.x; P.z = u.z + .5; u.fn(this); return; } // v1.9.73: optional trap levers / gags are not the objective
    if (D.trig && D.tankerHP > 0 && !D.tankerBoom) { D.tankerBoom = true; return; }
    const T = this.truck; if (D.canDrive && T && !T.driving && !D.drove) { D.drove = true; this.enterTruck(); return; }
    if (T && T.driving && this.wpTarget) { T.g.position.x = this.wpTarget[0]; T.g.position.z = this.wpTarget[2]; return; }
    if (this.boss && !this.boss.dead) { this.damageZ(this.boss, 1e7, P.clone().normalize(), {}); return; }
    const A = this.alive(); if (A.length) { A.forEach(z => this.damageZ(z, 1e7, z.root.position.clone().normalize(), {})); return; }
    if (this.wpTarget) { P.x = this.wpTarget[0]; P.z = this.wpTarget[2]; return; }
    if (this.step < STORY.length - 1 && !STORY[this.step].survival && !STORY[this.step + 1].survival) this.loadStep(this.step + 1); }
  restartCheckpoint() { this.stepTok = (this.stepTok || 0) + 1; this._restoreCk = false; this.paused = false; this.last = performance.now(); Promise.resolve(this.loadStep(this.step)).catch((e) => { console.error(e); this.clearActors(); this.cut = null; this.dying = null; this.dead = false; const cp = STORY[this.step].cp; this.player.root.position.set(cp[0], 0, cp[1]); }); }
  checkpoint() {
    if (this.holdSave) return;
    if (!this.survival) {
      if (this.replay) { this.save.rp = { ch: this.replay.ch, step: this.step }; }
      else {
        this.save.step = this.step;
        this.save.played = true;
        const P = this.player && this.player.root;
        if (P) this.save.ck = { step: this.step, x: +P.position.x.toFixed(3), z: +P.position.z.toFixed(3), yaw: P.rotation.y, at: Date.now() };
      }
    }
    writeSave(this.LS, this.save);
    if (this.run) saveRun(this.LS, this.run);
  }
  setDoor(open) { const w = this.world; w.doorCol.x0 = open ? 999 : 11.9; w.doorCol.x1 = open ? 999 : 12.1; w.doorBoards.forEach(b => b.visible = !open); w.frontDoor.rotation.y = open ? -1.6 : 0; }
  setTruck(i) { if (!this.truck) { const g = this.world.car(22, -64, 0, '#7a2218', { truck: true, lights: true }); this.truck = { g, v: 0, head: 0, driving: false }; this.truck.col = g.userData.col; }
    const T = this.truck; T.g.position.set(22, 0, -64); T.head = 0; T.v = 0; T.g.rotation.y = 0; T.driving = false; this.updateTruckCol(); if (i >= 7) { T.g.position.set(1.5, 0, -95); T.g.rotation.y = 0.5; this.updateTruckCol(); } }
  updateTruckCol() { const T = this.truck, p = T.g.position, c = T.col; c.x0 = p.x - 1.4; c.x1 = p.x + 1.4; c.z0 = p.z - 1.6; c.z1 = p.z + 1.6; c.skip = T.driving; }

  // ---------- inventory / weapons ----------
  ensureHeldWeapon() {
    if (this.medHeld) { keepMedInHand(this); return; } // AQG-142: med kit in hand
    const id = (this.save && this.save.cur) || 'fists';
    const m = this.weaponMeshes && this.weaponMeshes[id];
    if (!this.hand) return;
    this.hand.visible = true;
    if (m && m.parent !== this.hand) { this.hand.clear(); this.hand.add(m); mountHeld(this.player, this.hand, id); }
    if (m) m.visible = true;
    const P = this.player; if (!P || !P.bone) return;
    for (const n of ['DEF-hand.R', 'DEF-handR', 'DEF-forearm.R', 'DEF-forearmR']) {
      const b = P.bone(n); if (b && b.scale && (b.scale.x < 0.5 || b.scale.y < 0.5 || b.scale.z < 0.5)) b.scale.set(1, 1, 1);
    }
  }
  equip(id, silent) { if (id === 'medkit') return holdMed(this, true, silent); this.medHeld = false; /* AQG-142 */ if (!this.save.owned.includes(id)) id = 'fists'; this.save.cur = id; const w = WEAPONS[id] || { name: id, type: 'melee' };
    this.hand.clear(); const m = this.weaponMeshes[id] || (id !== 'fists' && buildWeapon(id)); if (m) { this.hand.add(m); if (!this.weaponMeshes[id]) this.weaponMeshes[id] = m; }
    if (m && w.type === 'gun') applySuppressor(m, wbSil(this.save, id)); // AQG-114: small suppressor on the barrel when the Weapon Workbench fitted one
    mountHeld(this.player, this.hand, id);
    { const vmm = m ? m.clone(true) : null; setViewWeapon(this.vm, vmm, id); this.vmMesh = this.vm.userData.vmMesh; }
    if (w.type === 'gun' && this.save.mags[id] == null) this.save.mags[id] = stat(this.save, id).mag;
    this.ws = stat(this.save, id); if (!silent) { this.toast(w.name, 1.1, 'wep'); this.audio.click(); } this.state && (this.state.reload = 0); this.rldSync && this.rldSync(); if (this.audio && this.audio.flame && !(w && w.flame)) this.audio.flame(false); try { syncWeaponBar(); } catch (e) { /* ignore */ } }
  swap(dir = 1) { const o = WEAPON_ORDER.filter(k => this.save.owned.includes(k)); const i = o.indexOf(this.save.cur); this.equip(o[(i + dir + o.length) % o.length]); this.audio.play('cloth', { vol: .35, flat: true }); this.audio.play('reload_in', { vol: .4, delay: .18, rate: 1.2, flat: true }); }
  give(id) { if (!this.save.owned.includes(id)) this.save.owned.push(id); this.equip(id); }
  refreshShopVisuals() {
    try {
      if (!this._survWorn) applyStoryShopLook(this.player, { outfitId: currentStoreOutfitId(), armorId: this.save && this.save.armor });
      else {
        attachArmorVisual(this.player, this.save && this.save.armor);
        if (this.player && this.player.avatar && this.player.look) {
          withShopBag(this.player.look, this.save);
          import('../mp/bagWear.js').then(({ applyBackBag }) => applyBackBag(this.player.avatar, this.player.look, this.save)).catch(() => {});
          if (this.player.look.acc && this.player.look.acc.bag && this.player.look.acc.bag.id) this.pack.visible = false;
        }
      }
    } catch (e) { /* visual only */ }
    try { syncWeaponBar(true); } catch (e) { /* bar */ }
  }
  addXP(n, why) { const s = this.save; s.xp += n; let up = false; while (s.xp >= xpFor(s.level)) { s.xp -= xpFor(s.level); s.level++; up = true; }
    if (up) { const pk = PERKS[s.level]; this.toast(`LEVEL ${s.level}!` + (pk ? ` Perk: ${pk.name} — ${pk.desc}` : ''), 3); this.audio.pickup(); if (perk(s, 2) || perk(s, 9)) { this.maxHp = 100 + (perk(s, 2) ? 20 : 0) + (perk(s, 9) ? 20 : 0) + (this.settings.qteEasy ? 50 : 0); } this.hp = this.maxHp; } }
  addCash(n) { n = Math.round(n * (perk(this.save, 4) ? 1.3 : 1)); this.save.cash += n; this.floatText('+$' + n, '#9be37a'); }

  // ---------- pickups ----------
  // v1.9.140: Survival mid-run checkpoint so a phone kill can resume the current wave.
  saveSurvCk() {
    if (!this.survival) return;
    const D = this.stepData || {}, s = this.save || {};
    const ck = { v: 1, wave: D.wave | 0, cash: s.cash | 0, kills: s.kills | 0, cur: s.cur || 'fists', owned: Array.isArray(s.owned) ? s.owned.slice() : ['fists'], ammo: Object.assign({}, s.ammo || {}), mags: Object.assign({}, s.mags || {}), items: Array.isArray(s.items) ? s.items.slice() : [], grenades: s.grenades | 0, meds: s.meds | 0, t: Date.now() };
    if (ck.wave < 1) return;
    try { this.LS.setItem('atq3.survCk', JSON.stringify(ck)); } catch (e) { /* ignore */ }
    try { import('../mp/cloud.js').then(m => m.flushCloudSave && m.flushCloudSave()).catch(() => {}); } catch (e) { /* ignore */ }
  }
  applySurvCk(ck) {
    if (!ck || !this.save) return;
    const s = this.save;
    if (ck.cash != null) s.cash = ck.cash | 0;
    if (ck.kills != null) s.kills = ck.kills | 0;
    if (ck.cur) s.cur = ck.cur;
    if (Array.isArray(ck.owned) && ck.owned.length) s.owned = ck.owned.slice();
    if (ck.ammo && typeof ck.ammo === 'object') s.ammo = Object.assign({}, ck.ammo);
    if (ck.mags && typeof ck.mags === 'object') s.mags = Object.assign({}, ck.mags);
    if (Array.isArray(ck.items)) s.items = ck.items.slice();
    if (ck.grenades != null) s.grenades = ck.grenades | 0;
    if (ck.meds != null) s.meds = ck.meds | 0;
    try { this.equip(s.cur || 'fists', true); } catch (e) { /* ignore */ }
    try { writeSave(this.LS, s); } catch (e) { /* ignore */ }
  }
  clearSurvCk() { try { this.LS.removeItem('atq3.survCk'); } catch (e) { /* ignore */ } }
  addPickup(l) { const g = new THREE.Group(); let m;
    const glow = new THREE.MeshBasicMaterial({ color: l.kind === 'page' ? '#e8e0a0' : l.kind === 'hp' ? '#ff5050' : l.drop ? '#ffd040' : '#7fd49a', transparent: true, opacity: .35, depthWrite: false });
    if (l.mk) m = l.mk();
    else if (['cash', 'ammo', 'hp', 'med', 'grenade'].includes(l.kind) && (m = buildPickup(l.kind, l.drop))) { /* v2.0 realistic pickup models */ }
    else if (l.kind === 'cash') m = new THREE.Mesh(new THREE.BoxGeometry(.25, .06, .14), new THREE.MeshStandardMaterial({ color: '#5a8a4a', emissive: '#203a10' }));
    else if (l.kind === 'ammo' && l.drop) m = (this._amM || (this._amM = new THREE.Mesh(new THREE.BoxGeometry(.3, .18, .2), new THREE.MeshStandardMaterial({ color: '#c9a227', emissive: '#3a2a00', metalness: .4 })))).clone();
    else if (l.kind === 'ammo') m = new THREE.Mesh(new THREE.BoxGeometry(.3, .18, .2), new THREE.MeshStandardMaterial({ color: '#4a5a2a', metalness: .4 }));
    else if (l.kind === 'hp') m = this._hpM || (this._hpM = new THREE.Mesh(new THREE.BoxGeometry(.28, .2, .2), new THREE.MeshStandardMaterial({ color: '#e33', emissive: '#600' }))), m = m.clone();
    else if (l.kind === 'med') m = new THREE.Mesh(new THREE.BoxGeometry(.3, .2, .2), new THREE.MeshStandardMaterial({ color: '#ddd', emissive: '#400' }));
    else if (l.kind === 'grenade') m = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .2, 8), new THREE.MeshStandardMaterial({ color: '#555', metalness: .6 }));
    else if (l.kind === 'page') m = new THREE.Mesh(new THREE.PlaneGeometry(.25, .33), new THREE.MeshStandardMaterial({ color: '#efe6c8', emissive: '#554a20', side: THREE.DoubleSide }));
    else if (l.kind === 'weapon') m = weaponMesh(l.item).clone();
    else if (l.kind === 'key') { m = keyModel(); m.scale.setScalar(2); }
    else if (l.kind === 'keycard') { m = cardModel(); m.scale.setScalar(2); }
    else if (l.kind === 'backpack') m = backpack();
    else m = new THREE.Mesh(new THREE.BoxGeometry(.3, .15, .25), new THREE.MeshStandardMaterial({ color: '#555' }));
    g.add(m); const ring = new THREE.Mesh(new THREE.RingGeometry(.25, .34, 24), glow); ring.rotation.x = -Math.PI / 2; ring.position.y = -l.pos[1] + 0.04; g.add(ring);
    g.position.set(l.pos[0], l.pos[1], l.pos[2]); this.scene.add(g); this.pickups.push({ l, mesh: g, m }); }
  // v1.9.6: kill drops — ~16% ammo for the equipped gun, ~10% health; walk over to collect, gone after 20s, max 8 on the ground
  dropLoot(z) { const r = Math.random(); if (r > .26) return; const n = this.pickups.filter(p => p.l.drop); if (n.length >= 8) this.killPickup(n[0]); const q = z.root.position; const pos = [q.x + rnd(-.4, .4), .3, q.z + rnd(-.4, .4)];
    if (r < .16) { const w = WEAPONS[this.save.cur]; const a = w.type === 'gun' && w.ammo ? w.ammo : 'light'; this.addPickup({ kind: 'ammo', item: a, n: a === 'shell' ? 6 : a === 'rifle' ? 20 : 12, pos, drop: 20 }); }
    else if (r < .195) this.addPickup({ kind: 'med', pos, drop: 25 }); /* AQG-142: ~3.5% of kills drop a whole med kit */
    else this.addPickup({ kind: 'hp', n: 25, pos, drop: 20 }); }
  killPickup(p) { try { if (p && p.mesh) { this.scene.remove(p.mesh); this.disposeTree(p.mesh); } } catch (e) { /* ignore */ } const i = this.pickups.indexOf(p); if (i >= 0) this.pickups.splice(i, 1); }
  takePickup(p) { const l = p.l, s = this.save; try { this.scene.remove(p.mesh); this.disposeTree(p.mesh); } catch (e) { /* ignore */ } this.pickups.splice(this.pickups.indexOf(p), 1); if (l.id && !l.story) s.loot.push(l.id); this.audio.pickup();
    if (l.kind === 'cash') this.addCash(l.n); else if (l.kind === 'ammo') { const an = Math.max(1, Math.round(l.n * diffOf(this).ammo)); s.ammo[l.item] = (s.ammo[l.item] || 0) + an; this.floatText(`+${an} ${l.item} ammo`, '#d8e8a0'); if (l.drop) this.toast(`+${an} ${l.item} ammo`, 1); }
    else if (l.kind === 'hp') { this.hp = Math.min(this.maxHp, this.hp + l.n); this.toast(`+${l.n} health`, 1); } else if (l.kind === 'med') { const mn = Math.max(1, l.n | 0); s.meds += mn; this.floatText('+' + mn + ' Med kit' + (mn > 1 ? 's' : ''), '#fff'); if (l.medDrop) this.toast('Med drop: +' + mn + ' med kits', 1.6); try { syncWeaponBar(true); } catch (e) { /* bar */ } } else if (l.kind === 'grenade') { s.grenades += l.n || 1; this.floatText('+Pipe grenade', '#fff'); }
    else if (l.kind === 'page') { s.pages.push(l.id); this.toast(`Comic page found (${s.pages.length}/${TOTAL_PAGES}): "${l.text}"`, 3); this.addXP(25); }
    else if (l.kind === 'weapon') { this.give(l.item); if (l.ammo) s.ammo[WEAPONS[l.item].ammo] = (s.ammo[WEAPONS[l.item].ammo] || 0) + l.ammo; }
    else if (l.kind === 'backpack') { s.items.push('backpack'); this.pack.visible = true; this.toast('Backpack on. More room for loot.'); }
    else if (l.kind === 'item') { s.items.push(l.item); this.toast(l.label || l.item); }
    else if (l.kind === 'key' || l.kind === 'keycard') { s.items.push(l.item || l.kind); this.toast(l.label || (l.kind === 'key' ? 'Got the key' : 'Got the keycard')); }
    l.onTake && l.onTake(this); writeSave(this.LS, s); }

  // ---------- NPCs & zombies ----------
  npc(key, look, x, z, rot = 0, anim = 'Idle_Loop', scale = 0.98) { const c = new Char(this.lib, LOOKS[look] || (look && look.hair ? look : (LOOKS[key] || randomLook((Math.random() * 1e6) | 0))), scale); c.key = key; c.lookKey = typeof look === 'string' ? look : ''; c.root.position.set(x, 0, z); if (c.wantsPack) { const bp = backpack(); c.attach('DEF-spine.003', bp); bp.position.set(0, 0.12, -0.2); bp.rotation.x = .1; } if (look === 'marcus') { if (!c.skin) { c.attach('DEF-hand.R', wrap(false)).scale.setScalar(.9); if ((this.step | 0) >= 12) c.attach('DEF-forearm.L', wrap(true)); } /* avatar Dad already has the wrist bandage in his texture */ if ((this.step | 0) < 12) { const wk = c.attach('DEF-hips', walkie()); wk.position.set(.17, .02, .02); } }
    if (look === 'nia') { const rb = makeRabbit(); if (c.skin) { c.attach('DEF-spine.003', rb); rb.position.set(0.1, 0.1, -0.02); } else { c.attach('DEF-spine.001', rb); rb.position.set(0, 0.06, 0.15); } c.biscuit = rb; const u0 = c.update; c.update = (dt) => { u0 && u0.call(c, dt); const t = (c.bt = (c.bt || 0) + dt); rb.head.rotation.y = Math.sin(t * .7) * .5; rb.head.rotation.x = Math.sin(t * 1.3) * .12; rb.position.y = 0.06 + Math.max(0, Math.sin(t * .9)) * .015; rb.ears.forEach((e, i) => e.rotation.x = -.2 + Math.sin(t * 9 + i) * Math.max(0, Math.sin(t * .5)) * .2); }; } c.root.rotation.y = rot; c.play(anim); this.scene.add(c.root); this.npcs[key] = c; c.key = key; return c; }
  groundAt(x, z) { const K = this.world && this.world.KH; if (K && x > K.x0 && x < K.x1 && z > K.z0 && z < K.z1) return .035; if (Math.abs(x) < 5.6) return .022; if (Math.abs(x) < 7.8) return .12; return 0; }
  skinMinY(c) { const sk = c.skin, W = this._seatW || (this._seatW = V3()); c.root.updateMatrixWorld(true);
    if (sk && sk.skeleton) { sk.skeleton.update(); const n = sk.geometry.attributes.position.count, st = Math.max(1, (n / 500) | 0); let m = 9; for (let i = 0; i < n; i += st) { sk.getVertexPosition(i, W); W.applyMatrix4(sk.matrixWorld); if (W.y < m) m = W.y; } return m; }
    let m = 9; for (const n of ['DEF-hips', 'DEF-head', 'DEF-foot.L', 'DEF-foot.R', 'DEF-hand.L', 'DEF-hand.R', 'DEF-spine.001', 'DEF-spine.002']) { const b = c.bone(n); if (!b) continue; b.getWorldPosition(W); if (W.y < m) m = W.y; } return m; }
  // lift a lying character so the lowest skinned vertex sits just on the terrain (Death01 is feet-pivoted, so a root roll buries the body)
  seatOnGround(c) { const gy = this.groundAt(c.root.position.x, c.root.position.z), ty = this.torsoMinY(c); if (ty < 8) { c.root.position.y += (gy + .03) - ty; c.root.updateMatrixWorld(true); } return gy; }
  torsoMinY(c) { const W = this._seatW || (this._seatW = V3()); let m = 9; for (const n of ['DEF-hips', 'DEF-spine', 'DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003', 'DEF-head']) { const b = c.bone(n); if (!b) continue; b.getWorldPosition(W); if (W.y < m) m = W.y; } return m; }
  // park a feeder kneeling beside the victim's torso (root = knees), facing the hips, close enough for hands/head to reach the body
  placeFeeder(z, v, i = 0, n = 1) { if (!z || !v || !v.root) return; const h = this._feedH || (this._feedH = V3()); v.root.updateMatrixWorld(true); v.worldOf('DEF-hips', h);
    const pp = this.player ? this.player.root.position : h, base = Math.atan2(pp.x - h.x, pp.z - h.z);
    const slots = n === 1 ? [Math.PI] : n === 2 ? [Math.PI * .68, -Math.PI * .68] : [Math.PI, Math.PI * .48, -Math.PI * .48];
    const a = base + (slots[((i % n) + n) % n] ?? i * 2.1), r = n === 1 ? .55 : .62, gy = this.groundAt(h.x, h.z);
    z.root.position.set(h.x + Math.sin(a) * r, gy, h.z + Math.cos(a) * r);
    z.root.rotation.y = Math.atan2(h.x - z.root.position.x, h.z - z.root.position.z); }
  // rotate a bone so an end joint settles onto a target height (works for raising a buried foot or lowering a raised arm)
  _settleEnd(n, bone, end, targetY, step = .25) { if (!bone || !end) return; const W = this._seatW || (this._seatW = V3());
    const yOf = () => { n.root.updateMatrixWorld(true); end.getWorldPosition(W); return W.y; };
    for (let i = 0; i < 7; i++) { const y0 = yOf(), err = y0 - targetY; if (Math.abs(err) < .025) return;
      const s = Math.sign(err) * Math.min(step, Math.abs(err) * 1.4); bone.rotateX(s);
      if (Math.abs(yOf() - targetY) < Math.abs(err)) continue; bone.rotateX(-2 * s);
      if (Math.abs(yOf() - targetY) < Math.abs(err)) continue; bone.rotateX(s); return; } }
  snapshotPose(c) { const pose = [], seen = new Set(); for (const k in c.bones) { const b = c.bones[k]; if (!b || seen.has(b)) continue; seen.add(b); pose.push({ b, q: b.quaternion.clone(), p: b.position.clone() }); } c._restPose = pose; }
  restorePose(c) { const pose = c._restPose; if (!pose) return; for (const s of pose) { s.b.quaternion.copy(s.q); s.b.position.copy(s.p); } }
  // put hands, feet and the head on the street after tipping a standing idle onto the back
  flattenLie(n) { const gy = this.groundAt(n.root.position.x, n.root.position.z), B = (k) => n.bone(k);
    ['L', 'R'].forEach((s) => { const foot = B('DEF-foot.' + s), hand = B('DEF-hand.' + s);
      this._settleEnd(n, B('DEF-foot.' + s), foot, gy + .04); this._settleEnd(n, B('DEF-shin.' + s), foot, gy + .04); this._settleEnd(n, B('DEF-thigh.' + s), foot, gy + .04);
      this._settleEnd(n, B('DEF-hand.' + s), hand, gy + .06); this._settleEnd(n, B('DEF-forearm.' + s), hand, gy + .06); this._settleEnd(n, B('DEF-upper_arm.' + s), hand, gy + .06); });
    const head = B('DEF-head'); this._settleEnd(n, B('DEF-neck'), head, gy + .07); this._settleEnd(n, head, head, gy + .07); }
  // one-shot rest: arms slightly out, legs almost straight, head eased back (call once, then snapshot — do not add every frame)
  poseVictimRest(n) { const B = (k) => n.bone(k);
    ['L', 'R'].forEach((k, i) => { const sg = i ? 1 : -1, ua = B('DEF-upper_arm.' + k), fa = B('DEF-forearm.' + k), th = B('DEF-thigh.' + k), sh = B('DEF-shin.' + k);
      if (ua) { ua.rotateZ(sg * .16); ua.rotateX(-.05); } if (fa) fa.rotateX(-.1);
      if (th) { th.rotateZ(sg * .05); th.rotateX(.03); } if (sh) sh.rotateX(.07); });
    const nk = B('DEF-neck'), head = B('DEF-head'); if (nk) nk.rotateX(-.08); if (head) { head.rotateX(-.05); head.rotateY(.05); } }
  twitchVictim(n, w) { if (!w) return; const B = (k) => n.bone(k), t = this.t + (n.id || 0), hd = B('DEF-head');
    if (hd) hd.rotateY(Math.sin(t * 1.2) * .02 * w);
    ['L', 'R'].forEach((k, i) => { const fa = B('DEF-forearm.' + k); if (fa) fa.rotateX(Math.sin(t * 1.5 + i) * .02 * w); }); }
  // tip a standing Idle onto the back around the hips (Death01's last frame arches this rig, so we don't use it)
  layOnBack(c) { if (!c || !c.root) return; c.pose = .25; c.roll = (c.roll != null && Math.abs(c.roll) < .1) ? c.roll : (Math.random() * .1 - .05);
    const pp = this.player ? this.player.root.position : c.root.position, base = Math.atan2(pp.x - c.root.position.x, pp.z - c.root.position.z);
    c.root.rotation.order = 'YXZ'; if (c._layYaw == null) c._layYaw = base + (Math.random() < .5 ? 1 : -1) * Math.PI / 2 + (Math.random() * .2 - .1);
    this.freezeClip(c, 'Idle_Loop', 0);
    c.root.updateMatrixWorld(true); const hip0 = V3(); c.worldOf('DEF-hips', hip0);
    c.root.rotation.y = c._layYaw; c.root.rotation.x = -Math.PI / 2; c.root.rotation.z = c.roll; c.root.updateMatrixWorld(true);
    const hip1 = V3(); c.worldOf('DEF-hips', hip1); c.root.position.x += hip0.x - hip1.x; c.root.position.z += hip0.z - hip1.z;
    this.poseVictimRest(c); this.flattenLie(c); this.seatOnGround(c); this.snapshotPose(c); c._seatLock = 1; }
  freezeClip(c, name, time) { const a = c.act && c.act(name); if (!a) return false; const d = a.getClip().duration, t = Math.min(Math.max(0, time == null ? d : time), d);
    for (const k in c.actions) { if (c.actions[k] !== a) { c.actions[k].stop(); c.actions[k].enabled = false; c.actions[k].setEffectiveWeight(0); } }
    a.reset(); a.play(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.stopFading && a.stopFading();
    a.paused = false; a.timeScale = 0; a.enabled = true; a.time = t; a.setEffectiveWeight(1);
    c.cur = a; c.curName = name; c.mixer.update(0); return true; }
  freezeDeath(c) { return this.freezeClip(c, 'Idle_Loop', 0); }
  holdVictimRoot(n) { if (n._layYaw == null) return; n.root.rotation.order = 'YXZ'; n.root.rotation.y = n._layYaw; n.root.rotation.x = -Math.PI / 2; n.root.rotation.z = n.roll || 0; }
  // keep the camera from sitting inside a feeder / victim / boss. Use a tight scale-based
  // capsule, not Box3.setFromObject (attachments like Biscuit, weapons and a 1.5× boss made a
  // huge AABB that shoved the camera backward with no max, and it never recovered).
  pushCamOutOfChars() { const cam = this.camera, P = this.player && this.player.root && this.player.root.position;
    const consider = (c) => { if (!c || !c.root || c === this.player || c.root.visible === false) return;
      const q = c.root.position, sc = c.scale || 1, rad = Math.min(1.05, 0.42 * sc + 0.32);
      if (cam.position.y < q.y - 0.15 || cam.position.y > q.y + 2.15 * sc + 0.2) return;
      const dx = cam.position.x - q.x, dz = cam.position.z - q.z, d = Math.hypot(dx, dz); if (d >= rad) return;
      const k = rad / (d || 1e-6); cam.position.x = q.x + dx * k; cam.position.z = q.z + dz * k; };
    for (const z of this.zombies) consider(z); for (const k in this.npcs) consider(this.npcs[k]);
    // v1.9.64: the follow-cam distance clamp is for normal play only; cutscene, death and driving cameras sit far from the player on purpose
    if (P && !this.cut && !this.dying && !(this.truck && this.truck.driving)) clampCamToPlayer(cam, P.x, P.y, P.z, this.state && this.state.crouch); }
  victim(x, z, look, eaters = 3) { const v = this.npc('v' + Math.random(), look, x, z, 0, 'Idle_Loop'); v.play('Idle_Loop', { force: true, speed: 0 }); this.freezeClip(v, 'Idle_Loop', 0); v.mat.userData.u.uBlood.value = this.settings.gore ? 1 : 0.2; v.bleed = true;
    // always lie on the back, broadside to the player, limbs relaxed and on the ground
    v.life = 1; v.isVictim = true; v.struggle = .35; v.jolt = 0; v.screamT = rnd(.5, 2);
    this.layOnBack(v);
    v.root.updateMatrixWorld(true); const hc = V3(); v.worldOf('DEF-hips', hc); if (Math.hypot(hc.x - x, hc.z - z) < 2.5) { x = hc.x; z = hc.z; }
    const gy = this.groundAt(x, z);
    v.pool = this.settings.gore ? makePool(this, x, z, .7, 2.6) : null; if (v.pool) v.pool.position.y = gy + .025;
    const d0 = this.decal(x, z, 1.15); if (d0) d0.position.y = gy + .018; const d1 = this.decal(x + rnd(-.35, .35), z + rnd(-.35, .35), .7); if (d1) d1.position.y = gy + .02;
    if (this.settings.gore) { const back = Math.abs(v.roll) > 3; addWound(v, { kind: 'torn', part: back ? 'chest' : 'belly', nz: back ? -1 : 1, size: .1, run: .3 }); addWound(v, { kind: 'bite', part: eaters > 1 ? 'thighL' : 'uarmR', nz: back ? -1 : 1, nx: .3, size: .06 }); }
    for (let i = 0; i < eaters; i++) { const zz = this.spawnZ(x, z, { eat: v }); zz.eatOff = i; this.placeFeeder(zz, v, i, eaters); if (this.settings.gore) { bloodyMouth(zz, 1.2 + i * .3); setHandBlood(zz, .6); } }
    return v; }
  spawnZ(x, z, o = {}) { const zl = Object.assign((o.raider ? raiderLook : randomLook)((ZSEED++ * 7919 + (Math.random() * 1e5 | 0)) | 0, !o.raider), o.raider ? { grime: .6, blood: .1 } : { grime: 1, blood: this.settings.gore ? rnd(.5, 1) : 0.15 }); if (o.rig !== undefined) zl.rig = o.rig; if (o.fem != null) zl.fem = !!o.fem; if (o.boss) { const femBoss = o.fem || o.rig === 'zombie_office'; if (femBoss) { zl.fem = true; zl.beard = 'none'; } else { zl.fem = false; zl.hair = 'bald'; zl.beard = 'full'; } zl.build = 1.3; }
    const kind = o.raider ? 'walker' : resolveKind(o, this.stepData || {}); if (!o.raider && !o.boss) applyKindLook(zl, kind);
    const wave = o.wave ?? ((this.stepData && this.stepData.wave) || 0); const ks = o.raider ? { scale: o.scale || rnd(.9, 1.1), hp: o.hp || 90, maxHp: o.hp || 90, speed: 2.6, runner: false, tank: false, spitter: false, armor: null, kind: 'walker' } : kindStats(kind, o, wave, zl);
    const sc = ks.scale; const c = new Char(this.lib, zl, sc); c.id = Math.random() * 10; c.root.position.set(x, 0, z); c.root.rotation.y = rnd(0, 6); this.scene.add(c.root);
    const runner = !!ks.runner;
    Object.assign(c, { z: true, kind: ks.kind, hp: ks.hp, maxHp: ks.maxHp, runner, tank: !!ks.tank, spitter: !!ks.spitter, speed: ks.speed, armor: ks.armor, st: o.eat ? 'eat' : (o.idle ? 'idle' : 'chase'), eat: o.eat, cd: rnd(0, 1), stun: 0, dead: false, boss: !!o.boss, aggro: o.aggro ?? 30, vel: V3() });
    if (o.det) c.det = o.det; if (o.hear) c.hear = 1; // v1.9.17 sleepers: custom wake radius (crouching = 40%) + wake on gunfire
    if (!o.raider && !o.boss) dressKind(c, kind);
    if (o.eat || o.still) c.play('Idle_Loop'); else c.play(runner ? 'Jog_Fwd_Loop' : (c.tank ? 'Walk_Loop' : 'Walk_Loop'), { speed: runner ? 1.2 : (c.tank ? .48 : 0.62) });
    if (c.act('Walk_Loop')) c.act('Walk_Loop').time = rnd(0, 1);
    if (!o.raider) c.zvo = zVoiceAssign(zl, { boss: !!o.boss, fem: zl.fem, kind });
    if (o.raider) { c.raider = true; c.hp = c.maxHp = o.hp || 90; c.speed = 2.6; c.cd = rnd(1, 2.5); const h = new THREE.Group(); h.add(weaponMesh(o.gun || 'rifle')); mountHeld(c, h, o.gun || 'rifle'); c.gunM = h; c.gunId = o.gun || 'rifle'; c.play('Pistol_Aim_Neutral'); if (c.mat && c.mat.userData.u && c.mat.userData.u.uShirt) if (o.shirt && c.mat.userData.u.uJacket) { c.mat.userData.u.uJacket.value.set(o.shirt); c.mat.userData.u.uShirt.value.set(o.shirt); } }
    // Pose immediately so a zombie that pops into view (e.g. during a melee-kill hitch / hitstop) is never left in bind T-pose.
    try { c.mixer.update(0); } catch (e) { /* first pose */ }
    { const dm = diffOf(this).hp; if (dm !== 1 && c.hp > 0) { c.hp = Math.max(1, Math.round(c.hp * dm)); c.maxHp = Math.max(1, Math.round((c.maxHp || c.hp) * dm)); } } // v1.9.85 difficulty
    if (this.Q && (this.Q._ios || this.Q._phone)) { try { c.root.traverse(o => { if (o.isMesh || o.isSkinnedMesh) o.castShadow = false; }); } catch (e) { /* ignore */ } }
    try { if (!o.raider && !o.boss && !(this.Q && this.Q._noMeshy)) { const mt = pickMeshy((zl && zl.seed) || 0, c.kind, o); if (mt) applyMeshy(c, mt, this.zombies); } } catch (e) { /* meshy variant */ } // Meshy Runner / Tank / Crawler variants
    this.zombies.push(c); return c; }
  horde(n, pts, o = {}) { for (let i = 0; i < n; i++) { const p = pts[i % pts.length]; this.spawnZ(p[0] + rnd(-3, 3), p[1] + rnd(-3, 3), o); } }
  alive() { return this.zombies.filter(z => !z.dead); }

  // ---------- UI helpers ----------
  objective(t, h) { this._obj = [t, h]; if (h && padMode()) h = padHint(h); else if (h && (matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window)) h = touchHint(h); const ob = $('#obj'); if (!ob) return; if (!$('#objt')) ob.innerHTML = '<b>Objective</b><span id="objt"></span><small id="objh"></small>'; /* v1.9.72: self-heal if another mode rewrote the box */ $('#objt').textContent = t || ''; $('#objh').textContent = this.settings.hints ? (h || '') : ''; ob.style.display = t ? '' : 'none'; }
  // v1.9.4 raider AI: pick a firing spot (prefer cover), walk there (anim matches motion), then HOLD and shoot from the gun with flash + tracer
  rTarget(z, zp) { const pp = this.isDriving() ? this.truck.g.position : this.player.root.position; let t = null, td = Math.hypot(pp.x - zp.x, pp.z - zp.z);
    for (const o of this.zombies) { if (o.dead || o.raider || o === z || o.st === 'eat' || o.st === 'idle') continue; const d = Math.hypot(o.root.position.x - zp.x, o.root.position.z - zp.z); if (d < 12 && d < td * .8) { td = d; t = o; } }
    return { z: t, p: t ? t.root.position : pp, d: td }; }
  rSpot(z, zp, tp) { let best = null, bs = -1e9; for (let k = 0; k < 10; k++) { const a = Math.random() * 6.283, r = rnd(2, 7); const x = zp.x + Math.cos(a) * r, q = zp.z + Math.sin(a) * r; if (this.inCol(x, q, .45)) continue;
      const dd = Math.hypot(tp.x - x, tp.z - q); let sc = -Math.abs(dd - 10) - r * .2; if (this.inCol(x, q, 1.3)) sc += 3; if (dd < 5) sc -= 8; if (sc > bs) { bs = sc; best = [x, q]; } } return best || [zp.x, zp.z]; }
  rFx() { if (this._rfx) return this._rfx; const fl = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
    const trs = []; for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(.035, .035, 1), new THREE.MeshBasicMaterial({ color: '#ffe0a0', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false })); t.visible = false; this.scene.add(t); trs.push({ m: t, t: 0 }); }
    const fls = []; for (let i = 0; i < 6; i++) { const m = fl.clone(); m.visible = false; this.scene.add(m); fls.push({ m, t: 0 }); } return (this._rfx = { trs, fls, i: 0 }); }
  rShotFx(from, to) { const F = this.rFx(); if (!F.trs[0].m.parent) { this._rfx = null; return this.rShotFx(from, to); } const k = F.i = (F.i + 1) % 6; const tr = F.trs[k], fl = F.fls[k]; const L = from.distanceTo(to);
    tr.m.position.copy(from).lerp(to, .5); tr.m.scale.set(1, 1, Math.max(.1, L)); tr.m.lookAt(to); tr.m.visible = true; tr.t = .09; fl.m.position.copy(from); fl.m.scale.setScalar(rnd(.9, 1.5)); fl.m.visible = true; fl.t = .06; }
  rFxTick(dt) { const F = this._rfx; if (!F) return; for (const a of F.trs) if (a.t > 0 && (a.t -= dt) <= 0) a.m.visible = false; for (const a of F.fls) if (a.t > 0 && (a.t -= dt) <= 0) a.m.visible = false; }
  raiderAI(z, d, toP, dt, zp) { if (d > Math.max(z.aggro, 28) && !this.stepData.hordeAll) { z.play('Idle_Loop'); return; }
    const T = (z.tgT = (z.tgT || 0) - dt) <= 0 ? (z.tgT = .5, z.tg = this.rTarget(z, zp)) : (z.tg || (z.tg = this.rTarget(z, zp))); const tp = T.z && !T.z.dead ? T.z.root.position : (T.z ? (z.tgT = 0, this.player.root.position) : T.p); const dx = tp.x - zp.x, dz = tp.z - zp.z, td = Math.hypot(dx, dz) || .01;
    z.rs = z.rs || 'hold'; z.rt = (z.rt ?? rnd(.5, 1.5)) - dt;
    if (z.rs === 'move') { const ex = z.goal[0] - zp.x, ez = z.goal[1] - zp.z, ed = Math.hypot(ex, ez); const sp = z.speed * (td < 6 ? 1.15 : 1);
      if (ed < .35 || z.rt <= 0) { z.rs = 'hold'; z.rt = rnd(3, 6); z.aimT = rnd(.5, .8); }
      else { const st = Math.min(ed, sp * dt); const hw = this.moveCollide(zp, ex / ed * st, ez / ed * st, .3); if (hw) z.rt = Math.min(z.rt, .2); z.root.rotation.y = angLerp(z.root.rotation.y, Math.atan2(ex, ez), Math.min(1, dt * 8)); z.play('Jog_Fwd_Loop', { speed: sp / 3.4 }); } }
    if (z.rs === 'hold') { z.root.rotation.y = angLerp(z.root.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 6)); z.play('Pistol_Aim_Neutral');
      if (z.rt <= 0 || (td > 26 && !T.z) || (td < 4 && z.rt < 2)) { z.goal = this.rSpot(z, zp, tp); z.rs = 'move'; z.rt = 4; return; }
      z.aimT = (z.aimT ?? .7) - dt; z.cd -= dt; const face = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - z.root.rotation.y), Math.cos(Math.atan2(dx, dz) - z.root.rotation.y))) < .35;
      if (z.aimT <= 0 && z.cd <= 0 && face && td < 30 && !this.cut && !this.dlgCur) { const burst = z.gunId === 'smg' ? 3 : 1; z.cd = (z.gunId === 'smg' ? .12 : z.gunId === 'shotgun' ? 1.5 : 1.0) * rnd(.9, 1.3); z.burst = ((z.burst || 0) + 1) % burst; if (z.burst === 0) z.cd += rnd(.8, 1.6);
        const mz = V3(); const mm = z.gunM && z.gunM.getObjectByName('muzzle'); if (mm) mm.getWorldPosition(mz); else { z.worldOf('DEF-hand.R', mz); }
        if (this.audio.at) this.audio.at(zp); this.audio.shot(z.gunId === 'pistol' ? 'pistol' : z.gunId === 'shotgun' ? 'shotgun' : 'rifle'); this.rShots = (this.rShots || 0) + 1;
        const aim = V3(tp.x, (T.z ? 1.2 : 1.25) * (T.z ? T.z.scale : 1), tp.z); let hit;
        if (T.z) { hit = Math.random() < (td < 8 ? .75 : .5); if (hit) this.damageZ(T.z, z.gunId === 'shotgun' ? 35 : 20, V3(dx / td, 0, dz / td), { ai: true }); }
        else { const P = this.player, mv = this.state.run ? .6 : 1; hit = !this.isDriving() && this.state.roll <= 0 && Math.random() < (td < 8 ? .42 : td < 16 ? .28 : .14) * mv * (this.state.crouch ? .55 : 1); if (hit) this.hurt(this.settings.qteEasy ? 4 : 7, zp); }
        if (!hit) aim.add(V3(rnd(-.9, .9), rnd(-.5, .6), rnd(-.9, .9))); this.rShotFx(mz, aim); } } }
  openGate(o) { const c = this.world.ch2; if (!c) return; c.gateCol.skip = o; c.gateMesh.position.x = o ? 5.8 : 0; }
  ch2Reset(g, i) { this.openGate(i >= 11); if ((this.save.ch || 1) < 2) this.save.ch = 2; }
  fadeStep(i) { const f = $('#fade'), st = STORY[i] || {}; let lab = document.getElementById('fadeT'); if (!lab) { lab = document.createElement('div'); lab.id = 'fadeT'; lab.style.cssText = 'position:fixed;left:0;right:0;top:44%;text-align:center;color:#fff;font:800 20px system-ui;letter-spacing:.5px;z-index:21;pointer-events:none;opacity:0;transition:opacity .4s;text-shadow:0 2px 4px #000;padding:0 20px'; document.body.appendChild(lab); }
    lab.textContent = st.obj || ''; f.style.transition = 'opacity .45s'; f.style.opacity = '1'; lab.style.opacity = st.obj ? '1' : '0'; this.fading = true; const tok = this.stepTok;
    setTimeout(() => { if (this.stepTok === tok) this.loadStep(i); setTimeout(() => { f.style.opacity = '0'; lab.style.opacity = '0'; this.fading = false; }, 900); }, 520); }
  toast(t, s = 1.8, kind) { const e = $('#toast'); e.textContent = t; e.classList.toggle('wep', kind === 'wep'); e.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => { e.classList.remove('on'); e.classList.remove('wep'); }, s * 1000); }
  floatText(t, c = '#fff') { const e = document.createElement('div'); e.textContent = t; e.style.cssText = `position:absolute;left:50%;top:58%;transform:translateX(-50%);color:${c};font:800 15px system-ui;text-shadow:0 1px 3px #000;z-index:6;pointer-events:none;transition:all 1.2s ease-out`; $('#stage').appendChild(e); requestAnimationFrame(() => { e.style.top = '50%'; e.style.opacity = '0'; }); setTimeout(() => e.remove(), 1300); }
  say(lines, cb) { this.dlgQ = (this.dlgQ || []).concat(lines.map(l => ({ who: l[0], text: l[1] }))); if (cb) this.dlgQ.push({ cb }); if (!this.dlgCur) this.nextLine(); }
  nextLine() { const d = $('#dlg'); const it = this.dlgQ.shift(); if (!it) { this.dlgCur = null; endDialogueFace(this); this.grace = Math.max(this.grace || 0, 1.5); this.last = performance.now(); d.classList.remove('on'); this.audio.stopVoice && this.audio.stopVoice(); return; } if (it.cb) { it.cb(this); this.nextLine(); return; }
    if (it.raw == null) { it.raw = it.text; const L = langLine(it.raw, this.settings.lang || 'on'); it.text = L.sub; it.vtext = L.voice; it.bleeps = L.bleeps; }
    this.dlgCur = it; const names = { ...SPEAKER_NAMES, vance: 'Dr. Vance', keem: 'Keem', marcus: 'Dad', nia: 'Nia', walt: 'Mr. Walt', ruth: 'Ruth', dube: 'Mr. Dube', radio: 'Radio', note: 'Dad\'s note', gus: 'Big Gus', sgt: 'Sgt. Okafor (radio)', brick: 'Coach Brickman', ronnie: 'Big Rig Ronnie', deacon: 'Deacon', captain: 'The Captain (radio)', reyes: 'Dr. Reyes', tuck: 'Tuck', santa: 'Mall Santa', king: 'The Toll King' };
    $('#who').textContent = names[it.who] || it.who; $('#line').textContent = it.text;
    // Cutscenes (player can't move) always show the box. During play, hide it unless Settings -> Subtitles during play is on.
    const locked = !!this.cut; const showBox = locked || !!this.settings.playSubs;
    d.classList.toggle('on', !!showBox);
    const cur = it; const beat = !/[A-Za-z0-9]/.test(it.vtext || it.text || '');
    this.audio.voice && this.audio.voice(it.who, it.vtext, it.bleeps).then(dd => {
      if (this.dlgCur !== cur) return;
      if (dd) cur.dur = Math.max(cur.dur || 0, dd + .5);
      else if (!showBox && !beat) d.classList.add('on'); // missing/failed voice: show text so the line isn't lost
    });
    it.t = 0; it.dur = (1.6 + it.text.length * 0.045) / (this.settings.text || 1); onDialogueLine(this, it); }
  skipLine() { if (this.dlgCur) this.nextLine(); }

  // ---------- FX ----------
  initFX() { const s = this.scene; const N = 900;
    this.pGeo = new THREE.SphereGeometry(1, 5, 4); this.pMat = new THREE.MeshStandardMaterial({ color: '#5a0505', roughness: .25, metalness: 0 });
    this.parts = new THREE.InstancedMesh(this.pGeo, this.pMat, N); this.parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.parts.frustumCulled = false; s.add(this.parts);
    this.pd = []; for (let i = 0; i < N; i++) this.pd.push({ p: V3(0, -99, 0), v: V3(), life: 0, s: 0 }); this.pI = 0;
    const bt = bloodTex(); this.decals = []; this.pools = []; this.decalN = 0; const dm = new THREE.MeshStandardMaterial({ map: bt, transparent: true, depthWrite: false, roughness: .15, polygonOffset: true, polygonOffsetFactor: -2 });
    const dGeo = this._decalGeo || (this._decalGeo = new THREE.PlaneGeometry(1, 1)); const dN = (this.Q && this.Q._phone) ? 64 : 180;
    for (let i = 0; i < dN; i++) { const d = new THREE.Mesh(dGeo, dm); d.rotation.x = -Math.PI / 2; d.visible = false; d.renderOrder = 1; s.add(d); this.decals.push(d); }
    const fm = new THREE.SpriteMaterial({ color: '#ffd27a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, 'rgba(255,200,90,.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() });
    this.muzzle = new THREE.Sprite(fm); this.muzzle.scale.setScalar(.5); this.muzzle.visible = false; s.add(this.muzzle); this.mLight = new THREE.PointLight('#ffc070', 0, 7, 2); this.mLight.castShadow = false; s.add(this.mLight); this._boomL = new THREE.PointLight('#ff9040', 0, 60, 2); s.add(this._boomL); this._ballGeo = new THREE.SphereGeometry(1, 12, 8);
    this.tracer = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(), V3()]), new THREE.LineBasicMaterial({ color: '#ffe0a0', transparent: true, opacity: .8 })); this.tracer.frustumCulled = false; this.tracer.visible = false; s.add(this.tracer);
    this.booms = []; this.gibs = []; this.grenadesLive = [];
    this.fireSprite = fm; }
  blood(pos, dir, n = 14, speed = 3, size = 1) { const gore = this.settings.gore; if (!gore) n = Math.ceil(n / 3); else { n = Math.ceil(n * .55); speed *= 1.1; }
    for (let i = 0; i < n; i++) { const d = this.pd[this.pI = (this.pI + 1) % this.pd.length]; d.p.copy(pos); d.v.set(dir.x * speed + rnd(-1.5, 1.5), rnd(0.5, 3) + dir.y * speed, dir.z * speed + rnd(-1.5, 1.5)); d.life = rnd(.3, .65); d.s = rnd(.018, .05) * size * (gore ? 1 : .6); d.dec = gore && Math.random() < .3; }
    this.pMat.color.set(gore ? '#5a0505' : '#3a3a34'); }
  // lasting wound mark on anyone hurt: from = attacker position (or dir = attack direction), kind melee (bite/claw) | bullet | claw
  addWound(ch, o) { return addWound(ch, o); }
  woundFrom(ch, from, kind, dir, head) { if (!ch || !ch.skin) return; const a = ch.root.rotation.y; let wx, wz;
    if (dir) { wx = -dir.x; wz = -dir.z; } else if (from) { wx = from.x - ch.root.position.x; wz = from.z - ch.root.position.z; } else { wx = 0; wz = 1; }
    const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; const c = Math.cos(-a), s = Math.sin(-a); const lx = wx * c + wz * s, lz = -wx * s + wz * c; // world -> bind (front +z, left +x)
    const side = lx > 0 ? 'L' : 'R'; const r = Math.random(); let part = head ? 'head' : r < .3 ? 'chest' : r < .45 ? 'belly' : r < .7 ? (Math.random() < .5 ? 'uarm' : 'farm') + side : r < .85 ? 'thigh' + side : r < .95 ? 'shin' + side : 'neck';
    let k = kind === 'melee' ? (Math.random() < .6 ? 'bite' : 'claw') : kind; const big = k === 'bite' ? .065 : k === 'bullet' ? .045 : .07;
    addWound(ch, { kind: k, part, nx: lx * .9, nz: lz * .9 || .1, size: big * rnd(.9, 1.2), run: rnd(.12, .3) }); }
  decal(x, z, s = 1) { if (!this.settings.gore) return; const d = this.decals[this.decalN++ % this.decals.length]; d.visible = true; d.position.set(x, 0.035 + (this.decalN % 10) * 0.0008, z); d.scale.setScalar(s * rnd(.8, 1.3)); d.rotation.z = rnd(0, 6); return d; }
  screenSplat() { if (!this.settings.gore) return; let e = $('#splat'); if (!e) { e = document.createElement('div'); e.id = 'splat'; e.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3;transition:opacity 1.6s;opacity:0'; $('#stage').appendChild(e); }
    const b = []; for (let i = 0; i < 7; i++) { const x = rnd(0, 100), y = rnd(0, 100), r = rnd(4, 14); b.push(`radial-gradient(circle at ${x}% ${y}%, rgba(110,0,0,.85) 0, rgba(80,0,0,.7) ${r * .6}%, transparent ${r}%)`); }
    e.style.transition = 'none'; e.style.background = b.join(','); e.style.opacity = '1'; requestAnimationFrame(() => { e.style.transition = 'opacity 2.2s'; e.style.opacity = '0'; }); }
  gib(pos, n = 5, col = '#5a1010', limb, vel) { const G = this._gibG || (this._gibG = { geo: new THREE.IcosahedronGeometry(.04, 0), mats: {} }); const cap = Math.max(12, Math.round((this.Q && this.Q.shadows === false ? 28 : (this.settings.qual === 'low' ? 28 : 64)) * (this.fxK || 1)));
    const mat = G.mats[col] || (G.mats[col] = new THREE.MeshStandardMaterial({ color: col, roughness: .4 }));
    const pool = this._gibPool || (this._gibPool = []);
    for (let i = 0; i < n; i++) { let m; if (limb && i === 0) m = limb; else { m = pool.pop() || new THREE.Mesh(G.geo, mat); m.material = mat; m.scale.set(rnd(.55, 1.35), rnd(.6, 1.3), rnd(.55, 1.35)); m.pooled = 1; }
      while (this.gibs.length >= cap) { const o = this.gibs.shift(); this.scene.remove(o.m); if (o.m.pooled) pool.push(o.m); }
      m.position.copy(pos); m.castShadow = false; this.scene.add(m); this.gibs.push({ m, v: vel && i === 0 ? vel.clone() : V3(rnd(-3, 3), rnd(2, 6), rnd(-3, 3)), r: V3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), life: limb && i === 0 ? 14 : 8, big: limb && i === 0 }); } }
  // realistic blade gore (katana / longsword): decapitation with a real flying head, or a waist cleave that drops the upper body
  bladeGore(z, dir, kind) { const gore = this.settings.gore; if (!gore) return; const ap = V3(); const s = z.scale || 1;
    if (kind === 'decap') { z.noHead = true; z.worldOf('DEF-head', ap); const head = new THREE.Mesh(this._headGeo || (this._headGeo = new THREE.SphereGeometry(.13, 10, 8)), z.mat); head.scale.set(s * .95, s * 1.1, s); this.gib(ap, 1, '#5a1010', head, V3(dir.x * 3 + rnd(-1, 1), rnd(4, 6), dir.z * 3 + rnd(-1, 1)));
      this.gib(ap, 5); this.spurt(z, 'DEF-neck', 1.6); this.blood(ap, V3(0, 1, 0), 60, 5.5, 1.4); }
    else { z.noLimbs = z.noLimbs || []; ['DEF-spine.002'].forEach(n => z.noLimbs.push(n)); z.noHead = true; z.worldOf('DEF-spine.002', ap); const torso = new THREE.Mesh(this._torsoGeo || (this._torsoGeo = new THREE.CapsuleGeometry(.17, .42, 3, 8)), z.mat); torso.scale.setScalar(s);
      this.gib(ap, 1, '#5a1010', torso, V3(dir.x * 2.5, rnd(2.5, 4), dir.z * 2.5)); const hp = ap.clone(); hp.y += .5 * s; const head = new THREE.Mesh(this._headGeo || (this._headGeo = new THREE.SphereGeometry(.13, 10, 8)), z.mat); head.scale.setScalar(s); this.gib(hp, 1, '#5a1010', head, V3(dir.x * 3.5, 5, dir.z * 3.5));
      this.gib(ap, 8); this.gib(ap, 3, '#a8506a'); this.spurt(z, 'DEF-spine.001', 1.2); this.blood(ap, dir.clone().setY(.5), 70, 5, 1.5); }
    this.decal(ap.x + dir.x, ap.z + dir.z, 2.6); this.decal(ap.x, ap.z, 1.8); this.audio.splat(); setTimeout(() => this.audio.splat(), 90); this.screenSplat(); }
  shake(a) { /* AQG-152: camera shake removed everywhere (Keem: "the whole game shakes no stop") */ this.trauma = 0; }
  flashScreen(cls) { const f = $('#flash'); f.className = ''; void f.offsetWidth; f.className = cls; }
  slowmo(t = 0.7) { this.slowT = t; this.timeScale = 0.22; }
  explode(pos, R = 9, dmg = 400) { this.audio.explode(); this.shake(1); this.flashScreen('white');
    // v1.8 perf: pooled fireball meshes + one persistent boom light (adding lights at runtime forced a full shader recompile = 200ms+ hitch on phones)
    if (!this._boomL) { this._boomL = new THREE.PointLight('#ff9040', 0, 60, 2); this.scene.add(this._boomL); this._ballGeo = new THREE.SphereGeometry(1, 12, 8); }
    let b = this.booms.find(b => !b.on); if (!b) { if (this.booms.length >= 4) b = this.booms[0]; else { b = { ball: new THREE.Mesh(this._ballGeo, new THREE.MeshBasicMaterial({ color: '#ffb050', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })) }; this.scene.add(b.ball); this.booms.push(b); } }
    b.on = true; b.t = 0; b.R = R; b.ball.visible = true; b.ball.position.copy(pos); this._boomL.position.copy(pos).y += 2; this._boomL.intensity = 120; this._boomT = 1;
    this.flameAt(pos, 10);
    this.alive().forEach(z => { const d = z.root.position.distanceTo(pos); if (d < R) { const dir = z.root.position.clone().sub(pos).setY(0).normalize(); this.damageZ(z, dmg * (1 - d / R / 1.5), dir, { boom: true }); } });
    const pd = this.player.root.position.distanceTo(pos); if (pd < R * 0.6 && !this.isDriving()) this.hurt(40 * (1 - pd / R), pos); }

  // ---------- combat ----------
  hurt(n, from) { if (this.dying || this.state.roll > 0 || this.god || this.grace > 0 || this.dlgCur && this.cut) return; if (n > 0) { const ab = armorAbsorb(this.save); if (ab) n *= (1 - ab); n *= diffOf(this).dmg; if (this.run && !this.survival) { this.run.dmg += Math.min(n, Math.max(0, this.hp)); this._runDirty = true; } if (this.save) this.save.bites = (this.save.bites || 0) + 1; } this.hp -= n; this.audio.hurt(); this.flashScreen('hit'); this.shake(0.35); this.lastHurt = this.t;
    if (this.settings.gore && Math.random() < .5) this.screenSplat(); const p = this.player.root.position.clone(); p.y = 1.2; this.blood(p, V3(0, .3, 0), 8, 2); if (this.settings.gore && n >= 5) this.woundFrom(this.player, from, 'melee');
    if (this.hp <= 0) { this.hp = 0; this.die(from); } else if (n > 15) { this.player.play('Hit_Chest', { once: true, cb: () => { this.player.curName = ''; } }); this.state.stun = 0.35; } }
  die(from) { const P = this.player; this.dying = { t: 0, t0: performance.now() }; this.dlgQ = []; this.dlgCur = null; endDialogueFace(this); $('#dlg').classList.remove('on'); this.audio.beat(0); this.audio.scream(0.15); P.play('Death01', { once: true });
    let k = null, kd = 99; this.alive().forEach(z => { const d = z.root.position.distanceTo(P.root.position); if (d < kd) { kd = d; k = z; } }); this.dying.z = k;
    if (k && kd < 6) { const dir = P.root.position.clone().sub(k.root.position).normalize(); k.root.position.copy(P.root.position).addScaledVector(dir, -0.8); k.st = 'feast'; k.play('Fixing_Kneeling', { speed: 2 }); k.root.rotation.y = Math.atan2(dir.x, dir.z); }
    $('#lowhp').style.opacity = 1; }
  damageZ(z, dmg, dir, o = {}) { if (z.dead) return; if (z.armor) { const m = z.armor(o); if (m < 1 && Math.random() < .3) this.floatText && this.floatText('ARMOR', '#c8ccd8'); dmg *= m; } z.hp -= dmg; if (!o.ai) z.playerHit = true; z.st = 'chase'; z.aggro = 99; const hp = z.root.position.clone(); hp.y = o.head ? 1.6 * z.scale : 1.1 * z.scale;
    if (z.ash) this.gib(hp, o.boom ? 10 : 5, '#a4acb0'); else this.blood(hp, dir, o.head ? 18 : 10, o.boom ? 6 : 2.5); if (this.settings.gore && !z.ash && !o.boom && (!z.boss || Math.random() < .3)) this.woundFrom(z, null, o.blade ? 'claw' : 'bullet', dir, o.head); if (!z.ash && !o.boom && Math.random() < .4) this.decal(z.root.position.x + dir.x * .8, z.root.position.z + dir.z * .8, .7);
    z.mat.userData.u.uBlood.value = Math.min(1.3, z.mat.userData.u.uBlood.value + (this.settings.gore && !z.ash ? .15 : 0)); this.audio.at(hp).splat(); if (this.settings.gore && Math.random() < .5) this.audio.at(hp).squelch(.6);
    if (z.hp <= 0) { this.killZ(z, dir, o); return; }
    this.audio.at(hp).zHurt && this.audio.zHurt(z, z.boss ? .75 : .55);
    if (z.tank) { if (o.head || dmg > 45) { z.stun = 0.18; if (z.mode === 'charge' || z.mode === 'wind') { z.mode = null; z.cd = Math.max(z.cd || 0, 1.2); } z.play(o.head ? 'Hit_Head' : 'Hit_Chest', { once: true, force: true, cb: () => { z.curName = ''; } }); z.vel.addScaledVector(dir, 1.1); } }
    else if (!z.boss || dmg > 60) { z.stun = z.boss ? 0.25 : 0.45; z.play(o.head ? 'Hit_Head' : 'Hit_Chest', { once: true, force: true, cb: () => { z.curName = ''; } }); z.vel.addScaledVector(dir, z.boss ? 1 : 3); } }
  // pooled additive flame sprites (flamethrower, burning zombies, launcher blasts): 24 sprites total, no allocations per frame
  flameAt(p, n = 1, v) { if (!this.flames) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,240,180,1)'); gr.addColorStop(.4, 'rgba(255,140,30,.8)'); gr.addColorStop(1, 'rgba(120,20,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const m = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }); this.flames = []; this.flameI = 0; for (let i = 0; i < 24; i++) { const s = new THREE.Sprite(m); s.visible = false; this.scene.add(s); this.flames.push({ s, v: V3(), life: 0 }); } }
    for (let i = 0; i < n; i++) { const f = this.flames[this.flameI = (this.flameI + 1) % 24]; f.s.position.copy(p); f.s.visible = true; f.life = rnd(.25, .5); f.v.copy(v || V3()).add(V3(rnd(-.8, .8), rnd(.6, 1.8), rnd(-.8, .8))); f.s.scale.setScalar(rnd(.3, .6)); } }
  spurt(z, bone, dur) { (this.spurts = this.spurts || []).push({ z, bone, t: dur }); if (this.spurts.length > 4) this.spurts.shift(); }
  killZ(z, dir, o = {}) { if (!dir || !dir.clone) dir = V3(0, 0, 1); if (Math.random() < (z.boss ? 1 : .15)) this.audio.shout && this.audio.shout('keem_kill'); z.dead = true; z.deadT = 0; z.st = 'dead'; const mine = !o.ai || z.playerHit; if (mine) this.save.kills++; const gore = this.settings.gore && !z.ash; // v1.9.80: z.ash (the Gray) crumbles to gray ash instead of red gore
    this.audio.at(z.root.position).zDeath && this.audio.zDeath(z, z.boss ? .95 : .7);
    const xp = kindKillXP(z, o); if (mine) this.addXP(xp); if (z.boss) this.addCash(500);
    else if (mine && Math.random() < .35) this.addCash(rnd(5, 18)); if (mine && !z.boss) this.dropLoot(z);
    if (o.boom || z.boss) z.play('Death01', { once: true, force: true, speed: o.boom ? 1.6 : 1, fade: .12 }); else { z.play(o.head ? 'Hit_Head' : 'Hit_Chest', { once: true, force: true, speed: 1.7, fade: .08, cb: () => { if (z.dead) z.play('Death01', { once: true, force: true, speed: 1.05, fade: .28 }); } }); } z.vel.addScaledVector(dir, o.boom ? 9 : 2.5); if (o.boom) z.vel.y = 6;
    const pos = z.root.position.clone(); pos.y = 1.55 * z.scale; if (z.ash) { this.gib(pos, 28, '#9aa2a6'); this.gib(pos, 12, '#d4dade'); } else this.decal(z.root.position.x + dir.x, z.root.position.z + dir.z, 1.4);
    const fin = o.finisher || (this.state.combo >= 3 && Math.random() < .6) || z.boss;
    if (gore && !z.noPool) { z.noPool = true; makePool(this, z.root.position.x + dir.x * .25, z.root.position.z + dir.z * .25, .35, rnd(1.1, 1.7)); }
    if (gore) { this.decal(z.root.position.x + dir.x * .5, z.root.position.z + dir.z * .5, 2.2); this.blood(pos.clone().setY(1.1 * z.scale), dir.clone().setY(.6), 22, 4.5, 1.2); }
    if (gore && o.blade && !z.boss) { this.bladeGore(z, dir, Math.random() < .5 ? 'decap' : 'cleave'); o = Object.assign({}, o, { head: false, sever: Math.random() < .4 }); fin && this.slowmo(.5); }
    else if (gore && (o.head || fin || (o.boom && Math.random() < .6) || (o.pellets && Math.random() < .5))) { z.noHead = true; this.blood(pos, V3(0, 1, 0), 70, 5, 1.5); this.blood(pos, dir.clone().setY(.4), 30, 6, 1.1); this.gib(pos, 12); this.gib(pos, 4, '#d8cfc0'); this.audio.splat(); setTimeout(() => this.audio.splat(), 120); }
    z.noLimbs = z.noLimbs || [];
    if (gore && (o.sever || o.boom || fin || (o.pellets && Math.random() < .5)) && Math.random() < .9) { const pool = ['DEF-forearm.L', 'DEF-forearm.R', 'DEF-upper_arm.L', 'DEF-upper_arm.R'];
      if (o.boom || fin) pool.push('DEF-shin.L', 'DEF-shin.R', 'DEF-thigh.L', 'DEF-thigh.R'); const nCut = o.boom ? 3 : fin ? 2 : 1 + (Math.random() < .35 ? 1 : 0);
      for (let c = 0; c < nCut && pool.length; c++) { const bn = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; if (z.noLimbs.includes(bn)) continue; z.noLimbs.push(bn); const leg = bn.includes('thigh') || bn.includes('shin');
        const LG = this._limbG || (this._limbG = [new THREE.CapsuleGeometry(.05, .35, 3, 6), new THREE.CapsuleGeometry(.07, .45, 3, 6)]); const limb = new THREE.Mesh(LG[leg ? 1 : 0], z.mat); const ap = V3(); z.worldOf(bn, ap); this.gib(ap, 4, '#5a1010', limb); this.blood(ap, dir.clone().add(V3(rnd(-.5, .5), .5, rnd(-.5, .5))), 28, 4.5, 1.2); this.decal(ap.x, ap.z, 1); } }
    if (o.finisher || (this.state.combo >= 3 && Math.random() < .6) || z.boss || z === this.boss) { const bz = z.boss || z === this.boss; this.slowmo(bz ? 1.3 : 0.6); this.shake(.5); this.toast(bz ? ($('#bossn').textContent.split(' —')[0] + ' IS DOWN') : (o.head ? 'HEADSHOT' : 'FINISHER'), 1); if (perk(this.save, 10)) this.hp = Math.min(this.maxHp, this.hp + 10); }
    this.audio.at(pos).thud(); if (gore) this.audio.at(pos).squelch(.9); }
  // v1.9.11: melee reach = how far the weapon visibly gets from Keem's body (root-to-root), not the old generous `range` (1.6-2.7m). Measured: hand extends ~0.6m, weapon adds ~0.5m, zombie body radius ~0.3m.
  meleeReach(id) { const r = WEAPONS[id || this.save.cur].range; return Math.max(1.2, r * .74); }
  meleeHit() { const P = this.player, ws = this.ws, fwd = V3(Math.sin(P.root.rotation.y), 0, Math.cos(P.root.rotation.y)); let hit = 0; const reach = this.meleeReach();
    this.alive().forEach(z => { const d = z.root.position.clone().sub(P.root.position); const dy = Math.abs(d.y); d.y = 0; const dist = d.length(); if (dist > reach + (z.boss ? .5 : 0) + Math.max(0, (z.scale || 1) - 1) * .5 || dy > 1.3) return; if (dist > .01) d.normalize(); if (dist > .45 && d.dot(fwd) < .5) return;
      const heavy = WEAPONS[this.save.cur].type === 'melee' && this.save.cur !== 'fists'; const fin = this.state.combo >= 2 && heavy && z.hp <= ws.dmg * 1.6;
      this.damageZ(z, ws.dmg * (fin ? 1.6 : 1) * (1 + this.state.combo * .1), d, { sever: WEAPONS[this.save.cur].sever, blade: WEAPONS[this.save.cur].blade, finisher: fin, head: fin && WEAPONS[this.save.cur].sever }); hit++; });
    if (hit) { if (this.save.cur === 'chainsaw') this.audio.play('flesh', { vol: .7 }); else this.audio.hit(); if (Math.random() < .3) this.audio.shout('keem_melee'); if (WEAPONS[this.save.cur].bonk) { this.audio.bonk(); this.floatText('BONK!', '#ffd35a'); } this.hitstop = 0.07; this.shake(.18); this.state.combo++; this.state.comboT = 2; } else if (this.save.cur !== 'chainsaw') this.audio.swing();
    // tanker can be smashed too? no — only shot
  }
  // skip hidden chapter-zone walls (Raycaster does not honour parent.visible when given a flat mesh list)
  shotWalls() { if (this._wallTok === this.stepTok && this._shotWalls) return this._shotWalls; const vis = (o) => { let x = o; while (x) { if (x.visible === false) return false; x = x.parent; } return true; }; this._shotWalls = (this.world.walls || []).filter(vis); this._wallTok = this.stepTok; return this._shotWalls; }
  // v1.9.3: camera ray through the crosshair. Spread is an angle (not NDC, which was stretched 2x sideways on landscape phones); single-bullet guns: dead-on when aiming, small cone hip-fire; pellets keep their cone
  aimRay(pellets = 1, exact = false) { const r = this._aimRc || (this._aimRc = new THREE.Raycaster()); const ws = this.ws; const sp = exact ? 0 : pellets > 1 ? (this.state.aim ? ws.spread * .3 : ws.spread * (this.cam.fp ? .5 : .6)) * 4 /* v1.9.28: tighter pellet cone now that pellets must hit the visible body (the old fat hitbox hid a 0.25 rad hip cone) */ : (this.state.aim ? 0 : ws.spread * .35 * 4);
    if (!this._xh) { const xr = $('#xhair').getBoundingClientRect(), cr = this.renderer.domElement.getBoundingClientRect(); this._xh = { cy: (xr.width && cr.height) ? 1 - 2 * ((xr.top + xr.height / 2 - cr.top) / cr.height) : 0.08, cx: (xr.width && cr.width) ? 2 * ((xr.left + xr.width / 2 - cr.left) / cr.width) - 1 : 0 }; }
    const ndc = this._aimNdc || (this._aimNdc = new THREE.Vector2()); ndc.set(this._xh.cx, this._xh.cy); r.setFromCamera(ndc, this.camera); if (sp > 0) { const th = Math.random() * 6.283, m = Math.sqrt(Math.random()) * sp * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
      const up = V3(0, 1, 0).applyQuaternion(this.camera.quaternion), rt = V3(1, 0, 0).applyQuaternion(this.camera.quaternion); r.ray.direction.addScaledVector(rt, Math.cos(th) * m).addScaledVector(up, Math.sin(th) * m).normalize(); }
    // skip geometry between the camera and Keem (over-the-shoulder cam near walls)
    const near = Math.max(0, this.player.root.position.clone().setY(r.ray.origin.y).sub(r.ray.origin).dot(r.ray.direction) - .4); r.ray.near = near; return r.ray; }
  fire() { const s = this.state, id = this.save.cur, w = WEAPONS[id], ws = this.ws; if (s.reload > 0 || s.fireCd > 0) return;
    if ((this.save.mags[id] || 0) <= 0) { this.audio.click(id); if ((this.save.ammo[w.ammo] || 0) <= 0) this.audio.shout && this.audio.shout('keem_empty'); s.fireCd = .25; if ((this.save.ammo[w.ammo] || 0) > 0) this.reload(); else this.toast('Out of ammo — loot or buy more'); return; }
    this.save.mags[id]--; s.fireCd = w.rate; this.audio.shot(id, ws && ws.sil ? { sil: 1 } : undefined); this.shake(id === 'shotgun' || id === 'sniper' ? .28 : .1); this.cam.pitch += (id === 'sniper' ? .05 : .015) * (s.aim ? .5 : 1); this.cam.yaw += rnd(-.006, .006); s.shotT = .5;
    const mz = muzzleWorld(this, V3()); // v1.9.28: re-glued to the barrel tip every frame after the aim pose (placeShotFx)
    this.muzzle.position.copy(mz); this.muzzle.visible = true; this.muzzle.material.rotation = rnd(0, 6); this.mLight.position.copy(mz); this.mLight.color.set('#ffc070'); this.mLight.intensity = 9; this.mT = 0.05; ejectCasing(this, mz, id);
    if (!this.cam.fp && (this.player.curName.startsWith('Pistol') || this.player.curName === 'Idle_Loop')) this.player.play('Pistol_Shoot', { once: true, force: true, speed: 2, cb: () => { this.player.curName = ''; } });
    if (w.gl) { const ray = this.aimRay(); const nr = ray.near || 0; const rc = this._wallRc || (this._wallRc = new THREE.Raycaster()); rc.set(ray.at(nr, this._wallFrom || (this._wallFrom = V3())), ray.direction); rc.near = 0; rc.far = ws.range; const wh = rc.intersectObjects(this.shotWalls(), false)[0]; let bd = (wh ? wh.distance : ws.range) + nr;
      this.alive().forEach(z => { const a = z.root.position.clone().setY(.2), b = z.root.position.clone().setY(1.8 * z.scale), pr = V3(); const d2 = ray.distanceSqToSegment(a, b, pr); const t = pr.sub(ray.origin).dot(ray.direction); const rr = .6 * z.scale; if (t > 0 && t < bd && d2 < rr * rr) bd = t; }); this.explode(ray.at(Math.max(nr + 1.5, bd), V3()), 5.5, 220 * (ws.dmg / w.dmg)); return; }
    if (w.flame) { const ray = this.aimRay(); for (let i = 0; i < 2; i++) this.flameAt(mz, 1, ray.direction.clone().multiplyScalar(rnd(9, 13))); this.mLight.color && this.mLight.color.set('#ff8030');
      const nr = ray.near || 0; this.alive().forEach(z => { const a = z.root.position.clone().setY(.2), b = z.root.position.clone().setY(1.8 * z.scale), pr = V3(); const d2 = ray.distanceSqToSegment(a, b, pr); const t = pr.clone().sub(ray.origin).dot(ray.direction) - nr; const rr = .4 + Math.max(0, t) * .12 + .25 * (z.scale - 1); if (t > -1.5 && t < ws.range && d2 < rr * rr) { z.burn = 3.5; this.damageZ(z, ws.dmg * 1.6, ray.direction.clone().setY(0).normalize(), { flame: true }); } }); return; }
    const pellets = w.pellets || 1; let end = null;
    for (let k = 0; k < pellets; k++) { const ray = this.aimRay(pellets); const nr = ray.near || 0; let best = null, bd = ws.range + nr;
      // world walls: cast from Keem's depth (ignore cam-side walls); zombies are tested from the camera so close/tall ones beside Keem still get hit (v1.9.4)
      const rc = this._wallRc || (this._wallRc = new THREE.Raycaster()); rc.set(ray.at(nr, this._wallFrom || (this._wallFrom = V3())), ray.direction); rc.near = 0; rc.far = ws.range; const wh = rc.intersectObjects(this.shotWalls(), false)[0]; if (wh) bd = wh.distance + nr;
      // v1.9.28: hit the zombie's VISIBLE body (capsules fitted per bone to its skinned mesh, so any pose / build / lunge counts); the old
      // single vertical capsule + head sphere is only the fallback for a body without a skin
      const hp = V3(), tmp = V3(); this.alive().forEach(z => { const hc = capsOf(z) ? hitChar(ray, z, bd) : undefined; if (hc !== undefined) { if (hc && !(hc.head && z.noHead)) { bd = hc.t; best = { z, head: hc.head }; } return; }
        z.worldOf('DEF-head', hp); hp.y += .08 * z.scale; const hr = (z.boss ? Math.max(.28, .17 * z.scale * z.root.scale.x) : .17); // v1.9.6: boss head hitbox scales with the boss (Subject One's head was ~6.5m up with a 0.28m box)
        const t = tmp.copy(hp).sub(ray.origin).dot(ray.direction); if (t > 0 && t < bd) { const c = ray.at(t, V3()); if (c.distanceTo(hp) < hr && !z.noHead) { bd = t; best = { z, head: true }; return; } }
        const a = z.root.position.clone(); a.y = .15; const b = z.root.position.clone(); b.y = Math.max(1.35 * z.scale, hp.y - hr - .02); const pr = V3(), ps = V3(); const d2 = ray.distanceSqToSegment(a, b, pr, ps); const dd = pr.distanceTo(ray.origin);
        if (d2 < (z.boss ? .5 : .13 * z.scale * z.scale) && dd < bd) { bd = dd; best = { z, head: false }; } });
      // tanker
      if (this.stepData.tankerHP > 0) { const tp = this.world.tanker.position; const c = new THREE.Box3(V3(tp.x - 1.3, 0, tp.z - 3.6), V3(tp.x + 1.3, 3.2, tp.z + 5.8)); const ip = ray.intersectBox(c, V3()); if (ip && ip.distanceTo(ray.origin) < bd) { bd = ip.distanceTo(ray.origin); best = { tanker: true }; } }
      end = ray.at(bd, V3());
      if (best && best.z) { const dmg = ws.dmg * (best.head ? (2.5 * (perk(this.save, 8) ? 1.5 : 1)) * (best.z.boss ? .6 : 1) : 1); this.damageZ(best.z, dmg, ray.direction.clone().setY(0).normalize(), { head: best.head, pellets: pellets > 1 }); this.hitMark(best.head); }
      else if (best && best.tanker) { this.stepData.tankerHP -= ws.dmg * pellets / pellets; this.blood(end, V3(0, 1, 0), 3, 1); if (this.stepData.tankerHP <= 0) this.stepData.tankerBoom = true; }
      else if (end) { this.pMat.color.set('#3a3a34'); if (wh || end.y < .25) impactFx(this, end, ray.direction, !!(wh && wh.object && wh.object.material && wh.object.material.metalness > .4)); } }
    const tp = this.tracer.geometry.attributes.position; tp.setXYZ(0, mz.x, mz.y, mz.z); tp.setXYZ(1, end.x, end.y, end.z); tp.needsUpdate = true; this.tracer.visible = true; this.trT = 0.04; this._trEnd = (this._trEnd || V3()).copy(end); }
  hitMark(head) { const x = $('#xhair'); x.style.color = head ? '#f44' : '#fc8'; clearTimeout(this._hm); this._hm = setTimeout(() => x.style.color = '#fff', 120); }
  reload() { const id = this.save.cur, w = WEAPONS[id]; if (w.type !== 'gun' || this.state.reload > 0) return; const need = this.ws.mag - (this.save.mags[id] || 0); if (need <= 0 || !(this.save.ammo[w.ammo] > 0)) return;
    if (this.input) this.input.tAim = false; this.state.reload = this.ws.reload; this.audio.reload ? this.audio.reload(this.save.cur) : this.audio.click(this.save.cur); const movingNow = this.input.move.length() > 0.15 || (this.state.spd || 0) > 0.5; if (!this.cam.fp && !movingNow) this.player.play('Pistol_Reload', { once: true, force: true, speed: 1.4 / this.ws.reload, cb: () => { this.player.curName = ''; } }); }
  finishReload() { const id = this.save.cur, w = WEAPONS[id]; const need = this.ws.mag - (this.save.mags[id] || 0); const n = Math.min(need, this.save.ammo[w.ammo] || 0); this.save.mags[id] += n; this.save.ammo[w.ammo] -= n; this.audio.click(id); this.state.reload = 0; this.rldSync(); }
  // v1.9.28: the RELOADING bar mirrors state.reload every rendered frame (also while paused / in cutscenes), so it can never be left on screen
  rldSync() { const rl = $('#rld'); if (!rl) return; const st = this.state; const on = !!(st && st.reload > 0 && !this.dying && !this.cut && WEAPONS[this.save?.cur]?.type === 'gun'); if (rl.classList.contains('on') !== on) { rl.classList.toggle('on', on); rl.style.transition = on ? '' : 'none'; } if (on && rl.firstChild) rl.firstChild.style.width = Math.round((1 - st.reload / ((this.ws && this.ws.reload) || 1)) * 100) + '%'; }
  attack() { const w = WEAPONS[this.save.cur]; if (this.isDriving() || this.cut || this.dying) return; if (w.type === 'gun') return this.fire(); const s = this.state; if (s.atk > 0 || s.roll > 0) return;
    const P = this.player; // soft lock
    let best = null, bd = this.meleeReach() + .9; this.alive().forEach(z => { const d = z.root.position.distanceTo(P.root.position); if (d < bd) { bd = d; best = z; } }); if (best) P.root.rotation.y = Math.atan2(best.root.position.x - P.root.position.x, best.root.position.z - P.root.position.z);
    const rate = this.ws.rate; s.atk = rate; P._meleeReal = 0; P._meleeT0 = performance.now(); const anim = this.save.cur === 'fists' ? (s.combo % 2 ? 'Punch_Cross' : 'Punch_Jab') : 'Sword_Attack';
    s.atkHit = rate * (this.save.cur === 'fists' ? .34 : .38); // v1.9.11: contact lands when the arm/weapon is at full extension (clip peaks ~30% in; was .45)
    P.play(anim, { once: true, force: true, fade: 0, speed: (this.lib.clips[anim].duration / rate) * .8, cb: () => { P.restoreBaseClip ? P.restoreBaseClip() : (P.curName = ''); } }); if (this.save.cur === 'chainsaw' && this.audio.sawMotor) this.audio.sawMotor(); else this.audio.swing(); }
  roll() { const s = this.state; if (s.roll > 0 || this.isDriving() || this.cut) return; startRoll({ P: this.player, s, I: this.input, yaw: this.cam.yaw, audio: this.audio }); }
  // AQG-146: shared jump (never swallowed: buffered mid-air, stands you up from a crouch) + climb onto / vault over low obstacles (cars, crates, tables, picket fences)
  jump() { if (this.isDriving() || this.cut || this.dying) return ''; const r = tryJump(this.moveCtx()); this.lastJump = { r, t: performance.now() }; return r; }
  climbables(x, z, R) { const out = []; for (const c of this.world.colliders) if (c.h != null && !c.skip && x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R) out.push(c); return out; }
  solidAt(x, z, r, lift) { for (const c of this.world.colliders) { if (c.skip || (c.h != null && c.h <= lift)) continue; if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true; } return false; }
  moveCtx() { const P = this.player, s = this.state, I = this.input, w = WEAPONS[this.save.cur], gun = !!w && w.type === 'gun';
    return { P, s, I, set: this.settings, yaw: this.cam.yaw, fp: this.cam.fp, gun, holdId: this.save && this.save.cur, aimTwist: true, slow: this.slowMul, runMul: perk(this.save, 7) ? 1.15 : 1, audio: this.audio, onMeleeHit: () => this.meleeHit(), collide: (p, dx, dz, r, lift) => this.moveCollide(p, dx, dz, r, lift),
      climbables: (x, z, R) => this.climbables(x, z, R), solidAt: (x, z, r, lift) => this.solidAt(x, z, r, lift), uncrouch: () => { s.crouch = false; }, onBufferedJump: () => { if (!this.rest) this.jump(); } }; }
  grenade() { if (this.save.grenades <= 0) { this.toast('No grenades'); return; } if (this.isDriving() || this.cut) return; this.save.grenades--; const P = this.player;
    const m = (buildPickup && buildPickup('grenade')) || new THREE.Mesh(this._grenG || new THREE.CylinderGeometry(.05, .05, .2, 8), this._grenM || new THREE.MeshStandardMaterial({ color: '#444' }));
    const start = V3(); const grip = P.hands && P.hands.Right && P.hands.Right.userData && P.hands.Right.userData.grip;
    if (grip) grip.getWorldPosition(start); else { start.copy(P.root.position); start.y += 1.6; }
    m.position.copy(start); this.scene.add(m);
    const f = V3(); this.camera.getWorldDirection(f); this.grenadesLive.push({ m, v: f.multiplyScalar(13).add(V3(0, 4.5, 0)), t: 1.7 }); this.audio.swing(); }
  heal() { medQuick(this); } /* AQG-154: Medkit button / H / health-bar tap / D-pad down: 3D case in hand, heal, gun back */
  enterRest(hit) {
    if (!hit || !hit.seat || this.rest || this.isDriving() || this.cut || this.dying) return false;
    const seat = hit.seat; const slot = occupy(seat, hit.slot, 'story');
    if (slot < 0) return false;
    this.rest = { seat, slot, kind: seat.kind };
    this.state.spd = 0; this.state.crouch = false;
    const sw = slotWorld(seat, slot);
    this.cam.fp = false;
    if (seat.kind === 'bed') applySleep(this.player.root, seat, slot, this.player);
    else applySit(this.player.root, seat, slot, this.player);
    try { document.body.classList.add('atq-rest'); } catch (e) { /* hud */ }
    return true;
  }
  exitRest() {
    if (!this.rest) return;
    const { seat, slot } = this.rest;
    release(seat, 'story', slot);
    this.rest = null;
    this._restCamOn = false;
    try { document.body.classList.remove('atq-rest'); } catch (e) { /* hud */ }
    try { clearPose(this.player.root); } catch (e) { /* pose */ }
    const col = { hit: (x, z, r) => this.inCol(x, z, r) };
    const p = besideSeat(seat, col, () => 0, null);
    this.player.root.position.set(p.x, 0, p.z);
    this.player.root.rotation.order = 'YXZ';
    this.player.root.rotation.set(0, seat.ry || 0, 0);
    try { playStand(this.player); } catch (e) { /* clip */ }
    this.toast('Standing up');
  }
  holdRestPose(dt) {
    const seat = this.rest && this.rest.seat, slot = this.rest && this.rest.slot;
    if (!seat) return;
    if (seat.kind === 'bed') {
      this.cam.fp = false;
      applySleep(this.player.root, seat, slot, this.player);
      if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + HEAL_PS * dt);
    } else applySit(this.player.root, seat, slot, this.player);
  }
  use() { if (this.dlgCur && this.cut) { this.skipLine(); return; } const P = this.player.root.position;
    if (this.isDriving()) { return; }
    const near = this.nearUse(); if (near) { if (near.pickup) this.takePickup(near.pickup); else near.fn(this); return; }
    if (this.dlgCur) this.skipLine(); }
  nearUse() { const P = this.player.root.position; let best = null, bd = 1.7;
    if (this.rest) return { fn: (g) => g.exitRest(), label: 'Stand up' };
    this.pickups.forEach(p => { const d = Math.hypot(p.mesh.position.x - P.x, p.mesh.position.z - P.z); if (d < bd) { bd = d; best = { pickup: p, label: p.l.label || p.l.kind }; } });
    { const vu = ventUse(this, P); if (vu && !best) best = vu; }
    (this.stepData.uses || []).forEach(u => { if (u.done) return; const d = Math.hypot(u.x - P.x, u.z - P.z); if (d < (u.r || 1.7) && d < bd + .5) { bd = d; best = { fn: (g) => { if (!u.repeat) u.done = true; u.fn(g); }, label: u.label }; } });
    if (!this.isDriving() && this.stepData.canDrive && Math.hypot(this.truck.g.position.x - P.x, this.truck.g.position.z - P.z) < 3.4) best = { fn: (g) => g.enterTruck(), label: 'Drive the truck' };
    { const hit = nearestSeat(this.world, P.x, P.z); if (hit && hit.d < bd + .15) best = { fn: (g) => g.enterRest(hit), label: restLabel(hit.seat) }; }
    { const bu = this.bars && !this.cut && this.bars.use(P); if (bu && (!best || bu.d < .4)) best = bu; } // AQG-143 board up / repair / tear down
    return best; }
  _truckKind() { return (this.truck && this.truck.g && this.truck.g.userData && this.truck.g.userData.kind) || 'truck'; }
  _honkTruck() { if (!this.truck || !this.audio) return; const T = this.truck, p = T.g && T.g.position; const kind = this._truckKind(); if (this.audio.vehHorn) this.audio.vehHorn(kind, p ? { x: p.x, y: 1, z: p.z } : null, { local: true }); else this.audio.horn && this.audio.horn(); }
  enterTruck() { this.truck.driving = true; this.truck.ch = null; this.cam.driveFp = false; document.body.classList.add('driving'); $('#drive')?.classList.remove('hidden'); this.player.root.visible = false; this.updateTruckCol(); const kind = this._truckKind(), p = this.truck.g.position; try { this.audio.vehWarm && this.audio.vehWarm(kind); this.audio.vehDoor && this.audio.vehDoor(kind, 'open', p); this.audio.vehStart && this.audio.vehStart(kind, p); setTimeout(() => { if (this.truck && this.truck.driving) this.audio.vehDoor && this.audio.vehDoor(kind, 'close', this.truck.g.position); }, 360); this.audio.vehEngine && this.audio.vehEngine('story', { on: true, kind, rpm: 0, throttle: 0, pos: p, local: true }); } catch (e) { this.audio.engine(true, 0); } this.stepData.onDrive && this.stepData.onDrive(this); }
  exitTruck() { const T = this.truck; T.driving = false; try { setCockpitOn(T.g, false, (T.g.userData && T.g.userData.kind) || 'truck', T.g.userData && T.g.userData.tint); } catch (e) { /* cockpit */ } document.body.classList.remove('driving'); $('#drive')?.classList.add('hidden'); this.drv = {}; const p = T.g.position, kind = this._truckKind(); try { this.audio.vehDoor && this.audio.vehDoor(kind, 'open', p); setTimeout(() => this.audio.vehDoor && this.audio.vehDoor(kind, 'close', p), 320); this.audio.vehEngine && this.audio.vehEngine('story', { on: false }); this.audio.engine(false); this.audio.tires && this.audio.tires(false); } catch (e) { this.audio.engine(false); } this.player.root.position.set(p.x + Math.cos(T.head) * 2, 0, p.z - Math.sin(T.head) * 2); this.player.root.visible = true; this.updateTruckCol(); }

  // ---------- frame ----------
  memSnap() { return memSnap(this.renderer); }
  frame(now) { if (!this.running) return; requestAnimationFrame((t) => this.frame(t)); if (this._glLost) { this.last = now; return; } if (!this.ensureGov().tick(now, !!this.paused || document.hidden)) return; /* AQG-103 frame cap (menus 20 fps) */ try { heartbeatBootClear(); } catch (e) { /* ignore */ } if (!this._crumbHooks) { this._crumbHooks = 1; try { installCrumbHooks(() => this); } catch (e) { /* ignore */ } } if (now - (this._crumbT || 0) > 5000) { this._crumbT = now; try { writeCrumb(this, 'play'); } catch (e) { /* ignore */ } } if (!this.paused && !this.holdSave && !this.survival && !this.replay && now - (this._ckT || 0) > 20000) { this._ckT = now; try { this.checkpoint(); } catch (e) {} } const rawDt = (now - this.last) / 1000; this._frameMs = rawDt * 1000; let rdt = Math.min(0.05, rawDt); this.last = now; try { if (!this.paused) memPressureTick(false); } catch (e) { /* ignore */ }
    this.fpsAcc += rdt; this.fpsN++; if (this.fpsAcc > 3) { const fps = this.fpsN / this.fpsAcc; this.fps = fps; this.fpsAcc = 0; this.fpsN = 0;
      const busy = (this.mT > 0) || (this.state && this.state.shotT > 0) || (this.input && this.input.atk);
      // High / Medium keep a sharp floor so a slow stretch does not make them look like Low.
      const qn = (this.Q && this.Q.name) || 'med';
      const prFloor = (qn === 'low') ? 0.55 : Math.max(1, (this.basePR || 1) * 0.85);
      if (this.gov && this.gov.auto) { /* AQG-103: governor owns Auto */ } else if (!busy && fps < 24 && this.pr > prFloor + 0.02) { const n = Math.max(prFloor, this.pr * 0.82); if (n < this.pr - 0.05) { this.pr = n; this.renderer.setPixelRatio(this.pr); this.resize(); } } else if (!busy && fps > 55 && this.pr < this.basePR) { const n = Math.min(this.basePR, this.pr * 1.1); if (n > this.pr + 0.05) { this.pr = n; this.renderer.setPixelRatio(this.pr); this.resize(); } }
      // Suggest (never force) a lower quality preset if FPS stays very low. Soft render-scale above is not a preset change.
      if (!busy && fps < 20) { this._lowFpsN = (this._lowFpsN || 0) + 1; if (this._lowFpsN >= 3 && !this._qualHinted && this.Q && this.Q.name !== 'low') { this._qualHinted = true; this.toast && this.toast('Frame rate is low. You can lower Graphics quality in Settings.', 4); } } else if (fps >= 28) this._lowFpsN = 0; }
    this.input.poll(rdt);
    if (!this.paused) { if (this.hitstop > 0) { this.hitstop -= rdt;
      // Hitstop must not freeze a melee LoopOnce for a long hitch: keep the swing advancing and
      // allow the stale-oneShot watchdog to release locomotion.
      const P = this.player;
      if (P && P.oneShot && /^(Sword_Attack|Punch_Jab|Punch_Cross)$/.test(P.curName || '')) {
        this.releaseMelee(rdt);
        try { P.mixer.update(rdt * 0.7); } catch (e) { /* ignore */ }
        this.ensureHeldWeapon();
      }
    } else { if (this.slowT > 0) { this.slowT -= rdt; if (this.slowT <= 0) this.timeScale = 1; } this.update(rdt * this.timeScale, rdt); } }
    this.render(rdt); }
  update(dt, rdt) { this.t += dt; if (this.grace > 0) this.grace -= rdt; const P = this.player, s = this.state, I = this.input, T = this.truck;
    // dialog
    if (this.dlgCur) { this.dlgCur.t += rdt; if (this.dlgCur.t > this.dlgCur.dur && (this.settings.auto !== false || !this.cut)) this.nextLine(); }
    if (this.dying) { this.updateDying(dt); if (this.boss && !this.boss.propped) { this.boss.propped = 1; bossProp(this, this.boss, document.querySelector('#bossn')?.textContent); }
    this.updateZ(dt); this.updateFX(dt); tickPools(this, dt); tickGfx(this, dt); return; }
    // cutscene camera
    if (this.run && !this.cut && !this.survival) { this.run.t += rdt; if ((this._runSv = (this._runSv || 0) + rdt) > 5) { this._runSv = 0; saveRun(this.LS, this.run); } } if (this.pro) this.pro.tick(rdt); const st = STORY[this.step]; st.update && st.update(this, dt); partnerUpdate(this, dt); buddyUpdate(this, dt); try { petStoryUpdate(this, dt); } catch (e) { if (!this._petW) { this._petW = 1; console.warn('[pets]', e); } } if (this.survival || this._dog) { try { survivalDogUpdate(this, dt, this.survival ? (lookCos(this.save).d || null) : null); } catch (e) { if (!this._dogW) { this._dogW = 1; console.warn('[dog]', e); } } } this.failsafe(dt);
    if (s.fireCd > 0) s.fireCd -= dt; if (s.reload > 0) { s.reload -= dt; if (s.reload <= 0) this.finishReload(); }
    if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) s.combo = 0; }
    if (this.hp < this.maxHp && this.t - (this.lastHurt || 0) > 5) this.hp = Math.min(this.maxHp, this.hp + dt * 4);
    if (T && T.driving) this.updateTruck(dt); else if (this.rest || !this.cut) this.updatePlayer(dt, rdt);
    else { if (P.locoOn) P.endLoco(); P.play(this.cut.anim || 'Idle_Loop', { speed: this.cut.animSpeed || 1 }); }
    // Headshot/finisher slow-mo scales world dt to 0.22x. If the player's melee LoopOnce is also
    // scaled that far, the swing (and oneShot lock) can last many seconds — legs freeze and he slides.
    // Keep a minimum real-time rate on the melee clip so follow-through ends and loco can resume.
    const meleeOs = P.oneShot && /^(Sword_Attack|Punch_Jab|Punch_Cross)$/.test(P.curName || '');
    const pDt = meleeOs ? Math.max(dt, rdt * 0.7) : dt;
    P.mixer.update(pDt); if (!(T && T.driving) && !(this.rest || (P && P._seatLock))) updateAimPose(this, dt); try { alignHeldPistols(P, !!(this.state && (this.state.aimW > 0.001 || this.state.aim || this.state.shotT > 0))); } catch (e) { /* pistol align */ } placeShotFx(this); this.ensureHeldWeapon(); // v1.9.28: upper body + gun on the crosshair, flash on the barrel
    if (!this.isDriving()) this.stepTrack(this.player, this.player.root.position, 'p'); this.chatter(dt);
    tickPools(this, dt); tickGfx(this, dt); this.updateZ(dt); for (const k in this.npcs) { const n = this.npcs[k]; n.update && n.update(dt); n.mixer.update(dt); this.victimStruggle(n, dt); this.stepTrack(n, n.root.position, 'n'); if (n.bleed && Math.random() < dt * 3) { const p = n.root.position.clone(); p.y = .3; this.blood(p, V3(0, .6, 0), 3, 1.2); } } tickDialogueFace(this, dt);
    townUpdate(this, dt);
    // pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) { const p = this.pickups[i]; if (p.l.drop && (p.l.drop -= dt) <= 0) this.killPickup(p); }
    this.pickups.forEach(p => { p.m.rotation.y += dt * 1.6; p.m.position.y = Math.sin(this.t * 3) * .05; if (!p.l.story && !p.l.manual && !p.l.petHeld) { const d = Math.hypot(p.mesh.position.x - P.root.position.x, p.mesh.position.z - P.root.position.z); if (d < 1.0 && !(T && T.driving)) this.takePickup(p); } /* PETS: a carried fetch is not vacuumed until the dog delivers it */ });
    this.updateFX(dt);
    if (this.stepData.tankerBoom && !this.stepData.tankerDone) { this.stepData.tankerDone = true; const tp = this.world.tanker.position.clone(); tp.y = 1.5; this.explode(tp, 12, 500); this.world.tanker.children.forEach(c => c.material && c.material.color && c.material.color.set('#151210')); this.world.tankCol.x0 = 999; this.world.tanker.rotation.z = 0.25; }
    this.world.env.pl = (this.truck && this.truck.driving) ? this.truck.g.position : this.player.root.position; this.world.update(dt, this.t, this.camera.position); try { if (!this.bars && this.world.barSpots) this.bars = attachBarricadesSP(this); this.bars && this.bars.update(dt); } catch (e) { if (!this._barW) { this._barW = 1; console.warn('[barricades]', e); } } }
  updatePlayer(dt, rdt = dt) { const P = this.player, s = this.state, I = this.input, w = WEAPONS[this.save.cur], gun = w.type === 'gun';
    if (this.audio && this.audio.flame) this.audio.flame(!!(w && w.flame && !this.cut && !this.dying && !(this.truck && this.truck.driving) && (this.save.mags[this.save.cur] || 0) > 0 && (s.fireCd > 0 || I.atk)));
    if (this.rest && (I.move.length() > .28 || I.pressed('jump') || I.pressed('roll'))) this.exitRest();
    if (I.pressed('swap')) this.swap(1); if (I.pressed('reload')) this.reload(); if (I.pressed('gren')) this.grenade(); if (I.pressed('heal')) this.heal();
    if (!this.rest) { if (I.pressed('jump')) this.jump(); if (I.pressed('roll')) this.roll(); }
    if (I.pressed('use')) this.use();
    if (I.pressed('crouch')) s.crouch = !s.crouch; if (I.pressed('view')) { if (this.truck && this.truck.driving) { this.cam.driveFp = !this.cam.driveFp; } else if (!(this.rest && this.rest.kind === 'bed')) { this.cam.fp = !this.cam.fp; this.settings.fp = this.cam.fp; } }
    s.aim = I.aim && gun && !this.medHeld; { const tap = I.pressed('atk'); if (this.medHeld) { if (tap && !this.isDriving() && !this.cut) useHeldMed(this); } /* AQG-142: HIT with the med kit in hand heals (you keep moving) */ else if (!(this.rest && this.rest.kind === 'bed') && (tap || (I.atk && (!gun || w.auto)) || (gun && I.atk && tap))) this.attack(); }
    try { tickMed(this, dt); } catch (e) { /* AQG-142 */ }
    if (this.rest) { s.spd = 0; this.holdRestPose(dt); }
    else { const mvr = stepMove(this.moveCtx(), dt); }
    this.releaseMelee(rdt);
    }
  // If a melee LoopOnce is still locking locomotion after the swing should have ended (missed
  // finished event, timeScale 0, or a stretched slow-mo clip), drop oneShot and restore idle/walk.
  releaseMelee(rdt = 0.016) {
    const P = this.player, s = this.state, os = P && P.oneShot;
    if (!os || !os.a) { if (P) P._meleeReal = 0; return; }
    const nm = P.curName || '';
    if (!/^(Sword_Attack|Punch_Jab|Punch_Cross)$/.test(nm)) return;
    // Wall clock, not summed/capped rdt: a hitchy frame (rdt clamped to 0.05) would otherwise
    // leave oneShot locked for many real seconds while Keem slides in the last swing pose.
    if (!P._meleeT0) P._meleeT0 = performance.now();
    P._meleeReal = (performance.now() - P._meleeT0) / 1000;
    const a = os.a; const clip = a.getClip && a.getClip(); const dur = clip ? clip.duration : 0;
    const atEnd = dur > 0 && a.time >= dur * 0.96;
    if ((s.atk <= 0 && (atEnd || a.paused || a.timeScale === 0 || P._meleeReal > 1.8)) || P._meleeReal > 2.2) {
      P.oneShot = null; P._meleeReal = 0; P._meleeT0 = 0;
      if (os.cb) { try { os.cb(); } catch (e) { /* ignore */ } }
      if (!P.oneShot) P.restoreBaseClip && P.restoreBaseClip();
    }
  }
  // v2.0 aim assist (opt-in: "Simple" control scheme or the Aim-assist slider; default off = unchanged gameplay).
  // Gently steers the camera toward the best target near the crosshair while firing/aiming; optional auto-fire when a visible enemy is under it.
  aimAssist(rdt) { stepAimAssist(this, rdt); }

  // lift (player only, AQG-146) = feet height + step: low obstacles (c.h) at or below it do not block, so you can stand on / cross over them
  moveCollide(p, dx, dz, r, lift) { const C = this.world.colliders; let nx = p.x + dx, nz = p.z + dz;
    const L = Math.hypot(dx, dz); if (L > r) { const n = Math.ceil(L / r); let hw = false; for (let k = 0; k < n; k++) hw = this.moveCollide(p, dx / n, dz / n, r, lift) || hw; return hw; } // sub-step: no tunnelling through thin props
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < C.length; i++) { const c = C[i]; if (c.skip || (lift != null && c.h != null && c.h <= lift)) continue; if (nx > c.x0 - r && nx < c.x1 + r && nz > c.z0 - r && nz < c.z1 + r) {
      const ox = Math.min(nx - (c.x0 - r), (c.x1 + r) - nx), oz = Math.min(nz - (c.z0 - r), (c.z1 + r) - nz);
      if (ox < oz) nx = nx - (c.x0 + c.x1) / 2 < 0 ? c.x0 - r : c.x1 + r; else nz = nz - (c.z0 + c.z1) / 2 < 0 ? c.z0 - r : c.z1 + r; } }
    const hitWall = Math.abs(nx - p.x - dx) + Math.abs(nz - p.z - dz) > 1e-4; p.x = nx; p.z = nz; return hitWall; }
  // v1.4 arcade handling: smoothed speed-sensitive steering, high grip, auto-straighten, gentle bumps
  updateTruck(dt) { const T = this.truck, I = this.input, D = this.drv || (this.drv = {}); const p = T.g.position; const R = stepVehicle(T, I, D, dt, { move: (fx, fz) => this.moveCollide(p, fx, fz, 1.3), onHit: (sp) => { if (sp > 8) { this.shake(.2); this.audio.crash(); this.carAlarm(p); } } }); const brk = R.brk, sp = R.sp; T.g.rotation.y = T.head; ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'].forEach(n => { const w = T.g.getObjectByName(n); if (w) { w.rotation.x = T.spin; if (n.includes('front')) w.rotation.y = -T.st * .45; } });
    { const kind = this._truckKind(); const pos = { x: p.x, y: 1, z: p.z }; const rpm = Math.min(1, sp / 17); const thr = (D.gas ? 1 : 0) || rpm * .25; const brkAmt = (brk && T.v > 3) ? Math.min(1, sp / 12) : 0; const skidAmt = Math.abs(T.st || 0) * sp / 30; try { if (this.audio.vehEngine) this.audio.vehEngine('story', { on: true, kind, rpm, throttle: thr, brake: brkAmt, skid: skidAmt, pos, local: true }); else { this.audio.engine(true, rpm); this.audio.tires && this.audio.tires(true, skidAmt + brkAmt); } } catch (e) { this.audio.engine(true, rpm); } if (this.input && this.input.keys && this.input.keys.KeyK) { if (!this._hornK) { this._hornK = 1; this._honkTruck(); } } else this._hornK = 0; }
    this.alive().forEach(z => { const d = z.root.position.distanceTo(p); if (d < 2.1) { if (sp > 3.5) { const dir = z.root.position.clone().sub(p).setY(0).normalize(); this.damageZ(z, 200, dir, { boom: true }); this.shake(.2); this.hitstop = .03; this.audio.thud(); T.v *= .95; } else { z.st = 'chase'; } } });
    this.player.root.position.copy(p); this.updateTruckCol(); }
  /** AQG-141: first wall t (0..1) along a ground segment, -1 if clear (world colliders: house walls, doors, fences, buildings, cars) */
  wallHit(x0, z0, x1, z1) { return segHitList(this.world && this.world.colliders, x0, z0, x1, z1); }
  losClear(x0, z0, x1, z1) { return this.wallHit(x0, z0, x1, z1) < 0; }
  updateZ(dt) { const P = this.player, pp = this.isDriving() ? this.truck.g.position : P.root.position; const Z = this.zombies;
    tickKindFx(this.scene, dt, pp, (n, from) => this.hurt(n, from), this.audio, !!(this.truck && this.truck.driving), (x0, z0, x1, z1) => segHitList(this.world && this.world.colliders, x0, z0, x1, z1, 0, true)); /* AQG-141: acid splats on walls */
    if (this.flames) for (const f of this.flames) if (f.life > 0) { f.life -= dt; f.s.position.addScaledVector(f.v, dt); f.s.scale.multiplyScalar(1 + dt * 2.5); if (f.life <= 0) f.s.visible = false; }
    for (const z of Z) if (z.burn > 0 && !z.dead) { z.burn -= dt; if (Math.random() < dt * 10) { const p = z.root.position.clone(); p.y = rnd(.4, 1.6) * z.scale; this.flameAt(p, 1); } if ((z.burnTick = (z.burnTick || 0) - dt) <= 0) { z.burnTick = .3; this.damageZ(z, z.boss ? 6 : 14, V3(0, 0, 1), { flame: true }); } if (z.mat.userData.u.uShirt && !z.boss) z.mat.userData.u.uShirt.value.lerp(new THREE.Color('#151010'), dt); }
    this.rFxTick(dt); for (let i = 0; i < Z.length; i++) { const z = Z[i]; const zp = z.root.position;
      if (z.dead) { z.deadT += dt; if (z.deadT < 2.5) { for (let j = 0; j < Z.length; j++) { const o = Z[j]; if (o === z || !o.dead) continue; const op = o.root.position, ex = zp.x - op.x, ez = zp.z - op.z, e2 = ex * ex + ez * ez; if (e2 < .64) { const e = Math.sqrt(e2) || .01, push = (.8 - e) * Math.min(1, dt * 4); this.moveCollide(zp, (e2 > 1e-4 ? ex / e : Math.cos(z.id)) * push, (e2 > 1e-4 ? ez / e : Math.sin(z.id)) * push, .3); } } }
        if (z._sink) { z.vel.set(0, 0, 0); } else if (z.vel.lengthSq() > .01) { const y0 = zp.y; this.moveCollide(zp, z.vel.x * dt, z.vel.z * dt, .3); zp.y = y0 + z.vel.y * dt; z.vel.y -= 14 * dt; if (zp.y < 0) { zp.y = 0; z.vel.y = 0; } z.vel.x *= .9; z.vel.z *= .9; }
        if (!z._deadHeld) {
          z.mixer.update(dt);
          const a = z.cur; const dur = a && a.getClip ? a.getClip().duration : 2;
          const done = !a || a.paused || (a.timeScale === 0 && a.time >= dur * .96) || z.deadT > Math.max(2.4, dur + .4);
          if (done && z.holdDead) z.holdDead();
        } else if (z.restoreDeadPose) z.restoreDeadPose();
        this.zBones(z);
        if (z._deadHeld && !z._seated && !z._sink) { z._seated = 1; try { this.seatOnGround(z); } catch (e) { /* ignore */ } }
        continue; }
      const toP = V3(pp.x - zp.x, 0, pp.z - zp.z); let d = toP.length();
      if (z.st === 'feast') { z.mixer.update(dt); if (Math.random() < dt * 8 && this.settings.gore) { const b = P.root.position.clone(); b.y = .3; this.blood(b, V3(rnd(-1, 1), .5, rnd(-1, 1)), 4, 2); } continue; }
      if (z.st === 'eat') { const det = this.state.crouch ? 4 : 7.5; if ((d < det && !this.cut) || z.hp < z.maxHp) { z.st = 'chase'; z.lk = 0; this.audio.at(zp).groan(.14, z); if (Math.random() < .5) this.audio.zAttack && this.audio.zAttack(.5, z); }
        z.mixer.update(dt); this.feedPose(z, dt, d, toP); continue; }
      if (z.st === 'eat' || z.st === 'idle') { const det = z.det ? (this.state.crouch ? z.det * .4 : z.det) : this.state.crouch ? 4 : (z.st === 'eat' ? 7 : 12); if (d < det && !this.cut || z.hp < z.maxHp || (z.hear && this.mT > 0 && d < 26)) { z.st = 'chase'; this.audio.at(zp).groan(.12, z); } if (z.st === 'idle' && !z.oneShot && !z.curName) z.play('Idle_Loop'); z.mixer.update(dt); if (z.st === 'idle') this.zBones(z); if (z.st === 'eat' && Math.random() < dt * .3) this.audio.at(zp).groan(.05, z); if (z.st === 'eat' && d < 16 && (z.eatT = (z.eatT ?? rnd(0, 2)) - dt) <= 0) { z.eatT = rnd(2.2, 3.4); this.audio.at(zp).eat(Math.max(.05, .55 * (1 - d / 16)), z); } continue; }
      if (z.raider && !z.boss) { this.raiderAI(z, d, toP, dt, zp); z.mixer.update(dt); this.zBones(z); continue; }
      if (z.boss) { this.updateBoss(z, d, toP, dt); z.mixer.update(dt); this.zBones(z); continue; }
      if (z.stun > 0) { z.stun -= dt; this.moveCollide(zp, z.vel.x * dt, z.vel.z * dt, .3); z.vel.multiplyScalar(.85); z.mixer.update(dt); this.zBones(z); continue; }
      // v1.9.4: zombies go for the nearest living human — Keem, raiders, or allies (allies are never killed)
      if ((z.tgT = (z.tgT || 0) - dt) <= 0) { z.tgT = rnd(.4, .7); z.tgt = null; if (!this.cut) { let bd = d * .95; for (const o of Z) { if (!o.raider || o.dead || o === z) continue; const q = o.root.position, e = Math.hypot(q.x - zp.x, q.z - zp.z); if (e < bd && e < 24) { bd = e; z.tgt = o; } }
          for (const k in this.npcs) { const n = this.npcs[k]; if (!n || n.isVictim || n.root.visible === false || !n.root.parent) continue; const q = n.root.position, e = Math.hypot(q.x - zp.x, q.z - zp.z); if (e < bd && e < 10) { bd = e; z.tgt = n; } } } }
      const tg = z.tgt && !z.tgt.dead && z.tgt.root.visible !== false ? z.tgt : null; if (tg) { toP.set(tg.root.position.x - zp.x, 0, tg.root.position.z - zp.z); d = toP.length(); }
      /* AQG-141 crouch stealth: a zombie that has not engaged yet does not sense a crouched player through a wall (ordinary roamers only; scripted hordes / waves still come) */
      const sneak = !tg && !z._eng && this.state.crouch && !z.playerHit && !this.stepData.hordeAll && !this.stepData.wave && (z.aggro || 0) < 60 && d > 2 && d <= z.aggro && !this.losClear(zp.x, zp.z, pp.x, pp.z);
      if (sneak || (d > z.aggro * (this.ws && this.ws.sil ? SIL_AGGRO : 1) && !this.stepData.hordeAll && !tg)) { if (!z.oneShot && !z.locoOn && !z.curName) z.play(z.runner ? 'Jog_Fwd_Loop' : 'Walk_Loop', { speed: z.runner ? 1.2 : (z.tank ? .48 : .62) }); z.mixer.update(dt); this.zBones(z); continue; }
      if (!tg) z._eng = true;
      if ((z.tank || z.spitter) && !tg) {
        const handled = tickSpecialZed(z, dt, { d, toP, zp, pp, driving: !!(this.truck && this.truck.driving), scene: this.scene, audio: this.audio, los: (ax, az, bx, bz) => this.losClear(ax, az, bx, bz),
          moveCollide: (dx, dz, r) => this.moveCollide(zp, dx, dz, r),
          hurtPlayer: (n, from) => this.hurt(n, from),
          knock: (from, force) => { knockFrom((p, dx, dz, r) => this.moveCollide(p, dx, dz, r), P.root.position, from, force); this.state.stun = Math.max(this.state.stun || 0, .28); },
          toast: (m, t) => this.toast(m, t), shake: (n) => this.shake(n) });
        if (handled) { z.mixer.update(dt); this.zBones(z); this.stepTrack(z, zp, 'z'); continue; }
      }
      if (z.cd > 0) z.cd -= dt;
      const bk = !!(this.bars && this.bars.blocks(zp.x, zp.z, zp.x + toP.x, zp.z + toP.z)); /* AQG-143: no punching through boards */
      if (d < 1.05 && !bk && (tg || !this.isDriving())) { if (z.cd <= 0) { z.cd = rnd(1.2, 1.8); z.play('Punch_Jab', { once: true, force: true, speed: .9, cb: () => { z.curName = ''; } }); z.hitAt = .35; } }
      else if (!z.oneShot) { toP.normalize(); let sx = toP.x * z.speed * dt, sz = toP.z * z.speed * dt;
        for (let j = 0; j < Z.length; j++) { if (j === i || Z[j].dead) continue; const o = Z[j].root.position; const ex = zp.x - o.x, ez = zp.z - o.z, e2 = ex * ex + ez * ez; if (e2 < .5 && e2 > 1e-4) { sx += ex / e2 * dt * .25; sz += ez / e2 * dt * .25; } }
        this.moveCollide(zp, sx, sz, .3); z.root.rotation.y = angLerp(z.root.rotation.y, Math.atan2(toP.x, toP.z), Math.min(1, dt * 6)); z.play(z.runner ? 'Jog_Fwd_Loop' : 'Walk_Loop', { speed: z.runner ? 1.2 : .62 }); }
      if (z.hitAt > 0) { z.hitAt -= dt; if (z.hitAt <= 0 && d < 1.45 && !bk) { if (tg && tg.raider) this.damageZ(tg, 14, toP.clone().normalize(), { ai: true }); else if (tg) { tg.root.position.addScaledVector(toP.clone().normalize(), .25); if (this.settings.gore && tg.skin) this.woundFrom(tg, zp, 'melee'); if (/nia/.test(tg.key || '') && Math.random() < .3 && this.audio.shout) this.audio.shout('nia_spot', false, tg.root.position); } else if (!this.isDriving() && this.losClear(zp.x, zp.z, pp.x, pp.z)) this.hurt((this.settings.qteEasy ? 6 : 11) * (z.meshyDmg || 1), zp); } } /* AQG-141: no bites through walls */
      if (Math.random() < dt * .08) this.audio.at(zp).groan(.06, z);
      z.mixer.update(dt); this.zBones(z); this.stepTrack(z, zp, 'z'); }
    try { this.trimCorpses(dt); } catch (e) { /* ignore */ } }
  // v1.4 feeding: kneel (Fixing_Kneeling) + procedural head-dip / tear / shake, bite-synced spurts, growing pool, look-up toward Keem
  feedPose(z, dt, d, toP) { const v = z.eat, gore = this.settings.gore, B = (n) => z.bone(n); const near = !this.cut && d < 14;
    if (!z._feedKneel) { if (!this.freezeClip(z, 'Fixing_Kneeling', 2.5)) this.freezeClip(z, 'Idle_Loop', 0); this.snapshotPose(z); z._feedKneel = 1; }
    else { const ka = z.actions && z.actions.Fixing_Kneeling; if (ka && (ka.timeScale || !ka.enabled || ka.getEffectiveWeight() < .9 || Math.abs(ka.time - 2.5) > .08)) this.freezeClip(z, 'Fixing_Kneeling', 2.5); this.restorePose(z); }
    z.lk = lerp(z.lk || 0, near ? clamp(1.4 - d / 10, 0, 1) : 0, Math.min(1, dt * 3));
    z.bt = (z.bt ?? rnd(0, 1.6)) - dt; if (z.bt <= 0 && z.lk < .55) { z.bt = rnd(1.1, 2.2); z.bite = .95; z.bitten = false; }
    let dip = 0, shake = 0, pull = 0; if (z.bite > 0) { z.bite -= dt; const k = 1 - z.bite / .95; dip = k < .4 ? k / .4 : Math.max(0, 1 - (k - .4) / .6);
      if (k > .4 && k < .8) { shake = Math.sin(k * 55 + z.id) * .32 * (1 - (k - .4) / .4); pull = Math.sin((k - .4) / .4 * Math.PI) * .6; }
      if (k > .42 && !z.bitten) { z.bitten = true; const vol = Math.max(0, .55 * (1 - d / 22)); if (vol > .02) { this.audio.at(z.root.position); (Math.random() < .55 ? this.audio.tear : this.audio.chew).call(this.audio, .6, z); }
        if (v && v.root) { v.jolt = 1; const hp = V3(); z.worldOf('DEF-head', hp); const vp = v.root.position; const sp = V3((hp.x + vp.x) / 2, .35, (hp.z + vp.z) / 2);
          if (gore) { this.blood(sp, V3(rnd(-.4, .4), 1, rnd(-.4, .4)), 9, 2.4, .55); if (Math.random() < .35) this.gib(sp, 1, '#4a0808'); if (Math.random() < .4) this.decal(vp.x + rnd(-.9, .9), vp.z + rnd(-.9, .9), rnd(.3, .6)); }
          if (v.pool) v.pool.userData.target = Math.min(3.8, v.pool.userData.target + .12); if (gore) { bloodyMouth(z, .5); setHandBlood(z, Math.min(1, (z.hb = (z.hb || .5) + .1))); const tw = v._wounds && v._wounds.list.find(w => w.kind === 'torn'); if (tw) { tw.R = Math.min(.2, tw.R + .008); tw.fresh = 1; syncWounds(v); } } } } }
    else if (Math.random() < dt * .25) this.audio.at(z.root.position).chew(.35, z);
    const lk = z.lk; let rel = 0; if (lk > .01) { rel = Math.atan2(toP.x, toP.z) - z.root.rotation.y; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); rel = clamp(rel, -1.3, 1.3); if (lk > .7) z.root.rotation.y = angLerp(z.root.rotation.y, z.root.rotation.y + rel, dt * .8); }
    const sp2 = B('DEF-spine.002'), sp3 = B('DEF-spine.003'), nk = B('DEF-neck'), hd = B('DEF-head');
    const bob = Math.sin((this.t + (z.id || 0)) * 3.2) * .03 + Math.sin((this.t + (z.id || 0)) * 5.8) * .015; // subtle chew bob; Fixing_Kneeling already has the kneel + hunch
    if (sp2) sp2.rotateX((.08 + dip * .1 + bob) * (1 - lk * .35)); if (sp3) sp3.rotateX((.1 + dip * .12 + bob * .6) * (1 - lk * .35));
    if (nk) { nk.rotateX(.05 + dip * .08 - lk * .15); nk.rotateY(rel * .25 * lk); }
    if (hd) { hd.rotateX(.04 + dip * .06 - lk * .12); hd.rotateY(rel * .25 * lk + shake * .15); }
    ['L', 'R'].forEach((s, i) => { const fa = B('DEF-forearm.' + s); if (fa) fa.rotateX(.08 + dip * .06); });
    if (z.noHead && hd) hd.scale.setScalar(.001); }
  // victims: struggle + scream + reach while alive, weaken (dying), then lie limp with the odd death-twitch; every bite jolts the body
  victimStruggle(n, dt) { if (!n.isVictim) return; this.holdVictimRoot(n); const a = n.actions && n.actions.Idle_Loop; if (a && (a.timeScale || a.time > .05 || !a.enabled)) this.freezeClip(n, 'Idle_Loop', 0);
    if (!n._restPose) { this.poseVictimRest(n); this.flattenLie(n); this.seatOnGround(n); this.snapshotPose(n); } else this.restorePose(n);
    const feeding = this.zombies.filter(z => !z.dead && z.st === 'eat' && z.eat === n);
    if (n.poolFix > 0) { n.poolFix -= dt; if (n.poolFix <= 0 && n.pool) { const h = V3(); n.root.updateMatrixWorld(true); n.worldOf('DEF-hips', h); if (Math.hypot(h.x - n.root.position.x, h.z - n.root.position.z) < 2.5) n.pool.position.set(h.x, n.pool.position.y, h.z); } }
    feeding.forEach((z, i) => this.placeFeeder(z, n, z.eatOff ?? i, feeding.length));
    const eaters = feeding.length;
    if (n.life === undefined) n.life = 1; if (eaters) n.life = Math.max(0, n.life - dt * eaters / 26); const L = n.life; n.jolt = Math.max(0, (n.jolt || 0) - dt * 2.5);
    n.struggle = L > .5 ? Math.max(.15, (n.struggle || .35) - dt * .03) : L > .12 ? .08 : 0;
    if (L <= .12) { n.tw = (n.tw ?? rnd(1, 3)) - dt; if (n.tw <= 0) { n.tw = rnd(1.8, 4.5); n.jolt = Math.max(n.jolt, .35); } }
    this.twitchVictim(n, n.struggle * (.4 + (n.jolt || 0) * .5));
    // keep the back on the street (torso only — a dipping hand must not lift the whole body)
    const gy = this.groundAt(n.root.position.x, n.root.position.z);
    const ty = this.torsoMinY(n); if (ty < 8 && Math.abs(ty - (gy + .03)) > .01) { n.root.position.y += (gy + .03) - ty; n.root.updateMatrixWorld(true); }
    n.screamT -= dt; if (n.screamT <= 0 && n.struggle > .35 && L > .5) { n.screamT = rnd(1.8, 3.5); const dd = n.root.position.distanceTo(this.player.root.position); if (dd < 30) { this.audio.at(n.root.position); if (Math.random() < .5) this.audio.shout(Math.random() < .5 ? 'npcf_scream' : 'npcm_scream', true, n.root.position); else this.audio.scream(.15); } } }
  // animation-synced footsteps (two footfalls per walk/jog/sprint cycle), surface by location, positional
  surfaceAt(x, z) { const K = this.world && this.world.KH; if (K && x > K.x0 && x < K.x1 && z > K.z0 && z < K.z1) return 'wood'; if (this.stepData && this.stepData.surface === 'wood') return 'wood'; if (this.world && this.world.flags && this.world.flags.indoor) return 'concrete'; // v1.9.52: hospital / lab floors
    if (Math.abs(x) < 7.8) return 'asphalt'; const M = this.world && this.world.mud; if (M) for (const m of M) { if ((x - m[0]) ** 2 + (z - m[1]) ** 2 < m[2]) return 'mud'; } return 'grass'; }
  stepTrack(c, pos, who) { const a = c.cur; if (!a || !/Walk|Jog|Sprint|Run|Crouch_Fwd|Shuffle/.test(c.curName)) { c._ph = -1; return; } const cl = a.getClip(); const ph = (a.time / cl.duration) % 1; const prev = c._ph ?? -1; c._ph = ph;
    if (prev < 0) return; const hit = (prev < .02 && ph >= .02) || (prev < .52 && ph >= .52) || (ph < prev && ph >= .02); if (!hit) return;
    if (who !== 'p' && this.audio.dist(pos) > 28) return; const surf = this.surfaceAt(pos.x, pos.z); const run = /Jog|Sprint|Run/.test(c.curName);
    this.audio.footstep(surf === 'wood' ? 'wood' : surf === 'grass' ? 'grass' : surf === 'mud' ? 'mud' : surf === 'concrete' ? 'concrete' : 'asphalt', pos, who === 'p' ? (this.state.crouch ? .14 : run ? .5 : .32) : who === 'z' ? .4 : .3, who); }
  carAlarm(p) { if (this.alarm || !this.audio.loopAt) return; const q = { x: p.x, y: 1, z: p.z }; const s = this.audio.loopAt('alarm_loop', q, .55, { ref: 4, maxD: 80 }); if (!s) return; this.alarm = s; setTimeout(() => { try { s.stop(); } catch {} this.alarm = null; }, 9000); }
  chatter(dt) { if (this.cut || this.dying || !this.audio.ctx) return; this.chatT = (this.chatT ?? 8) - dt; if (this.chatT > 0) return; this.chatT = rnd(9, 18);
    if (this.audio.ctx.currentTime < (this.audio.vEnd || 0)) return; const pp = this.player.root.position; const near = this.alive().filter(z => z.st === 'chase' && z.root.position.distanceTo(pp) < 12).length;
    const feeding = this.zombies.some(z => z.st === 'eat' && z.lk > .4); const N = Object.values(this.npcs).filter(n => !n.isVictim && n.root.visible !== false && n.root.position.distanceTo(pp) < 18);
    const pick = (k) => this.audio.shout(k, false);
    if (this.isDriving()) return pick('keem_drive'); if (feeding && !this._scared) { this._scared = 1; return pick('keem_scared'); } if (near >= 2) return pick(Math.random() < .7 ? 'keem_combat' : 'marcus_shout');
    if (N.length) { const n = N[Math.floor(Math.random() * N.length)]; const k = /nia/.test(n.key || n.lookKey || '') ? 'nia_chat' : /marcus|dad/.test(n.key || n.lookKey || '') ? 'marcus_chat' : Math.random() < .5 ? 'npc_chat' : 'npcf_chat'; return this.audio.shout(k, false, n.root.position); }
    if (Math.random() < .3) pick(Math.random() < .5 ? 'npc_chat' : 'npcf_chat'); }
  zBones(z) { const b = z.bones; if (!z.dead) { // zombie posture: arms reaching, head lolled (also during punch/hit so a one-shot missing arm tracks cannot leave a T-pose)
      poseKindBones(z, this.t); }
    if (z.meshy === 'crawler') { try { poseMeshy(z); } catch (e) { /* crouch */ } }
    if (z.noHead && b['DEF-head']) b['DEF-head'].scale.setScalar(0.001); if (z.noArm && b[z.noArm]) b[z.noArm].scale.setScalar(0.001); if (z.noLimbs) for (const n of z.noLimbs) { const bn = z.bone(n); if (bn) bn.scale.setScalar(0.001); } }
  updateBoss(z, d, toP, dt) { const zp = z.root.position; z.t = (z.t || 0) + dt; $('#bossb i').style.width = Math.max(0, z.hp / z.maxHp * 100) + '%';
    if (z.stun > 0) { z.stun -= dt; return; }
    // v1.9.6: big bosses give the player aim windows: back off after a slam/charge or every ~12% HP lost, wind up before charging, and don't hug Keem
    if (z.lastHp == null) z.lastHp = z.hp; if (!z.mode && z.lastHp - z.hp > z.maxHp * .12) { z.lastHp = z.hp; z.mode = 'back'; z.mt = 1.6; }
    if (z.mode === 'back') { z.mt -= dt; const n = toP.clone().normalize(); z.root.rotation.y = angLerp(z.root.rotation.y, Math.atan2(n.x, n.z), dt * 6); if (d < 9) this.moveCollide(zp, -n.x * z.speed * .8 * dt, -n.z * z.speed * .8 * dt, .6); z.play('Walk_Loop', { speed: -.5 }); if (z.mt <= 0) { z.mode = 'pause'; z.mt = 1.1; } return; }
    if (z.mode === 'pause') { z.mt -= dt; const n = toP.clone().normalize(); z.root.rotation.y = angLerp(z.root.rotation.y, Math.atan2(n.x, n.z), dt * 4); z.play('Idle_Loop'); if (z.mt <= 0) { z.mode = null; z.cd = Math.max(z.cd, .8); } return; }
    if (z.mode === 'wind') { z.mt -= dt; const n = toP.clone().normalize(); z.root.rotation.y = angLerp(z.root.rotation.y, Math.atan2(n.x, n.z), dt * 6); z.play('Idle_Loop'); if (z.mt <= 0) { z.mode = 'charge'; z.mt = 1.3; z.hitP = false; z.play('Sprint_Loop', { force: true }); this.toast('CHARGE — ROLL!', 0.8); } return; }
    if (z.mode === 'slam') { z.mt -= dt; z.ring.scale.setScalar(1 + (0.9 - z.mt) * 3); if (z.mt <= 0) { z.mode = null; this.scene.remove(z.ring); this.shake(.7); this.audio.thud(); this.audio.boom(); if (d < 3.4 && this.losClear(zp.x, zp.z, this.player.root.position.x, this.player.root.position.z)) this.hurt(28, zp); z.cd = 2; z.mode = 'back'; z.mt = 1.4; } return; }
    if (z.mode === 'charge') { z.mt -= dt; const f = V3(Math.sin(z.root.rotation.y), 0, Math.cos(z.root.rotation.y)); if (this.moveCollide(zp, f.x * 9 * dt, f.z * 9 * dt, .6)) { z.mt = 0; z.stun = 1.2; this.shake(.5); this.audio.crash(); this.toast('He hit the wall — punish him!'); }
      if (d < 1.6 && !z.hitP && this.losClear(zp.x, zp.z, this.player.root.position.x, this.player.root.position.z)) { z.hitP = true; this.hurt(25, zp); } if (z.mt <= 0) { z.mode = 'back'; z.mt = 1.2; z.cd = 1.5; } return; }
    toP.normalize(); z.root.rotation.y = angLerp(z.root.rotation.y, Math.atan2(toP.x, toP.z), dt * 4); z.cd -= dt;
    if (z.cd <= 0 && d < 3) { z.mode = 'slam'; z.mt = 0.9; z.play('Sword_Attack', { once: true, force: true, speed: .7, cb: () => z.curName = '' }); const ring = z.ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1.1, 32), new THREE.MeshBasicMaterial({ color: '#f22', transparent: true, opacity: .6, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.copy(zp).y = .06; this.scene.add(ring); return; }
    if (z.cd <= 0 && d > 7) { z.mode = 'wind'; z.mt = .8; this.audio.groan(.3, z); this.audio.roar && this.audio.roar(z); this.toast('He\'s winding up…', 0.7); return; }
    if (d > 2.4) { this.moveCollide(zp, toP.x * z.speed * dt, toP.z * z.speed * dt, .6); z.play('Walk_Loop', { speed: .55 }); } else z.play('Idle_Loop'); if (Math.random() < dt * .4) this.audio.groan(.2, z); }
  updateDying(dt) { const D = this.dying; D.t += dt; this.player.mixer.update(dt); if (D.z) { D.z.mixer.update(dt); }
    if (this.settings.gore && Math.random() < dt * 10) { const p = this.player.root.position.clone(); p.y = .4; this.blood(p, V3(rnd(-1, 1), 1, rnd(-1, 1)), 6, 3); if (Math.random() < .2) this.decal(p.x + rnd(-1, 1), p.z + rnd(-1, 1), 1); }
    if (D.t > .3 && !D.s1) { D.s1 = 1; this.screenSplat(); this.audio.splat(); } if (D.t > 1.2 && !D.s2) { D.s2 = 1; this.screenSplat(); this.audio.scream(.1); }
    if ((D.t > 2.6 || performance.now() - D.t0 > 4200) && !D.done) { D.done = 1; this.paused = true; this.onDeath && this.onDeath(); } }
  updateFX(dt) { const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3();
    for (let i = 0; i < this.pd.length; i++) { const d = this.pd[i]; if (d.life > 0) { d.life -= dt; d.v.y -= 12 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < .03) { d.p.y = .03; d.v.set(0, 0, 0); if (d.dec) { d.dec = false; this.decal(d.p.x, d.p.z, .35); } } if (d.life <= 0) d.p.y = -99; }
      { /* small streaks stretched along their flight, not balls */ const sp = d.v.length(), k = d.life > 0 ? d.s : 0; const T = this._pT || (this._pT = { z: V3(0, 0, 1), d: V3(), q: new THREE.Quaternion(), s: V3() }); if (sp > .15) T.q.setFromUnitVectors(T.z, T.d.copy(d.v).multiplyScalar(1 / sp)); else T.q.identity();
        M.compose(d.p, T.q, T.s.set(k * .14, k * .14, sp > .15 ? k * (.35 + Math.min(sp * .09, 1.2)) : k * .2)); this.parts.setMatrixAt(i, M); } }
    this.parts.instanceMatrix.needsUpdate = true;
    if (this.spurts) for (let i = this.spurts.length - 1; i >= 0; i--) { const q = this.spurts[i]; q.t -= dt; if (q.t <= 0) { this.spurts.splice(i, 1); continue; } if (Math.random() < dt * 22) { const p = V3(); q.z.worldOf(q.bone, p); this.blood(p, V3(rnd(-.3, .3), 1.4, rnd(-.3, .3)), 3, 3 * q.t, 1); } }
    for (let i = this.gibs.length - 1; i >= 0; i--) { const g = this.gibs[i]; g.life -= dt; if (g.m.position.y > .04 || g.v.y > 0) { g.v.y -= 14 * dt; if (g.big && g.m.position.y + g.v.y * dt < .08 && g.v.y < -2) { g.v.y *= -.3; g.v.x *= .5; g.v.z *= .5; g.r.multiplyScalar(.4); if (this.settings.gore) this.decal(g.m.position.x, g.m.position.z, .7); } g.m.position.addScaledVector(g.v, dt); g.m.rotation.x += g.r.x * dt; g.m.rotation.y += g.r.y * dt; } else { g.m.position.y = .04; } if (g.life <= 0) { this.scene.remove(g.m); if (g.m.pooled) (this._gibPool || (this._gibPool = [])).push(g.m); this.gibs.splice(i, 1); } }
    for (const b of this.booms) if (b.on) { b.t += dt; b.ball.scale.setScalar(1 + b.t * b.R * 1.6); b.ball.material.opacity = Math.max(0, 1 - b.t * 1.4); if (b.t > 1.2) { b.on = false; b.ball.visible = false; } }
    if (this._boomL && this._boomL.intensity > 0) this._boomL.intensity = Math.max(0, this._boomL.intensity - dt * 120);
    for (let i = this.grenadesLive.length - 1; i >= 0; i--) { const g = this.grenadesLive[i]; g.t -= dt; g.v.y -= 14 * dt; g.m.position.addScaledVector(g.v, dt); if (g.m.position.y < .06) { g.m.position.y = .06; g.v.multiplyScalar(.4); g.v.y = Math.abs(g.v.y) * .3; }
      if (g.t <= 0) { this.scene.remove(g.m); this.grenadesLive.splice(i, 1); this.explode(g.m.position.clone(), 6, 260); const tp = this.world.tanker.position; if (this.stepData.tankerHP > 0 && g.m.position.distanceTo(tp) < 8) this.stepData.tankerBoom = true; } }
    if (this.mT > 0) { this.mT -= dt; if (this.mT <= 0) { this.muzzle.visible = false; this.mLight.intensity = 0; } } if (this.trT > 0) { this.trT -= dt; if (this.trT <= 0) this.tracer.visible = false; } }
  // hides/shows every drawable child of the player rig for first person (restores each child's own visibility afterwards)
  setFPBody(on) { const P = this.player; if (!P) return; if (on) P.model.visible = false; if (!!this._fpBody === on) return; this._fpBody = on; for (const c of P.root.children) { if (on) { c.__fpv = c.visible; c.visible = false; } else if (c.__fpv !== undefined) { c.visible = c.__fpv; delete c.__fpv; } } if (!on) P.model.visible = true; }
  render(rdt) { const cam = this.camera, P = this.player, C = this.cam, I = this.input, T = this.truck;
    // camera
    I.lastLook = Math.hypot(I.look.x, I.look.y); { const _ls = scopeLookScale(!!C.fp, !!(this.state && this.state.aim), this.save && this.save.cur, 1); if (_ls !== 1) I.look.multiplyScalar(_ls); } C.yaw -= I.look.x; C.pitch = clamp(C.pitch - I.look.y, -1.1, 0.9); I.look.set(0, 0); this.aimAssist(rdt);
    const aim = this.state && this.state.aim; const ws = this.ws || {};
    if (this.cut || this.dying || (T && T.driving) || C.fp) this._camFollow = null;
    if (this.cut && this.cut.snap) { if (cam.fov !== this.cut.fov) { cam.fov = this.cut.fov || 62; cam.updateProjectionMatrix(); } cam.position.copy(this.cut.cam); this._lk = this.cut.look.clone(); cam.lookAt(this._lk); }
    else if (this.cut && this.cut.cam) { if (this.cut.fov && Math.abs(cam.fov - this.cut.fov) > .05) { cam.fov += (this.cut.fov - cam.fov) * Math.min(1, rdt * 3); cam.updateProjectionMatrix(); } /* v1.9.80: lerped cutscene shots may narrow the lens */ cam.position.lerp(this.cut.cam, Math.min(1, rdt * 3)); const lk = this.cut.look; this._lk = this._lk ? this._lk.lerp(lk, Math.min(1, rdt * 3)) : lk.clone(); cam.lookAt(this._lk); }
    else if (this.dying) { const p = P.root.position; const want = V3(p.x + Math.sin(this.t * .3) * 2.4, 1.1, p.z + Math.cos(this.t * .3) * 2.4); cam.position.lerp(want, rdt * 2); cam.lookAt(p.x, .4, p.z); }
    else if (T && T.driving) { const p = T.g.position; T.ch = T.ch == null ? T.head : angLerp(T.ch, T.head, Math.min(1, rdt * 3)); const kind = (T.g.userData && T.g.userData.kind) || 'truck'; const tint = (T.g.userData && T.g.userData.tint) || '#7a2218';
      if (C.driveFp && !this.photo) {
        const ck = setCockpitOn(T.g, true, kind, tint); updateCockpit(ck, { steer: -(T.st || 0) * .5, speed: T.v || 0, fuel: .7 });
        const eye = cockpitEyeWorld(ck, V3()); if (eye) cam.position.copy(eye);
        cam.rotation.order = 'YXZ'; cam.rotation.set(C.pitch * .65, T.head + Math.PI, 0); C.yaw = T.head + Math.PI;
      } else {
        try { setCockpitOn(T.g, false, kind, tint); } catch (e) { /* cockpit */ }
        const dd = 8.4 + Math.abs(T.v) * .12; const desired = V3(p.x - Math.sin(T.ch) * dd, 3.6, p.z - Math.cos(T.ch) * dd); cam.position.lerp(desired, Math.min(1, rdt * 4)); cam.lookAt(p.x + Math.sin(T.ch) * 6.2, 1.05, p.z + Math.cos(T.ch) * 6.2); C.yaw = T.ch + Math.PI;
      } }
    else if (this.rest && this.rest.seat && !C.fp) {
      const p = P.root.position;
      const K = this.world && this.world.KH;
      const inset = -.08;
      const inside = (x, z) => !K || (x > K.x0 + inset && x < K.x1 - inset && z > K.z0 + inset && z < K.z1 - inset);
      const hit = (x, z) => this.inCol(x, z, .22);
      const pull = (o, dir, far) => {
        // Only stop leaving the house; walls between the camera and the body are faded, not used to shove the lens in.
        for (let t = .5; t <= far + .01; t += .16) {
          const x = o.x + dir.x * t, z = o.z + dir.z * t;
          if (K && !inside(x, z)) return Math.max(1.55, t - .2);
        }
        return far;
      };
      const center = K ? { x: (K.x0 + K.x1) * .5, z: (K.z0 + K.z1) * .5 } : null;
      const t = pickRestCam(this.rest.seat, p.x, p.y, p.z, { hit, pull, inside, center, slot: this.rest.slot });
      const want = V3(t.cam.x, t.cam.y, t.cam.z);
      const look = V3(t.look.x, t.look.y, t.look.z);
      if (!this._restCamOn) { cam.position.copy(want); this._lk = look.clone(); this._restCamOn = true; }
      else { cam.position.lerp(want, Math.min(1, rdt * 5)); this._lk = this._lk ? this._lk.lerp(look, Math.min(1, rdt * 5)) : look.clone(); }
      cam.lookAt(this._lk);
      const st = this._camFollow || (this._camFollow = {});
      st.d = cam.position.distanceTo(V3(p.x, p.y + 1.3, p.z));
    }
    else if (C.fp) { cam.position.copy(P.root.position).setY(P.root.position.y + (this.state.crouch ? 1.04 : 1.52)); const f = V3(-Math.sin(C.yaw), 0, -Math.cos(C.yaw)); cam.position.addScaledVector(f, .14); // eye height, a touch forward of the (hidden) head
      cam.rotation.set(0, 0, 0, 'YXZ'); cam.rotation.order = 'YXZ'; cam.rotation.y = C.yaw; cam.rotation.x = C.pitch; }
    else { const hitDist = (origin, dir, far) => { const rc = this._camRc || (this._camRc = new THREE.Raycaster()); rc.set(origin, dir); rc.near = 0; rc.far = far; const h = rc.intersectObjects(this.shotWalls(), false)[0]; return h ? h.distance : far; };
      const st = this._camFollow || (this._camFollow = {});
      stepFollowCam({ cam, yaw: C.yaw, pitch: C.pitch, px: P.root.position.x, py: P.root.position.y, pz: P.root.position.z, aim, crouch: !!(this.state && this.state.crouch), dt: rdt, zoom: ws.zoom, state: st, hitDist }); }
    // first person (v1.9.17): hide the player's whole body (mannequin, avatar skin, head/hair/hat/face parts, held weapon) and use a tight near plane so nothing of Keem is ever in the view
    const fpOn = !!(C.fp && !this.photo && !this.cut && !this.dying && !(T && T.driving)); const cockpitOn = !!(C.driveFp && T && T.driving && !this.photo && !this.cut && !this.dying); this.setFPBody(fpOn); if (!fpOn) this.pushCamOutOfChars();
    const wantNear = cockpitOn ? .08 : (fpOn ? .06 : .12); if (cam.near !== wantNear) { cam.near = wantNear; cam.updateProjectionMatrix(); }
    { const fovT = cockpitOn ? CAM.cockpitFov : fpOn ? (aim ? clamp(CAM.aimFov / (ws.zoom || CAM.defaultZoom), CAM.minFov, CAM.maxFov) : CAM.fpFov) : (this.cut || (T && T.driving) ? (cam.fov || CAM.fov) : cam.fov);
      if (!(this.cut) && (fpOn || cockpitOn || (T && T.driving))) { const tgt = cockpitOn ? CAM.cockpitFov : fpOn ? (aim ? (this.save && this.save.cur === 'sniper' ? SNIPER_SCOPE_FOV : clamp(CAM.fpFov / ADS_ZOOM, 20, CAM.maxFov)) : CAM.fpFov) : CAM.fov; /* v1.9.279: sniper scope 17 deg, other guns ADS ~1.5x */ if (Math.abs(cam.fov - tgt) > .05) { cam.fov += (tgt - cam.fov) * Math.min(1, rdt * 12); cam.updateProjectionMatrix(); } } }
    // shake
    this.trauma = 0; // AQG-152: no camera shake offset is ever applied
    // viewmodel
    this._fpWallD = 99; this.vm.visible = !!(C.fp && !this.photo && !(T && T.driving) && !this.cut && !this.dying);
    if (this.vm.visible) {
      try { tintViewmodel(this.vm, this.player && this.player.look); } catch (e) { /* vm */ }
      const s = this.state; let walls = []; try { walls = this.shotWalls() || []; } catch (e) { walls = []; }
      const sniperScoped = !!(fpOn && aim && this.save && this.save.cur === 'sniper');
      updateViewmodel(this.vm, { dt: rdt, t: this.t, cam, moving: this.input.move.length(), aim, reload: s.reload || 0, atk: s.atk || 0, rate: this.ws && this.ws.rate, walls, shotT: s.shotT || 0 });
      if (sniperScoped) this.vm.visible = false; // inside the scope lens the view stays crystal clear
      // v1.9.279: big bright first-person muzzle flash right at the barrel tip
      if (this.muzzle) { const fpF = fpOn && this.mT > 0; this.muzzle.scale.setScalar(fpF ? 0.42 : 0.5); this.muzzle.material.depthTest = !fpF; this.muzzle.renderOrder = fpF ? 999 : 0; }
      this._fpWallD = this.vm.userData.wallD; this._fpPull = this.vm.userData.pull;
    }
    { const gw = WEAPONS[this.save && this.save.cur]; const paused = !!this.paused || document.body.classList.contains('atq-pause'); const tEl = document.getElementById('touch');
      if (I.tAim && (!fpOn || !(gw && gw.type === 'gun') || paused || this.dying || this.cut)) I.tAim = false;
      updateScopeUI({ input: I, show: !!(fpOn && gw && gw.type === 'gun' && !paused && tEl && !tEl.classList.contains('hidden')), aim: !!(fpOn && aim), sniperScoped: !!(fpOn && aim && this.save && this.save.cur === 'sniper'), shotT: this.state.shotT || 0 }); }
    this.rldSync(); $('#xhair').classList.toggle('hidden', !(WEAPONS[this.save?.cur]?.type === 'gun' || C.fp) || !!(T && T.driving) || !!this.cut || !!this.dying);
    // flashlight from chest
    const fl = this.flash; const fpos = P.root.position.clone(); fpos.y += 1.3; const fdir = V3(); if (this.photo && this.photo.fdir) fdir.copy(this.photo.fdir); else cam.getWorldDirection(fdir); if (T && T.driving) { fpos.copy(T.g.position).y += 1; fdir.set(Math.sin(T.head), -.1, Math.cos(T.head)); }
    // first person: the torch sits at the eye (slightly low/right) instead of the chest and dims as a wall gets close, so a wall in your face is not a blown-out white blob
    const fpT = fpOn && !(T && T.driving); if (fpT) { fpos.copy(cam.position); const rgt = V3(Math.cos(C.yaw), 0, -Math.sin(C.yaw)); fpos.addScaledVector(rgt, .02); fpos.y -= .04; } const wd = fpT ? this._fpWallD || 99 : 99; this._flI = lerp(this._flI == null ? 17 : this._flI, 17 * clamp(Math.pow(Math.max(wd, .05) / 2.5, 1.6) * (wd < 1.2 ? Math.pow(wd / 1.2, .85) : 1), .002, 1), Math.min(1, rdt * 30)); fl.intensity = this._flI; fl.angle = lerp(.42, .85, clamp((1.4 - wd) / 1.2, 0, 1));
    fl.position.copy(fpos).addScaledVector(fdir, fpT ? .85 : .3); fl.target.position.copy(fpos).addScaledVector(fdir, 10); fl.visible = !this.cut || this.cut.flash;
    // moon shadow follows
    const mp = P.root.position; this.moon.position.set(mp.x - 20, 40, mp.z + 14); this.moon.target.position.copy(mp); survivalDN(this, rdt || 0); // v1.9.52 Survival day/night (moves the sun/moon, sky, fog, lamps, torch)
    try { tickWater(rdt || 0, { camera: cam, renderer: this.renderer, scene: this.scene, dn: this.dnState, sun: this.moon, hemi: this.hemi, Q: this.Q, sky: this.world && this.world.env && this.world.env.sky }); } catch (e) { /* water */ }
    if (this.player && this.scene) { if (!this.faceL) { this.faceL = new THREE.PointLight('#ffe6cc', 0, 4.5, 1.6); this.faceL.castShadow = false; this.scene.add(this.faceL); } this.faceL.visible = true; this.faceL.intensity = this.cut ? 0.7 : 0; /* v1.9.10: face fill only in cutscenes (made the player glow white in play); keep the light in the scene so shaders are not recompiled */ const hp = this.cut && this.cut.look ? this.cut.look : this.player.root.position, hy = this.cut && this.cut.look ? hp.y + .25 : hp.y + 1.7, cp = cam.position; this.faceL.position.set(hp.x + (cp.x - hp.x) * .45, hy, hp.z + (cp.z - hp.z) * .45); }
    if (this.audio.listen) { const K = this.world && this.world.KH, c = cam.position; this.audio.listen(cam, !!((this.world.flags && this.world.flags.indoor) || (K && c.x > K.x0 && c.x < K.x1 && c.z > K.z0 && c.z < K.z1))); }
    try { glowUpdate(this); } catch (e) { if (!this._glowErr) { this._glowErr = 1; console.warn('glow', e); } }
    if (this.photo) photoApply(this); // v1.9.88 photo mode free camera
    if (!hasOverlayGL()) { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, cam); }
    if (this.running && !this.paused) this.hud(); }
  hud() { const s = this.save, w = WEAPONS[s.cur]; try { syncWeaponBar(); } catch (e) { /* ignore */ }
    $('#hpb i').style.width = (this.hp / this.maxHp * 100) + '%'; $('#hpTxt').textContent = `Health : ${Math.ceil(this.hp)}  ·  Lv ${s.level}  ·  $${s.cash}  ·  Med ${s.meds}${s.pages.length ? `  ·  Pages ${s.pages.length}/${TOTAL_PAGES}` : ''}`;
    this.rldSync();
    $('#ammoTxt').textContent = this.medHeld ? `Med kit  ·  x${s.meds | 0}  ·  ${this.medCh ? 'Healing +50' : 'Tap HIT to heal +50'}` : w.type === 'gun' ? `${w.name}  ·  Ammo : ${s.mags[s.cur] || 0} / ${s.ammo[w.ammo] || 0}${this.state.reload > 0 ? '  (reloading)' : ''}` : w.name;
    $('#grenN').textContent = s.grenades; { const gn = $('#grenN2'); if (gn) gn.textContent = s.grenades; } $('#tAtk').textContent = w.type === 'gun' && !this.medHeld ? 'FIRE' : 'HIT'; /* AQG-142: med kit in hand = the usual HIT label (layout untouched) */ $('#pages').textContent = '';
    $('#lowhp').style.opacity = this.dying ? 1 : clamp(1 - this.hp / this.maxHp * 2.2, 0, .9); const cb = $('#combo'); if (this.state.combo >= 2) { cb.textContent = `x${this.state.combo} COMBO`; cb.classList.add('on'); } else cb.classList.remove('on');
    try { document.body.classList.toggle('atq-rest', !!this.rest); } catch (e) { /* hud */ } const n = this.nearUse(); $('#prompt').textContent = n && !this.cut ? `${useGlyph()} ${n.label}` : (this.isDriving() ? 'GAS / BRAKE + ◀ ▶ · W/S + A/D · RT/LT' : '');
    if (this.boss) { $('#boss').classList.remove('hidden'); $('#bossb i').style.width = Math.max(0, this.boss.hp / (this.boss.maxHp || 1) * 100) + '%'; }
    // waypoint
    const wpE = $('#wp'); const tgt = this.wpTarget; if (tgt && !this.cut) { const v = V3(tgt[0], tgt[1] || 1.2, tgt[2]); const dist = v.distanceTo(this.player.root.position); const p = v.clone().project(this.camera); let x = (p.x * .5 + .5) * innerWidth, y = (-p.y * .5 + .5) * innerHeight; const behind = p.z > 1;
      if (behind) { x = innerWidth - x; y = innerHeight - 40; } [x, y] = clampHudMarker(x, y, 32, 28, 10); wpE.style.display = ''; wpE.style.left = x + 'px'; wpE.style.top = y + 'px'; wpE.querySelector('.d').textContent = fmtDist(dist);
      wpE.querySelector('.arr').textContent = behind ? '▼' : (dist < 3 ? '◆' : '▲'); } else wpE.style.display = 'none';
    this.mini(); }
  mini() { const c = $('#mini'), g = c.getContext('2d'), W = c.width, S = 1.4; const P = this.player.root.position; g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 1, 0, 7); g.clip(); g.fillStyle = 'rgba(10,20,14,.7)'; g.fillRect(0, 0, W, W);
    g.translate(W / 2, W / 2); g.rotate(this.cam.yaw); g.scale(1 / S, 1 / S); g.translate(-P.x, -P.z);
    g.fillStyle = '#3a4038'; g.fillRect(-5.5, -155, 11, 220); g.fillRect(-45, -0.5, 90, 9); g.fillStyle = '#1e3a4a'; g.fillRect(-200, -131, 400, 22); g.fillStyle = '#555'; g.fillRect(-5, -132, 10, 24);
    g.fillStyle = '#5a5248'; this.world.colliders.forEach(k => { if (k.x1 - k.x0 > 3 && k.x1 - k.x0 < 20 && k.z1 - k.z0 < 20) g.fillRect(k.x0, k.z0, k.x1 - k.x0, k.z1 - k.z0); });
    this.alive().forEach(z => { g.fillStyle = kindMinimapColor(z); g.beginPath(); g.arc(z.root.position.x, z.root.position.z, z.tank ? 2.1 : 1.4, 0, 7); g.fill(); });
    if (this.wpTarget) { g.fillStyle = '#7fd49a'; g.beginPath(); g.arc(this.wpTarget[0], this.wpTarget[2], 3, 0, 7); g.fill(); }
    g.restore(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(W / 2, W / 2 - 6); g.lineTo(W / 2 - 4, W / 2 + 4); g.lineTo(W / 2 + 4, W / 2 + 4); g.fill(); }
}
