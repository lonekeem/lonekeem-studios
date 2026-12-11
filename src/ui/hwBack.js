// Android hardware back: close the top overlay instead of leaving the app.
// Web has no hardware back; this is a no-op in the browser.
import { handleGateBack } from './gate.js';

const vis = (sel) => {
  const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
  if (!el || el.classList.contains('hidden')) return null;
  try {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return null;
  } catch (e) { /* ignore */ }
  return el;
};
const click = (sel) => {
  for (const s of String(sel).split(',').map(x => x.trim()).filter(Boolean)) {
    const el = vis(s);
    if (el) { el.click(); return true; }
  }
  return false;
};

/** @returns true if the back press was consumed */
export function handleHardwareBack() {
  if (handleGateBack()) return true;
  // Highest overlays first.
  if (vis('#charSel')) return click('#charSelCancel');
  if (document.querySelector('#cosShop.on')) return click('#csClose'); // AQG-121 Cosmetics Shop (above the Armory / pause menu)
  if (document.querySelector('#pcard.on')) return click('#pcard .pcX'); // AQG-130 Player Profile card
  if (document.querySelector('#welcomePack.on')) return click('#wpLater'); // AQG-120 Starter Pack popup (back = Later, not claimed)
  if (document.querySelector('#whatsNew.on')) return click('#wnGotIt'); // What's New card (back = Got it)
  if (vis('#tutOffer')) return click('#tutSkip') || click('#tutMenu') || click('#tutStay') || click('#tutStart');
  if (document.querySelector('#vcReport.on')) return click('#vcReport .cancel'); // AQG voice report picker
  if (document.querySelector('#vcPanel.on')) return click('#vcPanel .x'); // AQG voice drawer
  if (vis('#layEdit')) return click('#layEdit #leDone, #layEdit .back');
  if (vis('#dmPhoto')) return click('#dmPhoto .dmx'); // AQG-121 Edit Profile Photo
  if (vis('#dmModal')) return click('#dmModal .dmback'); // AQG-121 Private Messages
  if (document.querySelector('#wcDrawer.on')) return click('#wcDrawer .wcX'); // AQG-147 World Chat + Quick Team drawer

  if (vis('#prof')) return click('#prof button.x') || click('#prof .foot button') || click('#prof .welcome button:last-of-type');
  if (vis('#mpc')) {
    const labeled = [...document.querySelectorAll('#mpc button')].find(b => /(?:^|\s)(Back|Cancel)\s*$/i.test((b.textContent || '').trim()));
    if (labeled) { labeled.click(); return true; }
  }

  if (document.querySelector('#loginRw.on')) return click('#lgClose'); // AQG-106 Daily Rewards popup
  if (document.querySelector('#survPass.on')) return click('#spBack'); // AQG-SP Survivor Pass
  if (document.querySelector('#achPanel.on')) return click('#achBack'); // AQG-139 Achievements overlay (sits above Weekly)
  if (document.querySelector('#weekly.on')) return click('#wkBack'); // v1.9.164 Weekly Challenges overlay
  if (vis('#rewards')) return click('#rewards .back');
  if (vis('#dailies')) return click('#dailies .back');
  if (vis('#online')) return click('#online.boardpage #wBoardClose, #online .wback'); // AQG-144 full-screen board has its own ✕
  if (vis('#shop')) return click('#shop .back');
  if (vis('#inv')) return click('#inv .back');
  if (vis('#custom')) return click('#custom .back');
  if (vis('#chapters')) return click('#chapters .back');
  if (vis('#credits')) return click('#credits .back');
  if (vis('#ctlset')) return click('#ctlset .back, #ctlset .back2');
  if (vis('#controls')) return click('#controls .back2, #controls .back');
  if (vis('#settings')) return click('#settings .back');
  if (vis('#pause')) return click('#btnResume');
  if (vis('#dead')) return click('#btnDeadQuit');
  if (vis('#ending')) return click('#btnEndTitle');
  if (vis('#cine')) return click('#cine .skip');

  if (vis('#title')) {
    const openBtn = document.querySelector('#title .mplay.open');
    if (openBtn) { openBtn.click(); return true; }
    const pane = document.querySelector('#title .mpane.on');
    if (pane) { pane.classList.remove('on'); return true; }
    return false; // title: let the OS leave / minimize the app
  }
  if (vis('#warning')) return false;

  const stage = document.getElementById('stage');
  if (stage && !stage.classList.contains('hidden')) return click('#btnPause');
  return false;
}

export async function installHardwareBack() {
  try {
    const Cap = typeof window !== 'undefined' ? window.Capacitor : null;
    if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;
    const { App } = await import('@capacitor/app');
    App.addListener('backButton', () => {
      if (handleHardwareBack()) return;
      try { App.minimizeApp(); } catch (e) { /* stay in the app; never exitApp (that sent players to the Home Screen) */ }
    });
  } catch (e) { /* web / plugin not ready */ }
}
