import { chromium, devices } from 'playwright';
const URL = 'http://127.0.0.1:4185/';
const INIT = () => {
  const at = Date.now() - 86400000;
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0, hudv2: false, ctlRev: 3 }));
  localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at }));
  localStorage.setItem('atq3_save', JSON.stringify({ v: 3, step: 0, cash: 1000, owned: ['fists'], outfits: ['classic'], cur: 'fists', done: true, ch: 24, maxCh: 24 }));
};
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent });
await ctx.addInitScript(INIT);
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
for (let i=0;i<40;i++){
  const ok=await p.evaluate(()=>{ const s=document.getElementById('gateSkip')||document.querySelector('.iv-skip'); if(s)s.click(); const w=document.getElementById('btnWarn'); if(w&&!w.closest('.hidden'))w.click(); for (const b of document.querySelectorAll('button')) if((b.textContent||'').trim()==='Skip for now')b.click(); const t=document.getElementById('title'); return !!(t&&!t.classList.contains('hidden')); }).catch(()=>false);
  if(ok) break; await p.waitForTimeout(200);
}
await p.evaluate(async()=>{ document.getElementById('title')?.classList.add('hidden'); const tw=await import('/src/mp/town/town.js'); await tw.enterTown({ look:{v:1,name:'Keem',exclusive:'skin.keem_story'}, solo:true, local:true, room:'test-ft-123', onExit:()=>{} }); });
await p.waitForFunction(()=>!!(window.__mpTown&&window.__mpTown.me), null, {timeout:180000});
await p.waitForTimeout(2500);
const r = await p.evaluate(async()=>{
  const T=window.__mpTown; T.setPos(2,4); T.setDay(0.45);
  const samples=[];
  await new Promise(res=>{ let last=performance.now(), n=0; const tick=t=>{ const dt=t-last; last=t; if(n>20) samples.push(dt); n++; if(n>=70) res(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const st=T.stats?T.stats():{};
  const s=samples.filter(x=>x>0&&x<80).sort((a,b)=>a-b);
  const pct=p=>s.length?+s[Math.min(s.length-1,Math.floor(s.length*p))].toFixed(1):null;
  return {n:s.length,p50:pct(.5),p95:pct(.95),dropped:samples.length-s.length,calls:st.calls,tris:st.tris,allMax:+Math.max(...samples).toFixed(1)};
});
console.log('FRAMES', JSON.stringify(r));
await b.close();
