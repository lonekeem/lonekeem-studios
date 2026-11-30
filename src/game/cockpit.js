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

export function makeCockpit(kind = 'sedan', bodyColor = '#7a2218') {
  const cab = isCabover(kind);
  const g = new THREE.Group(); g.name = 'cockpit'; g.visible = false;
  const M = {
    dash: std('#1c1e22', { roughness: .72 }),
    vinyl: std('#2a2420', { roughness: .85 }),
    plastic: std('#2a2c30', { roughness: .6, metalness: .08 }),
    chrome: std('#c8ccd0', { roughness: .28, metalness: .7 }),
    wheel: std('#2a2a2e', { roughness: .55, metalness: .08, emissive: '#151518', emissiveIntensity: .25 }),
    glass: new THREE.MeshStandardMaterial({ color: '#9ec4d4', transparent: true, opacity: .08, roughness: .05, metalness: .1, depthWrite: false }),
    paint: paintMat(bodyColor),
    needle: new THREE.MeshBasicMaterial({ color: '#e8e0c8' }),
    glow: new THREE.MeshBasicMaterial({ color: '#8fd0ff' }),
    red: new THREE.MeshBasicMaterial({ color: '#ff5a3a' }),
  };

  // Floor / tunnel
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.28, .04, cab ? 1.15 : 1.35), M.vinyl);
  floor.position.set(0, 0.22, cab ? 0.05 : 0.15); g.add(floor);
  const tunnel = new THREE.Mesh(new THREE.BoxGeometry(.16, .1, cab ? .9 : 1.1), M.dash);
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

  // Dashboard sits just beyond the wheel so the cluster reads behind the rim
  const dashH = cab ? 0.26 : 0.22;
  const dashZ = cab ? 0.70 : 0.82;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.26, dashH, .30), M.dash);
  dash.position.set(0, 0.78, dashZ); dash.rotation.x = 0.22; g.add(dash);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.22, .04, .14), M.dash);
  brow.position.set(0, 0.88, dashZ - 0.04); g.add(brow);

  const cluster = new THREE.Group(); cluster.position.set(-0.36, 0.82, dashZ - 0.10); g.add(cluster);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(.40, .12, .04), M.plastic);
  cluster.add(bezel);
  const gauge = (x, glow) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(.05, 20), glow ? M.glow : M.needle);
    disc.position.set(x, 0, 0.022); cluster.add(disc);
    const n = new THREE.Mesh(new THREE.BoxGeometry(.006, .042, .004), M.red);
    n.position.set(x, 0.008, 0.026); n.rotation.z = -0.6; cluster.add(n);
    return n;
  };
  const speedN = gauge(-0.08, true);
  const fuelN = gauge(0.08, false);
  cluster.userData.speedN = speedN; cluster.userData.fuelN = fuelN;

  for (const x of [-0.08, 0.14]) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(.1, .04, .03), M.plastic);
    v.position.set(x, 0.80, dashZ - 0.14); g.add(v);
  }
  const radio = new THREE.Mesh(new THREE.BoxGeometry(.16, .04, .03), M.plastic);
  radio.position.set(0.04, 0.70, dashZ - 0.14); g.add(radio);

  // Steering column + wheel. Tilt is ~22° from vertical (top of the rim away
  // from the driver) so a level look sees a real wheel face, not a flat sliver.
  const col = new THREE.Group(); col.name = 'column';
  // Smaller, lower wheel so the road and vehicles ahead stay clear above the rim
  col.position.set(-0.36, cab ? 0.74 : 0.72, cab ? dashZ - 0.28 : dashZ - 0.30);
  col.rotation.x = -1.18; g.add(col);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.022, .028, .36, 8), M.plastic);
  shaft.position.set(0, -0.16, 0); col.add(shaft);
  const wheel = makeWheel(M); wheel.name = 'steerWheel';
  wheel.position.set(0, 0, 0); col.add(wheel);

  // Thin A-pillars at the edges of the driver's view. No roof header — it sat
  // across the top of the frame and crossed the minimap and objective bar.
  const pillar = (x, lean) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(.026, 0.58, .026), M.paint);
    p.position.set(x, 1.02, dashZ + (cab ? 0.16 : 0.24));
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
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.2, .16, .35), M.paint);
    nose.position.set(0, 0.72, dashZ + 0.42); g.add(nose);
  } else {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.22, .06, 1.15), M.paint);
    hood.position.set(0, 0.72, dashZ + 0.85); hood.rotation.x = 0.04; g.add(hood);
    // simple fender humps
    for (const x of [-0.5, 0.5]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(.28, .1, .7), M.paint);
      f.position.set(x, 0.7, dashZ + 0.7); g.add(f);
    }
  }

  // Optional faint windshield (very transparent, no depth write)
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), M.glass);
  ws.position.set(0, 1.12, dashZ + (cab ? 0.16 : 0.22));
  ws.rotation.x = -0.28; ws.renderOrder = 2; g.add(ws);

  // Camera eye (US left-hand seat)
  const eye = new THREE.Object3D(); eye.name = 'cockpit-eye';
  // Above and behind the wheel so a level look keeps the rim in the lower third,
  // with the road and any cars ahead clearly visible above it.
  eye.position.set(-0.36, cab ? 1.12 : 1.08, cab ? -0.02 : 0.00);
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
  const R = 0.157, tube = 0.020;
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
    if (o.userData && o.userData.lt) return;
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
