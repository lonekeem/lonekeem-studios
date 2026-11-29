import {
  autoQuality, PRESETS, resolveQuality, QUAL_IDS, parseQualParam,
  applyQualBoot, deviceCaps, budgetQuality, pixelBudget, markRendererBoot,
  readBootPending, clearRendererBoot, BOOT_KEY, pixelRatioFor, shadowMapFor,
} from '../src/game/quality.js';

const mm = (coarse) => (q) => ({ matches: q.includes('pointer:coarse') ? !!coarse : false });
const iphone = { ios: true, android: false, phone: true, coarse: true, dpr: 3, cssW: 852, cssH: 393, mem: null, cores: 6, nav: { hardwareConcurrency: 6, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)' }, win: { devicePixelRatio: 3, innerWidth: 852, innerHeight: 393 }, matchMedia: mm(true) };
const pixel7 = { ios: false, android: true, phone: true, coarse: true, dpr: 2.5, cssW: 915, cssH: 412, mem: 8, cores: 8, nav: { deviceMemory: 8, hardwareConcurrency: 8, userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7)' }, win: { devicePixelRatio: 2.5, innerWidth: 915, innerHeight: 412 }, matchMedia: mm(true) };
const weakAnd = { ios: false, android: true, phone: true, coarse: true, dpr: 2, cssW: 720, cssH: 360, mem: 2, cores: 4, nav: { deviceMemory: 2, hardwareConcurrency: 4, userAgent: 'Mozilla/5.0 (Linux; Android 10)' }, win: { devicePixelRatio: 2, innerWidth: 720, innerHeight: 360 }, matchMedia: mm(true) };
const desktop = { ios: false, android: false, phone: false, coarse: false, dpr: 2, cssW: 1920, cssH: 1080, mem: 16, cores: 8, nav: { deviceMemory: 16, hardwareConcurrency: 8, userAgent: 'Mozilla/5.0' }, win: { devicePixelRatio: 2, innerWidth: 1920, innerHeight: 1080 }, matchMedia: mm(false) };

let fail = 0;
const ok = (n, p, x) => { if (!p) fail++; console.log(p ? 'OK  ' : 'FAIL', n, x != null ? JSON.stringify(x) : ''); };

ok('parse q=low', parseQualParam('low') === 'low');
ok('parse q=medium', parseQualParam('medium') === 'med');
ok('parse q=AUTO', parseQualParam('AUTO') === 'auto');
ok('parse junk', parseQualParam('nope') === null);

const iU = budgetQuality(PRESETS.ultra, deviceCaps(iphone));
const iH = budgetQuality(PRESETS.high, deviceCaps(iphone));
ok('iphone Ultra buffer under 2.6M', iU._budgetPx <= 2.6e6 + 1, { px: iU._budgetPx, pr: iU._pr, max: iU._maxPx });
ok('iphone Ultra pr is above High but well under 3', iU._pr > iH._pr && iU._pr <= 2.15, { u: iU._pr, h: iH._pr });
ok('iphone Ultra MSAA <= 2', iU.samples <= 2, iU.samples);
ok('iphone Ultra no double AA', iU.aa === false);
ok('iphone Ultra shadow <= 1024', iU.shadowMap <= 1024, iU.shadowMap);
ok('iphone Ultra aniso <= 8', iU.aniso <= 8, iU.aniso);

const pU = budgetQuality(PRESETS.ultra, deviceCaps(pixel7));
ok('pixel7 Ultra buffer under 3.0M', pU._budgetPx <= 3.0e6 + 1, { px: pU._budgetPx, pr: pU._pr, max: pU._maxPx });
ok('pixel7 Ultra shadow <= 2048', pU.shadowMap <= 2048, pU.shadowMap);
ok('pixel7 Ultra samples <= 4', pU.samples <= 4, pU.samples);
ok('pixel7 Ultra aniso <= 8', pU.aniso <= 8);

const wU = budgetQuality(PRESETS.ultra, deviceCaps(weakAnd));
ok('2GB Android pr cap tight', wU._pr <= 1.5 && wU._budgetPx <= 1.6e6 + 1, { pr: wU._pr, px: wU._budgetPx, sm: wU.shadowMap, s: wU.samples });
ok('2GB Android samples 0', wU.samples === 0, wU.samples);

const dU = budgetQuality(PRESETS.ultra, deviceCaps(desktop));
ok('desktop Ultra keeps full pr 2 (dpr 2) and 4096 shadows / 8x MSAA', dU._pr >= 2 && dU.shadowMap === 4096 && dU.samples === 8, { pr: dU._pr, sm: dU.shadowMap, s: dU.samples });

// crash recovery + url, using a memory localStorage polyfill if needed
const mem = {};
const LS = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const save = { getItem: LS.getItem, setItem: LS.setItem, removeItem: LS.removeItem };
// monkeypatch localStorage for this module's pending helpers by writing through global
const hold = globalThis.localStorage;
Object.defineProperty(globalThis, 'localStorage', { value: LS, configurable: true });

clearRendererBoot();
const S1 = { qual: 'ultra' };
const r1 = applyQualBoot(S1, () => {}, '?atq=cache&q=low');
ok('?q=low with ?atq= saves low', r1.qual === 'low' && S1.qual === 'low' && r1.source === 'url', r1);
ok('?q=low clears pending', !readBootPending());

markRendererBoot('ultra');
ok('pending stores ultra', readBootPending() && readBootPending().qual === 'ultra', readBootPending());
const S2 = { qual: 'ultra' };
const r2 = applyQualBoot(S2, () => {});
ok('crash on Ultra steps down to High and saves', r2.qual === 'high' && S2.qual === 'high' && r2.source === 'crash' && /High/.test(r2.toast || ''), r2);

markRendererBoot('high');
const S3 = { qual: 'high' };
const r3 = applyQualBoot(S3, () => {});
ok('crash on High steps to Medium', r3.qual === 'med', r3);

markRendererBoot('med');
const S4 = { qual: 'med' };
ok('crash on Medium steps to Low', applyQualBoot(S4, () => {}).qual === 'low');

markRendererBoot('low');
const S5 = { qual: 'low' };
const r5 = applyQualBoot(S5, () => {});
ok('crash on Low stays Low (no loop)', r5.qual === 'low' && S5.qual === 'low', r5);

const S6 = { qual: 'ultra' };
const r6 = applyQualBoot(S6, () => {}, '?q=high');
ok('url wins over a stale crash flag', r6.qual === 'high' && r6.source === 'url', r6);

if (hold) Object.defineProperty(globalThis, 'localStorage', { value: hold, configurable: true });

if (fail) { console.error('FAILED', fail); process.exit(1); }
console.log('UNIT TESTS OK');
console.log('iphone Ultra budget', { pr: iU._pr, px: iU._budgetPx, max: iU._maxPx, samples: iU.samples, sm: iU.shadowMap, aniso: iU.aniso, aa: iU.aa });
console.log('iphone High budget', { pr: iH._pr, px: iH._budgetPx, samples: iH.samples, sm: iH.shadowMap });
console.log('pixel7 Ultra budget', { pr: pU._pr, px: pU._budgetPx, max: pU._maxPx, samples: pU.samples, sm: pU.shadowMap, aniso: pU.aniso });
console.log('weak Android Ultra budget', { pr: wU._pr, px: wU._budgetPx, samples: wU.samples, sm: wU.shadowMap });
console.log('desktop Ultra budget', { pr: dU._pr, px: dU._budgetPx, samples: dU.samples, sm: dU.shadowMap });
