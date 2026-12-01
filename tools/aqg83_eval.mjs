// usage: node tools/aqg83_eval.mjs file.js  — boots the solo town and evaluates the file body (async fn, gets T)
import { chromium } from 'playwright';
import { readFileSync } from 'fs';
const code = readFileSync(process.argv[2], 'utf8');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-features=ServiceWorker'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, serviceWorkers: 'block' });
await ctx.addInitScript((q) => { const at = Date.now() - 86400000; localStorage.setItem('atq3.settings', JSON.stringify({ qual: q, voices: false, music: 0, sfxVol: 0 })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at })); localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at })); }, process.env.Q || 'med');
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERR', e.message)); page.on('console', m => { if (process.env.LOG) console.log('C', m.type(), m.text().slice(0, 200)); });
await page.goto('http://127.0.0.1:4483/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.evaluate(async () => { document.body.classList.add('mptown'); const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L); const tw = await import('/src/mp/town/town.js'); await tw.enterTown({ look: L, solo: true, local: true, room: 'ev-' + Date.now(), onExit: () => {} }); });
await page.waitForFunction(() => !!(window.__mpTown && window.__mpTown.me), null, { timeout: 120000 });
const r = await page.evaluate(`(async () => { const T = window.__mpTown; ${code} })()`);
console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
await b.close();
