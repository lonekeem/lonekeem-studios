// Local blocked-players list (voice chat safety, AQG-voice). Stored in atq.blocked.v1 and carried in the cloud save (cloud.js / savemerge.js).
// Shape: { v: 1, b: { key: { uid, name, at } }, u: { key: at } }  — key = account uid, or 'n:<lowercase name>' for guests without an account.
// b = blocked, u = unblocked tombstones, so a merge between two devices keeps whichever action happened last.
export const BLOCK_KEY = 'atq.blocked.v1';
const LS = () => { try { return localStorage; } catch (e) { return null; } };
const nameKey = n => 'n:' + String(n || '').trim().toLowerCase().slice(0, 24);
export const blockKey = (uid, name) => (uid ? String(uid) : (name ? nameKey(name) : null));
function norm(o) { const d = (o && typeof o === 'object') ? o : {}; return { v: 1, b: (d.b && typeof d.b === 'object') ? d.b : {}, u: (d.u && typeof d.u === 'object') ? d.u : {} }; }
export function readBlocked() { try { return norm(JSON.parse((LS() && LS().getItem(BLOCK_KEY)) || 'null')); } catch (e) { return norm(null); } }
function write(d) { try { LS() && LS().setItem(BLOCK_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ } try { window.dispatchEvent(new CustomEvent('atq-blocked')); } catch (e) { /* ignore */ } }
/** Is this player blocked? Matches the account uid first, then the guest name key. */
export function isBlocked(uid, name) {
  const d = readBlocked();
  if (uid && d.b[String(uid)]) return true;
  if (name && d.b[nameKey(name)] && !d.b[nameKey(name)].uid) return true;
  return false;
}
export function blockPlayer(uid, name) { const k = blockKey(uid, name); if (!k) return false; const d = readBlocked(); d.b[k] = { uid: uid || null, name: String(name || 'Survivor').slice(0, 24), at: Date.now() }; delete d.u[k]; write(d); return true; }
export function unblockPlayer(key) { const d = readBlocked(); if (!d.b[key]) return false; delete d.b[key]; d.u[key] = Date.now(); write(d); return true; }
export function blockedList() { const d = readBlocked(); return Object.entries(d.b).map(([key, v]) => ({ key, uid: v.uid || null, name: v.name || 'Survivor', at: v.at || 0 })).sort((a, b) => b.at - a.at); }
/** Cloud merge: per key the newest action (block or unblock) wins. */
export function mergeBlocked(a, b) {
  if (!a && !b) return null; const A = norm(a), B = norm(b); const out = { v: 1, b: {}, u: {} };
  const keys = new Set([...Object.keys(A.b), ...Object.keys(A.u), ...Object.keys(B.b), ...Object.keys(B.u)]);
  for (const k of keys) {
    const bl = [A.b[k], B.b[k]].filter(Boolean).sort((x, y) => (y.at || 0) - (x.at || 0))[0] || null;
    const un = Math.max(+A.u[k] || 0, +B.u[k] || 0);
    if (bl && (bl.at || 0) >= un) out.b[k] = bl; else if (un) out.u[k] = un;
  }
  return out;
}
export function applyCloudBlocked(cloud) { if (!cloud || typeof cloud !== 'object') return; const m = mergeBlocked(readBlocked(), cloud); if (m) write(m); }
export const BLOCK_API = { isBlocked, list: blockedList, block: blockPlayer, unblock: unblockPlayer };
// other screens (invites, DMs, lobby) can check window.__atqBlocked.isBlocked(uid, name)
if (typeof window !== 'undefined') window.__atqBlocked = BLOCK_API;
