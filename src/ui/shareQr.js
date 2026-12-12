// Home Screen "Share QR" button — a small pill under the Messages pill that expands into a scannable QR code
// for https://lonekeem.github.io/lonekeem-studios/ so players can share After the Quiet with friends.
// The QR code is an inline SVG (version 4, error correction M) baked at build time: works 100% offline, no external image.

export const SHARE_URL = 'https://lonekeem.github.io/lonekeem-studios/';
const SHARE_LABEL = 'lonekeem.github.io/lonekeem-studios';
const SHARE_LABEL_HTML = 'lonekeem.github.io/<wbr>lonekeem\u2011studios'; // wraps only after the slash; non-breaking hyphen keeps "lonekeem-studios" together
const QR_N = 33; // modules per side
const QR_PATH = 'M0 0h7v1h-7zM9 0h3v1h-3zM13 0h1v1h-1zM16 0h2v1h-2zM19 0h2v1h-2zM23 0h1v1h-1zM26 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM10 1h8v1h-8zM22 1h1v1h-1zM26 1h1v1h-1zM32 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h1v1h-1zM12 2h2v1h-2zM16 2h3v1h-3zM23 2h2v1h-2zM26 2h1v1h-1zM28 2h3v1h-3zM32 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h1v1h-1zM10 3h1v1h-1zM12 3h1v1h-1zM14 3h1v1h-1zM16 3h1v1h-1zM19 3h6v1h-6zM26 3h1v1h-1zM28 3h3v1h-3zM32 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM8 4h1v1h-1zM12 4h2v1h-2zM15 4h1v1h-1zM18 4h1v1h-1zM21 4h1v1h-1zM24 4h1v1h-1zM26 4h1v1h-1zM28 4h3v1h-3zM32 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h3v1h-3zM12 5h5v1h-5zM20 5h3v1h-3zM26 5h1v1h-1zM32 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h1v1h-1zM24 6h1v1h-1zM26 6h7v1h-7zM8 7h1v1h-1zM10 7h2v1h-2zM15 7h1v1h-1zM21 7h3v1h-3zM0 8h1v1h-1zM2 8h5v1h-5zM9 8h2v1h-2zM12 8h4v1h-4zM17 8h1v1h-1zM22 8h3v1h-3zM26 8h5v1h-5zM1 9h2v1h-2zM5 9h1v1h-1zM7 9h2v1h-2zM12 9h1v1h-1zM16 9h1v1h-1zM18 9h4v1h-4zM23 9h1v1h-1zM26 9h2v1h-2zM29 9h2v1h-2zM32 9h1v1h-1zM2 10h3v1h-3zM6 10h1v1h-1zM11 10h1v1h-1zM15 10h1v1h-1zM18 10h1v1h-1zM21 10h1v1h-1zM25 10h1v1h-1zM28 10h1v1h-1zM30 10h2v1h-2zM1 11h1v1h-1zM3 11h1v1h-1zM5 11h1v1h-1zM8 11h1v1h-1zM10 11h1v1h-1zM12 11h1v1h-1zM14 11h3v1h-3zM20 11h3v1h-3zM25 11h1v1h-1zM28 11h4v1h-4zM0 12h1v1h-1zM2 12h8v1h-8zM11 12h1v1h-1zM18 12h1v1h-1zM21 12h1v1h-1zM24 12h2v1h-2zM28 12h2v1h-2zM31 12h1v1h-1zM0 13h2v1h-2zM4 13h1v1h-1zM9 13h2v1h-2zM12 13h5v1h-5zM20 13h5v1h-5zM26 13h1v1h-1zM29 13h4v1h-4zM0 14h4v1h-4zM5 14h2v1h-2zM8 14h1v1h-1zM10 14h4v1h-4zM17 14h3v1h-3zM21 14h2v1h-2zM25 14h3v1h-3zM29 14h3v1h-3zM2 15h1v1h-1zM4 15h2v1h-2zM7 15h1v1h-1zM10 15h2v1h-2zM14 15h1v1h-1zM16 15h1v1h-1zM18 15h9v1h-9zM29 15h2v1h-2zM0 16h5v1h-5zM6 16h1v1h-1zM8 16h1v1h-1zM10 16h2v1h-2zM17 16h4v1h-4zM22 16h1v1h-1zM24 16h2v1h-2zM27 16h2v1h-2zM32 16h1v1h-1zM0 17h2v1h-2zM3 17h1v1h-1zM5 17h1v1h-1zM7 17h2v1h-2zM12 17h1v1h-1zM16 17h5v1h-5zM23 17h1v1h-1zM26 17h2v1h-2zM29 17h2v1h-2zM32 17h1v1h-1zM0 18h5v1h-5zM6 18h2v1h-2zM12 18h2v1h-2zM15 18h3v1h-3zM20 18h1v1h-1zM22 18h1v1h-1zM24 18h2v1h-2zM27 18h2v1h-2zM30 18h2v1h-2zM0 19h1v1h-1zM7 19h3v1h-3zM11 19h4v1h-4zM16 19h3v1h-3zM23 19h1v1h-1zM27 19h6v1h-6zM0 20h1v1h-1zM2 20h2v1h-2zM6 20h2v1h-2zM16 20h1v1h-1zM19 20h5v1h-5zM25 20h1v1h-1zM28 20h2v1h-2zM32 20h1v1h-1zM0 21h3v1h-3zM5 21h1v1h-1zM7 21h1v1h-1zM9 21h2v1h-2zM15 21h1v1h-1zM17 21h2v1h-2zM23 21h1v1h-1zM26 21h1v1h-1zM29 21h1v1h-1zM32 21h1v1h-1zM0 22h1v1h-1zM6 22h1v1h-1zM13 22h1v1h-1zM15 22h3v1h-3zM20 22h3v1h-3zM25 22h2v1h-2zM28 22h4v1h-4zM0 23h1v1h-1zM2 23h4v1h-4zM7 23h1v1h-1zM9 23h2v1h-2zM12 23h1v1h-1zM15 23h1v1h-1zM18 23h1v1h-1zM21 23h3v1h-3zM27 23h1v1h-1zM30 23h1v1h-1zM0 24h1v1h-1zM3 24h1v1h-1zM5 24h2v1h-2zM8 24h2v1h-2zM14 24h2v1h-2zM17 24h1v1h-1zM23 24h6v1h-6zM31 24h2v1h-2zM8 25h5v1h-5zM18 25h4v1h-4zM24 25h1v1h-1zM28 25h1v1h-1zM30 25h1v1h-1zM32 25h1v1h-1zM0 26h7v1h-7zM11 26h6v1h-6zM18 26h1v1h-1zM20 26h2v1h-2zM23 26h2v1h-2zM26 26h1v1h-1zM28 26h1v1h-1zM30 26h2v1h-2zM0 27h1v1h-1zM6 27h1v1h-1zM8 27h3v1h-3zM13 27h2v1h-2zM16 27h1v1h-1zM19 27h6v1h-6zM28 27h4v1h-4zM0 28h1v1h-1zM2 28h3v1h-3zM6 28h1v1h-1zM8 28h3v1h-3zM12 28h1v1h-1zM14 28h1v1h-1zM18 28h1v1h-1zM21 28h1v1h-1zM24 28h6v1h-6zM31 28h1v1h-1zM0 29h1v1h-1zM2 29h3v1h-3zM6 29h1v1h-1zM8 29h3v1h-3zM15 29h3v1h-3zM20 29h1v1h-1zM22 29h2v1h-2zM25 29h1v1h-1zM28 29h2v1h-2zM32 29h1v1h-1zM0 30h1v1h-1zM2 30h3v1h-3zM6 30h1v1h-1zM8 30h1v1h-1zM10 30h1v1h-1zM12 30h1v1h-1zM18 30h2v1h-2zM22 30h2v1h-2zM26 30h2v1h-2zM29 30h2v1h-2zM0 31h1v1h-1zM6 31h1v1h-1zM10 31h2v1h-2zM16 31h1v1h-1zM19 31h3v1h-3zM26 31h1v1h-1zM28 31h3v1h-3zM0 32h7v1h-7zM8 32h1v1h-1zM10 32h1v1h-1zM14 32h1v1h-1zM17 32h1v1h-1zM19 32h1v1h-1zM22 32h4v1h-4zM27 32h1v1h-1zM29 32h1v1h-1zM31 32h1v1h-1z';

// Full QR with a 4-module quiet zone on every side.
export function qrSvg(cls = 'sqQrSvg') {
  const q = 4, s = QR_N + q * 2;
  return '<svg class="' + cls + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" shape-rendering="crispEdges" role="img" aria-label="QR code for ' + SHARE_LABEL + '"><rect width="' + s + '" height="' + s + '" fill="#fff"/><g transform="translate(' + q + ' ' + q + ')" fill="#000"><path d="' + QR_PATH + '"/></g></svg>';
}
// Tiny decorative QR-style icon for the Home Screen pill (three finder squares + a few dots).
const ICON = '<svg class="sqIco" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="2.5" y="2.5" width="7" height="7" rx="1.2"/><rect x="14.5" y="2.5" width="7" height="7" rx="1.2"/><rect x="2.5" y="14.5" width="7" height="7" rx="1.2"/><g fill="currentColor" stroke="none"><rect x="5" y="5" width="2" height="2"/><rect x="17" y="5" width="2" height="2"/><rect x="5" y="17" width="2" height="2"/><rect x="14.5" y="14.5" width="3" height="3"/><rect x="19" y="14.5" width="2.5" height="2.5"/><rect x="14.5" y="19" width="2.5" height="2.5"/><rect x="19" y="19" width="2.5" height="2.5"/></g></svg>';

let modal = null, btn = null, lastFocus = null, copyTimer = 0;

function isNative() { try { const c = window.Capacitor; return !!(c && (c.isNativePlatform ? c.isNativePlatform() : c.isNative)); } catch (e) { return false; } }
function canShare() { try { if (isNative()) return true; return typeof navigator.share === 'function' && !window.__atqNoShare; } catch (e) { return false; } }
function titleVisible() { const t = document.getElementById('title'); return !!(t && !t.classList.contains('hidden')); }

async function copyText(text) {
  try { if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* fall through */ }
  try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
}

function build() {
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'shareQrModal';
  modal.className = 'shareQr hidden';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'shareQrTitle');
  modal.innerHTML = `
    <div class="sqCard">
      <div class="sqHead">
        <div class="sqHeadTxt"><div class="sqKicker">LONE KEEM STUDIOS</div><h2 id="shareQrTitle">Share After the Quiet</h2></div>
        <button type="button" class="sqX" id="shareQrClose" aria-label="Close">✕</button>
      </div>
      <div class="sqBody">
        <div class="sqQrCard">${qrSvg()}</div>
        <div class="sqSide">
          <p class="sqCap">Scan to play on iPhone or Android</p>
          <div class="sqUrl" id="shareQrUrl">${SHARE_LABEL_HTML}</div>
          <div class="sqActions">
            <button type="button" class="sqBtn sqPrimary" id="shareQrCopy">Copy Link</button>
            <button type="button" class="sqBtn sqShare hidden" id="shareQrShare">Share…</button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', ev => { if (ev.target === modal) closeShareQr(); });
  modal.querySelector('#shareQrClose').addEventListener('click', closeShareQr);
  const copyBtn = modal.querySelector('#shareQrCopy');
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(SHARE_URL);
    copyBtn.textContent = ok ? 'Copied!' : 'Copy failed';
    copyBtn.classList.toggle('copied', ok);
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { copyBtn.textContent = 'Copy Link'; copyBtn.classList.remove('copied'); }, 1800);
  });
  modal.querySelector('#shareQrShare').addEventListener('click', async () => {
    const data = { title: 'After the Quiet', text: 'Play After the Quiet by Lone Keem Studios — free on iPhone and Android!', url: SHARE_URL };
    try {
      if (isNative()) { const { Share } = await import('@capacitor/share'); await Share.share({ title: data.title, text: data.text, url: data.url, dialogTitle: 'Share After the Quiet' }); return; }
      if (navigator.share) await navigator.share(data);
    } catch (e) { /* cancelled or unavailable */ }
  });
  // Keep game keys / menu keys from reacting while the QR is open.
  modal.addEventListener('keydown', ev => { if (ev.key !== 'Escape' && ev.key !== 'Tab') ev.stopPropagation(); });
  addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && modal && !modal.classList.contains('hidden')) { ev.preventDefault(); ev.stopPropagation(); closeShareQr(); }
  }, true);
  return modal;
}

export function openShareQr() {
  build();
  lastFocus = document.activeElement;
  modal.querySelector('#shareQrShare').classList.toggle('hidden', !canShare());
  const c = modal.querySelector('#shareQrCopy'); c.textContent = 'Copy Link'; c.classList.remove('copied');
  modal.classList.remove('hidden');
  document.body.classList.add('shareqr-open');
  try { modal.querySelector('#shareQrClose').focus({ preventScroll: true }); } catch (e) {}
}

export function closeShareQr() {
  if (!modal || modal.classList.contains('hidden')) return;
  modal.classList.add('hidden');
  document.body.classList.remove('shareqr-open');
  try { if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true }); } catch (e) {}
}

export function installShareQr() {
  const title = document.getElementById('title');
  if (!title || document.getElementById('btnShareQr')) return;
  btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btnShareQr';
  btn.className = 'atq-qrbtn';
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-controls', 'shareQrModal');
  btn.setAttribute('aria-label', 'Share QR code');
  btn.innerHTML = ICON + '<span>QR</span>';
  // Home Screen spot: top-left, right under the Messages pill. Beside "Get the App" there is no room on compact
  // phones (the title art ends ~5px before it on 740x360) and stacking under it lands on the Multiplayer button,
  // so this is the free spot that overlaps nothing on phones, safe-area, portrait and desktop.
  // It lives inside #title, so it only shows on the Home Screen.
  const msgs = title.querySelector('.dmTitleBtn');
  if (msgs && msgs.parentNode === title) msgs.after(btn); else title.appendChild(btn);
  btn.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); openShareQr(); });
  // If the Home Screen goes away while the QR is open (game start, other screen), close it so it never bleeds into gameplay.
  try { const mo = new MutationObserver(() => { if (!titleVisible()) closeShareQr(); }); mo.observe(title, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
  window.__atqShareQr = { open: openShareQr, close: closeShareQr, url: SHARE_URL };
}
