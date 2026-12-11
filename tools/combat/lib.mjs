// shared harness for the combat-feel proofs (private test room, Supabase blocked: nothing leaves the box, no lobby, no scores)
import { chromium, devices } from 'playwright';
export const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=ServiceWorker', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'];
const INIT = () => { const at = Date.now() - 86400000; if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', 1); localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', music: 0, hudv2: false, ctlRev: 3 })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at })); localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'QA Proof', createdAt: at, updatedAt: at })); }
  const bcs = []; window.BroadcastChannel = class { constructor(n) { this.name = String(n); this.onmessage = null; this._l = []; bcs.push(this); } postMessage(d) { if (!this.closed && window.__relayOut) window.__relayOut(this.name, JSON.stringify(d)); } close() { this.closed = true; } addEventListener(t, f) { if (t === 'message') this._l.push(f); } removeEventListener(t, f) { this._l = this._l.filter(x => x !== f); } };
  window.__relayIn = (n, str) => { const d = JSON.parse(str); for (const c of bcs) if (!c.closed && c.name === n) { const ev = { data: d }; try { c.onmessage && c.onmessage(ev); } catch (e) { console.error(e); } for (const f of c._l) try { f(ev); } catch (e) { console.error(e); } } };
};
export async function launch(VP, PORT, otherOf) {
  const [W, H] = VP.split('x').map(Number);
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS });
  const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, r => r.abort());
  await ctx.exposeFunction('__relayOut', (n, str) => { const o = otherOf && otherOf(); if (o) o.evaluate(([n, str]) => window.__relayIn && window.__relayIn(n, str), [n, str]).catch(() => {}); });
  await ctx.addInitScript(INIT);
  const p = await ctx.newPage(); p.__br = br; return p;
}
export async function boot(p, PORT) {
  await p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => { const t = document.getElementById('title'); return t && getComputedStyle(t).display !== 'none' && !t.classList.contains('hidden'); }, null, { timeout: 240000 }).catch(() => console.log('title wait timed out'));
  await p.waitForTimeout(2500);
}
export const enter = (p, name, room, clan) => p.evaluate(async ({ room, name, clan }) => { document.getElementById('gateSkip')?.click(); document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = name; const tw = await import('/src/mp/town/town.js'); tw.enterTown({ look: L, room, clan, onExit: () => {} }); }, { room, name, clan });
