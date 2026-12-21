// Pets screen: one tap to bring a companion, a name field, in-game cash for the locked ones.
import * as THREE from 'three';
import { previewRendererOpts, guardPreviewCanvas, disposeRenderer, acquireOverlayGL, releaseOverlayGL } from '../game/glRecover.js';
import { PETS } from '../game/pets/catalog.js';
import { equippedPet, petName, ownsPet, setPetName, equipPet, buyPet, cashNow } from '../game/pets/save.js';
import { makePet } from '../game/pets/mesh.js';
import { onPetModelLoaded } from '../game/pets/petModels.js'; // MESHY pets: redraw cards when pt_dog / pt_cat arrive

const $ = (s, r) => (r || document).querySelector(s);
let root = null, cssOn = false, nameTimer = 0;
const shots = new Map();
// [camera distance, look height] per pet, so every card frames its animal the same size.
const PREVIEW = { dog: [1.44, 0.38], cat: [1.05, 0.34], crow: [1.02, 0.22], raccoon: [1.25, 0.34], pig: [1.33, 0.36], husky: [1.44, 0.38], bunny: [1.13, 0.34], turtle: [0.94, 0.2], parrot: [0.94, 0.3], fox: [1.25, 0.4], goat: [1.48, 0.46], panda: [1.40, 0.4] };

function money(n) { return '$' + (n | 0).toLocaleString('en-US'); }

function ensureCss() {
  if (cssOn) return;
  cssOn = true;
  const st = document.createElement('style');
  st.id = 'atqPetsCss';
  st.textContent = [
    '#atqPets{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;gap:8px;padding:10px 14px 12px;background:linear-gradient(180deg,#102018 0%,#07110c 100%);color:#e7f6ec;font-family:system-ui,sans-serif}',
    '#atqPets[hidden]{display:none}',
    '#atqPets .top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
    '#atqPets h2{margin:0;font:800 22px/1 system-ui,sans-serif;letter-spacing:.08em}',
    '#atqPets .cash{margin-left:auto;font:700 14px/1 system-ui;color:#d7f5c6;background:rgba(0,0,0,.35);border:1px solid rgba(127,212,154,.45);border-radius:999px;padding:6px 10px}',
    '#atqPets .back{min-height:36px;padding:6px 14px;border-radius:999px;border:1px solid #9be37a;background:#1c6b3a;color:#fff;font:700 14px system-ui}',
    '#atqPets .alone{min-height:36px;padding:6px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06);color:#e7f6ec;font:700 14px system-ui}',
    '#atqPets .alone.on{border-color:#ffd36a;color:#ffd36a}',
    '#atqPets .nameRow{display:flex;align-items:center;gap:8px}',
    '#atqPets label.nm{font:700 13px system-ui;color:#b7d7c4}',
    '#atqPets input{min-height:36px;border-radius:10px;border:1px solid rgba(127,212,154,.45);background:#0c1611;color:#fff;font:600 16px system-ui;padding:4px 10px;width:min(180px,40vw)}',
    '#atqPets .note{margin:0;font:600 13px/1.35 system-ui;color:#b7d7c4}',
    '#atqPets .grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-rows:max-content;align-content:start;gap:8px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding-bottom:6px}',
    '#atqPets .card{display:flex;flex-direction:column;gap:4px;min-width:0;padding:8px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);text-align:center}',
    '#atqPets .card.on{border-color:#9be37a;box-shadow:0 0 0 1px #9be37a inset;background:rgba(40,120,70,.2)}',
    '#atqPets .pic{height:108px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:42px;position:relative;overflow:hidden}',
    '#atqPets .pic.has span{display:none}',
    '#atqPets .pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}',
    '#atqPets .pic img:not([src]){display:none}',
    '#atqPets .card b{font:800 12px/1.15 system-ui;min-height:2.3em}',
    '#atqPets .bl{font:600 11px/1.25 system-ui;color:#c5ddd0;min-height:2.5em}',
    '#atqPets .price{font:800 12px system-ui;color:#d7f5c6}',
    '#atqPets .price.lock{color:#ffd36a}',
    '#atqPets .go{min-height:36px;border-radius:10px;border:0;background:#2f9d55;color:#fff;font:800 13px system-ui;cursor:pointer}',
    '#atqPets .go:disabled{background:#3a4a40;color:#9ab;cursor:default}',
    '#atqPets .go.buy{background:#c9892a}',
    '@media (max-width:720px){#atqPets .grid{grid-template-columns:repeat(3,minmax(0,1fr))}#atqPets .pic{height:84px}#atqPets h2{font-size:18px}}',
  ].join('');
  document.head.appendChild(st);
}

function paintShots() {
  if (!root) return;
  root.querySelectorAll('img[data-pet]').forEach(img => {
    const url = shots.get(img.getAttribute('data-pet'));
    if (url) { img.src = url; const pic = img.parentNode; if (pic && pic.classList) pic.classList.add('has'); }
  });
}

// MESHY pets: a card drawn before the model arrived shows the low-poly pet; redraw it once the model is in.
let _shotTimer = 0;
onPetModelLoaded((kind) => {
  shots.delete(kind === 'dog' ? 'pt_dog' : 'pt_cat');
  if (root && !root.hidden) { clearTimeout(_shotTimer); _shotTimer = setTimeout(() => { if (root && !root.hidden) renderShots(); }, 150); }
});

function renderShots() {
  const need = PETS.filter(p => !shots.has(p.id));
  if (!need.length || typeof document === 'undefined') { paintShots(); return; }
  let renderer = null, canvas = null;
  acquireOverlayGL();
  try {
    canvas = document.createElement('canvas');
    canvas.width = 280; canvas.height = 180;
    renderer = new THREE.WebGLRenderer(previewRendererOpts({ canvas, alpha: true, preserveDrawingBuffer: true }));
    guardPreviewCanvas(canvas);
    renderer.setPixelRatio(1);
    renderer.setSize(280, 180, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fff6ea', '#3d4a3a', 1.7));
    const key = new THREE.DirectionalLight('#fff4e0', 2.1);
    key.position.set(2.2, 3.2, 2.4);
    scene.add(key);
    const cam = new THREE.PerspectiveCamera(28, 280 / 180, 0.05, 20);
    for (let i = 0; i < need.length; i++) {
      const spec = need[i];
      const rig = makePet(spec.mesh);
      rig.root.rotation.y = 0.95;
      try { rig.tick(0.4, spec.bird ? 'perch' : 'idle'); } catch (e) { /* pose */ }
      scene.add(rig.root);
      const v = PREVIEW[spec.mesh] || PREVIEW.dog;
      cam.position.set(v[0] * 0.85, v[0] * 0.42, v[0]);
      cam.lookAt(0, v[1], 0);
      renderer.render(scene, cam);
      shots.set(spec.id, canvas.toDataURL('image/png'));
      scene.remove(rig.root);
      try { rig.dispose(); } catch (e) { /* geo */ }
    }
  } catch (e) {
    console.warn('[pets] preview', e);
  } finally {
    try { if (renderer) disposeRenderer(renderer, canvas); } catch (e) { /* gl */ }
    releaseOverlayGL();
  }
  paintShots();
}

function render() {
  if (!root) return;
  const eq = equippedPet();
  const cash = cashNow();
  const cashEl = $('#petCash', root);
  if (cashEl) cashEl.textContent = 'Cash ' + money(cash);
  const alone = $('#petAlone', root);
  if (alone) alone.classList.toggle('on', !eq);
  const input = $('#petName', root);
  if (input && document.activeElement !== input) {
    input.disabled = !eq;
    input.value = eq ? petName(eq.id) : '';
    input.placeholder = eq ? 'Name' : 'Bring a pet first';
  }
  root.querySelectorAll('.card').forEach(card => {
    const id = card.getAttribute('data-id');
    const spec = PETS.find(p => p.id === id);
    const on = !!(eq && eq.id === id);
    const own = ownsPet(id);
    card.classList.toggle('on', on);
    const price = card.querySelector('.price');
    const btn = card.querySelector('.go');
    if (!spec || !price || !btn) return;
    if (on) { price.textContent = 'With you'; price.className = 'price'; btn.textContent = 'With you'; btn.disabled = true; btn.className = 'go'; }
    else if (own) { price.textContent = spec.price > 0 ? 'Yours' : 'Free'; price.className = 'price'; btn.textContent = 'Bring'; btn.disabled = false; btn.className = 'go'; }
    else if (cash >= spec.price) { price.textContent = money(spec.price); price.className = 'price lock'; btn.textContent = 'Unlock'; btn.disabled = false; btn.className = 'go buy'; }
    else { price.textContent = 'Need ' + money(spec.price); price.className = 'price lock'; btn.textContent = 'Unlock'; btn.disabled = true; btn.className = 'go buy'; }
  });
}

function build() {
  ensureCss();
  const el = document.createElement('div');
  el.id = 'atqPets';
  el.hidden = true;
  el.innerHTML = [
    '<div class="top">',
    '<h2>PETS</h2>',
    '<button type="button" class="alone" id="petAlone">Go alone</button>',
    '<div class="nameRow"><label class="nm" for="petName">Name</label><input id="petName" maxlength="12" autocomplete="off" enterkeyhint="done"></div>',
    '<span class="cash" id="petCash">Cash $0</span>',
    '<button type="button" class="back" id="petBack">Back</button>',
    '</div>',
    '<p class="note">One tap brings them with you in Story and in Quiet Falls. The shepherd barks at zombies and fetches small loot. Everyone else just keeps you company. In-game cash only.</p>',
    '<div class="grid">',
    PETS.map(p => '<article class="card" data-id="' + p.id + '"><div class="pic" style="background:linear-gradient(180deg,' + p.sw[0] + '33,' + p.sw[1] + '22)"><span>' + p.emoji + '</span><img alt="" data-pet="' + p.id + '"></div><b>' + p.name + '</b><div class="bl">' + p.blurb + '</div><div class="price"></div><button type="button" class="go">Bring</button></article>').join(''),
    '</div>',
  ].join('');
  document.body.appendChild(el);
  $('#petBack', el).addEventListener('click', closePets);
  $('#petAlone', el).addEventListener('click', () => { equipPet(null); render(); });
  $('#petName', el).addEventListener('input', () => {
    const eq = equippedPet(); if (!eq) return;
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => { setPetName(eq.id, $('#petName', el).value); }, 180);
  });
  el.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.go');
    if (!btn || btn.disabled) return;
    const card = btn.closest('.card');
    const id = card && card.getAttribute('data-id');
    if (!id) return;
    if (ownsPet(id)) equipPet(id);
    else {
      const r = buyPet(id);
      if (!r.ok && r.why === 'cash') {
        try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('deny'); } catch (e) { /* sfx */ }
      }
    }
    render();
  });
  return el;
}

export function openPets() {
  if (!root) root = build();
  root.hidden = false;
  render();
  renderShots();
}

export function closePets() {
  if (root) root.hidden = true;
}

if (typeof window !== 'undefined') {
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root && !root.hidden) { e.stopPropagation(); closePets(); }
  }, true);
}
