// Early-warning banner for the shepherd's bark. Its own element, never inside #touch.

let el = null, left = 0, css = false;

function ensure() {
  if (typeof document === 'undefined') return null;
  if (!css) {
    css = true;
    const st = document.createElement('style'); st.id = 'petBarkCss';
    st.textContent = '#petBark{position:fixed;left:50%;top:18%;transform:translate(-50%,-4px);z-index:40;padding:7px 14px;border-radius:999px;background:rgba(28,10,6,.9);border:2px solid #ffb020;color:#fff6e4;font:800 14px/1.15 system-ui,sans-serif;letter-spacing:.02em;pointer-events:none;opacity:0;transition:opacity .16s,transform .16s;text-shadow:0 1px 2px #000;white-space:nowrap}#petBark.on{opacity:1;transform:translate(-50%,0)}';
    document.head.appendChild(st);
  }
  if (!el) {
    el = document.createElement('div'); el.id = 'petBark'; el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  return el;
}

export function petWarn(text) {
  const n = ensure(); if (!n) return;
  n.textContent = text; n.classList.add('on'); left = 2.4;
}

export function petWarnTick(dt) {
  if (left <= 0) return;
  left -= dt;
  if (left <= 0 && el) el.classList.remove('on');
}

export function petWarnClear() {
  left = 0; if (el) el.classList.remove('on');
}
