import {
  autoQuality, PRESETS, resolveQuality, QUAL_IDS, parseQualParam,
  applyQualBoot, deviceCaps, budgetQuality, pixelBudget, markRendererBoot,
  readBootPending, clearRendererBoot, BOOT_KEY, pixelRatioFor, shadowMapFor,
  markContextLost, readContextLost, clearContextLost, bootIsStable, STABLE_MS,
  phoneHidesUltra,
} from '../src/game/quality.js';
import { heartbeatBootClear } from '../src/game/glRecover.js';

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

ok('iphone Auto never picks Ultra', autoQuality(iphone) !== 'ultra', autoQuality(iphone));
ok('pixel7 Auto never picks Ultra', autoQuality(pixel7) !== 'ultra', autoQuality(pixel7));
ok('desktop strong can still pick Ultra', autoQuality(desktop) === 'ultra', autoQuality(desktop));
ok('phoneHidesUltra iPhone', phoneHidesUltra(deviceCaps(iphone)) === true);
ok('phoneHidesUltra desktop', phoneHidesUltra(deviceCaps(desktop)) === false);

const iU = budgetQuality(PRESETS.ultra, deviceCaps(iphone));
const iH = budgetQuality(PRESETS.high, deviceCaps(iphone));
ok('iphone Ultra buffer under 2.6M', iU._budgetPx <= 2.6e6 + 1, { px: iU._budgetPx, pr: iU._pr, max: iU._maxPx });
ok('iphone Ultra pr stays at or under 1.5', iU._pr <= 1.5, { u: iU._pr, h: iH._pr });
ok('iphone High pr stays at or under 1.5', iH._pr <= 1.5, { pr: iH._pr, sm: iH.shadowMap, post: iH.post, samples: iH.samples });
ok('iphone Ultra MSAA off (phone memory cap)', iU.samples === 0, iU.samples);
ok('iphone Ultra no double AA', iU.aa === false);
ok('iphone Ultra shadow <= 1024', iU.shadowMap <= 1024, iU.shadowMap);
ok('iphone Ultra aniso <= 4', iU.aniso <= 4, iU.aniso);
ok('iphone Ultra vegetation capped', iU.trees <= 400 && iU.grass <= 8000, { trees: iU.trees, grass: iU.grass });
ok('iphone Ultra AO off (tight mem)', iU.ao === false, iU.ao);
ok('iphone High vegetation capped', iH.trees <= 520 && iH.grass <= 12000, { trees: iH.trees, grass: iH.grass });
ok('iphone High shadow <= 1024', iH.shadowMap <= 1024, iH.shadowMap);
ok('iphone High uses Medium-level memory (pr <= 1.25, shadow 512)', iH._pr <= 1.25 && iH.shadowMap <= 512 && iH.maxZ <= 10 && !iH.post, { pr: iH._pr, sm: iH.shadowMap, maxZ: iH.maxZ });
ok('iphone High still labeled high', iH.name === 'high', iH.name);


const pU = budgetQuality(PRESETS.ultra, deviceCaps(pixel7));
ok('pixel7 Ultra buffer under 3.0M', pU._budgetPx <= 3.0e6 + 1, { px: pU._budgetPx, pr: pU._pr, max: pU._maxPx });
ok('pixel7 Ultra shadow <= 1024', pU.shadowMap <= 1024, pU.shadowMap);
ok('pixel7 Ultra samples 0 (no MSAA on phones)', pU.samples === 0, pU.samples);
ok('pixel7 Ultra aniso <= 4', pU.aniso <= 4, pU.aniso);
ok('pixel7 Ultra vegetation capped', pU.trees <= 400 && pU.grass <= 8000, { trees: pU.trees, grass: pU.grass });
const pH = budgetQuality(PRESETS.high, deviceCaps(pixel7));
ok('pixel7 High uses Medium-level memory (pr <= 1.25, shadow 512)', pH._pr <= 1.25 && pH.shadowMap <= 512 && pH.maxZ <= 10 && !pH.post, { pr: pH._pr, sm: pH.shadowMap, maxZ: pH.maxZ });
ok('pixel7 High still labeled high', pH.name === 'high', pH.name);

const wU = budgetQuality(PRESETS.ultra, deviceCaps(weakAnd));
ok('2GB Android pr cap tight', wU._pr <= 1.5 && wU._budgetPx <= 1.6e6 + 1, { pr: wU._pr, px: wU._budgetPx, sm: wU.shadowMap, s: wU.samples });
ok('2GB Android samples 0', wU.samples === 0, wU.samples);

const dU = budgetQuality(PRESETS.ultra, deviceCaps(desktop));
ok('desktop Ultra keeps full pr 2 (dpr 2) and 4096 shadows / 8x MSAA', dU._pr >= 2 && dU.shadowMap === 4096 && dU.samples === 8, { pr: dU._pr, sm: dU.shadowMap, s: dU.samples });
ok('desktop Ultra keeps full vegetation', dU.trees === 720 && dU.grass === 24000, { trees: dU.trees, grass: dU.grass });

const mem = {};
const LS = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const hold = globalThis.localStorage;
Object.defineProperty(globalThis, 'localStorage', { value: LS, configurable: true });

clearRendererBoot();
clearContextLost();
const S1 = { qual: 'ultra' };
const r1 = applyQualBoot(S1, () => {}, '?atq=cache&q=low', desktop);
ok('?q=low with ?atq= saves low', r1.qual === 'low' && S1.qual === 'low' && r1.source === 'url', r1);
ok('?q=low does not set a launch flag before the renderer starts', !readBootPending(), readBootPending());

clearRendererBoot();
markRendererBoot('ultra');
ok('pending stores ultra', readBootPending() && readBootPending().qual === 'ultra', readBootPending());
const S2 = { qual: 'ultra' };
const r2 = applyQualBoot(S2, () => {}, '', desktop);
ok('desktop crash on Ultra steps down to High and saves', r2.qual === 'high' && S2.qual === 'high' && r2.source === 'crash' && /High/.test(r2.toast || ''), r2);

markRendererBoot('high');
const S3 = { qual: 'high' };
const r3 = applyQualBoot(S3, () => {}, '', desktop);
ok('desktop crash on High steps to Medium', r3.qual === 'med', r3);

markRendererBoot('med');
const S4 = { qual: 'med' };
ok('desktop crash on Medium steps to Low', applyQualBoot(S4, () => {}, '', desktop).qual === 'low');

markRendererBoot('low');
const S5 = { qual: 'low' };
const r5 = applyQualBoot(S5, () => {}, '', desktop);
ok('crash on Low stays Low (no loop)', r5.qual === 'low' && S5.qual === 'low', r5);

clearRendererBoot();
clearContextLost();
const S6 = { qual: 'ultra' };
const r6 = applyQualBoot(S6, () => {}, '?q=high', desktop);
ok('url wins over a stale crash flag', r6.qual === 'high' && r6.source === 'url', r6);

clearRendererBoot();
clearContextLost();
const S7 = { qual: 'ultra' };
const r7 = applyQualBoot(S7, () => {}, '', iphone);
ok('iPhone saved Ultra migrates to Medium', r7.qual === 'med' && S7.qual === 'med' && r7.source === 'migrate', r7);
ok('iPhone migrate toast mentions Medium', /Medium/.test(r7.toast || ''), r7.toast);

clearRendererBoot();
clearContextLost();
const S7b = { qual: 'ultra' };
const r7b = applyQualBoot(S7b, () => {}, '', pixel7);
ok('Pixel saved Ultra migrates to Medium', r7b.qual === 'med' && r7b.source === 'migrate', r7b);

clearRendererBoot();
markRendererBoot('ultra');
const S8 = { qual: 'ultra' };
const r8 = applyQualBoot(S8, () => {}, '', iphone);
ok('iPhone crash on Ultra steps one tier to High', r8.qual === 'high' && r8.source === 'crash', r8);

markRendererBoot('high');
const S9 = { qual: 'high' };
const r9 = applyQualBoot(S9, () => {}, '', iphone);
ok('iPhone crash on High steps to Medium', r9.qual === 'med' && r9.source === 'crash', r9);

markRendererBoot('med');
const S10 = { qual: 'med' };
ok('iPhone crash on Medium steps to Low', applyQualBoot(S10, () => {}, '', iphone).qual === 'low');

clearRendererBoot();
clearContextLost();
markContextLost('ultra');
const S11 = { qual: 'ultra' };
const r11 = applyQualBoot(S11, () => {}, '', iphone);
ok('iPhone context-loss of Ultra steps one tier to High', r11.qual === 'high' && r11.source === 'crash', r11);
ok('context-loss flag is cleared after recovery', !readContextLost());

clearRendererBoot();
clearContextLost();
markRendererBoot('med');
ok('boot is not stable immediately', bootIsStable() === false);
heartbeatBootClear();
ok('heartbeat leaves the launch flag in the first 20s', !!readBootPending());
ok('STABLE_MS is ~20s', STABLE_MS === 20000, STABLE_MS);


clearRendererBoot({ ok: false });
clearContextLost();
LS.removeItem('atq137_qual_restore');
LS.removeItem('atq_qual_ok');
LS.removeItem('atq_qual_prev');
// Legacy ident / pre-renderer flag (no renderer:1) must not step down.
LS.setItem('atq_boot_pending', JSON.stringify({ qual: 'med', t: Date.now() }));
const Sident = { qual: 'med' };
const rIdent = applyQualBoot(Sident, () => {}, '', iphone);
ok('ident-era boot flag does not step Medium down to Low', rIdent.qual === 'med' && Sident.qual === 'med' && rIdent.source === 'ident', rIdent);
ok('ident-era boot flag is cleared', !readBootPending());

clearRendererBoot({ ok: false });
clearContextLost();
LS.removeItem('atq137_qual_restore');
LS.removeItem('atq_qual_ok');
const Srest = { qual: 'low' };
const rRest = applyQualBoot(Srest, () => {}, '', iphone);
ok('one-time restore lifts a false Low back to Medium', rRest.qual === 'med' && Srest.qual === 'med' && rRest.source === 'restore', rRest);

markRendererBoot('high');
ok('markRendererBoot records renderer:1', !!(readBootPending() && readBootPending().renderer === 1), readBootPending());

if (hold) Object.defineProperty(globalThis, 'localStorage', { value: hold, configurable: true });

if (fail) { console.error('FAILED', fail); process.exit(1); }
console.log('UNIT TESTS OK');
