import { chromium, devices } from 'playwright';
export const URL = process.env.ATQ_URL || 'http://127.0.0.1:4631/';
export async function launch(W = 844, H = 390) {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1');
      localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
      localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
      localStorage.setItem('atq.welcome.v1', JSON.stringify({ claimed: 1, at: Date.now() }));
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 })); }
  });
  return { b, ctx };
}
export async function toTitle(p) {
  for (let i = 0; i < 120; i++) {
    const t = await p.evaluate(() => { document.getElementById('gateSkip')?.click(); const w = document.getElementById('btnWarn'); if (w && !w.closest('.hidden')) w.click(); for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip for now') b.click(); const c = document.getElementById('lgClose'); if (c && c.offsetParent) c.click(); document.querySelector('#tutSkip')?.click(); const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden') && window.__atqCos); }).catch(() => false);
    if (t) return true; await p.waitForTimeout(400);
  } return false;
}
