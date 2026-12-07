import * as THREE from 'three';
const { dropList, sameClan, attachPvp } = await import('/workspace/atq-pvp/src/mp/town/pvp.js');
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
ok(sameClan({ id: 'a' }, { id: 'a' }) && !sameClan({ id: 'a' }, { id: 'b' }) && !sameClan(null, null) && !sameClan({ id: null }, { id: null }), 'sameClan');
const d = dropList({ cash: 500, pistol: 1, revolver: 1, ammo_light: 30, food: 2, bat: 1, bogus: 3 }, ['pistol', 'bat']);
ok(JSON.stringify(d) === JSON.stringify([{ id: 'ammo_light', n: 30 }, { id: 'food', n: 2 }, { id: 'revolver', n: 1 }]), 'dropList ' + JSON.stringify(d));
// ray hit vs a fake remote standing at (0,0,5)
const root = new THREE.Object3D(); root.position.set(0, 0, 5); root.visible = true;
const peers = new Map([['b', { name: 'B', clan: { id: 'c2' }, s: { f: 0 } }]]);
const net = { id: 'a', me: { clan: { id: 'c1' } }, peers, evt: m => sent.push(m) }; const sent = [];
const P = attachPvp({ scene: { add() {}, remove() {} }, net, me: { x: 0, z: 0, dead: 0 }, bag: {}, toast: () => {}, remotes: new Map([['b', { id: 'b', av: { root } }]]), enabled: () => true });
const body = new THREE.Ray(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)); const h1 = P.rayHit(body, 50); ok(h1 && !h1.head && Math.abs(h1.t - 4.58) < .1, 'body hit t=' + (h1 && h1.t.toFixed(2)));
const head = new THREE.Ray(new THREE.Vector3(0, 1.62, 0), new THREE.Vector3(0, 0, 1)); const h2 = P.rayHit(head, 50); ok(h2 && h2.head, 'head hit');
const miss = new THREE.Ray(new THREE.Vector3(1.2, 1, 0), new THREE.Vector3(0, 0, 1)); ok(!P.rayHit(miss, 50), 'miss beside');
ok(!P.rayHit(body, 3), 'out of range (wall closer)');
ok(P.hit(h1.r, 30) && P.hit(h1.r, 30), 'foe hit queued'); P.flush(); ok(sent.length === 1 && sent[0].d === 60 && sent[0].to === 'b', 'one aggregated event ' + JSON.stringify(sent));
peers.get('b').clan = { id: 'c1' }; ok(P.hit(h1.r, 30) === false && P.stats.blockedClan === 1, 'clanmate blocked'); P.flush(); ok(sent.length === 1, 'nothing sent to clanmate');
peers.get('b').clan = { id: 'c2' }; peers.get('b').s.f = 128; ok(P.rayHit(body, 50).st === 'prot' && P.hit(h1.r, 30) === false, 'spawn-protected target not damaged');
