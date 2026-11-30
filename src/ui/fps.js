// Optional on-screen FPS counter. Default off. Placed at the top-center of the
// landscape safe area so it stays clear of the locked touch controls and the
// iPhone camera cutout (which sits on the left or right edge in landscape).
let el = null, on = false, frames = 0, t0 = 0, raf = 0;

function ensure() {
  if (el) return el;
  el = document.createElement('div');
  el.id = 'atqFps';
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  return el;
}

function tick(now) {
  raf = 0;
  if (!on) return;
  frames++;
  if (!t0) t0 = now;
  const dt = now - t0;
  if (dt >= 500) {
    const fps = Math.round(frames * 1000 / dt);
    ensure().textContent = fps + ' FPS';
    frames = 0;
    t0 = now;
  }
  raf = requestAnimationFrame(tick);
}

export function setFpsVisible(v) {
  on = !!v;
  const n = ensure();
  n.style.display = on ? 'block' : 'none';
  if (on) {
    frames = 0;
    t0 = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  } else if (raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
}

export function syncFpsFromSettings(S) {
  try { setFpsVisible(!!(S && S.showFps)); } catch (e) { setFpsVisible(false); }
}
