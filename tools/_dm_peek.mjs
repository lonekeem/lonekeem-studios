import { chromium } from 'playwright';
const [w, h] = (process.argv[2] || '852x393').split('x').map(Number);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await ctx.route(/supabase\.co/, r => r.abort()); await ctx.routeWebSocket(/supabase\.co/, ws => ws.close());
await ctx.addInitScript(() => { localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low' })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1 })); localStorage.setItem('atq.tut.seen', '1'); });
const p = await ctx.newPage(); p.setDefaultTimeout(90000);
await p.goto('http://127.0.0.1:4931/', { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 100; i++) { const r = await p.evaluate(() => { for (const id of ['gateSkip', 'tutSkip', 'btnWarn']) { const e = document.getElementById(id); if (e && e.offsetParent) { e.click(); return ''; } } const t = document.getElementById('title'), l = document.getElementById('loading'); return t && !t.classList.contains('hidden') && (!l || l.classList.contains('hidden')) ? 'ok' : ''; }); if (r === 'ok') break; await p.waitForTimeout(400); }
await p.waitForTimeout(800);
await p.screenshot({ path: process.argv[3] || '/home/box/atq-work/atq-dm-avatar-proof/peek.png' });
await b.close();
