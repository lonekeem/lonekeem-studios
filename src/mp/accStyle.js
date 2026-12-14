// Style Pack accessories (bag slot): a tactical chest rig with harness straps + pouches. Builder-based like the other bags (shared look, tiny triangle count, built only when worn).
import * as THREE from 'three';
import { BAG } from './acc.js';
BAG.chestrig = function (B, c) {
  const y = c.P.Spine01.y + .1, zf = c.torsoZ(y) + .014, zb = c.torsoZ(y, true) - .012, ny = c.P.neck.y;
  B.add(new THREE.BoxGeometry(.25, .17, .022), 'a', [0, y + .015, zf + .004]); // chest panel
  for (const s of [-1, 0, 1]) { B.add(new THREE.BoxGeometry(.068, .062, .034), 'b', [s * .082, y - .035, zf + .026]); B.add(new THREE.BoxGeometry(.07, .014, .036), 'a', [s * .082, y - .006, zf + .027]); } // 3 pouches + flaps
  B.add(new THREE.BoxGeometry(.05, .045, .026), 'b', [-.07, y + .075, zf + .02]); B.add(new THREE.BoxGeometry(.05, .045, .026), 'b', [.07, y + .075, zf + .02]); // small top pockets
  for (const s of [-1, 1]) B.tube([[s * .085, y + .09, zf], [s * .075, ny - .012, c.torsoZ(ny - .02) + .006], [s * .07, ny - .02, (zf + zb) / 2 - .02], [s * .07, y + .04, zb]], .0125, 'a', false, 20, 5); // shoulder straps
  B.add(new THREE.BoxGeometry(.2, .03, .014), 'a', [0, y - .1, zb]); B.add(new THREE.BoxGeometry(.2, .03, .014), 'a', [0, y - .1, zf]); // waist band
};
