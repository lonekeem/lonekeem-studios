// AQG-152: all phone vibration / haptics removed at Keem's request. These exports stay as
// no-ops so any caller (car hits, impacts) can never make the phone vibrate.
export function vibrateEnabled() { return false; }
export function vibrateHit(_kind = 'mid') { /* no-op: vibrations removed */ }
export function vibrateTest() { /* no-op: vibrations removed */ }
