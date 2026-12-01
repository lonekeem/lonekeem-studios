import { chromium } from 'playwright';
const views = [[4.2, 1.0, 5.6], [-5.5, 1.4, -4.2], [7, 1.0, 0.01], [0.01, 6.5, 0.5]];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 900, height: 500 } });
p.on('pageerror', e => console.log('ERR', e.message));
for (const t of [0, 1]) {
  await p.goto(`http://127.0.0.1:4483/tools/sc_view.html?t=${t}&v=${encodeURIComponent(JSON.stringify(views))}`);
  await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  for (let i = 0; i < views.length; i++) { await p.evaluate(i => window.shot(i), i); await p.locator('#c').screenshot({ path: `/workspace/atq-aqg83-proof/sc-${t}-${i}.png` }); }
}
await b.close(); console.log('ok');
