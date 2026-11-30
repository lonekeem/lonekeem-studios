// Phone vibration for car hits and similar impacts.
// Android web: navigator.vibrate. Capacitor APK: @capacitor/haptics when present.
// iOS Safari has no vibrate API — this is a no-op there.
export function vibrateEnabled() {
  try {
    const S = window.__atq && window.__atq.settings;
    if (S && S.vibrate === false) return false;
    return true;
  } catch (e) { return true; }
}

export function vibrateHit(kind = 'mid') {
  if (!vibrateEnabled()) return;
  try {
    const ms = kind === 'hard' ? 80 : kind === 'mid' ? 40 : 18;
    const pat = kind === 'hard' ? [40, 30, 80, 20, 50] : kind === 'mid' ? [30, 20, 45] : [18];
    const cap = typeof window !== 'undefined' && window.Capacitor;
    const H = cap && cap.Plugins && cap.Plugins.Haptics;
    if (H) {
      const style = kind === 'hard' ? 'HEAVY' : kind === 'mid' ? 'MEDIUM' : 'LIGHT';
      if (H.impact) H.impact({ style });
      else if (H.vibrate) H.vibrate({ duration: ms });
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pat);
  } catch (e) { /* unsupported (iOS Safari) or plugin missing */ }
}

export function vibrateTest() { vibrateHit('mid'); }
