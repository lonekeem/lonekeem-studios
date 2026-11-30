// Lone Keem Studios app-open logo ident. Plays on every normal app open
// (after the age/agreement gate on first launch), then the title menu.
// The approved sting is already mixed into the video — do not also call
// playSting() while the video is playing, or the ident will double up.
// iOS / home-screen / Android: playsinline, muted-autoplay fallback,
// tap-for-sound, poster + still splash if the video cannot start, and a
// hard audio stop on skip. Never the Dream Jar intro. Never blocks play.

import { isAway, onAppLeave, onAppReturn } from '../bgPause.js';
import { gateToast } from './introVideo.js';

const VIDEO_SRC = './video/atq-studio-ident.mp4';
const POSTER_SRC = './video/atq-studio-ident-poster.jpg';
const START_MS = 8000;   // no playback started → still splash (or skip to menu)
const STALL_MS = 12000;  // mid-play stall
const FALLBACK_MS = 8000; // still splash + sting hold

let root = null, video = null, hint = null, skipBtn = null, doneCb = null, finished = false;
let startTimer = 0, stallTimer = 0, fallbackTimer = 0, preloadEl = null;
let audioRef = null, usedVideo = false, unleave = null, unreturn = null;
let pausedByAway = false, awayClock = 0, fallbackLeft = 0;

export function studioIdentSrc() { return VIDEO_SRC; }
export function studioIdentPoster() { return POSTER_SRC; }

export function skipStudioQuery() {
  try { return /[?&]nostudio=1/.test(location.search); } catch (e) { return false; }
}

export function preloadStudioIdent() {
  try {
    if (preloadEl) return preloadEl;
    const v = document.createElement('video');
    v.preload = 'auto';
    v.muted = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', 'true');
    v.setAttribute('preload', 'auto');
    v.src = VIDEO_SRC;
    v.load();
    preloadEl = v;
    return v;
  } catch (e) { return null; }
}

export function isStudioPlaying() {
  return !!(root && !root.classList.contains('hidden') && !finished);
}

function clearTimers() {
  clearTimeout(startTimer); clearTimeout(stallTimer); clearTimeout(fallbackTimer);
  startTimer = stallTimer = fallbackTimer = 0;
}

function hookAway() {
  unhookAway();
  unleave = onAppLeave(() => {
    if (finished) return;
    pausedByAway = true;
    awayClock = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const v = video;
    if (v && !v.paused) { try { v.pause(); } catch (e) { /* ignore */ } }
  });
  unreturn = onAppReturn(() => {
    if (finished) return;
    if (!pausedByAway) return;
    pausedByAway = false;
    const v = video;
    if (v && v.paused && usedVideo) {
      const muted = !!v.muted;
      try {
        v.play().then(() => { if (!muted) { try { v.muted = false; v.volume = 1; } catch (e) {} } }).catch(() => {});
      } catch (e) { /* ignore */ }
    }
  });
}

function unhookAway() {
  try { unleave && unleave(); } catch (e) { /* ignore */ }
  try { unreturn && unreturn(); } catch (e) { /* ignore */ }
  unleave = unreturn = null;
  pausedByAway = false;
}

/** Hard-stop so skipped audio cannot keep playing after we leave the ident. */
export function stopStudioIdent() {
  clearTimers();
  unhookAway();
  const v = video;
  video = null;
  if (v) {
    try { v.pause(); } catch (e) { /* ignore */ }
    try { v.muted = true; v.volume = 0; v.defaultMuted = true; } catch (e) { /* ignore */ }
    try {
      v.removeAttribute('src');
      while (v.firstChild) v.removeChild(v.firstChild);
      v.load();
    } catch (e) { /* ignore */ }
  }
  if (root) {
    root.classList.add('hidden');
    root.classList.remove('fallback', 'playing');
    root.setAttribute('aria-hidden', 'true');
  }
  hideHint();
}

function finish(why) {
  if (finished) return;
  finished = true;
  const cb = doneCb; doneCb = null;
  // If we fell back to the Web Audio sting, stop it so it does not leak into the menu.
  if (!usedVideo && audioRef && audioRef.cancelSting) {
    try { audioRef.cancelSting(); } catch (e) { /* ignore */ }
  }
  stopStudioIdent();
  try { cb && cb(why || 'ended'); } catch (e) { console.warn(e); }
}

function showHint(text) {
  if (!hint) return;
  hint.textContent = text;
  hint.classList.remove('hidden');
}
function hideHint() { if (hint) hint.classList.add('hidden'); }

async function tryPlay(v, withSound) {
  if (!v) return false;
  try {
    v.muted = !withSound;
    v.defaultMuted = !withSound;
    v.volume = withSound ? 1 : 0;
    const p = v.play();
    if (p && typeof p.then === 'function') await p;
    return !v.paused;
  } catch (e) { return false; }
}

function onPlaying() {
  clearTimeout(startTimer); startTimer = 0;
  clearTimeout(stallTimer); stallTimer = 0;
  usedVideo = true;
  if (root) root.classList.add('playing');
  if (video && !video.muted) hideHint();
}

function onWaiting() {
  if (finished || isAway()) return;
  clearTimeout(stallTimer);
  stallTimer = setTimeout(() => {
    if (finished || isAway()) return;
    if (video && video.currentTime > 1) finish('timeout');
    else fallbackStill('stall');
  }, STALL_MS);
}

function onError() {
  if (finished) return;
  if (usedVideo && video && video.currentTime > 1) finish('timeout');
  else fallbackStill('error');
}
function onEnded() { finish('ended'); }
function onTimeUpdate() {
  if (finished || !video) return;
  // Keep the splash picture clear; tapping the video can still unmute.
  if (video.currentTime >= 6.9) hideHint();
}

function onHintTap() {
  if (!video || finished || !usedVideo) return;
  const v = video;
  (async () => {
    if (await tryPlay(v, true)) { hideHint(); return; }
    if (await tryPlay(v, false)) { showHint('Tap for sound'); return; }
  })();
}

function fallbackStill(why) {
  if (finished) return;
  clearTimers();
  usedVideo = false;
  if (root) {
    root.classList.add('fallback');
    root.classList.remove('playing');
    root.classList.remove('hidden');
  }
  if (video) {
    try { video.pause(); video.muted = true; video.volume = 0; } catch (e) { /* ignore */ }
    video.classList.add('hidden');
  }
  hideHint();
  try { audioRef && audioRef.unlock && audioRef.unlock(); } catch (e) { /* ignore */ }
  try { audioRef && audioRef.playSting && audioRef.playSting(); } catch (e) { /* ignore */ }
  fallbackLeft = FALLBACK_MS;
  const tick = () => {
    if (finished) return;
    if (isAway()) { requestAnimationFrame(tick); return; }
    fallbackTimer = setTimeout(() => finish('fallback'), fallbackLeft);
  };
  tick();
}

function ensureDom() {
  const el = document.getElementById('studio');
  if (!el) return null;
  let v = el.querySelector('#studioVid');
  if (!v) {
    v = document.createElement('video');
    v.id = 'studioVid';
    v.className = 'svid';
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', 'true');
    v.setAttribute('preload', 'auto');
    v.setAttribute('poster', POSTER_SRC);
    v.setAttribute('disablepictureinpicture', '');
    el.insertBefore(v, el.querySelector('.svig') || el.firstChild);
  }
  return el;
}

/**
 * Play the logo ident, then call onDone(why).
 * @param {{ hasGesture?: boolean, audio?: any, onDone?: (why: string) => void }} opts
 */
export function playStudioIdent(opts = {}) {
  const { hasGesture = false, audio = null, onDone } = opts;
  stopStudioIdent();
  finished = false;
  usedVideo = false;
  audioRef = audio || null;
  doneCb = onDone || null;

  if (skipStudioQuery()) { finish('skip'); return; }

  root = ensureDom();
  if (!root) { finish('missing'); return; }

  video = root.querySelector('#studioVid');
  skipBtn = root.querySelector('#studioSkip');
  hint = root.querySelector('#studioHint');

  if (!video) { fallbackStill('missing'); return; }

  video.classList.remove('hidden');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', 'true');
  video.playsInline = true;
  video.preload = 'auto';
  video.controls = false;
  video.disablePictureInPicture = true;
  video.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback');
  video.poster = POSTER_SRC;
  video.src = VIDEO_SRC;
  video.muted = !hasGesture;
  video.defaultMuted = !hasGesture;
  video.loop = false;
  video.volume = hasGesture ? 1 : 0;

  hideHint();
  root.classList.remove('hidden', 'fallback', 'playing');
  root.setAttribute('aria-hidden', 'false');

  const skip = ev => { if (ev) ev.preventDefault(); finish('skip'); };
  if (skipBtn) skipBtn.onclick = skip;
  const onKey = ev => {
    if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
      ev.preventDefault(); finish('skip');
    }
  };
  addEventListener('keydown', onKey);
  const prevCb = doneCb;
  doneCb = why => { removeEventListener('keydown', onKey); prevCb && prevCb(why); };

  video.addEventListener('playing', onPlaying);
  video.addEventListener('waiting', onWaiting);
  video.addEventListener('stalled', onWaiting);
  video.addEventListener('error', onError);
  video.addEventListener('ended', onEnded);
  video.addEventListener('timeupdate', onTimeUpdate);
  if (hint) hint.onclick = onHintTap;
  video.addEventListener('pointerdown', ev => {
    if (finished || !usedVideo || !video || !video.muted) return;
    ev.preventDefault();
    onHintTap();
  });

  try { video.load(); } catch (e) { fallbackStill('load'); return; }

  hookAway();

  startTimer = setTimeout(() => {
    if (!finished && (!video || video.paused) && !usedVideo) fallbackStill('timeout');
  }, START_MS);

  (async () => {
    if (hasGesture) {
      if (await tryPlay(video, true)) { hideHint(); return; }
      if (await tryPlay(video, false)) { showHint('Tap for sound'); return; }
      // Autoplay blocked even after a tap: still splash + sting, or wait for another tap.
      fallbackStill('blocked');
      return;
    }
    if (await tryPlay(video, false)) { showHint('Tap for sound'); return; }
    // Autoplay blocked even while muted: fall back to the still splash (never a black stall).
    fallbackStill('blocked');
  })();
}

export function skipStudioIfOpen() {
  if (!isStudioPlaying()) return false;
  finish('skip');
  return true;
}

if (typeof window !== 'undefined') {
  window.__atqStudio = {
    playStudioIdent, preloadStudioIdent, skipStudioIfOpen, isStudioPlaying,
    stopStudioIdent, studioIdentSrc, studioIdentPoster,
  };
}
