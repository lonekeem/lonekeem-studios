// Special zombie kinds: Runner, Tank, Spitter. AQG-116: + Night Runner (nrunner) and Armored Brute (brute) for Quiet Falls night hordes.
// Smooth cartoon original looks (no brand logos). Shared materials + pooled FX for phones.
import * as THREE from 'three';
import { V3, rnd, angLerp, clamp, canvasTex } from './util.js';
import { mulberry } from './looks.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const KIND = { walker: 'walker', runner: 'runner', tank: 'tank', spitter: 'spitter', nrunner: 'nrunner', brute: 'brute', mega: 'mega' }; // AQG-142: mega = timed World Boss (Mega Brute / Infected Warden)

const COL = {
  runner: { skin: '#8fa86a', shirt: '#8a241c', pants: '#241614', jacket: '#6a1c18', jsleeve: '#4a1410', shoes: '#1a0c0a', hair: '#1a100c' },
  tank: { skin: '#6a7a58', shirt: '#2a3036', pants: '#1a1c20', jacket: '#3a4048', jsleeve: '#2c3238', shoes: '#141210', hair: '#0c0a08' },
  nrunner: { skin: '#b9c6cf', shirt: '#1d2733', pants: '#10151c', jacket: '#26334a', jsleeve: '#1b2536', shoes: '#0b0d11', hair: '#0f1217' },
  brute: { skin: '#7d8668', shirt: '#3c2c24', pants: '#23211d', jacket: '#4b3b2f', jsleeve: '#35291f', shoes: '#14110e', hair: '#0c0a08' },
  mega: { skin: '#6c6878', shirt: '#1e1c24', pants: '#141318', jacket: '#26232e', jsleeve: '#1b1922', shoes: '#0b0a0d', hair: '#08070a' },
  spitter: { skin: '#c4b25a', shirt: '#4a6a28', pants: '#323e1c', jacket: '#5a7030', jsleeve: '#3e5220', shoes: '#2a2a16', hair: '#3a4a20' },
};

let _mats = null;
function mats() {
  if (_mats) return _mats;
  const armor = new THREE.MeshStandardMaterial({ color: '#9aa3ae', metalness: .88, roughness: .26, emissive: '#1c242c', emissiveIntensity: .18 });
  armor.customProgramCacheKey = () => 'zedArmor';
  const rust = new THREE.MeshStandardMaterial({ color: '#8a4a28', metalness: .55, roughness: .48, emissive: '#2a1208', emissiveIntensity: .1 });
  rust.customProgramCacheKey = () => 'zedRust';
  const belly = new THREE.MeshStandardMaterial({ color: '#6a6e48', emissive: '#1a2410', emissiveIntensity: .1, roughness: .96, metalness: 0 });
  belly.customProgramCacheKey = () => 'zedBelly';
  const glob = new THREE.MeshStandardMaterial({ color: '#8fe24a', emissive: '#5aa818', emissiveIntensity: 1.1, roughness: .35, metalness: 0, transparent: true, opacity: .92 });
  glob.customProgramCacheKey = () => 'zedGlob';
  const puddleTex = canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    gr.addColorStop(0, 'rgba(160, 230, 40, .85)');
    gr.addColorStop(.45, 'rgba(80, 160, 20, .55)');
    gr.addColorStop(1, 'rgba(40, 80, 8, 0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, true);
  const puddle = new THREE.MeshBasicMaterial({ map: puddleTex, transparent: true, depthWrite: false, opacity: .9 });
  puddle.customProgramCacheKey = () => 'zedPuddle';
  const ringTex = canvasTex(64, 64, (g, w) => {
    g.clearRect(0, 0, w, w);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(32, 32, 16, 0, 7); g.stroke();
  }, false);
  const ring = new THREE.MeshBasicMaterial({ map: ringTex, color: '#ff6a20', transparent: true, depthWrite: false, opacity: .85, side: THREE.DoubleSide });
  ring.customProgramCacheKey = () => 'zedRing';
  const flareTex = canvasTex(32, 32, (g) => {
    const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    gr.addColorStop(0, 'rgba(210,255,80,1)'); gr.addColorStop(.4, 'rgba(120,200,30,.6)'); gr.addColorStop(1, 'rgba(40,80,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  }, false);
  const flare = new THREE.SpriteMaterial({ map: flareTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  flare.customProgramCacheKey = () => 'zedFlare';
  const plate = new THREE.BoxGeometry(.26, .18, .05);
  const pauldron = new THREE.SphereGeometry(.13, 8, 6, 0, Math.PI * 2, 0, Math.PI * .7);
  const bracer = new THREE.CylinderGeometry(.055, .06, .16, 8);
  const helm = new THREE.SphereGeometry(.12, 10, 8, 0, Math.PI * 2, 0, Math.PI * .55);
  const bellyGeo = new THREE.SphereGeometry(.155, 10, 8);
  const globGeo = new THREE.SphereGeometry(.09, 10, 8);
  const puddleGeo = new THREE.PlaneGeometry(1, 1);
  const ringGeo = new THREE.PlaneGeometry(1, 1);
  const cloth = new THREE.MeshStandardMaterial({ color: '#ddd6c8', roughness: .92, metalness: 0 });
  cloth.customProgramCacheKey = () => 'zedCloth';
  const clothDirty = new THREE.MeshStandardMaterial({ color: '#c4b090', roughness: .95, metalness: 0 });
  clothDirty.customProgramCacheKey = () => 'zedClothD';
  const rag = new THREE.MeshStandardMaterial({ color: '#5a3a2a', roughness: .96, metalness: 0 });
  rag.customProgramCacheKey = () => 'zedRag';
  const ragOlive = new THREE.MeshStandardMaterial({ color: '#4a5230', roughness: .96, metalness: 0 });
  ragOlive.customProgramCacheKey = () => 'zedRagO';
  const ragGray = new THREE.MeshStandardMaterial({ color: '#4a4a48', roughness: .96, metalness: 0 });
  ragGray.customProgramCacheKey = () => 'zedRagG';
  const bandage = new THREE.CylinderGeometry(.042, .045, .08, 8);
  const wrap = new THREE.CylinderGeometry(.09, .095, .04, 10);
  const flap = new THREE.BoxGeometry(.1, .14, .02);
  const patch = new THREE.BoxGeometry(.08, .06, .015);
  // AQG-116 Armored Brute scrap kit: plain painted slabs (no letters, no logos), rust, black rubber, bolts
  const scrapOrange = new THREE.MeshStandardMaterial({ color: '#c9801f', metalness: .35, roughness: .55 }); scrapOrange.customProgramCacheKey = () => 'zedScrapO';
  const scrapBlue = new THREE.MeshStandardMaterial({ color: '#3d6e9a', metalness: .4, roughness: .5 }); scrapBlue.customProgramCacheKey = () => 'zedScrapB';
  const scrapGrey = new THREE.MeshStandardMaterial({ color: '#7d8186', metalness: .55, roughness: .5 }); scrapGrey.customProgramCacheKey = () => 'zedScrapG';
  const rubber = new THREE.MeshStandardMaterial({ color: '#17181a', metalness: 0, roughness: .95 }); rubber.customProgramCacheKey = () => 'zedRubber';
  const eyeGlow = new THREE.MeshBasicMaterial({ color: '#e6faff', toneMapped: false }); eyeGlow.customProgramCacheKey = () => 'zedEyeGlow';
  const eyeHalo = new THREE.SpriteMaterial({ map: canvasTex(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(225,248,255,.95)'); gr.addColorStop(.35, 'rgba(150,215,255,.4)'); gr.addColorStop(1, 'rgba(90,160,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }, false), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  eyeHalo.customProgramCacheKey = () => 'zedEyeHalo';
  const eyesGeo = (() => { const a = new THREE.SphereGeometry(.021, 8, 6), b = new THREE.SphereGeometry(.021, 8, 6); a.translate(-.036, 0, 0); b.translate(.036, 0, 0); return mergeGeometries([a, b]); })();
  const slab = new THREE.BoxGeometry(.3, .3, .035);
  const bucket = new THREE.CylinderGeometry(.115, .095, .19, 10, 1, false);
  const spike = new THREE.ConeGeometry(.026, .13, 6);
  const tireRing = new THREE.TorusGeometry(.085, .028, 6, 12);
  const strap = new THREE.BoxGeometry(.34, .045, .06);
  // AQG-142 World Boss kit: dark gunmetal plates with glowing seams (orange-red Mega Brute / toxic green Infected Warden). Plain shapes, no letters or logos.
  const megaArmor = new THREE.MeshStandardMaterial({ color: '#33363f', metalness: .82, roughness: .3, emissive: '#160a08', emissiveIntensity: .35 }); megaArmor.customProgramCacheKey = () => 'zedMegaArmor';
  const megaGlow = [new THREE.MeshBasicMaterial({ color: '#ff5a1e', toneMapped: false }), new THREE.MeshBasicMaterial({ color: '#7dff3a', toneMapped: false })]; megaGlow[0].customProgramCacheKey = () => 'zedMegaGlowR'; megaGlow[1].customProgramCacheKey = () => 'zedMegaGlowG';
  const halo = (a, b) => canvasTex(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, a); gr.addColorStop(.4, b); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }, false);
  const megaHalo = [new THREE.SpriteMaterial({ map: halo('rgba(255,210,150,1)', 'rgba(255,80,20,.55)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }), new THREE.SpriteMaterial({ map: halo('rgba(220,255,170,1)', 'rgba(110,255,40,.55)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })];
  megaHalo[0].customProgramCacheKey = () => 'zedMegaHaloR'; megaHalo[1].customProgramCacheKey = () => 'zedMegaHaloG';
  const megaCore = new THREE.SphereGeometry(.05, 12, 10);
  const megaHorn = new THREE.ConeGeometry(.035, .2, 8);
  _mats = { megaArmor, megaGlow, megaHalo, megaCore, megaHorn, scrapOrange, scrapBlue, scrapGrey, rubber, eyeGlow, eyeHalo, eyesGeo, slab, bucket, spike, tireRing, strap, armor, rust, belly, glob, puddle, ring, flare, plate, pauldron, bracer, helm, bellyGeo, globGeo, puddleGeo, ringGeo, cloth, clothDirty, rag, ragOlive, ragGray, bandage, wrap, flap, patch };
  /* AQG-149: EVERY kit geometry / material / texture is shared by all zombies. They are flagged so disposeChar / disposeTree never free them when one body is removed
     (that used to blank the eye-halo / flare / puddle textures for good: 'texSubImage2D' errors) and the body sink never fades them (it made every armoured zombie's plates transparent). */
  for (const v of Object.values(_mats)) for (const o of (Array.isArray(v) ? v : [v])) { if (!o) continue; if (o.isBufferGeometry) o.userData.shared = 1; else if (o.isMaterial) { o.userData.shared = 1; o.userData.kit = 1; for (const k in o) { const t = o[k]; if (t && t.isTexture) t.userData.shared = 1; } } }
  return _mats;
}

export function resolveKind(o = {}, stepData = {}) {
  if (o.raider) return 'walker';
  if (o.kind) return o.kind;
  if (o.tank) return 'tank';
  if (o.spitter) return 'spitter';
  if (o.boss) return o.runner ? 'runner' : 'walker';
  if (o.runner === true) return 'runner';
  if (o.runner === false) return 'walker';
  if (Math.random() < (stepData.runners || 0.15)) return 'runner';
  return 'walker';
}

// Survival mix: runners scale with wave, spitters from wave 3, tanks from wave 6. Raiders stay a separate roll in the caller.
export function mixSurvivalKind(wave, r = Math.random()) {
  const tankP = wave < 6 ? 0 : Math.min(.15, .05 + (wave - 6) * .02);
  const spitP = wave < 3 ? 0 : Math.min(.18, .07 + (wave - 3) * .025);
  const runP = Math.min(.55, .10 + wave * .05);
  if (r < tankP) return 'tank';
  if (r < tankP + spitP) return 'spitter';
  if (r < tankP + spitP + runP) return 'runner';
  return 'walker';
}

export function mixTownKind(r = Math.random()) {
  if (r < .05) return 'tank';
  if (r < .13) return 'spitter';
  if (r < .28) return 'runner';
  return 'walker';
}

const BUILDS = {
  skinny: { build: .76, height: 1.05 },
  average: { build: 1.0, height: 1.0 },
  heavy: { build: 1.32, height: .97 },
  tall: { build: .88, height: 1.16 },
  short: { build: 1.12, height: .86 },
};
const KIND_BUILDS = {
  walker: ['skinny', 'average', 'heavy', 'tall', 'short'],
  runner: ['skinny', 'tall', 'average'],
  tank: ['heavy', 'tall', 'average'],
  nrunner: ['skinny', 'tall'],
  brute: ['heavy'],
  mega: ['heavy'],
  spitter: ['heavy', 'short', 'average'],
};
const KIND_OUTFITS = {
  walker: ['classic', 'hoodie', 'flannel', 'denim', 'track', 'scrubs', 'work', 'cardigan', 'blouse', 'button', 'chef', 'street', 'bomber', 'parka', 'overalls', 'pinkhood', 'survivor', 'smock', 'camo', 'trench', 'hazmat', 'hunter', 'poncho', 'puffer', 'night', 'sheriff', 'fire'],
  runner: ['track', 'street', 'hoodie', 'classic', 'denim', 'bomber', 'night', 'survivor', 'flannel', 'varsity'],
  tank: ['work', 'overalls', 'camo', 'hunter', 'fire', 'hazmat', 'survivor', 'trench', 'tactical'],
  nrunner: ['night', 'track', 'street', 'bomber', 'classic'],
  brute: ['work', 'overalls', 'tactical', 'survivor'],
  mega: ['tactical', 'work'],
  spitter: ['scrubs', 'smock', 'chef', 'hazmat', 'cardigan', 'blouse', 'button', 'overalls', 'classic'],
};
const DECAY = [
  ['#7f9f70', .72], ['#6a8a62', .64], ['#9aaa70', .7], ['#c4b25a', .52],
  ['#8a9a88', .8], ['#6a5a68', .48], ['#5a6a50', .76], ['#b8a878', .58],
  ['#4a5a48', .82], ['#8a7a58', .66], ['#7a8a9a', .55], ['#9a7a6a', .5],
];

export function applyKindLook(look, kind) {
  if (!look) return look;
  kind = kind || 'walker';
  look.kind = kind;
  const r = mulberry(((look.seed || 1) * 104729) + (kind.length * 97) + 19);
  const pick = (a) => a[Math.floor(r() * a.length) % a.length];
  const bd = BUILDS[pick(KIND_BUILDS[kind] || KIND_BUILDS.walker)];
  // jitter so two "heavy" tanks still differ
  look.build = bd.build * (0.94 + r() * .12);
  look.height = bd.height * (0.96 + r() * .08);
  look.outfit = pick(KIND_OUTFITS[kind] || KIND_OUTFITS.walker);
  const d = pick(DECAY);
  look.decayTint = d[0];
  look.decayMix = Math.max(.35, Math.min(.9, d[1] + (r() - .5) * .12));
  if (r() < .55) look.tint = [r(), r(), r()];
  look.grime = 0.65 + r() * 0.4;
  if (look.blood > .35) look.blood = .18 + r() * .2; // keep marks light / non-gory
  look.zedExtras = {
    bandageL: r() < .48, bandageR: r() < .32, headWrap: r() < .3,
    jawCloth: r() < .2, flap: r() < .42, ragArm: r() < .36, shin: r() < .28, knee: r() < .22,
  };
  // Procedural mannequin (no avatar skin) so rolled outfits, hair, skin and builds actually show.
  // Avatar skins hide dressChar parts, which made every rigged walker look the same and left extras floating.
  const HAT = { hunter:1, fire:1, street:1, parka:1, sheriff:1, tactical:1, hazmat:1, hoodie:1, pinkhood:1, night:1, poncho:1, varsity:1 };
  if (HAT[look.outfit] || kind === 'tank' || kind === 'brute' || kind === 'mega') look.zedExtras.headWrap = false;
  if (kind === 'nrunner') { // AQG-116 Night Runner: lean, tall, pale grey-blue skin, dark clothes, glowing pale eyes (dressKind)
    look.headK = 1.1 + r() * .1; look.rig = null; look.build = .72 + r() * .06; look.height = 1.08 + r() * .05;
    look.decayTint = '#b4c4cf'; look.decayMix = .86; look.grime = .5 + r() * .25; delete look.tint;
  } else if (kind === 'brute') { // AQG-116 Armored Brute: very wide, very tall, big-zombie rig, scrap plates added in dressKind
    look.build = 1.5 + r() * .08; look.height = .98 + r() * .04; look.headK = 1.0 + r() * .06; look.rig = 'zombie_big';
    look.decayTint = '#7d8a66'; look.decayMix = .62; look.zedExtras.helm = false; look.zedExtras.pauldronL = false; look.zedExtras.pauldronR = false; look.zedExtras.flap = false; look.zedExtras.ragArm = false;
  } else if (kind === 'mega') { // AQG-142 World Boss: the widest, tallest body in the game, big-zombie rig, gunmetal plates + glowing seams in dressKind
    look.build = 1.66 + r() * .06; look.height = 1.0; look.headK = 1.02; look.rig = 'zombie_big'; look.grime = .7;
    look.decayTint = '#6c6878'; look.decayMix = .6; delete look.tint; for (const k of Object.keys(look.zedExtras)) look.zedExtras[k] = false;
  } else if (kind === 'runner') {
    look.headK = 1.16 + r() * .12;
    look.rig = null;
  } else if (kind === 'tank') {
    look.build = Math.max(look.build, 1.22);
    look.headK = 1.12 + r() * .1;
    look.rig = 'zombie_big';
    look.zedExtras.helm = r() < .7;
    look.zedExtras.pauldronL = r() < .85;
    look.zedExtras.pauldronR = r() < .85;
  } else if (kind === 'spitter') {
    look.headK = 1.22 + r() * .12;
    look.rig = null;
    look.bellyS = 0.95 + r() * .28;
  } else {
    look.headK = look.headK || (1.22 + r() * .16);
    look.rig = null;
  }
  return look;
}

export const BRUTE = { hp: 800, hpPerExtra: 300, maxExtra: 3, bodyMul: .55, hit: 24, scale: 1.95 };
export const NRUNNER = { hp: 44, hit: 13 };
/** AQG-142 World Boss (Mega Brute / Infected Warden): hp 2000 solo, +1200 per extra player (up to +5). Body shots do 45%, headshots / fire / explosions full. Heavy jab + ground slam. */
export const MEGA = { hp: 2000, hpPerExtra: 1200, maxExtra: 5, bodyMul: .45, hit: 30, slam: 26, slamR: 5.2, slamCd: 6.5, scale: 2.75, reach: 2.75, names: ['Mega Brute', 'Infected Warden'] };
/** World Boss look variant from its synced look seed: 0 = Mega Brute (orange-red glow), 1 = Infected Warden (toxic green glow). */
export const megaVariant = (lseed) => ((lseed | 0) >>> 0) % 2;
export function kindStats(kind, o = {}, wave = 0, look = null) {
  const h = (look && look.height) || 1;
  if (kind === 'nrunner') {
    const hp = o.hp || NRUNNER.hp;
    return { kind, hp, maxHp: hp, speed: o.speed || rnd(5.5, 6.1), scale: o.scale || rnd(1.0, 1.05) * h, runner: true, tank: false, spitter: false, armor: null };
  }
  if (kind === 'mega') {
    const hp = o.hp || MEGA.hp; const maxHp = o.maxHp || hp;
    return { kind, hp, maxHp, speed: o.speed || rnd(1.75, 1.95), scale: o.scale || MEGA.scale, runner: false, tank: true, spitter: false, brute: true, mega: true,
      armor: (hit) => (hit && (hit.head || hit.flame || hit.boom)) ? 1 : MEGA.bodyMul };
  }
  if (kind === 'brute') {
    const hp = o.hp || BRUTE.hp; const maxHp = o.maxHp || hp;
    return { kind, hp, maxHp, speed: o.speed || rnd(1.35, 1.55), scale: o.scale || BRUTE.scale * (0.8 + h * .2), runner: false, tank: true, spitter: false, brute: true,
      armor: (hit) => (hit && (hit.head || hit.flame || hit.boom)) ? 1 : BRUTE.bodyMul };
  }
  if (kind === 'runner') {
    const hp = o.hp || (48 + wave * 5);
    return { kind, hp, maxHp: hp, speed: o.speed || rnd(4.2, 5.0), scale: o.scale || rnd(.94, 1.02) * h, runner: true, tank: false, spitter: false, armor: null };
  }
  if (kind === 'tank') {
    const hp = o.hp || (260 + wave * 18);
    return { kind, hp, maxHp: hp, speed: o.speed || rnd(.85, 1.15), scale: o.scale || rnd(1.42, 1.58) * (0.7 + h * .3), runner: false, tank: true, spitter: false,
      armor: (hit) => (hit && (hit.head || hit.flame || hit.boom)) ? 1 : .38 };
  }
  if (kind === 'spitter') {
    const hp = o.hp || (78 + wave * 7);
    return { kind, hp, maxHp: hp, speed: o.speed || rnd(1.05, 1.35), scale: o.scale || rnd(.98, 1.08) * h, runner: false, tank: false, spitter: true, armor: null };
  }
  const hp = o.hp || (70 + wave * 8);
  return { kind: 'walker', hp, maxHp: hp, speed: o.speed || rnd(1.1, 1.6), scale: o.scale || rnd(.9, 1.1) * h, runner: false, tank: false, spitter: false, armor: null };
}

function paint(z, kind, look) {
  const u = z.mat && z.mat.userData && z.mat.userData.u; if (!u) return;
  if (u.uGrime && look && look.grime != null) u.uGrime.value = look.grime;
  const c = COL[kind]; if (!c) return; // walkers keep their rolled outfit / decay skin
  const k = kind === 'runner' ? .26 : kind === 'tank' ? .3 : .28;
  const mix = (uni, hex) => { if (uni && uni.value && uni.value.lerp) uni.value.lerp(new THREE.Color(hex), k); };
  mix(u.uShirt, c.shirt); mix(u.uPants, c.pants); mix(u.uJacket, c.jacket); mix(u.uJSleeve, c.jsleeve);
}

// Parent a part to the visible body. Avatar skins retarget onto a different skeleton, so
// mannequin-parented meshes float; when _pairs exist, wrap into the matching skin bone.
function attachPart(z, bone, mesh) {
  const pairs = z._pairs;
  if (pairs && z.skin) {
    const key = String(bone).replace(/[.]/g, '');
    const P = pairs.find(p => p.sb && String(p.sb.name).replace(/[.]/g, '') === key);
    if (P && P.tb) {
      const wrap = new THREE.Group();
      wrap.quaternion.copy(P.tRest).invert().multiply(P.sInv.clone().invert());
      const ms = (z.model && z.model.scale.x) || 1;
      const sks = (z.skinRoot && z.skinRoot.scale.x) || 1;
      wrap.scale.setScalar(ms / Math.max(1e-6, sks * 0.01));
      wrap.add(mesh);
      P.tb.add(wrap);
      return mesh;
    }
  }
  z.attach(bone, mesh);
  return mesh;
}

function addPlate(z, bone, geo, mat, pos, rot, scl) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = false;
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scl) m.scale.set(scl[0], scl[1], scl[2]);
  attachPart(z, bone, m); (z._kindMesh = z._kindMesh || []).push(m); return m;
}

function dressVariety(z, look) {
  const x = (look && look.zedExtras) || {}; const M = mats();
  const rag = x.flap && (look.seed || 0) % 3 === 0 ? M.ragOlive : (look.seed || 0) % 3 === 1 ? M.ragGray : M.rag;
  const cloth = (look.seed || 0) % 2 ? M.clothDirty : M.cloth;
  if (x.bandageL) addPlate(z, 'DEF-forearm.L', M.bandage, cloth, [0, .04, 0], [0, 0, 0], [1, 1, 1]);
  if (x.bandageR) addPlate(z, 'DEF-forearm.R', M.bandage, cloth, [0, .04, 0], [0, 0, 0], [1, 1, 1]);
  if (x.headWrap) addPlate(z, 'DEF-head', M.wrap, cloth, [0, .03, .01], [0.15, 0, 0], [1.08, 1, 1.08]);
  if (x.jawCloth) addPlate(z, 'DEF-head', M.patch, cloth, [0, -.02, .1], [0.6, 0, 0], [1.2, .7, 1]);
  if (x.flap) addPlate(z, 'DEF-spine003', M.flap, rag, [0.06, -.04, .1], [0.3, 0.2, 0.15], [1, 1, 1]);
  if (x.ragArm) addPlate(z, 'DEF-upper_arm.L', M.flap, rag, [0, .05, .04], [0.4, 0, 0.3], [.9, 1.1, 1]);
  if (x.shin) addPlate(z, 'DEF-shin.L', M.bandage, cloth, [0, .04, 0], [0, 0, 0], [1.15, 1, 1.15]);
  if (x.knee) addPlate(z, 'DEF-thigh.R', M.patch, rag, [0, .02, .06], [0.2, 0, 0], [1.1, 1, 1]);
}

export function dressKind(z, kind) {
  z.kind = kind;
  z.runner = kind === 'runner' || kind === 'nrunner'; z.tank = kind === 'tank' || kind === 'brute' || kind === 'mega'; z.spitter = kind === 'spitter';
  if (kind === 'nrunner') z.nrunner = true; if (kind === 'brute' || kind === 'mega') z.brute = true; if (kind === 'mega') z.mega = true;
  const look = z.look || {};
  paint(z, kind, look);
  const M = mats();
  const x = look.zedExtras || {};
  if (kind === 'tank') {
    addPlate(z, 'DEF-spine003', M.plate, M.armor, [0, .04, .2], [0.2, 0, 0], [1.7, 1.85, 1.55]);
    addPlate(z, 'DEF-spine002', M.plate, x.helm === false ? M.rust : M.armor, [0, .02, .18], [0.08, 0, 0], [1.45, 1.2, 1.4]);
    if (x.pauldronL !== false) addPlate(z, 'DEF-upper_arm.L', M.pauldron, M.armor, [0.02, .12, .04], [0, 0, .5], [1.55, 1.45, 1.5]);
    if (x.pauldronR !== false) addPlate(z, 'DEF-upper_arm.R', M.pauldron, M.armor, [-0.02, .12, .04], [0, 0, -.5], [1.55, 1.45, 1.5]);
    addPlate(z, 'DEF-forearm.L', M.bracer, M.rust, [0, .05, 0], [0, 0, 0], [1.35, 1.15, 1.35]);
    addPlate(z, 'DEF-forearm.R', M.bracer, M.rust, [0, .05, 0], [0, 0, 0], [1.35, 1.15, 1.35]);
    if (x.helm !== false) addPlate(z, 'DEF-head', M.helm, M.armor, [0, .12, .02], [0.2, 0, 0], [1.45, .95, 1.4]);
  } else if (kind === 'nrunner') {
    // glowing pale eyes: ONE merged mesh (2 spheres) + ONE additive halo sprite, shared materials -> 2 extra draw calls per Night Runner
    const eyes = new THREE.Mesh(M.eyesGeo, M.eyeGlow); eyes.castShadow = false; eyes.position.set(0, .045, .088); attachPart(z, 'DEF-head', eyes); (z._kindMesh = z._kindMesh || []).push(eyes);
    const halo = new THREE.Sprite(M.eyeHalo); halo.scale.set(.2, .1, .1); halo.position.set(0, .045, .1); attachPart(z, 'DEF-head', halo); (z._kindMesh = z._kindMesh || []).push(halo); z._eyeHalo = halo;
  } else if (kind === 'brute') {
    // makeshift scrap armour, all shared geometry / materials. Chest: painted orange road-slab on a strap; left shoulder: rust dome with spikes; right: blue car-door panel;
    // back: grey sheet; head: dented bucket with a dark eye slit; wrists: tyre rings. Plain colours only, no lettering or logos.
    addPlate(z, 'DEF-spine003', M.slab, M.scrapOrange, [0, .04, .21], [0.22, 0, 0.06], [1.5, 1.35, 1]);
    addPlate(z, 'DEF-spine003', M.strap, M.rubber, [0, -.06, .24], [0.2, 0, -.18], [1.35, 1.2, 1]);
    addPlate(z, 'DEF-spine002', M.slab, M.scrapGrey, [0, .02, -.2], [-0.15, 0, 0], [1.5, 1.25, 1]);
    addPlate(z, 'DEF-spine.001', M.strap, M.rubber, [0, .02, .17], [0.35, 0, .1], [1.55, 1.1, 1]);
    addPlate(z, 'DEF-upper_arm.L', M.pauldron, M.rust, [0.02, .13, .04], [0, 0, .5], [1.9, 1.7, 1.8]);
    addPlate(z, 'DEF-upper_arm.L', M.spike, M.scrapGrey, [0.03, .2, .06], [0, 0, .5], [1, 1, 1]);
    addPlate(z, 'DEF-upper_arm.L', M.spike, M.scrapGrey, [0.0, .19, -.02], [-.35, 0, .45], [1, 1, 1]);
    addPlate(z, 'DEF-upper_arm.R', M.slab, M.scrapBlue, [-0.04, .14, .03], [0.1, 0, -.55], [.95, .75, 1]);
    addPlate(z, 'DEF-upper_arm.R', M.spike, M.scrapGrey, [-0.04, .22, .05], [0, 0, -.5], [1, 1, 1]);
    addPlate(z, 'DEF-forearm.L', M.tireRing, M.rubber, [0, .06, 0], [Math.PI / 2, 0, 0], [1.25, 1.25, 1.3]);
    addPlate(z, 'DEF-forearm.R', M.tireRing, M.rubber, [0, .06, 0], [Math.PI / 2, 0, 0], [1.25, 1.25, 1.3]);
    addPlate(z, 'DEF-head', M.bucket, M.scrapGrey, [0, .13, .0], [0.1, 0, 0], [1.25, 1.0, 1.25]);
    addPlate(z, 'DEF-head', M.strap, M.rubber, [0, .06, .14], [0, 0, 0], [.55, .35, .6]);
  } else if (kind === 'mega') {
    // AQG-142 World Boss: gunmetal chest / back / shoulder / arm / shin plates, horned helm, glowing eye slit, chest core and seams.
    // ~20 small meshes on shared geometry + materials, only one boss is ever alive.
    const v = megaVariant(z.lseed); z.megaV = v; const A = M.megaArmor, G = M.megaGlow[v];
    addPlate(z, 'DEF-spine003', M.slab, A, [0, .04, .215], [0.22, 0, 0], [1.75, 1.5, 1.25]);
    addPlate(z, 'DEF-spine003', M.strap, G, [0, -.07, .245], [0.2, 0, 0], [1.1, .28, .5]);
    addPlate(z, 'DEF-spine003', M.megaCore, G, [0, .07, .25], [0, 0, 0], [1, 1, .6]);
    const core = new THREE.Sprite(M.megaHalo[v]); core.scale.set(.32, .32, .32); core.position.set(0, .07, .27); attachPart(z, 'DEF-spine003', core); (z._kindMesh = z._kindMesh || []).push(core); z._megaCore = core;
    addPlate(z, 'DEF-spine002', M.slab, A, [0, .02, -.21], [-0.15, 0, 0], [1.7, 1.4, 1.2]);
    for (const [k, y] of [[0, .14], [1, .03], [2, -.08]]) addPlate(z, 'DEF-spine002', M.megaHorn, k === 1 ? G : A, [0, y, -.25], [-1.2, 0, 0], [1.3, 1.1, 1.3]);
    for (const s of [1, -1]) {
      const arm = s > 0 ? 'DEF-upper_arm.L' : 'DEF-upper_arm.R', fore = s > 0 ? 'DEF-forearm.L' : 'DEF-forearm.R', shin = s > 0 ? 'DEF-shin.L' : 'DEF-shin.R';
      addPlate(z, arm, M.pauldron, A, [s * .02, .13, .04], [0, 0, s * .5], [2.15, 1.9, 2.0]);
      addPlate(z, arm, M.strap, G, [s * .02, .1, .13], [0, 0, s * .5], [.55, .3, .3]);
      addPlate(z, arm, M.megaHorn, A, [s * .05, .24, .04], [0, 0, s * .55], [1.2, 1.2, 1.2]);
      addPlate(z, arm, M.megaHorn, A, [s * .01, .23, -.05], [-.4, 0, s * .45], [1, 1, 1]);
      addPlate(z, fore, M.bracer, A, [0, .05, 0], [0, 0, 0], [1.7, 1.25, 1.7]);
      addPlate(z, fore, M.tireRing, G, [0, .11, 0], [Math.PI / 2, 0, 0], [1.25, 1.25, .45]);
      addPlate(z, shin, M.bracer, A, [0, .06, .02], [0, 0, 0], [1.75, 1.5, 1.75]);
    }
    addPlate(z, 'DEF-head', M.helm, A, [0, .11, .01], [0.15, 0, 0], [1.6, 1.15, 1.6]);
    addPlate(z, 'DEF-head', M.megaHorn, A, [.13, .2, .0], [0, 0, -.85], [1.1, 1.5, 1.1]);
    addPlate(z, 'DEF-head', M.megaHorn, A, [-.13, .2, .0], [0, 0, .85], [1.1, 1.5, 1.1]);
    addPlate(z, 'DEF-head', M.strap, G, [0, .055, .125], [0, 0, 0], [.5, .38, .5]);
    const eye = new THREE.Sprite(M.megaHalo[v]); eye.scale.set(.3, .13, .13); eye.position.set(0, .055, .15); attachPart(z, 'DEF-head', eye); (z._kindMesh = z._kindMesh || []).push(eye);
  } else if (kind === 'spitter') {
    const bs = look.bellyS || 1;
    const belly = addPlate(z, 'DEF-spine.001', M.bellyGeo, M.belly, [0, .05, .05], [0.42, 0, 0], [1.45 * bs, .36 * bs, .62 * bs]);
    addPlate(z, 'DEF-spine.001', M.bellyGeo, M.belly, [0, -.02, .07], [0.55, 0, 0], [1.15 * bs, .28 * bs, .5 * bs]);
    z._belly = belly;
    const spr = new THREE.Sprite(M.flare.clone()); spr.scale.set(.22, .22, .22); spr.position.set(0, .04, .14); spr.visible = true;
    attachPart(z, 'DEF-head', spr); z._mouthGlow = spr; (z._kindMesh = z._kindMesh || []).push(spr);
  }
  dressVariety(z, look);
}

export function fxOf(scene) {
  if (!scene) return null;
  if (scene.userData._zedFx) return scene.userData._zedFx;
  const M = mats();
  const globs = [], puddles = [], rings = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(M.globGeo, M.glob); m.visible = false; scene.add(m);
    globs.push({ m, v: V3(), life: 0, from: null });
  }
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(M.puddleGeo, M.puddle.clone()); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3; scene.add(m);
    puddles.push({ m, life: 0, max: 2.6, r: 1.15 });
  }
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(M.ringGeo, M.ring.clone()); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4; scene.add(m);
    rings.push({ m, life: 0, z: null });
  }
  const fx = { globs, puddles, rings, gi: 0, pi: 0, ri: 0 };
  scene.userData._zedFx = fx;
  return fx;
}

function showRing(fx, z, color, y = .05) {
  if (!fx) return null;
  const r = fx.rings[fx.ri = (fx.ri + 1) % fx.rings.length];
  r.m.visible = true; r.m.material.color.set(color); r.life = 1; r.z = z;
  const p = z.root.position; r.m.position.set(p.x, y, p.z); r.m.scale.setScalar(1.2);
  z._ring = r; return r;
}

function hideRing(z) { const r = z._ring; if (r) { r.m.visible = false; r.life = 0; r.z = null; z._ring = null; } }

/** AQG-156: Spitter pacing. wind = telegraph (green ring + head tilt) before each spit; cdLo..cdHi = cooldown set right after a spit, so
 *  consecutive spits land about wind + cd = 4.65-5.45 s apart (was .7 + 2.8-3.8 = 3.5-4.5 s). firstLo..firstHi = minimum wait after a Spitter
 *  spawns / first spots you before it may start its first wind-up (spawn cd was a random 0-1 s, so it could spit ~0.7 s after seeing you).
 *  reArm = wait after a held spit (target hid behind a wall mid wind-up; was .5 s) or after a close-range claw (claw cd is 1.3-1.8 s, which
 *  used to let the next spit come ~2-2.5 s later). speed / flight = acid glob horizontal speed and flight-time clamp (was 14 m/s, .45-.85 s). */
export const SPIT = { wind: .85, cdLo: 3.8, cdHi: 4.6, firstLo: 1.6, firstHi: 2.4, reArm: 1.6, speed: 10.5, flightLo: .6, flightHi: 1.15 };

export function spitAcid(scene, z, target, audio) {
  const fx = fxOf(scene); if (!fx) return;
  const g = fx.globs[fx.gi = (fx.gi + 1) % fx.globs.length];
  const origin = V3(); try { z.worldOf('DEF-head', origin); origin.y += .05; } catch (e) { origin.copy(z.root.position); origin.y += 1.5 * (z.scale || 1); }
  g.m.position.copy(origin); g.m.visible = true; g.life = 1.1; g.from = z;
  const tx = target.x - origin.x, tz = target.z - origin.z, dist = Math.hypot(tx, tz) || 1;
  const t = clamp(dist / SPIT.speed, SPIT.flightLo, SPIT.flightHi); /* AQG-156: slower, dodgeable acid (~10.5 m/s, was ~14 m/s) */
  g.v.set(tx / t, ((target.y || 1.1) - origin.y) / t + 4.8, tz / t);
  if (audio && audio.acidSpit) audio.at ? audio.at(origin).acidSpit(.8) : audio.acidSpit(.8);
  else if (audio && audio.play) audio.play('acid_spit', { vol: .8, jit: .08 });
}

function dropPuddle(fx, x, z, audio) {
  const p = fx.puddles[fx.pi = (fx.pi + 1) % fx.puddles.length];
  p.m.position.set(x, .04, z); p.m.visible = true; p.life = p.max; p.m.scale.setScalar(1.3);
  p.m.rotation.z = Math.random() * 6;
  if (audio && audio.acidSizzle) audio.at ? audio.at(p.m.position).acidSizzle(.45) : audio.acidSizzle(.45);
}

/** AQG-141 wall / stealth counters (tools/wall_los_proof.mjs reads them through window.__atqLos) */
export const LOS_STATS = { wallSplat: 0, spitHeld: 0, spitSeek: 0, meleeBlocked: 0, puddleBlocked: 0, globHits: 0 };
if (typeof window !== 'undefined') window.__atqLos = Object.assign(window.__atqLos || {}, { fx: LOS_STATS });

/** block(x0, z0, x1, z1) -> first wall t (0..1) or -1. AQG-141: every acid glob is swept in <= .2 m substeps against solid walls / closed doors /
 *  buildings / fences and splats on the OUTSIDE face of the first one it meets (it never reaches a room behind a wall); the puddle it leaves only
 *  burns someone with a clear line to it, so a puddle against a house wall cannot hurt the player standing inside. */
export function tickKindFx(scene, dt, playerPos, onHurt, audio, driving, block, carHit) {
  const fx = scene && scene.userData && scene.userData._zedFx; if (!fx) return;
  for (const g of fx.globs) {
    if (!g.m.visible) continue;
    g.life -= dt;
    g.m.rotation.x += dt * 8; g.m.rotation.z += dt * 6;
    const p = g.m.position;
    const sp = Math.hypot(g.v.x, g.v.y, g.v.z), steps = Math.max(1, Math.min(24, Math.ceil(sp * dt / .2))), h = dt / steps;
    let hit = false, wx = 0, wz = 0;
    for (let k = 0; k < steps && !hit; k++) {
      const ox = p.x, oz = p.z; g.v.y -= 18 * h; p.addScaledVector(g.v, h);
      if (block && p.y < 4.6) { const t = block(ox, oz, p.x, p.z); if (t >= 0) { const hx = p.x - ox, hz = p.z - oz, hl = Math.hypot(hx, hz) || 1; wx = hx / hl; wz = hz / hl; p.x = ox + (p.x - ox) * t - wx * .1; p.z = oz + (p.z - oz) * t - wz * .1; hit = 'wall'; break; } }
      if (p.y <= .08) { hit = true; break; }
      if (carHit && p.y < 2.3 && carHit.test(p.x, p.z)) { hit = 'car'; break; } /* AQG-153 (town only): acid that lands on the car you sit in */
      if (playerPos && !driving) {
        const dx = p.x - playerPos.x, dy = p.y - (playerPos.y + 1.1), dz = p.z - playerPos.z;
        if (dx * dx + dy * dy + dz * dz < .55) { hit = 'player'; break; }
      }
    }
    if (hit || g.life <= 0) {
      g.m.visible = false;
      if (g.life > -1) {
        if (audio && audio.acidSplat) audio.at ? audio.at(p).acidSplat(.7) : audio.acidSplat(.7);
        if (hit === 'wall') { LOS_STATS.wallSplat++; LOS_STATS.lastSplat = { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) }; dropPuddle(fx, p.x - wx * .3, p.z - wz * .3, audio); }
        else dropPuddle(fx, p.x, p.z, audio);
      }
      if (hit === 'player' && onHurt) { LOS_STATS.globHits++; onHurt(10, p); }
      if (hit === 'car' && carHit) { LOS_STATS.carHits = (LOS_STATS.carHits || 0) + 1; carHit.hit(p); }
    }
  }
  for (const p of fx.puddles) {
    if (!p.m.visible) continue;
    p.life -= dt;
    const k = clamp(p.life / p.max, 0, 1);
    p.m.material.opacity = .25 + k * .65;
    p.m.scale.setScalar(1.1 + (1 - k) * .5);
    if (p.life <= 0) { p.m.visible = false; continue; }
    if (playerPos && !driving && onHurt) {
      const dx = p.m.position.x - playerPos.x, dz = p.m.position.z - playerPos.z;
      if (dx * dx + dz * dz < p.r * p.r && block && block(p.m.position.x, p.m.position.z, playerPos.x, playerPos.z) >= 0) { LOS_STATS.puddleBlocked++; continue; }
      if (dx * dx + dz * dz < p.r * p.r) {
        p._tick = (p._tick || 0) - dt;
        if (p._tick <= 0) { p._tick = .35; onHurt(7, p.m.position); }
      }
    }
  }
  for (const r of fx.rings) {
    if (!r.m.visible) continue;
    r.life -= dt;
    if (r.z && r.z.root) r.m.position.set(r.z.root.position.x, .05, r.z.root.position.z);
    const pulse = 1.1 + Math.sin((r.life * 14)) * .15 + (1 - clamp(r.life, 0, 1)) * 1.4;
    r.m.scale.setScalar(pulse);
    r.m.material.opacity = clamp(r.life, 0, 1) * .85;
    if (r.life <= 0) { r.m.visible = false; r.z = null; }
  }
}

export function tickSpecialZed(z, dt, ctx) {
  if (!z || z.dead || z.raider || z.boss) return false;
  if (z.kind !== 'tank' && z.kind !== 'spitter') return false;
  const { d: d0, toP, zp, driving: driving0, moveCollide, hurtPlayer, knock, toast, shake, audio, scene } = ctx;
  /* AQG-153 (town only): a Tank / Spitter next to the car you sit in claws the hull (ctx.carD = distance to the hull, ctx.hurtCar = car damage). Story never passes them. */
  const carMode = !!(driving0 && ctx.hurtCar && ctx.carD != null);
  const driving = carMode ? false : driving0, d = (carMode && ctx.carD < 4) ? ctx.carD : d0;
  const hurtP = carMode ? () => ctx.hurtCar(z.tank ? rnd(12, 15) : rnd(5, 7)) : hurtPlayer, knockP = carMode ? null : knock;
  const fx = fxOf(scene);
  /* AQG-141: clear line to the target? (no wall / closed door / building in between). Without it a spitter never spits and a tank never charges
     or swings; they walk the nav path (ctx.seek) to a doorway instead. */
  const see = ctx.los ? ctx.los(zp.x, zp.z, ctx.pp.x, ctx.pp.z) : true;
  const seek = (k = 1) => { if (ctx.seek && ctx.seek(dt, z.speed * k)) return; const n = toP.lengthSq() > 1e-6 ? toP.clone().normalize() : V3(0, 0, 1); moveCollide(n.x * z.speed * k * dt, n.z * z.speed * k * dt, .4); };
  if (z.glowPulse) z.glowPulse(dt);
  if (z._mouthGlow) {
    const wind = z.mode === 'wind' && z.spitter;
    const s = wind ? .28 + Math.sin((z.mt || 0) * 22) * .1 : .16;
    z._mouthGlow.scale.setScalar(s);
    z._mouthGlow.material.opacity = wind ? .95 : .45;
  }

  const face = () => {
    const n = toP.lengthSq() > 1e-6 ? toP : V3(0, 0, 1);
    z.root.rotation.y = angLerp(z.root.rotation.y, Math.atan2(n.x, n.z), Math.min(1, dt * 7));
  };

  if (z.tank) {
    if (z.cd > 0 && z.mode !== 'charge' && z.mode !== 'wind') z.cd -= dt;
    if (z.mode === 'wind') {
      z.mt -= dt; face(); z.play('Idle_Loop');
      if (z.mt <= 0) {
        z.mode = 'charge'; z.mt = 1.15; z.hitP = false;
        z.play('Sprint_Loop', { force: true, speed: 1.15 });
        if (audio && audio.tankCharge) audio.tankCharge(z, .85);
        else if (audio && audio.roar) audio.roar(z);
        if (d < 11 && toast) toast('TANK CHARGE — ROLL!', .7);
      }
      return true;
    }
    if (z.mode === 'charge') {
      z.mt -= dt;
      z._stompT = (z._stompT || 0) - dt;
      if (z._stompT <= 0) { z._stompT = .32; if (audio && audio.tankStomp) audio.tankStomp(.7); }
      const f = V3(Math.sin(z.root.rotation.y), 0, Math.cos(z.root.rotation.y));
      const hit = moveCollide(f.x * 7.4 * dt, f.z * 7.4 * dt, .5);
      if (hit) {
        z.mode = null; z.stun = 1.0; z.cd = 3.4; z.mt = 0; hideRing(z);
        if (shake) shake(.45); if (audio && audio.crash) audio.crash();
        z.play('Hit_Chest', { once: true, force: true, cb: () => { z.curName = ''; } });
        return true;
      }
      if (d < 1.75 && !z.hitP && !driving && see) {
        z.hitP = true;
        if (hurtP) hurtP(22, zp);
        if (knockP) knockP(zp, 1.9);
        if (shake) shake(.35);
        if (audio && audio.thud) audio.thud();
      }
      if (z.mt <= 0) { z.mode = null; z.cd = 4.2; hideRing(z); z.play('Walk_Loop', { speed: .5 }); }
      else z.play('Sprint_Loop', { speed: 1.15 });
      return true;
    }
    // walk / melee / wind-up
    if (d < 1.2 && !driving && see) {
      face();
      if (z.cd <= 0) { z.cd = rnd(1.6, 2.1); z.play('Punch_Jab', { once: true, force: true, speed: .75, cb: () => { z.curName = ''; } }); z.hitAt = .4; }
      if (z.hitAt > 0) { z.hitAt -= dt; if (z.hitAt <= 0 && d < 1.6) { if (ctx.los && !ctx.los(zp.x, zp.z, ctx.pp.x, ctx.pp.z)) LOS_STATS.meleeBlocked++; else { if (hurtP) hurtP(16, zp); if (knockP) knockP(zp, 1.0); } } }
      if (!z.oneShot && !z.curName) z.play('Idle_Loop');
      return true;
    }
    if (!see) { if (z.hitAt > 0) { z.hitAt = 0; LOS_STATS.meleeBlocked++; } if (d > .2) { seek(1); face(); if (!z.oneShot) z.play('Walk_Loop', { speed: .48 }); } return true; }
    if (d < 9.5 && d > 2.4 && z.cd <= 0 && !driving) {
      z.mode = 'wind'; z.mt = .85; showRing(fx, z, '#ff6a20'); face();
      z.play('Idle_Loop'); if (audio && audio.groan) audio.groan(.18, z);
      return true;
    }
    if (d > .2) {
      const n = toP.clone().normalize();
      moveCollide(n.x * z.speed * dt, n.z * z.speed * dt, .45);
      face();
      if (!z.oneShot) z.play('Walk_Loop', { speed: .48 });
    }
    return true;
  }

  if (z.spitter) {
    if (!z._spitArm) { z._spitArm = 1; z.cd = Math.max(z.cd || 0, rnd(SPIT.firstLo, SPIT.firstHi)); } /* AQG-156: no instant first spit after spawning / spotting */
    if (z.cd > 0 && z.mode !== 'wind') z.cd -= dt;
    if (z.mode === 'wind') {
      z.mt -= dt; face(); z.play('Idle_Loop');
      if (z.mt <= 0 && !see) { z.mode = null; z.cd = SPIT.reArm; hideRing(z); LOS_STATS.spitHeld++; return true; } /* AQG-141: the target slipped behind a wall during the wind-up: hold the spit */
      if (z.mt <= 0) {
        z.mode = null; z.cd = rnd(SPIT.cdLo, SPIT.cdHi); z._clawed = 0; hideRing(z);
        const tgt = V3(ctx.pp.x, 1.15, ctx.pp.z);
        spitAcid(scene, z, tgt, audio);
        z.play('Punch_Jab', { once: true, force: true, speed: 1.15, cb: () => { z.curName = ''; } });
        if (audio && audio.zAttack) audio.zAttack(.7, z);
      }
      return true;
    }
    if (!see) { /* AQG-141: no clear line (player inside a house, behind a wall / closed door): never spit or claw through it, walk the path to a doorway */
      if (z.hitAt > 0) { z.hitAt = 0; LOS_STATS.meleeBlocked++; } LOS_STATS.spitSeek++; seek(1); face(); if (!z.oneShot) z.play('Walk_Loop', { speed: .62 }); return true; }
    if (d < 1.15 && !driving) {
      face();
      if (z.cd <= 0) { z.cd = rnd(1.3, 1.8); z._clawed = 1; z.play('Punch_Jab', { once: true, force: true, speed: .9, cb: () => { z.curName = ''; } }); z.hitAt = .35; }
      if (z.hitAt > 0) { z.hitAt -= dt; if (z.hitAt <= 0 && d < 1.45 && hurtP) hurtP(9, zp); }
      if (!z.oneShot && !z.curName) z.play('Idle_Loop');
      return true;
    }
    const n = toP.lengthSq() > 1e-6 ? toP.clone().normalize() : V3(0, 0, 1);
    face();
    if (d < 5.2) {
      moveCollide(-n.x * z.speed * 1.05 * dt, -n.z * z.speed * 1.05 * dt, .3);
      if (!z.oneShot) z.play('Walk_Loop', { speed: .7 });
    } else if (d > 12.5) {
      moveCollide(n.x * z.speed * dt, n.z * z.speed * dt, .3);
      if (!z.oneShot) z.play('Walk_Loop', { speed: .62 });
    } else if (z._clawed && z.cd <= 0) { z._clawed = 0; z.cd = SPIT.reArm; /* AQG-156: after clawing up close, back off and wait before the next spit */ }
    else if (z.cd <= 0 && !driving && d < 16) {
      z.mode = 'wind'; z.mt = SPIT.wind; showRing(fx, z, '#8fe24a');
      if (audio && audio.groan) audio.groan(.16, z);
    } else if (!z.oneShot) {
      z.play('Idle_Loop');
    }
    return true;
  }
  return false;
}

export function poseKindBones(z, t) {
  const b = z.bones; if (!b || z.dead) return;
  const runner = z.runner, tank = z.tank, spit = z.spitter;
  const armX = runner ? -.5 : tank ? -.55 : spit ? -.85 : -1.05;
  const armZ = tank ? .28 : .12;
  ['DEF-upper_arm.L', 'DEF-upper_arm.R'].forEach((n, k) => { const bn = b[n]; if (bn) { bn.rotateX(armX); bn.rotateZ((k ? -1 : 1) * armZ); } });
  if (b['DEF-head']) {
    const lol = spit ? .08 : .2;
    b['DEF-head'].rotateZ(Math.sin(t * 1.3 + z.id) * (spit ? .12 : .25) + lol);
    if (spit && z.mode === 'wind') b['DEF-head'].rotateX(-.45);
    else if (tank) b['DEF-head'].rotateX(.12);
  }
  if (b['DEF-spine.002']) b['DEF-spine.002'].rotateX(tank ? .28 : spit ? .32 : .18);
  if (spit && b['DEF-spine001']) b['DEF-spine001'].rotateX(.15);
}

export function kindMinimapColor(z) {
  if (z.brute) return '#ff3a2a';
  if (z.tank) return '#8a90a0';
  if (z.spitter) return '#7cdb3a';
  if (z.runner) return '#e85a3a';
  return '#e33';
}

export function kindKillXP(z, o = {}) {
  if (z.boss) return 400;
  if (z.mega) return 600;
  if (z.brute) return 220;
  if (z.nrunner) return o.head ? 24 : 16;
  if (z.tank) return o.head ? 36 : 30;
  if (z.spitter) return o.head ? 22 : 16;
  return o.head ? 18 : 12;
}

export function knockFrom(moveCollide, playerPos, from, force) {
  const dx = playerPos.x - from.x, dz = playerPos.z - from.z;
  const l = Math.hypot(dx, dz) || 1;
  moveCollide(playerPos, (dx / l) * force, (dz / l) * force, .4);
}
