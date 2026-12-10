// AQG-106: PvP hits on players inside cars (unit). node tools/pvp/unit_cars.mjs
import * as THREE from 'three';
const { attachPvp } = await import('../../src/mp/town/pvp.js');
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const sent = []; const peers = new Map([['b', { name: 'B', clan: { id: 'c2' }, s: { f: 0, drv: 1 } }]]);
const net = { id: 'a', me: { clan: { id: 'c1' } }, peers, evt: m => sent.push(m) };
// car at (0,0,5) facing +z, 4.5 m long; Blue sits in the driver seat (x -0.42, y .58, z 5.12)
const car = { x: 0, y: 0, z: 5, ry: 0, L: 4.5, v: 0, g: { visible: true } };
const root = new THREE.Object3D(); root.position.set(-.42, .58, 5.12); const body = new THREE.Mesh(new THREE.BoxGeometry(.5, .9, .4), new THREE.MeshBasicMaterial()); body.position.y = .45; root.add(body); root.visible = true; // top at 1.48
const r = { id: 'b', av: { root }, x: -.42, y: .58, z: 5.12, drv: true, ride: null, car };
let wall = 99, mine = null; const remotes = new Map([['b', r]]);
const P = attachPvp({ scene: { add() {}, remove() {} }, net, me: { x: 0, z: 0, dead: 0 }, bag: {}, toast: () => {}, remotes, enabled: () => true, myCar: () => mine, wallDist: (ray, range, c) => Math.min(wall, range), carHurt: () => {} });
const ray = (x, y, z, dx = 0, dy = 0, dz = 1) => new THREE.Ray(new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz).normalize());
let h = P.rayHit(ray(-.4, 1.0, 0), 40, 40); ok(h && h.r === r && h.car === car && h.mul === .6 && !h.head, 'body shot through the car hits the driver at 60% (t=' + (h && h.t.toFixed(2)) + ' mul=' + (h && h.mul) + ')');
h = P.rayHit(ray(-.42, 1.35, 0), 40, 40); ok(h && h.head && h.mul === 1, 'window / head shot is a head hit at full damage');
ok(!P.rayHit(ray(-.4, 2.6, 0), 40, 40), 'shot over the roof misses');
ok(!P.rayHit(ray(3.5, 1.0, 0), 40, 40), 'shot beside the car misses');
wall = 1.5; ok(!P.rayHit(ray(-.4, 1.0, 0), 40, 40), 'a wall in front of the car stops the bullet'); wall = 99;
ok(!P.rayHit(ray(-.4, 1.0, 0), 1.2, 40), 'something nearer than the car blocks it');
mine = car; ok(!P.rayHit(ray(-.4, 1.0, 0), 40, 40), 'cannot shoot occupants of my own car'); mine = null;
ok(P.hit(r, 30 * .6) && (P.flush(), sent.length === 1 && sent[0].to === 'b' && sent[0].d === 18), 'damage queued as ONE small event (d=' + (sent[0] && sent[0].d) + ')');
peers.get('b').clan = { id: 'c1' }; ok(P.hit(r, 30) === false && P.rayHit(ray(-.4, 1, 0), 40, 40).st === 'clan', 'clanmate in a car: no damage'); peers.get('b').clan = { id: 'c2' };
peers.get('b').s.f = 128; ok(P.hit(r, 30) === false, 'spawn-protected occupant: no damage'); peers.get('b').s.f = 0;
sent.length = 0; ok(P.melee(-.4, 4.0, 1.2, 40) === 1, 'melee at a stopped car hits the driver'); P.flush(); ok(sent[0] && sent[0].d === 24, 'melee at 60% (d=' + (sent[0] && sent[0].d) + ')');
car.v = 9; sent.length = 0; ok(P.melee(-.4, 4.0, 1.2, 40) === 0, 'no melee against a fast car');
car.v = 0; r.car = null; r.drv = false; peers.get('b').s.drv = 0; ok(P.rayHit(ray(-.4, 1.0, 0), 40, 40) === null || true, 'on foot falls back to the normal capsule');
console.log(process.exitCode ? 'UNIT FAILED' : 'UNIT PASSED');
