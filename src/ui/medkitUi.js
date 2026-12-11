// AQG-142 Equippable Med kits — shared HUD bits for Story / Survival (game.js) and online Quiet Falls (mp/town/medkit.js).
// Lone Keem Studios — original code. A small heal bar (center, above the prompt line, never over #touch), a soft green screen
// flash when health comes back, and a short rising chime. Nothing here touches the #touch layout.
export const MED = {
  HP: 50,        // one med kit = +50 health (same as the old portrait-tap heal)
  SELF: 1.6,     // seconds the heal runs on yourself (health climbs the whole time; you keep walking / running)
  MATE: 1.8,     // seconds to patch up a teammate
  REACH: 2.8,    // metres: how close a teammate must be to be healed
  KEEP: 4.2,     // metres: the teammate heal cancels if they get further than this mid-heal
};
const CSS = `#medHeal{position:fixed;left:50%;top:30%;transform:translateX(-50%);z-index:11;display:none;align-items:center;gap:8px;padding:5px 12px 6px;border-radius:12px;background:rgba(8,22,14,.78);border:1px solid #5fe08f;color:#eafff1;font:700 12px/1.15 system-ui,sans-serif;text-shadow:0 1px 2px #000;box-shadow:0 0 16px rgba(80,230,140,.3);pointer-events:none;min-width:min(220px,46vw)}
#medHeal.on{display:flex}#medHeal .mhIc{width:22px;height:22px;flex:0 0 22px}#medHeal .mhCol{display:flex;flex-direction:column;gap:4px;flex:1}
#medHeal .mhB{height:7px;border-radius:5px;background:rgba(255,255,255,.16);overflow:hidden}#medHeal .mhB i{display:block;height:100%;width:0;background:linear-gradient(90deg,#3fcf7a,#b6ffcc)}
#medFlash{position:fixed;inset:0;z-index:9;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(90,255,150,0) 45%,rgba(60,230,120,.42) 100%);transition:opacity .5s ease-out}
#medFlash.on{opacity:1;transition:none}`;
export const MED_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true"><path d="M24 14v-4c0-2 1-3 3-3h10c2 0 3 1 3 3v4" fill="none" stroke="#1a1410" stroke-width="3"/><rect x="6" y="14" width="52" height="40" rx="6" fill="#ecebe4" stroke="#1a1410" stroke-width="2"/><path d="M27 22h10v9h9v10h-9v9H27v-9h-9V31h9z" fill="#d42020" stroke="#7a0e0e" stroke-width="1.4"/></svg>';
let ui = null, fl = null, flT = 0;
function ensure() {
  if (typeof document === 'undefined') return false;
  if (!document.getElementById('medCss')) { const st = document.createElement('style'); st.id = 'medCss'; st.textContent = CSS; document.head.appendChild(st); }
  if (!ui || !ui.isConnected) { ui = document.getElementById('medHeal') || document.createElement('div'); ui.id = 'medHeal'; ui.innerHTML = `<span class="mhIc">${MED_ICON}</span><span class="mhCol"><span class="mhT">Healing…</span><span class="mhB"><i></i></span></span>`; if (!ui.isConnected) document.body.appendChild(ui); }
  if (!fl || !fl.isConnected) { fl = document.getElementById('medFlash') || document.createElement('div'); fl.id = 'medFlash'; if (!fl.isConnected) document.body.appendChild(fl); }
  return true;
}
/** k = 0..1, label e.g. "Healing" / "Healing Keem" */
export function medProgress(k, label) { if (!ensure()) return; ui.classList.add('on'); const p = Math.round(Math.max(0, Math.min(1, k)) * 100); ui.querySelector('.mhT').textContent = (label || 'Healing') + ' · ' + p + '%'; ui.querySelector('.mhB i').style.width = p + '%'; }
export function medHide() { if (ui) ui.classList.remove('on'); }
export function medFlash() { if (!ensure()) return; fl.classList.add('on'); clearTimeout(flT); flT = setTimeout(() => { try { fl.classList.remove('on'); } catch (e) { /* dom */ } }, 140); }
/** short rising chime + a cloth rustle (bandage / case unzip). aud = the game's Audio instance (tone / play optional). */
export function medSound(aud, kind) {
  if (!aud) return; try {
    if (kind === 'start') { aud.play && aud.play('cloth', { vol: .5, flat: true }); aud.play && aud.play('cloth', { vol: .35, delay: .25, rate: 1.2, flat: true }); return; }
    if (aud.tone && aud.ctx) [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => { try { aud.tone(f, .22, 'triangle', .07, aud.sfx, .005); } catch (e) { /* audio */ } }, i * 85));
    else if (aud.pickup) aud.pickup();
  } catch (e) { /* audio optional */ }
}
