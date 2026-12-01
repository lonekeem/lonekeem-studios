// Dance + emote catalog and procedural clips for the After the Quiet Dance wheel.
// Clips are built from the existing Idle_Loop rest pose plus local Euler offsets on
// the Quaternius DEF- bones, so arms and legs never snap to the bind T-pose.
//
// Adding a pose-tracked video dance later (Keem's clips):
//   1. Track the dancer to per-frame bone quaternions (or Euler offsets from idle).
//   2. Slightly vary timing and angles on well-known dances (opts.vary), and give
//      the move an original name. Never use the source video's audio.
//   3. Call registerTrackedEmote(lib, { id, cat: 'dances', label, loop: true }, frames, { vary: 0.12 }).
// frames: [{ t, bones: { 'DEF-upper_arm.L': { q:[x,y,z,w] } or { e:[dx,dy,dz] }, ... }, hipsP?: [dx,dy,dz] }]

import * as THREE from 'three';

export const EMOTE_CATS = [
  { id: 'dances', label: 'Dances' },
  { id: 'emotes', label: 'Emotes' },
];

export const EMOTE_ITEMS = [
  // ---- Dances (original names, looping) ----
  { id: 'twostep', cat: 'dances', label: 'Quiet Two-Step', loop: true, dur: 1.6 },
  { id: 'skywave', cat: 'dances', label: 'Skyline Wave', loop: true, dur: 1.8 },
  { id: 'shimmy', cat: 'dances', label: 'Porch Shimmy', loop: true, dur: 1.05 },
  { id: 'spin', cat: 'dances', label: 'Lamppost Spin', loop: true, dur: 2.2 },
  { id: 'robot', cat: 'dances', label: 'Rust Robot', loop: true, dur: 2.4 },
  { id: 'shuffle', cat: 'dances', label: 'Sidewalk Shuffle', loop: true, dur: 1.4 },
  { id: 'canclap', cat: 'dances', label: 'Can Clap', loop: true, dur: 1.2 },
  { id: 'sway', cat: 'dances', label: 'Sunset Sway', loop: true, dur: 2.4 },
  { id: 'yardsweep', cat: 'dances', label: 'Yard Sweep', loop: true, dur: 1.5 },
  { id: 'madeit', cat: 'dances', label: 'We Made It', loop: true, dur: 1.3 },
  { id: 'bootstomp', cat: 'dances', label: 'Boot Stomp', loop: true, dur: 1.15 },
  { id: 'nightbounce', cat: 'dances', label: 'Night Bounce', loop: true, dur: 1.1 },
  // Fortnite-style batch: original names, no Fortnite audio/assets/logos.
  { id: 'blockrock', cat: 'dances', label: 'Block Rock', loop: true, dur: 2.0 },
  { id: 'backswing', cat: 'dances', label: 'Backline Swing', loop: true, dur: 1.6 },
  { id: 'gotchahop', cat: 'dances', label: 'Gotcha Hop', loop: true, dur: 1.4 },
  { id: 'cinderpump', cat: 'dances', label: 'Cinder Pump', loop: true, dur: 1.8 },
  { id: 'sparkstep', cat: 'dances', label: 'Spark Step', loop: true, dur: 1.8 },
  { id: 'handshigh', cat: 'dances', label: 'Hands High', loop: true, dur: 1.6 },
  { id: 'allout', cat: 'dances', label: 'All Out', loop: true, dur: 1.4 },
  { id: 'sundaystep', cat: 'dances', label: 'Sunday Step', loop: true, dur: 1.6 },
  { id: 'trailride', cat: 'dances', label: 'Trail Ride', loop: true, dur: 1.25 },
  { id: 'dockreel', cat: 'dances', label: 'Dock Reel', loop: true, dur: 1.6 },
  // ---- Emotes ----
  { id: 'wave', cat: 'emotes', label: 'Hey There', loop: true, dur: 2.0 },
  { id: 'salute', cat: 'emotes', label: 'Solid Salute', loop: true, dur: 2.2 },
  { id: 'thumbsup', cat: 'emotes', label: 'Thumbs Up', loop: true, dur: 2.0 },
  { id: 'laugh', cat: 'emotes', label: 'Big Laugh', loop: true, dur: 1.6 },
  { id: 'facepalm', cat: 'emotes', label: 'Facepalm', loop: true, dur: 2.4 },
  { id: 'cheer', cat: 'emotes', label: 'Up Top', loop: true, dur: 1.5 },
  { id: 'shrug', cat: 'emotes', label: 'Beats Me', loop: true, dur: 2.0 },
  { id: 'point', cat: 'emotes', label: 'Over There', loop: true, dur: 2.0 },
  { id: 'sitrest', cat: 'emotes', label: 'Take a Load Off', loop: true, useClip: 'Sitting_Idle_Loop' },
  { id: 'flex', cat: 'emotes', label: 'Show Out', loop: true, dur: 2.2 },
  { id: 'bow', cat: 'emotes', label: 'Respect', loop: true, dur: 2.6 },
  { id: 'bringit', cat: 'emotes', label: 'Come On Then', loop: true, dur: 1.8 },
];

export function emoteClipName(id) { return 'Emote_' + id; }
export function itemById(id) { return EMOTE_ITEMS.find(x => x.id === id) || null; }
export function playNameOf(item) {
  if (!item) return null;
  if (item.useClip) return item.useClip;
  return emoteClipName(item.id);
}

const PAGE = 8;
export function emotePages() {
  const pages = [];
  for (const cat of EMOTE_CATS) {
    const lines = EMOTE_ITEMS.filter(l => l.cat === cat.id);
    for (let i = 0; i < lines.length; i += PAGE) {
      pages.push({ cat: cat.id, label: cat.label, lines: lines.slice(i, i + PAGE), part: Math.floor(i / PAGE), parts: Math.ceil(lines.length / PAGE) });
    }
  }
  return pages;
}

function osc(t, amp = 1, off = 0, freq = 1) { return Math.sin((t + off) * Math.PI * 2 * freq) * amp; }
function pulse(t, a, b) { if (t < a || t > b) return 0; return Math.sin(((t - a) / (b - a)) * Math.PI); }

// Each recipe returns { bones: { name: [dx,dy,dz] degrees }, hipsP?: [dx,dy,dz] metres } at phase t in [0,1].
const RECIPES = {
  twostep(t) {
    const a = osc(t, 1), b = osc(t, 1, 0.5);
    return {
      hipsP: [osc(t, 0.05), 0.018 + osc(t, 0.02, 0, 2), osc(t, 0.02, 0.25)],
      bones: {
        'DEF-hips': [osc(t, 6, 0, 2), osc(t, 10), osc(t, 8)],
        'DEF-spine.002': [osc(t, 4, 0, 2), osc(t, 8), osc(t, 5)],
        'DEF-spine.003': [osc(t, 3, 0, 2), 0, 0],
        'DEF-upper_arm.L': [8 + b * 16, 8 + a * 8, 4],
        'DEF-upper_arm.R': [8 + a * 16, -8 - b * 8, -4],
        'DEF-forearm.L': [28 + a * 10, 6, 0],
        'DEF-forearm.R': [28 + b * 10, -6, 0],
        'DEF-thigh.L': [a * -10, 0, a * 8],
        'DEF-thigh.R': [b * -10, 0, b * -8],
        'DEF-shin.L': [8 + a * 10, 0, 0],
        'DEF-shin.R': [8 + b * 10, 0, 0],
      },
    };
  },
  skywave(t) {
    const w = osc(t, 1), w2 = osc(t, 1, 0.15);
    return {
      hipsP: [0, 0.02 + osc(t, 0.015, 0, 2), 0],
      bones: {
        'DEF-hips': [osc(t, 4, 0, 2), osc(t, 6), 0],
        'DEF-spine.002': [-8 + osc(t, 4), osc(t, 6), 0],
        'DEF-spine.003': [-6, 0, 0],
        'DEF-upper_arm.L': [-55 + w * 8, 18 + w2 * 10, 8],
        'DEF-upper_arm.R': [-55 + w2 * 8, -18 - w * 10, -8],
        'DEF-forearm.L': [20 + w * 18, 8, 0],
        'DEF-forearm.R': [20 + w2 * 18, -8, 0],
        'DEF-hand.L': [w * 12, 0, 0],
        'DEF-hand.R': [w2 * 12, 0, 0],
        'DEF-head': [0, w * 8, 0],
      },
    };
  },
  shimmy(t) {
    const s = osc(t, 1, 0, 2), f = osc(t, 1, 0, 4);
    return {
      hipsP: [s * 0.03, 0.01, 0],
      bones: {
        'DEF-hips': [0, s * 8, f * 3],
        'DEF-spine.002': [0, s * 14, f * 5],
        'DEF-spine.003': [0, s * 8, 0],
        'DEF-shoulder.L': [f * 6, s * 8, 10],
        'DEF-shoulder.R': [f * 6, s * -8, -10],
        'DEF-upper_arm.L': [10 + f * 8, 12 + s * 10, 6],
        'DEF-upper_arm.R': [10 + f * 8, -12 - s * 10, -6],
        'DEF-forearm.L': [40, 8, 0],
        'DEF-forearm.R': [40, -8, 0],
        'DEF-head': [0, s * 6, 0],
      },
    };
  },
  spin(t) {
    // Full turn in 90° steps so quaternion slerp never takes the long way.
    const yaw = t * 360;
    const arm = pulse(t, 0, 1);
    return {
      hipsP: [Math.sin(t * Math.PI * 2) * 0.04, 0.02 + osc(t, 0.015, 0, 2), 0],
      bones: {
        'DEF-hips': [4, yaw, 0],
        'DEF-spine.002': [-4, 0, 0],
        'DEF-upper_arm.R': [-20 - arm * 25, -16, -8],
        'DEF-forearm.R': [15, -6, 0],
        'DEF-upper_arm.L': [8, 10, 4],
        'DEF-forearm.L': [20, 4, 0],
        'DEF-thigh.L': [osc(t, 8), 0, 6],
        'DEF-thigh.R': [osc(t, 8, 0.5), 0, -6],
      },
    };
  },
  robot(t) {
    const step = Math.floor(t * 4) % 4;
    const poses = [
      { bones: { 'DEF-hips': [0, 16, 0], 'DEF-spine.002': [0, 10, 0], 'DEF-head': [0, -18, 0], 'DEF-upper_arm.L': [-40, 20, 10], 'DEF-forearm.L': [80, 0, 0], 'DEF-upper_arm.R': [10, -8, 0], 'DEF-forearm.R': [20, 0, 0] } },
      { bones: { 'DEF-hips': [0, -16, 0], 'DEF-spine.002': [0, -10, 0], 'DEF-head': [8, 18, 0], 'DEF-upper_arm.R': [-40, -20, -10], 'DEF-forearm.R': [80, 0, 0], 'DEF-upper_arm.L': [10, 8, 0], 'DEF-forearm.L': [20, 0, 0] } },
      { bones: { 'DEF-hips': [6, 0, 0], 'DEF-spine.002': [-8, 0, 0], 'DEF-head': [-6, 0, 0], 'DEF-upper_arm.L': [-50, 0, 0], 'DEF-upper_arm.R': [-50, 0, 0], 'DEF-forearm.L': [10, 0, 0], 'DEF-forearm.R': [10, 0, 0] } },
      { bones: { 'DEF-hips': [0, 8, 0], 'DEF-spine.002': [0, 0, 8], 'DEF-head': [0, 0, -8], 'DEF-upper_arm.L': [5, 25, 8], 'DEF-forearm.L': [90, 10, 0], 'DEF-upper_arm.R': [5, -25, -8], 'DEF-forearm.R': [90, -10, 0] } },
    ];
    const p = poses[step];
    p.hipsP = [0, 0.01, 0];
    return p;
  },
  shuffle(t) {
    const a = osc(t, 1), s = osc(t, 1, 0, 2);
    return {
      hipsP: [a * 0.08, 0.012 + s * 0.012, 0],
      bones: {
        'DEF-hips': [s * 4, a * 14, a * -6],
        'DEF-spine.002': [0, a * 8, 0],
        'DEF-upper_arm.L': [6, 10 + a * 10, 4],
        'DEF-upper_arm.R': [6, -10 - a * 10, -4],
        'DEF-forearm.L': [24, 6, 0],
        'DEF-forearm.R': [24, -6, 0],
        'DEF-thigh.L': [a * 8, 0, a * 16],
        'DEF-thigh.R': [-a * 8, 0, a * 16],
        'DEF-shin.L': [6 + Math.max(0, -a) * 10, 0, 0],
        'DEF-shin.R': [6 + Math.max(0, a) * 10, 0, 0],
        'DEF-foot.L': [a * -6, 0, 0],
        'DEF-foot.R': [a * 6, 0, 0],
      },
    };
  },
  canclap(t) {
    // Hands meet in front around t=0.15 and 0.65.
    const c = Math.max(0, Math.cos(t * Math.PI * 4));
    const b = osc(t, 1, 0, 2);
    return {
      hipsP: [0, 0.02 + b * 0.02, 0.01],
      bones: {
        'DEF-hips': [b * 5, 0, 0],
        'DEF-spine.002': [-4 + b * -3, 0, 0],
        'DEF-upper_arm.L': [-8 + (1 - c) * 6, 28 - c * 8, 12],
        'DEF-upper_arm.R': [-8 + (1 - c) * 6, -28 + c * 8, -12],
        'DEF-forearm.L': [70 + c * 16, 16, 8],
        'DEF-forearm.R': [70 + c * 16, -16, -8],
        'DEF-hand.L': [c * 8, 0, 10],
        'DEF-hand.R': [c * 8, 0, -10],
        'DEF-head': [b * 4, 0, 0],
        'DEF-thigh.L': [b * -6, 0, 0],
        'DEF-thigh.R': [osc(t, 6, 0.5, 2) * -1, 0, 0],
      },
    };
  },
  sway(t) {
    const a = osc(t, 1);
    return {
      hipsP: [a * 0.05, 0.01, 0],
      bones: {
        'DEF-hips': [2, a * 16, a * -6],
        'DEF-spine.001': [0, a * 6, 0],
        'DEF-spine.002': [-2, a * 12, 0],
        'DEF-spine.003': [0, a * 6, 0],
        'DEF-head': [0, a * -8, 0],
        'DEF-upper_arm.L': [8, 14 + a * 12, 6],
        'DEF-upper_arm.R': [8, -14 + a * 12, -6],
        'DEF-forearm.L': [18, 6, 0],
        'DEF-forearm.R': [18, -6, 0],
        'DEF-thigh.L': [0, 0, a * 8],
        'DEF-thigh.R': [0, 0, a * 8],
      },
    };
  },
  yardsweep(t) {
    // Alternating arm sweeps across the body (original, not a carbon-copy floss).
    const L = osc(t, 1), R = osc(t, 1, 0.5);
    return {
      hipsP: [osc(t, 0.04), 0.015 + osc(t, 0.012, 0, 2), 0],
      bones: {
        'DEF-hips': [osc(t, 5, 0, 2), osc(t, 8), 0],
        'DEF-spine.002': [0, osc(t, 8), 0],
        'DEF-upper_arm.L': [L * 18, 8 + L * 22, 6],
        'DEF-upper_arm.R': [R * 18, -8 - R * 22, -6],
        'DEF-forearm.L': [35 + L * 20, L * 12, 0],
        'DEF-forearm.R': [35 + R * 20, R * -12, 0],
        'DEF-thigh.L': [L * -8, 0, 6],
        'DEF-thigh.R': [R * -8, 0, -6],
        'DEF-head': [0, osc(t, 6), 0],
      },
    };
  },
  madeit(t) {
    const hop = Math.max(0, osc(t, 1, 0, 2));
    return {
      hipsP: [0, 0.02 + hop * 0.09, 0],
      bones: {
        'DEF-hips': [8 + hop * 6, osc(t, 6), 0],
        'DEF-spine.002': [-10 - hop * 6, 0, 0],
        'DEF-spine.003': [-8, 0, 0],
        'DEF-upper_arm.L': [-60 - hop * 8, 16, 8],
        'DEF-upper_arm.R': [-60 - hop * 8, -16, -8],
        'DEF-forearm.L': [15, 8, 0],
        'DEF-forearm.R': [15, -8, 0],
        'DEF-head': [hop * -6, 0, 0],
        'DEF-thigh.L': [hop * -16, 0, 6],
        'DEF-thigh.R': [hop * -16, 0, -6],
        'DEF-shin.L': [hop * 22, 0, 0],
        'DEF-shin.R': [hop * 22, 0, 0],
      },
    };
  },
  bootstomp(t) {
    const L = Math.max(0, osc(t, 1)), R = Math.max(0, osc(t, 1, 0.5));
    return {
      hipsP: [0, 0.01 + Math.max(L, R) * 0.03, 0],
      bones: {
        'DEF-hips': [4, (L - R) * 8, 0],
        'DEF-spine.002': [0, (L - R) * 6, 0],
        'DEF-upper_arm.R': [-25 - R * 20, -12, -6],
        'DEF-forearm.R': [70, -8, 0],
        'DEF-upper_arm.L': [8 + L * 8, 10, 4],
        'DEF-forearm.L': [30, 6, 0],
        'DEF-thigh.L': [L * -18, 0, 4],
        'DEF-shin.L': [L * 8, 0, 0],
        'DEF-foot.L': [L * -10, 0, 0],
        'DEF-thigh.R': [R * -18, 0, -4],
        'DEF-shin.R': [R * 8, 0, 0],
        'DEF-foot.R': [R * -10, 0, 0],
        'DEF-head': [0, (L - R) * 5, 0],
      },
    };
  },
  nightbounce(t) {
    const b = osc(t, 1, 0, 2), a = osc(t, 1);
    return {
      hipsP: [a * 0.03, 0.025 + b * 0.03, 0],
      bones: {
        'DEF-hips': [6 + b * 6, a * 8, 0],
        'DEF-spine.002': [-4 + b * -4, a * 6, 0],
        'DEF-upper_arm.L': [12 + a * 14, 16, 6],
        'DEF-upper_arm.R': [12 - a * 14, -16, -6],
        'DEF-forearm.L': [30 + b * 8, 8, 0],
        'DEF-forearm.R': [30 + b * 8, -8, 0],
        'DEF-thigh.L': [b * -12, 0, 4],
        'DEF-thigh.R': [b * -12, 0, -4],
        'DEF-shin.L': [10 + b * 12, 0, 0],
        'DEF-shin.R': [10 + b * 12, 0, 0],
        'DEF-head': [b * 3, a * 6, 0],
      },
    };
  },

  // ---- Fortnite-style dances (original names; procedural on this rig) ----
  blockrock(t) {
    // Casual side-to-side rock, bent elbows, hands by the hips, easy bounce.
    const a = osc(t, 1);
    const b = osc(t, 1, 0, 2);
    return {
      hipsP: [a * 0.06, 0.015 + b * 0.012, 0],
      bones: {
        'DEF-hips': [6, a * 16, a * -8],
        'DEF-spine.001': [2, a * 6, 0],
        'DEF-spine.002': [4, a * 12, 0],
        'DEF-spine.003': [2, a * 6, 0],
        'DEF-head': [b * 3, a * -8, 0],
        'DEF-upper_arm.L': [18 + b * 8, 16 + a * 10, 10],
        'DEF-upper_arm.R': [18 + b * 8, -16 + a * 10, -10],
        'DEF-forearm.L': [70 + a * 8, 12, 8],
        'DEF-forearm.R': [70 - a * 8, -12, -8],
        'DEF-hand.L': [a * 6, 0, 6],
        'DEF-hand.R': [-a * 6, 0, -6],
        'DEF-thigh.L': [4, 0, a * 10],
        'DEF-thigh.R': [4, 0, a * 10],
        'DEF-shin.L': [10 + Math.max(0, a) * 8, 0, 0],
        'DEF-shin.R': [10 + Math.max(0, -a) * 8, 0, 0],
      },
    };
  },
  backswing(t) {
    // Both arms sweep together left-right, hips go the other way, step in place.
    const a = osc(t, 1);
    const step = osc(t, 1, 0, 2);
    return {
      hipsP: [a * -0.04, 0.014 + Math.abs(step) * 0.012, 0],
      bones: {
        'DEF-hips': [6, a * -20, a * 10],
        'DEF-spine.002': [0, a * -16, 0],
        'DEF-spine.003': [0, a * -8, 0],
        'DEF-upper_arm.L': [a * 36, 10 + a * 38, 12],
        'DEF-upper_arm.R': [a * 36, -10 + a * 38, -12],
        'DEF-forearm.L': [10 + Math.max(0, -a) * 24, a * 22, 0],
        'DEF-forearm.R': [10 + Math.max(0, a) * 24, a * 22, 0],
        'DEF-hand.L': [0, a * 12, 0],
        'DEF-hand.R': [0, a * 12, 0],
        'DEF-thigh.L': [step * -10, 0, 8],
        'DEF-thigh.R': [step * 10, 0, -8],
        'DEF-shin.L': [8 + Math.max(0, step) * 10, 0, 0],
        'DEF-shin.R': [8 + Math.max(0, -step) * 10, 0, 0],
        'DEF-head': [0, a * 10, 0],
      },
    };
  },
  gotchahop(t) {
    // Hop foot to foot with the right hand held at the forehead and the left out.
    const side = osc(t, 1);
    const hop = 0.55 + 0.45 * Math.max(0, osc(t, 1, 0, 2));
    const Lup = Math.max(0, side);
    const Rup = Math.max(0, -side);
    return {
      hipsP: [side * 0.06, 0.03 + hop * 0.1, 0],
      bones: {
        'DEF-hips': [8, side * 14, 0],
        'DEF-spine.002': [-6, side * 8, 0],
        'DEF-head': [10, side * 10, 8],
        'DEF-upper_arm.R': [-55, -14, -10],
        'DEF-forearm.R': [110, -10, 18],
        'DEF-hand.R': [14, 0, -20],
        'DEF-upper_arm.L': [12, 24, 10],
        'DEF-forearm.L': [16, 12, 0],
        'DEF-thigh.L': [6 + Lup * -26, 0, 8],
        'DEF-shin.L': [10 + Lup * 24, 0, 0],
        'DEF-foot.L': [Lup * -10, 0, 0],
        'DEF-thigh.R': [6 + Rup * -26, 0, -8],
        'DEF-shin.R': [10 + Rup * 24, 0, 0],
        'DEF-foot.R': [Rup * -10, 0, 0],
      },
    };
  },
  cinderpump(t) {
    // Lean back, kick one leg forward, arms circling and pumping in front.
    const kick = 0.45 + 0.55 * Math.max(0, osc(t, 1, 0, 2));
    const circ = osc(t, 1);
    const circ2 = osc(t, 1, 0.25);
    return {
      hipsP: [0, 0.025 + kick * 0.04, -0.03],
      bones: {
        'DEF-hips': [16 + kick * 6, circ * 6, 0],
        'DEF-spine.002': [-20, circ * 8, 0],
        'DEF-spine.003': [-14, 0, 0],
        'DEF-head': [-8, circ * 8, 0],
        'DEF-upper_arm.L': [-16 + circ * 36, 20 + circ2 * 18, 14],
        'DEF-forearm.L': [60 + circ2 * 24, 16, 10],
        'DEF-upper_arm.R': [-16 + circ2 * 36, -20 - circ * 18, -14],
        'DEF-forearm.R': [60 + circ * 24, -16, -10],
        'DEF-hand.L': [circ * 14, 0, 0],
        'DEF-hand.R': [circ2 * 14, 0, 0],
        'DEF-thigh.L': [10, 0, 4],
        'DEF-shin.L': [12, 0, 0],
        'DEF-thigh.R': [kick * -36, 0, -6],
        'DEF-shin.R': [14 + kick * 28, 0, 0],
        'DEF-foot.R': [kick * -14, 0, 0],
      },
    };
  },
  sparkstep(t) {
    // Sliding side steps with electric arm waves and a little dip.
    const s = osc(t, 1);
    const dip = Math.max(0, -osc(t, 1, 0, 2));
    const w = osc(t, 1, 0, 2);
    const w2 = osc(t, 1, 0.2, 2);
    return {
      hipsP: [s * 0.1, 0.012 - dip * 0.03, 0],
      bones: {
        'DEF-hips': [4 + dip * 6, s * 18, s * -4],
        'DEF-spine.002': [dip * 4, s * 12, w * 4],
        'DEF-spine.003': [0, s * 6, 0],
        'DEF-upper_arm.L': [-12 + w * 22, 22 + s * 8, 10],
        'DEF-forearm.L': [50 + w * 30, 12, 6],
        'DEF-hand.L': [w * 18, 0, 8],
        'DEF-upper_arm.R': [-12 + w2 * 22, -22 + s * 8, -10],
        'DEF-forearm.R': [50 + w2 * 30, -12, -6],
        'DEF-hand.R': [w2 * 18, 0, -8],
        'DEF-thigh.L': [dip * 4, 0, s * 16],
        'DEF-thigh.R': [dip * 4, 0, s * 16],
        'DEF-shin.L': [8 + Math.max(0, -s) * 10, 0, 0],
        'DEF-shin.R': [8 + Math.max(0, s) * 10, 0, 0],
        'DEF-foot.L': [s * -6, 0, 0],
        'DEF-foot.R': [s * 6, 0, 0],
        'DEF-head': [dip * 4, s * 10, 0],
      },
    };
  },
  handshigh(t) {
    // Bounce on the toes with both arms up, waving together side to side.
    const a = osc(t, 1);
    const b = Math.max(0, osc(t, 1, 0, 2));
    return {
      hipsP: [a * 0.02, 0.025 + b * 0.055, 0],
      bones: {
        'DEF-hips': [6 + b * 4, a * 8, 0],
        'DEF-spine.002': [-10 - b * 6, a * 10, 0],
        'DEF-spine.003': [-8, a * 6, 0],
        'DEF-upper_arm.L': [-58, 16 + a * 14, 8],
        'DEF-upper_arm.R': [-58, -16 + a * 14, -8],
        'DEF-forearm.L': [12 + a * 10, 8, 0],
        'DEF-forearm.R': [12 + a * 10, -8, 0],
        'DEF-hand.L': [a * 10, 0, 0],
        'DEF-hand.R': [a * 10, 0, 0],
        'DEF-thigh.L': [b * -12, 0, 4],
        'DEF-thigh.R': [b * -12, 0, -4],
        'DEF-shin.L': [10 + b * 12, 0, 0],
        'DEF-shin.R': [10 + b * 12, 0, 0],
        'DEF-head': [b * -4, a * 8, 0],
      },
    };
  },
  allout(t) {
    // High-energy jumps with both arms pumping up.
    const hop = Math.max(0, osc(t, 1, 0, 2));
    const punch = osc(t, 1);
    return {
      hipsP: [punch * 0.02, 0.02 + hop * 0.11, 0],
      bones: {
        'DEF-hips': [8 + hop * 8, punch * 6, 0],
        'DEF-spine.002': [-14 - hop * 8, punch * 6, 0],
        'DEF-spine.003': [-10, 0, 0],
        'DEF-upper_arm.L': [-30 - hop * 28, 12, 8],
        'DEF-upper_arm.R': [-30 - hop * 28, -12, -8],
        'DEF-forearm.L': [20 + hop * 8, 6, 0],
        'DEF-forearm.R': [20 + hop * 8, -6, 0],
        'DEF-head': [-6 - hop * 6, punch * 6, 0],
        'DEF-thigh.L': [hop * -18, 0, 6],
        'DEF-thigh.R': [hop * -18, 0, -6],
        'DEF-shin.L': [12 + hop * 18, 0, 0],
        'DEF-shin.R': [12 + hop * 18, 0, 0],
        'DEF-foot.L': [hop * -10, 0, 0],
        'DEF-foot.R': [hop * -10, 0, 0],
      },
    };
  },
  sundaystep(t) {
    // Snappy side steps, chest proud, fingers pointing with a bouncy pump.
    const a = osc(t, 1);
    const pump = osc(t, 1, 0, 2);
    return {
      hipsP: [a * 0.09, 0.02 + Math.max(0, pump) * 0.025, 0],
      bones: {
        'DEF-hips': [6, a * 14, a * -8],
        'DEF-spine.002': [-8, a * 10, 0],
        'DEF-spine.003': [-6, 0, 0],
        'DEF-head': [4 + pump * 4, a * 12, 0],
        'DEF-upper_arm.L': [-20 + pump * -22, 18 + a * 8, 10],
        'DEF-forearm.L': [36 + pump * 14, 16, 10],
        'DEF-hand.L': [10, 0, 12],
        'DEF-thumb.01.L': [-12, 20, 10],
        'DEF-upper_arm.R': [-20 + pump * -22, -18 + a * 8, -10],
        'DEF-forearm.R': [36 + pump * 14, -16, -10],
        'DEF-hand.R': [10, 0, -12],
        'DEF-thumb.01.R': [-12, -20, -10],
        'DEF-thigh.L': [Math.max(0, a) * -16, 0, a * 14],
        'DEF-shin.L': [10 + Math.max(0, a) * 14, 0, 0],
        'DEF-thigh.R': [Math.max(0, -a) * -16, 0, a * 14],
        'DEF-shin.R': [10 + Math.max(0, -a) * 14, 0, 0],
      },
    };
  },
  trailride(t) {
    // Jog in place with both arms circling as if riding.
    const L = osc(t, 1);
    const R = osc(t, 1, 0.5);
    const bob = osc(t, 1, 0, 2);
    return {
      hipsP: [0, 0.02 + Math.max(0, bob) * 0.04, 0.02],
      bones: {
        'DEF-hips': [6, L * 6, 0],
        'DEF-spine.002': [2, L * 6, 0],
        'DEF-upper_arm.L': [-16 + L * 22, 18, 14],
        'DEF-forearm.L': [50 + L * 25, 16, 8],
        'DEF-hand.L': [L * 8, 0, 6],
        'DEF-upper_arm.R': [-16 + R * 22, -18, -14],
        'DEF-forearm.R': [50 + R * 25, -16, -8],
        'DEF-hand.R': [R * 8, 0, -6],
        'DEF-thigh.L': [L * -16, 0, 4],
        'DEF-shin.L': [10 + Math.max(0, L) * 16, 0, 0],
        'DEF-foot.L': [L * -6, 0, 0],
        'DEF-thigh.R': [R * -16, 0, -4],
        'DEF-shin.R': [10 + Math.max(0, R) * 16, 0, 0],
        'DEF-foot.R': [R * -6, 0, 0],
        'DEF-head': [0, L * 5, 0],
      },
    };
  },
  dockreel(t) {
    // One arm holds out, the other cranks; lean back and set the hook.
    const crank = osc(t, 1, 0, 2);
    const set = pulse(t, 0.7, 1.0);
    return {
      hipsP: [0, 0.015 + set * 0.02, -0.03 - set * 0.03],
      bones: {
        'DEF-hips': [8 + set * 6, 12, 0],
        'DEF-spine.002': [4 - set * 10, 10, 0],
        'DEF-spine.003': [-set * 6, 6, 0],
        'DEF-head': [-set * 6, 10, 0],
        'DEF-upper_arm.L': [-18 - set * 10, 22, 12],
        'DEF-forearm.L': [30, 14, 8],
        'DEF-upper_arm.R': [8 - set * 20, -16 + crank * 18, -10],
        'DEF-forearm.R': [80 + crank * 16, -14, -8],
        'DEF-hand.R': [crank * 14, 0, -8],
        'DEF-thigh.L': [set * 6, 0, 4],
        'DEF-thigh.R': [set * -8, 0, -4],
        'DEF-shin.R': [8 + set * 10, 0, 0],
      },
    };
  },

  wave(t) {
    const w = osc(t, 1);
    const k = t < 0.15 ? t / 0.15 : t > 0.85 ? (1 - t) / 0.15 : 1;
    return {
      bones: {
        'DEF-spine.002': [0, 6 * k, 0],
        'DEF-upper_arm.R': [(-50 + w * 6) * k, (-22 + w * 8) * k, -10 * k],
        'DEF-forearm.R': [(10 + w * 22) * k, -8 * k, 0],
        'DEF-hand.R': [w * 14 * k, 0, 0],
        'DEF-head': [0, 8 * k, 0],
        'DEF-upper_arm.L': [4 * k, 6 * k, 0],
      },
    };
  },
  salute(t) {
    const k = t < 0.18 ? t / 0.18 : t > 0.82 ? (1 - t) / 0.18 : 1;
    const hold = k * k * (3 - 2 * k);
    return {
      bones: {
        'DEF-spine.002': [-4 * hold, 0, 0],
        'DEF-head': [4 * hold, 0, 0],
        'DEF-upper_arm.R': [-42 * hold, -18 * hold, -8 * hold],
        'DEF-forearm.R': [95 * hold, -6 * hold, 8 * hold],
        'DEF-hand.R': [8 * hold, 0, -12 * hold],
        'DEF-upper_arm.L': [2 * hold, 4 * hold, 0],
      },
    };
  },
  thumbsup(t) {
    const k = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
    const nod = osc(t, 3) * k;
    return {
      bones: {
        'DEF-spine.002': [0, 6 * k, 0],
        'DEF-upper_arm.R': [(-20 + nod) * k, -16 * k, -6 * k],
        'DEF-forearm.R': [85 * k, -10 * k, 0],
        'DEF-hand.R': [10 * k, 0, 8 * k],
        'DEF-thumb.01.R': [-20 * k, 30 * k, 10 * k],
        'DEF-thumb.02.R': [-10 * k, 8 * k, 0],
        'DEF-f_index.01.R': [30 * k, 0, 0],
        'DEF-f_middle.01.R': [32 * k, 0, 0],
        'DEF-f_ring.01.R': [34 * k, 0, 0],
        'DEF-f_pinky.01.R': [36 * k, 0, 0],
        'DEF-head': [0, 8 * k, 0],
      },
    };
  },
  laugh(t) {
    const b = osc(t, 1, 0, 2), s = osc(t, 1, 0, 4);
    return {
      hipsP: [0, 0.01 + Math.abs(b) * 0.015, 0],
      bones: {
        'DEF-hips': [4 + b * 5, 0, 0],
        'DEF-spine.002': [-8 + s * -4, 0, s * 3],
        'DEF-spine.003': [-6, 0, 0],
        'DEF-head': [8 + s * 6, s * 4, 0],
        'DEF-upper_arm.L': [8, 16, 8],
        'DEF-upper_arm.R': [8, -16, -8],
        'DEF-forearm.L': [50 + b * 10, 12, 0],
        'DEF-forearm.R': [50 + b * 10, -12, 0],
        'DEF-hand.L': [10, 0, 0],
        'DEF-hand.R': [10, 0, 0],
      },
    };
  },
  facepalm(t) {
    const k = t < 0.22 ? t / 0.22 : t > 0.8 ? (1 - t) / 0.2 : 1;
    const shake = t > 0.3 && t < 0.75 ? osc(t, 3, 0, 3) : 0;
    return {
      bones: {
        'DEF-spine.002': [6 * k, 0, 0],
        'DEF-spine.003': [8 * k, 0, 0],
        'DEF-head': [22 * k + shake, 4 * k, 0],
        'DEF-neck': [8 * k, 0, 0],
        'DEF-upper_arm.R': [-30 * k, -20 * k, -8 * k],
        'DEF-forearm.R': [100 * k, -8 * k, 10 * k],
        'DEF-hand.R': [16 * k, 0, -8 * k],
        'DEF-upper_arm.L': [4 * k, 6 * k, 0],
      },
    };
  },
  cheer(t) {
    const hop = Math.max(0, osc(t, 1, 0, 2));
    const k = t < 0.12 ? t / 0.12 : 1;
    return {
      hipsP: [0, 0.015 + hop * 0.07, 0],
      bones: {
        'DEF-hips': [6 + hop * 5, osc(t, 5) * k, 0],
        'DEF-spine.002': [-10 * k, 0, 0],
        'DEF-upper_arm.L': [(-58 - hop * 6) * k, 14 * k, 8 * k],
        'DEF-upper_arm.R': [(-58 - hop * 6) * k, -14 * k, -8 * k],
        'DEF-forearm.L': [12 * k, 6 * k, 0],
        'DEF-forearm.R': [12 * k, -6 * k, 0],
        'DEF-head': [-6 * k, 0, 0],
        'DEF-thigh.L': [hop * -12, 0, 0],
        'DEF-thigh.R': [hop * -12, 0, 0],
        'DEF-shin.L': [hop * 16, 0, 0],
        'DEF-shin.R': [hop * 16, 0, 0],
      },
    };
  },
  shrug(t) {
    const k = pulse(t, 0.08, 0.92);
    return {
      bones: {
        'DEF-spine.002': [4 * k, 0, 0],
        'DEF-head': [6 * k, 0, 0],
        'DEF-shoulder.L': [8 * k, 16 * k, 8 * k],
        'DEF-shoulder.R': [8 * k, -16 * k, -8 * k],
        'DEF-upper_arm.L': [8 * k, 22 * k, 10 * k],
        'DEF-upper_arm.R': [8 * k, -22 * k, -10 * k],
        'DEF-forearm.L': [20 * k, 8 * k, 0],
        'DEF-forearm.R': [20 * k, -8 * k, 0],
        'DEF-hand.L': [0, 0, 16 * k],
        'DEF-hand.R': [0, 0, -16 * k],
      },
    };
  },
  point(t) {
    const k = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
    const jab = t > 0.25 && t < 0.55 ? pulse(t, 0.25, 0.55) : 0;
    return {
      bones: {
        'DEF-spine.002': [0, 10 * k, 0],
        'DEF-hips': [0, 6 * k, 0],
        'DEF-upper_arm.R': [(-35 - jab * 10) * k, -18 * k, -8 * k],
        'DEF-forearm.R': [(15 - jab * 8) * k, -6 * k, 0],
        'DEF-hand.R': [8 * k, 0, 0],
        'DEF-f_index.01.R': [-8 * k, 0, 0],
        'DEF-f_middle.01.R': [40 * k, 0, 0],
        'DEF-f_ring.01.R': [44 * k, 0, 0],
        'DEF-f_pinky.01.R': [46 * k, 0, 0],
        'DEF-head': [0, 12 * k, 0],
        'DEF-upper_arm.L': [4 * k, 6 * k, 0],
      },
    };
  },
  flex(t) {
    const k = t < 0.2 ? t / 0.2 : t > 0.85 ? (1 - t) / 0.15 : 1;
    const pop = 1 + osc(t, 0.08, 0, 2) * k;
    return {
      bones: {
        'DEF-spine.002': [-6 * k, 0, 0],
        'DEF-upper_arm.L': [-28 * k * pop, 28 * k, 12 * k],
        'DEF-upper_arm.R': [-28 * k * pop, -28 * k, -12 * k],
        'DEF-forearm.L': [110 * k, 10 * k, 8 * k],
        'DEF-forearm.R': [110 * k, -10 * k, -8 * k],
        'DEF-hand.L': [16 * k, 0, 8 * k],
        'DEF-hand.R': [16 * k, 0, -8 * k],
        'DEF-head': [0, osc(t, 6) * k, 0],
        'DEF-f_index.01.L': [40 * k, 0, 0],
        'DEF-f_middle.01.L': [42 * k, 0, 0],
        'DEF-f_index.01.R': [40 * k, 0, 0],
        'DEF-f_middle.01.R': [42 * k, 0, 0],
      },
    };
  },
  bow(t) {
    const k = pulse(t, 0.08, 0.92);
    const deep = pulse(t, 0.2, 0.8);
    return {
      hipsP: [0, -0.01 * deep, -0.02 * deep],
      bones: {
        'DEF-hips': [18 * deep, 0, 0],
        'DEF-spine.001': [10 * deep, 0, 0],
        'DEF-spine.002': [16 * deep, 0, 0],
        'DEF-spine.003': [10 * deep, 0, 0],
        'DEF-head': [12 * deep, 0, 0],
        'DEF-upper_arm.L': [8 * k, 10 * k, 4 * k],
        'DEF-upper_arm.R': [8 * k, -10 * k, -4 * k],
        'DEF-forearm.L': [16 * k, 0, 0],
        'DEF-forearm.R': [16 * k, 0, 0],
      },
    };
  },
  bringit(t) {
    const k = t < 0.12 ? t / 0.12 : 1;
    const pull = Math.max(0, osc(t, 1, 0.15));
    return {
      hipsP: [0, 0.01, 0],
      bones: {
        'DEF-spine.002': [-4 * k, 8 * k, 0],
        'DEF-head': [0, 8 * k, 0],
        'DEF-upper_arm.R': [(-25 + pull * 12) * k, -20 * k, -8 * k],
        'DEF-forearm.R': [(70 - pull * 25) * k, -10 * k, 8 * k],
        'DEF-hand.R': [8 * k, 0, 12 * k],
        'DEF-upper_arm.L': [6 * k, 8 * k, 0],
        'DEF-hips': [0, 6 * k, 0],
      },
    };
  },
};

function valueSize(track) {
  if (track.getValueSize) return track.getValueSize();
  if (track.name.endsWith('.quaternion')) return 4;
  return 3;
}

// THREE.PropertyBinding strips '.' from node names in track paths
// (DEF-upper_arm.L -> DEF-upper_armL.quaternion). Recipe keys keep the glTF dots.
function poseFor(pose, trackBone) {
  if (!pose || !pose.bones) return null;
  if (pose.bones[trackBone]) return pose.bones[trackBone];
  const want = trackBone.replace(/\./g, '');
  for (const k of Object.keys(pose.bones)) {
    if (k.replace(/\./g, '') === want) return pose.bones[k];
  }
  return null;
}

function restValue(track) {
  const n = valueSize(track);
  return Array.from(track.values.slice(0, n));
}

function qFromEulerDeg(dx, dy, dz) {
  const e = new THREE.Euler(dx * Math.PI / 180, dy * Math.PI / 180, dz * Math.PI / 180, 'XYZ');
  return new THREE.Quaternion().setFromEuler(e);
}

function applyDelta(restQ, euler) {
  const q = new THREE.Quaternion(restQ[0], restQ[1], restQ[2], restQ[3]);
  if (euler && (euler[0] || euler[1] || euler[2])) q.multiply(qFromEulerDeg(euler[0], euler[1], euler[2]));
  return [q.x, q.y, q.z, q.w];
}

function samplesFor(id, dur) {
  // Robot holds discrete poses; spin needs 90° waypoints; others are smooth.
  if (id === 'robot') return [0, 0.249, 0.25, 0.499, 0.5, 0.749, 0.75, 0.999, 1];
  if (id === 'spin') return [0, 0.25, 0.5, 0.75, 1];
  const n = 17;
  const out = [];
  for (let i = 0; i < n; i++) out.push(i / (n - 1));
  return out;
}

function buildClip(lib, item) {
  const idle = lib.clips && lib.clips.Idle_Loop;
  if (!idle) return null;
  const rest = {};
  for (const tr of idle.tracks) rest[tr.name] = restValue(tr);
  const dur = item.dur || 1.6;
  const recipe = RECIPES[item.id];
  if (!recipe) return null;
  const times = samplesFor(item.id, dur).map(u => +(u * dur).toFixed(5));
  const phases = samplesFor(item.id, dur);
  const poses = phases.map(u => recipe(u) || { bones: {} });
  // Force loop seam: last pose equals first.
  poses[poses.length - 1] = recipe(0) || { bones: {} };

  const tracks = idle.tracks.map((src) => {
    const name = src.name;
    const n = valueSize(src);
    const base = rest[name];
    const bone = name.replace(/\.(quaternion|position|scale)$/, '');
    const kind = name.endsWith('.quaternion') ? 'q' : name.endsWith('.position') ? 'p' : 's';
    const values = [];
    for (const pose of poses) {
      if (kind === 'q') {
        const eul = poseFor(pose, bone);
        values.push(...applyDelta(base, eul));
      } else if (kind === 'p' && bone === 'DEF-hips' && pose.hipsP) {
        values.push(base[0] + pose.hipsP[0], base[1] + pose.hipsP[1], base[2] + pose.hipsP[2]);
      } else {
        values.push(...base);
      }
    }
    if (kind === 'q') return new THREE.QuaternionKeyframeTrack(name, times, values);
    if (n === 3) return new THREE.VectorKeyframeTrack(name, times, values);
    return src.clone();
  });
  const clip = new THREE.AnimationClip(emoteClipName(item.id), dur, tracks);
  return clip;
}

export function installEmoteClips(lib) {
  if (!lib || !lib.clips) return lib;
  if (lib._emotesReady) return lib;
  for (const item of EMOTE_ITEMS) {
    if (item.useClip) continue;
    const name = emoteClipName(item.id);
    if (lib.clips[name]) continue;
    const clip = buildClip(lib, item);
    if (clip) lib.clips[name] = clip;
  }
  lib._emotesReady = true;
  return lib;
}

export function clipFromPoseFrames(lib, id, frames, opts = {}) {
  const idle = lib.clips && lib.clips.Idle_Loop;
  if (!idle || !frames || !frames.length) return null;
  const rest = {};
  for (const tr of idle.tracks) rest[tr.name] = restValue(tr);
  const vary = Math.max(0, Math.min(0.35, opts.vary || 0));
  const sorted = frames.slice().sort((a, b) => a.t - b.t);
  const t0 = sorted[0].t, t1 = sorted[sorted.length - 1].t || t0 + 1;
  const dur = Math.max(0.2, t1 - t0);
  const scaleT = vary ? (1 + (vary * 0.15 - vary * 0.075)) : 1;
  const times = sorted.map(f => +(((f.t - t0) * scaleT)).toFixed(5));
  if (times[times.length - 1] < dur * scaleT) times[times.length - 1] = +(dur * scaleT).toFixed(5);
  const angleK = vary ? (1 + (vary * 0.2 - vary * 0.1)) : 1;
  const tracks = idle.tracks.map((src) => {
    const name = src.name;
    const n = valueSize(src);
    const base = rest[name];
    const bone = name.replace(/\.(quaternion|position|scale)$/, '');
    const kind = name.endsWith('.quaternion') ? 'q' : name.endsWith('.position') ? 'p' : 's';
    const values = [];
    for (const f of sorted) {
      const raw = poseFor(f, bone);
      const spec = raw && !Array.isArray(raw) ? raw : (raw && Array.isArray(raw) ? { e: raw } : null);
      if (kind === 'q') {
        if (spec && spec.q) values.push(spec.q[0], spec.q[1], spec.q[2], spec.q[3]);
        else if (spec && spec.e) values.push(...applyDelta(base, [spec.e[0] * angleK, spec.e[1] * angleK, spec.e[2] * angleK]));
        else values.push(...base);
      } else if (kind === 'p' && bone === 'DEF-hips' && f.hipsP) {
        values.push(base[0] + f.hipsP[0], base[1] + f.hipsP[1], base[2] + f.hipsP[2]);
      } else {
        values.push(...base);
      }
    }
    if (kind === 'q') return new THREE.QuaternionKeyframeTrack(name, times, values);
    if (n === 3) return new THREE.VectorKeyframeTrack(name, times, values);
    return src.clone();
  });
  return new THREE.AnimationClip(emoteClipName(id), times[times.length - 1] || dur, tracks);
}

export function registerTrackedEmote(lib, item, frames, opts = {}) {
  if (!item || !item.id) return null;
  if (!EMOTE_ITEMS.some(x => x.id === item.id)) {
    EMOTE_ITEMS.push({ id: item.id, cat: item.cat || 'dances', label: item.label || item.id, loop: item.loop !== false, tracked: true });
  }
  installEmoteClips(lib);
  const clip = clipFromPoseFrames(lib, item.id, frames, opts);
  if (clip && lib && lib.clips) lib.clips[emoteClipName(item.id)] = clip;
  return clip;
}

export function startEmote(P, id, hooks = {}) {
  if (!P) return false;
  const item = itemById(id);
  if (!item) return false;
  try { installEmoteClips(P.lib); } catch (e) { /* clips */ }
  const name = playNameOf(item);
  if (!name || !P.act || !P.act(name)) return false;
  P._emote = name;
  P._emoteId = id;
  P._onEmoteStop = hooks.onStop || P._onEmoteStop || null;
  P.play(name, { fade: 0.18, force: P.curName !== name });
  if (hooks.onStart) try { hooks.onStart(item); } catch (e) { /* hook */ }
  return true;
}

export function stopEmote(P, reason) {
  if (!P || !P._emote) return false;
  const id = P._emoteId;
  P._emote = '';
  P._emoteId = '';
  const cb = P._onEmoteStop;
  P._onEmoteStop = null;
  if (cb) try { cb(reason || '', id); } catch (e) { /* hook */ }
  return true;
}

export function isEmoting(P) { return !!(P && P._emote); }
