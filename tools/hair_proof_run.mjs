// usage: node tools/hair_proof_run.mjs <port> <outdir> <spec.json>   spec: [{file, rows:[...], views:[[yaw,mode]]}]
import { chromium } from 'playwright'; import fs from 'fs';
const [PORT, OUT, SPEC] = process.argv.slice(2); const spec = JSON.parse(fs.readFileSync(SPEC, 'utf8')); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || /WebGL|GL_/.test(m.text())) errs.push(m.text()); });
await p.route(/supabase\.co/, r => r.abort());
await p.goto(`http://127.0.0.1:${PORT}/tools/hair_proof.html`); await p.waitForFunction(() => window.__HP, null, { timeout: 120000 });
const st = await p.evaluate(() => window.__HP.error || 'ok'); if (st !== 'ok') { console.log(st); process.exit(1); }
for (const s of spec) { const url = await p.evaluate(([rows, views, cw, ch]) => window.__HP.renderSheet(rows, views, cw, ch), [s.rows, s.views, s.cw || 300, s.ch || 340]); fs.writeFileSync(`${OUT}/${s.file}.png`, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', s.file); }
console.log('HP errs', JSON.stringify(await p.evaluate(() => window.__HP.errs))); console.log('console errs', JSON.stringify(errs)); await b.close();
