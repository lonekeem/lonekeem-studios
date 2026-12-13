// AQG-112: 4-digit friend room codes.
// A coded room uses the room id "code-NNNN". The town's Net transport names its channel 'atq-mp-' + room, so code 4821 lives on
// 'atq-mp-code-4821' — separate from every public room ('atq-mp-w-…'). Coded rooms are never listed in the public world lobby
// (world.js skips the lobby presence track for them) and Quick Join never picks them.
// To keep two friend groups from landing on the same code, each coded room also joins a small presence channel
// 'atq-roomcodes' that only lists which codes are in use (one track on enter, one untrack on exit — no stream traffic,
// so the 24 msg/s game budget is untouched). Create picks a code that is not listed there.
import { sb } from './online.js';

export const CODE_PREFIX = 'code-';
export const codeOfRoom = room => { const m = /^code-(\d{4})$/.exec(String(room || '')); return m ? m[1] : null; };
export const roomOfCode = code => CODE_PREFIX + String(code);
export const cleanCode = s => String(s || '').replace(/\D/g, '').slice(0, 4);
export const isLocalHost = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

// easy-to-guess / easy-to-mistype codes are never handed out
const WEAK = new Set(['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1234', '4321', '0123', '9876', '1212', '6969', '2580']);
const rand4 = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 10000).padStart(4, '0'); };
export function randomCode(used = new Set()) {
  for (let i = 0; i < 200; i++) { const c = rand4(); if (!WEAK.has(c) && !used.has(c)) return c; }
  return rand4();
}

// ---------- registry of codes in use (presence) ----------
let reg = null; // { ch, client, ready, p }
function testReg() { // localhost-only stand-in so tests never touch the real project
  if (!isLocalHost() || !window.__ATQ_TEST_ROOMCODES) return null;
  return window.__ATQ_TEST_ROOMCODES;
}
async function registry(timeout = 6000) {
  if (reg && reg.ready) return reg;
  if (reg) { try { await reg.p; if (reg && reg.ready) return reg; } catch (e) { /* retry below */ } }
  const c = await sb();
  const key = Math.random().toString(36).slice(2, 10);
  // v1.9.233 Join fix: supabase-js 2.119 only turns presence ON for this socket when the channel has a presence listener (or
  // presence.enabled) BEFORE subscribe(). Without one the server never sent us the list, so "Join" always saw an empty registry and
  // said "No friend room with code NNNN is open right now" even while the room was open. Enable it explicitly + keep a sync listener,
  // and remember the first sync so the reader waits for the real list instead of a fixed 700 ms guess.
  const R = { ch: c.channel('atq-roomcodes', { config: { presence: { key, enabled: true } } }), client: c, ready: false, key, synced: false };
  R.syncP = new Promise(res => { R.syncRes = res; });
  R.ch.on('presence', { event: 'sync' }, () => { R.synced = true; if (R.syncRes) { R.syncRes(true); R.syncRes = null; } });
  reg = R;
  R.p = new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('room code list timed out')), timeout);
    R.ch.subscribe(s => { if (s === 'SUBSCRIBED') { clearTimeout(t); R.ready = true; res(R); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') { clearTimeout(t); rej(new Error(s)); } });
  });
  try { await R.p; } catch (e) { if (reg === R) reg = null; try { c.removeChannel(R.ch); } catch (x) { /* ignore */ } throw e; }
  return R;
}
export function codesInUse() {
  const T = testReg(); if (T) return new Set(T.used || []);
  const out = new Set(); if (!reg || !reg.ready) return out;
  const st = reg.ch.presenceState(); for (const k in st) for (const m of st[k]) if (m && /^\d{4}$/.test(m.code || '')) out.add(m.code);
  return out;
}
/** Codes currently in use, or null if the list can't be reached (offline / blocked). */
/** Pass want (a code being joined) to keep listening a little longer for it: the first presence sync can land before the full list does. */
export async function fetchCodesInUse(want) {
  const T = testReg(); if (T) { await new Promise(r => setTimeout(r, 50)); return new Set(T.used || []); }
  try {
    const R = await registry(); const end = Date.now() + 3500;
    if (!R.synced) await Promise.race([R.syncP, new Promise(r => setTimeout(r, 2500))]);
    await new Promise(r => setTimeout(r, 150));
    if (want) while (!codesInUse().has(want) && Date.now() < end) await new Promise(r => setTimeout(r, 150));
    return codesInUse();
  } catch (e) { return null; }
}
let held = null; // code this client currently advertises
/** Called by the town when a coded room starts: advertise the code while we are inside. */
export async function holdCode(code) {
  const T = testReg(); if (T) { (T.held = T.held || []).push(code); if (!T.keepUsedSeparate) (T.used = T.used || []).push(code); return true; }
  try { const R = await registry(8000); held = code; await R.ch.track({ code, at: Date.now() }); return true; } catch (e) { return false; }
}
export async function releaseCode() {
  const T = testReg(); if (T) { T.released = (T.released || 0) + 1; return; }
  held = null; const R = reg; reg = null; if (!R) return;
  try { await R.ch.untrack(); } catch (e) { /* ignore */ }
  try { R.client.removeChannel(R.ch); } catch (e) { /* ignore */ }
}

/** New code for "Create Friend Room": random, not weak, not currently in use. */
export async function newRoomCode() {
  const used = (await fetchCodesInUse()) || new Set();
  return { code: randomCode(used), checked: true, avoided: used.size };
}

// ---------- clipboard ----------
export async function copyText(text) {
  try { if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* fall through */ }
  try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
}
