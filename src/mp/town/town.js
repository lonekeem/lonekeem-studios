// Town assembly: renderer, lighting, player, camera, input, interactions (doors, loot, cars, shop), HUD and net events.
// Houses/streets live in map.js + building.js; cars.js / loot.js / zombies.js / gas.js are the props modules.
import { armSolve, camBlocked, shotClip, shotClipFarm } from './camcol.js';
import { useGlyph } from '../../ui/padnav.js';
import { hitChar, capsOf, updateAimPose, placeShotFx, muzzleWorld, aimRayFrom } from '../../game/aim.js';
import { goOnline, googleEnabled, getUser, getRole, signInGoogle, signOut } from '../online.js';
import { flushKills } from '../lifetime.js';
import { tnDeath } from '../tournament.js'; // Weekend Tournament: a real death ends the no-death streak
import { checkHTML, ensureCheckCss } from '../badges.js';
import { myStatus, sendChatChecked, flagChat, chatSeverity, AUTOKICK_NOTICE, recentChat, fileReport, deleteChat, listenStaff, emitStaff, isStaffRole, friendlyModError, staffBadges, formatBan, kickPlayer, mutePlayer } from '../mod.js';
import * as THREE from 'three';
import { loadBase, Avatar } from '../avatar.js';
import { dress } from '../dress.js';
import { normalize as normalizeLook } from '../look.js';
import { animate } from '../anim.js';
import { poseChair } from '../chair.js';
import { addSeat, byId, nearestSeat, occupy, release, slotWorld, applySit, applySleep, clearPose, besideSeat, playSit, playSleep, playStand, restLabel, HEAL_PS, pickRestCam, sleepYaw } from './rest.js';
import { stepMove, startRoll, tryJump, resetVertical, isAirborne, stepFollowCam, CAM } from '../../game/pctl.js';
import { photoOpen, photoApply, photoClose } from '../../game/photoMode.js'; // PHOTO-HOOK
import { updateScopeUI, scopeLookScale, SNIPER_SCOPE_FOV, ADS_ZOOM } from '../../game/scope.js'; // v1.9.279 CoD-style scope / ADS
import { makeViewmodel, setViewWeapon, updateViewmodel, attachViewmodel, tintViewmodel } from '../../game/viewmodel.js';
import { setCockpitOn, updateCockpit, cockpitEyeWorld } from '../../game/cockpit.js';
import { makeMotion, driveRemote, makeKeemChar } from '../motion.js';
import { bagCapOf, bagCapText, withShopBag } from '../../game/bags.js';
import { isKeemCustomLook } from '../keemCustom.js';
import { applyCosLook, cosStoryTints, lookCos, cleanEq as cosClean, itemOf as cosItem } from '../../game/cosItems.js';
import { createDogPack } from '../../game/guardDog.js'; // Loyal Survivor Dogs (your dog + other players' dogs) // AQG-121 Cosmetics Shop (jacket / hat / backpack + weapon skin ids on the look)
import { stampLook as stampPetLook } from '../../game/pets/save.js'; // PETS: pet id + name ride on the existing hello look
import { attachTownPets } from '../../game/pets/town.js'; // PETS
import { applyWeaponSkin } from '../../game/weaponSkins.js';
import { applyStoryTints, storyTints } from '../keemStory.js';
import { Net } from '../net.js';
import { buildTown, BOUNDS, TOWN, CAR_SPAWNS, BODIES, SPAWN, CFG, SPECIAL } from './map.js';
import { streamWilds, streamRadius, heightAt, slopeBlocked } from './wilds.js';
import { ITEMS, rollTable, Bag, DOOR_PRICE, ensureWeaponItem } from './loot.js';
import { attachArmorVisual } from '../../game/shopVisuals.js';
import { attachTownWeaponBar, detachWeaponBar, attachGameWeaponBar, syncWeaponBar } from '../../ui/weaponBar.js';
import { Car, loadCarModels, createCars, CAP, setCarNight, seatLocal } from './cars.js';
import { couplable } from './semi.js';
import { townWeather } from './weather.js';
import { townActivities } from './activities.js';
import { addGas, pumpNear, fillCan, gasActions } from './gas.js';
import { addLoot, updateLoot } from './loot.js';
import { createZombies } from './zombies.js';
import { createCombatFx, weaponFeel } from './combatFx.js'; // v1.9.196 combat feel
import { createWildlife } from './wildlife.js';
import { attachZedSync } from './zedSync.js';
import { prime, setLevel } from './lod.js';
import { Input, getSharedInput } from '../../game/input.js';
import { mulberry, angDiff, clamp } from './kit.js';
import { createGrassField } from './grassField.js';
import { hash } from './building.js';
import { CSS, el, drawGauge } from './ui.js';
import { attachQuickChat, qcVoiceOf, setQcVoice } from './quickchat.js';
import { attachDanceWheel } from './dancewheel.js';
import { voicesFor, bodyGender, keemLocked, voiceOf, KEEM_VOICE } from '../voices.js';
import { attachWorldMap } from './worldmap.js';
import { allRoads } from './roads.js';
import { AudioSys } from '../../audio.js';
import { weaponMesh } from '../../game/chars.js';
import { mountHeld } from '../../game/hands.js';
import { holdIdleClip, alignHeldPistols } from '../../game/holdPose.js';
import { WEAPONS, writeSave, ARMOR, armorAbsorb } from '../../game/data.js';
import { wbStat, wbSil, applySuppressor, SIL_NOISE } from '../../game/workbench.js'; /* AQG-114 Weapon Workbench */
import { onAppLeave, onAppReturn } from '../../bgPause.js';
import { townDayNight, clockText, TOWN_CYCLE } from './townNight.js';
import { attachHorde, zombieCaps } from './horde.js'; // AQG-96 horde nights
import { attachNightBoss } from './nightboss.js'; // AQG-116 Nightfall pack: Night Runners + Armored Brute
import { attachWorldBoss } from './worldboss.js'; // AQG-142 timed World Boss events (Mega Brute / Infected Warden)
import { attachTownEvents } from './townEvents.js'; // TOWN-EVENTS hook: siren hordes, World Boss charge, plaza Bounty Board
import { attachSafehouse, readSafehouse } from './safehouse.js';
import { attachClanTurf } from './clanTurf.js'; // AQG-160 Clan Safehouses & Turf Defense
import { attachRevive } from './revive.js'; /* AQG-117 clanmate revive */
import { attachMedkit } from './medkit.js'; /* AQG-142 equippable med kits + teammate heals + world med kits */
import { attachZombieDrops } from './zombieDrops.js'; /* AQG-155 ammo / health drops from some dead zombies (like Story Mode) */
import { readFarmStash } from './farmStashCore.js'; /* AQG-113 Farm Storage Chest */
import { attachPvp } from './pvp.js'; /* AQG-105 PvP + loot boxes in online free roam */
import { attachSupplyDrop } from './supplyDrop.js'; /* AQG-115 air-dropped supply crates in online free roam */
import { attachVaults } from './vaults.js';
import { attachPropHunt, isPhRoom } from './propHunt.js'; /* Paint & Prop Hunt */ /* Locked Vaults & Secret Loot Rooms (Bank Vault, Police Armory, Hospital Supply Room) in online free roam */
import { attachInfection, isInfRoom } from '../infection/infection.js'; import { addXP as infAddXP } from '../../ui/ranks.js'; /* INFECTION mode (infection/infection.js) */
import { attachGunGame, isGgRoom } from '../gungame/gunGame.js'; /* GUN GAME: free-for-all ladder (src/mp/gungame/) */
import { attachTdm, isTdmRoom } from './tdm.js'; /* TDM: Team Deathmatch + Zombies */
import { attachFfa, isFfaRoom } from '../ffa/ffa.js'; /* Free-for-all (src/mp/ffa) */
import { attachTownChill } from './townChill.js'; /* Keem t1271u: street races + fishing + cooking */
import { attachItemTrade } from './itemTrade.js'; /* AQG-121 drop items on the ground + Safe Trade at Keem Family Farm */
import { attachTownTrade } from './townTrade.js'; import { attachTownCrews } from './townCrews.js'; /* HOOK town-social (Keem t1271u) */
import { attachFarm } from './farm.js'; /* AQG-98 Keem Family Farm (Safe Haven) */
import { PLACES as FARM_PLACES } from './islands.js';
import { attachStoryFree } from '../coop/storyFree.js'; // AQG-97 story missions in free roam
import { attachInfest } from './infest.js';
import { finalizeShells, updateShells, shellStats } from './shells.js';
import { towerMove, insideTower, toLocal } from './stairs.js';
import { patchCutaway, setCutaway, occludingWalls, makeRoomLights, updateRoomLights, INDOOR_CAM } from './indoor.js';
import { nameTagSprite, attachClanBadge } from '../clanBanner.js';
import { titleName } from '../../ui/weeklyCore.js'; // AQG-118 player titles
import { myLevel, badgeHTML } from '../../ui/ranks.js'; import { netLv } from '../../ui/rankCore.js'; // AQG-127 rank badges
import { resolveQuality, pixelRatioFor, shadowMapFor, markRendererBoot, armBootClear, normalizeQual, setSessionQualCap } from '../../game/quality.js';
import { writeMpCrumb, clearCrumb, devicePlat, noteMpCrash, mpCrashRecent, clearMpCrash } from '../../game/crumbs.js';
import { tickWater } from '../../game/water.js';
import { installMemPressure } from '../../game/memPressure.js';
import { createCarDamage } from './carDamage.js'; // AQG-153 zombies damage cars
import { createGov } from '../../game/perfGov.js';
import { attachVoiceChat } from '../voiceChat.js'; // AQG voice: P2P WebRTC voice chat + Mute / Block / Report
import { attachNetPill } from '../netPill.js'; // AQG-150: live server connection status pill (Good / Low / Bad / Offline)
import { isBlocked as vcBlocked } from '../blocklist.js';
import { dropCpuTextures } from '../../game/texMem.js';
import { installContextRecovery, recoverTextures, heartbeatBootClear, memSnap, hasOverlayGL, disposeRenderer } from '../../game/glRecover.js';
import { attachBarricades } from './barricades.js'; // AQG-143 board up any door / window
import { attachTownBase } from './townBase.js'; // AQG-172 co-op base building (hook)
import { flushClanPoints, cachedTagFor, lookupTags, cleanClanTag, clanPts } from '../clans.js'; // Keem t1064u: clan points + [TAG] in chat
import { applySeasonToScene } from './seasonTown.js';
import { getActiveSeason } from '../../game/seasons.js';

/** v1.9.211: take a nametag / bubble sprite out of the scene AND free its CanvasTexture + SpriteMaterial (retags, rank-ups and leaves used to leak one texture each) */
function rmTag(sp) { if (!sp) return; try { if (sp.parent) sp.parent.remove(sp); const m = sp.material; if (m) { if (m.map && m.map.dispose) m.map.dispose(); m.dispose && m.dispose(); } } catch (e) { /* gl */ } }
/** v1.9.211 (Online MP only): a dead player's body (mine or a remote one) lies there ~7.5 s, sinks smoothly into the ground over the last 1.5 s (same smoothstep as the zombies / Survival) and is hidden at 9 s; the moment they are alive again (respawn / revive) the height + visibility are restored at once. Downed-and-waiting-for-a-revive players are NOT faded. */
const PBODY_HOLD = 7.5, PBODY_GONE = 9;
function bodyFade(o, dead, dt, root, tag) {
  if (!o || !root) return;
  if (!dead) { if (o._dT) { o._dT = 0; try { root.position.y = o._y0; root.visible = true; if (tag) tag.visible = true; } catch (e) { /* gl */ } } return; }
  if (!o._dT) o._y0 = root.position.y;
  o._dT = (o._dT || 0) + dt;
  if (o._dT >= PBODY_GONE) { root.visible = false; if (tag) tag.visible = false; return; }
  if (o._dT > PBODY_HOLD) { const t = (o._dT - PBODY_HOLD) / (PBODY_GONE - PBODY_HOLD), k = t * t * (3 - 2 * t); root.position.y = o._y0 - k * 1.2; if (tag) tag.visible = false; }
}
function nameTag(text, clan, role, title, rk, rr) { return nameTagSprite(THREE, text, clan, role, title, rk, rr); } // AQG-212: rr = ranked badge synced over hello // AQG-127: optional rank badge (Lv + tier emblem) beside the title
const myLv = () => { try { return myLevel(); } catch (e) { return 0; } }; // AQG-118: optional title above the name

/* v1.9.77: the shared input shim used to be built inside enterTown, so its skipLine() closed over the first town visit and kept that whole town (~190 MB: scene, cars, renderer) alive for the rest of the session */
/* v1.9.77: same for the one-time audio-unlock listener (it was a closure inside the first town visit) */
function hookMpAudUnlock() { if (window.__mpAudHooked) return; window.__mpAudHooked = 1; const ul = () => { try { const a = window.__mpAud; if (!a) return; const vis = !document.hidden && document.visibilityState !== 'hidden'; if (a._bgSuspended && vis && a.resumeAll) a.resumeAll(); if (!a._bgSuspended) a.unlock && a.unlock(true); } catch (e) { /* ignore */ } }; ['touchstart', 'touchend', 'click', 'keydown', 'pointerup'].forEach(ev => addEventListener(ev, ul, { capture: true, passive: true })); }
let MP_SHIM = null, MP_INPUT = null; // v1.9.230: reused across town visits (Input binds its global listeners once) but kept off window, so exit() leaves no window.__ hooks behind
// v1.9.230: every window.__ hook a town visit sets; exit() deletes them all (each one is a closure that kept the old town alive into the next join)
const TOWN_HOOKS = ['__atqWbRefresh', '__atqPerf', '__atqGov', '__mpShim', '__mpInput', '__atqTexDrop', '__wx', '__wxSnap', '__dnP', '__atqAudLog', '__miniErr', '__dance', '__qc', '__atqNav'];
function mpShim(SET) { return { settings: SET, paused: false, state: { crouch: false }, skipLine() { /* no dialogue in MP */ }, onPause: null }; }
export async function enterTown({ look, onExit, room = 'town', solo = false, local = false, mission = null, ...opts } = {}) {
  try { look = withShopBag(look || {}); } catch (e) { /* bag */ }
  const cosNow = () => { try { const sv = (window.__atq && window.__atq.save) || JSON.parse(localStorage.getItem('atq3_save') || 'null'); return lookCos(sv); } catch (e) { return {}; } };
  try { const c = cosNow(); if (Object.keys(c).length) look.cos = c; else delete look.cos; } catch (e) { /* cosmetics */ } // AQG-121: only the short ids ride on the look (peers see them in the hello)
  try { stampPetLook(look); } catch (e) { /* PETS */ }
  let ACT = null; let MAP = null; let SH = null; let BAR = null; /* AQG-143 barricades */ let FARM = null; let PV = null; let SDR = null; let ITR = null; /* AQG-121 item drops + Safe Trade */ let RV = null; /* AQG-117 revive */ /* AQG-115 supply drops */ /* AQG-105 PvP */ /* AQG-98 family farm */ /* AQG-89 safehouse module (set after the world is up) */ // v1.9.66 free-roam jobs / dailies / safe house / horde night / tutorial (activities.js)
  let TTR = null, CRW = null; /* HOOK town-social (Keem t1271u) */
  let VLT = null; /* Locked Vaults & Secret Loot Rooms (vaults.js) */
  let CHILL = null; /* street races + fishing + cooking (townChill.js) */
  let PH = null; const PHON = () => !!(PH && PH.active()); /* Paint & Prop Hunt (propHunt.js) */
  let INFM = null; const INFON = () => !!(INFM && INFM.active()); /* INFECTION */
  let GG = null; const GGON = () => !!(GG && GG.active()); /* GUN GAME (src/mp/gungame/gunGame.js) */
  let TD = null; const TDON = () => !!(TD && TD.active()); /* TDM: Team Deathmatch + Zombies */
  let FFA = null; const FFAON = () => !!(FFA && FFA.active()); /* Free-for-all (ffa/ffa.js) */
  const MODEON = () => PHON() || INFON() || GGON() || TDON() || FFAON();
  const H = {}; // co-op mission hooks (src/mp/coop/coop.js fills them in; empty in free roam)
  let qcHook = null; let danceHook = null; let VC = null; let NP = null; let friendTap = null; /* AQG-150 server status pill; FRIENDS-PARTY Add Friend chip */
  try { window.__atq && window.__atq.showLoading && window.__atq.showLoading({ message: 'MULTIPLAYER', title: 'Quiet Falls' }); } catch (e) { /* ignore */ }
  if (!document.getElementById('mpt-css')) document.head.append(el('style', { id: 'mpt-css' }, CSS));
  // ---- DOM: the town canvas + panels live in the story's #stage; controls and HUD are the story game's own (v1.9.7 layout) ----
  const $q = q => document.querySelector(q); const root = el('div', { id: 'mpt' }); let canvas = el('canvas', { cls: 'main' }); canvas.style.background = '#050b08';
  const vig = el('div', { cls: 'vig' }); const gaugeC = el('canvas', { cls: 'gauge', width: 208, height: 140 });
  const dead = el('div', { cls: 'dead' }, el('div', {}, 'You were overrun'), el('div', { cls: 'cnt', style: 'font-size:34px;font-weight:700' }, '3'), el('div', { style: 'font-size:13px' }, 'Respawning at the street…'));
  const panel = el('div', { cls: 'panel' }); const pausePanel = el('div', { cls: 'pausep' });
  let wantUse = false, wantAlt = false, wantHit = false, hitHeld = false, chan = false, fp = false, driveFp = false, fpPitch = -0.12, lookPitch = -0.12, aimZoom = false; const drv = { gas: 0, brake: 0, l: 0, r: 0 };
  const SET = (() => { let q = {}; try { q = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {}; } catch (e) { /* ignore */ } return Object.assign({ ctl: 'twin', sens: 1, hand: 'right', stick: 'float', invertY: false, padSens: 1, padDead: .15, hudv2: false, assist: 0, autoFire: false }, q); })();
  addEventListener('atq:settings', () => { try { const q = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {}; for (const k of Object.keys(q)) SET[k] = q[k]; } catch (e) { /* ignore */ } }); // Settings -> Controls changes apply instantly in Quiet Falls
  // reuse the story game's own Input when the story game is loaded (one set of listeners on the shared buttons); else a standalone Input on a tiny shim
  try { if (window.__atq && window.__atq.evictStoryGame) window.__atq.evictStoryGame(); } catch (e) { /* evict story */ }
  try {
    const d = document.getElementById('dlg');
    if (d) d.classList.remove('on');
    const G0 = window.__atq && window.__atq.game;
    if (G0) { G0.dlgQ = []; G0.dlgCur = null; if (G0.audio && G0.audio.stopVoice) G0.audio.stopVoice(); }
  } catch (e) { /* leftover story subtitle */ }
  const G = window.__atq && window.__atq.game; const useG = !!(G && G.input); try { if (G && G.park && !G.running) G.park(); } catch (e) { console.warn('park story', e); } // v1.9.104: free the idle story game's GPU memory while the town runs (iPhone page restarts)
  if (useG && !G.state) G.state = { crouch: false };
  const shim = useG ? G : (MP_SHIM || (MP_SHIM = mpShim(SET))); if (!useG) shim.settings = SET; const oldPause = shim.onPause;
  const stage = $q('#stage'), hudEl = $q('#hud'), touchEl = $q('#touch'), driveEl = $q('#drive'), glEl = $q('#gl'); const hideIds = ['#pages', '#combo', '#boss', '#wp', '#skipObj', '#dlg']; const saved = [];
  const objEl = $q('#obj'), objHTML = objEl ? objEl.innerHTML : null; /* v1.9.72: the town writes its own banner into #obj; put the story's #objt/#objh back on exit */
  for (const q of hideIds) { const e = $q(q); if (e) { saved.push([e, e.style.display]); e.style.display = 'none'; } } glEl && (glEl.style.display = 'none');
  document.body.classList.add('mptown'); stage.classList.remove('hidden'); hudEl.classList.remove('hidden'); touchEl.classList.toggle('hidden', !(matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)); driveEl && driveEl.classList.add('hidden');
  const inp = useG ? G.input : (MP_INPUT = getSharedInput(shim));
  // small extra buttons in the same round style: Bag, Shop, Exit (second row under the story's grenade / swap / view / pause buttons)
  const hudr2 = el('div', { id: 'hudr2' }); const xb = (t, fn) => { const b = el('button', { cls: 'rb' }, t); b.addEventListener('click', e => { e.stopPropagation(); fn(); }); b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); hudr2.append(b); return b; };
  xb('Jobs', () => { if (ACT) ACT.openPanel(); }); xb('Bag', () => togglePanel('bag')); xb('Shop', () => openArmory()); xb('Doors', () => togglePanel('shop')); xb('Exit', () => exit()); hudEl.append(hudr2);
  root.append(canvas, vig, gaugeC, panel, pausePanel, dead); stage.append(root);
  /* v1.9.230 crash recovery: the last MP session on this device was killed (memory / graphics reset) -> this visit only runs one tier lower with the pixel ratio capped at 1.25 on phones. Never saved; changing Graphics in Settings lifts it. */
  /* v1.9.233: the real memory hogs are fixed, so recovery is gentle: after ONE crash the game keeps the player's graphics tier and only caps the phone pixel ratio at 1.1 (no blurry/flat look); only a repeat crash inside 30 min uses the old one-tier-lower mode. */
  const lowMem = mpCrashRecent(); const lowMemHard = !!(lowMem && (lowMem.n | 0) >= 2); if (lowMem) setSessionQualCap({ prMax: devicePlat() !== 'desktop' ? (lowMemHard ? 1.25 : 1.1) : 0, gentle: !lowMemHard, why: lowMem.why || 'crash' });
  const TQ = resolveQuality().Q;
  markRendererBoot(TQ.name);
  let renderer = new THREE.WebGLRenderer({ canvas, antialias: !!TQ.aa });
  let glLost = false, bindTownCanvas = null;
  /* v1.9.230 MP crash crumbs (mode 'mp'): 'play' every 10 s, 'contextlost' from this canvas. */
  let crumbWhy = 'play';
  const mpCrumb = (why) => { try { if (why) crumbWhy = why; let liveZ = null, deadZ = null; try { const zs = (Z && Z.zombies) || []; liveZ = zs.filter(z => !z.dead).length; deadZ = zs.length - liveZ; } catch (e) { /* zombies not built yet */ } const Qn = resolveQuality().Q; writeMpCrumb(renderer, crumbWhy, { qual: Qn && Qn.name, liveZ, deadZ, sm: Qn && Qn.shadows ? shadowMapFor(Qn) : 0 }); } catch (e) { /* crumb */ } };
  const townGlHooks = {
    name: 'town',
    qual: () => (resolveQuality().Q && resolveQuality().Q.name) || 'med',
    isAlive: () => !!(townOn && canvas.isConnected),
    shouldHold: () => !!(townOn && canvas.isConnected),
    onLost: () => { glLost = true; if (exit.done) return; /* exit() frees the GL context on purpose: not a crash */ try { mpCrumb('contextlost'); noteMpCrash('gl'); } catch (e) { /* crumb */ } },
    recover: () => { try { renderer.setSize(innerWidth, innerHeight, false); } catch (e) {} try { recoverTextures(renderer, scene); } catch (e) {} },
    rebuild: () => {
      if (!townOn || exit.done) return;
      const Qn = resolveQuality().Q || TQ;
      const oldR = renderer, oldC = canvas;
      const nextC = el('canvas', { cls: 'main' }); nextC.style.background = '#050b08';
      if (oldC && oldC.parentNode) oldC.parentNode.replaceChild(nextC, oldC);
      else root.prepend(nextC);
      try { if (oldC) { oldC.width = 1; oldC.height = 1; } } catch (e) { /* canvas */ }
      try { if (sun && sun.shadow && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } catch (e) { /* shadow */ }
      try { if (oldR) { if (oldR.renderLists && oldR.renderLists.dispose) oldR.renderLists.dispose(); oldR.dispose(); } } catch (e) { /* gl */ }
      canvas = nextC;
      renderer = new THREE.WebGLRenderer({ canvas, antialias: !!Qn.aa });
      renderer.setPixelRatio(pixelRatioFor(Qn)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = !!sunShadowCap && !!Qn.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      try { renderer.setSize(innerWidth, innerHeight, false); } catch (e) { /* size */ }
      if (bindTownCanvas) bindTownCanvas(canvas);
      installContextRecovery(canvas, townGlHooks);
      if (PGA) PGA.renderer = renderer;
      try { recoverTextures(renderer, scene); } catch (e) { /* tex */ }
      glLost = false; crumbWhy = 'play';
    },
    onRestored: () => { glLost = false; crumbWhy = 'play'; },
  };
  installContextRecovery(canvas, townGlHooks);
  renderer.setPixelRatio(pixelRatioFor(TQ)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = TQ.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); const FOG_FAR = TQ.fogFarTown || 105; scene.background = new THREE.Color('#aab5b8'); scene.fog = new THREE.Fog('#aab5b8', 28, FOG_FAR);
  const hemi = new THREE.HemisphereLight('#dfe8f0', '#59614a', 1.25); scene.add(hemi); const sun = new THREE.DirectionalLight('#ffeccc', 2.1); sun.position.set(36, 60, 28); sun.castShadow = TQ.shadows; sun.shadow.mapSize.set(shadowMapFor(TQ), shadowMapFor(TQ)); const sc = sun.shadow.camera; sc.left = sc.bottom = -34; sc.right = sc.top = 34; sc.near = 5; sc.far = 160; sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; scene.add(sun, sun.target);
  /* v1.9.233: the frame governor / memory guard used to flip renderer.shadowMap.enabled + sun.castShadow mid-game. That changes every material's shader key, so the whole town recompiled at once (a multi-second freeze on phones, ~60 new programs). Shadows now fade via shadow.intensity and the shadow pass simply stops updating: same look/cost win, zero recompiles. */
  let sunShadowCap = !!TQ.shadows; const setSunShadow = on => { if (!sunShadowCap) { renderer.shadowMap.enabled = false; sun.castShadow = false; return; } renderer.shadowMap.enabled = true; sun.castShadow = true; sun.shadow.intensity = on ? 1 : 0; renderer.shadowMap.autoUpdate = !!on; if (on) renderer.shadowMap.needsUpdate = true; };
  const cam = new THREE.PerspectiveCamera(58, 1, .1, TQ.camFar || 320); scene.add(cam);
  const townVm = makeViewmodel({ look: (() => { try { const j = look.cos && cosItem(look.cos.j); return j ? Object.assign({}, look, { jacket: j.av.c }) : look; } catch (e) { return look; } })() }); /* AQG-121: first-person sleeves match an equipped jacket / hoodie */ attachViewmodel(cam, townVm); townVm.visible = false;
  // v1.9.52: the sky dome now lives in townNight.js (day/night cycle)
  // v1.9.112: town uses the same quality presets as Story (Auto no longer forces Low on phones).
  const applyTownQuality = () => { const Q = resolveQuality().Q; markRendererBoot(Q.name); armBootClear(); renderer.setPixelRatio(pixelRatioFor(Q)); renderer.shadowMap.enabled = Q.shadows; sun.castShadow = Q.shadows; sunShadowCap = !!Q.shadows; sun.shadow.intensity = 1; renderer.shadowMap.autoUpdate = true; renderer.shadowMap.needsUpdate = true; const sm = shadowMapFor(Q); if (sun.shadow.map && sun.shadow.mapSize.x !== sm) { try { sun.shadow.map.dispose(); } catch (e) { /* ignore */ } sun.shadow.map = null; } sun.shadow.mapSize.set(sm, sm); if (scene.fog && scene.fog.far != null) scene.fog.far = Q.fogFarTown || 105; cam.far = Q.camFar || 320; cam.updateProjectionMatrix(); };
  try { if (window.__atq) window.__atq.applyTownQuality = () => { setSessionQualCap(null); /* v1.9.230: the player picked a quality: drop the low-memory cap */ applyTownQuality(); try { GOV.reset(resolveQuality().Q, resolveQuality().auto); } catch (e) { /* gov */ } }; } catch (e) { /* ignore */ } armBootClear();
  // AQG-103: frame cap + Auto quality drop (render only; net/reconnect untouched). memDrop mirrors installMemPressure's level.
  let memDrop = 0; const govK = { far: 1, fx: 1 };
  const applyGov = (L) => { const Q = resolveQuality().Q; const memCap = memDrop >= 2 ? 1 : memDrop >= 1 ? 1.15 : 9; renderer.setPixelRatio(Math.max(.55, Math.min(memCap, pixelRatioFor(Q) * L.pr))); const sh = !!Q.shadows && L.shadows && memDrop < 1; setSunShadow(sh); govK.far = L.far; govK.fx = L.fx; try { if (typeof WX !== 'undefined' && WX && WX.setFx) WX.setFx(L.fx); } catch (e) { /* wx */ } try { if (GF && GF.uniforms && GF.uniforms.uGR) { if (GF._gr0 == null) GF._gr0 = GF.uniforms.uGR.value; GF.uniforms.uGR.value = GF._gr0 * (L.fx < .6 ? .7 : 1); } } catch (e) { /* grass */ } };
  const GOV = createGov({ Q: TQ, auto: resolveQuality().auto, apply: (lv, L) => applyGov(L) });
  try { window.__atqPerf = () => Object.assign(GOV.stats(), { where: 'town', pr: renderer.getPixelRatio(), px: renderer.domElement.width * renderer.domElement.height, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, shadows: renderer.shadowMap.enabled }); window.__atqGov = GOV; } catch (e) { /* ignore */ }
  // ---- world ----
  const W = buildTown(scene, { hooks: [addGas, addLoot], TQ }); try { finalizeShells(W); } catch (e) { console.warn('[shells]', e && e.message); } const col = W.col; const bag = new Bag(26); bag.add('water', 1); bag.pref = 'fists'; // weapons + cash come from the shared Survival/story save via seedLoadout()
  // v1.9.173 (AQG-90): instanced grass blades around the camera (one draw call); scans the world for floors / roads / props so blades never grow through them
  let GF = null; try { GF = createGrassField({ scene, W, TQ, shadows: TQ.shadows }); if (GF) { GF.scan(W.root, 'root'); W.grassScan = (g) => GF.scan(g, g); W.grassUnscan = (g) => GF.unscan(g); } } catch (e) { console.warn('[grass]', e); GF = null; }
  let SEAS = null; try { SEAS = applySeasonToScene(scene, getActiveSeason(), { quality: TQ, W }); } catch (e) { console.warn('[seasons] town', e && e.message); } /* seasonal events: decorations + particles (src/game/seasons.js) */
  // v1.9.28 shared wallet: town cash IS the story/Survival cash (window.__atq.save), so loot earned anywhere pays for doors, guns and My Character items
  const AMMO_BAG = { light: 'ammo_light', shell: 'ammo_shell', rifle: 'ammo_rifle', bolt: 'ammo_bolt', fuel: 'ammo_fuel', gl: 'ammo_gl' };
  const seedLoadout = () => {
    const sv = window.__atq && window.__atq.save; if (!sv) return;
    try { bag.cap = bagCapOf(sv); } catch (e) { /* cap */ }
    bag.items.cash = Math.max(0, sv.cash | 0); if (!bag.items.cash) delete bag.items.cash;
    const inChest = (() => { try { return readSafehouse().chest || {}; } catch (e) { return {}; } })(); /* AQG-89: guns kept in the safehouse chest stay there */
    const inFarm = (() => { try { return readFarmStash().items || {}; } catch (e) { return {}; } })(); /* AQG-113: guns kept in the Farm Storage Chest stay there */
    for (const id of (sv.owned || [])) { if (inChest[id] > 0 || inFarm[id] > 0) continue; try { ensureWeaponItem(id); } catch (e) {} if (id && id !== 'fists' && ITEMS[id] && (ITEMS[id].gun || ITEMS[id].melee) && !bag.count(id)) (bag.give ? bag.give(id, 1) : bag.add(id, 1)); }
    for (const [k, bid] of Object.entries(AMMO_BAG)) { const n = (sv.ammo && sv.ammo[k]) | 0, have = bag.count(bid); if (n > have) bag.add(bid, n - have); }
    if ((sv.grenades | 0) > bag.count('grenade')) bag.add('grenade', (sv.grenades | 0) - bag.count('grenade'));
    if ((sv.meds | 0) > bag.count('medkit')) bag.add('medkit', (sv.meds | 0) - bag.count('medkit'));
    if ((sv.keycards | 0) > bag.count('keycard')) bag.give('keycard', (sv.keycards | 0) - bag.count('keycard')); // Locked Vaults keycards carry over
    if (sv.cur && sv.cur !== 'fists' && bag.count(sv.cur)) bag.pref = sv.cur;
    try { applyArmor(); } catch (e) { /* armor mesh may not be ready yet */ }
  };
  const syncBagToSave = () => {
    let tdHold = null; try { if (TD && TD.holdBag) tdHold = TD.holdBag(); } catch (e) { /* TDM bag */ } /* TDM: write the real bag, not the match loadout */
    const sv = window.__atq && window.__atq.save; if (!sv) { try { if (tdHold && TD && TD.releaseBag) TD.releaseBag(tdHold); } catch (e) { /* TDM */ } return; }
    sv.cash = bag.count('cash');
    sv.grenades = bag.count('grenade');
    sv.meds = bag.count('medkit');
    sv.keycards = bag.count('keycard');
    sv.ammo = sv.ammo || {};
    for (const [k, bid] of Object.entries(AMMO_BAG)) sv.ammo[k] = bag.count(bid);
    writeSave(localStorage, sv);
    try { if (tdHold && TD && TD.releaseBag) TD.releaseBag(tdHold); } catch (e) { /* TDM */ }
  };
  { const W$ = () => window.__atq && window.__atq.save; if (W$()) { seedLoadout(); const wt = setInterval(() => { if (W$()) try { syncBagToSave(); } catch (e) {} try { if (!running) clearInterval(wt); } catch (e) { /* town still loading */ } }, 400); } }
  const openArmory = () => {
    const api = window.__atq;
    if (api && api.openTownShop) {
      api.openTownShop(() => { seedLoadout(); try { applyShopBag(); } catch (e) { /* bag */ } try { if (bag.pref) equipWeapon(bag.pref); } catch (e) { /* bar may not be ready */ } try { syncWeaponBar(); } catch (e) {} });
    } else togglePanel('shop');
  };
  // containers (fridges, cabinets, dumpsters): no shadow casting (4 shadow-pass draws each for nothing visible)
  for (const c of W.containers) if (c.lid && c.lid.parent) c.lid.parent.traverse(m => { if (m.isMesh) m.castShadow = false; });
  // distance gating of small static props (draw-call budget): leaf objects of the freshly built world, shown within PROP_R of the player
  const gateList = []; { const PROP_R = 36; const bb = new THREE.Box3(), v = new THREE.Vector3(); const add = o => { if (o.isLight || o.isSprite || o.isCamera || o.name === 'viewmodel' || o.name === 'grass-blades' || (o.name && o.name.startsWith('static_'))) return; if (!o.isMesh && o.children.length > 20) { o.children.forEach(add); return; } try { bb.setFromObject(o); } catch (e) { return; } if (bb.isEmpty()) return; bb.getCenter(v); const r = bb.getSize(new THREE.Vector3()).length() / 2; if (r > 40) return; gateList.push({ o, x: v.x, z: v.z, r, hid: false }); }; scene.children.slice().forEach(add); gateList.R = PROP_R; for (const g of gateList) g.o.traverse(m => { if (m.isMesh && !m.isInstancedMesh && m.castShadow && g.r < 2.2) m.castShadow = false; }); }
  // online (Supabase Realtime) when reachable, otherwise solo (BroadcastChannel: other tabs of this browser only)
  const localNet = !!(solo || local || /^(w-test-|test-)/i.test(String(room || '')));
  const onl = localNet ? null : await goOnline(room); let online = !!onl;
  // v1.9.187: a dropped realtime connection never exits the town. A small banner says what is going on while the transport re-joins the same room by itself.
  let onNetOn = null, onNetOff = null;
  const netBan = (() => { let el = null, shownAt = 0, hideT = 0; const mk = () => { if (el) return el; el = document.createElement('div'); el.id = 'mpNetBanner'; el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:60;background:rgba(18,22,28,.88);color:#fff;font:600 13px/1.3 system-ui,sans-serif;padding:7px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.18);pointer-events:none;max-width:86vw;text-align:center;display:none'; document.body.appendChild(el); return el; };
    return { show(t, warn) { const e = mk(); clearTimeout(hideT); e.textContent = t; e.style.borderColor = warn ? 'rgba(255,170,90,.7)' : 'rgba(255,255,255,.18)'; e.style.display = 'block'; shownAt = shownAt || Date.now(); }, ok(t) { if (!el || el.style.display === 'none') return; el.textContent = t; el.style.borderColor = 'rgba(120,220,140,.7)'; clearTimeout(hideT); hideT = setTimeout(() => { if (el) el.style.display = 'none'; shownAt = 0; }, 1800); }, hide() { clearTimeout(hideT); if (el) { el.remove(); el = null; } } };
  })();
  const netReason = r => { r = String(r || ''); if (/heartbeat|CLOSED|TIMED_OUT|timed out/i.test(r)) return 'weak or busy connection'; if (/too many|rate|limit|tenant_events/i.test(r)) return 'too much game traffic'; if (/jwt|auth|token/i.test(r)) return 'sign-in expired'; if (/offline/i.test(r)) return 'no internet'; return r ? r.toLowerCase().slice(0, 60) : 'connection lost'; };
  let netLostAt = 0, netIv = 0;
  if (onl) {
    onl.transport.onstatus = (ok, st, why) => {
      const was = online; online = ok;
      if (ok) { if (netLostAt) { try { net.resumed(); } catch (e) { /* net */ } netBan.ok('Reconnected ✓'); } netLostAt = 0; clearInterval(netIv); netIv = 0; return; }
      if (!was && netLostAt) return; netLostAt = Date.now(); console.warn('[mp] connection lost:', st, why || '');
      clearInterval(netIv); netIv = setInterval(() => { if (online || !netLostAt) { clearInterval(netIv); netIv = 0; return; } const s = (Date.now() - netLostAt) / 1000; const r = netReason(onl.transport.reason || st); if (s < 1.5) return; if (s < 45) netBan.show('Reconnecting to your game… (' + r + ')'); else netBan.show("Still can't reach the game server (" + r + "). Retrying — check your Wi-Fi or signal.", true); }, 500);
    };
    // phone lost signal: say so right away instead of waiting for the heartbeat to time out; rejoin as soon as it's back
    onNetOn = () => { if (!online && onl.transport.rejoin) onl.transport.rejoin('online').catch(() => {}); };
    onNetOff = () => { try { if (onl.transport.ok) { onl.transport.reason = 'offline'; onl.transport._set(false, 'OFFLINE'); } } catch (e) { /* net */ } };
    try { addEventListener('online', onNetOn); addEventListener('offline', onNetOff); } catch (e) { /* ignore */ }
  }
  // AQG-112: friend room code chip (top centre) + pause row, with one-tap Copy Code
  const FRCODE = (() => { const m = /^code-(\d{4})$/.exec(String(room || '')); return m ? m[1] : null; })();
  let frChip = null, FR = null;
  const copyFriendCode = async (btn) => { if (!FRCODE || !FR) return; const ok = await FR.copyText(FRCODE); const old = btn.textContent; btn.textContent = ok ? 'Copied ✓' : 'Copy failed'; btn.classList.toggle('ok', ok); setTimeout(() => { btn.textContent = old; btn.classList.remove('ok'); }, 1600); };
  const friendRow = () => { const row = el('div', { cls: 'frrow' }); const cp = el('button', { cls: 'frcopy', type: 'button' }, 'Copy Code'); cp.addEventListener('click', e => { e.stopPropagation(); copyFriendCode(cp); }); row.append(el('span', { cls: 'frlbl' }, 'Friend room code'), el('b', { cls: 'frcode' }, FRCODE), cp); return row; };
  if (FRCODE) {
    FR = await import('../roomcode.js');
    frChip = el('div', { id: 'frChip', role: 'status' }); const cp = el('button', { cls: 'frcopy', type: 'button', 'aria-label': 'Copy room code ' + FRCODE }, 'Copy');
    cp.addEventListener('click', e => { e.stopPropagation(); copyFriendCode(cp); }); cp.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    frChip.append(el('span', { cls: 'frlbl' }, 'Room'), el('b', { cls: 'frcode' }, FRCODE), cp); root.append(frChip);
    // sit just under the top-centre location banner (#obj) so it never covers it
    const frPlace = () => { try { const o = $q('#obj'); let top = 52; if (o && o.offsetParent !== null && o.textContent.trim()) { const r = o.getBoundingClientRect(), rr = root.getBoundingClientRect(); if (r.height > 2 && r.top - rr.top < 120) top = Math.max(top, Math.round(r.bottom - rr.top + 6)); } frChip.style.setProperty('--frTop', top + 'px'); } catch (e) { /* place */ } };
    frPlace(); const frIv = setInterval(frPlace, 1000); frChip._iv = frIv;
    FR.holdCode(FRCODE);
  }
  const net = new Net(room, onl ? onl.transport : undefined); const LIVE_KEY = 'atq.mp.live'; const liveMark = () => { try { if (online || onl) localStorage.setItem(LIVE_KEY, JSON.stringify({ room, mission: mission || null, t: Date.now(), ver: window.ATQ_VER || '' })); } catch (e) { /* ignore */ } }; if (onl) liveMark(); const liveIv = onl ? setInterval(liveMark, 10000) : 0; /* v1.9.187: if the phone kills the page mid-game (memory / heat), the next launch offers to rejoin this room */ const clan = opts.clan || (look && look.clan) || (typeof window !== 'undefined' && window.__atqClanPreview) || null; net.me = { name: look.name || 'Survivor', look, clan, uid: null, role: null }; net.hello();
  /* v1.9.230 MP stability: zombie->player bites, zombie->car hits and run-over hits are summed per target for 60 ms and ride as ONE event (3+ player rooms stay under the realtime message limit) */
  const evQ = new Map(); let evQT = 0;
  const flushEvQ = () => { evQT = 0; const q = [...evQ.values()]; evQ.clear(); for (const e of q) { try { net.evt(e); } catch (err) { /* net */ } } };
  const evBatch = (key, e, merge) => { const cur = evQ.get(key); if (cur) { try { merge(cur, e); } catch (err) { /* merge */ } } else evQ.set(key, e); if (!evQT) evQT = setTimeout(flushEvQ, 60); };
  /* position sends thin out smoothly as the room fills: 10 Hz with 1-2 players, then n/20 s apart (3 = 6.7 Hz, 4 = 5 Hz, 5+ = 4 Hz floor) */
  const stIv = () => { const n = ((net.peers && net.peers.size) || 0) + 1; return n <= 2 ? .1 : Math.min(.25, n / 20); };
  /* MP crash crumbs: a 'play' snapshot every 10 s while in town (cleared on a normal exit) so the next launch uploads one when the phone killed the page */
  const townT0 = performance.now(); const crumbIv = setInterval(() => mpCrumb(), 10000); setTimeout(() => { if (!exit.done) mpCrumb(); }, 1500);
  const models = await loadCarModels(); const carMgr = createCars({ scene, W, models }); const cars = carMgr.cars; for (const c of cars) W.containers.push(c.cabin, c.trunk);
  // cars: no real shadow casting (10 meshes each in the shadow pass) -> one soft blob plane per car instead
  { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g2 = cv.getContext('2d'); const gr = g2.createRadialGradient(32, 32, 4, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.6, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64); const bt = new THREE.CanvasTexture(cv); const bm = new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, fog: false }); bm.polygonOffset = true; bm.polygonOffsetFactor = -2;
    for (const c of cars) { c.g.traverse(m => { if (m.isMesh) m.castShadow = false; }); const bl = new THREE.Mesh(new THREE.PlaneGeometry(c.L * .92 + .6, 2.5).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), bm); bl.position.y = .07; bl.renderOrder = 1; bl.name = 'blob'; c.g.add(bl); } }
  const carBy = id => cars.find(c => c.id === id);
  // AQG-99 hitch / unhitch by hand (and the same change applied from other players)
  const doHitch = (car, tr) => { if (tr) { if (!carMgr.couple(car, tr)) { toast('Line the cab up with the trailer first'); return; } try { aud.hitchClunk && aud.hitchClunk(carPos(car), 1); } catch (e) { /* aud */ } toast('Trailer hitched'); net.evt({ t: 'hitch', c: car.id, tr: tr.id, on: 1 }); }
    else { const t = carMgr.uncouple(car); if (!t) return; try { aud.hitchClunk && aud.hitchClunk(carPos(car), 0); aud.airBrake && aud.airBrake(carPos(car), .8); } catch (e) { /* aud */ } toast('Trailer unhitched'); net.evt({ t: 'hitch', c: car.id, tr: t.id, on: 0, x: Math.round(t.x * 100) / 100, z: Math.round(t.z * 100) / 100, ry: Math.round(t.ry * 1000) / 1000 }); } };
  const heavyAir = k => { const sp = Math.abs(k.v || 0), now = performance.now(); k._abMax = Math.max(k._abMax || 0, sp); try { if (sp < .5 && k._abMax > 3.6) { k._abMax = 0; aud.airBrake && aud.airBrake(carPos(k), 1); } else if (k.brk > .55 && sp > 3 && now - (k._abAt || 0) > 1500) { k._abAt = now; aud.airBrake && aud.airBrake(carPos(k), .45); } } catch (e) { /* aud */ } };
  const applyHitch = e => { const car = carBy(e.c), tr = carMgr.trailerBy(e.tr); if (!car || !tr) return; try { if (e.on) { if (tr.cab && tr.cab !== car) carMgr.uncouple(tr.cab); if (car.trailer && car.trailer !== tr) carMgr.uncouple(car); if (car.trailer !== tr) { tr.W = W; tr.hook(car, true); } } else { if (tr.cab) { tr.W = W; tr.unhook(); } if (Number.isFinite(e.x) && Number.isFinite(e.z)) { tr.x = e.x; tr.z = e.z; tr.ry = e.ry || tr.ry; tr.place(); } } aud.hitchClunk && aud.hitchClunk(carPos(car), e.on ? 1 : 0); } catch (err) { /* hitch */ } };
  const S = { roll: 0, atk: 0, atkHit: 0, vy: 0, y: 0, crouch: false, aim: false, shotT: 0, stun: 0, combo: 0, spd: 0 }; const startX = Number.isFinite(opts.x) ? opts.x : SPAWN.x, startZ = Number.isFinite(opts.z) ? opts.z : SPAWN.z; const me = { av: null, y: 0, x: startX, z: startZ, ry: SPAWN.ry, sp: 0, drv: null, hp: 100, swing: 0, dead: 0, hitCd: 0, prot: 0 }; const remotes = new Map();
  const mkAvatar = async (lk, { local: isLocal = false } = {}) => {
    const raw = lk ? Object.assign({}, lk, lk.acc ? { acc: Object.assign({}, lk.acc) } : {}) : {};
    const L0 = isLocal ? withShopBag(raw) : raw;
    const bare = !L0.exclusive && !L0.skin && !L0.v;
    const storyDefault = L0.exclusive === 'skin.keem_story' && !isKeemCustomLook(L0);
    let L = applyCosLook(L0, storyDefault || bare) || L0; /* AQG-121 equipped cosmetics laid over a copy of the look */
    if (!storyDefault && !bare) {
      try {
        const norm = normalizeLook(L);
        for (const k of ['exclusive', 'keemCustom', 'cos', 'sk', 'pt', 'wtitle', 'clan', 'voice', 'exact', 'outfit']) if (L[k] !== undefined) norm[k] = L[k];
        if (L.acc && L.acc.bag) norm.acc.bag = Object.assign({}, L.acc.bag);
        L = norm;
      } catch (e) { /* keep L */ }
    }
    /* v1.9.54: a look with no dress data shows Keem instead of an undressed base body. Customized Lone Keem uses the modular Avatar. */
    let av = null;
    if (storyDefault || bare) { try { av = await makeKeemChar(bare ? null : L); } catch (e) { console.warn('keem', e); } }
    if (!av) {
      const base = L.base || 'mp_m1';
      const tpl = await loadBase(base);
      av = new Avatar(tpl);
      try { dress(av, Object.assign({ base }, L, { exclusive: undefined })); } catch (e) { console.warn('dress', e); }
      try { av.motion = await makeMotion(av); } catch (e) { console.warn('motion', e); }
      if (L.exclusive === 'skin.keem_story') av.isKeem = true;
    }
    try { const { applyBackBag } = await import('../bagWear.js'); await applyBackBag(av, L); } catch (e) { console.warn('shop bag', e); }
    try { const tk = (storyDefault || bare) ? cosStoryTints(L.cos) : {}; if (Object.keys(tk).length && av.skin) applyStoryTints(av, { sk: Object.assign(storyTints(L), tk) }); av._cosSkin = (L.cos && L.cos.s) || null; av._cos = L.cos || null; } catch (e) { console.warn('cosmetics', e); }
    return av;
  };
  me.look = look;
  me.av = await mkAvatar(look, { local: true }); scene.add(me.av.root); try { attachClanBadge(me.av, clan, THREE); } catch (e) { console.warn('clan badge', e); } net.me.rk = myLv(); let myTag = nameTag(net.me.name, clan, net.me.role, null, net.me.rk); scene.add(myTag);
  // ---- bodies (persistent corpses, drawn by the zombies module if present) ----
  // sounds: the story game's AudioSys (samples + synth fallback); fails silent if audio is blocked
  const aud = (useG && G.audio) ? G.audio : (window.__atq && window.__atq.audio) || new AudioSys({ vol: .9, music: .5, sfxVol: 1, voiceVol: 1, voices: true }); // reuse the title's already-unlocked context when there is one (iOS) try { aud.init(); } catch (e) { /* no audio */ }
  aud.noKeem = !(look && look.exclusive === 'skin.keem_story'); // only the admin's Original Keem has Keem's voice (barks, grunts, breathing); every other character is silent
  window.__mpAud = aud; hookMpAudUnlock();
  try { aud.stopGameplay && aud.stopGameplay(); } catch (e) { /* ignore */ }
  try { aud.beginSession && aud.beginSession('town'); } catch (e) { /* ignore */ }
  try { aud.bedsFor && aud.bedsFor({ indoor: false, mood: 'day' }); } catch (e) { /* ambience only */ } // v1.9.52: outdoor town bed (light crickets + far horde)
  try { aud.rain && aud.rain(false); aud.beat && aud.beat(0); } catch (e) { /* ignore */ }
  // ---- cheap draw-call LOD: container/furniture lids only near the player, cars hidden far away, no shadows from small bits ----
  let perfAcc = 0; for (const c of W.containers) if (c.lid && c.lid.parent) c.lid.parent.traverse(o => { if (o.isMesh) o.castShadow = false; }); for (const c of cars) c.g.traverse(o => { if (o.isMesh && /wheel/.test(o.name)) o.castShadow = false; });
  const perfLOD = dt => { perfAcc += dt; if (perfAcc < .25) return; perfAcc = 0; { const ch = W.statics && W.statics.chunks; if (ch) for (const m of ch) { const bs = m.geometry.boundingSphere; if (!bs) continue; const d = Math.hypot(bs.center.x - me.x, bs.center.z - me.z) - bs.radius; m.visible = d < FOG_FAR * govK.far + 8; m.castShadow = m.userData.cs !== false && d < 34; } } for (const c of W.containers) { if (!c.lid || !c.lid.parent) continue; c.lid.parent.visible = Math.hypot(c.x - me.x, c.z - me.z) < 22; } for (const g of gateList) { const far = Math.hypot(g.x - me.x, g.z - me.z) - g.r > (g.r < 2.5 ? 30 : gateList.R); if (far && !g.hid && g.o.visible) { g.o.visible = false; g.hid = true; } else if (!far && g.hid) { g.o.visible = true; g.hid = false; } } for (const c of cars) { const d = Math.hypot(c.x - me.x, c.z - me.z); c.g.visible = d < (c.far || 62); if (!c.sm) { c.sm = c.g.children.filter(o => o !== c.m && o.name !== 'blob' && !o.userData.lt).concat(c.wheels || []); } const near = d < (c.nearR || 30); if (c.near !== near) { c.near = near; for (const o of c.sm) o.visible = near; } } for (const t of carMgr.trailers) t.lod(Math.hypot(t.x - me.x, t.z - me.z)); };
  // ---- zombie / corpse LOD (lod.js): decimated meshes by distance, only 2 full-detail zombies, corpses hidden far away ----
  const zOrder = []; const zombieLOD = () => { zOrder.length = 0; for (const z of Z.zombies) { const p = z.root.position; z._d = Math.hypot(p.x - me.x, p.z - me.z); if (!z._fc) { z._fc = 1; prime(z.root); z.root.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = true; }); } zOrder.push(z); }
    zOrder.sort((a, b) => a._d - b._d); let full = 0, sc = 0; for (const z of zOrder) { const d = z._d, prev = z._lv ?? 2; const hz = Z.hordeOn; /* AQG-96: on a horde night only the nearest 6 zombies get the full mesh (within 22 m); everyone else is decimated sooner */ const lv = hz ? (d < (prev === 0 ? 24 : 21) && full < 6 ? 0 : d < (prev <= 1 ? 46 : 42) ? 1 : 2) : (d < (prev === 0 ? 42 : 38) ? 0 : d < (prev <= 1 ? 78 : 72) ? 1 : 2); if (lv === 0) full++; if (z.dead) { const vis = z.root.visible, lim = vis ? 104 : 100; z.root.visible = d < lim; if (z.pool) z.pool.visible = z.root.visible; } const lb = z._lv; setLevel(z, lv); if (hz && !z.dead) { /* AQG-96: shadow pass is the expensive part of a crowd; only the 3 nearest full-mesh zombies within 16 m cast */ const want = lv === 0 && d < 16 && sc < 3; if (want) sc++; if (z._cs !== want || lb !== z._lv) { z._cs = want; z.root.traverse(o => { if (o.isSkinnedMesh) o.castShadow = want; }); } } else if (z._cs != null) { z._cs = null; z._lv = -2; } } };
  let lastGroan = 0; const zEvent = (ev, z) => { try { if (!aud.ctx) return; const p = z.root.position; if (ev === 'notice') { const n = performance.now(); if (n - lastGroan > 700) { lastGroan = n; aud.at(p).groan(.12, z); } } else if (ev === 'hurt') aud.at(p).zHurt && aud.zHurt(z, .5); else if (ev === 'kill') { aud.at(p).zDeath && aud.zDeath(z, .65); aud.at(p).squelch(.5); } else if (ev === 'thud') { aud.zedThud && aud.zedThud({ x: p.x, y: 0, z: p.z }); } } catch (e) { /* ignore */ } try { H.zev && H.zev(ev, z); } catch (e) { /* ignore */ } };
  const Z = await createZombies({ scene, W, camera: cam, bodies: BODIES, fogFar: 105, deadVisible: (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? 40 : 90), target: 12, deferSeed: true, getPlayers: () => { const out = [{ x: me.x, z: me.z, ly: me.ly, ry: me.ry, drv: !!(me.drv || me.ride), id: 'me', crouch: !!(shim && shim.state && shim.state.crouch) && !me.drv, spd: S.spd || 0 }, ...[...remotes.values()].filter(r => r.av).map(r => ({ x: r.x, z: r.z, ly: r.ly, id: r.id, drv: !!(r.drv || r.ride), crouch: !!r.crouchF, spd: r.spd || 0 }))]; /* AQG-141: crouch + speed drive zombie sight / hearing (crouch was always false here) */ try { const s = H.companion && H.companion(); if (s && s.st && s.st !== 'wait') out.push({ x: s.x, z: s.z, ry: s.ry || 0, id: 'npc', crouch: false }); } catch (e) { /* ignore */ } return out; }, onHitPlayer: (dmg, from) => { if (!from || from.id === 'me') hurt(dmg); else if (from.id) evBatch('zhp|' + from.id, { t: 'zhp', to: from.id, d: Math.round(dmg) }, (q, e) => { q.d += e.d; }); }, onHitCar: (dmg, from) => zombieHitsCar(dmg, from), onEvent: (ev, z) => zEvent(ev, z) });
  if (!mission && Z) { /* AQG-124: multiplayer free roam is harder: packs of 4-7, 2.5-3x the zombies at once, tougher bites. Story missions keep the old numbers. */
    Z.mpCap = (nm) => zombieCaps(resolveQuality().Q.name, 1 + [...remotes.values()].filter(r => r.av).length, (nm - 1) / .5, memDrop >= 2 ? .6 : memDrop >= 1 ? .8 : 1).now;
    Z.setTune(true); { const capPH = Z.mpCap; Z.mpCap = (nm) => MODEON() ? 0 : capPH(nm); } /* match modes: no town zombies while a round runs */ }
  const FX = createCombatFx({ scene, settings: () => shim.settings || SET }); // v1.9.196: local-only blood / sparks / camera punch / hit-stop
  let INF = null, ZED = null, WL = null, bedsIndoor = false, roomL = null; let DOGS = null; // Loyal Survivor Dogs pack (created once the zombies exist)
  let PETS = null, onPetChange = null; // PETS
  // ---- toasts / hurt ----
  let toastTm = 0; const toast = (m, sec = 1.8, kind) => { const e = $q('#toast'); if (!e) return; e.textContent = m; e.classList.toggle('wep', kind === 'wep'); e.classList.add('on'); clearTimeout(toastTm); toastTm = setTimeout(() => { e.classList.remove('on'); e.classList.remove('wep'); }, sec * 1000); };
  MAP = attachWorldMap({
    getW: () => W,
    getMe: () => me,
    getRemotes: () => {
      const out = [];
      for (const [id, r] of remotes) {
        const p = net.peers.get(id);
        out.push({ x: r.x, z: r.z, name: (p && p.name) || 'Survivor' });
      }
      // Local proof hook only (never sent to a real lobby).
      try { const extra = window.__atqMapPreviewPeers; if (Array.isArray(extra)) out.push(...extra); } catch (e) {}
      return out;
    },
    getCam: () => cam,
    getScene: () => scene,
    getHomes: () => (SH && SH.homes()) || [],
    drawHouse: (g, x, y, sz, c) => SH && SH.drawHouse(g, x, y, sz, c),
    getStory: () => (STORY && STORY.list()) || [],
    toast,
  });

  /* AQG-89: small clock in the top banner (#obj, never the locked #touch layout) + a 'Night in N min' heads-up before dark */
  const dnClockHTML = () => { try { const p = DN.phase(), Sx = DN.state; const night = Sx.nightK > .6; const left = (.75 - p) * TOWN_CYCLE / 60; const warnN = !night && p > .64 && p < .75; const hzA = !!(HD && HD.active()); const safe = night && SAFE_K.on && !hzA; return ` · <i class="dnclk${night ? ' n' : ''}${warnN ? ' w' : ''}">${night ? '🌙' : '☀️'} ${clockText(p)}${warnN && !hzA ? ` · Dark at ${clockText(.75)} (${Math.max(1, Math.ceil(left))} real min)` : ''}${safe ? ' · Safer here' : ''}</i>${HD ? HD.status() : ''}${NB ? NB.status() : ''}${CT ? CT.status() : ''}`; } catch (e) { return ''; } };
  const SAFE_K = { on: false, t: 0, pts: [] };
  const atFire = (x, z) => { if (FARM && FARM.safeAt(x, z)) return true; /* AQG-98: the farm counts as safe */ const F = WL && WL.fires; if (!F) return false; for (const f of F) if (f.placed && !f.bad && Math.hypot(f.x - x, f.z - z) < 9) return true; return false; };
  const inMySafe = (x, z) => { try { const b = insideB(x, z); if (!b || !b.cfg) return false; const mine = (SH && SH.myId && SH.myId()) || (ACT && ACT.state && ACT.state.safe); if (mine && b.cfg.id === mine) return true; return !!(SH && SH.ownedByAnyone && SH.ownedByAnyone(b.cfg.id)); } catch (e) { return false; } };
  function tickSafe(dt) { if ((SAFE_K.t -= dt) > 0) return; SAFE_K.t = .5; const night = (DN.state.nightK || 0) > .5; const pts = []; if (night) { if (!me.drv && me.dead <= 0 && (atFire(me.x, me.z) || inMySafe(me.x, me.z))) pts.push([me.x, me.z]); for (const r of remotes.values()) if (r.av && !r.drv && (atFire(r.x, r.z) || inMySafe(r.x, r.z))) pts.push([r.x, r.z]); } SAFE_K.pts = pts; SAFE_K.on = night && pts.length > 0 && pts[0][0] === me.x && pts[0][1] === me.z; }
  let HD = null; // AQG-96 horde nights (created after the day/night clock below)
  let NB = null; // AQG-116 Nightfall pack
  let WBX = null; // AQG-142 World Boss
  let TEV = null; // TOWN-EVENTS hook: siren hordes + boss charge + Bounty Board (townEvents.js)
  let CT = null; // AQG-160 Clan Safehouses & Turf Defense
  let STORY = null; // AQG-97 story survivors + missions in free roam
  if (Z) Z.safeNear = (x, z) => { if (HD && HD.active()) return false; /* horde night: a campfire or safehouse no longer thins the spawns */ for (const q of SAFE_K.pts) if (Math.hypot(q[0] - x, q[1] - z) < 85) return true; return false; };
  const DN = townDayNight({ scene, renderer, sun, hemi, cam, W, Z, toast, fogFar: FOG_FAR, fogK: () => govK.far, getMe: () => me }); // v1.9.52 day/night (wall clock = same sky for everyone online)
  if (!mission && Z) try { HD = attachHorde({ turfSpawn: (k) => (CT ? CT.hordeSpawn(k) : null), blocked: () => MODEON() || !!(STORY && STORY.lobbyBusy()) || !!(FARM && FARM.deliveryBusy && FARM.deliveryBusy()), DN, Z, getMe: () => me, getPlayers: () => [me, ...[...remotes.values()].filter(r => r.av)], toast, aud, root, payCash: (n, why) => { n = Math.round(n); bag.add('cash', n); try { syncBagToSave(); } catch (e) { /* wallet */ } toast(`+$${n} · ${why}`, 3); try { aud.play && aud.play('coins', { vol: .6, flat: true }); } catch (e) { /* sfx */ } } }); DN.hordeLock = () => !!(HD && HD.lock()); Z.localCap = () => (HD && (HD.active() || Z.tuned)) ? HD.capNow() : 99; /* AQG-124: a phone never builds more bodies than its own cap, day or night */ Z.drawCap = () => HD.drawCap(); } catch (e) { console.warn('[horde]', e); }
  if (!mission && Z) try { // AQG-116 Nightfall pack: Night Runners + one Armored Brute (boss) every night that is not a Horde Night; host-owned, rides in the zombie snapshot (`nb`)
    const nbReward = (r) => { try { const parts = []; if (r.cash) { bag.add('cash', r.cash); parts.push('$' + r.cash); } if (r.ammo) { const w = bag.best(), ws = w && WEAPONS[w.name], bid = AMMO_BAG[(ws && ws.ammo) || 'light'] || 'ammo_light'; bag.add(bid, r.ammo); parts.push(r.ammo + ' ammo'); } if (r.medkit) { bag.add('medkit', r.medkit); parts.push('medkit'); } if (r.grenade) { bag.add('grenade', r.grenade); parts.push('grenade'); } syncBagToSave(); toast(`+${parts.join(' · ')} · ${r.why}`, r.brute ? 4 : 1.6); try { aud.play && aud.play('coins', { vol: r.brute ? .6 : .35, flat: true }); } catch (e) { /* sfx */ } } catch (e) { /* wallet */ } };
    NB = attachNightBoss({ DN, Z, cam, getMe: () => me, getPlayers: () => [me, ...[...remotes.values()].filter(r => r.av)], getHd: () => HD, blocked: () => MODEON() || !!(STORY && STORY.lobbyBusy()) || !!(FARM && FARM.deliveryBusy && FARM.deliveryBusy()), toast, aud, root, myId: () => net.id, nameOf: (id) => { if (id === net.id) return (look && look.name) || (net.me && net.me.name) || 'You'; const p = net.peers && net.peers.get(id); return (p && p.name) || 'Survivor'; }, reward: nbReward, announce: (h) => { try { PV && PV.feedAdd && PV.feedAdd({ html: h, bounty: 1 }); } catch (e) { /* feed */ } } });
    Z.onMyKill = (z, o) => NB.onMyKill(z, o); Z.bruteMax = () => NB.state.maxHp || undefined;
  } catch (e) { console.warn('[nightboss]', e); }
  if (!mission && Z) try { // AQG-142 timed World Boss (host-owned, rides in the zombie snapshot as `wb`); online town + free roam, never in story missions
    WBX = attachWorldBoss({ Z, scene, getMe: () => me, getPlayers: () => [me, ...[...remotes.values()].filter(r => r.av)], isBusy: () => !!(HD && HD.active()) || !!(NB && NB.engaged()) || !!(TEV && TEV.active()), /* TOWN-EVENTS: a siren horde holds the World Boss (replaces wb.debug.setNext) */ blocked: () => MODEON() || !!(STORY && STORY.lobbyBusy()) || !!(FARM && FARM.deliveryBusy && FARM.deliveryBusy()), toast, aud, root, myId: () => net.id,
      nameOf: (id) => { if (id === net.id) return (look && look.name) || (net.me && net.me.name) || 'You'; const p = net.peers && net.peers.get(id); return (p && p.name) || 'Survivor'; },
      reward: (r) => { try { const mvp = !!(r.why && String(r.why).indexOf('top damage') >= 0); let cos = ''; try { const g = TEV && TEV.grantMatchRewards && TEV.grantMatchRewards({ mode: 'boss', won: true, mvp, cash: r.cash || 0, xp: 30, kills: 0, why: r.why || 'world boss' }); if (g && g.cosmetic && g.cosmetic.fresh) cos = g.cosmetic.name; else if (!(TEV && TEV.grantMatchRewards) && r.cash) bag.add('cash', r.cash); } catch (e2) { if (r.cash) bag.add('cash', r.cash); } /* TOWN-EVENTS: cash, XP and Charge Red go through grantMatchRewards */ const parts = []; if (r.cash) parts.push('$' + r.cash); if (r.ammo) { const w = bag.best(), ws = w && WEAPONS[w.name], bid = AMMO_BAG[(ws && ws.ammo) || 'light'] || 'ammo_light'; bag.add(bid, r.ammo); parts.push(r.ammo + ' ammo'); } if (r.medkit) { bag.add('medkit', r.medkit); parts.push('medkit'); } if (cos) parts.push(cos); syncBagToSave(); toast(`+${parts.join(' · ')} · ${r.why}`, 4); try { aud.play && aud.play('coins', { vol: .6, flat: true }); } catch (e) { /* sfx */ } } catch (e) { /* wallet */ } },
      announce: (h) => { try { PV && PV.feedAdd && PV.feedAdd({ html: h, bounty: 1 }); } catch (e) { /* feed */ } },
      grantTitle: (id) => import('../../ui/weekly.js').then(m => { const r = m.grantTitle(id, true); if (r && r.newly) setTimeout(() => { try { toast('Rare title unlocked · Boss Slayer · Weekly Challenges → Titles', 3.4); } catch (e) { /* toast */ } }, 2400); return r; }).catch(() => null),
      shake: (k) => { /* AQG-152: World Boss slam camera shake removed */ } });
  } catch (e) { console.warn('[worldboss]', e); }
  let lowQ = resolveQuality().Q.name === 'low';
  const WX = townWeather({ scene, renderer, cam, sun, hemi, W, aud, toast, dn: DN, low: lowQ }); try { for (const f of ['wx_thunder1', 'wx_thunder2']) aud.load && aud.load(f); } catch (e) { /* lazy */ } // v1.9.62 weather (wall clock = same for everyone)
  if (!mission) try { ACT = townActivities({ scene, W, Z, me, cars, bag, toast, aud, dn: DN, col, root, save: () => syncBagToSave(), insideB: (x, z) => insideB(x, z), cam, isSafe: () => SAFE_K.on, isSafeDoor: (D) => !!(SH && SH.isSafeDoor(D)), hasSH: !mission, hordeOn: () => !!(HD && HD.active()), hordeInfo: () => HD && HD.forecast(), nbBusy: () => !!(NB && NB.engaged()) }); } catch (e) { console.warn('[activities]', e); }
  installMemPressure({
    progCut: 340, // v1.9.233: the town legitimately uses ~190-230 shader programs with 6+ players; 200 tripped a quality cut on iPhones (no performance.memory there)
    renderer: () => renderer,
    dropQuality: (n) => {
      try {
        memDrop = Math.max(memDrop, n | 0);
        renderer.setPixelRatio(Math.min(pixelRatioFor(resolveQuality().Q) * GOV.L().pr, n >= 2 ? 1 : 1.15));
        if (n >= 1) setSunShadow(false);
        if (Z && Z.setTarget) Z.setTarget(Math.min(Z.target || 12, n >= 2 ? 8 : 10)); if (HD) HD.setCapScale(n >= 2 ? .6 : .8);
        if (W && W.streamWilds) W.streamWilds(me.x, me.z, n >= 2 ? 140 : 180);
      } catch (e) { /* ignore */ }
    },
    // v1.9.240: no setQual hook. Memory pressure only lowers this session (dropQuality); it never writes the saved Graphics setting.
  });
    const carSpot = new THREE.SpotLight('#fff1d6', 0, 34, .5, .5, 1.3); carSpot.castShadow = false; scene.add(carSpot, carSpot.target); // ONE real headlight beam for the car you drive (created up front: no shader recompiles)
  try { patchCutaway(W.M); roomL = makeRoomLights(scene); } catch (e) { /* indoor look */ }
  let PGA = null; /* PHOTO-HOOK: photo-mode camera adapter (set below); you take no damage while it is open */
  const hurt = (dmg) => { if (PGA && PGA.photo) return; if (me.dead > 0 || me.prot > 0 || S.roll > 0) return; if (PHON() || INFON()) return; /* INFECTION owns health; Prop Hunt: no zombie / PvP damage in the arena */ const ggHit = !!me._ggDmg; me._ggDmg = false; if (GGON() && !ggHit) return; /* GUN GAME: only match damage */ if (!ggHit && FARM && FARM.safeAt(me.x, me.z)) return; /* AQG-98: no damage inside the family farm */ const ab = !ggHit && armorAbsorb(window.__atq && window.__atq.save); if (ab && dmg > 0) dmg *= (1 - ab); if (CHILL && dmg > 0) dmg *= CHILL.dmgMul(); /* fish-taco Tough buff */ me.hp = Math.max(0, me.hp - dmg); try { FX.kick(Math.min(.6, .18 + dmg / 80)); } catch (e) { /* fx */ } try { FARM && FARM.onHurt(dmg); } catch (e) { /* mom reacts */ } try { aud.hurt(); } catch (e) { /* ignore */ } vig.style.opacity = 1; setTimeout(() => vig.style.opacity = 0, 180); if (me.hp <= 0) die(); else if (dmg >= 8 && !me.drv) { S.stun = .25; const P = me.av && me.av.motion; if (P && P.play && !fp) P.play('Hit_Chest', { once: true, force: true, speed: 1.6, cb: () => { P.curName = ''; } }); } };
  // death -> countdown -> respawn. me.dead is the countdown in seconds (>0 only while dead; it is ALWAYS reset to exactly 0 on respawn: a negative leftover is truthy and used to block hurt/fire/use forever).
  const RESPAWN_T = 3.2, PROT_T = 2;
  const die = (force) => { if (me.dead > 0 && !force) return; try { danceHook && danceHook.stop && danceHook.stop('die'); } catch (e) { /* dance */ } me.dead = GGON() ? 2 : RESPAWN_T; me.hp = 0; /* GUN GAME: respawn in about 2 s */ { const P = me.av.motion; if (P) { P.dead = true; /* v1.9.204: the Char mixer then freezes the last frame of the fall (holdDead) instead of getting back up on its own */ P.play('Death01', { once: true, force: true, speed: 1.1, cb: () => { P.curName = ''; } }); } } dead.style.display = 'flex'; if (panelKind) closePanel(); if (me.drv) exitCar(true); if (me.ride) exitRide(true); if (me.rest) exitRest(true); wantUse = wantAlt = wantHit = hitHeld = false; hold.act = null; hold.t = 0; GS.rl = 0; GS.rlId = null; GS.cd = 0; S.aim = false; S.atk = 0; S.roll = 0; if (!force && !GGON() && !FFAON()) { try { if (RV && RV.tryDown()) { dead.style.display = 'none'; return; } /* AQG-117: downed, waiting for a clanmate */ } catch (e) { console.warn('[revive] down', e); } } if (FFAON()) { me.dead = 2; H.noCashLoss = true; try { FFA.noteDown(); } catch (e) { /* ffa */ } } let pvpd = false; try { pvpd = !!(PV && PV.onDie()); } catch (e) { console.warn('[pvp] die', e); } let tdd = false; try { tdd = !!(TD && TD.onDie()); } catch (e) { console.warn('[tdm] die', e); } /* TDM: match deaths do not drop cash */ const lost = (H.noCashLoss || pvpd || GGON() || tdd) ? 0 : Math.floor(bag.count('cash') / 2); if (lost) bag.remove('cash', lost); try { tnDeath(); } catch (e) { /* tournament */ } try { if (GGON()) GG.noteDown(); } catch (e) { /* GUN GAME */ } H.onDie && H.onDie(); };
  const spawnPoint = () => { // the street spawn, or the nearby road spot that is farthest from any living zombie
    try { const sp = ACT && ACT.safeSpawn(); if (sp) return sp; } catch (e) { /* safe house */ }
    const cand = [[0, 0], [8, 0], [-8, 0], [16, 0], [-16, 0], [0, 2.5], [0, -2.5]]; let best = null, bd = -1;
    for (const [dx, dz] of cand) { const x = SPAWN.x + dx, z = SPAWN.z + dz; if (col.hit(x, z, .5)) continue; let d = 1e9; if (Z) for (const q of Z.zombies) { if (q.dead) continue; const p = q.root.position; d = Math.min(d, Math.hypot(p.x - x, p.z - z)); } if (d > bd) { bd = d; best = { x, z }; } }
    return best || { x: SPAWN.x, z: SPAWN.z }; };
  // drop EVERY running clip (the clamped Death01 pose, loco blend, hit/roll one-shots) so no avatar type (custom Avatar or the admin Keem Char) keeps lying down or sliding
  const resetPose = P => { P._deadHeld = false; P._deadPose = null; P.dead = false; P._seated = false; try { P.mixer.stopAllAction(); } catch (e) { /* ignore */ } P.oneShot = null; P.cur = null; P.curName = ''; P.locoOn = false; P.locoW = 0; if (P.mixer.setTime) P.mixer.setTime(0); };
  const respawn = () => { let pvs = null; try { pvs = PV && !TDON() && PV.takeRespawn(); } catch (e) { /* pvp */ } let gsp = null; try { gsp = GGON() && GG.takeRespawn(); } catch (e) { /* GUN GAME */ } let tds = null; try { tds = TD && TD.takeRespawn(); } catch (e) { /* TDM */ } let ffs = null; try { ffs = FFAON() ? FFA.takeSpawn() : null; } catch (e) { /* ffa */ } const sp = gsp || tds || ffs || pvs || spawnPoint(); me.dead = 0; me.hp = 100; me.prot = gsp ? 2 : ((tds || ffs) ? 2.5 : (pvs ? 3 : PROT_T)); /* TDM: team side + FFA: spawn away from enemies, 2.5s spawn protection */ me.x = sp.x; me.z = sp.z; me.y = 0; resetVertical(S); me.ry = (gsp && gsp.ry != null) ? gsp.ry : SPAWN.ry; me.sp = 0; me.hitCd = 0; me.swing = 0; me.drv = null; me.ride = null; try { unseatAvatar(me.av && me.av.root); } catch (e) { /* seat */ }
    Object.assign(S, { roll: 0, atk: 0, atkHit: 0, vy: 0, y: 0, crouch: false, aim: false, shotT: 0, stun: 0, combo: 0, spd: 0 }); shim.state.crouch = false; GS.cd = 0; GS.rl = 0; GS.rlId = null; wantHit = wantUse = wantAlt = hitHeld = false; hold.act = null; hold.t = 0;
    dead.style.display = 'none'; vig.style.opacity = 0; const av = me.av; if (!av.root.parent) scene.add(av.root); av.root.visible = true; av.root.position.set(me.x, 0, me.z); av.root.rotation.y = me.ry; camYaw = me.ry; camInit = false; followSt.d = null;
    { const P = av.motion; if (P) { resetPose(P); const idle = holdIdleClip(heldId() || curGun()); P.play((idle && P.act(idle)) ? idle : 'Idle_Loop', { force: true, fade: 0 }); } } GS.shown = null; try { equipVisual(); } catch (e) { /* ignore */ } toast(gsp ? 'Spawn protection' : (pvs ? 'Back on your feet · 3 s spawn protection' : 'Back on your feet'), gsp ? 1.4 : (pvs ? 2.4 : 1.6)); };
  // AQG-117: a clanmate revived us. Same spot, same gear (nothing dropped, nothing lost), 45 HP, 2 s protection.
  const reviveNow = (hp, prot, by) => { me.dead = 0; me.hp = hp; me.prot = prot; me.hitCd = 0; me.swing = 0; dead.style.display = 'none'; vig.style.opacity = 0;
    Object.assign(S, { roll: 0, atk: 0, atkHit: 0, vy: 0, stun: 0, combo: 0, aim: false }); wantHit = wantUse = wantAlt = hitHeld = false; hold.act = null; hold.t = 0; chan = false;
    { const P = me.av && me.av.motion; if (P) { resetPose(P); const idle = holdIdleClip(heldId() || curGun()); P.play((idle && P.act(idle)) ? idle : 'Idle_Loop', { force: true, fade: 0 }); } } GS.shown = null; try { equipVisual(); } catch (e) { /* ignore */ }
    toast('Revived by ' + (by || 'a clanmate') + '! +' + hp + ' HP', 2.4); };
  // ---- doors ----
  const doorBy = id => W.doors.find(d => d.id === id);
  const setDoor = (D, action, fromNet) => { if (!D) return; if (action !== 'install') { try { aud.at({ x: D.x, y: 1, z: D.z }).door(); } catch (e) { /* ignore */ } } if (action === 'install') { D.installed = true; D.pivot.visible = true; D.state = 'closed'; D.locked = false; col.set(D.col, true); D.target = 0; D.open = 0; }
    else if (action === 'open') { D.target = 1; D.state = 'open'; col.set(D.col, false); } else if (action === 'close') { D.target = 0; D.state = 'closing'; } else if (action === 'break') { D.target = 1; D.state = 'broken'; D.locked = false; col.set(D.col, false); D.pivot.rotation.z = D.swing * .22; }
    if (!fromNet) net.evt({ t: 'door', id: D.id, a: action }); if (!fromNet && (action === 'open' || action === 'break') && qcHook) try { qcHook.onDoor(); } catch (e) { /* ignore */ } };
  const occupiedAt = (x, z, r) => Math.hypot(me.x - x, me.z - z) < r || (Z && Z.near && Z.near(x, z, r)) || cars.some(c => c.circles().some(([cx, cz]) => Math.hypot(cx - x, cz - z) < r + .9));
  // ---- loot ----
  const lootOf = c => { if (!c.items) { const r = mulberry(hash(c.id)); c.items = rollTable(c.table, r); } return c.items; };
  const setLooted = (c, left, fromNet) => { if (left) c.items = left; c.looted = true; if (c.lid) c.opening = 1; if (!fromNet) net.evt({ t: 'loot', id: c.id, left: c.items }); };
  // ---- noise / alerting zombies ----
  const noise = (x, z, r) => { Z && Z.noise && Z.noise(x, z, r); try { WL && WL.noise(x, z, r); } catch (e) { /* wildlife */ } }; // (zombies.js has no noise hook yet)
  // ---- cars ----
  const sitClip = (P) => { if (!P || !P.play) return; for (const n of ['Sitting_Idle_Loop', 'Sit_Idle_Loop', 'Idle_Loop']) { try { if (P.act && !P.act(n)) continue; P.play(n, { fade: .12, force: P.curName !== n }); return; } catch (e) { /* clip */ } } };
  const enterRest = (hit) => {
    if (me.dead > 0 || me.drv || me.ride || me.rest || !hit || !hit.seat) return false;
    try { danceHook && danceHook.stop && danceHook.stop('rest'); } catch (e) { /* dance */ }
    const seat = hit.seat; const slot = occupy(seat, hit.slot, net.id || 'me');
    if (slot < 0) { toast('Already taken'); return false; }
    me.rest = { seat, slot, kind: seat.kind }; S.spd = 0; me.sp = 0; S.roll = 0; resetVertical(S); shim.state.crouch = false;
    fp = false;
    const sw = slotWorld(seat, slot);
    me.x = sw.x; me.z = sw.z; me.ry = seat.kind === 'bed' ? sleepYaw(seat, sw) : sw.ry;
    if (seat.kind === 'bed') applySleep(me.av.root, seat, slot, me.av.motion);
    else applySit(me.av.root, seat, slot, me.av.motion);
    me.y = me.av.root.position.y;
    try { document.body.classList.add('atq-rest'); } catch (e) { /* hud */ }
    try { net.evt({ t: 'rest', id: seat.id, slot, on: 1, kind: seat.kind }); } catch (e) { /* net */ }
    return true;
  };
  const exitRest = (silent) => {
    if (!me.rest) return;
    restLookOn = false;
    try { document.body.classList.remove('atq-rest'); } catch (e) { /* hud */ }
    const { seat, slot, kind } = me.rest;
    release(seat, net.id || 'me', slot);
    me.rest = null;
    try { clearPose(me.av.root); } catch (e) { /* pose */ }
    const p = besideSeat(seat, col, heightAt, W);
    me.x = p.x; me.z = p.z; me.y = heightAt(W, p.x, p.z); me.ry = seat.ry || me.ry;
    if (me.av && me.av.root) { me.av.root.position.set(me.x, me.y, me.z); me.av.root.rotation.order = 'YXZ'; me.av.root.rotation.set(0, me.ry, 0); }
    try { playStand(me.av && me.av.motion); } catch (e) { /* clip */ }
    if (!silent) toast('Standing up');
    try { net.evt({ t: 'rest', id: seat.id, slot, on: 0, kind }); } catch (e) { /* net */ }
  };

  const unseatAvatar = (root) => { if (!root) return; const wp = new THREE.Vector3(); root.getWorldPosition(wp); if (root.parent && root.parent !== scene) scene.attach(root); root.position.set(wp.x, heightAt(W, wp.x, wp.z), wp.z); root.rotation.x = 0; root.rotation.z = 0; };
  const seatAvatar = (root, car, seat) => {
    if (!root || !car || !car.g) return;
    const sl = (car.seatLocal && car.seatLocal(seat)) || seatLocal(car, seat);
    if (root.parent !== car.g) { if (root.parent) root.parent.remove(root); car.g.add(root); }
    root.position.set(sl.x, sl.y, sl.z); root.rotation.set(0, 0, 0);
    root.traverse(o => { if (o.isSkinnedMesh || o.isMesh) o.frustumCulled = false; });
    try {
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      if (!(box && isFinite(box.max.y) && isFinite(box.min.y) && (box.max.y - box.min.y) > .2)) return;
      const roof = (car.y || 0) + (car.roofY != null ? car.roofY : (car.box && car.box.max && car.box.max.y) || 1.48);
      const lift = (roof - .25) - box.max.y; // only un-bury; do not pop heads through the roof
      if (lift > .02 && lift < 1.8) { root.position.y += lift; root.updateMatrixWorld(true); }
    } catch (e) { /* bounds */ }
  };
  // v1.9.233: step out just clear of the car's box (driver side first, then passenger, front, back), never inside this or another car / a wall
  const besideCar = (c) => { const s = Math.sin(c.ry), cc = Math.cos(c.ry); const off = (c.hw || .95) + .62, hl = (c.L || 4.5) / 2 + .62; const spots = [[cc * off, -s * off], [-cc * off, s * off], [cc * (off + .6), -s * (off + .6)], [-cc * (off + .6), s * (off + .6)], [s * hl, cc * hl], [-s * hl, -cc * hl]];
    for (const [dx, dz] of spots) { const nx = c.x + dx, nz = c.z + dz; if (!col.hit(nx, nz, .4) && !insideCar(nx, nz, .38)) { me.x = nx; me.z = nz; me.y = heightAt(W, nx, nz); return; } }
    me.x = c.x + cc * off; me.z = c.z - s * off; me.y = heightAt(W, me.x, me.z); };
  const playStoryCarHit = (kind, pos, killed) => {
    try {
      if (typeof window !== 'undefined') {
        const log = window.__atqAudLog || (window.__atqAudLog = []);
        log.push({ t: performance.now(), n: 'carHit', kind: kind || 'mid', killed: !!killed, x: pos && pos.x, z: pos && pos.z });
      }
    } catch (e) { /* log */ }
    try { aud.carHit && aud.carHit(kind || 'mid', null, !!killed); } catch (e) { /* crunch */ }
    try { aud.thud && aud.thud(); } catch (e) { /* story thud */ }
    if (killed) { try { aud.splat && aud.splat(); } catch (e) { /* gore */ } try { aud.zedThud && aud.zedThud(pos || null); } catch (e2) { /* thud */ } }
  };
  const carPos = car => car ? { x: car.x, y: 1, z: car.z } : null;
  const honkCar = car => { if (!car || !aud) return; try { if (aud.vehHorn) aud.vehHorn(car.kind, carPos(car)); else aud.horn && aud.horn(carPos(car)); } catch (e) { /* horn */ } try { net.evt({ t: 'horn', id: car.id, k: car.kind, x: car.x, z: car.z }); } catch (e2) { /* net */ } };
  const enterCar = car => { if (me.dead > 0) return; try { danceHook && danceHook.stop && danceHook.stop('car'); } catch (e) { /* dance */ } if (me.rest) exitRest(true); if (car.driver && car.driver !== 'me') return enterPassenger(car); if (me.ride) exitRide(true); driveFp = false; lookPitch = fpPitch = 0.06; camInit = false; car.driver = 'me'; me.drv = car; car.net = null; try { aud.vehWarm && aud.vehWarm(car.kind); if (aud.vehDoor) aud.vehDoor(car.kind, 'open', carPos(car)); else aud.at({ x: car.x, y: 1, z: car.z }).door(); if (car.fuel > 0) { aud.vehStart && aud.vehStart(car.kind, carPos(car)); setTimeout(() => { if (me.drv === car) aud.vehDoor && aud.vehDoor(car.kind, 'close', carPos(car)); }, 360); } } catch (e) { /* ignore */ } if (car.fuel > 0) { car.engine = true; car.stalled = false; toast('Engine started'); } else toast('Out of fuel!', 2.4); car.lastSend = 0; try { net.car(car.netState()); } catch (e) { /* occupy */ } };
  const exitCar = (silent) => { const c = me.drv; if (!c) return; try { setCockpitOn(c.g, false, c.kind, c.spec && c.spec.tint); } catch (e) { /* cockpit */ } try { unseatAvatar(me.av && me.av.root); } catch (e) { /* seat */ } try { if (!silent) { if (aud.vehDoor) aud.vehDoor(c.kind, 'open', carPos(c)); setTimeout(() => aud.vehDoor && aud.vehDoor(c.kind, 'close', carPos(c)), 320); } aud.vehEngine && aud.vehEngine('local', { on: false }); aud.vehEngine && aud.vehEngine('car:' + c.id, { on: false }); } catch (e) { /* aud */ } c.driver = null; c.engine = false; me.drv = null; besideCar(c); net.car(Object.assign(c.netState(), { engine: 0, off: 1 })); };
  // AQG-153: zombies claw / spit / slam the car you sit in. Damage lands on the DRIVER's client (car hp is synced in the car state), so a passenger's hit is forwarded as 'zch'.
  const CD = createCarDamage({ scene, cam, driveEl, cars, me, aud, toast, onWreck: (car) => { if (me.drv !== car) return; exitCar(); toast('Car wrecked — get out!', 2.8); } });
  const carOfId = (id) => id === 'me' || !id ? (me.drv || (me.ride && me.ride.car) || null) : (cars.find(c => c.driver === id || (c.pax || []).some(p => p.id === id)) || null);
  const zombieHitsCar = (dmg, from) => { const car = from && from.car ? cars.find(c => c.id === from.car) : carOfId(from && from.id); if (!car || car.hp <= 0 || !(dmg > 0)) return; if (FARM && FARM.safeAt(car.x, car.z)) return; if (car.driver === 'me') CD.hit(car, dmg, from); else if (car.driver) evBatch('zch|' + car.driver + '|' + car.id, { t: 'zch', to: car.driver, car: car.id, d: Math.round(dmg * 10) / 10, x: from && from.x, z: from && from.z }, (q, e) => { q.d = Math.round((q.d + e.d) * 10) / 10; q.x = e.x; q.z = e.z; }); };
  const zombieCarEvt = (e) => { if (!e || e.to !== net.id) return; const car = cars.find(c => c.id === e.car); if (car && car.driver === 'me' && car.hp > 0) CD.hit(car, +e.d || 0, { x: e.x, z: e.z }); };
  const enterPassenger = car => {
    if (me.dead > 0 || me.drv) return false; if (me.rest) exitRest(true);
    if (!car || !car.driver || car.driver === 'me') return false;
    const seat = car.addPax ? car.addPax(net.id) : -1;
    if (seat < 0) { toast('Car is full'); return false; }
    me.ride = { car, seat }; driveFp = false; lookPitch = fpPitch = 0.06; camInit = false;
    try { if (aud.vehDoor) aud.vehDoor(car.kind, 'open', carPos(car)); else aud.at({ x: car.x, y: 1, z: car.z }).door(); setTimeout(() => aud.vehDoor && aud.vehDoor(car.kind, 'close', carPos(car)), 360); } catch (e) { /* ignore */ }
    toast('Riding along');
    net.evt({ t: 'ride', id: car.id, seat, on: 1 });
    return true;
  };
  const exitRide = (silent) => {
    const r = me.ride; if (!r || !r.car) { me.ride = null; return; }
    const c = r.car;
    try { unseatAvatar(me.av && me.av.root); } catch (e) { /* seat */ }
    if (c.removePax) c.removePax(net.id);
    me.ride = null; camInit = false;
    try { if (!silent) { if (aud.vehDoor) aud.vehDoor(c.kind, 'open', carPos(c)); setTimeout(() => aud.vehDoor && aud.vehDoor(c.kind, 'close', carPos(c)), 320); } } catch (e) { /* aud */ }
    besideCar(c);
    net.evt({ t: 'ride', id: c.id, seat: r.seat, on: 0 });
  };
  const takeWheel = () => {
    const r = me.ride; if (!r || !r.car || r.car.driver) return;
    const c = r.car; exitRide(true); enterCar(c);
  };
  net.onCar = (c, pid) => {
    const car = carBy(c.id); if (!car) return;
    if (c.hp != null && car.driver !== 'me') car.hp = c.hp; /* AQG-153 */
    if (c.pax) car.setPax && car.setPax(c.pax);
    if (car.driver === 'me') return;
    if (c.off) { if (car.driver === pid) { car.driver = null; car.net = null; car.engine = false; } return; }
    car.net = c; car.driver = pid; car.netAt = performance.now(); car.broken = car.broken || !!c.broken;
  };
  const chatLog = [];
  ensureCheckCss();
  // AQG-126: red check = Admin, blue check = Moderator, from the server role only.
  const chatRole = (self, extra) => { if (extra && extra.role) return extra.role; if (self) return net.me.role; const uid = extra && extra.uid; if (!uid) return null; for (const r of remotes.values()) if (r.uid === uid) return r.role || null; return null; };
  const kickNotice = msg => { try { const d = document.createElement('div'); d.className = 'amkick'; d.setAttribute('role', 'alert'); d.innerHTML = '<b>' + escChat(msg) + '</b><span>Auto-Mod blocked a message that broke the chat rules. Staff can review it.</span>'; d.style.cssText = 'position:fixed;left:50%;top:max(14px,env(safe-area-inset-top));transform:translateX(-50%);z-index:100000;background:rgba(120,14,24,.96);color:#fff;border:1px solid #ff6b7a;border-radius:12px;padding:10px 16px;font:600 14px system-ui,sans-serif;display:flex;flex-direction:column;gap:2px;text-align:center;max-width:min(92vw,460px);box-shadow:0 6px 24px rgba(0,0,0,.5)'; d.querySelector('span').style.cssText = 'font-weight:400;font-size:12px;opacity:.9'; document.body.append(d); setTimeout(() => d.remove(), 6500); } catch (e) { /* notice */ } };
  const escChat = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CHAT_FADE_MS = 8000;
  const chatAged = m => performance.now() - (m.at || 0) >= CHAT_FADE_MS;
  const renderChat = () => {
    const box = root.querySelector('.chatlog'); if (!box) return;
    box.innerHTML = chatLog.map(m => {
      const fade = chatAged(m) ? ' fade' : '';
      if (m.deleted) return '<div class="gone' + fade + '"><i>Message removed</i></div>';
      const acts = [];
      if (!m.self && (m.id || m.uid)) acts.push('<button type="button" class="chrep" data-id="' + escChat(m.id || '') + '" data-uid="' + escChat(m.uid || '') + '">Report</button>');
      if (isStaffRole(net.me.role) && m.id) acts.push('<button type="button" class="chdel" data-id="' + escChat(m.id) + '">Remove</button>');
      return '<div class="' + (m.self ? 'me' : '') + fade + '" data-id="' + escChat(m.id || '') + '">' + (m.rk ? badgeHTML(m.rk) : '') + '<b>' + (m.ctag ? '<span class="chtag">[' + escChat(m.ctag) + ']</span> ' : '') + escChat(m.name) + checkHTML(m.role) + ':</b> ' + escChat(m.text) + (acts.length ? '<span class="chacts">' + acts.join('') + '</span>' : '') + '</div>';
    }).join('');
    box.scrollTop = box.scrollHeight;
    box.querySelectorAll('.chrep').forEach(b => { b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); fileReport({ type: 'chat', chat: b.dataset.id || null, user: b.dataset.uid || null, reason: 'chat' }).then(() => toast('Report sent')).catch(e => toast(friendlyModError(e))); }; });
    box.querySelectorAll('.chdel').forEach(b => { b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); deleteChat(b.dataset.id).then(() => { const line = chatLog.find(m => m.id === b.dataset.id); if (line) line.deleted = true; renderChat(); emitStaff({ t: 'chatdel', id: b.dataset.id, room }); toast('Message removed'); }).catch(e => toast(friendlyModError(e))); }; });
  };
  /* Keem t1064u: [TAG] before the name in chat. Self: my clan; others: the clan they sent in hello, else a cached clan_tags lookup by account id */
  const chatTagOf = (line, self, extra) => { try { if (extra.farm) return ''; if (extra.ctag) return cleanClanTag(extra.ctag); if (self) return cleanClanTag((clan && clan.tag) || ''); if (extra.peer) { const r = remotes.get(extra.peer); if (r && r.clan && r.clan.tag) return cleanClanTag(r.clan.tag); } if (line.uid) { const t = cachedTagFor(line.uid); if (t) return t; if (online) lookupTags([line.uid]).then(() => { const t2 = cachedTagFor(line.uid); if (t2 && !line.ctag) { line.ctag = t2; renderChat(); } }).catch(() => {}); } } catch (e) { /* tag */ } return ''; };
  const pushChat = (name, text, self, extra) => { extra = extra || {}; if (!self && vcBlocked(extra.uid, name)) return; /* AQG voice: blocked player */ const line = { name: String(name || 'Survivor').slice(0, 16), text: String(text || '').slice(0, 80), self: !!self, id: extra.id || null, uid: extra.uid || null, role: chatRole(self, extra), rk: netLv(extra.rk), at: performance.now(), ctag: '' }; if (!line.text) return; line.ctag = chatTagOf(line, self, extra); chatLog.push(line); if (!extra.farm) try { FARM && FARM.onChat(line, extra); } catch (e) { /* farm chat */ } if (chatLog.length > 8) chatLog.shift(); renderChat(); };
  const chatFadeTick = () => { const box = root.querySelector('.chatlog'); if (!box) return; chatLog.forEach((m, i) => { const el = box.children[i]; if (el && chatAged(m)) el.classList.add('fade'); }); };
  const chatFadeIv = setInterval(chatFadeTick, 500);
  // AQG-126 Auto-Mod: flagged lines are never broadcast; the server logs an Auto-Mod report for staff and
  // kicks on slurs / threats / explicit abuse or on the 2nd flagged line this session.
  let amStrikes = 0;
  const autoModOut = res => {
    amStrikes++;
    try { emitStaff({ t: 'report', automod: 1 }); } catch (e) { /* staff ping */ }
    if (res && res.kicked) { kickNotice(AUTOKICK_NOTICE); toast(AUTOKICK_NOTICE, 3); setTimeout(() => exit(), 900); return; }
    const warnNext = res && res.strikes === 1 && !isStaffRole(net.me.role);
    toast(warnNext ? 'Message blocked by Auto-Mod. One more and you will be removed.' : ((res && res.notice) || 'That message is not allowed'), 2.6);
  };
  const fakePreview = () => !!(window.__MP_FAKE_AUTH && window.__MP_FAKE_AUTH.preview && /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
  const sendChat = text => {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 80); if (!text) return;
    const post = (id, name, body, uid, role) => { const rk = myLv(); pushChat(name, body, true, { id: id, uid: uid, role: role, rk }); net.evt({ t: 'chat', id: id, name: name, text: body, uid: uid, rk }); };
    if (online || fakePreview()) {
      sendChatChecked(room, text, look.name || 'Survivor').then(row => { if (row && row.blocked) return autoModOut(row); if (row && row.text) post(row.id, row.name, row.text, row.user_id, row.role); }).catch(e => toast(friendlyModError(e)));
      return;
    }
    if (chatSeverity(text)) { flagChat(room, text).then(autoModOut).catch(() => autoModOut(null)); return; }
    post(null, look.name || 'Survivor', text, net.me.uid || null);
  };
  net.onEvt = (e, from) => { if (e.t === 'zch') return zombieCarEvt(e); if (e.t === 'hitch') return applyHitch(e); if (e.t === 'door') setDoor(doorBy(e.id), e.a, true); else if (e.t === 'loot') { const c = W.containers.find(k => k.id === e.id); if (c) setLooted(c, e.left, true); } else if (e.t === 'shot') { const ww = WEAPONS[e.g]; showTracer(e.x, e.z, e.ex, e.ez, e.y, ww && (ww.flame || ww.gl)); if (ww && ww.flame) flamePuff(e.x, e.z, Math.atan2(e.ex - e.x, e.ez - e.z), e.y); try { aud.at && aud.at({ x: e.x, y: 1, z: e.z }); aud.shot(e.g, e.s ? { sil: 1 } : undefined); } catch (e2) { /* ignore */ } if (Z && Z.authority && Z.noise) { try { Z.noise(e.x, e.z, e.s ? SIL_NOISE : (ww && ww.quiet ? 12 : 46)); } catch (e3) { /* AQG-124: a clanmate's gunshot draws the host's packs too */ } } } else if (e.t === 'boom') { boomFx(e.x, e.z); if (Z && Z.authority) boomZeds(e.x, e.z); const dm = Math.hypot(me.x - e.x, me.z - e.z); if (dm < 3.6 && (!PV || PV.boomFrom(from))) { const inCar = !!(me.drv || me.ride); const gd = Math.round(45 * (1 - dm / 3.6) * (inCar ? .75 : 1)); if (me.drv && gd > 0 && me.dead <= 0 && me.prot <= 0 && me.drv.hp > 6 && !(FARM && FARM.safeAt(me.x, me.z))) me.drv.hp = Math.max(6, me.drv.hp - gd * .8); hurt(gd); } } else if (e.t === 'smash') { const c = carBy(e.id); if (c) c.smash(); } else if (e.t === 'ride') { const c = carBy(e.id); if (c) { if (e.on) c.addPax && c.addPax(from || e.who, e.seat); else c.removePax && c.removePax(from || e.who); if (c.driver === 'me') net.car(c.netState()); } } else if (e.t === 'rest') { const seat = byId(W, e.id); if (seat) { if (e.on) occupy(seat, e.slot, from || e.who); else release(seat, from || e.who, e.slot); } } else if (e.t === 'horn') { const c = e.id ? carBy(e.id) : null; try { if (aud.vehHorn) aud.vehHorn(e.k || (c && c.kind) || 'sedan', { x: e.x, y: 1, z: e.z }); else aud.horn && aud.horn({ x: e.x, y: 1, z: e.z }); } catch (err) { /* horn */ } } else if (e.t === 'zcar') { try { playStoryCarHit(e.k, { x: e.x, y: 1, z: e.z }, !!e.kill); } catch (err) { /* audio */ } if (Z && e.hits) { for (const h of e.hits) { const z = Z.bySid && Z.bySid(h.i); if (z) Z.applyCarBoom(z, { x: h.x, z: h.z }, { report: false }); } } } else if (e.t === 'chat') { if (e.id && chatLog.some(m => m.id === e.id)) return; if (chatSeverity(e.text)) return; /* AQG-126: never show a flagged line from an old / modified client */ pushChat(e.name, e.text, false, { id: e.id, uid: e.uid, peer: from, rk: (net.peers.get(from) && net.peers.get(from).rk) || e.rk }); } else if (e.t === 'chatdel' && e.id) { const line = chatLog.find(m => m.id === e.id); if (line) { line.deleted = true; renderChat(); } } };
  let lastCrashAt = 0; const CRASH_CD = 700; let crashN = 0;
  for (const c of cars) c.onCrash = (sp) => {
    if (c.driver !== 'me') return;
    const now = performance.now(); if (now - lastCrashAt < CRASH_CD) return; lastCrashAt = now; crashN++;
    try { if (aud.carHit) aud.carHit(sp > 8 ? 'hard' : 'bump', { x: c.x, y: 1, z: c.z }); else if (sp > 8) aud.crash(); else aud.thud(); } catch (e) { /* ignore */ }
    hurt(Math.max(0, (sp - 6) * 1.6)); toast(sp > 9 ? 'Hard crash!' : 'Bump', .8); noise(c.x, c.z, 40);
  };
  // ---- panels ----
  let panelKind = null, panelCtx = null; const closePanel = () => { const wasBag = panelKind === 'bag'; if (panelKind === 'loot' && panelCtx && !panelCtx.pvp) { setLooted(panelCtx, panelCtx.items); } panel.style.display = 'none'; panelKind = null; panelCtx = null; if (wasBag) { try { ACT && ACT.TUT.ev('bagClosed'); } catch (e) { /* tutorial */ } } };
  const wtxt = () => `Bag ${bag.weight.toFixed(1)}/${bagCapText(bag.cap)} kg`;
  function renderPanel() { if (!panelKind) return; panel.dataset.kind = panelKind; panel.innerHTML = ''; const head = (t, extra) => panel.append(el('h3', {}, el('span', {}, t), extra || '', el('button', { on: { click: closePanel } }, '✕')));
    if (panelKind === 'loot') { const c = panelCtx; head(c.label + ' · ' + wtxt(), el('button', { on: { click: () => { for (const it of c.items.slice()) take(c, it); renderPanel(); } } }, 'Take all')); const rows = el('div', { cls: 'rows' }); if (!c.items.length) rows.append(el('div', { cls: 'row' }, 'Empty')); for (const it of c.items) rows.append(el('div', { cls: 'row' }, el('span', {}, `${ITEMS[it.id].ic} ${ITEMS[it.id].n} ×${it.n}`), el('button', { on: { click: () => { take(c, it); renderPanel(); } } }, 'Take'))); panel.append(rows); }
    else if (panelKind === 'bag') { const itOn = !!(ITR && ITR.on()); /* AQG-121: Drop buttons + Safe Trade (online free roam only) */ head('Bag · ' + wtxt()); const rows = el('div', { cls: 'rows' }); /* HOOK town-social: Bag Safe Trade is its own row and opens the two-sided Town Trade window */ if (TTR && TTR.on()) rows.append(el('button', { cls: 'trbtn', 'data-tr': 'open', style: 'width:100%;min-height:54px;font-size:16px;background:#1f8a4c', on: { click: () => { if (TTR.tradeNearest()) closePanel(); } } }, '🤝 Safe Trade')); else if (itOn && ITR.meInFarm()) rows.append(el('button', { cls: 'trbtn', 'data-tr': 'open', style: 'width:100%;min-height:54px;font-size:16px;background:#1f8a4c', on: { click: () => ITR.openTrade() } }, '🤝 Safe Trade')); const ids = Object.keys(bag.items); if (!ids.length) rows.append(el('div', { cls: 'row' }, 'Empty')); for (const id of ids) { const I = ITEMS[id]; const can = I.heal || id === 'food' || id === 'water'; const dropB = itOn && ITR.canMove(id) && bag.count(id) > 0 ? el('button', { 'data-drop': id, style: 'background:#5a3d22', on: { click: () => { if (bag.count(id) > 1) { panelKind = 'drop'; panelCtx = { id }; renderPanel(); } else { ITR.drop(id, 1); renderPanel(); } } } }, 'Drop') : null; rows.append(el('div', { cls: 'row' }, el('span', {}, `${I.ic} ${I.n} ×${bag.count(id)}`), el('span', { style: 'display:flex;gap:5px;align-items:center' }, can ? el('button', { on: { click: () => { useItem(id); renderPanel(); } } }, I.eat ? 'Eat' : id === 'food' || id === 'water' ? 'Use' : 'Heal') : el('span', { style: 'opacity:.5;font-size:11px' }, I.melee ? 'equipped' : ''), dropB))); } panel.append(rows); }
    else if (panelKind === 'drop' && ITR && panelCtx) { const id = panelCtx.id, have = bag.count(id), I = ITEMS[id]; head('Drop ' + (I ? I.n : 'item'), el('button', { style: 'margin-left:auto;margin-right:6px;padding:3px 9px;font-size:12px', on: { click: () => { panelKind = 'bag'; panelCtx = null; renderPanel(); } } }, '‹ Bag')); const rows = el('div', { cls: 'rows' }); if (!have) rows.append(el('div', { cls: 'row' }, 'None left')); else { const ch = ITR.dropChunk(id); const opts = [...new Set([1, ch, Math.ceil(have / 2), have])].filter(n => n > 0 && n <= have).sort((a, b) => a - b); for (const n of opts) rows.append(el('div', { cls: 'row' }, el('span', {}, `${I.ic} ${n === have ? 'All' : n === 1 ? 'One' : n} · ${n}`), el('button', { 'data-drop-n': String(n), style: 'background:#5a3d22', on: { click: () => { ITR.drop(id, n); panelKind = 'bag'; panelCtx = null; renderPanel(); } } }, 'Drop ' + n))); rows.append(el('div', { cls: 'row', style: 'font-size:11px;opacity:.8' }, 'Drops in front of you. Anyone can pick it up · gone after 3 min.')); } panel.append(rows); }
    else if (panelKind === 'trade' && ITR) { ITR.renderTrade(panel, head, el); }
    else if (panelKind === 'shop') { head(`Shop · house upgrades · $${bag.count('cash')}`); const rows = el('div', { cls: 'rows' }); const bd = nearHouse(); if (!bd) rows.append(el('div', { cls: 'row' }, 'Stand near one of your houses to add a door.')); else { rows.append(el('div', { cls: 'row', style: 'background:#2d7a4655' }, `Doorways of ${bd.id.toUpperCase()}`)); for (const D of bd.doors) rows.append(el('div', { cls: 'row' }, el('span', {}, `🚪 Door · ${D.name} doorway${D.installed ? ' (installed)' : ''}`), D.installed ? el('span', {}, '✓') : el('button', { on: { click: () => buyDoor(D) } }, `Buy $${DOOR_PRICE}`))); } panel.append(rows); } }
  const take = (c, it) => { if (c && c.pvp) { if (PV) PV.take(c, it); return; } const got = bag.add(it.id, it.n); if (!got) { toast('Too heavy'); return; } try { aud.pickup(); } catch (e) { /* ignore */ } it.n -= got; if (it.n <= 0) c.items.splice(c.items.indexOf(it), 1); };
  /* AQG-154: H / health-bar tap / D-pad down / the Medkit button. A first-aid kit goes through the 3D held case (MK.quick); a bandage is still instant. */
  const healQuick = (medOnly) => { if (inp) inp.tAim = false; if (MK && bag.count('medkit')) return MK.quick(); if (MK && MK.isHeld()) return MK.quick(); if (medOnly) { toast('No first-aid kits'); return false; } if (bag.count('bandage')) return useItem('bandage'); toast('No bandages or first-aid kits'); return false; };
  const useItem = id => { const I = ITEMS[id]; if (!bag.count(id)) return; const heal = I.heal || (id === 'food' ? 8 : 4); if (me.hp >= 100 && id !== 'water') { toast('Health is full'); return; } bag.remove(id, 1); me.hp = Math.min(100, me.hp + heal); try { CHILL && CHILL.onEat(id); } catch (e) { /* meal buffs */ } toast(I.raw ? 'Raw meat: +' + heal + ' health. Cook it at a campfire' : '+' + heal + ' health'); try { syncBagToSave(); } catch (e) {} };
  const buyDoor = D => { if (D.installed) return; if (bag.count('cash') < DOOR_PRICE) { toast('Not enough cash'); return; } bag.remove('cash', DOOR_PRICE); setDoor(D, 'install'); toast('Door installed'); renderPanel(); };
  const nearHouse = () => { let best = null, bd = 1e9; for (const b of W.buildings) { if (b.kind !== 'house') continue; const cx = (b.rect.x0 + b.rect.x1) / 2, cz = (b.rect.z0 + b.rect.z1) / 2; const d = Math.hypot(me.x - cx, me.z - cz); if (d < 16 && d < bd) { bd = d; best = b; } } return best; };
  const togglePanel = k => { if (panelKind === k) { closePanel(); return; } if (panelKind) closePanel(); panelKind = k; panelCtx = null; panel.style.display = 'flex'; renderPanel(); };
  const openLoot = c => { panelKind = 'loot'; panelCtx = c; lootOf(c); panel.style.display = 'flex'; renderPanel(); c.opening = 1; if (qcHook && !c.pvp) try { qcHook.onLoot(); } catch (e) { /* ignore */ } };
  bag.onChange = () => { if (panelKind) renderPanel(); };
  // ---- interactions ----
  const hold = { act: null, t: 0 }; let payDebt = 0; const nearestCar = r => { let b = null, bd = r; for (const c of cars) { const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < bd) { bd = d; b = c; } } return b; };
  function gather() { const L = []; const px = me.x, pz = me.z;
    if (INFON()) return []; /* INFECTION: no town jobs / doors in the arena */
    try { if (GGON()) return []; } catch (e) { return []; } /* GUN GAME: no town jobs, doors, cars or shops */
    try { if (TDON()) return []; } catch (e) { return []; } /* TDM: no town jobs, doors, cars or loot */
    try { if (PHON()) return me.dead <= 0 ? PH.acts(px, pz) : []; } catch (e) { return []; } /* Prop Hunt: only Prop Hunt actions (no town jobs / doors on the blindfold) */
    if (me.rest) {
      L.push({ label: 'Stand up', pri: 0, d: 0, run: () => exitRest() });
      // Cooking (and harvest) still work from a campfire log; ⟳ is the alt so the hand still stands you up.
      try { if (WL) for (const a of WL.acts(px, pz, { bag, toast })) L.push(Object.assign({}, a, { alt: 1 })); } catch (e) { /* wildlife */ }
      return L;
    }
    try { if (CHILL && me.dead <= 0) L.push(...CHILL.acts(px, pz)); } catch (e) { /* street races + fishing + cooking (alt while driving) */ }
    if (me.drv) { L.push({ label: 'Exit car', pri: 0, d: 0, run: () => exitCar() }); L.push(...gasActions(W, { me, bag, cars, toast, cap: CAP })); return L; }
    if (me.ride) { L.push({ label: 'Exit car', pri: 0, d: 0, run: () => exitRide() }); if (me.ride.car && !me.ride.car.driver) L.push({ label: 'Take the wheel', pri: 1, d: .1, run: () => takeWheel() }); return L; }
    for (const D of W.doors) { if (!D.installed) continue; const d = Math.hypot(D.x - px, D.z - pz); if (d > 1.9) continue; if (D.state === 'closed') L.push({ label: 'Open door', d, run: () => setDoor(D, 'open') }); else if (D.state === 'open') L.push({ label: 'Close door', d, run: () => { if (occupiedAt(D.x, D.z, .8)) toast('Something is in the way'); else setDoor(D, 'close'); } }); else if (D.state === 'locked') L.push({ label: bag.hasPry() ? 'Pry door open' : 'Kick door open', d, dur: bag.hasPry() ? 1.1 : 2.4, run: () => { setDoor(D, 'break'); noise(D.x, D.z, 30); toast('Door gives way'); } }); }
    for (const c of W.containers) { if (c.looted) continue; if (c.car) { const car = c.car; const dd = Math.hypot(c.x - px, c.z - pz); if (dd > c.reach) continue; if (car.driver) continue; if (!car.broken && !(c.need === 'trunk' && bag.hasPry())) continue; L.push({ label: 'Search ' + c.label.toLowerCase(), d: dd + (c.need === 'trunk' ? .3 : 0) + .4, dur: .9, run: () => openLoot(c) }); continue; }
      const d = Math.hypot(c.x - px, c.z - pz); if (d > c.reach) continue; L.push({ label: 'Search ' + c.label.toLowerCase(), d, dur: .8, run: () => openLoot(c) }); }
    for (const car of cars) { const cs = car.circles(); const d = Math.min(Math.hypot(cs[0][0] - px, cs[0][1] - pz), Math.hypot(cs[1][0] - px, cs[1][1] - pz), Math.hypot(car.x - px, car.z - pz)); if (d > 2.6) continue; if (car.driver && car.driver !== 'me') { if (car.freeSeat && car.freeSeat() >= 0) L.push({ label: 'Ride along', d: d - .8, run: () => enterPassenger(car) }); continue; }
      if (!car.broken) L.push({ label: bag.hasPry() ? 'Pry open car' : 'Smash window', d: d - .8, dur: bag.hasPry() ? .9 : 1.7, run: () => { car.smash(); car.broken = true; net.evt({ t: 'smash', id: car.id }); noise(car.x, car.z, 38); toast('Window smashed (noisy)'); } });
      else L.push({ label: car.fuel > 0 ? 'Enter ' + car.kind + ' (KL)' : 'Enter car (no fuel)', d: d - .8, run: () => enterCar(car) });
      if (car.broken && bag.count('gascan') && car.fuel < CAP - 4.5) L.push({ label: 'Pour gas can in tank', d: d + .1, alt: 1, dur: 1.5, run: () => { bag.remove('gascan'); bag.add('emptycan'); car.fuel = Math.min(CAP, car.fuel + 5); toast('+5 L fuel'); } });
      if (bag.count('emptycan') && car.fuel >= 5) L.push({ label: 'Siphon gas (' + Math.floor(car.fuel) + ' L left)', d: d + .2, alt: 1, dur: 2, run: () => { bag.remove('emptycan'); bag.add('gascan'); car.fuel -= 5; toast('Siphoned 5 L'); } }); }
    for (const car of cars) { if (!car.heavy || (car.driver && car.driver !== 'me')) continue;
      if (car.trailer) { const [hx, hz] = car.hitchXZ(); const d = Math.hypot(hx - px, hz - pz); if (d < 3.4) L.push({ label: 'Unhitch trailer', d: d - .6, dur: .7, run: () => doHitch(car, null) }); }
      else for (const t of carMgr.trailers) { if (t.cab) continue; const k = t.king(), dk = Math.hypot(k[0] - px, k[1] - pz); if (dk > 3.8) continue; const [hx, hz] = car.hitchXZ(); if (Math.hypot(hx - k[0], hz - k[1]) > 6) continue; L.push({ label: couplable(car, t) === 'ok' ? 'Hitch trailer' : 'Hitch trailer (back the cab under it)', d: dk - .6, dur: .7, run: () => doHitch(car, t) }); } }
    L.push(...gasActions(W, { me, bag, cars, toast, cap: CAP }));
    { const pump = pumpNear(W, px, pz, 3.4); if (pump && bag.count('emptycan')) L.push({ label: 'Fill gas can (5 L)', d: 2.6, alt: 1, dur: 1.4, run: () => { toast(fillCan(pump, bag) ? 'Gas can filled' : 'Cannot fill'); } }); }
    try { if (ACT) L.push(...ACT.acts(px, pz)); } catch (e) { /* activities */ }
    try { if (SH) L.push(...SH.acts(px, pz)); } catch (e) { /* safehouse */ }
    try { if (CT && me.dead <= 0) L.push(...CT.acts(px, pz)); } catch (e) { /* AQG-160 clan turf */ }
    try { if (BAR) L.push(...BAR.acts(px, pz)); } catch (e) { /* AQG-143 barricades */ }
    try { if (TB) L.push(...TB.acts(px, pz)); } catch (e) { /* AQG-172 base building (hook) */ }
    try { if (FARM) L.push(...FARM.acts(px, pz)); } catch (e) { /* farm */ }
    try { if (PV && me.dead <= 0) L.push(...PV.acts(px, pz)); } catch (e) { /* pvp loot boxes */ }
    try { if (SDR && me.dead <= 0) L.push(...SDR.acts(px, pz)); } catch (e) { /* AQG-115 supply crates */ }
    try { if (VLT && me.dead <= 0) L.push(...VLT.acts(px, pz)); } catch (e) { /* locked vaults + keycards */ }
    try { if (TEV && me.dead <= 0) L.push(...TEV.acts(px, pz)); } catch (e) { /* TOWN-EVENTS hook: bounty board / crates / survivor */ }
    try { if (PHON() && me.dead <= 0) { const P2 = PH.acts(px, pz); if (P2.length) return P2; } } catch (e) { /* Prop Hunt: become a prop */ }
    try { if (ITR && me.dead <= 0) L.push(...ITR.acts(px, pz)); } catch (e) { /* AQG-121 dropped items + Safe Trade */ }
    try { if (me.dead <= 0 && !panelKind) { if (TTR) L.push(...TTR.acts(px, pz)); if (CRW) L.push(...CRW.acts(px, pz)); } } catch (e) { /* HOOK town-social: TRADE / crew invite prompts (hidden while a panel is open) */ }
    try { if (RV && me.dead <= 0) L.push(...RV.acts(px, pz)); } catch (e) { /* AQG-117 revive prompt */ }
    try { if (MK && me.dead <= 0) L.push(...MK.acts(px, pz)); } catch (e) { /* AQG-142 "Heal NAME" prompt */ }
    try { if (STORY) L.push(...STORY.acts(px, pz)); } catch (e) { /* story givers */ }
    try { if (WL) L.push(...WL.acts(px, pz, { bag, toast })); } catch (e) { /* wildlife: harvest / cook */ }
    { const hit = nearestSeat(W, px, pz, 1.7, me.ly != null ? me.ly : null); if (hit) L.push({ label: restLabel(hit.seat), d: hit.d, run: () => enterRest(hit) }); }
    L.sort((a, b) => (a.d ?? 9) - (b.d ?? 9)); return L; }
  let acts = [];
  // ---- combat ----
  // v1.9.196: contact timing + reach. The swing clip is retimed so its full-extension frame (punch ~26 % in, weapon strike ~29 % in; measured with tools/combat/clips.mjs) lands exactly when the hit resolves
  // (windup -> contact in 0.12-0.26 s by weapon weight, never on frame 0). Reach is the story's meleeReach (how far the weapon visibly gets from the body) + 0.15 m of touch slack, with the story's front-arc test.
  // blood burst at the contact point on every zombie hit (mine, a teammate's, a client's): gun hits pass the exact ray hit point in o.at, everything else uses the torso / head height
  const zHitFx = (z, dmg, dir, o, lethal) => { if (!z || !z.root || !dir || (o && (o.fly || o.car))) return; const p = z.root.position, sc = z.scale || 1, dl = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / dl, dz = dir.z / dl, head = !!o.head;
    const at = o.at || new THREE.Vector3(p.x - dx * .12, (p.y || 0) + (head ? 1.62 : 1.0 + Math.random() * .3) * sc, p.z - dz * .12); if (o.boom) { FX.blood(at, { x: dx, y: .7, z: dz }, 6, 4); return; }
    const pel = o.pellets ? .4 : 1; const n = Math.round((head ? 22 : 13) * pel * (lethal ? 1.6 : 1) + Math.min(8, dmg / 16)); FX.blood(at, { x: dx, y: .2, z: dz }, n, (head ? 4 : 3) + Math.min(1.5, dmg / 70));
    if (lethal ? true : Math.random() < (o.pellets ? .12 : .35)) FX.decal(p.x + dx * .7, p.z + dz * .7, lethal ? .85 : .5, p.y || 0); };
  Z.onHitFx = zHitFx;
  const MELEE_FRAC = { fists: .26, weapon: .29 };
  const meleeTiming = (wid, ws, rate) => { const fists = wid === 'fists'; const tc = Math.max(.12, Math.min(.26, rate * (fists ? .31 : .3))); return { tc, frac: fists ? MELEE_FRAC.fists : MELEE_FRAC.weapon }; };
  const meleeReachOf = (w, ws) => Math.max(1.2, (ws ? ws.range : w.reach) * .74) + .15;
  const meleeKind = (wid, ws) => wid === 'fists' ? 'fists' : (ws && (ws.blade || ws.sever)) ? 'blade' : 'blunt';
  const hitPop = () => { try { const xh = document.getElementById('xhair'); if (xh) { xh.style.transform = 'scale(1.4)'; clearTimeout(GS._hp); GS._hp = setTimeout(() => { xh.style.transform = ''; }, 110); } } catch (e) { /* hud */ } };
  const meleeLand = () => { const w = bag.best(), wid = w.name, ws = WEAPONS[wid], rate = ws ? ws.rate : .55, F = weaponFeel(wid, ws || { rate, dmg: 22 * w.dmg }), reach = meleeReachOf(w, ws), dmg = ws ? ws.dmg : 22 * w.dmg, fx = Math.sin(me.ry), fz = Math.cos(me.ry); let zhits = [], other = 0;
    if (GGON()) { let gg = 0; try { gg = GG.melee(me.x, me.z, fx, fz, reach, dmg) | 0; } catch (e) { /* GUN GAME */ } if (gg) { try { aud.impact ? aud.impact(meleeKind(wid, ws), { w: F.w }) : aud.hit(); } catch (e) { /* ignore */ } FX.kick(.2); } S.lastMelee = { id: wid, z: 0, pv: 0, gg, other: 0, reach: +reach.toFixed(2), tc: S.lastSwingTc }; return gg; } /* GUN GAME: knife tier only */
    if (Z && Z.meleeArc && !TDON()) { zhits = Z.meleeArc(me.x, me.z, fx, fz, reach, dmg, { sever: !!(ws && ws.sever), blade: !!(ws && ws.blade), at: null }); } /* TDM: fists hit the match, not town zombies */
    let tdN = 0; try { if (TDON()) tdN = TD.melee(reach, dmg) || 0; } catch (e) { /* TDM */ }
    const cx = me.x + fx * reach * .5, cz = me.z + fz * reach * .5, rad = Math.max(.35, reach * .5 - .2);
    try { if (WL && WL.hitNear(cx, cz, rad + .3, dmg, { x: fx, z: fz }) && !TDON()) other++; } catch (e) { /* wildlife */ }
    let pv = 0; try { pv = (PV && !TDON()) ? PV.melee(cx, cz, rad, dmg) : 0; } catch (e) { /* pvp */ } /* TDM: PvP melee stays off */
    const n = zhits.length + other + pv + tdN;
    if (n) { noise(me.x, me.z, 12 + 4 * F.w);
      try { aud.impact ? aud.impact(meleeKind(wid, ws), { w: F.w }) : aud.hit(); } catch (e) { /* ignore */ }
      FX.kick(.16 + F.w * .3);
      if (F.heavy) { FX.stop(.025 + F.w * .025); for (const q of zhits) q.fz = Math.max(q.fz || 0, .03 + F.w * .02); } hitPop();
      if (pv) for (const r of PV.meleeHit) { const at = new THREE.Vector3(r.x - fx * .15, (r.y || 0) + 1.15, r.z - fz * .15); FX.blood(at, { x: fx, y: .25, z: fz }, 9 + Math.round(F.w * 8), 3 + F.w * 1.5); r._flin = .3; r._flinS = performance.now(); if (r.av && r.av.root) r.av.root.rotation.order = 'YXZ'; try { FX.decal(r.x + fx * .7, r.z + fz * .7, .45, r.y || 0); } catch (e) { /* fx */ } } }
    noise(me.x, me.z, 7); S.lastMelee = { id: wid, z: zhits.length, pv, other, reach: +reach.toFixed(2), tc: S.lastSwingTc }; return n; };
  // AQG-151: melee target soft lock removed at Keem's request ("Just remove auto aim"): a swing never turns the body / facing onto a nearby zombie or player, melee aims manually.
  const swingHit = () => { if (me.hitCd > 0 || me.drv || me.dead > 0 || S.atk > 0 || S.roll > 0) return; const w = bag.best(), P = me.av.motion, fists = w.name === 'fists', ws = WEAPONS[w.name], rate = ws ? ws.rate : (.55 + (w.dmg > 2 ? .1 : 0)); const F = weaponFeel(w.name, ws || { rate, dmg: 22 * w.dmg }); const T = meleeTiming(w.name, ws, rate); me.hitCd = rate; S.atk = rate; S.atkHit = T.tc; S.lastSwingTc = +T.tc.toFixed(3); S.combo++;
    if (P) { const anim = fists ? (S.combo % 2 ? 'Punch_Cross' : 'Punch_Jab') : 'Sword_Attack'; const cl = P.lib.clips[anim]; P.play(anim, { once: true, force: true, fade: .05, speed: cl ? (cl.duration * T.frac) / T.tc : 1, cb: () => { P.curName = ''; } }); /* v1.9.196: clip time at contact = frac * duration, so the arm / weapon is fully out exactly at the contact frame */ } try { aud.whoosh ? aud.whoosh(F.w, Math.max(0, T.tc * .35)) : aud.swing(); } catch (e) { /* ignore */ } };
  // ---- input ----
  // keyboard extras (story Input already maps E/F use, Space jump, Ctrl roll, C crouch, V view, Q swap, G grenade, R = alt action, J fire); B = bag
  const kd = e => { if (e.repeat) return; if (e.code === 'KeyB' && !GGON() && !TDON()) togglePanel('bag'); if (e.code === 'KeyN' && !GGON() && !TDON()) openArmory(); /* TDM: bag and shop stay town-only */ if (e.code === 'KeyK' && (me.drv || (me.ride && me.ride.car))) honkCar(me.drv || me.ride.car); }; addEventListener('keydown', kd); /* GUN GAME: bag and shop stay closed */
  const kdChat = e => { if (e.repeat || e.code !== 'Enter') return; if (e.isComposing || e.keyCode === 229) return; const inp = root.querySelector('.chatform input'); if (!inp) return; const ae = document.activeElement; const typing = ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName); if (typing) return; if (document.body.classList.contains('atq-pause')) return; e.preventDefault(); e.__atqHandled = true; inp.focus(); }; addEventListener('keydown', kdChat, true);
  let downCam = 0, camYaw = SPAWN.ry, camPitch = .42, camDist = CAM.dist, drag = null, followSt = {}; // desktop: look / fire / aim on the town canvas (#gl is hidden, so the story Input mouse path does not run here)
  const mouseUp = e => { if (e.button === 0) inp.mAtk = false; if (e.button === 2) inp.mAim = false; drag = null; }; addEventListener('mouseup', mouseUp);
  bindTownCanvas = (c) => {
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; if (matchMedia('(pointer:fine)').matches && !document.pointerLockElement && c.requestPointerLock) { try { c.requestPointerLock(); } catch (x) { /* ignore */ } } if (e.button === 0) { inp.mAtk = true; inp.edge.atk = true; } if (e.button === 2) inp.mAim = true; drag = [e.clientX, e.clientY]; });
    c.addEventListener('pointermove', e => { if (document.pointerLockElement === c) { inp.look.x += e.movementX * .0024 * (SET.sens || 1); inp.look.y += e.movementY * .0024 * (SET.sens || 1) * (SET.invertY ? -1 : 1); } else if (drag && e.pointerType === 'mouse') { inp.look.x += (e.clientX - drag[0]) * .005 * (SET.sens || 1); inp.look.y += (e.clientY - drag[1]) * .005 * (SET.sens || 1) * (SET.invertY ? -1 : 1); drag = [e.clientX, e.clientY]; } });
    c.addEventListener('pointerup', mouseUp);
  };
  bindTownCanvas(canvas);
  // driving buttons (same four as the story's truck HUD)
  const drvBind = [['#dGas', 'gas'], ['#dBrake', 'brake'], ['#dL', 'l'], ['#dR', 'r']].map(([id, k]) => { const e = $q(id); if (!e) return null; const on = v => ev => { ev.preventDefault(); drv[k] = v ? 1 : 0; e.classList.toggle('on', v); }; const dn = on(true), up = on(false); e.addEventListener('pointerdown', dn); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => e.addEventListener(t, up)); return [e, dn, up]; });
  { const e = $q('#dHorn'); if (e) { const dn = ev => { ev.preventDefault(); if (drv._hornOn) return; drv._hornOn = 1; e.classList.add('on'); honkCar(me.drv || (me.ride && me.ride.car)); }; const up = () => { drv._hornOn = 0; e.classList.remove('on'); }; e.addEventListener('pointerdown', dn); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => e.addEventListener(t, up)); drvBind.push([e, dn, up]); } }

  // pause (story's II button / Esc): Resume, Change look, Exit
  const acct = el('div', { cls: 'pauseacct' }); const refreshAcct = async () => { acct.innerHTML = ''; acct.append(el('div', {}, online ? '● Online' : '○ Solo (offline)')); const u = await getUser(); if (u) { const r = await getRole(); acct.append(el('div', {}, (u.user_metadata && u.user_metadata.name || u.email || 'Signed in') + (r === 'admin' ? ' · admin' : r === 'moderator' ? ' · mod' : '')), el('button', { on: { click: async () => { await signOut(); refreshAcct(); } } }, 'Sign out')); } else if (onl) { if (await googleEnabled()) acct.append(el('button', { on: { click: () => signInGoogle().catch(e => toast('Sign-in unavailable: ' + e.message)) } }, 'Sign in with Google')); else acct.append(el('div', {}, 'Guest · Google sign-in coming soon')); } };
  const setPauseVis = (on) => {
    pausePanel.style.display = on ? 'flex' : 'none';
    try { document.body.classList.toggle('atq-pause', !!on); } catch (e) { /* ignore */ }
    if (on) {
      try { MAP && MAP.close && MAP.close(); } catch (e) { /* map */ }
      try { qcHook && qcHook.close && qcHook.close(); } catch (e) { /* qc */ }
      try { danceHook && danceHook.close && danceHook.close(); } catch (e) { /* dance */ }
    }
  };
  const fillPause = () => {
    pausePanel.innerHTML = '';
    const grid = el('div', { cls: 'pausebtns' });
    const add = (label, opts = {}, wide = false) => {
      const b = el('button', opts, label);
      if (wide) b.classList.add('pausewide');
      if (label === 'Resume') b.classList.add('primary');
      grid.append(b);
      return b;
    };
    add('Resume', { on: { click: () => { setPauseVis(false); try { aud.resumeAll(); } catch (e) { /* ignore */ } } } }, true);
    add('Settings', { on: { click: () => { try { window.__atq && window.__atq.openSettings && window.__atq.openSettings('town'); } catch (e) { /* ignore */ } } } });
    add('📷 Photo mode', { on: { click: () => openTownPhoto() } }, true); /* PHOTO-HOOK: own row under Resume so d-pad down reaches it */
    const v = qcVoiceOf();
    const vName = (voiceOf(v) && voiceOf(v).name) || v;
    const lockedV = keemLocked(me && me.look, { isKeem: !!(me && me.av && me.av.isKeem), playAsKeem: !!(me && me.playAsKeem) });
    add(lockedV ? 'Voice: Jamal' : ('Voice: ' + vName), { on: { click: () => {
      if (lockedV) { toast('Keem always uses the Jamal voice', 1.6); return; }
      const g = bodyGender(me && me.look);
      const list = voicesFor(g, { readyOnly: true });
      if (!list.length) return;
      const i = Math.max(0, list.findIndex(x => x.id === v));
      const nv = setQcVoice(list[(i + 1) % list.length].id, me && me.look);
      const nm = (voiceOf(nv) && voiceOf(nv).name) || nv;
      toast('Voice: ' + nm, 1.6); fillPause();
    } } });
    /* v1.9.90: controller players can't reach the top bar, so the pause menu carries the main town panels too */
    [['Jobs', () => { if (ACT) ACT.openPanel(); }], ['Bag', () => togglePanel('bag')], ['Shop', () => openArmory()]].forEach(([t, fn]) => {
      add(t, { on: { click: () => { setPauseVis(false); try { aud.resumeAll(); } catch (e) { /* ignore */ } fn(); } } });
    });
    add('Daily rewards', { on: { click: () => { import('../../ui/loginDaily.js').then(m => m.openLogin()).catch(() => {}); } } }); // AQG-106
    add('Weekly challenges', { on: { click: () => { import('../../ui/weekly.js').then(m => m.openWeekly('town')).catch(() => {}); } } }); // v1.9.164
    add('Weekend Tournament', { on: { click: () => { import('../../ui/tournamentUi.js').then(m => m.openTournament('town')).catch(() => {}); } } }); // Weekend Survival Tournament board + trophies
    add('Cosmetics shop', { on: { click: () => { import('../../ui/cosShop.js').then(m => m.openCosShop('town')).catch(() => {}); } } }); // AQG-121 weapon skins, jackets, hats, backpacks
    add('Survivor Pass', { on: { click: () => { import('../../ui/survivorPass.js').then(m => m.openPass()).catch(() => {}); } } }); // AQG-SP
    add('Achievements', { on: { click: () => { import('../../ui/achievements.js').then(m => m.openAch()).catch(() => {}); } } }); // AQG-139
    if (FARM && FARM.deliveryActive && FARM.deliveryActive()) add('Abandon delivery', { on: { click: () => { setPauseVis(false); try { aud.resumeAll(); } catch (e) { /* ignore */ } FARM.abandonDelivery(); } } });
    if (STORY && STORY.active()) add('Abandon mission', { on: { click: () => { setPauseVis(false); try { aud.resumeAll(); } catch (e) { /* ignore */ } STORY.abandon(); } } });
    add('Change look', { on: { click: async () => {
      setPauseVis(false);
      try {
        const [{ openProfileScreen }, chars] = await Promise.all([import('../cloud.js'), import('../chars.js')]);
        const sid = chars.getActiveId && chars.getActiveId();
        await openProfileScreen('edit', { slotId: sid });
        const nl = chars.getPlayLook && chars.getPlayLook(chars.getActiveId && chars.getActiveId());
        if (nl) await wearLook(Object.assign({}, nl));
      } catch (e) { console.warn('[town] change look', e); }
      try { aud.resumeAll(); } catch (e) { /* ignore */ }
    } } });
    if (isStaffRole(net.me.role)) {
      add('Staff tools', { on: { click: () => { openStaffSheet(); } } });
    }
    const others = [...remotes.values()].filter(r => r && r.uid);
    if (others.length) add('Report a player', { on: { click: () => { openReportSheet(others); } } });
    add('Exit to menu', { on: { click: () => exit() } }, true);
    if (FRCODE) pausePanel.append(friendRow()); // AQG-112
    pausePanel.append(el('h3', {}, 'Paused'), grid, acct); refreshAcct();
  };
  const openSheet = (title, rows) => {
    setPauseVis(true);
    pausePanel.innerHTML = '';
    const sheet = el('div', { cls: 'pausesheet' });
    rows.forEach(r => sheet.append(r));
    pausePanel.append(el('h3', {}, title), sheet, el('button', { cls: 'pausewide', on: { click: () => fillPause() } }, 'Back'));
  };
  const openReportSheet = (list) => {
    const rows = list.map(r => el('button', { on: { click: () => { fileReport({ type: 'player', user: r.uid, reason: 'player' }).then(() => toast('Report sent')).catch(e => toast(friendlyModError(e))); fillPause(); } } }, 'Report ' + (r.name || 'player')));
    openSheet('Report a player', rows);
  };
  const kickNearby = r => { kickPlayer(r.uid, room, '').then(() => { emitStaff({ t: 'kick', user: r.uid }); toast('Kicked ' + (r.name || '')); fillPause(); }).catch(e => toast(friendlyModError(e))); };
  const muteNearby = r => { mutePlayer(r.uid, 60, '').then(() => toast('Muted')).catch(e => toast(friendlyModError(e))); };
  const openStaffSheet = () => {
    const list = [...remotes.values()].filter(r => r && r.uid);
    const rows = list.length ? list.map(r => {
      const wrap = el('div', { cls: 'stacts' });
      wrap.append(
        el('div', {}, r.name || 'Player'),
        el('button', { on: { click: () => { kickNearby(r); } } }, 'Kick'),
        el('button', { on: { click: () => { muteNearby(r); } } }, 'Mute 1h'),
        el('button', { on: { click: () => { fileReport({ type: 'player', user: r.uid, reason: 'player' }).then(() => toast('Report sent')).catch(e => toast(friendlyModError(e))); } } }, 'Report')
      );
      return wrap;
    }) : [el('div', { cls: 'small' }, 'No signed-in players nearby.')];
    openSheet('Staff tools', rows);
  };
  const openPause = () => { if (pausePanel.style.display === 'flex') { fillPause(); return; } setPauseVis(true); fillPause(); };
  const reopenPause = () => { setPauseVis(true); fillPause(); };
  /* PHOTO-HOOK: photo mode in the town. The world keeps running (online can't pause); you stand still and take no damage while it is open. */
  const openTownPhoto = () => { if (PGA && PGA.photo) return; setPauseVis(false); try { aud.resumeAll(); } catch (e) { /* ignore */ } const fp0 = fp; fp = false;
    PGA = PGA || { camera: cam, scene, renderer, composer: null, audio: aud, photo: null, player: { root: { position: new THREE.Vector3() } }, resize: () => { try { renderer.setSize(innerWidth, innerHeight, false); } catch (e) { /* ignore */ } } };
    PGA.player.root.position.set(me.x, (me.av && me.av.root ? me.av.root.position.y : me.y) || 0, me.z);
    photoOpen(PGA, () => { fp = fp0; reopenPause(); }); };
  const togglePause = () => { const on = pausePanel.style.display !== 'flex'; if (on) openPause(); else { setPauseVis(false); try { aud.resumeAll(); } catch (e) { /* ignore */ } } };
  shim.onPause = togglePause; const pauseB = $q('#btnPause'); const pauseH = e => { e.preventDefault(); e.stopPropagation(); togglePause(); }; pauseB.addEventListener('touchstart', pauseH, { passive: false }); pauseB.addEventListener('click', pauseH);
  // Online can't freeze the world, but leaving the app should open pause, drop input, and mute until Resume.
  let townOn = true;
  const offLeave = onAppLeave(() => { if (!townOn) return; try { net.away(true); } catch (e) { /* v1.9.230: peers keep us (marked away) instead of dropping us after 15 s */ } openPause(); try { aud.suspendAll(); } catch (e) { /* ignore */ } });
  const offReturn = onAppReturn(() => { if (!townOn) return; try { net.resumed(); net.away(false); } catch (e) { /* v1.9.230: fresh grace for everyone before the pruner runs */ } openPause(); });
  net.onAway = (p, on) => { const r = remotes.get(p.id); const m = r && r.tag && r.tag.material; if (m) { m.transparent = true; m.opacity = on ? .45 : 1; } }; /* v1.9.230: an away player's name tag dims */
  // v1.9.233: on-foot players vs cars use the car's real footprint (a rotated box: length x body width) instead of the two bumper circles,
  // which left a gap at the doors you could walk straight through. Trailers keep their circles. Returns the pushed-out point or null.
  const carObbPush = (k, px, pz, r) => {
    const s = Math.sin(k.ry || 0), c = Math.cos(k.ry || 0); const dx = px - k.x, dz = pz - k.z;
    const hl = (k.L || 4.5) / 2 - .04, hw = k.hw || .95; if (Math.abs(dx) > hl + hw + r + .5 || Math.abs(dz) > hl + hw + r + .5) return null;
    const u = dx * s + dz * c, v = dx * c - dz * s; // along the car / across it
    const cu = clamp(u, -hl, hl), cv = clamp(v, -hw, hw); let nu, nv;
    if (u === cu && v === cv) { const eu = hl - Math.abs(u), ev = hw - Math.abs(v); if (ev <= eu) { nu = u; nv = (v >= 0 ? 1 : -1) * (hw + r); } else { nu = (u >= 0 ? 1 : -1) * (hl + r); nv = v; } } // centre inside: out through the nearest side
    else { const du = u - cu, dv = v - cv, d = Math.hypot(du, dv); if (d >= r - 1e-4) return null; nu = cu + du / d * r; nv = cv + dv / d * r; } // slide along the side / round the corner
    return [k.x + nu * s + nv * c, k.z + nu * c - nv * s];
  };
  const trailerCircles = (k) => (k.trailer && k.trailer.circles ? k.trailer.circles() : []);
  const pushFromCars = (px, pz, r, lift) => { for (let it = 0; it < 2; it++) { let moved = false; for (const k of cars) { if (k === me.drv) continue; if (lift != null && carTop(k) && carTop(k) <= lift) continue; /* AQG-146: you are on / above this parked car */ const o = carObbPush(k, px, pz, r); if (o) { px = o[0]; pz = o[1]; moved = true; } for (const [cx, cz] of trailerCircles(k)) { const ddx = px - cx, ddz = pz - cz, d = Math.hypot(ddx, ddz), rr = (k.trailer.rad || k.rad) + r; if (d < rr && d > 1e-4) { px = cx + ddx / d * rr; pz = cz + ddz / d * rr; moved = true; } } } if (!moved) break; } return [px, pz]; };
  const insideCar = (x, z, r, skip) => cars.some(k => k !== skip && k !== me.drv && !!carObbPush(k, x, z, r));
  const collideMe = (p, dx, dz, r, lift) => { const twIn = W.towerAt && W.towerAt(p.x, p.z); let [px, pz] = twIn && insideTower(twIn, p.x, p.z) ? [p.x + dx, p.z + dz] : col.push(p.x + dx, p.z + dz, r, undefined, lift); { const q = pushFromCars(px, pz, r, lift); if (q[0] !== px || q[1] !== pz) { if (col.push(q[0], q[1], r * .8, undefined, lift)[2] && !col.push(p.x, p.z, r * .8, undefined, lift)[2]) return; /* a car would push you into a wall: stay put instead of clipping in */ px = q[0]; pz = q[1]; } } if (slopeBlocked(W, p.x, p.z, px, pz)) return; p.x = clamp(px, -BOUNDS.x + 3, BOUNDS.x - 3); p.z = clamp(pz, -BOUNDS.z + 3, BOUNDS.z - 3); };
  /* AQG-146 climbing: parked cars and low props (crates, dumpsters, tyre stacks, benches, picnic tables, hay bales, low fences) have a top you can
     jump onto / vault over. Cars only while parked (a car that drives off just pushes you away again); trucks, semis and buses stay walls. */
  const carTop = (k) => { if (!k || k.heavy || k.trailer || Math.abs(k.v || 0) > .6 || k === me.drv) return 0; const ry = k.roofY || 1.45; if (ry > 1.85 || (k.L || 4.5) > 6.2) return 0; return Math.min(1.3, Math.max(.95, ry - .22)); };
  const climbables = (x, z, R) => { const out = col.near ? col.near(x, z, R).filter(c => c.h != null) : []; for (const k of cars) { const top = carTop(k); if (!top || Math.abs(k.x - x) > R + 4 || Math.abs(k.z - z) > R + 4) continue; const sn = Math.sin(k.ry), cs = Math.cos(k.ry), hl = (k.L || 4.5) / 2 - .45, e = .8; for (let u = -hl; u <= hl + 1e-3; u += Math.max(.3, hl / 3)) { const cx = k.x + sn * u, cz = k.z + cs * u; out.push({ x0: cx - e, x1: cx + e, z0: cz - e, z1: cz + e, h: top, car: k }); } /* squares along the body = the whole roof / hood, not just the two bumper circles */ } return out; };
  const solidAt = (x, z, r, lift) => { if (col.push(x, z, r, undefined, lift)[2]) return true; for (const k of cars) { if (k === me.drv) continue; const top = carTop(k); if (top && top <= lift) continue; if (carObbPush(k, x, z, r)) return true; for (const [cx, cz] of trailerCircles(k)) if (Math.hypot(x - cx, z - cz) < (k.trailer.rad || k.rad) + r) return true; } return false; };
  const stubP = { root: { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } }, oneShot: null, play() {}, locomote() { return true; } };
  const CTX = () => ({ P: me.av.motion || (stubP.root = me.av.root, stubP), s: S, I: inp, set: shim.settings || SET, yaw: camYaw + Math.PI, fp, gun: !!curGun(), holdId: heldId(), aimTwist: true, runMul: 1, audio: aud, onMeleeHit: meleeLand, collide: collideMe, climbables: me.ly == null ? climbables : null, solidAt, uncrouch: () => { shim.state.crouch = false; }, onBufferedJump: () => { if (!me.drv && !me.ride && !me.rest && me.dead <= 0) tryJump(CTX()); } });
  // footsteps: two per locomotion cycle, surface by location (road / grass / indoors), positional
  const surfAt = (x, z) => { if (insideB(x, z)) return 'wood'; if (Math.abs(Math.abs(x) - 24) < 6.2 || Math.abs(Math.abs(z) - 24) < 6.2) return 'asphalt'; return 'grass'; };
  const stepSnd = (P, x, z, vol, who) => { if (!P || !aud.ctx) return; let ph; if (P.locoOn) ph = P.locoPh; else if (P.cur && /Walk|Jog|Sprint|Crouch_Fwd/.test(P.curName)) ph = (P.cur.time / P.cur.getClip().duration) % 1; else { P._ph = -1; return; }
    const prev = P._ph ?? -1; P._ph = ph; if (prev < 0) return; if (!((prev < .02 && ph >= .02) || (prev < .52 && ph >= .52) || (ph < prev && ph >= .02))) return; const pos = { x, y: 0, z }; if (who !== 'p' && aud.dist && aud.dist(pos) > 28) return; try { aud.footstep(surfAt(x, z), pos, vol, 'p'); } catch (e) { /* ignore */ } };
  // swap weapon: cycle through melee and guns in the bag; G throws a grenade
  const meleeOrGun = k => ITEMS[k] && (ITEMS[k].melee || ITEMS[k].gun);
  const swapWeapon = () => { if (GGON()) return; /* GUN GAME: the ladder picks the gun */ try { MK && MK.setHeld(false, true); } catch (e) { /* AQG-142 */ } const list = ['fists', ...Object.keys(bag.items).filter(meleeOrGun)]; const i = (list.indexOf(bag.pref || 'fists') + 1) % list.length; bag.pref = list[i]; equipVisual(); const g = curGun(); toast(g ? WEAPONS[g].name : bag.best().name, 1.1, 'wep'); try { aud.play('cloth', { vol: .4 }); } catch (e) { /* ignore */ } };
  // ---- guns (story-mode stats + sounds; hitscan against the town zombies) ----
  const GS = { mag: { pistol: 12 }, cd: 0, rl: 0, rlId: null, shown: null, mesh: null, tr: null, trT: 0, mf: 0, mT: 0, mz: null, mfl: null };
  let MK = null; const medHeld = () => !!(MK && MK.isHeld()); /* AQG-142: med kit in hand = no gun / melee in hand */
  const curGun = () => { if (medHeld()) return null; const p = bag.pref; return p && ITEMS[p] && ITEMS[p].gun && bag.count(p) ? ITEMS[p].gun : null; };
  const ammoId = g => ITEMS[g].ammo; const ammoCount = g => bag.count(ammoId(g));
  const mountGun = (P, g, old, av) => { if (old && old.parent) old.parent.remove(old); if (!g || !P) return null; const m = weaponMesh(g); try { if (!av || av === me.av) { window.__atqPaintWeapon && window.__atqPaintWeapon(m); } else applyWeaponSkin(m, av._cosSkin || null); } catch (e) { /* rewards finish / AQG-121 skin (other players show their own skin), optional */ } try { if (ITEMS[g] && ITEMS[g].gun) applySuppressor(m, wbSil(window.__atq && window.__atq.save, g)); } catch (e) { /* suppressor is cosmetic */ } const h = new THREE.Group(); h.add(m); mountHeld(P, h, g); return h; };
  const heldId = () => { if (PHON()) return null; /* Prop Hunt: the paintball pistol is the only weapon (propHunt.js) */ if (medHeld()) return 'medkit'; const g = curGun(); if (g) return g; const p = bag.pref; return p && p !== 'fists' && ITEMS[p] && ITEMS[p].melee && bag.count(p) ? p : null; };
  const equipVisual = () => { const g = heldId(); const P = me.av && me.av.motion; const vmWant = g || 'fists'; if (GS.shown === g && (GS.mesh || !g || !P) && townVm.userData.id === vmWant) return; GS.shown = g; GS.mesh = mountGun(P, g, GS.mesh, me.av); try { const vmW = (g && g !== 'fists') ? weaponMesh(g) : null; if (vmW) { try { window.__atqPaintWeapon && window.__atqPaintWeapon(vmW); } catch (e) {} try { if (ITEMS[g] && ITEMS[g].gun) applySuppressor(vmW, wbSil(window.__atq && window.__atq.save, g)); } catch (e) {} } setViewWeapon(townVm, vmW, vmWant); } catch (e) { /* vm */ } };
  window.__atqWbRefresh = () => { GS.shown = undefined; try { equipVisual(); } catch (e) { /* vm */ } try { syncWeaponBar(); } catch (e) { /* bar */ } }; /* AQG-114: the Weapon Workbench re-mounts the held gun after a purchase (suppressor mesh) */
  const equipWeapon = (id) => { if (id === 'medkit') { if (MK) MK.setHeld(true); return; } if (MK && MK.isHeld() && (id === 'fists' || (meleeOrGun(id) && bag.count(id)))) MK.setHeld(false, true); if (id !== 'fists' && !(meleeOrGun(id) && bag.count(id))) return; bag.pref = id; equipVisual(); const g = curGun(); toast(g ? WEAPONS[g].name : (id === 'fists' ? 'Fists' : (ITEMS[id] && ITEMS[id].n) || bag.best().name), 1.1, 'wep'); try { aud.play('cloth', { vol: .4 }); } catch (e) { /* ignore */ } try { syncWeaponBar(); } catch (e) { /* ignore */ } };
  const gst = (g) => wbStat(window.__atq && window.__atq.save, g); /* AQG-114: gun stats incl. Weapon Workbench upgrades */
  const startReload = () => { if (GGON()) return false; /* GUN GAME: infinite ammo, no reload */ const g = curGun(); if (!g || GS.rl > 0) return false; const w = gst(g); const have = GS.mag[g] || 0; if (have >= w.mag || ammoCount(g) <= 0) return false; if (inp) inp.tAim = false; GS.rl = w.reload; GS.rlId = g; try { aud.reload ? aud.reload(g) : aud.click(g); } catch (e) { /* ignore */ } const P = me.av.motion; const movingNow = inp.move.length() > 0.15 || (S.spd || 0) > 0.5; if (P && !fp && !movingNow) P.play('Pistol_Reload', { once: true, force: true, speed: 1.4 / w.reload, cb: () => { P.curName = ''; } }); return true; };
  const finishReload = () => { const g = GS.rlId; GS.rlId = null; if (!g) return; const w = gst(g); const n = Math.min(w.mag - (GS.mag[g] || 0), ammoCount(g)); if (n > 0) { bag.remove(ammoId(g), n); GS.mag[g] = (GS.mag[g] || 0) + n; } try { aud.click(g); } catch (e) { /* ignore */ } };
  const hitRay = (ox, oz, dx, dz, range) => { let wall = range; for (let t = .6; t < range; t += .4) if (col.hit(ox + dx * t, oz + dz * t, .06)) { wall = t; break; } return wall; };
  let WD_P = null; /* v1.9.261: one scratch vector for every shot */
  const wallDist = (ray, range, ign) => { const nr = ray.near || 0; const own = ign || me.drv || (me.ride && me.ride.car); const p = WD_P || (WD_P = new THREE.Vector3()); for (let t = nr + .25; t < range + nr; t += .3) { ray.at(t, p); if (p.y < .05 || camBlocked(W, cars, own, p.x, p.y, p.z)) return Math.max(nr + .05, t - .15); } return range + nr; };
  const ensureFx = () => { if (GS.tr && GS.mz && GS.mfl) return; if (!GS.tr) { const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); GS.tr = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: .9 })); GS.tr.frustumCulled = false; GS.tr.visible = false; scene.add(GS.tr); } if (!GS.mfl) { GS.mfl = new THREE.PointLight('#ffc070', 0, 7, 2); GS.mfl.castShadow = false; scene.add(GS.mfl); } if (!GS.mz) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.45, 'rgba(255,180,60,.8)'); gr.addColorStop(1, 'rgba(255,80,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const mt = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); GS.mz = new THREE.Sprite(mt); GS.mz.scale.setScalar(.5); GS.mz.visible = false; scene.add(GS.mz); } };
  ensureFx(); // v1.9.233: the muzzle-flash light exists from the first frame. Creating it on the first shot changed the scene's light count, which forces three.js to recompile EVERY material's shader mid-fight (programs 179 -> 244, a long freeze plus a lot of GPU memory on iPhones).
  const AG = { get camera() { return cam; }, get renderer() { return { domElement: canvas }; }, get input() { return inp; }, get state() { return S; }, get settings() { return shim.settings || SET; }, get player() { return me.av && me.av.motion; }, get hand() { return GS.mesh; }, get weaponMeshes() { const id = curGun(); return id && GS.mesh ? { [id]: GS.mesh } : {}; }, get save() { return { cur: curGun(), mags: GS.mag }; }, get ws() { const id = curGun(); return id ? WEAPONS[id] : {}; }, get cam() { return { get yaw() { return camYaw + Math.PI; }, set yaw(v) { camYaw = v - Math.PI; }, get pitch() { return lookPitch; }, set pitch(v) { lookPitch = fpPitch = v; }, get fp() { return fp; } }; }, get vmMesh() { return townVm && townVm.userData.vmMesh; }, get muzzle() { return GS.mz; }, get mLight() { return GS.mfl; }, get tracer() { return GS.tr; }, get mT() { return GS.mT || 0; }, set mT(v) { GS.mT = v; }, get trT() { return GS.trT || 0; }, set trT(v) { GS.trT = v; }, get _trEnd() { return GS._trEnd; }, set _trEnd(v) { GS._trEnd = v; }, get paused() { return pausePanel.style.display === 'flex'; }, get cut() { return null; }, get dying() { return me.dead > 0; }, get dlgCur() { return null; }, get truck() { return { driving: !!me.drv }; }, alive: () => (Z && Z.alive ? Z.alive() : (Z && Z.zombies || []).filter(z => !z.dead)), wallDist, aimRay(pellets = 1, exact = false) { return aimRayFrom(this, pellets, exact); } };
  const fireGun = () => { const g = curGun(); if (!g || me.drv || me.dead > 0 || S.roll > 0 || GS.cd > 0 || GS.rl > 0) return; const w = gst(g);
    if (GGON()) GS.mag[g] = w.mag || 12; /* GUN GAME: the ladder gun does not run dry */
    else if ((GS.mag[g] || 0) <= 0) { try { aud.click(g); } catch (e) { /* ignore */ } GS.cd = .3; if (ammoCount(g) > 0) startReload(); else toast('Out of ammo'); return; }
    if (!GGON()) GS.mag[g]--; GS.cd = w.rate; S.shotT = .5; const P = me.av.motion; try { aud.shot(g, w.sil ? { sil: 1 } : undefined); } catch (e) { /* ignore */ } const GF0 = weaponFeel(g, w); FX.kick(GF0.w > .3 ? .28 : .1); lookPitch = clamp(lookPitch + (g === 'sniper' ? .05 : .015) * (S.aim ? .5 : 1) * (w.auto ? .5 : 1), -1.2, 1.1); fpPitch = lookPitch; camYaw += (Math.random() - .5) * .012; /* v1.9.196 recoil kick (same numbers as the story) */
    if (P && !fp && (P.curName.startsWith('Pistol') || P.curName === 'Idle_Loop')) P.play('Pistol_Shoot', { once: true, force: true, speed: 2, cb: () => { P.curName = ''; } });
    ensureFx(); const mz = muzzleWorld(AG, new THREE.Vector3()); if (GS.mz) { GS.mz.position.copy(mz); GS.mz.visible = true; GS.mz.material.rotation = Math.random() * 6; } GS.mfl.position.copy(mz); GS.mfl.color.set('#ffc070'); GS.mfl.intensity = 6; GS.mT = .05;
    const n = w.pellets || 1; let end = null, hits = 0, headHit = false;
    /* AQG-151: no gun target lock / shot magnetism: bullets fly exactly where the crosshair points (manual aim, as before AQG-125) */
    for (let k = 0; k < n; k++) { const ray = AG.aimRay(n); const nr = ray.near || 0; let best = null, bd = wallDist(ray, w.range); try { const sc = shotClip(W.col, ray.origin.x, ray.origin.y, ray.origin.z, ray.direction.x, ray.direction.y, ray.direction.z, nr + .1, bd); if (sc < bd) bd = sc; const sf = shotClipFarm(W.mlvs, ray.origin.x, ray.origin.y, ray.origin.z, ray.direction.x, ray.direction.y, ray.direction.z, nr + .1, bd); if (sf < bd) bd = sf; } catch (e) { /* exact wall clip: house walls, buildings and solid props stop every bullet in every mode */ }
      if (GGON()) { try { const gh = GG.rayHit(ray, bd); if (gh) { bd = gh.t; best = { gg: gh, head: !!gh.head }; } } catch (e) { /* GUN GAME */ } }
      else { if (TDON()) { try { const c = TD.clipRay(ray, bd); if (c < bd) bd = c; } catch (e) { /* TDM wall */ } }
      if (!TDON() && !INFON()) for (const z of AG.alive()) { const hc = capsOf(z) ? hitChar(ray, z, bd) : null; if (hc && !(hc.head && z.noHead)) { bd = hc.t; best = { z, head: !!hc.head }; } }
      if (WL && !TDON() && !INFON()) { try { const dh = WL.rayHit(ray, bd); if (dh) { bd = dh.t; best = { deer: dh.a }; } } catch (e) { /* wildlife */ } }
      if (INFM) { try { const ih = INFM.rayHit(ray, bd); if (ih) { bd = ih.t; best = { inf: ih }; } } catch (e) { /* INFECTION */ } }
      if (PV && !TDON() && !FFAON() && !INFON()) { try { const ph = PV.rayHit(ray, bd, w.range); if (ph) { bd = ph.t; best = { pl: ph.r, head: ph.head, mul: ph.mul }; } } catch (e) { /* pvp */ } } }
      if (TDON()) { try { const th = TD.rayHit(ray, bd); if (th) { bd = th.t; best = { td: th }; } } catch (e) { /* TDM */ } }
      if (FFAON()) { try { const fh = FFA.rayHit(ray, bd); if (fh) { bd = fh.t; best = { ffa: fh }; } } catch (e) { /* ffa */ } }
      end = ray.at(bd, new THREE.Vector3());
      if (!best && k < 3 && bd < w.range + nr - .5) { const ed = ray.direction; FX.sparks(end, ed, true); FX.sparks(end, ed, false); }
      if (best && best.gg) { if (GG.confirmHit(best.gg, w.dmg * (best.head ? 2 : 1))) { hits++; if (best.head) headHit = true; try { k === 0 && aud.gunHit(!!best.head, GF0.w); } catch (e) { /* ignore */ } FX.blood(end, ray.direction, (best.head ? 14 : 8) * (n > 1 ? .5 : 1) | 0, 3); } }
      else if (best && best.td) { try { TD.onShot(best.td, w.dmg); hits++; if (best.td.head) headHit = true; try { k === 0 && aud.gunHit(!!best.td.head, GF0.w); } catch (e2) { /* ignore */ } } catch (e) { /* TDM */ } }
      else if (best && best.ffa) { const fh = best.ffa; const dmg = w.dmg * (fh.head ? 2 : 1) * (n > 1 ? 0.5 : 1); if (FFA.hitTarget(fh, dmg)) { hits++; if (fh.head) headHit = true; try { k === 0 && aud.gunHit(!!fh.head, GF0.w); } catch (e) { /* ignore */ } FX.blood(end, ray.direction, (fh.head ? 14 : 8) * (n > 1 ? .5 : 1) | 0, 3); } }
      else if (best && best.inf) { if (INFM.hit(best.inf, w.dmg)) { hits++; if (best.inf.head) headHit = true; try { k === 0 && aud.gunHit(!!best.inf.head, GF0.w); } catch (e) { /* ignore */ } FX.blood(end, ray.direction, 6, 2.5); } } /* INFECTION */
      else if (best && best.pl) { if (PV.hit(best.pl, w.dmg * (best.head ? 2 : 1) * (best.mul || 1))) { hits++; if (best.head) headHit = true; try { k === 0 && aud.gunHit(!!best.head, GF0.w); } catch (e) { /* ignore */ } FX.blood(end, ray.direction, (best.head ? 14 : 8) * (n > 1 ? .5 : 1) | 0, 3); best.pl._flin = .3; best.pl._flinS = performance.now(); if (best.pl.av && best.pl.av.root) best.pl.av.root.rotation.order = 'YXZ'; } }
      else if (best && best.deer) { const dir = ray.direction.clone().setY(0); if (dir.lengthSq() < 1e-6) dir.set(Math.sin(me.ry), 0, Math.cos(me.ry)); else dir.normalize(); WL.hurt(best.deer, w.dmg, dir); hits++; FX.blood(end, dir, 6, 2.5); try { k === 0 && aud.gunHit(false, GF0.w); } catch (e) { /* ignore */ } }
      else if (best && best.z && Z && Z.hurt) { const dmg = w.dmg * (best.head ? 2.5 : 1); const dir = ray.direction.clone().setY(0); if (dir.lengthSq() < 1e-6) dir.set(Math.sin(me.ry), 0, Math.cos(me.ry)); else dir.normalize(); Z.hurt(best.z, dmg, dir, { head: best.head, gun: true, player: true, at: end.clone(), pellets: n > 1 }); hits++; if (best.head) headHit = true; try { k === 0 && aud.gunHit(!!best.head, GF0.w); } catch (e) { /* ignore */ } try { Z.wound && Z.wound(best.z, dir, best.head); } catch (e) { /* ignore */ } } }
    if (end) { GS.tx = end.x; GS.tz = end.z; GS._trEnd = end.clone(); const a = GS.tr.geometry.attributes.position; a.setXYZ(0, mz.x, mz.y, mz.z); a.setXYZ(1, end.x, end.y, end.z); a.needsUpdate = true; GS.tr.visible = !(w.flame || w.gl); GS.trT = .05; }
    if (w.gl && end) explodeAt(end.x, end.z, true); if (w.flame) flamePuff(me.x, me.z, me.ry, me.y);
    /* Keem: "them aim still gets orange on guns when I'm shooting at zombies, put it back to normal" (Online MP).
       The gun-hit marker used to flash the MP crosshair pale orange (#fc8, body hit) or red (#f44, headshot) for 120 ms, which reads as the old auto-lock tint.
       The Online Multiplayer crosshair now always stays the normal white "+" while shooting. Damage, hit sounds and blood are unchanged. */
    noise(me.x, me.z, w.sil ? SIL_NOISE : (w.quiet ? 12 : 46)); const nt = performance.now(); if (nt - (GS.netT || 0) > 250) { /* v1.9.230: at most 4 shot events a second for every gun (full-auto used to send ~9/s) */ GS.netT = nt; net.evt({ t: 'shot', x: me.x, z: me.z, ex: GS.tx, ez: GS.tz, g, y: me.y, s: w.sil ? 1 : undefined }); } S.lastShot = { g, hits, mag: GS.mag[g], head: headHit }; };
  const showTracer = (ox, oz, ex, ez, y, noLine) => { ensureFx(); const a = GS.tr.geometry.attributes.position; a.setXYZ(0, ox, (y || 0) + 1.25, oz); a.setXYZ(1, ex, (y || 0) + 1.2, ez); a.needsUpdate = true; GS.tr.visible = !noLine; GS.trT = .05; GS.mfl.position.set(ox, (y || 0) + 1.3, oz); GS.mfl.intensity = 8; GS.mT = .05; };
  // flamethrower stream: a few additive fire sprites flung out of the muzzle (cosmetic; damage is the short-range hit-scan above)
  const FL = { live: [], pool: [] };
  const flamePuff = (ox, oz, ry, y) => { if (!GR.fireT) GR.fireT = fxTex('fire'); for (let k = 0; k < 3; k++) { let q = FL.pool.pop(); if (!q) { q = new THREE.Sprite(new THREE.SpriteMaterial({ map: GR.fireT, color: '#ff9a30', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); q.renderOrder = 7; scene.add(q); } const a = ry + (Math.random() - .5) * .22, sp = 7 + Math.random() * 3; q.position.set(ox + Math.sin(a) * .5, (y || 0) + 1.2, oz + Math.cos(a) * .5); q.visible = true; q.material.opacity = 1; FL.live.push({ q, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: .6 + Math.random() * .6, t: 0 }); } };
  const stepFlames = dt => { for (let i = FL.live.length - 1; i >= 0; i--) { const f = FL.live[i]; f.t += dt; const u = f.t / .5; if (u >= 1) { f.q.visible = false; FL.pool.push(f.q); FL.live.splice(i, 1); continue; } f.q.position.x += f.vx * dt; f.q.position.z += f.vz * dt; f.q.position.y += f.vy * dt; f.q.scale.setScalar(.5 + u * 2.2); f.q.material.opacity = (1 - u) * .9; f.q.material.color.setRGB(1, 1 - u * .55, .35 - u * .3); } };
  const stepGun = dt => { stepFlames(dt); GS.cd = Math.max(0, GS.cd - dt); S.reload = GS.rl; if (GS.rl > 0) { GS.rl -= dt; if (GS.rl <= 0) finishReload(); } if (GS.trT > 0) { GS.trT -= dt; if (GS.trT <= 0 && GS.tr) GS.tr.visible = false; } if (GS.mT > 0) { GS.mT -= dt; if (GS.mT <= 0) { if (GS.mz) GS.mz.visible = false; if (GS.mfl) GS.mfl.intensity = 0; } } };
  // ---- grenades (story numbers: throw 13 m/s + 4.5 up, 1.7 s fuse, big fireball) ----
  const GR = { live: [], ball: null, light: null, geo: null };
  const fxTex = (kind) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); if (kind === 'fire') { gr.addColorStop(0, 'rgba(255,240,180,1)'); gr.addColorStop(.4, 'rgba(255,140,30,.8)'); gr.addColorStop(1, 'rgba(120,20,0,0)'); } else { gr.addColorStop(0, 'rgba(70,66,62,.95)'); gr.addColorStop(.55, 'rgba(48,46,44,.55)'); gr.addColorStop(1, 'rgba(30,30,30,0)'); } x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  /* v1.9.233: grenade blast light pre-created at load (same shader-recompile reason as the muzzle light); a new town visit gets fresh grenade sprites in ITS scene (GR is module-level and kept the old visit's scene objects). */
  Object.assign(GR, { live: [], ball: null, core: null, parts: [] }); GR.light = new THREE.PointLight('#ff9040', 0, 60, 2); GR.light.castShadow = false; scene.add(GR.light);
  const boomFx = (x, z) => { if (!GR.ball) { GR.fireT = fxTex('fire'); GR.smokeT = fxTex('smoke'); const sm = (c, op) => new THREE.SpriteMaterial({ map: GR.fireT, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: op }); GR.ball = new THREE.Sprite(sm('#ffb050', 1)); GR.core = new THREE.Sprite(sm('#fff4c8', 1)); GR.ball.renderOrder = GR.core.renderOrder = 7; if (!GR.light || GR.light.parent !== scene) { GR.light = new THREE.PointLight('#ff9040', 0, 60, 2); scene.add(GR.light); } scene.add(GR.ball, GR.core); GR.parts = []; GR.flashEl = el('div', { style: 'position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:6' }); root.append(GR.flashEl); }
    GR.ball.visible = GR.core.visible = true; GR.ball.position.set(x, .9, z); GR.core.position.copy(GR.ball.position); GR.bt = 0; GR.light.position.set(x, 2.5, z); GR.light.intensity = 120; GR.R = 6;
    const dm = Math.hypot(me.x - x, me.z - z); GR.fa = Math.max(0, Math.min(1, 1 - dm / 45)) * .9; GR.ft = 0; GR.shake = Math.max(0, Math.min(1, 1 - dm / 50));
    const add = (kind, n) => { for (let k = 0; k < n; k++) { const fire = kind === 'fire'; const m = new THREE.SpriteMaterial({ map: fire ? GR.fireT : GR.smokeT, transparent: true, depthWrite: false, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 1 }); const sp = new THREE.Sprite(m); const a = Math.random() * 6.283, v = fire ? 3 + Math.random() * 6 : 1 + Math.random() * 3; sp.position.set(x + Math.cos(a) * .4, .5 + Math.random() * .8, z + Math.sin(a) * .4); const s0 = fire ? 1.2 : 1.6; sp.scale.setScalar(s0); sp.renderOrder = 6; scene.add(sp); GR.parts.push({ sp, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: fire ? 2 + Math.random() * 4 : 1.8 + Math.random() * 2.2, life: fire ? .5 + Math.random() * .5 : 2.2 + Math.random() * 1.4, age: 0, s0, s1: fire ? 2.8 : 5.5 + Math.random() * 2, fire }); } };
    if (GR.parts.length > 70) { for (const q of GR.parts.splice(0, GR.parts.length - 70)) { scene.remove(q.sp); q.sp.material.dispose(); } } add('fire', 12); add('smoke', 16);
    try { aud.at && aud.at({ x, y: 1, z }); aud.explode(); } catch (e) { /* ignore */ } };
  const boomZeds = (x, z, o = {}) => { const R = 6; try { WL && WL.boom(x, z, R); } catch (e) { /* wildlife */ } try { if (o.player && Z && Z.blastBandits) Z.blastBandits(x, z, R, o); } catch (e) { /* bandits */ } if (Z && Z.killNear) { for (const q of Z.list()) { if (q.dead) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < R) Z.killNear(q.x, q.z, .3, 260 * (1 - d / R / 1.5), { x: (q.x - x) / (d || 1), z: (q.z - z) / (d || 1) }, o); } } };
  const explodeAt = (x, z, mine) => { boomFx(x, z); if (Z && Z.authority) boomZeds(x, z, mine ? { player: true } : {}); else if (mine && Z) boomZeds(x, z, { player: true, predictOnly: true }); const R = 6; if (mine) { const dm = Math.hypot(me.x - x, me.z - z); if (dm < R * .6) hurt(Math.round(45 * (1 - dm / (R * .6)))); try { if (FFAON()) FFA.onBoom(x, z); } catch (e) { /* ffa */ } noise(x, z, 70); net.evt({ t: 'boom', x, z }); S.lastBoom = { x, z, t: performance.now() }; } };
  const throwGren = () => { if (bag.count('grenade') <= 0) { toast('No grenades'); return; } if (me.drv || me.dead > 0) return; bag.remove('grenade', 1); try { syncBagToSave(); } catch (e) {} if (!GR.geo) { GR.geo = new THREE.CylinderGeometry(.05, .05, .2, 8); GR.mat = new THREE.MeshStandardMaterial({ color: '#444' }); } const m = new THREE.Mesh(GR.geo, GR.mat); const fx = Math.sin(me.ry), fz = Math.cos(me.ry); m.position.set(me.x + fx * .4, me.y + 1.5, me.z + fz * .4); scene.add(m); GR.live.push({ m, vx: fx * 13, vy: 4.5, vz: fz * 13, t: 1.7 }); try { aud.swing(); } catch (e) { /* ignore */ } };
  const stepGren = dt => { for (let i = GR.live.length - 1; i >= 0; i--) { const g = GR.live[i]; g.vy -= 14 * dt; const nx = g.m.position.x + g.vx * dt, nz = g.m.position.z + g.vz * dt; if (col.hit(nx, g.m.position.z, .1)) g.vx *= -.3; else g.m.position.x = nx; if (col.hit(g.m.position.x, nz, .1)) g.vz *= -.3; else g.m.position.z = nz; g.m.position.y += g.vy * dt; if (g.m.position.y < .1) { g.m.position.y = .1; g.vy = Math.abs(g.vy) * .3; g.vx *= .4; g.vz *= .4; } g.m.rotation.x += dt * 9; g.t -= dt; if (g.t <= 0) { scene.remove(g.m); GR.live.splice(i, 1); explodeAt(g.m.position.x, g.m.position.z, true); } }
    if (GR.ball && GR.ball.visible) { GR.bt += dt; const t = GR.bt; GR.ball.scale.setScalar(4 + Math.min(t, .7) * GR.R * 3.2); GR.ball.material.opacity = Math.max(0, 1 - t * 1.5) * .9; GR.core.scale.setScalar(2.4 + Math.min(t, .5) * GR.R * 1.8); GR.core.material.opacity = Math.max(0, 1 - t * 3.2); GR.light.intensity = Math.max(0, 120 * (1 - t * 1.6)); if (t > 1.2) { GR.ball.visible = GR.core.visible = false; GR.light.intensity = 0; } }
    if (GR.flashEl) { GR.ft += dt; GR.flashEl.style.opacity = Math.max(0, GR.fa * (1 - GR.ft / .5)).toFixed(3); if (GR.shake > 0) GR.shake = Math.max(0, GR.shake - dt * 2.2); }
    if (GR.parts) for (let i = GR.parts.length - 1; i >= 0; i--) { const q = GR.parts[i]; q.age += dt; const k = q.age / q.life; if (k >= 1) { scene.remove(q.sp); q.sp.material.dispose(); GR.parts.splice(i, 1); continue; } q.sp.position.x += q.vx * dt; q.sp.position.z += q.vz * dt; q.sp.position.y += q.vy * dt; const drag = Math.max(0, 1 - dt * (q.fire ? 1.8 : 1.4)); q.vx *= drag; q.vz *= drag; if (!q.fire) q.vy *= Math.max(0, 1 - dt * .5); q.sp.scale.setScalar(q.s0 + (q.s1 - q.s0) * Math.sqrt(k)); q.sp.material.opacity = q.fire ? (1 - k) * .95 : Math.max(0, Math.min(1, (q.age - .2) * 3)) * (1 - k) * .75; } };
  
  // ---- main loop ----
  let wasDrv = false; let running = true, last = performance.now(), t = 0, sendAcc = 0; const sp = { v: 0 }; let stAcc = 0, navAcc = 0, minAcc = 0, camIn = 0; const camPos = new THREE.Vector3(), towerCam = new THREE.Vector3(); let camInit = false; const restLook = new THREE.Vector3(); let restLookOn = false;
  const miniEl = $q('#mini'); const MSZ = miniEl.width, mini = miniEl.getContext('2d'); const MS = MSZ / 150; // minimap (the story's #mini canvas): 150 m window around the player
  // v1.9.163 (AQG-83): the minimap draws ONLY real roads (roads.js; the old one ran every town street 1.4 km out to the sea),
  // your arrow sits exactly on your character / car (it used to stay in the middle while the map looked ahead of the car),
  // it turns smoothly heading-up like a car GPS, and it redraws ~30 times a second instead of 8.
  const MINI = { h: null, ahead: 0, roads: null, key: -1 };
  const lerpAng = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
  function drawMini(dt = .033) { const g = mini, car = me.drv || (me.ride && me.ride.car) || null, driving = !!car; g.clearRect(0, 0, MSZ, MSZ); g.save(); g.beginPath(); g.arc(MSZ / 2, MSZ / 2, MSZ / 2 - 2, 0, 7); g.clip(); g.fillStyle = '#5b7d47'; g.fillRect(0, 0, MSZ, MSZ);
    const heading = car ? car.ry : me.ry;
    MINI.h = MINI.h == null ? heading : lerpAng(MINI.h, heading, Math.min(1, dt * (driving ? 7 : 12)));
    const spd = car ? Math.abs(car.v || 0) : 0;
    const wantAhead = driving ? Math.min(30, 8 + spd * 1.1) : 0; MINI.ahead += (wantAhead - MINI.ahead) * Math.min(1, dt * 3);
    const windowM = driving ? 110 : 140;
    const px = me.x + Math.sin(MINI.h) * MINI.ahead, pz = me.z + Math.cos(MINI.h) * MINI.ahead;
    const MS2 = MSZ / windowM;
    g.translate(MSZ / 2, MSZ / 2); g.rotate(MINI.h + Math.PI);
    const X = x => (x - px) * MS2, Z2 = z => (z - pz) * MS2, SWK = 2.2;
    const skipZ = { ridge:1, river:1, cabins:1, southwoods:1, ne:1, nw:1, se:1, sw:1, eext:1, wext:1, next:1, sext:1, heron:1, otter:1, gull:1, cinder:1 };
    if (W.zones) { for (const zn of W.zones) { if (skipZ[zn.id]) continue; g.fillStyle = zn.fill || '#6fa85a'; g.fillRect(X(zn.x0), Z2(zn.z0), (zn.x1 - zn.x0) * MS2, (zn.z1 - zn.z0) * MS2); } }
    if (W.waters) { g.fillStyle = '#3a7a90'; for (const w of W.waters) g.fillRect(X(w.x0), Z2(w.z0), Math.max(1, (w.x1 - w.x0) * MS2), Math.max(1, (w.z1 - w.z0) * MS2)); }
    { g.fillStyle = '#3a7a90'; g.fillRect(X(280 - 16), Z2(-300), 32 * MS2, 312 * MS2); g.fillRect(X(280 - 16), Z2(36), 32 * MS2, 264 * MS2); }
    if (W.hills) { g.fillStyle = '#4a5c44'; for (const h of W.hills) { const hx = X(h.x), hz = Z2(h.z); if (Math.abs(hx) > MSZ + h.r * MS2 || Math.abs(hz) > MSZ + h.r * MS2) continue; g.beginPath(); g.arc(hx, hz, h.r * .8 * MS2, 0, 7); g.fill(); } }
    { const n = W.wildRoads ? W.wildRoads.length : 0; if (!MINI.roads || MINI.key !== n) { MINI.roads = allRoads(W); MINI.key = n; } }
    const near = (r) => !(r.x1 < px - windowM || r.x0 > px + windowM || r.z1 < pz - windowM || r.z0 > pz + windowM);
    g.fillStyle = '#c4bfb0'; for (const r of MINI.roads) { if (!r.town || !near(r)) continue; g.fillRect(X(r.x0 - SWK), Z2(r.z0 - SWK), (r.x1 - r.x0 + 2 * SWK) * MS2, (r.z1 - r.z0 + 2 * SWK) * MS2); }
    for (const r of MINI.roads) { if (!near(r)) continue; g.fillStyle = r.bridge ? '#8a8e92' : r.dirt ? '#6a5a42' : '#3c4045'; g.fillRect(X(r.x0), Z2(r.z0), Math.max(1.2, (r.x1 - r.x0) * MS2), Math.max(1.2, (r.z1 - r.z0) * MS2)); }
    g.strokeStyle = '#d8c15a'; g.lineWidth = 1; g.setLineDash([5, 5]);
    for (const r of MINI.roads) { if (r.dirt || r.bridge || !near(r)) continue; const ew = (r.x1 - r.x0) >= (r.z1 - r.z0); g.beginPath(); if (ew) { const z = (r.z0 + r.z1) / 2; g.moveTo(X(r.x0), Z2(z)); g.lineTo(X(r.x1), Z2(z)); } else { const x = (r.x0 + r.x1) / 2; g.moveTo(X(x), Z2(r.z0)); g.lineTo(X(x), Z2(r.z1)); } g.stroke(); }
    g.setLineDash([]);
    g.fillStyle = '#9a6e50'; g.strokeStyle = '#3a2a20'; g.lineWidth = 1; for (const l of W.lots) { if (l.enterable) continue; g.fillRect(X(l.cx - l.w / 2), Z2(l.cz - l.d / 2), l.w * MS2, l.d * MS2); g.strokeRect(X(l.cx - l.w / 2), Z2(l.cz - l.d / 2), l.w * MS2, l.d * MS2); }
    if (W.wildMarks) { for (const m of W.wildMarks) { const mx = X(m.x), mz = Z2(m.z); if (m.kind === 'cabin') { g.fillStyle = '#8a6a48'; g.fillRect(mx - 4, mz - 3, 8, 6); g.strokeStyle = '#3a2a20'; g.strokeRect(mx - 4, mz - 3, 8, 6); } else if (m.kind === 'bridge') { g.fillStyle = '#8a8e92'; g.fillRect(mx - 8, mz - 3, 16, 6); } else if (m.kind === 'gas') { g.fillStyle = '#1f6f45'; g.beginPath(); g.arc(mx, mz, 4.5, 0, 7); g.fill(); g.strokeStyle = '#fff6d6'; g.lineWidth = 1; g.stroke(); } else if (m.kind === 'dock' || m.kind === 'market' || m.kind === 'light') { g.fillStyle = m.kind === 'light' ? '#ffe9a8' : '#8a8e92'; g.fillRect(mx - 5, mz - 3, 10, 6); } else if (m.kind === 'farm') { g.fillStyle = '#8a3a2a'; g.fillRect(mx - 5, mz - 4, 10, 8); } else if (m.kind === 'quarry') { g.fillStyle = '#6a6558'; g.beginPath(); g.arc(mx, mz, 5, 0, 7); g.fill(); } else if (m.kind === 'trailhead' || m.kind === 'lookout' || m.kind === 'gate' || m.kind === 'camp') { g.fillStyle = '#c4a45a'; g.beginPath(); g.arc(mx, mz, 4, 0, 7); g.fill(); } } }
    for (const b of W.buildings) { if (b.tower) continue; g.fillStyle = b.kind === 'store' || b.kind === 'kiosk' ? '#d98a5a' : b.kind === 'shed' ? '#8a8a7a' : '#d2b894'; const bw = (b.rect.x1 - b.rect.x0) * MS2, bh = (b.rect.z1 - b.rect.z0) * MS2; g.fillRect(X(b.rect.x0), Z2(b.rect.z0), bw, bh); g.strokeRect(X(b.rect.x0), Z2(b.rect.z0), bw, bh); }
    g.fillStyle = '#e8c04a'; for (const c of cars) g.fillRect(X(c.x) - 2.5, Z2(c.z) - 2.5, 5, 5); if (Z) { g.fillStyle = '#e0443a'; for (const z of Z.zombies) { if (z.dead) continue; const p = z.root.position; g.fillRect(X(p.x) - 1.5, Z2(p.z) - 1.5, 3, 3); } } g.fillStyle = '#6ac7ff'; for (const r of remotes.values()) g.fillRect(X(r.x) - 3, Z2(r.z) - 3, 6, 6); if (MAP) try { MAP.drawMiniOverlay(g, X, Z2); } catch (e) { /* map */ } if (H.mini) try { H.mini(g, X, Z2, MS2); } catch (e) { /* ignore */ } if (ACT) try { ACT.mini(g, X, Z2, MS2); } catch (e) { /* ignore */ } if (SH) try { SH.mini(g, X, Z2, MS2); } catch (e) { /* safehouse */ } if (CT) try { CT.mini(g, X, Z2); } catch (e) { /* AQG-160 clan turf shields */ } if (BAR) try { BAR.mini(g, X, Z2); } catch (e) { /* barricades */ } if (PV) try { PV.mini(g, X, Z2, MSZ / 2 - 2); } catch (e) { /* bounty marks */ } if (SDR) try { SDR.mini(g, X, Z2, MSZ / 2 - 2); } catch (e) { /* supply drop marks */ } if (VLT) try { VLT.mini(g, X, Z2, MSZ / 2 - 2); } catch (e) { /* vault icons */ } if (RV) try { RV.mini(g, X, Z2, MSZ / 2 - 2); } catch (e) { /* revive */ } if (NB) try { NB.mini(g, X, Z2, MSZ / 2 - 2, MINI.h + Math.PI); } catch (e) { /* nightfall skull */ } if (WBX) try { WBX.mini(g, X, Z2, MSZ / 2 - 2, MINI.h + Math.PI); } catch (e) { /* world boss skull */ } if (FARM) try { FARM.mini(g, X, Z2, MS2); } catch (e) { /* farm */ } if (STORY) try { STORY.mini(g, X, Z2, MS2); } catch (e) { /* story */ } if (INF) try { INF.drawMini(g, X, Z2, MS2); } catch (e) { /* ignore */ }
    if (CHILL) try { CHILL.mini(g, X, Z2, MS2); } catch (e) { /* race line + fishing pins */ }
    if (TEV) try { TEV.mini(g, X, Z2, MSZ / 2 - 2, MINI.h + Math.PI); } catch (e) { /* TOWN-EVENTS hook: bounty markers */ }
    // you: exactly where your character / car is (rotated with the map so it always points where you face)
    { const mx = X(me.x), mz = Z2(me.z); g.translate(mx, mz); g.rotate(-(MINI.h + Math.PI)); g.rotate(-(heading - MINI.h));
      g.fillStyle = 'rgba(59,130,246,.25)'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
      g.fillStyle = '#2563eb'; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke(); }
    g.restore(); g.strokeStyle = '#fff6'; g.lineWidth = 2; g.beginPath(); g.arc(MSZ / 2, MSZ / 2, MSZ / 2 - 2, 0, 7); g.stroke(); } try { drawMini(); } catch (e) { /* mini */ }
  const insideB = (x, z) => { for (const b of W.buildings) { const r = b.rect; if (x > r.x0 - .1 && x < r.x1 + .1 && z > r.z0 - .1 && z < r.z1 + .1) { if (b.tower) { if (!insideTower(b, x, z) || (me.ly != null && me.ly > b.deckY - .3 && Math.hypot(x - me.x, z - me.z) < .01)) continue; } return b; } } return null; };
  const _tagB = new THREE.Box3();
  const computeTagY = (av) => {
    try {
      if (!av || !av.root) return 1.92;
      if (av.motion && av.motion._deadHeld) return .62; /* v1.9.204: lying on the ground (downed / dead) -> tag sits just above the body, not up where the standing head was */
      if (av._tagY && av._tagLook === av.look) return av._tagY;
      av.root.updateMatrixWorld(true);
      _tagB.setFromObject(av.root);
      const top = _tagB.max.y;
      const y = (Number.isFinite(top) && top > .8 && top < 3.4) ? top + .18 : 1.85;
      av._tagY = y; av._tagLook = av.look;
      return y;
    } catch (e) { return 1.92; }
  };
  const _tagP = new THREE.Vector3();
  const placeNameTag = (tag, x, y, z, show) => {
    if (!tag) return;
    if (!show) { tag.visible = false; return; }
    _tagP.set(x, y, z).project(cam);
    if (_tagP.z < -1 || _tagP.z > 1) { tag.visible = false; return; }
    // Lift further above hats and hair so a pitched follow camera / close-up doesn't cover the head.
    _tagP.y += 12 * 2 / Math.max(1, innerHeight);
    _tagP.unproject(cam);
    tag.position.copy(_tagP);
    tag.visible = true;
  };
  const FT = { samples: [], crashN: 0, last: 0 };
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame); if (glLost) { last = now; return; }
    if (!GOV.tick(now, pausePanel.style.display === 'flex' || document.hidden)) return; // AQG-103 frame cap (menus 20 fps)
    if (FT.last) { FT.samples.push(now - FT.last); if (FT.samples.length > 240) FT.samples.shift(); } FT.last = now; FT.crashN = crashN;
    try { heartbeatBootClear(); } catch (e) { /* ignore */ }
    const rawDt = (now - last) / 1000, dt = Math.min(window.__MP_DTCAP || .05, rawDt); last = now; t += dt; FX.tick(dt); const w = innerWidth, h = innerHeight; if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    if (me.dead > 0) { if ((H.holdDead && H.holdDead(dt)) || (RV && RV.hold(dt)) || (FFAON() && FFA.holdDead())) { /* downed in a co-op mission, waiting for a clanmate, or FFA podium */ } else { me.dead -= dt; const cn = dead.querySelector('.cnt'); if (cn) cn.textContent = String(Math.max(1, Math.ceil(me.dead))); if (me.dead <= 0) respawn(); } } else if (me.prot > 0) me.prot = Math.max(0, me.prot - dt);
    const busy = panelKind === 'loot' || pausePanel.style.display === 'flex' || !!(PGA && PGA.photo); /* PHOTO-HOOK: the world keeps running, you stand still and safe */ inp.poll(dt); let ix = inp.move.x, iy = inp.move.y; if (PGA && PGA.photo) { ix = iy = 0; inp.look.set(0, 0); inp.atk = false; inp.run = false; drv.gas = drv.brake = drv.l = drv.r = 0; } /* PHOTO-HOOK: photo camera only; you do not walk, turn or drive */ { const il0 = Math.hypot(ix, iy); if (il0 > 1) { ix /= il0; iy /= il0; } } if ((PHON() && PH.freezeMove()) || (INFON() && INFM.freezeMove()) || (TDON() && TD.freezeMove()) || (FFAON() && FFA.freezeMove())) { ix = iy = 0; } /* INFECTION countdown / turn, TDM podium, FFA loadout */ const il = Math.hypot(ix, iy); if (me.dead > 0) { ix = iy = 0; }
    // story controls -> town actions
    inp.lastLook = Math.hypot(inp.look.x, inp.look.y); { const _ls = scopeLookScale(!!(fp && !me.drv), !!(S.aim && curGun()), curGun(), 1); if (_ls !== 1) inp.look.multiplyScalar(_ls); } camYaw -= inp.look.x; lookPitch = clamp(lookPitch - inp.look.y, -1.2, 1.1); fpPitch = lookPitch; if (me.drv) camPitch = clamp(camPitch + inp.look.y * .5, .12, 1.0); inp.look.set(0, 0);
    if (inp.pressed('use')) wantUse = true; if (inp.pressed('reload') && !(PHON() && PH.reloadKey()) && (me.rest || !startReload())) wantAlt = true; /* Prop Hunt: R / the standard reload button refills the paintball pistol */ if (inp.pressed('heal') && !GGON()) healQuick(); if (inp.pressed('swap') && !TDON()) swapWeapon(); if (inp.pressed('gren') && !PHON() && !INFON() && !GGON() && !TDON()) throwGren(); if (inp.pressed('view')) { if (me.drv) { driveFp = !driveFp; if (driveFp) lookPitch = fpPitch = 0.06; toast(driveFp ? "Behind the wheel" : 'Chase camera'); } else if (me.ride) { driveFp = !driveFp; toast(driveFp ? 'Window view' : 'Chase camera'); } else { fp = !fp; toast(fp ? 'First person' : 'Third person'); } }
    if (inp.pressed('crouch')) { shim.state.crouch = !shim.state.crouch; } { const cb = $q("#tCrouch"), rb = $q("#tRun"); cb && cb.classList.toggle("on", shim.state.crouch); rb && rb.classList.toggle("on", !!inp.touchRun); } { const atkTap = inp.pressed('atk'); if (medHeld()) { if (atkTap && !me.drv && !busy) { try { MK.hit(); } catch (e) { console.warn('[medkit]', e); } } } /* AQG-142: HIT with the med kit heals (yourself, or the wounded player next to you) and you keep moving */ else if (atkTap || (inp.atk && (!curGun() || WEAPONS[curGun()].auto))) wantHit = true; } S.aim = !!(inp.aim && curGun()); equipVisual(); stepGun(dt); stepGren(dt); /* AQG-146: read the jump edge ONCE. inp.pressed() clears it, so the old `pressed('jump') && me.rest ... else if (pressed('jump') && ...)` ate every tap
       (the first call consumed it, the second always saw false) and on-foot jumping never fired in Online Quiet Falls. */
    if (inp.pressed('jump')) { if (me.rest) exitRest(); else if (!me.drv && !me.ride && me.dead <= 0 && !busy) { const jr = tryJump(CTX()); GS.lastJump = { r: jr, t: performance.now() }; } } if (inp.pressed('roll') && !me.drv && !me.ride && !me.rest && S.roll <= 0 && me.dead <= 0 && !busy) startRoll(CTX());
    aimZoom = inp.aim; hitHeld = !!(inp.atk || inp.btn.atk); // while driving the FIRE button is the handbrake
    // interactions
    acts = me.dead > 0 ? [] : gather(); const prim = acts.find(a => !a.alt), alt = acts.find(a => a.alt);
    if (hold.act) { const cur = acts.find(a => a.label === hold.act.label); if (!chan || !cur || il > .4) { hold.act = null; hold.t = 0; chan = false; } else hold.act = cur; }
    if (wantUse) { wantUse = false; if (prim && !busy) { if (prim.dur) { hold.act = prim; hold.t = 0; chan = true; } else prim.run(); } }
    if (wantAlt) { wantAlt = false; if (alt && !busy) { if (alt.dur) { hold.act = alt; hold.t = 0; chan = true; } else alt.run(); } }
    if (hold.act) { hold.t += Math.min(rawDt, .6); if (hold.t >= hold.act.dur) { const a = hold.act; hold.act = null; hold.t = 0; chan = false; a.run(); } }
    inp.padNear = !!(hold.act || prim); /* PAD-HOOK: Square = interact when something is near, else reload */ { const showA = hold.act || prim || alt; const pe = $q('#prompt'); if (showA && !busy && !(me.dead > 0)) { const a = hold.act || prim; let txt = a ? useGlyph() + ' ' + a.label + (hold.act ? ' · ' + Math.round(Math.min(100, hold.t / hold.act.dur * 100)) + '%' : a.dur ? ' (hold ' + a.dur.toFixed(1) + 's)' : '') : ''; if (alt && !hold.act) txt += (txt ? '   ·   ' : '') + '⟳ ' + alt.label; pe.textContent = txt; } else pe.textContent = ''; }
    if (wantHit) { wantHit = false; try { ACT && ACT.TUT.ev('fire'); } catch (e) { /* tutorial */ } if (!me.drv && !busy && !(me.rest && me.rest.kind === 'bed')) { let phF = false; try { phF = !!(PH && PH.onFire()); } catch (e) { console.warn('[prophunt] fire', e); } try { phF = phF || !!(INFM && INFM.onFire()); } catch (e) { console.warn('[infection] fire', e); } let ffaF = false; try { ffaF = !!(FFA && FFA.blockFire()); } catch (e) { /* ffa */ } if (phF || ffaF) { /* Prop Hunt paint, Infection claw, or FFA loadout / podium */ } else if (curGun()) fireGun(); else swingHit(); } } me.hitCd = Math.max(0, me.hitCd - dt); me.swing = Math.max(0, me.swing - dt * 3);
    // movement
    const c = me.drv; const rideCar = me.ride && me.ride.car; const veh = c || rideCar;
    if ((c || rideCar) && me.emote) { try { danceHook && danceHook.stop && danceHook.stop('veh'); } catch (e) { /* dance */ } }
    if (c) { c.update(dt, { I: inp, D: drv }, col, cars); me.x = c.x; me.z = c.z; me.y = (c.y || 0); me.ry = c.ry; me.sp = Math.abs(c.v) / 6; if (Z && Z.runOver && Math.abs(c.v) > 1.2) { const n = Z.runOver(c); const H = Z.lastHit; if (n && H && H.kind !== 'bump') { playStoryCarHit(H.kind, { x: c.x, y: 1, z: c.z }, !!H.killed); if (H.hits && H.hits.length) evBatch('zcar', { t: 'zcar', x: c.x, z: c.z, k: H.kind, kill: H.killed, hits: H.hits.slice() }, (q, e) => { q.x = e.x; q.z = e.z; q.k = e.k; q.kill = q.kill || e.kill; q.hits = q.hits.concat(e.hits).slice(-24); }); } } sendAcc += dt; if (sendAcc > .1) { sendAcc = 0; net.car(c.netState()); }
      if (c.fuel <= 0 && c.engine === false && c.stalled) { c.stalled = false; toast('Out of fuel! Find gas.', 3); } }
    else if (rideCar) { const sw = rideCar.seatWorld ? rideCar.seatWorld(me.ride.seat) : { x: rideCar.x, y: (rideCar.y || 0) + .52, z: rideCar.z, ry: rideCar.ry }; me.x = sw.x; me.z = sw.z; me.y = sw.y; me.ry = sw.ry; me.sp = Math.abs(rideCar.v || 0) / 6; S.spd = 0; S.roll = 0; resetVertical(S); }
    else if (me.rest) {
      if (il > .28) exitRest();
      else {
        const seat = me.rest.seat, slot = me.rest.slot; const sw = slotWorld(seat, slot);
        me.x = sw.x; me.z = sw.z; me.sp = 0; S.spd = 0; S.roll = 0; resetVertical(S); S.atk = 0;
        if (seat.kind === 'bed') {
          fp = false;
          applySleep(me.av.root, seat, slot, me.av.motion);
          me.y = me.av.root.position.y;
          me.ry = seat.sleepRy != null ? seat.sleepRy : seat.ry;
          if (me.hp < 100) me.hp = Math.min(100, me.hp + HEAL_PS * dt);
        } else {
          applySit(me.av.root, seat, slot, me.av.motion);
          me.y = heightAt(W, me.x, me.z);
          me.ry = sw.ry;
        }
      }
    }
    else if (!busy && me.dead <= 0) { if (me.av.root.parent && me.av.root.parent !== scene) unseatAvatar(me.av.root); const root = me.av.root; const gy = me.ly != null ? me.ly : heightAt(W, me.x, me.z); root.position.set(me.x, gy + (S.y || 0), me.z); root.rotation.y = me.ry; S.crouch = shim.state.crouch; const ox = me.x, oz = me.z; const R = stepMove(CTX(), dt); if (slopeBlocked(W, ox, oz, root.position.x, root.position.z)) { root.position.x = ox; root.position.z = oz; } me.x = root.position.x; me.z = root.position.z; { const tw = W.towerAt && W.towerAt(me.x, me.z); const tm = tw ? towerMove(tw, ox, oz, me.x, me.z, me.ly, dt) : null; if (tm) { me.x = root.position.x = tm.x; me.z = root.position.z = tm.z; me.ly = tm.ly; me.lyMode = tm.mode; me.tower = tw; } else { me.ly = null; me.tower = null; } } me.y = (me.ly != null ? me.ly : heightAt(W, me.x, me.z)) + (S.y || 0); root.position.y = me.y; me.ry = root.rotation.y; me.sp = Math.min(2, (S.spd || 0) / 3.1); }
    else { me.sp = 0; S.spd = 0; S.roll = 0; S.atk = 0; resetVertical(S); me.y = 0; const P = me.av.motion; if (P && me.dead <= 0 && !P.oneShot) P.play('Idle_Loop'); }
    for (const k of cars) { if (k !== c) { if (k.net && performance.now() - (k.netAt || 0) > 1500) { k.net = null; if (k.driver && k.driver !== 'me') k.driver = null; k.engine = false; } k.update(dt, null, col, cars); } }
    me.av.root.rotation.order = 'YXZ';
    if (c) { try { seatAvatar(me.av.root, c, 0); } catch (e) { /* seat */ } me.av.root.visible = !driveFp && (!(me.prot > 0) || Math.floor(performance.now() / 100) % 2 === 0); }
    else if (rideCar) { try { seatAvatar(me.av.root, rideCar, me.ride.seat); } catch (e) { /* seat */ } me.av.root.visible = !driveFp && (!(me.prot > 0) || Math.floor(performance.now() / 100) % 2 === 0); }
    else me.av.root.visible = !fp && (!(me.prot > 0) || Math.floor(performance.now() / 100) % 2 === 0);
    if (me.dead > 0 && !me.av.motion && !c && !rideCar) me.av.root.position.set(me.x, me.y, me.z);
    try { bodyFade(me, me.dead > 0 && !(RV && RV.isDown()) && !H.holdDead, dt, me.av.root, myTag); } catch (e) { /* body fade */ }
    { const P = me.av.motion; if (P) { if (c || rideCar) sitClip(P); P.mixer.update(FX.frozen() ? 0 : dt); if (!c && !rideCar && !me.rest && me.dead <= 0 && !me.emote) updateAimPose(AG, dt); try { alignHeldPistols(P, !!(S && (S.aimW > 0.001 || S.aim || S.shotT > 0))); } catch (e) { /* pistol align */ } } else animate(me.av, t, me.sp, (c || rideCar || (look && look.acc && look.acc.chair)) ? 'sit' : 'ground'); try { if (look && look.acc && look.acc.chair) poseChair(me.av, t); } catch (e) {} } placeShotFx(AG);
    if (!c && !rideCar && !me.rest) stepSnd(me.av.motion, me.x, me.z, S.crouch ? .14 : S.spd > 4.4 ? .5 : .32, 'p');
    try {
      const heard = new Set();
      if (veh) {
        const rpm = Math.min(1, Math.abs(veh.v) / 17), thr = drv.gas ? 1 : rpm * .25;
        const brkAmt = (drv.brake && Math.abs(veh.v) > 2) ? Math.min(1, Math.abs(veh.v) / 12) : 0;
        const skidAmt = Math.abs((veh._T && veh._T.st) || veh.steer || 0) * Math.abs(veh.v) / 30;
        if (aud.vehEngine) aud.vehEngine('local', { on: !!veh.engine, kind: veh.kind, rpm, throttle: thr, brake: brkAmt, skid: skidAmt, pos: carPos(veh), local: true });
        else { aud.engine(!!veh.engine, rpm); aud.tires && aud.tires(true, skidAmt + brkAmt); }
        if (veh.heavy) { heavyAir(veh); if (aud.semiRumble) aud.semiRumble(!!veh.engine, rpm, thr); }
        heard.add('local'); wasDrv = true;
      } else if (wasDrv) { wasDrv = false; if (aud.semiRumble) aud.semiRumble(false); if (aud.vehEngine) aud.vehEngine('local', { on: false }); aud.engine(false); aud.tires && aud.tires(false); }
      if (aud.vehEngine) {
        for (const k of cars) {
          if (veh && k === veh) continue;
          const id = 'car:' + k.id;
          if (k.engine && k.hp > 0) {
            const rpm = Math.min(1, Math.abs(k.v) / 17);
            const was = k._audEng; k._audEng = 1;
            if (!was) { aud.vehWarm && aud.vehWarm(k.kind); aud.vehStart && aud.vehStart(k.kind, carPos(k)); }
            const brkAmt = (k.brk > .05) ? Math.min(1, Math.abs(k.v) / 12) : 0;
            const skidAmt = Math.abs(k.steer || 0) * Math.abs(k.v) / 20;
            aud.vehEngine(id, { on: true, kind: k.kind, rpm, throttle: rpm, brake: brkAmt, skid: skidAmt, pos: carPos(k), local: false });
            if (k.heavy) heavyAir(k);
            heard.add(id);
          } else { k._audEng = 0; }
        }
        if (aud._vehMap) for (const id of [...aud._vehMap.keys()]) if (!heard.has(id)) aud.vehEngine(id, { on: false });
      }
    } catch (e) { /* ignore */ }
    // doors animate
    for (const D of W.doors) { if (!D.installed) continue; const tg = D.target; if (Math.abs(D.open - tg) > .001) { D.open += Math.sign(tg - D.open) * dt * 2.2; if ((tg > D.open) === (D.open < tg) && Math.abs(D.open - tg) < .03) D.open = tg; D.pivot.rotation.y = D.swing * D.open * (D.state === 'broken' ? 1.95 : 1.55); }
      if (D.state === 'closing' && D.open <= .02) { D.state = 'closed'; D.open = 0; D.pivot.rotation.y = 0; col.set(D.col, true); } }
    // containers lid anim
    for (const k of W.containers) if (k.lid && k.opening) { k.opening = Math.min(2, k.opening + dt * 2); k.lid.rotation.y = -Math.min(1.5, (k.opening - 1) * 3); if (k.opening >= 1.5) k.opening = 0, k.lid.rotation.y = -1.5; }
    // remote players
    for (const [id, p] of net.peers) { const r = remotes.get(id); if (!r || !r.av) continue; const s = p.s || {};
      let seatCar = null, seatI = 0;
      if (s.ride) seatCar = carBy(s.ride);
      if (!seatCar && s.drv) seatCar = cars.find(k => k.driver === id) || null;
      if (!seatCar) {
        for (const k of cars) {
          if (k.driver === id) { seatCar = k; seatI = 0; break; }
          const px = (k.pax || []).find(q => q.id === id);
          if (px) { seatCar = k; seatI = px.seat | 0; break; }
        }
      }
      if (seatCar && s.ride) seatI = (s.seat != null ? s.seat : (s.drv ? 0 : seatI)) | 0;
      else if (seatCar && s.drv) seatI = 0;
      else if (seatCar && s.seat != null) seatI = s.seat | 0;
      r.crouchF = !!((s.f | 0) & 1); /* AQG-141 */ r.car = seatCar; r.drv = !!(s.drv || (seatCar && seatCar.driver === id)); r.ride = s.ride || (seatCar && !r.drv ? seatCar.id : null); r.seat = seatI;
      if (seatCar) {
        const sw = seatCar.seatWorld ? seatCar.seatWorld(seatI) : { x: seatCar.x, y: (seatCar.y || 0) + .52, z: seatCar.z, ry: seatCar.ry };
        r.x = sw.x; r.z = sw.z; r.ry = sw.ry; r.y = sw.y; r.sp = Math.abs(seatCar.v || 0) / 6;
        try { seatAvatar(r.av.root, seatCar, seatI); } catch (e) { /* seat */ }
        r.av.root.visible = true;
        if (r.av.motion) { sitClip(r.av.motion); try { r.av.motion.mixer && r.av.motion.mixer.update(dt); } catch (e) { /* mix */ } if ((s.g || 0) !== (r.g || 0) || (s.g && !r.gm)) { r.g = s.g || 0; r.gm = mountGun(r.av.motion, r.g, r.gm, r.av); } }
        placeNameTag(r.tag, r.x, (r.y || 0) + 1.15, r.z, true);
      } else {
        if (r.av.root.parent && r.av.root.parent !== scene) unseatAvatar(r.av.root);
        if (s.rest && s.rid) {
          const seat = byId(W, s.rid);
          if (seat) {
            r.rest = s.rest; r.rid = s.rid; r.rslot = s.rslot || 0; r.sp = 0; r.spd = 0;
            const sw = slotWorld(seat, r.rslot);
            r.x = sw.x; r.z = sw.z; r.ry = s.ry != null ? s.ry : sw.ry;
            if (s.rest === 'bed') applySleep(r.av.root, seat, r.rslot, r.av.motion);
            else applySit(r.av.root, seat, r.rslot, r.av.motion);
            r.y = r.av.root.position.y; r.av.root.visible = true;
            if (r.av.motion) { try { r.av.motion.mixer && r.av.motion.mixer.update(dt); } catch (e) { /* mix */ } }
            placeNameTag(r.tag, r.x, (r.y || 0) + (s.rest === 'bed' ? .55 : computeTagY(r.av)), r.z, true);
            continue;
          }
        } else if (r.rest) { r.rest = 0; try { clearPose(r.av.root); } catch (e) { /* pose */ } }
        if (p.s && s.x != null) { r.x += (s.x - r.x) * Math.min(1, dt * 10); r.z += (s.z - r.z) * Math.min(1, dt * 10); r.ry += angDiff(r.ry, s.ry) * Math.min(1, dt * 10); r.sp += ((s.sp || 0) - r.sp) * Math.min(1, dt * 8); }
        r.av.root.visible = true; r.ly = (s.gy != null && W.towerAt && W.towerAt(r.x, r.z)) ? (r.ly != null ? r.ly + (s.gy - r.ly) * Math.min(1, dt * 10) : s.gy) : null; r.jy = (r.jy || 0) + ((s.jy || 0) - (r.jy || 0)) * Math.min(1, dt * 14); /* AQG-146: their jump / climb height */ r.av.root.position.set(r.x, (r.ly != null ? r.ly : heightAt(W, r.x, r.z)) + r.jy, r.z); r.av.root.rotation.y = r.ry; if (r._flin > 0) { r._flin -= dt; const k = Math.max(0, r._flin / .3); r.av.root.rotation.x = -Math.sin((1 - k) * Math.PI) * .24; if (r._flin <= 0) { r.av.root.rotation.x = 0; r.av.root.rotation.order = 'XYZ'; r._flin = 0; } } /* v1.9.196: the player you hit staggers back a touch */
        if (r.av.motion) { r.spd = (r.spd || 0) + ((s.spd ?? (s.sp || 0) * 3.1) - (r.spd || 0)) * Math.min(1, dt * 8); if ((s.g || 0) !== (r.g || 0) || (s.g && !r.gm)) { r.g = s.g || 0; r.gm = mountGun(r.av.motion, r.g, r.gm, r.av); } driveRemote(r.av.motion, dt, { spd: r.spd, f: s.f, g: s.g, em: s.em || 0 }); stepSnd(r.av.motion, r.x, r.z, .3, 'n'); } else { const rl = p.look || (r.av && r.av.look) || (s && s.look); animate(r.av, t + id.length, r.sp, rl && rl.acc && rl.acc.chair ? 'sit' : 'ground'); try { if (rl && rl.acc && rl.acc.chair) poseChair(r.av, t + id.length); } catch (e) {} }
        placeNameTag(r.tag, r.x, computeTagY(r.av) + (r.y || 0), r.z, true); bodyFade(r, ((s.f | 0) & 64) !== 0 && !((s.f | 0) & 256), dt, r.av.root, r.tag);
      }
    }
    stAcc += dt; if (stAcc > (me.drv ? .25 : stIv())) { stAcc = 0; /* v1.9.187: 10 Hz on foot, 4 Hz while driving (the car message already carries the position) */ net.state({ x: me.x, z: me.z, gy: me.ly != null ? +me.ly.toFixed(2) : undefined, jy: (S.y || 0) > .02 && !me.drv && !me.ride ? +S.y.toFixed(2) : undefined, ry: me.ry, sp: me.sp, spd: +(S.spd || 0).toFixed(2), f: (S.crouch ? 1 : 0) | (S.roll > 0 ? 2 : 0) | (isAirborne(S) ? 4 : 0) | (S.atk > 0 ? 8 : 0) | (S.atk > 0 && bag.best().name !== 'fists' ? 16 : 0) | (S.stun > 0 ? 32 : 0) | (me.dead > 0 ? 64 : 0) | (me.prot > 0 ? 128 : 0) | (RV && RV.isDown() ? 256 : 0), drv: c ? 1 : 0, ride: rideCar ? rideCar.id : (c ? c.id : 0), seat: c ? 0 : (me.ride ? me.ride.seat : 0), g: (INFON() && INFM.isZombie && INFM.isZombie()) ? 0 : (GS.shown || 0), /* INFECTION: zombies do not show a gun */ rest: me.rest ? (me.rest.kind === 'bed' ? 'bed' : 'sit') : 0, rid: me.rest ? me.rest.seat.id : 0, rslot: me.rest ? me.rest.slot : 0, em: me.emote || 0, bk: PV ? PV.myBk() : undefined, hp: Math.max(0, Math.round(me.hp)) /* AQG-142: teammates see who is hurt */ }); }
    // zombies / nav
    navAcc += dt; if (navAcc > .45) { navAcc = 0; W.nav.field(me.x, me.z); } try { if (aud.ctx && aud.listen) aud.listen(cam, !!insideB(me.x, me.z)); } catch (e) { /* ignore */ } perfLOD(dt); DN.update(dt); try { CD.tick(dt); } catch (e) { if (!CD._w) { CD._w = 1; console.warn('carDamage', e); } } try { HD && HD.update(dt); } catch (e) { if (!HD._w) { HD._w = 1; console.warn('[horde]', e); } } try { NB && NB.update(dt); } catch (e) { if (!NB._w) { NB._w = 1; console.warn('[nightboss]', e); } } try { WBX && WBX.update(dt); } catch (e) { if (!WBX._w) { WBX._w = 1; console.warn('[worldboss]', e); } } try { FARM && FARM.update(dt); } catch (e) { if (!FARM._w) { FARM._w = 1; console.warn('[farm]', e); } } try { tickSafe(dt); } catch (e) { /* safe zones */ } try { if (SH) SH.update(dt); } catch (e) { if (!tickSafe._w) { tickSafe._w = 1; console.warn('[safehouse]', e); } } try { if (CT) CT.update(dt); } catch (e) { if (!CT._w) { CT._w = 1; console.warn('[clanturf]', e); } } try { if (BAR) BAR.update(dt); } catch (e) { if (!BAR._w) { BAR._w = 1; console.warn('[barricades]', e); } } try { if (ACT) { ACT.TUT.hide(!!panelKind || pausePanel.style.display === 'flex' || me.dead > 0 || document.body.classList.contains('cine') || document.body.classList.contains('coopcard')); ACT.update(dt); } } catch (e) { /* activities */ } try { PV && PV.update(dt); } catch (e) { /* pvp */ } try { SDR && SDR.update(dt); } catch (e) { if (!SDR._w) { SDR._w = 1; console.warn('[supplydrop]', e); } } try { VLT && VLT.update(dt); } catch (e) { if (!VLT._w) { VLT._w = 1; console.warn('[vaults]', e); } } try { ITR && ITR.update(dt); } catch (e) { if (!ITR._w) { ITR._w = 1; console.warn('[itemtrade]', e); } } try { RV && RV.update(dt); } catch (e) { /* revive */ } try { ZD && ZD.update(dt); } catch (e) { if (!ZD._w) { ZD._w = 1; console.warn('[zombieDrops]', e); } } try { MK && MK.update(dt); } catch (e) { if (!MK._w) { MK._w = 1; console.warn('[medkit]', e); } } try { WX.update(dt, !!insideB(me.x, me.z)); setCarNight(Math.max(DN.state.lampK || 0, WX.state.K.storm * .8, WX.state.K.fog * .6, WX.state.K.rain * .45)); { const dc = me.drv, on = dc && dc.engine && dc.hp > 0; const k = on ? Math.max(DN.state.lampK || 0, WX.state.K.storm * .8, WX.state.K.fog * .6) : 0; carSpot.intensity = 40 * k; if (on) { const s2 = Math.sin(dc.ry), c2 = Math.cos(dc.ry); carSpot.position.set(dc.x + s2 * (dc.L / 2), .9, dc.z + c2 * (dc.L / 2)); carSpot.target.position.set(dc.x + s2 * 16, 0, dc.z + c2 * 16); } } } catch (e) { /* weather */ } try { tickWater(dt, { camera: cam, renderer, scene, dn: DN.state, wx: WX.state, sky: DN.sky, Q: resolveQuality().Q }); } catch (e) { /* water */ } if (Z) { Z.update(dt, t); zombieLOD(); } try { if (WL) WL.update(dt); } catch (e) { if (!WL._warned) { WL._warned = 1; console.warn('[wildlife]', e); } } try { if (ZED) ZED.tick(dt); } catch (e) { /* zed sync */ } updateLoot(W, dt);
    try { if (TTR) TTR.update(); if (CRW) CRW.update(); } catch (e) { /* HOOK town-social */ }
    try { TEV && TEV.update(dt); } catch (e) { if (!TEV._w) { TEV._w = 1; console.warn('[townev]', e); } } // TOWN-EVENTS hook
    // roofs + camera + indoor lighting / wall fade
    const inb = insideB(me.x, me.z); W.closed.update(me.x, me.z);
    try { updateShells(W, me, dt, { inside: inb, remotes: remotes.values(), nightK: (DN.state && DN.state.nightK) || 0 }); } catch (e) { /* shells */ }
    try { streamWilds(W, me.x, me.z, streamRadius()); } catch (e) { /* wilds stream */ }
    { const inWild = Math.abs(me.x) > TOWN.x - 8 || Math.abs(me.z) > TOWN.z - 8; const Qf = (resolveQuality().Q) || {}; const wantFog = (inWild ? Math.max(Qf.fogFarTown || 105, 240) : (Qf.fogFarTown || 105)) * govK.far; const wantFar = (inWild ? Math.max(Qf.camFar || 320, 640) : (Qf.camFar || 320)) * govK.far; if (scene.fog && Math.abs(scene.fog.far - wantFog) > 1) scene.fog.far = wantFog; if (cam.far !== wantFar) { cam.far = wantFar; cam.updateProjectionMatrix(); } }
    try { if (INF) INF.update(dt, inb); } catch (e) { /* infest */ }
    try { if (!!inb !== bedsIndoor) { bedsIndoor = !!inb; aud.bedsFor && aud.bedsFor({ indoor: bedsIndoor, mood: 'day' }); } } catch (e) { /* ambience */ }
    { const wantNear = (driveFp && veh) ? .08 : (fp && !veh ? .06 : .1); if (cam.near !== wantNear) { cam.near = wantNear; cam.updateProjectionMatrix(); } } // first person: tight near plane, own avatar (head/hair/hat/face) is hidden above
    if (!c && !rideCar && !busy) { inp.lastLook = inp.lastLook || 0; /* AQG-151: no gun camera aim-assist in Online Multiplayer (Keem: "Just remove auto aim") */ lookPitch = fpPitch; }
    if (fp && !veh) { const eye = new THREE.Vector3(me.x + Math.sin(camYaw) * .12, me.y + (me.dead > 0 && RV && RV.isDown() ? .55 : shim.state.crouch ? 1.28 : 1.58), me.z + Math.cos(camYaw) * .12); camPos.copy(eye); cam.position.copy(eye); cam.lookAt(eye.x + Math.sin(camYaw) * Math.cos(lookPitch), eye.y + Math.sin(lookPitch), eye.z + Math.cos(camYaw) * Math.cos(lookPitch)); }
    else if (rideCar && driveFp) {
      const sw = rideCar.seatWorld ? rideCar.seatWorld(me.ride.seat) : { x: me.x, y: me.y, z: me.z, ry: rideCar.ry };
      const sl = rideCar.seatLocal ? rideCar.seatLocal(me.ride.seat) : { x: 0.4 };
      const side = Math.sign(sl.x || 1);
      const rx = Math.cos(rideCar.ry), rz = -Math.sin(rideCar.ry);
      const eye = new THREE.Vector3(sw.x + rx * side * 0.22, sw.y + 0.62, sw.z + rz * side * 0.22);
      cam.position.copy(eye); camPos.copy(eye); camInit = true;
      const lp = Math.max(-0.7, Math.min(0.85, lookPitch));
      cam.lookAt(eye.x + Math.sin(camYaw) * Math.cos(lp), eye.y + Math.sin(lp), eye.z + Math.cos(camYaw) * Math.cos(lp));
    }
    else if (c || rideCar) {
      const vc = veh; const tint = (vc.spec && vc.spec.tint) || '#7a2218';
      if (c && driveFp) {
        const ck = setCockpitOn(c.g, true, c.kind || 'sedan', tint); updateCockpit(ck, { steer: c.steer || 0, speed: c.v || 0, fuel: c.fuelFrac });
        const eye = cockpitEyeWorld(ck, camPos) || camPos.set(me.x, 1.2, me.z);
        cam.position.copy(eye); camPos.copy(eye); camInit = true;
        const lp = Math.max(-0.12, Math.min(0.28, lookPitch));
        cam.lookAt(eye.x + Math.sin(me.ry) * Math.cos(lp), eye.y + Math.sin(lp), eye.z + Math.cos(me.ry) * Math.cos(lp));
        camYaw = me.ry;
      } else {
        try { if (c) setCockpitOn(c.g, false, c.kind || 'sedan', tint); } catch (e) { /* cockpit */ }
        camYaw = vc.ry;
        const spd = Math.abs(vc.v || 0);
        const hv = vc.heavy ? (vc.trailer ? 2 : 1) : 0; // AQG-99: pull the camera back and up for a semi (more with a trailer on)
        const dd = hv === 2 ? 17.5 + Math.min(3, spd * 0.2) : 8.4 + Math.min(2.4, spd * 0.12) + hv * 3.4;
        const pitch = hv === 2 ? .3 : 0.38 + hv * .03;
        const tl = hv === 2 ? 1.5 : 6.2; const tgt = new THREE.Vector3(vc.x + Math.sin(vc.ry) * tl, 1.05 + (vc.y || 0), vc.z + Math.cos(vc.ry) * tl);
        const arm = armSolve(W, cars, vc, new THREE.Vector3(vc.x, 3.5 + (vc.y || 0), vc.z), camYaw, pitch, dd), dist = arm.dist;
        const want = new THREE.Vector3(vc.x + arm.x * dist, Math.max(2.8 + (vc.y || 0), (vc.y || 0) + 3.5 + arm.y * 0.2), vc.z + arm.z * dist);
        want.y = (vc.y || 0) + 3.55 + hv * 1.15 + (hv === 2 ? 5.3 : 0);
        if (!camInit) { camPos.copy(want); camInit = true; } if (arm.hit) camPos.copy(want); else camPos.lerp(want, Math.min(1, dt * 5));
        cam.position.copy(camPos); cam.lookAt(tgt);
      }
    }
    else if (me.rest && me.rest.seat && !fp && (typeof window !== 'undefined' && window.__atqFreeCam)) { /* proof camera owns the view */ }
    else if (me.rest && me.rest.seat && !fp) {
      const seat = me.rest.seat;
      const room = inb && inb.rect;
      const inset = -.08; // stay in the building, but may sit in the wall shell so the arm stays 1.55–2.55 m
      const inside = (x, z) => !room || (x > room.x0 + inset && x < room.x1 - inset && z > room.z0 + inset && z < room.z1 - inset);
      const hit = (x, z) => camBlocked(W, cars, me.drv || rideCar, x, 1.55, z, { skipFurn: true });
      const pull = (o, dir, far) => {
        for (let d = .5; d <= far + .01; d += .18) {
          if (room && !inside(o.x + dir.x * d, o.z + dir.z * d)) return Math.max(1.55, d - .2);
        }
        return far;
      };
      const center = room ? { x: (room.x0 + room.x1) * .5, z: (room.z0 + room.z1) * .5 } : null;
      const py = (seat.hipY != null ? seat.hipY : me.y + .5);
      const t = pickRestCam(seat, me.x, py, me.z, { hit, pull, inside, center, slot: me.rest.slot });
      const want = new THREE.Vector3(t.cam.x, t.cam.y, t.cam.z);
      const wantLook = new THREE.Vector3(t.look.x, t.look.y, t.look.z);
      if (!camInit) { camPos.copy(want); camInit = true; } else camPos.lerp(want, Math.min(1, dt * 5));
      if (!restLookOn) { restLook.copy(wantLook); restLookOn = true; } else restLook.lerp(wantLook, Math.min(1, dt * 5));
      cam.position.copy(camPos);
      cam.lookAt(restLook);
      followSt.d = cam.position.distanceTo(new THREE.Vector3(me.x, me.y + 1.3, me.z));
    }
    else { // shared over-the-shoulder arm (same distance / FOV / no rubber-band as story + Survival)
      const aimOn = !!(S.aim && curGun()); const syaw = camYaw + Math.PI;
      const skip = inb ? { skipRect: inb.rect, skipFurn: true } : {};
      const hitDist = (origin, dir, far) => { for (let d = .5; d <= far + .01; d += .25) { if (camBlocked(W, cars, me.drv || rideCar, origin.x + dir.x * d, origin.y + dir.y * d, origin.z + dir.z * d, skip)) return Math.max(inb ? INDOOR_CAM.minDist : .35, d - .3); } return far; };
      const gw = curGun() && WEAPONS[curGun()];
      downCam += (((RV && RV.isDown()) ? 1 : 0) - downCam) * Math.min(1, dt * 4); /* v1.9.204: downed -> camera dips toward the ground so you see yourself lying there */ stepFollowCam({ cam, yaw: syaw, pitch: lookPitch - downCam * .22, px: me.x, py: me.y - downCam * .3, pz: me.z, aim: aimOn, crouch: !!(shim.state && shim.state.crouch), indoor: !!inb, dt, zoom: gw && gw.zoom, state: followSt, hitDist, minDist: inb ? INDOOR_CAM.minDist : undefined, height: inb ? INDOOR_CAM.height : undefined });
      { const tw = me.tower; if (tw && me.ly != null && me.ly < tw.deckY - .3 && insideTower(tw, me.x, me.z) && !fp) { /* AQG-93: spiral stair camera */
          const L = toLocal(tw, me.x, me.z); const ux = L.r > .3 ? (me.x - tw.x) / L.r : Math.sin(me.ry), uz = L.r > .3 ? (me.z - tw.z) / L.r : Math.cos(me.ry);
          const up = me.lyMode === 's' || me.ly > tw.y0 + .3; const back = up ? .7 : Math.min(.6, Math.max(0, 2.2 - L.r));
          const want = new THREE.Vector3(tw.x - ux * back, me.ly + (up ? 1.75 : 2.2), tw.z - uz * back);
          if (!followSt.tw) { towerCam.copy(want); followSt.tw = 1; } else towerCam.lerp(want, Math.min(1, dt * 6));
          cam.position.copy(towerCam); cam.lookAt(me.x, me.ly + 1.05, me.z); followSt.d = cam.position.distanceTo(new THREE.Vector3(me.x, me.ly + 1.3, me.z));
          tw.lampPos = [[tw.x + ux * .2, me.ly + 2.2, tw.z + uz * .2], [tw.x - ux * .6, me.ly - .6, tw.z - uz * .6]]; }
        else followSt.tw = 0; }
      camPos.copy(cam.position); camInit = true; camDist = followSt.d; try { if (typeof window !== 'undefined' && window.__proofCam) window.__proofCam(cam, me); } catch (e) { /* proof cam */ } }
    // Optional close-up photo framing for proofs / inspect (window.__atqPhoto).
    // Only an explicit frame (P.dist set) may move the play camera. photoMode.js
    // also parks { FILTERS, bake } on this same global — that must not hijack the view.
    try {
      const P = (typeof window !== 'undefined' && window.__atqPhoto) || null;
      if (P && P.dist != null) {
        const yaw = P.yaw != null ? P.yaw : me.ry;
        const dist = P.dist != null ? P.dist : 1.2;
        const hy = P.y != null ? P.y : 1.42;
        const lookY = P.lookY != null ? P.lookY : 1.32;
        if (P.fov) { cam.fov = P.fov; cam.updateProjectionMatrix(); }
        const tx = P.x != null ? P.x : me.x, tz = P.z != null ? P.z : me.z;
        cam.position.set(tx + Math.sin(yaw) * dist, hy, tz + Math.cos(yaw) * dist);
        cam.lookAt(tx, lookY, tz);
        camPos.copy(cam.position);
      }
    } catch (e) { /* photo */ }
    cam.updateMatrixWorld(true);
    // Hide your own nametag. In close third-person it floated at the top of the screen (often with the body cropped or inside a hill). Teammates still see you via remotes.
    placeNameTag(myTag, me.x, computeTagY(me.av) + me.y - (shim.state && shim.state.crouch ? .32 : 0), me.z, false);
    // ceiling stays; only tuck the roof away if the camera has risen through it. Fade occluding walls so the arm never has to clip into the head.
    for (const b of W.buildings) if (b.roof) b.roof.visible = !(b === inb && cam.position.y > (b.Hh || 2.8) - .3);
    try { if (inb && !fp && !c) setCutaway(occludingWalls(inb, cam.position, me.x, me.z), 1); else setCutaway(null, 0); } catch (e) { /* cutaway */ }
    try { if (FARM && FARM.cam(cam, me, fp, camYaw, dt) === true) setCutaway(null, 0); } catch (e) { /* AQG-98 farmhouse dollhouse camera */ }
    try { updateRoomLights(roomL, inb, (DN.state && DN.state.nightK) || 0); } catch (e) { /* indoor fill */ }
    sun.position.set(me.x + 36, 60, me.z + 28); sun.target.position.set(me.x, 0, me.z); sun.target.updateMatrixWorld();
    // HUD
    { try { syncWeaponBar(); } catch (e) { /* ignore */ } const hb = $q('#hpb i'); if (hb) hb.style.width = me.hp + '%'; { const ar = ARMOR[(window.__atq && window.__atq.save || {}).armor]; $q('#hpTxt').textContent = `Health : ${Math.ceil(me.hp)}  ·  $${bag.count('cash')}  ·  ${bag.weight.toFixed(0)}/${bagCapText(bag.cap)}kg` + (ar ? `  ·  ${ar.name}` : ''); } $q('#ammoTxt').textContent = c ? `${c.kind || 'Car'}  ·  ${Math.round(c.fuel)} L` : medHeld() ? `Med kit  ·  x${bag.count('medkit')}  ·  ${MK && MK.healing ? 'Healing +50' : 'Tap HIT to heal +50'}` : (curGun() ? `${WEAPONS[curGun()].name}  ·  Ammo : ${GS.mag[curGun()] || 0} / ${ammoCount(curGun())}${GS.rl > 0 ? '  (reloading)' : ''}` : (n => n.charAt(0).toUpperCase() + n.slice(1))(bag.best().name)); { const gc = bag.count('grenade'); const g1 = $q('#grenN'), g2 = $q('#grenN2'); if (g1) g1.textContent = gc; if (g2) g2.textContent = gc; } { const ta = $q('#tAtk'); if (ta) ta.textContent = curGun() ? 'FIRE' : 'HIT'; } const ob = $q('#obj'); ob.innerHTML = H.obj ? H.obj() : `<b>QUIET FALLS</b><span>${online ? 'Online' : (net.peers.size > 0 ? 'Local' : 'Solo')} · Players ${net.peers.size + 1}${dnClockHTML()}</span>`;
      document.body.classList.toggle('atq-rest', !!me.rest); document.body.classList.toggle('driving', !!c); root.classList.toggle('fpdrive', !!(driveFp && c)); driveEl && driveEl.classList.toggle('hidden', !c); gaugeC.style.display = c ? 'block' : 'none'; if (c) drawGauge(gaugeC, c.fuelFrac, Math.abs(c.v) * 2.23694, c.fuelFrac < .15, t); const tu = $q('#tUse'); if (tu && !SET.hudv2) tu.textContent = '✋'; }
    minAcc += dt; if (minAcc >= 1 / 30) { try { drawMini(minAcc); } catch (e) { window.__miniErr = String(e && e.stack || e); try { const cv = mini.canvas; cv.width = cv.width; } catch (x) { /* reset the 2d state so a failed draw can't stack transforms */ } } minAcc = 0; }
    try { if (MAP) MAP.tick(dt); } catch (e) { /* map */ }
    GR.shake = 0; FX.applyCam(cam); // AQG-152: grenade / explosion camera shake removed
    { const gw = curGun() && WEAPONS[curGun()]; const aimOn = !!(S.aim && gw && ((fp && !veh) || (rideCar && driveFp))); const minF = (fp && !veh && aimOn && curGun() === 'sniper') ? SNIPER_SCOPE_FOV : CAM.minFov; const tf = Math.max(minF, Math.min(CAM.maxFov, (driveFp && c) ? CAM.cockpitFov : (driveFp && rideCar ? CAM.fpFov : (fp && !veh ? (aimOn ? (curGun() === 'sniper' ? SNIPER_SCOPE_FOV : Math.max(20, CAM.fpFov / ADS_ZOOM)) : CAM.fpFov) : (veh ? CAM.fov : (aimOn ? CAM.aimFov / (gw.zoom || CAM.defaultZoom) : CAM.fov)))))); if (Math.abs(cam.fov - tf) > .05) { cam.fov += (tf - cam.fov) * Math.min(1, dt * 12); cam.updateProjectionMatrix(); } }
    { const xh = document.getElementById('xhair'); if (xh) { const gun = !!curGun(); const hide = !(gun || fp || (rideCar && gun)) || !!c || me.dead > 0; xh.classList.toggle('hidden', hide); xh.style.display = hide ? 'none' : ''; } }
    if (STORY) try { STORY.update(dt, t); } catch (e) { if (!STORY._w) { STORY._w = 1; console.warn('[story]', e); } }
    if (H.frame) try { H.frame(dt, t); } catch (e) { console.warn('[coop]', e); }
    if (DOGS) DOGS.update(dt); // Loyal Survivor Dogs: heel / bark / bite + other players' dogs
    if (PETS) PETS.update(dt); // PETS: local follow + other players' pets (id and name only)
    try {
      if (fp && !c && me.dead <= 0) {
        cam.visible = true; townVm.visible = true; tintViewmodel(townVm, look);
        const sniperScoped = !!(S.aim && curGun() === 'sniper');
        updateViewmodel(townVm, { dt, t, cam, moving: me.sp || 0, aim: !!S.aim, reload: GS.rl || 0, atk: S.atk || 0, rate: (curGun() && WEAPONS[curGun()] && WEAPONS[curGun()].rate) || .5, shotT: S.shotT || 0 });
        if (sniperScoped) townVm.visible = false;
      } else townVm.visible = false;
      { const gwS = curGun() && WEAPONS[curGun()]; const pausedS = pausePanel && pausePanel.style.display === 'flex'; const tEl = document.getElementById('touch');
        if (inp.tAim && (!(gwS && gwS.type === 'gun') || pausedS || me.dead > 0)) inp.tAim = false;
        updateScopeUI({ input: inp, show: !!(fp && !c && me.dead <= 0 && gwS && gwS.type === 'gun' && !pausedS && tEl && !tEl.classList.contains('hidden')), aim: !!S.aim, sniperScoped: !!(fp && !c && me.dead <= 0 && S.aim && curGun() === 'sniper'), shotT: S.shotT || 0 }); }
      if (GS.mz) { const fpF = !!(fp && !c && GS.mT > 0); GS.mz.scale.setScalar(fpF ? 0.42 : 0.5); GS.mz.material.depthTest = !fpF; GS.mz.renderOrder = fpF ? 999 : 0; }
    } catch (e) { /* vm */ }
    if (GF) { try { const wxs = (WX && WX.state) || {}, wk = wxs.K || {}; GF.update(dt, cam.position, me.x, me.z, 1 + 1.6 * (wk.storm || 0) + .6 * (wk.rain || 0), wxs.snowCover || 0, wxs.wet || 0); } catch (e) { /* grass */ } }
    if (CHILL) { try { CHILL.update(dt); } catch (e) { /* townChill */ } }
    if (INFM) { try { INFM.update(dt); } catch (e) { if (!INFM._w) { INFM._w = 1; console.warn('[infection]', e); } } try { const zed = !!(INFM.isZombie && INFM.isZombie()); if (zed) { if (GS.mesh) GS.mesh.visible = false; townVm.visible = false; const xh = document.getElementById('xhair'); if (xh) xh.style.display = 'none'; } else if (GS._infZ && GS.mesh) GS.mesh.visible = true; GS._infZ = zed ? 1 : 0; if (INFM.teamOf) for (const [id, r] of remotes) if (r.gm) r.gm.visible = INFM.teamOf(id) !== 'Z'; } catch (e) { /* INFECTION gun */ } } /* INFECTION */
    if (PH) { try { PH.update(dt); PH.camHook(cam); } catch (e) { if (!PH._w) { PH._w = 1; console.warn('[prophunt]', e); } } } /* Paint & Prop Hunt: disguises, HUD, bots, paint camera (after every other visibility write) */
    if (GG) { try { GG.update(dt); } catch (e) { if (!GG._w) { GG._w = 1; console.warn('[gungame]', e); } } } /* GUN GAME: ladder, bots, HUD */
    if (TD) { try { TD.update(dt); TD.camHook(cam); } catch (e) { if (!TD._w) { TD._w = 1; console.warn('[tdm]', e); } } } /* TDM: scores, bots, zombies, podium camera */
    if (FFA) { try { FFA.update(dt); FFA.camHook(cam); } catch (e) { if (!FFA._w) { FFA._w = 1; console.warn('[ffa]', e); } } } /* Free-for-all: bots, zombies, HUD, podium camera */
    if (PGA && PGA.photo) photoApply(PGA); /* PHOTO-HOOK: free photo camera */
    if (!hasOverlayGL()) renderer.render(scene, cam);
  }
  net.onHello = async p => { let r = remotes.get(p.id); if (!r) { r = { id: p.id, x: 0, y: 0, z: 0, ry: 0, sp: 0 }; remotes.set(p.id, r); } r.uid = p.uid || r.uid || null; r.name = p.name || r.name; r.role = r.roleOk ? r.role : null; if (p.clan !== undefined) r.clan = p.clan || null; /* AQG-126: checks only from the server role, never the hello payload */ if (!p.look) return; r.look = p.look; const gen = (r._avGen = (r._avGen || 0) + 1); const av = await mkAvatar(p.look, { local: false }); if (remotes.get(p.id) !== r || r._avGen !== gen) { try { av.dispose(); } catch (e) { /* stale */ } return; } if (r.av) { if (r.bub) { rmTag(r.bub); r.bub = null; } scene.remove(r.av.root); r.av.dispose(); } r.av = av; try { computeTagY(av); } catch (e) { /* tag */ } r.gm = null; r.g = 0; /* v1.9.103: a rebuilt avatar starts posed where the player stands (no T-pose / origin flash) and re-mounts the held gun */ try { av.root.position.set(r.x, r.y || 0, r.z); av.root.rotation.y = r.ry; if (r.drv || r.ride) av.root.visible = false; if (av.motion && av.motion.play) { av.motion.play('Idle_Loop'); av.motion.mixer && av.motion.mixer.update(0); } } catch (e) { /* pose */ } scene.add(av.root); try { attachClanBadge(av, p.clan, THREE); } catch (e) { /* badge */ } try { r.dogId = cosClean(p.look.cos).d || null; r.dogOwner = r.dogOwner || (() => { const ar = r.av && r.av.root; return { x: ar ? ar.position.x : r.x, y: ar ? ar.position.y : 0, z: ar ? ar.position.z : r.z, ry: ar ? ar.rotation.y : (r.ry || 0), car: !!(r.drv || r.ride), dead: !ar || !ar.parent || ar.visible === false }; }); if (DOGS) DOGS.setRemote(p.id, r.dogId, r.dogOwner); } catch (e) { /* peer dog */ } try { const pt = p.look && p.look.pt; r.petId = (pt && pt.i) || null; r.petName = (pt && pt.n) || ''; if (PETS) PETS.syncRemote(p.id); } catch (e) { /* PETS */ } if (r.tag) rmTag(r.tag); r.tag = nameTag(p.name || 'Player', p.clan, r.role, titleName(p.look && p.look.wtitle), p.rk, p.rr); r.wt = (p.look && p.look.wtitle) || null; r.rk = p.rk | 0; scene.add(r.tag); if (r.uid) staffBadges([r.uid]).then(rows => { const hit = (rows || []).find(x => x.user_id === r.uid); const nr = (hit && hit.role) || null; r.roleOk = true; if (nr !== r.role) { r.role = nr; chatLog.forEach(m => { if (m.uid === r.uid) m.role = nr; }); renderChat(); if (r.tag) rmTag(r.tag); r.tag = nameTag(p.name || 'Player', p.clan, r.role, titleName(p.look && p.look.wtitle), p.rk, p.rr); scene.add(r.tag); } }).catch(() => {}); };
  net.onRank = p => { const r = remotes.get(p.id); if (!r || !r.av || !r.tag) return; r.rk = p.rk | 0; rmTag(r.tag); r.tag = nameTag(p.name || 'Player', p.clan, r.role, titleName(p.look && p.look.wtitle), p.rk, p.rr); scene.add(r.tag); }; // AQG-127: rank-up re-draws only the nametag
  net.onLeave = p => { for (const car of cars) { if (car.driver === p.id) { car.driver = null; car.net = null; car.engine = false; } if (car.removePax) car.removePax(p.id); } try { for (const s of (W.seats || [])) release(s, p.id); } catch (e) { /* rest */ } const r = remotes.get(p.id); if (r) { try { unseatAvatar(r.av && r.av.root); } catch (e) { /* seat */ } if (r.bub) { rmTag(r.bub); r.bub = null; } r.av && (scene.remove(r.av.root), r.av.dispose()); r.tag && rmTag(r.tag); remotes.delete(p.id); } try { DOGS && DOGS.dropRemote(p.id); } catch (e) { /* peer dog */ } try { PETS && PETS.dropRemote(p.id); } catch (e) { /* PETS */ } };

  const applyArmor = () => {
    try {
      const id = window.__atq && window.__atq.save && window.__atq.save.armor;
      attachArmorVisual(me && me.av, id || null);
    } catch (e) { /* visual only */ }
  };
  const applyShopBag = async () => {
    const sv = window.__atq && window.__atq.save;
    try { bag.cap = bagCapOf(sv); } catch (e) { /* cap */ }
    try { withShopBag(look, sv); } catch (e) { /* look */ }
    if (net && net.me) { net.me.look = look; try { net.broadcastLook ? net.broadcastLook(look, true) : net.hello(null, true); } catch (e) {} }
    try { const { applyBackBag } = await import('../bagWear.js'); await applyBackBag(me && me.av, look, sv); } catch (e) { console.warn('shop bag', e); }
  };
  const applyCosmetics = async () => { // AQG-121: re-dress after a Cosmetics Shop buy / equip (rebuilds the avatar like Change look; peers get the new ids in the hello)
    const c = cosNow(); const was = look.cos || {}; const wearSame = ['j', 'h', 'p'].every(k => (c[k] || null) === (was[k] || null)); const skinSame = (c.s || null) === (was.s || null);
    if (Object.keys(c).length) look.cos = c; else delete look.cos;
    if (!wearSame) await wearLook({ exclusive: look.exclusive, sk: look.sk });
    else if (!skinSame) { try { if (me.av) { me.av._cosSkin = c.s || null; me.av._cos = look.cos || null; } } catch (e) { /* av */ } if (net && net.me) { net.me.look = look; try { net.hello(); } catch (e) { /* net */ } } } // skin only: no avatar rebuild
    const dogSame = (c.d || null) === (was.d || null);
    if (!dogSame) { try { DOGS && DOGS.setMine(c.d || null); } catch (e) { console.warn('[dog]', e); } if (wearSame && skinSame && net && net.me) { net.me.look = look; try { net.hello(); } catch (e) { /* net */ } } } // dog only: no avatar rebuild, peers get the breed in the hello
    GS.shown = undefined; try { equipVisual(); } catch (e) { /* vm */ }
    return look.cos || {};
  };
  const wearLook = async (lk) => {
    if (!lk) return;
    const isFull = !!(lk.v != null || lk.base || lk.skin || lk.worn || lk.acc);
    if (isFull) {
      const keepCos = look.cos, keepPt = look.pt, keepWt = look.wtitle, keepClan = look.clan;
      for (const k of Object.keys(look)) delete look[k];
      Object.assign(look, lk);
      if (lk.cos === undefined && keepCos) look.cos = keepCos;
      if (lk.pt === undefined && keepPt) look.pt = keepPt;
      if (lk.wtitle === undefined && keepWt) look.wtitle = keepWt;
      if (lk.clan === undefined && keepClan) look.clan = keepClan;
    } else {
      if (!lk.exclusive) delete look.exclusive; if (!lk.sk) delete look.sk; // switching bodies must not keep the old Story Keem flag / colours
      Object.assign(look, lk);
    }
    try { withShopBag(look); } catch (e) { /* bag */ }
    me.look = look;
    if (net && net.me) {
      net.me.look = look;
      if (look.name && look.name !== net.me.name) {
        net.me.name = look.name;
        if (myTag) { rmTag(myTag); myTag = nameTag(net.me.name, clan, net.me.role, null, net.me.rk); scene.add(myTag); }
      }
      try { net.broadcastLook ? net.broadcastLook(look, true) : net.hello(null, true); } catch (e) {}
    }
    const gen = (me._avGen = (me._avGen || 0) + 1);
    const held = GS.shown;
    const av = await mkAvatar(look, { local: true });
    if (me._avGen !== gen) { try { av.dispose(); } catch (e) { /* stale */ } return; }
    const old = me.av;
    if (old && old.root && old.root.parent) scene.remove(old.root);
    try { if (old && old.dispose) old.dispose(); } catch (e) {}
    me.av = av;
    try { av.root.position.set(me.x, me.y || 0, me.z); av.root.rotation.y = me.ry || 0; if (me.drv || rideCar) av.root.visible = false; } catch (e) { /* pose */ }
    try { computeTagY(av); } catch (e) { /* tag */ } scene.add(av.root);
    try { attachClanBadge(av, (net.me && net.me.clan) || clan, THREE); } catch (e) { /* badge */ }
    GS.shown = null; GS.mesh = null;
    try { if (held) { bag.pref = held; } equipVisual(); } catch (e) {}
    try { applyArmor(); } catch (e) {}
  };
  try { applyArmor(); } catch (e) {}
  // v1.9.72: really free the town when you leave. renderer.dispose() alone kept the WebGL context (and ~400 MB of the big map) alive until GC;
  // on iPhone the next mode then fought the dead town for memory / GL contexts, froze on the old frame, or the OS killed the tab (= back to the loading screen).
  function freeGL() {
    try { if (sun && sun.shadow && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } catch (e) { /* shadow */ }
    disposeRenderer(renderer, canvas, scene);
    try { canvas.remove(); } catch (e) { /* canvas */ }
  }
  function exit(edit) { try { if (PGA && PGA.photo) { PGA.photo.onExit = null; photoClose(PGA); } } catch (e) { /* PHOTO-HOOK: drop the photo camera before the town is freed */ } try { flushKills('town-exit'); } catch (e) { /* ignore */ } try { flushClanPoints('town-exit'); } catch (e) { /* clan points */ } if (exit.done) return; exit.done = 1; try { CHILL && CHILL.dispose(); } catch (e) { /* townChill */ } CHILL = null; try { TTR && TTR.dispose(); CRW && CRW.dispose(); } catch (e) { /* HOOK town-social */ } TTR = CRW = null; try { friendTap && friendTap.dispose(); friendTap = null; } catch (e) { /* FRIENDS-PARTY */ } try { PH && PH.dispose(); } catch (e) { console.warn('[prophunt] dispose', e); } PH = null; try { INFM && INFM.dispose(); } catch (e) { console.warn('[infection] dispose', e); } INFM = null; /* INFECTION */ try { GG && GG.dispose(); } catch (e) { console.warn('[gungame] dispose', e); } GG = null; /* GUN GAME */ try { SEAS && SEAS.dispose(); } catch (e) { /* seasons */ } SEAS = null; try { TD && TD.dispose(); } catch (e) { console.warn('[tdm] dispose', e); } TD = null; /* TDM */ try { FFA && FFA.dispose(); } catch (e) { console.warn('[ffa] dispose', e); } FFA = null; try { CD.dispose(); } catch (e) { /* car damage fx */ } try { VC && VC.close(); } catch (e) { /* voice */ } try { NP && NP.dispose(); } catch (e) { /* AQG-150 */ } try { if (FRCODE && FR) FR.releaseCode(); } catch (e) { /* AQG-112 */ } try { if (frChip) { clearInterval(frChip._iv); frChip.remove(); } } catch (e) { /* AQG-112 */ } try { FARM && FARM.dispose(); } catch (e) { /* farm */ } try { PV && PV.dispose(); } catch (e) { /* pvp */ } try { ITR && ITR.dispose(); } catch (e) { /* item trade */ } try { SDR && SDR.dispose(); } catch (e) { /* supply drop */ } try { VLT && VLT.dispose(); } catch (e) { /* vaults */ } try { RV && RV.dispose(); try { ZD && ZD.dispose(); } catch (e) { /* AQG-155 */ } try { MK && MK.dispose(); } catch (e) { /* AQG-142 */ } } catch (e) { /* revive */ } try { NB && NB.dispose(); } catch (e) { /* nightboss */ } try { WBX && WBX.dispose(); } catch (e) { /* worldboss */ } try { TEV && TEV.dispose(); } catch (e) { /* TOWN-EVENTS hook: siren horde / boss charge / bounty board */ } townOn = false; running = false; try { W && W.disposeWilds && W.disposeWilds(); } catch (e) { /* wilds */ } try { WL && WL.dispose(); } catch (e) { /* wildlife */ } try { DOGS && DOGS.dispose(); } catch (e) { /* guard dogs */ } DOGS = null; try { if (onPetChange) removeEventListener('atq:pet', onPetChange); } catch (e) { /* PETS */ } try { PETS && PETS.dispose(); } catch (e) { /* PETS */ } PETS = null; try { WX.dispose(); } catch (e) { /* weather */ } try { ACT && ACT.dispose(); } catch (e) { /* activities */ } try { SH && SH.dispose(); } catch (e) { /* safehouse */ } SH = null; try { CT && CT.dispose(); } catch (e) { /* clan turf */ } CT = null; try { BAR && BAR.dispose(); } catch (e) { /* barricades */ } BAR = null; try { STORY && STORY.dispose(); } catch (e) { /* story */ } STORY = null; try { HD && HD.dispose(); } catch (e) { /* horde */ } try { qcHook && qcHook.dispose && qcHook.dispose(); } catch (e) { /* qc */ } try { danceHook && danceHook.dispose && danceHook.dispose(); } catch (e) { /* dance */ } try { MAP && MAP.destroy && MAP.destroy(); } catch (e) { /* map */ } MAP = null; try { H.exit && H.exit(); } catch (e) { /* ignore */ } try { offLeave(); offReturn(); } catch (e) { /* ignore */ } try { document.exitPointerLock && document.pointerLockElement && document.exitPointerLock(); } catch (e) { /* ignore */ } try { aud.resumeAll(); aud.vehStopAll && aud.vehStopAll(); aud.engine(false); aud.tires && aud.tires(false); aud.noKeem = false; aud.setMood('menu'); } catch (e) { /* ignore */ } removeEventListener('keydown', kd); try { removeEventListener('keydown', kdChat, true); } catch (e) { /* chat enter */ } removeEventListener('mouseup', mouseUp); shim.onPause = oldPause; shim.state.crouch = false; for (const [e, dn, up] of drvBind.filter(Boolean)) { e.classList.remove('on'); e.removeEventListener('pointerdown', dn); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => e.removeEventListener(t, up)); } /* v1.9.72: the town's touchstart preventDefault on #btnPause stayed after exit and swallowed the story's pause tap (dead buttons until the app was closed) */ try { pauseB.removeEventListener('touchstart', pauseH, { passive: false }); pauseB.removeEventListener('click', pauseH); } catch (e) { /* pause */ } for (const [e, d] of saved) e.style.display = d; try { if (objEl && objHTML != null) { objEl.innerHTML = objHTML; objEl.style.display = ''; } } catch (e) { /* obj */ } glEl && (glEl.style.display = ''); hudr2.remove(); document.body.classList.remove('driving'); document.body.classList.remove('mptown'); document.body.classList.remove('mpffa'); document.body.classList.remove('atq-pause'); driveEl && driveEl.classList.add('hidden'); hudEl.classList.add('hidden'); touchEl.classList.add('hidden'); stage.classList.add('hidden'); try { if (statusIv) clearInterval(statusIv); } catch (e) { /* status */ } try { if (chatFadeIv) clearInterval(chatFadeIv); } catch (e) { /* chat fade */ } try { staffOff && staffOff(); } catch (e) { /* staff */ } try { net.close(); } catch (e) { /* net */ } try { clearInterval(netIv); clearInterval(liveIv); netBan.hide(); localStorage.removeItem(LIVE_KEY); if (onNetOn) removeEventListener('online', onNetOn); if (onNetOff) removeEventListener('offline', onNetOff); } catch (e) { /* net banner */ } freeGL(); root.remove(); try { detachWeaponBar('town'); if (G) attachGameWeaponBar(G); } catch (e) { /* ignore */ } try { G && G.unpark && G.unpark(); } catch (e) { /* ignore */ } try { if (window.__atq) delete window.__atq.applyTownQuality; } catch (e) { /* ignore */ } delete window.__mpTown; delete window.__mpLobby; try { clearInterval(crumbIv); clearTimeout(evQT); evQ.clear(); clearCrumb(); setSessionQualCap(null); if (crumbWhy === 'play' && performance.now() - townT0 > 180000) clearMpCrash(); } catch (e) { /* v1.9.230 crumbs / low-memory cap */ } for (const k of TOWN_HOOKS) { try { delete window[k]; } catch (e) { /* hook */ } } /* v1.9.230: no window.__ hook outlives the visit */ /* v1.9.77: window.__mpChat.send closed over the whole town (scene, W, renderer, ACT) and kept ~190 MB alive after every exit; the heap grew per visit until iOS reloaded the page */ if (window.__mpChat && window.__mpChat.send === sendChat) delete window.__mpChat; if (edit === true) { import('../creator.js').then(m => m.openCreator({ look, onClose: onExit, onPlay: l => enterTown({ look: l, onExit, room }) })).then(c => { window.__mpCreator = c; }); } else onExit && onExit(); }  W.closed.update(me.x, me.z); renderer.compile(scene, cam);  INF = attachInfest({ W, net, me, bag, toast, scene, remotes, Z: () => Z });
  try { ZED = attachZedSync({ net, Z, onPunch: d => hurt(d), dn: DN, hd: HD, nb: NB, wb: WBX }); } catch (e) { console.warn('[zed] sync', e); }
  try { WL = createWildlife({ scene, W, Z, net, cars, getPlayers: () => { const o = [{ x: me.x, z: me.z, drv: !!(me.drv || me.ride), crouch: !!(shim && shim.state && shim.state.crouch), id: 'me' }]; for (const r of remotes.values()) if (r.av) o.push({ x: r.x, z: r.z, drv: !!(r.drv || r.ride), id: r.id }); return o; } }); } catch (e) { console.warn('[wildlife]', e); } // AQG-84 deer, moose, hunting, campfires
  // Loyal Survivor Dogs: your equipped guard dog (bites walkers, barks at sneak attacks) + every other player's dog (look-only, theirs does the biting on their screen)
  try { const dogFw = new THREE.Vector3();
    DOGS = createDogPack({ scene, audio: aud, mine: {
      owner: () => ({ x: me.x, y: me.av && me.av.root ? me.av.root.position.y : (me.y || 0), z: me.z, ry: me.ry, car: !!(me.drv || me.ride), dead: me.dead > 0 }),
      zombies: () => (Z && Z.zombies) || [], solid: (x, z) => solidAt(x, z, .22, 0), ground: (x, z) => heightAt(W, x, z), listener: () => ({ x: me.x, z: me.z }),
      fwd: () => { cam.getWorldDirection(dogFw); return { x: dogFw.x, z: dogFw.z }; },
      hurt: (z, dmg, d) => { if (Z && Z.hurt) Z.hurt(z, dmg, { x: d.x, z: d.z }, { player: true, by: 'me', dog: true }); } } });
    DOGS.setMine(cosNow().d || null);
    for (const [id, r] of remotes) if (r.dogId && r.dogOwner) DOGS.setRemote(id, r.dogId, r.dogOwner); // hellos that arrived before the pack existed
  } catch (e) { console.warn('[dogs]', e); DOGS = null; }
  // PETS: your companion follows you here; peers only receive look.pt { i, n } and simulate the follow locally.
  try {
    const petOwner = () => ({ x: me.x, y: me.av && me.av.root ? me.av.root.position.y : (me.y || 0), z: me.z, ry: me.ry, car: !!(me.drv || me.ride), dead: me.dead > 0, hide: PHON() /* a pet trailing a hider would give the hiding spot away */ });
    PETS = attachTownPets({
      scene, audio: aud, toast,
      solid: (x, z) => { try { return solidAt(x, z, 0.22, 0.45); } catch (e) { return false; } },
      owner: petOwner,
      guardDog: () => !!(DOGS && DOGS.mine),
      guardDogOf: (id) => !!(DOGS && DOGS._peer(id)),
      zombies: () => (Z && Z.zombies) || [],
      drops: () => (ZD && ZD.drops) || [],
      claim: (d) => !!(ZD && ZD.claim && ZD.claim(d)),
      remote: (id) => { const r = remotes.get(id); return r ? { petId: r.petId, petName: r.petName } : null; },
      ownerOf: (id) => {
        const r = remotes.get(id); const root = r && r.av && r.av.root;
        if (!r || !root) return null;
        return { x: r.x, y: root.position.y || 0, z: r.z, ry: r.ry || root.rotation.y || 0, car: !!(r.drv || r.ride), dead: root.visible === false, hide: PHON() };
      },
    });
    for (const id of remotes.keys()) if (remotes.get(id).petId) PETS.syncRemote(id);
    onPetChange = () => { try { stampPetLook(look); if (net && net.me) { net.me.look = look; try { tintViewmodel(townVm, look); } catch (e) {} net.hello(); } PETS && PETS.refreshMine(); } catch (e) { /* PETS */ } };
    addEventListener('atq:pet', onPetChange);
  } catch (e) { console.warn('[pets]', e); PETS = null; }
  if (!mission) try {
    SH = attachSafehouse({ scene, W, col, me, bag, toast, aud, net, DN, insideB, remotes, save: () => syncBagToSave(), isHost: () => !(net.peers && net.peers.size) || !!(ZED && ZED.authority), myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', getRest: () => me.rest, healFull: () => { me.hp = 100; }, getZ: () => Z, getWp: () => MAP && MAP.getWaypoint && MAP.getWaypoint(),
      onClaim: (id) => { try { if (ACT && ACT.state) ACT.state.safe = id; } catch (e) { /* activities */ } }, onBag: () => { try { syncWeaponBar(); } catch (e) { /* bar */ } }, onUnequip: () => { try { equipWeapon('fists'); } catch (e) { /* bar */ } } });
    if (Z) { Z.siege = SH.siege; Z.isSafehouse = (id) => !!(SH && SH.ownedByAnyone(id)); }
  } catch (e) { console.warn('[safehouse]', e); }
  if (!mission) try { // AQG-160: Clan Safehouses & Turf Defense at four Quiet Falls landmarks (claims ride in the hello, waves are host-owned)
    CT = attachClanTurf({ scene, W, col, net, Z, toast, aud, root, heightAt: (x, z) => heightAt(W, x, z), getMe: () => me, getHd: () => HD, getClan: () => (net.me && net.me.clan) || clan,
      getPlayers: () => { const out = [{ id: 'me', x: me.x, z: me.z, dead: me.dead, tag: cleanClanTag(((net.me && net.me.clan) || clan || {}).tag || '') }]; for (const r of remotes.values()) if (r.av) out.push({ id: r.id, x: r.x, z: r.z, dead: r.dead || 0, tag: cleanClanTag((r.clan && r.clan.tag) || '') }); try { const ex = window.__atqTurfPreviewPlayers; if (Array.isArray(ex)) out.push(...ex); } catch (e) { /* proof hook */ } return out; },
      payCash: (n, why) => { n = Math.round(n); bag.add('cash', n); try { syncBagToSave(); } catch (e) { /* wallet */ } toast(`+$${n} · ${why}`, 3); try { aud.play && aud.play('coins', { vol: .6, flat: true }); } catch (e) { /* sfx */ } },
      onPoints: () => { try { if (!window.__atqClanPreview) clanPts('night', 1); } catch (e) { /* clan leaderboard */ } },
      resupply: (n) => { const parts = []; if (me.hp < 100) { me.hp = 100; parts.push('health topped up'); } let wn = GS && GS.shown; let ws = wn && WEAPONS[wn]; if (!ws || !ws.ammo) { const b = bag.best && bag.best(); wn = b && b.name; ws = wn && WEAPONS[wn]; } if (ws && ws.ammo) { const bid = AMMO_BAG[ws.ammo] || 'ammo_light'; bag.add(bid, n); parts.push('+' + n + ' ' + ((ITEMS[bid] && (ITEMS[bid].n || ITEMS[bid].name)) || 'ammo')); } try { syncBagToSave(); syncWeaponBar(); } catch (e) { /* bag */ } return 'Clan Stash · ' + (parts.join(' · ') || 'already fully stocked'); } });
    const prevEvtCT = net.onEvt; net.onEvt = (e, id) => { try { if (CT && CT.onEvt(e, id)) return; } catch (err) { console.warn('[clanturf] evt', err); } return prevEvtCT && prevEvtCT(e, id); };
  } catch (e) { console.warn('[clanturf]', e); }
  if (!mission) try { // AQG-143: board up ANY outside door / window of an enterable building; zombies bang the planks off; synced over the room channel
    BAR = attachBarricades({ scene, W, col, me, bag, toast, aud, net, insideB, heightAt, isHost: () => !(net.peers && net.peers.size) || !!(ZED && ZED.authority), getZ: () => Z, save: () => syncBagToSave(), skipBuilding: (bid) => !!(SH && SH.ownedByAnyone(bid)), onBuilt: () => { try { ACT && ACT.noteBarricade && ACT.noteBarricade(); } catch (e) { /* jobs */ } } });
    if (Z) { const shSiege = Z.siege; Z.siege = (z, near, x, zz) => (shSiege && shSiege(z, near, x, zz)) || (BAR && BAR.siege(z, near, x, zz)) || null; }
    if (ACT) ACT.barNear = (x, z) => !!(BAR && BAR.near(x, z));
    const prevEvtBAR = net.onEvt; net.onEvt = (e, id) => { try { if (BAR && BAR.onEvt(e, id)) return; } catch (err) { console.warn('[barricades] evt', err); } return prevEvtBAR && prevEvtBAR(e, id); };
  } catch (e) { console.warn('[barricades]', e); }
  let TB = null; if (!mission) try { /* AQG-172 co-op base building (hook): all logic in townBase.js; own frame loop, disposes itself when the town closes */
    TB = attachTownBase({ scene, W, col, me, bag, toast, aud, net, root, canvas, cam, insideB, remotes, heightAt: (x, z) => heightAt(W, x, z), save: () => syncBagToSave(), isHost: () => !(net.peers && net.peers.size) || !!(ZED && ZED.authority), getZ: () => Z, getHd: () => HD, getClan: () => (net.me && net.me.clan) || clan || null, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', alive: () => townOn });
    const prevEvtTB = net.onEvt; net.onEvt = (e, id) => { try { if (TB && TB.onEvt(e, id)) return; } catch (err) { console.warn('[townbase] evt', err); } return prevEvtTB && prevEvtTB(e, id); };
  } catch (e) { console.warn('[townbase]', e); }
  if (!mission) try {
    const prevEvtSH = net.onEvt; net.onEvt = (e, id) => { try { if (SH && SH.onEvt(e, id)) return; } catch (err) { /* safehouse */ } return prevEvtSH && prevEvtSH(e, id); };
  } catch (e) { console.warn('[safehouse]', e); }
  if (!mission) try { // AQG-97: the story survivors stand in free roam; the missions run in place (coop.js, inPlace)
    STORY = attachStoryFree({ scene, W, col, me, net, toast, root, aud, getApi: () => api, getHorde: () => HD, getMap: () => MAP, getZ: () => Z, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor' });
    const prevEvtST = net.onEvt; net.onEvt = (e, id) => { try { if (STORY && STORY.onEvt(e, id)) return; } catch (err) { /* story */ } return prevEvtST && prevEvtST(e, id); };
  } catch (e) { console.warn('[story]', e); }
  if (!mission) try { FARM = attachFarm({ scene, W, col, Z, aud, net, DN, HD, SH, WL, MAP, me, bag, toast, heightAt, remotes, pushChat, places: FARM_PLACES, cars, hurtMe: hurt, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', save: () => syncBagToSave(), isHost: () => !(net.peers && net.peers.size) || !!(ZED && ZED.authority), onBag: () => { try { syncWeaponBar(); } catch (e) { /* bar */ } }, onUnequip: () => { try { equipWeapon('fists'); } catch (e) { /* bar */ } } }); } catch (e) { console.warn('[farm]', e); }
  if (FARM && ACT && ACT.TUT) { ACT.TUT.farmRoute = () => FARM.routeTo('farm'); ACT.TUT.farmAt = () => !!(FARM.safeAt(me.x, me.z)); } /* v1.9.191 tutorial: last step drops the farm pin on the minimap */
  if (FARM) { const prevEvtFD = net.onEvt; net.onEvt = (e, id) => { try { if (FARM && FARM.onEvt(e, id)) return; } catch (err) { /* farm delivery */ } return prevEvtFD && prevEvtFD(e, id); }; } // AQG-98: farm delivery events (fd*)
  if (!mission && Z) try { TEV = attachTownEvents({ scene, net, Z, me, remotes, toast, aud, root, col, solid: (x, z) => { try { return solidAt(x, z, .34, 0); } catch (err) { return false; } }, getHd: () => HD, getNb: () => NB, getWb: () => WBX, busy: () => PHON() || GGON() || TDON() || FFAON() || !!(STORY && STORY.lobbyBusy()) || !!(FARM && FARM.deliveryBusy && FARM.deliveryBusy()), hurt: d => hurt(d), heightAt: (x, z) => heightAt(W, x, z), phase: () => DN.phase(), myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', nameOf: (id) => { const p = net.peers && net.peers.get(id); return (p && p.name) || 'Survivor'; }, pay: (n) => { n = Math.max(0, Math.round(n)); if (!n) return; bag.give('cash', n); syncBagToSave(); }, xp: (n, why) => import('../../ui/survivorPass.js').then(m => m.addXp(n, why)).catch(() => 0), feed: (h) => { try { PV && PV.feedAdd && PV.feedAdd({ html: h, bounty: 1 }); } catch (e) { /* feed */ } } }); } catch (e) { console.warn('[townev]', e); TEV = null; } // TOWN-EVENTS hook: siren hordes, World Boss charge, plaza Bounty Board (townEvents.js / townBounty.js)
  // AQG-105: PvP only in online free roam (not story / solo / co-op missions); same clan never hurts each other; loot boxes are host-authoritative
  if (!mission && !solo) try {
    PV = attachPvp({ scene, net, me, bag, toast, aud, col, Z: () => Z, remotes, enabled: () => !mission && !solo && !INFON() && !TDON() && !(STORY && STORY.active && STORY.active()),
      myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', owned: () => ((window.__atq && window.__atq.save && window.__atq.save.owned) || []), syncBag: () => syncBagToSave(), payCash: n => { bag.give('cash', Math.max(0, Math.round(n))); syncBagToSave(); }, hurt: d => hurt(d),
      myCar: () => me.drv || (me.ride && me.ride.car) || null, wallDist: (ray, range, car) => wallDist(ray, range, car), carHurt: d => { const c = me.drv; if (c && c.hp > 6 && me.dead <= 0 && me.prot <= 0 && !(FARM && FARM.safeAt(me.x, me.z))) c.hp = Math.max(6, c.hp - d * .2); },
      safeAt: (x, z) => !!(FARM && FARM.safeAt(x, z)), /* AQG-129 Most Wanted: no streak / bounty inside Keem Family Farm (Safe Haven) */ downed: () => !!(RV && RV.isDown()), finishDown: foe => { try { RV && RV.finish(foe); } catch (e) { console.warn('[revive] finish', e); } }, panelBox: () => (panelKind === 'loot' && panelCtx && panelCtx.pvp ? panelCtx : null), refreshPanel: () => renderPanel(), closePanel: () => closePanel(), openLoot: B => openLoot(B), deadEl: dead, storyBusy: () => !!(STORY && STORY.active && STORY.active()) });
    RV = attachRevive({ scene, net, me, remotes, toast, aud, enabled: () => !!(PV && PV.isOn()), PV: () => PV, die: f => die(f), revive: (hp, prot, by) => reviveNow(hp, prot, by), holding: () => (hold.act && hold.act.rv ? hold.t / hold.act.dur : -1), myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor' });
    const prevEvtPV = net.onEvt; net.onEvt = (e, id) => { if (e && e.t === 'pvprv') { try { RV.onEvt(e, id); } catch (err) { console.warn('[revive] evt', err); } return; } if (e && typeof e.t === 'string' && e.t.startsWith('pvp')) { try { PV.onEvt(e, id); } catch (err) { console.warn('[pvp] evt', err); } return; } return prevEvtPV && prevEvtPV(e, id); };
    // AQG-115: timed air-dropped supply crates (host picks the drop, everyone animates it; first opener wins). Same online-free-roam gate as PvP.
    try { SDR = attachSupplyDrop({ scene, net, me, bag, toast, aud, enabled: () => !mission && !solo && !INFON() && !TDON() && !(STORY && STORY.active && STORY.active()), /* INFECTION + TDM: no supply-drop banner over a match */
      myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', owned: () => ((window.__atq && window.__atq.save && window.__atq.save.owned) || []), syncBag: () => syncBagToSave(), payCash: n => { bag.give('cash', Math.max(0, Math.round(n))); syncBagToSave(); },
      heightAt: (x, z) => heightAt(W, x, z), places: FARM_PLACES, getMap: () => MAP, refreshHud: () => { try { syncWeaponBar(true); } catch (e) { /* weapon bar + medkit button */ } }, feed: (html, mine) => { try { if (PV) PV.feedAdd({ html, me: !!mine }); } catch (e) { /* feed */ } } });
      const prevEvtSD = net.onEvt; net.onEvt = (e, id) => { try { if (SDR && SDR.onEvt(e, id)) return; } catch (err) { console.warn('[supplydrop] evt', err); } return prevEvtSD && prevEvtSD(e, id); };
    } catch (e) { console.warn('[supplydrop]', e); SDR = null; }
    // Locked Vaults & Secret Loot Rooms: Bank Vault / Police Armory / Hospital Supply Room (keycard or crowbar; host-authoritative open, synced door, timed re-lock). Same online-free-roam gate.
    try { VLT = attachVaults({ scene, net, me, col, bag, toast, aud, enabled: () => !mission && !solo && !TDON() && !(STORY && STORY.active && STORY.active()), /* TDM: PvP, drops and vaults stay off */
      myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', owned: () => ((window.__atq && window.__atq.save && window.__atq.save.owned) || []), syncBag: () => syncBagToSave(), payCash: n => { bag.give('cash', Math.max(0, Math.round(n))); syncBagToSave(); },
      heightAt: (x, z) => heightAt(W, x, z), places: FARM_PLACES, cam: () => cam, grassScan: g => W.grassScan && W.grassScan(g), grassUnscan: g => W.grassUnscan && W.grassUnscan(g), noise: (x, z, r) => noise(x, z, r), refreshHud: () => { try { syncWeaponBar(true); } catch (e) { /* weapon bar + medkit button */ } }, feed: (html, mine) => { try { if (PV) PV.feedAdd({ html, me: !!mine }); } catch (e) { /* feed */ } } });
      const prevEvtVL = net.onEvt; net.onEvt = (e, id) => { try { if (VLT && VLT.onEvt(e, id)) return; } catch (err) { console.warn('[vaults] evt', err); } return prevEvtVL && prevEvtVL(e, id); };
      const prevKillVL = Z.onMyKill; Z.onMyKill = (z, o) => { try { prevKillVL && prevKillVL(z, o); } catch (e) { /* earlier hooks */ } try { VLT && VLT.onKill(z, o); } catch (e) { /* keycard drops */ } };
    } catch (e) { console.warn('[vaults]', e); VLT = null; }
    // Paint & Prop Hunt: own arena + rounds in Prop Hunt rooms (w-ph* / test-ph*); in 4-digit Friend Rooms anyone can start it from the HUD
    if (isPhRoom(room) || FRCODE || opts.propHunt) try {
      PH = attachPropHunt({ scene, net, me, remotes, col, toast, aud, root, room, autoStart: !!(isPhRoom(room) || opts.propHunt), myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor',
        cam: () => cam, aimRay: () => AG.aimRay(1), getZ: () => Z, grassScan: g => W.grassScan && W.grassScan(g), grassUnscan: g => W.grassUnscan && W.grassUnscan(g),
        payCash: (n, why) => { n = Math.max(0, Math.round(n)); if (!n) return; bag.give('cash', n); syncBagToSave(); toast('+$' + n + ' · ' + why, 2.5); },
        spendCash: n => { n = Math.round(n); if (!(n > 0) || bag.count('cash') < n) return false; bag.remove('cash', n); syncBagToSave(); return true; }, cash: () => bag.count('cash'), /* Prop Hunt locker purchases */
        setTagVisible: (id, v) => { const tg = id === 'me' ? myTag : (remotes.get(id) || {}).tag; if (tg) tg.visible = !!v; },
        onTeleport: () => { me.ly = null; me.drv = null; resetVertical(S); camInit = false; followSt.d = null; },
        onStop: () => { me.x = SPAWN.x; me.z = SPAWN.z; me.ly = null; resetVertical(S); camInit = false; followSt.d = null; toast('Back in Quiet Falls', 2); },
        exitTown: () => exit(), feed: (html, mine) => { try { if (PV) PV.feedAdd({ html, me: !!mine }); } catch (e) { /* feed */ } } });
      const prevEvtPH = net.onEvt; net.onEvt = (e, id) => { try { if (PH && PH.onEvt(e, id)) return; } catch (err) { console.warn('[prophunt] evt', err); } return prevEvtPH && prevEvtPH(e, id); };
      if (FRCODE && !isPhRoom(room)) xb('Prop Hunt', () => { if (PH.active()) { PH.stop(); } else PH.start(); });
    } catch (e) { console.warn('[prophunt]', e); PH = null; }
    // INFECTION: its own mode in Infection rooms (w-inf* / test-inf*). Survivors keep their guns, the infected wear the zombie skin (infection/infection.js)
    if (isInfRoom(room) || opts.infection) try {
      INFM = attachInfection({ scene, net, me, remotes, col, toast, aud, root, room, autoStart: true, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor',
        cam: () => cam, renderer: () => renderer, getZ: () => Z, mkAvatar, heightAt: (x, z) => heightAt(W, x, z), quality: () => resolveQuality().Q.name, melee: () => swingHit(), addXP: (n, why) => infAddXP(n, why),
        payCash: (n) => { n = Math.max(0, Math.round(n)); if (!n) return; bag.give('cash', n); syncBagToSave(); }, /* INFECTION: the results card shows the total, so the grant stays quiet */
        onTeleport: () => { me.ly = null; me.drv = null; resetVertical(S); camInit = false; followSt.d = null; },
        onStop: () => { me.x = SPAWN.x; me.z = SPAWN.z; me.ly = null; resetVertical(S); camInit = false; followSt.d = null; toast('Back in Quiet Falls', 2); }, exitTown: () => exit() });
      const prevEvtINF = net.onEvt; net.onEvt = (e, id) => { try { if (INFM && INFM.onEvt(e, id)) return; } catch (err) { console.warn('[infection] evt', err); } return prevEvtINF && prevEvtINF(e, id); };
    } catch (e) { console.warn('[infection]', e); INFM = null; }
    // Free-for-all: own match in w-ffa* rooms. Guns, ammo and reloads stay on the town. Rewards go through grantMatchRewards only.
    if (false && (isFfaRoom(room) || opts.ffa)) try { /* v1.9.271: Free-for-all removed; legacy w-ffa rooms fall back to the standard Quiet Falls town */
      FFA = attachFfa({ scene, net, me, remotes, col, toast, aud, root, room, autoStart: !!(isFfaRoom(room) || opts.ffa), deadEl: dead,
        myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', getZ: () => Z,
        onTeleport: () => { me.ly = null; me.drv = null; resetVertical(S); camInit = false; followSt.d = null; },
        exitTown: () => exit(), setFp: v => { fp = !!v; },
        snapAmmo: () => { const o = {}; for (const bid of Object.values(AMMO_BAG)) o[bid] = bag.count(bid); return o; },
        equipLoadout: (id) => { try { ensureWeaponItem(id); } catch (e) { /* item */ } const w = WEAPONS[id]; if (!w || w.type !== 'gun') return null; const had = bag.count(id) > 0; if (!had) bag.give(id, 1); const bid = AMMO_BAG[w.ammo] || 'ammo_light'; const want = (w.mag || 12) * 4; if (bag.count(bid) < want) bag.give(bid, want - bag.count(bid)); GS.mag[id] = w.mag || 12; try { equipWeapon(id); } catch (e) { bag.pref = id; } try { syncWeaponBar(true); } catch (e) { /* bar */ } return { id, added: !had }; },
        refill: (id) => { const w = id && WEAPONS[id]; if (!w || !w.mag) return; GS.mag[id] = w.mag; const bid = AMMO_BAG[w.ammo] || 'ammo_light'; const want = w.mag * 3; if (bag.count(bid) < want) bag.give(bid, want - bag.count(bid)); },
        restoreAmmo: (snap, added) => { const ids = Array.isArray(added) ? added : (added ? [added] : []); for (const id of ids) if (bag.count(id)) bag.remove(id, bag.count(id)); if (snap) for (const [bid, n] of Object.entries(snap)) { const have = bag.count(bid); if (have > n) bag.remove(bid, have - n); else if (have < n) bag.give(bid, n - have); } try { syncBagToSave(); } catch (e) { /* save */ } } });
      const prevEvtFFA = net.onEvt; net.onEvt = (e, id) => { try { if (FFA && FFA.onEvt(e, id)) return; } catch (err) { console.warn('[ffa] evt', err); } return prevEvtFFA && prevEvtFFA(e, id); };
    } catch (e) { console.warn('[ffa]', e); FFA = null; }
    // GUN GAME: w-gg* rooms. Ladder, bots and the match HUD live in src/mp/gungame/. Rewards go through grantMatchRewards only.
    if (isGgRoom(room) || opts.gunGame) try {
      GG = attachGunGame({ scene, net, me, remotes, col, toast, aud, root, room,
        myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor',
        grassScan: g => W.grassScan && W.grassScan(g), grassUnscan: g => W.grassUnscan && W.grassUnscan(g),
        payCash: (n, why) => { n = Math.max(0, Math.round(n)); if (!n) return; bag.give('cash', n); try { syncBagToSave(); } catch (e) { /* wallet */ } toast('+$' + n + ' · ' + why, 2.5); },
        exitTown: () => exit(), deadEl: dead,
        hurtMe: (dmg, by, melee) => { if (!(dmg > 0) || me.dead > 0 || me.prot > 0) return false; me._ggBy = by || ''; me._ggMelee = !!melee; me._ggDmg = true; const hp0 = me.hp; hurt(dmg); return hp0 > 0 && me.hp <= 0; },
        arm: (id) => { try { ensureWeaponItem(id); } catch (e) { /* item */ } if (!id || !ITEMS[id]) return false; if (!bag.count(id)) bag.give(id, 1); const changed = bag.pref !== id; bag.pref = id; const w = WEAPONS[id]; if (w && w.type === 'gun') GS.mag[id] = w.mag || 12; if (changed) { GS.shown = null; try { equipWeapon(id); } catch (e) { try { equipVisual(); } catch (e2) { /* vm */ } } } return true; },
        place: (x, z, ry) => { try { if (me.drv) exitCar(true); } catch (e) { /* car */ } try { if (me.ride) exitRide(true); } catch (e) { /* ride */ } me.dead = 0; me.hp = 100; me.x = x; me.z = z; me.y = 0; me.ly = null; resetVertical(S); me.ry = ry || 0; me.sp = 0; const av = me.av; if (av && av.root) { if (!av.root.parent) scene.add(av.root); av.root.visible = true; av.root.position.set(x, 0, z); av.root.rotation.y = me.ry; } camYaw = me.ry; camInit = false; followSt.d = null; dead.style.display = 'none'; } });
      const prevEvtGG = net.onEvt; net.onEvt = (e, id) => { try { if (GG && GG.onEvt(e, id)) return; } catch (err) { console.warn('[gungame] evt', err); } return prevEvtGG && prevEvtGG(e, id); };
    } catch (e) { console.warn('[gungame]', e); GG = null; }
    // AQG-121: drop items on the ground (host-authoritative first pickup) + Safe Trade inside Keem Family Farm. Same online-free-roam gate as PvP.
    try { ITR = attachItemTrade({ scene, net, me, bag, toast, aud, remotes, enabled: () => !mission && !solo && !TDON() && !(STORY && STORY.active && STORY.active()), /* TDM: PvP, drops and vaults stay off */
      myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', owned: () => ((window.__atq && window.__atq.save && window.__atq.save.owned) || []), syncBag: () => syncBagToSave(),
      heightAt: (x, z) => heightAt(W, x, z), safeAt: (x, z) => !!(FARM && FARM.safeAt(x, z)), weaponGone: () => { try { equipWeapon('fists'); } catch (e) { bag.pref = 'fists'; } try { syncWeaponBar(); } catch (e) { /* bar */ } },
      openTrade: () => { if (panelKind !== 'trade') { if (panelKind) closePanel(); panelKind = 'trade'; panelCtx = null; panel.style.display = 'flex'; } renderPanel(); }, refreshPanel: () => renderPanel(), panelKind: () => panelKind, closePanel: () => closePanel(),
      feed: (html, mine) => { try { if (PV) PV.feedAdd({ html, me: !!mine }); } catch (e) { /* feed */ } } });
      const prevEvtIT = net.onEvt; net.onEvt = (e, id) => { try { if (ITR && ITR.onEvt(e, id)) return; } catch (err) { console.warn('[itemtrade] evt', err); } return prevEvtIT && prevEvtIT(e, id); };
    } catch (e) { console.warn('[itemtrade]', e); ITR = null; }
    /* HOOK town-social (Keem t1271u): two-sided Town Trade + Crews (townTrade.js / townCrews.js) */ try { const socialOn = () => !mission && !solo && !(STORY && STORY.active && STORY.active());
      TTR = attachTownTrade({ net, me, bag, remotes, toast, aud, enabled: socialOn, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', owned: () => ((window.__atq && window.__atq.save && window.__atq.save.owned) || []), syncBag: () => syncBagToSave(), myUid: () => (net.me && net.me.uid) || null,
        weaponGone: () => { try { equipWeapon('fists'); } catch (e) { bag.pref = 'fists'; } try { syncWeaponBar(); } catch (e) { /* bar */ } }, feed: (html, mine) => { try { if (PV) PV.feedAdd({ html, me: !!mine }); } catch (e) { /* feed */ } } });
      CRW = attachTownCrews({ net, me, bag, remotes, toast, enabled: socialOn, signedIn: async () => { const { getUser } = await import('../online.js'); return !!(await getUser()); }, cashGuard: () => TTR && TTR.cashGuard });
      const prevEvtTT = net.onEvt; net.onEvt = (e, id) => { try { if (TTR && TTR.onEvt(e, id)) return; } catch (err) { console.warn('[towntrade] evt', err); } return prevEvtTT && prevEvtTT(e, id); };
      if (!solo && !mission) xb('Crew', () => { if (CRW) CRW.openWin(); });
    } catch (e) { console.warn('[town-social]', e); } /* /HOOK town-social */
  } catch (e) { console.warn('[pvp]', e); PV = null; }
  /* TDM: Team Deathmatch rooms, including solo practice. Outside the PvP gate so a solo match still starts. */
  if (false && !mission && (isTdmRoom(room) || opts.tdm)) try { /* v1.9.271: Team Deathmatch removed; legacy w-tdm rooms fall back to the standard Quiet Falls town */
    TD = attachTdm({ scene, net, me, remotes, col, toast, aud, bag, root, room, autoStart: true, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor',
      vc: () => VC, getZ: () => Z, deadEl: dead, hurt: d => hurt(d), die: f => die(f), respawn: () => respawn(),
      payCash: (n, why) => { n = Math.max(0, Math.round(n)); if (!n) return; bag.give('cash', n); syncBagToSave(); }, /* TDM: the results card shows the total, so the grant stays quiet */
      onTeleport: () => { me.ly = null; me.drv = null; resetVertical(S); camInit = false; followSt.d = null; }, exitTown: () => exit(),
      primeMag: (id) => { const w = WEAPONS[id]; if (w) GS.mag[id] = w.mag; bag.pref = id; GS.shown = null; try { equipVisual(); } catch (e) { /* gun */ } try { syncWeaponBar(); } catch (e) { /* bar */ } },
      getMags: () => Object.assign({}, GS.mag), setMags: (m) => { for (const k of Object.keys(GS.mag)) delete GS.mag[k]; if (m) Object.assign(GS.mag, m); },
      rearm: () => { GS.shown = null; try { equipVisual(); } catch (e) { /* gun */ } try { syncWeaponBar(); } catch (e) { /* bar */ } } });
    const prevEvtTD = net.onEvt; net.onEvt = (e, id) => { try { if (TD && TD.onEvt(e, id)) return; } catch (err) { console.warn('[tdm] evt', err); } return prevEvtTD && prevEvtTD(e, id); };
  } catch (e) { console.warn('[tdm]', e); TD = null; }
  if (!mission) try { // Keem t1271u: street races + fishing + cooking (townChill.js; races sync with one-off rc* events like supply drops)
    CHILL = attachTownChill({ scene, net, me, bag, toast, aud, root, solo, col, heightAt: (x, z) => heightAt(W, x, z), getZ: () => Z, fires: () => (WL && WL.fires) || [], save: () => syncBagToSave(), payCash: (n, why) => { n = Math.max(0, Math.round(n)); if (!n) return; bag.give('cash', n); syncBagToSave(); toast('+$' + n + ' · ' + why, 2.5); try { aud.play && aud.play('coins', { vol: .6, flat: true }); } catch (e) { /* sfx */ } }, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', feed: (html, mine) => { try { if (PV) PV.feedAdd({ html, me: !!mine }); } catch (e) { /* feed */ } }, blocked: () => PHON() || !!(STORY && STORY.active && STORY.active()) });
    const prevEvtTC = net.onEvt; net.onEvt = (e, id) => { try { if (CHILL && CHILL.onEvt(e, id)) return; } catch (err) { console.warn('[townChill] evt', err); } return prevEvtTC && prevEvtTC(e, id); };
  } catch (e) { console.warn('[townChill]', e); CHILL = null; }
  document.body.classList.add('mptown');
  const api = { get CD() { return CD; }, FX, get PV() { return PV; }, get NB() { return NB; }, get WB() { return WBX; }, get CT() { return CT; }, get SD() { return SDR; }, get IT() { return ITR; }, get RV() { return RV; }, get MK() { return MK; }, get ZD() { return ZD; }, enterCar, exitCar, carMgr, shellStats, H, deadEl: dead, room, solo, online: () => online, exit: () => exit(), W, me, S, GS, AG, infest: INF, insideB, fireGun, startReload, swingHit, meleeLand, aud, CTX, net, cars, bag, seedLoadout, syncBagToSave, wearLook, applyShopBag, applyCosmetics, applyArmor, throwGren, gather, enterRest, exitRest, seats: () => W.seats, getRest: () => me.rest, scene, cam, remotes, equipWeapon, swapWeapon, get Z() { return Z; }, inp, shim, openPause, togglePause, reopenPause, acts: () => acts.map(a => a.label), toast, hurt, die, respawn, spawnPoint,
    get ACT() { return ACT; }, get GF() { return GF; }, get SH() { return SH; }, get BAR() { return BAR; }, get FARM() { return FARM; }, get MAP() { return MAP; }, get gl() { return renderer; }, get STORY() { return STORY; }, WX, setWeather: (k, snap = true) => { if (k == null) { delete window.__wx; delete window.__wxSnap; } else { window.__wx = k; window.__wxSnap = snap; } }, setDay: (p) => { if (p == null) delete window.__dnP; else window.__dnP = p; try { DN.update(0); } catch (e) { /* dn */ } }, openMap: () => MAP && MAP.open(), closeMap: () => MAP && MAP.close(), isMapOpen: () => !!(MAP && MAP.isOpen()), setWaypoint: (p) => MAP && MAP.setWaypoint(p), getWaypoint: () => MAP && MAP.getWaypoint(), clearWaypoint: () => MAP && MAP.clearWaypoint(), places: () => (MAP && MAP.places()) || [], gasStations: () => (MAP && MAP.stations()) || (W.pumps || []), setPos: (x, z, ly) => { me.x = x; me.z = z; me.ly = ly != null ? ly : null; if (me.ly == null && W.towerAt && W.towerAt(x, z)) { const tm = towerMove(W.towerAt(x, z), x, z, x, z, null, 1); if (tm) me.ly = tm.ly; } const gy = (me.ly != null ? me.ly : heightAt(W, x, z)) + (S.y || 0); me.y = gy; if (me.av && me.av.root) me.av.root.position.set(x, gy, z); cam.position.set(x, gy + (fp ? 1.58 : 1.5), z); camPos.copy(cam.position); camInit = false; followSt.d = null; }, key: (k, v) => { inp.keys[k] = v; }, camYaw: v => { camYaw = v; }, setCam: (yaw, pitch, dist) => { if (yaw != null) camYaw = yaw; if (pitch != null) { camPitch = pitch; lookPitch = fpPitch = pitch; } if (dist != null) { camDist = dist; followSt.d = dist; } }, setLook: (yaw, pitch) => { if (yaw != null) camYaw = yaw; if (pitch != null) lookPitch = fpPitch = pitch; }, use: () => { wantUse = true; }, useHold: (v) => { if (v) wantUse = true; }, alt: () => { wantAlt = true; }, hit: () => { wantHit = true; }, enter: car => enterCar(car), exitCar, enterPassenger, exitRide, takeWheel, setFp: (v) => { fp = !!v; }, getFp: () => fp, setDriveFp: (v) => { driveFp = !!v; if (driveFp) lookPitch = fpPitch = 0.06; }, getDriveFp: () => driveFp, getCamera: () => cam, peers: () => net.peers.size, peerNames: () => [look.name || 'Survivor', ...[...net.peers.values()].map(p => p.name)].filter(Boolean), sendChat, _chatTest: (n, t, r) => { if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) pushChat(n, t, false, { uid: 'test-' + n, role: r || null }); }, myRole: () => net.me.role, setDoor, openLoot, closePanel, togglePanel, take, lootOf, buyDoor, noise, brakes: v => { hitHeld = v; }, stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, closedShown: W.closed.shown, closedHi: W.closed.shownHi }), zedSync: () => ZED, wildlife: () => WL, zombiesApi: () => Z, cars: () => cars, getShake: () => GR.shake || 0, getCrashN: () => crashN, frameTimes: () => FT.samples.slice(), memSnap: () => memSnap(renderer), setDrive: (o = {}) => { if (o.gas != null) drv.gas = o.gas ? 1 : 0; if (o.brake != null) drv.brake = o.brake ? 1 : 0; if (o.l != null) drv.l = o.l ? 1 : 0; if (o.r != null) drv.r = o.r ? 1 : 0; if (o.horn) honkCar(me.drv || (me.ride && me.ride.car) || (o.car) || null); }, honk: (car) => honkCar(car || me.drv || (me.ride && me.ride.car)), vehPreview: (kind) => aud.vehPreview && aud.vehPreview(kind), renderer };



  // AQG-142 equippable med kits: hotbar slot, heal yourself on the move, heal a wounded teammate, glowing world med kits
  try { MK = attachMedkit({ scene, net, me, bag, remotes, toast, aud, W, heightAt: (x, z) => heightAt(W, x, z), myName: () => (look && look.name) || (net && net.me && net.me.name) || 'Survivor', syncBag: () => syncBagToSave(), canAct: () => !(me.rest && me.rest.kind === 'bed'), onHeld: () => { GS.shown = undefined; try { equipVisual(); } catch (e) { /* vm */ } try { syncWeaponBar(true); } catch (e) { /* bar */ } } });
    if (net) { const prevEvtMK = net.onEvt; net.onEvt = (e, id) => { try { if (e && e.t === 'medheal') { MK.onEvt(e, id); return; } } catch (err) { console.warn('[medkit] evt', err); } return prevEvtMK && prevEvtMK(e, id); }; }
  } catch (e) { console.warn('[medkit]', e); MK = null; }
  // AQG-155: some zombies you kill drop ammo / health / a med kit where they fell (same odds + walk-over pickup as Story Mode); free roam only, not story missions
  let ZD = null;
  if (!mission && Z) try {
    ZD = attachZombieDrops({ scene, me, bag, toast, aud, heightAt: (x, z) => heightAt(W, x, z), curGun: () => curGun(), syncBag: () => syncBagToSave(), enabled: () => !(STORY && STORY.active && STORY.active()) });
    const prevMyKill = Z.onMyKill; Z.onMyKill = (z, o) => { try { prevMyKill && prevMyKill(z, o); } catch (e) { /* night pack */ } try { ZD.onKill(z, o); } catch (e) { /* drops */ } };
  } catch (e) { console.warn('[zombieDrops]', e); ZD = null; }
  try { attachTownWeaponBar({ bag, ITEMS, WEAPONS, GS, ammoCount, equipWeapon, pauseOpen: () => pausePanel.style.display === 'flex' || me.dead > 0, med: MK ? { held: () => MK.isHeld(), healing: () => !!MK.healing, use: () => healQuick(true) } : null }); } catch (e) { console.warn('wbar', e); }
  const chat = el('div', { cls: 'chatui' }, el('div', { cls: 'chatlog' }), el('form', { cls: 'chatform', on: { submit: ev => { ev.preventDefault(); const inp = ev.target.querySelector('input'); sendChat(inp.value); inp.value = ''; } } }, el('input', { type: 'text', maxlength: '80', placeholder: 'Chat (Enter)', autocomplete: 'off' })));
  root.append(chat);
  api.pushChat = pushChat;
  Object.defineProperty(api, 'DOGS', { get: () => DOGS, enumerable: false }); // Loyal Survivor Dogs (tests + shop)
  Object.defineProperty(api, 'PETS', { get: () => PETS, enumerable: false }); // PETS
  api.retagMe = () => { net.me.rk = myLv(); if (myTag) { rmTag(myTag); myTag = nameTag(net.me.name, clan, net.me.role, null, net.me.rk); scene.add(myTag); } }; // AQG-127 my nametag after a Rank Up
  // v1.9.187: speech bubble over another player's head when they use the voice wheel (subtitle for the voiced line), gone after 3.5 s
  api.showBubble = (fromId, text) => {
    const R = remotes.get(fromId); if (!R || !R.av || !R.av.root || !text) return false;
    if (vcBlocked(R.uid, R.name)) return false; // AQG voice: no bubbles from blocked players
    try {
      if (R.bub) { R.av.root.remove(R.bub); R.bub.material.map.dispose(); R.bub.material.dispose(); R.bub = null; }
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
      g.fillStyle = 'rgba(255,255,255,.94)'; g.beginPath(); if (g.roundRect) g.roundRect(6, 6, 500, 92, 28); else g.rect(6, 6, 500, 92); g.fill();
      g.beginPath(); g.moveTo(236, 96); g.lineTo(256, 122); g.lineTo(276, 96); g.fill();
      g.fillStyle = '#15181d'; g.font = '600 36px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let tx = String(text); const full = tx; while (g.measureText(tx).width > 466 && tx.length > 4) tx = tx.slice(0, -1); if (tx !== full) tx = tx.slice(0, -1) + '…'; g.fillText(tx, 256, 53);
      const tex = new THREE.CanvasTexture(c); try { tex.colorSpace = THREE.SRGBColorSpace; } catch (e) { /* old three */ }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false })); sp.renderOrder = 20; sp.scale.set(2.1, .52, 1); sp.position.set(0, 2.55, 0); sp.name = 'qcBubble';
      R.av.root.add(sp); R.bub = sp; const mine = sp;
      setTimeout(() => { if (R.bub !== mine) return; try { mine.parent && mine.parent.remove(mine); tex.dispose(); mine.material.dispose(); } catch (e) { /* ignore */ } R.bub = null; }, 3500);
      return true;
    } catch (e) { return false; }
  };
  api.getRenderer = () => renderer; api.HD = HD; api.ZED = ZED; api.DN = DN; api.clockHtml = dnClockHTML; // v1.9.164 Weekly Challenges reads the night state (read-only)
  try { qcHook = attachQuickChat(api, { net, me, aud, root, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor' }); } catch (e) { console.warn('[qc]', e); }
  try { danceHook = attachDanceWheel(api, { net, me, aud, root }); } catch (e) { console.warn('[dance]', e); }
  // AQG-150: live server connection status pill (top-left under the rank badge). Reads the room transport state + a light read-only ping.
  try { NP = attachNetPill({ getTransport: () => (onl && onl.transport) || null, local: !onl }); api.NP = NP; } catch (e) { console.warn('[netpill]', e); }
  // AQG voice: peer-to-peer voice chat (muted by default). vc_* signaling rides the room events; blocked players' chat lines are dropped.
  try {
    VC = attachVoiceChat(api, { net, root, toast, remotes, THREE, scene, room, mount: root, myTag: () => myTag, myName: () => (look && look.name) || (net.me && net.me.name) || 'Survivor', onBlock: () => { for (let i = chatLog.length - 1; i >= 0; i--) { const m = chatLog[i]; if (!m.self && vcBlocked(m.uid, m.name)) chatLog.splice(i, 1); } renderChat(); } });
    api.VC = VC; const prevEvtVC = net.onEvt; net.onEvt = (e, id) => { if (e && typeof e.t === 'string' && e.t.startsWith('vc_')) { try { VC && VC.onEvt(e, id); } catch (err) { console.warn('[voice] evt', err); } return; } if (e && (e.t === 'qc' || e.t === 'chat') && VC && VC.isBlockedPeer(id, e.uid, null) ) return; /* blocked: no voiced quick-chat or chat */ return prevEvtVC && prevEvtVC(e, id); };
  } catch (e) { console.warn('[voice]', e); }
  // FRIENDS-PARTY: Add Friend chip while a signed-in player is standing next to you (town and Prop Hunt). Not in #touch.
  try { const FT = await import('../friends/tap.js'); friendTap = FT.attachFriendTap({ root, cam: () => cam, remotes, me, toast }); } catch (e) { console.warn('[friends] tap', e); }
  if (lowMemHard) try { toast('Low-memory mode for this game (your phone closed the last one).', 3.2); } catch (e) { /* toast */ }
  if (!solo && !online && !localNet) try { toast("Couldn't reach other players — you're in solo mode.", 3.2); } catch (e) { /* ignore */ }
  if (mission) { try { const cm = await import('../coop/coop.js'); await cm.startCoop(api, mission); } catch (e) { console.warn('[coop] could not start the mission', e); try { toast("Couldn't start the mission — free roam instead.", 3); } catch (e2) { /* ignore */ } } }
  // Staff/status: starts after exit/toast exist so kicked or banned players leave cleanly.
  let staffOff = null;
  const applyStaffMe = async () => {
    try {
      const u = await getUser();
      const st = await myStatus();
      net.me.uid = (u && u.id) || (st && st.user_id) || null;
      net.me.role = (st && st.role) || null;
      if (st && st.banned && online) { toast('Your account is ' + (formatBan(st) || 'banned') + '.'); exit(); return; }
      if (st && st.kicked && online) { toast(st.kick_reason ? ('Kicked: ' + st.kick_reason) : 'You were kicked from the game.'); exit(); return; }
      net.hello();
      try { if (myTag) { rmTag(myTag); myTag = nameTag(net.me.name, clan, net.me.role, null, net.me.rk); scene.add(myTag); } } catch (e) { /* tag */ }
      renderChat();
    } catch (e) { /* role */ }
  };
  applyStaffMe();
  listenStaff(msg => {
    if (!msg) return;
    if (msg.t === 'chatdel' && msg.id) { const line = chatLog.find(m => m.id === msg.id); if (line) { line.deleted = true; renderChat(); } }
    if (msg.t === 'kick' && net.me.uid && msg.user === net.me.uid) {
      myStatus().then(st => { if (st && (st.kicked || st.banned)) { toast(st.banned ? ('Your account is ' + (formatBan(st) || 'banned') + '.') : (st.kick_reason ? ('Kicked: ' + st.kick_reason) : 'You were kicked from the game.')); exit(); } }).catch(() => {});
    }
  }).then(off => { staffOff = off; }).catch(() => {});
  const statusIv = setInterval(() => {
    if (!online) return;
    myStatus().then(st => {
      if (!st) return;
      net.me.role = st.role || net.me.role;
      if (st.banned || st.kicked) { toast(st.banned ? ('Your account is ' + (formatBan(st) || 'banned') + '.') : (st.kick_reason ? ('Kicked: ' + st.kick_reason) : 'You were kicked from the game.')); exit(); }
    }).catch(() => {});
  }, 12000);
  if (online) recentChat(room).then(rows => { if (!Array.isArray(rows)) return; rows.forEach(r => { if (r && r.text && !chatLog.some(m => m.id === r.id)) pushChat(r.name, r.text, !!(r.user_id && net.me.uid === r.user_id), { id: r.id, uid: r.user_id }); }); staffBadges([...new Set(rows.map(r => r && r.user_id).filter(Boolean))]).then(b => { if (!b || !b.length) return; chatLog.forEach(m => { const h = b.find(x => x.user_id === m.uid); if (h) m.role = h.role; }); renderChat(); }).catch(() => {}); }).catch(() => {});

  Object.defineProperty(api, 'VLT', { get: () => VLT, enumerable: true }); // Locked Vaults
  Object.defineProperty(api, 'PH', { get: () => PH, enumerable: true }); // Paint & Prop Hunt
  Object.defineProperty(api, 'INFECT', { get: () => INFM, enumerable: true }); // INFECTION
  Object.defineProperty(api, 'TD', { get: () => TD, enumerable: true }); // TDM: Team Deathmatch + Zombies
  Object.defineProperty(api, 'CHILL', { get: () => CHILL, enumerable: true }); // street races + fishing + cooking
  Object.defineProperty(api, 'TB', { get: () => TB, enumerable: true }); // AQG-172 base building
  Object.defineProperty(api, 'GG', { get: () => GG, enumerable: true }); // GUN GAME
  Object.defineProperty(api, 'FFA', { get: () => FFA, enumerable: true }); // Free-for-all
  window.__mpTown = api; window.__mpLobby = api; window.__mpChat = { send: sendChat, log: () => chatLog.slice() };
 try { window.__atqTexDrop = dropCpuTextures(renderer, scene); } catch (e) { window.__atqTexDrop = { n: 0, err: String(e) }; } try { aud.setMood('day'); } catch (e) { /* ignore */ } try { window.__atq && window.__atq.hideLoading && window.__atq.hideLoading(); } catch (e) { /* ignore */ } requestAnimationFrame(frame); return api;
}
