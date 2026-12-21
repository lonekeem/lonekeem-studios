// Online character roster: multiple saved survivors + a built-in Story Keem option.
// Story mode is unchanged (always canon Keem). This file is data only — no three.js.
import * as K from './look.js';
import { applySel, ALL_PARTS, LEGACY_HAIR } from './storeLook.js';
import { OUTFIT } from '../game/looks.js';
import { DEFAULT_SEL, hasProfile, getProfile, saveProfile } from './profile.js';
import { KEEM_SKIN, storyTints } from './keemStory.js';
import { isKeemCustomLook, isDefaultKeemDress, loadKeemCustom, saveKeemCustom, clearKeemCustom, keemDefaultLook } from './keemCustom.js';
import { withShopBag } from '../game/bags.js';

export const KEEM_ID = 'keem';
export const MAX_CHARS = 8;
const ROSTER = 'atq.mp.chars.v1';
const ACTIVE = 'atq.mp.activeChar';

const rd = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* quota / private mode */ } };
const rid = () => 'c-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);

export function keemLook() {
  const custom = loadKeemCustom();
  if (custom && isKeemCustomLook(custom)) return custom;
  const L = { exclusive: 'skin.keem_story', name: 'Keem', base: 'mp_m1' };
  try {
    const sel = JSON.parse(localStorage.getItem('atq3.look') || 'null');
    if (sel && sel.outfit) L.outfit = sel.outfit;
    if (sel && sel.sk) L.sk = sel.sk;
  } catch (e) { /* ignore */ }
  return L;
}

function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
// v1.9.103: a saved character can use the real Story Keem model as its body (sel.story, admin's Character screen only; the server
// still locks the flag to the admin account). Its colour edits live in sel.sk. The regular-body look stays in the slot, so switching back is lossless.
function withStory(L, sel) {
  if (sel && sel.story) { L.exclusive = KEEM_SKIN; const t = storyTints({ sk: sel.sk }); if (Object.keys(t).length) L.sk = t; else delete L.sk; }
  else { delete L.exclusive; delete L.sk; }
  return L;
}

function readRoster() {
  const r = rd(ROSTER);
  if (r && Array.isArray(r.slots)) return { v: 1, slots: r.slots, active: r.active || null };
  return null;
}

function writeRoster(r) { wr(ROSTER, { v: 1, slots: r.slots, active: r.active || null }); }

function lookFromSel(sel, name, baseLook) {
  const base = clone(baseLook || K.defaultLook('mp_m1'));
  const L = applySel(base, Object.assign({}, DEFAULT_SEL, sel || {}), ALL_PARTS, OUTFIT);
  L.name = name || L.name || 'Survivor';
  withStory(L, sel); // custom slots are Story Keem only when the admin picked that body for them
  if (!L.base) L.base = 'mp_m1';
  return L;
}

/** One-time: fold the existing single profile look + old creator slots into the roster. */
export function migrateRoster() {
  const cur = readRoster();
  if (cur && cur.slots && cur.slots.length) {
    if (!cur.active) { cur.active = cur.slots[0].id; writeRoster(cur); }
    return cur;
  }
  const slots = [];
  try {
    if (hasProfile()) {
      const p = getProfile();
      if (p) {
        const look = p.look && !p.look.exclusive ? p.look : lookFromSel(p.sel, p.name, p.look);
        slots.push({ id: 'c-profile', name: p.name || look.name || 'Survivor', sel: Object.assign({}, DEFAULT_SEL, p.sel || {}), look: clone(look), createdAt: p.createdAt || Date.now(), updatedAt: Date.now() });
      }
    }
  } catch (e) { /* ignore */ }
  try {
    const old = K.loadSlots() || [];
    for (const l of old) {
      if (!l || typeof l !== 'object') continue;
      const name = l.name || 'Survivor';
      // skip near-duplicates of the profile look we already added
      if (slots.some(s => s.name === name && s.look && s.look.hair && l.hair && s.look.hair.id === l.hair.id)) continue;
      if (slots.length >= MAX_CHARS) break;
      slots.push({ id: rid(), name, sel: Object.assign({}, DEFAULT_SEL), look: K.normalize(clone(l)), createdAt: Date.now(), updatedAt: Date.now() });
    }
  } catch (e) { /* ignore */ }
  const active = slots[0] ? slots[0].id : KEEM_ID;
  const r = { v: 1, slots, active };
  writeRoster(r);
  return r;
}

function roster() { return migrateRoster(); }

export function listSlots() { return roster().slots.slice(); }

export function listPlayable() {
  const r = roster();
  const keem = { id: KEEM_ID, kind: 'keem', name: 'Keem', look: keemLook() };
  return [keem, ...r.slots.map(s => ({ id: s.id, kind: 'custom', story: !!(s.sel && s.sel.story), name: s.name, sel: s.sel, look: s.look }))];
}

export function getActiveId() {
  const r = roster();
  const id = r.active || (typeof localStorage !== 'undefined' && localStorage.getItem(ACTIVE)) || null;
  if (id === KEEM_ID) return KEEM_ID;
  if (id && r.slots.some(s => s.id === id)) return id;
  return r.slots[0] ? r.slots[0].id : KEEM_ID;
}

export function setActiveId(id) {
  const r = roster();
  if (id !== KEEM_ID && !r.slots.some(s => s.id === id)) return getActiveId();
  r.active = id;
  writeRoster(r);
  try { localStorage.setItem(ACTIVE, id); } catch (e) { /* ignore */ }
  // keep the single-look keys in sync with the chosen custom (not Keem), so older code paths stay correct
  if (id !== KEEM_ID) {
    const s = r.slots.find(x => x.id === id);
    if (s) {
      try { K.saveLook(Object.assign({}, s.look, { name: s.name })); } catch (e) { /* ignore */ }
      try { if (s.sel) saveProfile({ sel: s.sel, look: s.look }, { silent: true }); } catch (e) { /* ignore */ }
    }
  }
  return id;
}

/** The custom character a plain "My Character" edit should dress: the active one, else the most recently changed one (null = none yet). */
export function editTargetId() {
  const r = roster(); const id = getActiveId();
  if (id && id !== KEEM_ID && r.slots.some(s => s.id === id)) return id;
  const s = r.slots.slice().sort((a, b) => (+b.updatedAt || 0) - (+a.updatedAt || 0))[0];
  return s ? s.id : null;
}

export function getChar(id) { return listPlayable().find(c => c.id === id) || null; }

/** True when the player picked a store outfit or cosmetic piece (not just the default Story Keem clothes). */
export function hasStoreWear(sel, look) {
  const oid = (sel && sel.outfit) || null;
  if (oid && oid !== 'classic' && oid !== 'varsityB') return true;
  const parts = (sel && sel.parts) || (look && look.parts) || {};
  for (const v of Object.values(parts)) if (v && v !== 'none') return true;
  if (look && look.worn && oid && oid !== 'classic') return true;
  return false;
}

/** A story-Keem hello (no worn clothes yet) becomes the modular Keem body so edits start from his real clothes, not a blank mannequin. */
export function playableBase(look) {
  if (look && look.exclusive === KEEM_SKIN && !look.worn && !look.keemCustom) return keemDefaultLook();
  if (look && (look.worn || look.hair)) return K.normalize(clone(look));
  return K.normalize(clone(look || K.defaultLook('mp_m1')));
}

const HAIR_REV = Object.fromEntries(Object.entries(LEGACY_HAIR).map(([k, v]) => [v, k]));
const BEARD_REV = { none: 'none', stubble: 'stubble', strap: 'jaw', goatee: 'goatee', full: 'full', boxed: 'boxed', lumber: 'lumber', circle: 'circle', soul: 'soul', curtain: 'curtain' };

/** Highlight state for the profile screen. The mesh itself is the saved look, not this summary. */
export function selFromLook(look, prev) {
  const sel = Object.assign({}, DEFAULT_SEL, prev || {}, { parts: Object.assign({}, (prev && prev.parts) || {}) });
  if (!look) return sel;
  if (look.outfit) sel.outfit = look.outfit;
  if (['mp_m1', 'mp_m2', 'mp_f1', 'mp_f2', 'mp_c_m1', 'mp_c_m2', 'mp_c_f1', 'mp_c_f2'].includes(look.base)) sel.base = look.base;
  if (look.voice) sel.voice = look.voice;
  if (look.hair) {
    sel.hair = HAIR_REV[look.hair.id] || look.hair.id || sel.hair;
    if (look.hair.c) sel.hairColor = look.hair.c;
  }
  if (look.beard && look.beard.id) sel.beard = BEARD_REV[look.beard.id] || sel.beard;
  if (look.stache && look.stache.id) sel.stache = look.stache.id;
  if (look.eyes) {
    if (look.eyes.s != null) sel.eyeShape = look.eyes.s;
    if (look.eyes.col) sel.eyes = look.eyes.col;
    if (look.eyes.size != null) sel.eyeSize = look.eyes.size;
  }
  if (look.brows && look.brows.s != null) sel.browStyle = look.brows.s;
  if (look.nose && look.nose.s != null) sel.noseStyle = look.nose.s;
  if (look.mouth && look.mouth.s != null) sel.mouthStyle = look.mouth.s;
  if (look.makeup) sel.makeup = { shadow: look.makeup.shadow || 0, liner: look.makeup.liner || 0, blush: look.makeup.blush || 0, lip: look.makeup.lip || 0 };
  const piece = (p) => (p && p.id ? { id: p.id, c: p.c, c2: p.c2, p: p.p || 0, sole: p.sole, lace: p.lace, sp: p.sp, m: p.m, g: p.g } : 'none');
  sel.parts = Object.assign({}, sel.parts);
  if (look.worn) for (const sl of ['top', 'jacket', 'pants', 'shoes', 'gloves']) if (sl in look.worn) sel.parts[sl] = piece(look.worn[sl]);
  if (look.acc) {
    for (const sl of ['hat', 'glasses', 'earL', 'earR', 'neck', 'belt']) sel.parts[sl] = piece(look.acc[sl]);
    if (look.acc.pierce) sel.parts.pierce = look.acc.pierce.slice();
    sel.glasses = !!(look.acc.glasses && look.acc.glasses.id);
    sel.pack = !!(look.acc.bag && look.acc.bag.id);
  }
  return sel;
}

/** Save the exact look the player is wearing. Town, survival, and other players all read this object back. */
export function commitAppearance(look, selPatch, opts = {}) {
  if (!look) return null;
  const id = opts.slotId || getActiveId();
  const full = playableBase(look);
  full.exact = true;
  full.name = String(full.name || (id === KEEM_ID ? 'Keem' : 'Survivor')).replace(/[<>]/g, '').trim().slice(0, 18) || 'Survivor';
  let merged = null;
  if (id === KEEM_ID) {
    full.name = 'Keem';
    full.exclusive = KEEM_SKIN;
    full.base = 'mp_m1';
    full.voice = full.voice || 'jamal';
    if (isDefaultKeemDress(full)) { clearKeemCustom(); delete full.keemCustom; }
    else { full.keemCustom = true; saveKeemCustom(full); }
    try { setActiveId(KEEM_ID); } catch (e) { /* roster */ }
  } else {
    const prev = (getChar(id) && getChar(id).sel) || (getProfile() && getProfile().sel) || {};
    merged = Object.assign({}, DEFAULT_SEL, prev, selPatch || {});
    if (selPatch && selPatch.parts) merged.parts = selPatch.parts;
    else if (prev.parts) merged.parts = prev.parts;
    const slot = upsertChar({ id: id && id !== KEEM_ID ? id : undefined, name: full.name, sel: merged, look: full });
    if (slot) try { setActiveId(slot.id); } catch (e) { /* roster */ }
  }
  try { K.saveLook(full); } catch (e) { /* quota */ }
  try {
    if (hasProfile()) {
      const prevSel = (getProfile() && getProfile().sel) || {};
      const sel = merged || Object.assign({}, DEFAULT_SEL, prevSel, selPatch || {});
      if (selPatch && selPatch.parts) sel.parts = selPatch.parts;
      saveProfile({ look: full, sel }, { silent: !!opts.silent });
    }
  } catch (e) { /* profile */ }
  if (opts.broadcast !== false) {
    try {
      const town = typeof window !== 'undefined' && window.__mpTown;
      if (town && town.wearLook) town.wearLook(Object.assign({}, full));
    } catch (e) { /* not in town */ }
  }
  return full;
}

/** Write a shop / creator look onto the active playable character so the next town spawn wears it. */
export function applyLookToActive(look, sel) {
  try { if (look) K.saveLook(look); } catch (e) { /* ignore */ }
  try {
    const r = roster();
    const id = getActiveId();
    if (id && id !== KEEM_ID) {
      const s = r.slots.find(x => x.id === id);
      if (s) {
        if (sel) s.sel = Object.assign({}, s.sel || {}, sel);
        if (look) {
          const stored = clone(look);
          if (stored.worn || stored.hair) stored.exact = true;
          s.look = stored;
        }
        s.updatedAt = Date.now();
        writeRoster(r);
      }
    }
    else if (id === KEEM_ID && look) {
      if (look.keemCustom || look.worn) saveKeemCustom(look); else clearKeemCustom();
    }
    // Default Keem is not a roster slot; outfit tints stay in atq3.look and a full custom look in atq.mp.keemLook.
  } catch (e) { /* ignore */ }
}

/** Look actually spawned in town and sent to peers.
 *  Play as Keem keeps the exact v1.9.70 Story Keem mesh until he customizes; then peers get the full modular look. */
export function getPlayLook(id) {
  const cid = id || getActiveId();
  if (cid === KEEM_ID) return withShopBag(keemLook());
  const s = roster().slots.find(x => x.id === cid);
  if (!s) return keemLook();
  const name = s.name || 'Survivor';
  // exact: this is the mesh the player saved. Rebuilding from the short sel list dropped colours, pieces, hair, and face.
  const L = (s.look && s.look.exact && (s.look.worn || s.look.hair))
    ? K.normalize(clone(s.look))
    : (s.sel ? lookFromSel(s.sel, name, s.look) : K.normalize(clone(s.look || K.defaultLook('mp_m1'))));
  L.name = name;
  withStory(L, s.sel);
  if (!L.base) L.base = 'mp_m1';
  if (s.sel && s.sel.outfit && !L.outfit) L.outfit = s.sel.outfit;
  if (s.look && s.look.exact) L.exact = true;
  return withShopBag(L);
}

export function upsertChar({ id, name, sel, look } = {}) {
  const r = roster();
  const n = String(name || 'Survivor').replace(/[<>]/g, '').trim().slice(0, 18) || 'Survivor';
  const L = look ? clone(look) : lookFromSel(sel, n, null);
  L.name = n;
  const prev = id && id !== KEEM_ID ? r.slots.find(x => x.id === id) : null;
  withStory(L, sel || (prev && prev.sel));
  if (!L.base) L.base = 'mp_m1';
  if (id && id !== KEEM_ID) {
    const i = r.slots.findIndex(s => s.id === id);
    if (i >= 0) {
      r.slots[i] = Object.assign({}, r.slots[i], { name: n, sel: Object.assign({}, DEFAULT_SEL, sel || r.slots[i].sel || {}), look: L, updatedAt: Date.now() });
      writeRoster(r);
      return r.slots[i];
    }
  }
  if (r.slots.length >= MAX_CHARS) return null;
  const slot = { id: id && id !== KEEM_ID ? id : rid(), name: n, sel: Object.assign({}, DEFAULT_SEL, sel || {}), look: L, createdAt: Date.now(), updatedAt: Date.now() };
  r.slots.push(slot);
  if (!r.active || r.active === KEEM_ID) r.active = slot.id;
  writeRoster(r);
  return slot;
}

export function removeChar(id) {
  if (!id || id === KEEM_ID) return false;
  const r = roster();
  const n = r.slots.length;
  r.slots = r.slots.filter(s => s.id !== id);
  if (r.slots.length === n) return false;
  if (r.active === id) r.active = r.slots[0] ? r.slots[0].id : KEEM_ID;
  writeRoster(r);
  return true;
}

/** Snapshot for cloud sync (inside profile p_data). */
export function exportRoster() {
  const r = roster();
  return { v: 1, slots: r.slots, active: r.active || getActiveId() };
}

export function importRoster(data) {
  if (!data || !Array.isArray(data.slots)) return roster();
  const have = new Map((readRoster() && readRoster().slots || []).map(s => [s.id, s]));
  for (const s of data.slots) {
    if (!s || !s.id || s.id === KEEM_ID) continue;
    const mine = have.get(s.id); // v1.9.233: a cloud copy older than this device's edit must not undo freshly saved clothes
    if (mine && (+mine.updatedAt || 0) > (+s.updatedAt || 0)) continue;
    have.set(s.id, {
      id: s.id,
      name: String(s.name || 'Survivor').slice(0, 18),
      sel: Object.assign({}, DEFAULT_SEL, s.sel || {}),
      look: s.look ? clone(s.look) : lookFromSel(s.sel, s.name),
      createdAt: s.createdAt || Date.now(),
      updatedAt: s.updatedAt || Date.now()
    });
  }
  const slots = [...have.values()].slice(0, MAX_CHARS);
  const active = (data.active === KEEM_ID || slots.some(s => s.id === data.active)) ? data.active : (slots[0] ? slots[0].id : KEEM_ID);
  const r = { v: 1, slots, active };
  writeRoster(r);
  return r;
}

if (typeof window !== 'undefined') window.__atqChars = { KEEM_ID, listPlayable, listSlots, getActiveId, setActiveId, getPlayLook, upsertChar, removeChar, migrateRoster, exportRoster, importRoster, keemLook, commitAppearance, playableBase, selFromLook };
