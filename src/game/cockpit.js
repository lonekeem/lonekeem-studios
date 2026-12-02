// First-person driving cockpit: dashboard, instruments, and a steering wheel
// that turns with input. Used for Kenney cars/trucks in Story and town.
// The driven vehicle's exterior body is hidden while the cockpit is on so
// opaque windows don't block the view; a hood and A-pillars stand in for the cabin.
import * as THREE from 'three';

const CABOVER = new Set(['van', 'boxtruck', 'semi', 'military', 'ambulance', 'delivery']);

function std(c, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: extra.roughness ?? .7, metalness: extra.metalness ?? .05, ...extra });
}

function paintMat(color) {
  return std(color || '#7a2218', { roughness: .45, metalness: .15 });
}

export function isCabover(kind) {
  return CABOVER.has(kind);
}

function dashMap() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const ctx = c.getContext('2d');
  const g1 = ctx.createLinearGradient(0, 0, 0, 256);
  g1.addColorStop(0, '#3a342e'); g1.addColorStop(.45, '#2c2824'); g1.addColorStop(1, '#1c1a18');
  ctx.fillStyle = g1; ctx.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 9000; i++) {
    const n = Math.random(), w = 1 + Math.random() * 2.4;
    ctx.fillStyle = `rgba(${40 + n * 50},${34 + n * 40},${28 + n * 32},${0.08 + n * 0.18})`;
    ctx.fillRect(Math.random() * 1024, Math.random() * 256, w, 1);
  }
  ctx.strokeStyle = '#8a7a62'; ctx.setLineDash([5, 6]); ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(16, 28); ctx.lineTo(1008, 28); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(16, 228); ctx.lineTo(1008, 228); ctx.stroke();
  ctx.setLineDash([]);
  const gauge = (x, y, r, label) => {
    ctx.fillStyle = '#0a0d10'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    const ring = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    ring.addColorStop(0, '#1a2430'); ring.addColorStop(1, '#0a0e12');
    ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c4b8a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = 2;
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * 0.75 + i * (Math.PI * 1.5 / 10);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
      ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#c8e0ec'; ctx.font = 'bold 18px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r * 0.42);
  };
  gauge(300, 140, 68, 'MPH');
  gauge(460, 148, 48, 'FUEL');
  // radio / slot
  ctx.fillStyle = '#141618'; ctx.fillRect(560, 110, 220, 64);
  ctx.strokeStyle = '#6a6560'; ctx.lineWidth = 2; ctx.strokeRect(560, 110, 220, 64);
  ctx.fillStyle = '#2a4a3a'; ctx.fillRect(572, 124, 120, 16);
  ctx.fillStyle = '#3a3e44';
  for (const x of [710, 738, 766]) { ctx.beginPath(); ctx.arc(x, 148, 9, 0, 7); ctx.fill(); }
  // vent slats
  for (const x of [80, 900]) {
    ctx.fillStyle = '#1a1c1e'; ctx.fillRect(x, 100, 70, 56);
    ctx.fillStyle = '#4a4e52';
    for (let i = 0; i < 5; i++) ctx.fillRect(x + 6, 108 + i * 9, 58, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function makeCockpit(kind = 'sedan', bodyColor = '#7a2218') {
  const cab = isCabover(kind);
  const g = new THREE.Group(); g.name = 'cockpit'; g.visible = false;
  const M = {
    dash: std('#2c2824', { roughness: .62, metalness: .08, map: dashMap() }),
    vinyl: std('#2a2420', { roughness: .85 }),
    plastic: std('#2a2c30', { roughness: .6, metalness: .08 }),
    chrome: std('#c8ccd0', { roughness: .28, metalness: .7 }),
    wheel: std('#2a2a2e', { roughness: .55, metalness: .08, emissive: '#151518', emissiveIntensity: .25 }),
    glass: new THREE.MeshBasicMaterial({ color: '#9ec4d4', transparent: true, opacity: .05, depthWrite: false }),
    paint: paintMat(bodyColor),
    needle: new THREE.MeshBasicMaterial({ color: '#e8e0c8' }),
    glow: new THREE.MeshBasicMaterial({ color: '#8fd0ff' }),
    red: new THREE.MeshBasicMaterial({ color: '#ff5a3a' }),
  };

  // Floor / tunnel
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.28, .04, cab ? 1.15 : 1.35), M.vinyl);
  floor.position.set(0, 0.22, cab ? 0.05 : 0.15); g.add(floor);
  const tunnel = new THREE.Mesh(new THREE.BoxGeometry(.16, .1, cab ? .9 : 1.1), M.vinyl);
  tunnel.position.set(0, 0.3, cab ? 0.05 : 0.15); g.add(tunnel);

  // Seats stay behind the camera so their backs are not the main interior
  const seat = (x) => {
    const s = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(.42, .08, .44), M.vinyl);
    base.position.set(0, 0.36, -0.22); s.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(.42, .52, .08), M.vinyl);
    back.position.set(0, 0.64, -0.44); back.rotation.x = -0.12; s.add(back);
    s.position.x = x; g.add(s); return s;
  };
  seat(-0.36); seat(0.36);

  // Slim, low dashboard so a level look keeps the road in the top two-thirds of the frame
  const dashH = cab ? 0.16 : 0.14;
  const dashZ = cab ? 0.78 : 0.92;
  const dashY = cab ? 0.66 : 0.64;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.26, dashH, .28), M.dash);
  dash.position.set(0, dashY, dashZ); dash.rotation.x = 0.16; g.add(dash);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.22, .03, .12), M.vinyl);
  brow.position.set(0, dashY + 0.08, dashZ - 0.04); g.add(brow);

  const speedN = null, fuelN = null;

  // Steering column + wheel. Tilt is ~22° from vertical (top of the rim away
  // from the driver) so a level look sees a real wheel face, not a flat sliver.
  const col = new THREE.Group(); col.name = 'column';
  // Smaller, lower wheel so the road and vehicles ahead stay clear above the rim
  col.position.set(-0.36, cab ? 0.62 : 0.60, cab ? dashZ - 0.32 : dashZ - 0.34);
  col.rotation.x = -1.22; g.add(col);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.022, .028, .36, 8), M.plastic);
  shaft.position.set(0, -0.16, 0); col.add(shaft);
  const wheel = makeWheel(M); wheel.name = 'steerWheel';
  wheel.position.set(0, 0, 0); col.add(wheel);

  // Thin A-pillars at the edges of the driver's view. No roof header — it sat
  // across the top of the frame and crossed the minimap and objective bar.
  const pillar = (x, lean) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(.026, 0.58, .026), M.paint);
    p.position.set(x, 1.10, dashZ + (cab ? 0.16 : 0.24));
    p.rotation.x = -0.20; p.rotation.z = lean; g.add(p);
  };
  // Local +X draws on the left of the screen (camera vs cockpit X is mirrored). 1.08 keeps the left post fully in frame; -1.78 brings the right post to the right edge.
  pillar(-1.78, -0.10); pillar(1.08, 0.10);
  // Door sills / side ledges
  for (const x of [-0.64, 0.64]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(.06, .18, cab ? 1.0 : 1.2), M.paint);
    sill.position.set(x, 0.5, 0.1); g.add(sill);
  }

  // Hood (or a short cab-over nose) so you still see "your" vehicle
  if (cab) {
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.2, .14, .32), M.paint);
    nose.position.set(0, 0.58, dashZ + 0.42); g.add(nose);
  } else {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.22, .05, 1.15), M.paint);
    hood.position.set(0, 0.54, dashZ + 0.92); hood.rotation.x = 0.06; g.add(hood);
    for (const x of [-0.5, 0.5]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(.28, .08, .7), M.paint);
      f.position.set(x, 0.54, dashZ + 0.78); g.add(f);
    }
  }

  // Optional faint windshield (very transparent, no depth write)
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), M.glass);
  ws.position.set(0, 1.18, dashZ + (cab ? 0.16 : 0.22));
  ws.rotation.x = -0.28; ws.renderOrder = 2; g.add(ws);

  // Camera eye (US left-hand seat)
  const eye = new THREE.Object3D(); eye.name = 'cockpit-eye';
  // High enough that a level look clears the dash and hood; the rim stays in the lower quarter.
  eye.position.set(-0.36, cab ? 1.28 : 1.24, cab ? -0.10 : -0.08);
  g.add(eye);

  g.userData.wheel = wheel;
  g.userData.speedN = speedN;
  g.userData.fuelN = fuelN;
  g.userData.paint = M.paint;
  g.userData.kind = kind;
  g.userData.eye = eye;
  return g;
}

function makeWheel(M) {
  const g = new THREE.Group();
  // ~63% of the v1.9.127 radius so the wheel no longer covers the road ahead
  const R = 0.138, tube = 0.018;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 10, 32), M.wheel);
  rim.rotation.x = Math.PI / 2; g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .032, 14), M.chrome);
  hub.rotation.x = Math.PI / 2; g.add(hub);
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .034, 14), M.plastic);
  horn.rotation.x = Math.PI / 2; g.add(horn);
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(.019, .125, .012), M.wheel);
    sp.position.set(0, 0.066, 0);
    const wrap = new THREE.Group(); wrap.rotation.z = i * (Math.PI * 2 / 3); wrap.add(sp); g.add(wrap);
  }
  // Torus lies in XY after the rim tilt; steer is rotation around Z (the column axis).
  return g;
}

export function tintCockpit(cockpit, color) {
  if (!cockpit || !cockpit.userData.paint) return;
  cockpit.userData.paint.color.set(color || '#7a2218');
}

export function updateCockpit(cockpit, o = {}) {
  if (!cockpit) return;
  const w = cockpit.userData.wheel;
  const steer = o.steer || 0; // positive = left, matching town cars
  if (w) w.rotation.z = steer * 0.85;
  const sp = Math.max(0, Math.min(1, (o.speed || 0) / 22));
  const fu = Math.max(0, Math.min(1, o.fuel == null ? .7 : o.fuel));
  if (cockpit.userData.speedN) cockpit.userData.speedN.rotation.z = -0.9 + sp * 1.8;
  if (cockpit.userData.fuelN) cockpit.userData.fuelN.rotation.z = -0.9 + fu * 1.8;
}

export function cockpitEyeWorld(cockpit, out) {
  const eye = cockpit && (cockpit.userData.eye || cockpit.getObjectByName('cockpit-eye'));
  if (!eye) return null;
  eye.updateWorldMatrix(true, false);
  return eye.getWorldPosition(out || new THREE.Vector3());
}

/** Hide exterior body/windows so the opaque cabin doesn't fill the lens. Keep wheels and lights. */
export function setCabinHidden(root, hidden) {
  if (!root) return;
  const under = (o, name) => { let p = o; while (p) { if (p.name === name) return true; p = p.parent; } return false; };
  root.traverse((o) => {
    if (under(o, 'cockpit')) return;
    // Hide head/tail lenses too: their bright emissive backs read as a floating
    // white rectangle above the hood in first-person. Beam/tail *groups* have
    // userData.lt, but their child meshes do not and were already hidden here.
    const n = o.name || '';
    if (/^wheel-/.test(n) || n === 'spare') return;
    if (o.name === 'interior' || under(o, 'interior')) { if (o.name === 'interior') o.visible = !hidden; return; }
    if (o.isMesh) {
      if (o.userData._ckVis === undefined) o.userData._ckVis = o.visible;
      o.visible = hidden ? false : o.userData._ckVis;
    }
  });
}

export function attachCockpit(root, kind, color) {
  if (!root) return null;
  let c = root.getObjectByName('cockpit');
  if (!c) {
    c = makeCockpit(kind || 'sedan', color);
    const co = root.userData && root.userData.cockpit; if (co) c.position.set(co.x || 0, co.y || 0, co.z || 0); // AQG-99: semi cab sits higher than the car-sized interior
    root.add(c);
  } else if (color) tintCockpit(c, color);
  return c;
}

export function setCockpitOn(root, on, kind, color) {
  if (!root) return null;
  const c = attachCockpit(root, kind, color);
  c.visible = !!on;
  setCabinHidden(root, !!on);
  return c;
}
