// Town chill pack: shared HUD styles, small DOM helpers and WebAudio synth sounds (no sample downloads, no paid voice/SFX services).
export const CHILL_CSS = `
.tcPanel{position:fixed;left:50%;top:12%;transform:translate(-50%,0);z-index:90;min-width:290px;max-width:min(92vw,460px);max-height:74vh;overflow:auto;background:rgba(14,18,22,.97);color:#eef3f6;border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:10px 12px;font:600 13px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.55);pointer-events:auto}
.tcPanel h3{margin:0 0 8px;font:800 16px system-ui,sans-serif;display:flex;align-items:center;gap:8px}.tcPanel h3 .x{margin-left:auto;background:#333;border:0;color:#fff;border-radius:12px;min-width:54px;min-height:54px;padding:0;font:800 20px system-ui}
.tcTip{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:85;width:min(86vw,380px);background:rgba(16,30,22,.96);color:#f2fff6;border:2px solid #5cd67a;border-radius:16px;padding:14px 16px;font:700 16px/1.35 system-ui,sans-serif;text-align:center;pointer-events:auto;box-shadow:0 10px 30px rgba(0,0,0,.6)}.tcTip b{display:block;font-size:19px;margin-bottom:6px}.tcTip .tcBtn{margin-top:12px;width:100%}
.tcRow{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:9px;background:rgba(255,255,255,.05);margin:4px 0}.tcRow .g{flex:1;min-width:0}.tcRow small{display:block;color:#9fb0bb;font-weight:500}
.tcBtn{background:#2f7d4f;border:0;color:#fff;border-radius:12px;min-height:54px;min-width:54px;padding:0 16px;font:800 16px system-ui,sans-serif;white-space:nowrap}.tcBtn.alt{background:#2c5f93}.tcBtn.dim,.tcBtn:disabled{background:#444;color:#999}
.tcHud{position:absolute;left:50%;top:58px;transform:translateX(-50%);z-index:12;pointer-events:none;background:rgba(10,14,18,.78);color:#fff;border-radius:12px;padding:6px 12px;font:800 13px system-ui,sans-serif;text-align:center;white-space:nowrap;text-shadow:0 1px 2px #000;border:1px solid rgba(255,214,90,.35)}
.tcHud .pos{color:#ffd65a;font-size:16px}.tcHud .sub{display:block;font:600 11px system-ui;color:#c9d6de}
.tcCount{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);z-index:70;pointer-events:none;font:900 96px system-ui,sans-serif;color:#ffd65a;text-shadow:0 4px 18px #000,0 0 30px rgba(255,180,40,.6)}
.tcBuffs{position:absolute;left:50%;top:100px;transform:translateX(-50%);z-index:12;pointer-events:none;display:flex;gap:6px}.tcBuffs i{font-style:normal;background:rgba(10,14,18,.75);color:#dfffe6;border-radius:10px;padding:3px 8px;font:800 11px system-ui}
.tcFish{position:fixed;left:50%;top:16%;transform:translateX(-50%);z-index:82;width:min(78vw,360px);background:rgba(10,24,32,.94);border:1px solid rgba(120,200,255,.3);border-radius:14px;padding:10px 12px;color:#e8f6ff;font:700 13px system-ui,sans-serif;text-align:center;pointer-events:auto}
.tcFish .msg{min-height:20px;font:800 15px system-ui}.tcFish .bar{position:relative;height:22px;margin:9px 0;border-radius:11px;background:#1d2a33;overflow:hidden;border:1px solid #39505e}
.tcFish .zone{position:absolute;top:0;bottom:0;background:linear-gradient(#5cff8a,#2fbf5c);opacity:.9}.tcFish .mk{position:absolute;top:-2px;bottom:-2px;width:5px;margin-left:-2px;background:#fff;box-shadow:0 0 8px #fff}
.tcFish .big{display:block;width:100%;min-height:64px;margin-top:6px;padding:14px 0;border:0;border-radius:12px;background:#1f8fd6;color:#fff;font:900 20px system-ui;letter-spacing:.5px}.tcFish .big.bite{background:#e0443a;animation:tcPulse .35s infinite alternate}
.tcFish .stop{position:absolute;right:4px;top:4px;width:54px;height:54px;background:none;border:0;color:#9fb6c4;font:800 20px system-ui}.tcFish .msg{padding:0 50px}
@keyframes tcPulse{from{transform:scale(1)}to{transform:scale(1.04)}}
`;
export function ensureCss(doc = document) { if (doc.getElementById('tcChillCss')) return; const s = doc.createElement('style'); s.id = 'tcChillCss'; s.textContent = CHILL_CSS; doc.head.append(s); }
/** CanvasTextures the town's CPU-drop pass must not blank (the pixels are the sign / flag). */
export function keepTex(t) { if (t) t.userData.keepCpu = true; return t; }
export function div(cls, html) { const d = document.createElement('div'); if (cls) d.className = cls; if (html != null) d.innerHTML = html; return d; }
export function btn(txt, cls, fn, data) { const b = document.createElement('button'); b.className = 'tcBtn' + (cls ? ' ' + cls : ''); b.textContent = txt; if (data) b.dataset.tc = data; b.addEventListener('click', e => { e.stopPropagation(); fn && fn(); }); return b; }
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtMs = ms => { ms = Math.max(0, ms | 0); const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, t = Math.floor(ms / 100) % 10; return m + ':' + String(s).padStart(2, '0') + '.' + t; };
/** first-time tip card (shown once per key, big OK button) */
export function tipOnce(root, key, title, text) { const k = 'atq.tc.tip.' + key; try { if (localStorage.getItem(k)) return null; localStorage.setItem(k, '1'); } catch (e) { return null; } const d = div('tcTip', '<b>' + title + '</b>' + text); d.dataset.tc = 'tip-' + key; d.addEventListener('pointerdown', e => e.stopPropagation()); d.append(btn('Got it', '', () => d.remove(), 'tipok')); root.append(d); setTimeout(() => d.remove(), 12000); return d; }
export const LS = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };

/** tiny WebAudio synth on the game's sfx bus. kind: beep | go | splash | bite | reel | sizzle | win | miss */
export function synth(aud, kind, o = {}) {
  try {
    const ctx = aud && aud.ctx; if (!ctx || ctx.state === 'closed') return; const dest = aud.sfx || aud.master || ctx.destination; const t = ctx.currentTime;
    const tone = (f, d, type = 'sine', v = .25, at = 0, f2) => { const os = ctx.createOscillator(), g = ctx.createGain(); os.type = type; os.frequency.setValueAtTime(f, t + at); if (f2) os.frequency.exponentialRampToValueAtTime(f2, t + at + d); g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(v, t + at + .01); g.gain.exponentialRampToValueAtTime(.0008, t + at + d); os.connect(g); g.connect(dest); os.start(t + at); os.stop(t + at + d + .05); };
    const noise = (d, ftype, freq, v = .3, at = 0) => { const n = Math.floor(ctx.sampleRate * d), b = ctx.createBuffer(1, n, ctx.sampleRate), ch = b.getChannelData(0); for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ctx.createBufferSource(); s.buffer = b; const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; const g = ctx.createGain(); g.gain.value = v; s.connect(f); f.connect(g); g.connect(dest); s.start(t + at); return s; };
    if (kind === 'beep') tone(660, .22, 'square', .14);
    else if (kind === 'go') { tone(990, .5, 'square', .16); tone(1320, .45, 'sine', .12, .02); }
    else if (kind === 'splash') { noise(.45, 'lowpass', 900, .5); tone(300, .25, 'sine', .08, 0, 120); }
    else if (kind === 'bite') { noise(.18, 'bandpass', 1400, .55); tone(520, .12, 'triangle', .14); }
    else if (kind === 'reel') { for (let i = 0; i < 6; i++) tone(1800 + i * 40, .03, 'square', .05, i * .05); }
    else if (kind === 'sizzle') noise(o.d || 2.4, 'highpass', 3200, .22);
    else if (kind === 'win') { tone(523, .16, 'triangle', .16); tone(659, .16, 'triangle', .16, .12); tone(784, .3, 'triangle', .18, .24); }
    else if (kind === 'miss') tone(320, .35, 'sawtooth', .1, 0, 140);
  } catch (e) { /* audio is optional */ }
}
