import { chromium, devices } from 'playwright';
const URL = 'http://127.0.0.1:4483/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-features=ServiceWorker'] });
const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { const at = Date.now() - 86400000; localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', voices: false, music: 0, sfxVol: 0 })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at })); localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Keem', createdAt: at, updatedAt: at })); });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('ERR', e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
const r = await page.evaluate(async () => {
  document.body.classList.add('mptown');
  const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; Kc.saveKeemCustom(L);
  const tw = await import('/src/mp/town/town.js');
  await tw.enterTown({ look: L, solo: true, local: true, room: 'probe-' + Date.now(), onExit: () => {} });
  const THREE = await import('/node_modules/three/build/three.module.js');
  const T = window.__mpTown; const W = T.W; const { heightAt } = await import('/src/mp/town/ring3.js');
  W.streamWilds = () => {}; for (const w of W.wilds) W.buildWildZone(w.id);
  for (const w of W.wilds) w.group.visible = true;
  W.root.updateMatrixWorld(true);
  // terrain meshes = vertexColors + flatShading meshes in wild groups (hills + rocks)
  const hillMeshes = [];
  for (const w of W.wilds) w.group.traverse(o => { if (o.isMesh && o.material && o.material.flatShading && o.material.vertexColors) hillMeshes.push(o); });
  const rc = new THREE.Raycaster(); const down = new THREE.Vector3(0, -1, 0);
  const out = []; let n = 0;
  for (const rd of W.wildRoads) {
    const ew = (rd.x1 - rd.x0) >= (rd.z1 - rd.z0);
    const len = ew ? rd.x1 - rd.x0 : rd.z1 - rd.z0;
    for (let t = 0; t <= len; t += 4) for (const side of [-0.8, 0, 0.8]) {
      const x = ew ? rd.x0 + t : (rd.x0 + rd.x1) / 2 + side * (rd.x1 - rd.x0) / 2;
      const z = ew ? (rd.z0 + rd.z1) / 2 + side * (rd.z1 - rd.z0) / 2 : rd.z0 + t;
      const y = heightAt(W, x, z); if (y < 0.3) continue; n++;
      rc.set(new THREE.Vector3(x, 200, z), down); let h = null; try { h = rc.intersectObjects(hillMeshes.filter(m => m.geometry && m.geometry.attributes.position), false)[0]; } catch (e) {}
      const sy = h ? h.point.y : 0;
      out.push({ x: Math.round(x), z: Math.round(z), road: +y.toFixed(2), surf: +sy.toFixed(2), d: +(y - sy).toFixed(2) });
    }
  }
  const above = out.filter(o => o.d > 0.15), buried = out.filter(o => o.d < -0.3);
  return { n, above: above.length, buried: buried.length, maxAbove: above.sort((a, b) => b.d - a.d).slice(0, 12), maxBuried: buried.sort((a, b) => a.d - b.d).slice(0, 12), hills: W.hills.length, hm: hillMeshes.length };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
