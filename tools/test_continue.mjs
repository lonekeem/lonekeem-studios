import { defaultSave, hasStoryProgress } from '../src/game/data.js';
let fail = 0;
const ok = (n, p, x) => { if (!p) fail++; console.log(p ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };
ok('fresh save has no Continue', hasStoryProgress(defaultSave()) === false);
ok('null has no Continue', hasStoryProgress(null) === false);
ok('step 0 without played hides Continue (the old bug case if not marked)', hasStoryProgress({ v: 3, step: 0, ch: 1 }) === false);
ok('played on chapter 1 step 0 shows Continue', hasStoryProgress({ v: 3, step: 0, ch: 1, played: true }) === true);
ok('step > 0 shows Continue', hasStoryProgress({ v: 3, step: 2, ch: 1 }) === true);
ok('mid-chapter ck shows Continue', hasStoryProgress({ v: 3, step: 0, ch: 1, ck: { step: 0, x: 10, z: 10 } }) === true);
ok('later chapter shows Continue', hasStoryProgress({ v: 3, step: 0, ch: 3 }) === true);
ok('finished story shows Continue', hasStoryProgress({ v: 3, step: 0, ch: 1, done: true }) === true);
if (fail) { console.error('FAILED', fail); process.exit(1); }
console.log('CONTINUE UNIT OK');
