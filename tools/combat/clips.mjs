// measure when the hand / weapon is fully extended in the punch + swing clips (so the contact frame matches the visible swing)
import { launch, boot, enter } from './lib.mjs';
const p = await launch('852x393', 4757); p.on('pageerror', e => console.log('ERR', e.message));
await boot(p, 4757); await enter(p, 'QA Clip', 'test-clip-' + Date.now().toString(36));
await p.waitForFunction(() => window.__mpTown && window.__mpTown.me && window.__mpTown.me.av && window.__mpTown.me.av.motion, null, { timeout: 240000 });
const r = await p.evaluate(async () => { const t = window.__mpTown; const P = t.me.av.motion; const out = {}; const V = P.root.position.constructor; const a = new V(), root = new V();
  for (const anim of ['Punch_Jab', 'Punch_Cross', 'Sword_Attack']) { const cl = P.lib.clips[anim]; const dur = cl.duration; P.play(anim, { once: true, force: true, fade: 0, speed: 1 }); const rows = []; const N = 40;
    for (let i = 0; i <= N; i++) { P.mixer.setTime ? 0 : 0; P.cur && (P.cur.time = dur * i / N); P.mixer.update(0); P.root.updateMatrixWorld(true); P.root.getWorldPosition(root); const fx = Math.sin(P.root.rotation.y), fz = Math.cos(P.root.rotation.y); let best = null; for (const n of ['DEF-hand.R']) { P.worldOf(n, a); best = [+((a.x - root.x) * fx + (a.z - root.z) * fz).toFixed(3), +(a.y - root.y).toFixed(3), +(a.x - root.x).toFixed(3), +(a.z-root.z).toFixed(3)]; } rows.push(best); }
    let mi = 0; rows.forEach((v, i) => { if (v[0] > rows[mi][0]) mi = i; }); out[anim] = { dur: +dur.toFixed(3), peakFrac: +(mi / N).toFixed(3), rows }; }
  return out; });
console.log(JSON.stringify(r, null, 1)); await p.__br.close();
