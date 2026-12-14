// Ground follow that does not walk through walls.
// A blocked step slides along one axis. If the pet is stuck or too far behind, it
// blinks to a clear spot beside the owner (never through the wall along the way).

export function angLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function heelOf(o, side = 1.35, back = 0.2) {
  const ry = o.ry || 0;
  const sx = Math.sin(ry), cx = Math.cos(ry);
  const ss = Math.sin(ry + Math.PI / 2), cs = Math.cos(ry + Math.PI / 2);
  return { x: o.x - sx * back + ss * side, z: o.z - cx * back + cs * side };
}

export function shoulderOf(o) {
  const ry = o.ry || 0;
  const sx = Math.sin(ry), cx = Math.cos(ry);
  const ss = Math.sin(ry + Math.PI / 2), cs = Math.cos(ry + Math.PI / 2);
  return {
    x: o.x - sx * 0.12 + ss * 0.34,
    z: o.z - cx * 0.12 + cs * 0.34,
    y: (o.y || 0) + 1.46,
  };
}

export function flyOf(o, side = 1.25) {
  const ry = o.ry || 0;
  const ss = Math.sin(ry + Math.PI / 2), cs = Math.cos(ry + Math.PI / 2);
  return { x: o.x + ss * side, z: o.z + cs * side, y: (o.y || 0) + 1.62 };
}

/** Put the pet on a clear ring around the owner. Falls back to the owner's own feet. */
export function catchUp(p, o, solid) {
  const ry = o.ry || 0;
  const tries = [[Math.PI, 1.15], [2.2, 1.25], [-2.2, 1.25], [1.15, 1.3], [-1.15, 1.3], [0.45, 1.45], [-0.45, 1.45], [Math.PI / 2, 1.05], [-Math.PI / 2, 1.05]];
  for (let i = 0; i < tries.length; i++) {
    const da = tries[i][0], d = tries[i][1];
    const x = o.x + Math.sin(ry + da) * d;
    const z = o.z + Math.cos(ry + da) * d;
    if (!solid || !solid(x, z)) {
      p.x = x; p.z = z; p.y = o.y || 0; p.stuck = 0; p.ry = ry;
      return true;
    }
  }
  p.x = o.x; p.z = o.z; p.y = o.y || 0; p.stuck = 0; p.ry = ry;
  return false;
}

function face(p, ux, uz, dt) {
  p.ry = angLerp(p.ry || 0, Math.atan2(ux, uz), Math.min(1, dt * 8));
}

/** Step toward tx,tz. Returns remaining distance. Never moves into solid. */
export function stepToward(p, tx, tz, dt, speed, solid) {
  const dx = tx - p.x, dz = tz - p.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.08) { p.stuck = 0; return 0; }
  const step = Math.min(dist, Math.max(0, speed) * dt);
  const ux = dx / dist, uz = dz / dist;
  const nx = p.x + ux * step, nz = p.z + uz * step;
  if (!solid || !solid(nx, nz)) { p.x = nx; p.z = nz; p.stuck = 0; face(p, ux, uz, dt); return dist - step; }
  if (!solid(p.x + ux * step, p.z)) { p.x += ux * step; p.stuck = (p.stuck || 0) * 0.4; face(p, ux, uz, dt); return dist; }
  if (!solid(p.x, p.z + uz * step)) { p.z += uz * step; p.stuck = (p.stuck || 0) * 0.4; face(p, ux, uz, dt); return dist; }
  p.stuck = (p.stuck || 0) + dt;
  return dist;
}
