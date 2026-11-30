// Heap category snapshot at title and in town (Practice Alone only). No real lobby.
import { chromium } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4190/';
const OUT = process.argv[2] || '/workspace/atq-133-mem';
const LABEL = process.argv[3] || 'snap';
fs.mkdirSync(OUT, { recursive: true });

function classifySrc() {
  return function classify(tag) {
    const mb = (n) => (n ? +(n / 1048576).toFixed(2) : 0);
    const bytesOfAttr = (attr) => {
      if (!attr || !attr.array) return 0;
      return attr.array.byteLength || (attr.array.length * (attr.array.BYTES_PER_ELEMENT || 4));
    };
    const geoBytes = (g) => {
      if (!g) return 0;
      let n = 0;
      if (g.attributes) for (const k in g.attributes) n += bytesOfAttr(g.attributes[k]);
      if (g.index) n += bytesOfAttr(g.index);
      if (g.morphAttributes) {
        for (const k in g.morphAttributes) {
          const arr = g.morphAttributes[k] || [];
          for (const a of arr) n += bytesOfAttr(a);
        }
      }
      return n;
    };
    const imgBytes = (img) => {
      if (!img) return 0;
      if (img.data && img.data.byteLength) return img.data.byteLength;
      const w = img.width || 0, h = img.height || 0;
      if (w && h) return w * h * 4;
      return 0;
    };
    const texBytes = (t) => {
      if (!t) return 0;
      if (t.userData && t.userData.cpuDropped) return 0;
      const img = t.image || (t.source && t.source.data);
      if (!img) return 0;
      if (img.data && img.data.byteLength) return img.data.byteLength;
      if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) return imgBytes(img);
      if (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas) return imgBytes(img);
      if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement && img.src) return imgBytes(img);
      if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) return imgBytes(img);
      return 0;
    };

    const seenT = new Set(), seenM = new Set();
    const cats = {
      geoUnique: 0, geoSharedCount: 0, instanced: 0, meshes: 0,
      texCpu: 0, texCount: 0, canvasTex: 0, canvasBytes: 0,
      audioDecoded: 0, audioCount: 0, audioPending: 0,
      nav: 0,
    };
    const geoUses = new Map();

    const walkObj = (root) => {
      if (!root || !root.traverse) return;
      root.traverse((o) => {
        if (o.isInstancedMesh) cats.instanced++;
        if (o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isLine || o.isPoints) cats.meshes++;
        if (o.geometry) geoUses.set(o.geometry, (geoUses.get(o.geometry) || 0) + 1);
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of mats) {
          if (!m || seenM.has(m)) continue;
          seenM.add(m);
          for (const k in m) {
            const v = m[k];
            if (v && v.isTexture && !seenT.has(v)) {
              seenT.add(v);
              const b = texBytes(v);
              cats.texCpu += b;
              cats.texCount++;
              const img = v.image || (v.source && v.source.data);
              if (img && (img instanceof HTMLCanvasElement || (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas))) {
                cats.canvasTex++;
                cats.canvasBytes += b;
              }
            }
          }
        }
      });
    };

    const town = window.__mpTown;
    const game = window.__atq && window.__atq.game;
    if (town) {
      walkObj(town.scene || town.S);
      const W = town.W || town.world;
      const n = W && W.nav;
      if (n) {
        for (const k of ['cnt', 'dist', 'q', 'cost', 'visit', 'flow']) {
          const a = n[k];
          if (a && a.byteLength) cats.nav += a.byteLength;
        }
      }
    }
    if (game) {
      walkObj(game.scene);
      if (game.lib && game.lib.gltf) walkObj(game.lib.gltf.scene);
      if (game.lib && game.lib.rigs) {
        for (const k in game.lib.rigs) {
          const r = game.lib.rigs[k];
          if (r && r.scene) walkObj(r.scene);
          else if (r) walkObj(r);
        }
      }
    }

    for (const [g, uses] of geoUses) {
      let b = 0;
      if (g.attributes) for (const k in g.attributes) b += bytesOfAttr(g.attributes[k]);
      if (g.index) b += bytesOfAttr(g.index);
      cats.geoUnique += b;
      if (uses > 1) cats.geoSharedCount++;
    }

    const aud = (window.__atq && window.__atq.audio) || (game && game.audio);
    const addBuf = (b) => {
      if (!b || !b.length || !b.sampleRate) return;
      cats.audioCount++;
      cats.audioDecoded += b.length * b.numberOfChannels * 4;
    };
    if (aud) {
      if (aud.bufs) for (const k in aud.bufs) addBuf(aud.bufs[k]);
      if (aud._tbuf) for (const k in aud._tbuf) addBuf(aud._tbuf[k]);
      if (aud.noiseBuf) addBuf(aud.noiseBuf);
      if (aud.white) addBuf(aud.white);
      if (aud.verb && aud.verb.buffer) addBuf(aud.verb.buffer);
      if (aud._sfxRest) cats.audioPending = aud._sfxRest.length;
      if (aud.loading) cats.audioPending += Object.keys(aud.loading).length;
    }

    try { if (typeof gc === 'function') gc(); } catch (e) {}
    const mem = (performance && performance.memory) || {};
    const info = town && town.renderer && town.renderer.info;
    const r2 = game && game.renderer && game.renderer.info;
    const zones = ((town && (town.W || town.world) && (town.W || town.world).wilds) || []).map(w => ({
      id: w.id, built: !!w.built, vis: !!(w.group && w.group.visible), kids: w.group ? w.group.children.length : 0,
    }));

    return {
      tag,
      heap: mem.usedJSHeapSize || null,
      heapMB: mb(mem.usedJSHeapSize),
      catsMB: {
        geoUnique: mb(cats.geoUnique),
        texCpu: mb(cats.texCpu),
        canvasTex: mb(cats.canvasBytes),
        audioDecoded: mb(cats.audioDecoded),
        nav: mb(cats.nav),
        accounted: mb(cats.geoUnique + cats.texCpu + cats.audioDecoded + cats.nav),
      },
      counts: {
        geo: geoUses.size, geoShared: cats.geoSharedCount, instanced: cats.instanced, meshes: cats.meshes,
        tex: cats.texCount, canvasTex: cats.canvasTex,
        audio: cats.audioCount, audioPending: cats.audioPending,
        town: !!town, game: !!game, gameParked: !!(game && game._parked),
        glGeo: info && info.memory ? info.memory.geometries : (r2 && r2.memory && r2.memory.geometries),
        glTex: info && info.memory ? info.memory.textures : (r2 && r2.memory && r2.memory.textures),
        uaPhone: /iPhone|Android|iPad/i.test(navigator.userAgent),
        texDrop: window.__atqTexDrop || null,
        gameLoading: !!(window.__atq && window.__atq.gameLoading),
        navCell: town && town.W && town.W.nav && town.W.nav.cell,
      },
      zones,
    };
  };
}

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--disable-http-cache'],
});
const ctx = await b.newContext({
  viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: IPHONE_UA, serviceWorkers: 'block',
});
await ctx.addInitScript(() => {
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1995, agreedVersion: 1, accepted: 1, year: 1995, v: 1 }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'med', vol: 0.2, music: 0.2, voices: false, gore: false }));
  localStorage.setItem('atq.tut.seen', '1');
});
await ctx.route(/supabase\.co/, route => route.abort());
const p = await ctx.newPage();
p.setDefaultTimeout(180000);
const errs = [];
p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
const goto = URL + (URL.includes('?') ? '&' : '?') + 'atq=mem';
await p.goto(goto, { waitUntil: 'domcontentloaded', timeout: 180000 });

const t0 = Date.now();
while (Date.now() - t0 < 25000) {
  if (await p.locator('#title:not(.hidden)').isVisible().catch(() => false)) break;
  if (await p.locator('#btnWarn').count() && await p.locator('#btnWarn').isVisible().catch(() => false)) await p.locator('#btnWarn').click().catch(() => {});
  await p.locator('#studio').click({ timeout: 1500 }).catch(() => {});
  const skip = p.locator('#gateSkip, .iv-skip');
  if (await skip.count() && await skip.first().isVisible().catch(() => false)) await skip.first().click({ timeout: 2000 }).catch(() => {});
  await p.waitForTimeout(250);
}
await p.waitForSelector('#title:not(.hidden)', { timeout: 20000 });
console.log('title visible');
await p.waitForTimeout(2500);
const title = await p.evaluate(classifySrc(), 'title');
console.log('title', JSON.stringify({ heapMB: title.heapMB, cats: title.catsMB, counts: title.counts }));

const entered = await p.evaluate(async () => {
  try {
    const already = !!window.__mpTown;
    if (window.__atq && window.__atq.enterPracticeTown) {
      await window.__atq.enterPracticeTown();
    } else {
      const tw = await import('/src/mp/town/town.js');
      await tw.enterTown({ solo: true, local: true, look: { name: 'Keem' } });
    }
    const nav = window.__mpTown && window.__mpTown.W && window.__mpTown.W.nav;
    return {
      ok: true, already, has:  !!window.__mpTown,
      texDrop: window.__atqTexDrop || null,
      navCell: nav && nav.cell, navW: nav && nav.W,
      navKeys: nav ? Object.getOwnPropertyNames(nav).slice(0, 12) : null,
      ua: navigator.userAgent.slice(0, 80),
    };
  } catch (e) { return { ok: false, err: String(e && e.message || e).slice(0, 240) }; }
});
console.log('entered', entered);
await p.waitForTimeout(2500);
const spawn = await p.evaluate(classifySrc(), 'town-spawn');
console.log('spawn', JSON.stringify({ heapMB: spawn.heapMB, cats: spawn.catsMB, counts: spawn.counts, zones: spawn.zones }));

const out = { label: LABEL, url: goto, title, entered, spawn, errs };
fs.writeFileSync(`${OUT}/${LABEL}.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ label: LABEL, titleMB: title.heapMB, spawnMB: spawn.heapMB, titleCats: title.catsMB, spawnCats: spawn.catsMB, entered, errs }, null, 2));
await b.close();
process.exit(0);
