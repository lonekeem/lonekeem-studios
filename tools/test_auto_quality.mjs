import { autoQuality, PRESETS, pixelRatioFor, resolveQuality, QUAL_IDS } from '../src/game/quality.js';

const mm = (coarse) => (q) => ({ matches: q.includes('pointer:coarse') ? !!coarse : false });
const cases = [
  { name: 'desktop 8 cores 8GB', want: 'ultra', info: { nav: { deviceMemory: 8, hardwareConcurrency: 8 }, win: { devicePixelRatio: 2 }, matchMedia: mm(false) } },
  { name: 'desktop 6 cores', want: 'high', info: { nav: { deviceMemory: 8, hardwareConcurrency: 6 }, win: { devicePixelRatio: 2 }, matchMedia: mm(false) } },
  { name: 'desktop 4 cores', want: 'med', info: { nav: { deviceMemory: 4, hardwareConcurrency: 4 }, win: { devicePixelRatio: 1 }, matchMedia: mm(false) } },
  { name: 'iphone-like 6 cores dpr3 no mem', want: 'high', info: { nav: { hardwareConcurrency: 6 }, win: { devicePixelRatio: 3 }, matchMedia: mm(true) } },
  { name: 'flagship phone 8GB 8 cores', want: 'ultra', info: { nav: { deviceMemory: 8, hardwareConcurrency: 8 }, win: { devicePixelRatio: 3 }, matchMedia: mm(true) } },
  { name: 'typical android 4GB 8 little cores? 4GB 8 cores', want: 'med', info: { nav: { deviceMemory: 4, hardwareConcurrency: 8 }, win: { devicePixelRatio: 2.5 }, matchMedia: mm(true) } },
  { name: 'mid phone 6GB 6 cores', want: 'high', info: { nav: { deviceMemory: 6, hardwareConcurrency: 6 }, win: { devicePixelRatio: 2.5 }, matchMedia: mm(true) } },
  { name: 'weak 2GB 4 cores', want: 'low', info: { nav: { deviceMemory: 2, hardwareConcurrency: 4 }, win: { devicePixelRatio: 2 }, matchMedia: mm(true) } },
  { name: 'weak 2 cores', want: 'low', info: { nav: { deviceMemory: 4, hardwareConcurrency: 2 }, win: { devicePixelRatio: 2 }, matchMedia: mm(true) } },
];
let fail = 0;
for (const c of cases) {
  const got = autoQuality(c.info);
  const pass = got === c.want;
  if (!pass) fail++;
  console.log(pass ? 'OK  ' : 'FAIL', c.name, '->', got, 'want', c.want);
}
if (!PRESETS.ultra || !PRESETS.low || QUAL_IDS.includes('ultra') === false) { console.log('FAIL presets'); fail++; }
else console.log('OK  presets include ultra');
const r = resolveQuality({ qual: 'ultra' });
if (r.Q.name !== 'ultra' || r.auto) { console.log('FAIL resolve ultra', r); fail++; }
else console.log('OK  resolve ultra');
const a = resolveQuality({ qual: 'auto' });
if (a.auto !== true || !PRESETS[a.id]) { console.log('FAIL resolve auto', a); fail++; }
else console.log('OK  resolve auto ->', a.id);
if (fail) { process.exit(1); }
console.log('AUTO QUALITY UNIT TESTS OK');
