// AQG-158: "Get the App" on the Home Screen — a small pill that opens a step-by-step install guide
// for iPhone (Safari, Chrome or Edge → Share → Add to Home Screen) and Android (any browser install, or the direct APK).
// Reuses the existing #btnInstall pill and the beforeinstallprompt capture in main.js (no duplicates).

const APK_URL = 'https://github.com/lonekeem/lonekeem-studios/releases/latest';
let deferredPrompt = null;   // captured beforeinstallprompt event (Chrome / Android browsers)
let installedNow = false;    // appinstalled fired this session
let modal = null, lastFocus = null, curTab = null;

function isNative() { try { const c = window.Capacitor; return !!(c && (c.isNativePlatform ? c.isNativePlatform() : c.isNative)); } catch (e) { return false; } }
function isStandalone() {
  try { if (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches) return true; } catch (e) {}
  try { if (navigator.standalone) return true; } catch (e) {}
  return false;
}
function isIOSUA() { try { const ua = navigator.userAgent || ''; if (/iP(hone|ad|od)/.test(ua)) return true; return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1; } catch (e) { return false; } }
function isAndroidUA() { try { return /Android/i.test(navigator.userAgent || ''); } catch (e) { return false; } }
function isInApp() {
  const ua = navigator.userAgent || '';
  if (/; wv\)/.test(ua)) return true;
  return /\b(FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|TikTok|Bytedance|MicroMessenger|WhatsApp|Pinterest)\b/i.test(ua);
}
function defaultTab() {
  if (isIOSUA()) return 'ios';
  if (isAndroidUA()) return 'android';
  try { const c = window.Capacitor; if (c && c.getPlatform) { const p = c.getPlatform(); if (p === 'ios') return 'ios'; if (p === 'android') return 'android'; } } catch (e) {}
  return 'android';
}

export function noteInstallPrompt(e) { deferredPrompt = e || null; refreshInstallNow(); }
export function noteInstalled() { installedNow = true; deferredPrompt = null; refreshInstallNow(); }

function refreshInstallNow() {
  if (!modal) return;
  const b = modal.querySelector('#getAppInstallNow');
  if (b) b.classList.toggle('hidden', !deferredPrompt);
}

const SHARE_ICO = '<svg class="gaShare" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 3v12M12 3l-4 4M12 3l4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 10H5.5A1.5 1.5 0 0 0 4 11.5v8A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

function build() {
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'getAppModal';
  modal.className = 'getApp hidden';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'getAppTitle');
  modal.innerHTML = `
    <div class="gaCard">
      <div class="gaHead">
        <div class="gaHeadTxt"><div class="gaKicker">LONE KEEM STUDIOS</div><h2 id="getAppTitle">📲 Get the App</h2><div class="gaSub">Put After the Quiet on your phone’s Home Screen — free, no app store needed.</div></div>
        <button type="button" class="gaX" id="getAppClose" aria-label="Close">×</button>
      </div>
      <div class="gaInstalled hidden" id="getAppInstalled">✓ Already installed on this phone! You can still use these steps to help a friend.</div>
      <div class="gaTabs" role="tablist" aria-label="Choose your phone">
        <button type="button" class="gaTab" id="getAppTabIos" role="tab" data-tab="ios" aria-controls="getAppPaneIos"><span aria-hidden="true"></span>iPhone</button>
        <button type="button" class="gaTab" id="getAppTabAndroid" role="tab" data-tab="android" aria-controls="getAppPaneAndroid">Android</button>
      </div>
      <div class="gaBody" id="getAppBody">
        <div class="gaPane" id="getAppPaneIos" role="tabpanel" aria-labelledby="getAppTabIos" data-pane="ios">
          <ol class="gaSteps">
            <li><span class="gaN">1</span><span>Open this page in <b>Safari</b>, <b>Chrome</b>, or <b>Edge</b> <small>(if you opened a link inside TikTok, Instagram, or Messages, tap the browser icon to open it there first)</small>.</span></li>
            <li><span class="gaN">2</span><span>Tap the <b>Share</b> button ${SHARE_ICO} <small>(the square with an arrow pointing up)</small> — at the <b>bottom</b> in Safari, or <b>top-right</b> in Chrome.</span></li>
            <li><span class="gaN">3</span><span>Scroll down and tap <b>Add to Home Screen</b>, then tap <b>Add</b>.</span></li>
          </ol>
          <p class="gaNote">After the Quiet will appear right on your Home Screen and launch full-screen like a real app.</p>
        </div>
        <div class="gaPane" id="getAppPaneAndroid" role="tabpanel" aria-labelledby="getAppTabAndroid" data-pane="android">
          <div class="gaOpt">
            <div class="gaOptH"><span class="gaOptTag">Option 1</span> Add from your browser <small>(fastest)</small></div>
            <button type="button" class="gaBtn gaPrimary hidden" id="getAppInstallNow">⬇ Install Now</button>
            <p class="gaInApp hidden" id="getAppInApp">Opened inside another app? Tap the <b>⋮</b> menu and choose <b>Open in browser</b> (or <b>Open in Chrome</b>) first.</p>
            <ol class="gaSteps">
              <li><span class="gaN">1</span><span>Open this page in <b>Chrome</b>, <b>Samsung Internet</b>, <b>Edge</b>, or <b>Brave</b>.</span></li>
              <li><span class="gaN">2</span><span>Tap the browser <b>menu</b> — <b>⋮</b> top-right in Chrome/Brave, or <b>≡</b> bottom-right in Samsung Internet.</span></li>
              <li><span class="gaN">3</span><span>Tap <b>Install app</b> or <b>Add to Home screen</b> <small>(in Samsung Internet: <b>Add page to → Home screen</b>)</small>, then confirm <b>Install</b> / <b>Add</b>.</span></li>
            </ol>
          </div>
          <div class="gaOpt">
            <div class="gaOptH"><span class="gaOptTag">Option 2</span> Direct Android APK</div>
            <a class="gaBtn gaApk" id="getAppApk" href="${APK_URL}" target="_blank" rel="noopener noreferrer">⬇ Download Android APK</a>
            <p class="gaNote">Tap the <b>.apk</b> file under Assets to download, then open it to install.</p>
          </div>
        </div>
      </div>
      <div class="gaFoot"><button type="button" class="gaBtn gaGot" id="getAppGotIt">Got it</button></div>
    </div>`;
  document.body.appendChild(modal);

  modal.addEventListener('click', ev => { if (ev.target === modal) closeGetApp(); });
  modal.querySelector('#getAppClose').addEventListener('click', closeGetApp);
  modal.querySelector('#getAppGotIt').addEventListener('click', closeGetApp);
  modal.querySelectorAll('.gaTab').forEach(t => {
    t.addEventListener('click', () => setTab(t.dataset.tab));
    t.addEventListener('keydown', ev => { if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); const n = curTab === 'ios' ? 'android' : 'ios'; setTab(n); modal.querySelector(n === 'ios' ? '#getAppTabIos' : '#getAppTabAndroid').focus(); } });
  });
  modal.querySelector('#getAppInstallNow').addEventListener('click', async () => {
    const p = deferredPrompt; if (!p) { refreshInstallNow(); return; }
    deferredPrompt = null;
    try { p.prompt(); const r = await p.userChoice; if (r && r.outcome === 'accepted') installedNow = true; } catch (e) {}
    refreshInstallNow();
  });
  // Keep game keys / menu keys from reacting while the guide is open.
  modal.addEventListener('keydown', ev => { if (ev.key !== 'Escape' && ev.key !== 'Tab') ev.stopPropagation(); });
  addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && modal && !modal.classList.contains('hidden')) { ev.preventDefault(); ev.stopPropagation(); closeGetApp(); }
  }, true);
  return modal;
}

function setTab(tab) {
  if (!modal) return;
  curTab = tab === 'android' ? 'android' : 'ios';
  modal.querySelectorAll('.gaTab').forEach(t => { const on = t.dataset.tab === curTab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; });
  modal.querySelectorAll('.gaPane').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== curTab));
  const body = modal.querySelector('#getAppBody'); if (body) body.scrollTop = 0;
}

export function openGetApp(tab) {
  build();
  lastFocus = document.activeElement;
  const inst = modal.querySelector('#getAppInstalled');
  inst.classList.toggle('hidden', !(isNative() || isStandalone() || installedNow));
  modal.querySelector('#getAppInApp').classList.toggle('hidden', !isInApp());
  refreshInstallNow();
  setTab(tab || defaultTab());
  modal.classList.remove('hidden');
  document.body.classList.add('getapp-open');
  try { modal.querySelector('#getAppClose').focus({ preventScroll: true }); } catch (e) {}
}

export function closeGetApp() {
  if (!modal || modal.classList.contains('hidden')) return;
  modal.classList.add('hidden');
  document.body.classList.remove('getapp-open');
  try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) {}
}

export function installGetApp() {
  const btn = document.getElementById('btnInstall');
  if (btn && !btn.__gaHooked) {
    btn.__gaHooked = 1;
    btn.classList.remove('hidden'); // visible on web, iPhone, Android and inside the APK
    btn.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); openGetApp(); });
  }
  const hint = document.getElementById('installHint'); if (hint) hint.classList.add('hidden');
  // Capture the Chrome install prompt on every platform path (main.js only listened on Android browsers).
  addEventListener('beforeinstallprompt', e => { try { e.preventDefault(); } catch (x) {} noteInstallPrompt(e); });
  addEventListener('appinstalled', () => noteInstalled());
  window.__atqGetApp = { open: openGetApp, close: closeGetApp, tab: t => setTab(t), hasPrompt: () => !!deferredPrompt };
}
