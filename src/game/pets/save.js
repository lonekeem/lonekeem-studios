// Device save for the equipped pet, its name, and which paid pets are unlocked.
// localStorage only (same idea as other on-device settings). Nothing here is a Supabase column.
import { PETS, petById } from './catalog.js';
import { loadSave, writeSave, defaultSave } from '../data.js';

const KEY = 'atq.pets.v1';
let state = null;

const ls = () => { try { return localStorage; } catch (e) { return null; } };

export function cleanName(s, fallback) {
  let t = String(s == null ? '' : s).replace(/[^\w\s'.-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  if (!t) t = fallback || 'Pal';
  return t;
}

function blank() { return { eq: null, names: {}, owned: [] }; }

function read() {
  const L = ls(); let raw = null;
  try { raw = L && JSON.parse(L.getItem(KEY) || 'null'); } catch (e) { raw = null; }
  const s = blank();
  if (raw && typeof raw === 'object') {
    if (petById(raw.eq)) s.eq = raw.eq;
    if (raw.names && typeof raw.names === 'object') {
      for (const p of PETS) if (raw.names[p.id] != null) s.names[p.id] = cleanName(raw.names[p.id], p.defName);
    }
    if (Array.isArray(raw.owned)) s.owned = [...new Set(raw.owned.filter(id => { const p = petById(id); return p && p.price > 0; }))];
  }
  return s;
}

function st() { if (!state) state = read(); return state; }

function commit() {
  const L = ls(); try { if (L) L.setItem(KEY, JSON.stringify(st())); } catch (e) { /* private mode */ }
  try { dispatchEvent(new CustomEvent('atq:pet')); } catch (e) { /* no window */ }
}

export function petState() { return st(); }

export function ownsPet(id) {
  const p = petById(id); if (!p) return false;
  if (!(p.price > 0)) return true;
  return st().owned.includes(id);
}

export function petName(id) {
  const p = petById(id); if (!p) return '';
  return st().names[id] || p.defName;
}

/** Equipped pet, or null when the player is going alone. */
export function equippedPet() {
  const id = st().eq; const p = petById(id);
  if (!p || !ownsPet(id)) return null;
  return { id: p.id, name: petName(p.id), spec: p };
}

export function setPetName(id, name) {
  const p = petById(id); if (!p) return '';
  st().names[id] = cleanName(name, p.defName);
  commit();
  return st().names[id];
}

export function equipPet(id) {
  if (id == null || id === '' || id === 'none') { st().eq = null; commit(); return null; }
  const p = petById(id); if (!p || !ownsPet(id)) return equippedPet();
  st().eq = p.id; commit(); return equippedPet();
}

function saveObj() {
  try { if (window.__atq && window.__atq.save) return window.__atq.save; } catch (e) { /* ignore */ }
  const L = ls(); return (L && loadSave(L)) || defaultSave();
}

export function cashNow() {
  try {
    const T = window.__mpTown;
    if (T && document.body.classList.contains('mptown') && T.bag) return T.bag.count('cash') | 0;
  } catch (e) { /* story wallet */ }
  return saveObj().cash | 0;
}

/** Spend n in-game dollars. Returns the new balance, or null if the player is short. */
export function spendCash(n) {
  n = n | 0; if (n <= 0) return cashNow();
  try {
    const T = window.__mpTown;
    if (T && document.body.classList.contains('mptown') && T.bag) {
      if ((T.bag.count('cash') | 0) < n) return null;
      if (!T.bag.remove('cash', n)) return null;
      try { T.syncBagToSave && T.syncBagToSave(); } catch (e) { /* wallet */ }
      return T.bag.count('cash') | 0;
    }
  } catch (e) { /* story wallet */ }
  const s = saveObj();
  if ((s.cash | 0) < n) return null;
  s.cash = (s.cash | 0) - n;
  const L = ls(); if (L) writeSave(L, s);
  try { const g = window.__atq && window.__atq.game; if (g && g.save && g.save !== s) g.save.cash = s.cash; } catch (e) { /* mirror */ }
  return s.cash | 0;
}

/** Buy (if needed) and equip. `short` means not enough in-game cash. */
export function buyPet(id) {
  const p = petById(id); if (!p) return { ok: false, why: 'unknown' };
  if (!ownsPet(id)) {
    if (p.price > 0) {
      const left = spendCash(p.price);
      if (left == null) return { ok: false, why: 'cash', need: p.price };
      st().owned = [...new Set([...st().owned, p.id])];
    }
  }
  st().eq = p.id; commit();
  return { ok: true, pet: equippedPet(), cash: cashNow() };
}

/** Short pet id + name for the multiplayer hello (look.pt). Position is never sent. */
export function stampLook(look) {
  if (!look) return look;
  const eq = equippedPet();
  if (!eq) delete look.pt;
  else look.pt = { i: eq.id, n: eq.name };
  return look;
}

export function readLookPet(look) {
  const pt = look && look.pt;
  if (!pt || typeof pt !== 'object') return null;
  const p = petById(pt.i); if (!p) return null;
  return { id: p.id, name: cleanName(pt.n, p.defName), spec: p };
}
