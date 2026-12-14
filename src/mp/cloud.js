// Profile cloud sync for Google accounts (guests stay local-only). Owns: Supabase auth -> profile pull/push.
//
// LOCAL PROFILE INTERFACE: fix/customize ships src/mp/profile.js with
//   getProfile() -> profile|null, saveProfile(p) -> profile, hasProfile(), onProfileChange(cb), registerProfileSync({ pull, push })
//   profile = { v:1, name, uid, email, avatarUrl, sel, look, cash, owned, stats, createdAt, updatedAt }
// Cloud: public.profile_load / public.profile_save (supabase/migrations/20261121_profile_sync.sql, own-row RLS). The cloud copy holds
// the whole story save (cash, weapons, outfits, progress), selections, character, name, photo and Survival best.
import { sb, getUser } from './online.js';
import { googleAllowed } from '../ui/gate.js';
import { mergePayload } from './savemerge.js';
import { BLOCK_KEY, applyCloudBlocked } from './blocklist.js';
import { mergeWeekly } from '../ui/weeklyCore.js';
import { mergePass, PASS_KEY } from '../ui/survivorPassCore.js'; // AQG-SP Survivor Pass
import { mergeAch } from '../ui/achCore.js';
import { mergeSP, SPASS_KEY } from '../game/meta/passCore.js'; // AQG-META Season Pass
import { mergeLogin, LOGIN_KEY } from '../ui/loginCore.js'; // AQG-106 Daily Login Rewards (merged: a claim is never undone, the clock high-water mark only goes up)
import { SH_KEY, mergeSafehouse } from './town/safehouseCore.js';
import { FS_KEY, mergeFarmStash } from './town/farmStashCore.js'; // AQG-113 Farm Storage Chest
import { STORY_KEY, mergeDone } from './coop/storyCore.js';
import { isThinSave, onSaveWritten } from '../game/data.js';
const LSx = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } };
const rd = k => { try { return JSON.parse(LSx.get(k) || 'null'); } catch (e) { return null; } }, wr = (k, v) => LSx.set(k, JSON.stringify(v));
const META = 'atq.profile.v1', SEL = 'atq3.look', LOOK = 'atq.mp.look.v1', SAVE = 'atq3_save', BEST = 'atq3.survBest';
const ACH = 'atq.ach.v1'; // AQG-139 Achievements (merged: stats only go up, unlocks + claims never undone)
const WEEKLY = 'atq.weekly.v1'; // v1.9.164 Weekly Challenges (merged: progress only goes up, claims never undone)
const REWARDS = 'atq.rewards.v1', DAILIES = 'atq.dailies.v1', JOBS = 'atq.town.jobs', VISITED = 'atq.town.visited', SAFE = 'atq.town.safe';
const revKey = uid => 'atq.profile.rev.' + uid;

// ONE profile data layer: fix/customize's src/mp/profile.js (used by profileui.js, the new creator, My Character and the town).
// This module only adds the cloud: it registers itself as profile.js's sync hook (pull after Google sign-in, push after every save).
import * as PROFILE from './profile.js';
import { exportRoster, importRoster } from './chars.js';
let P = PROFILE; PROFILE.registerProfileSync({ pull: (u) => pull(u), push: (p) => push(p) });
const ready = Promise.resolve(PROFILE);
export const profiles = () => ready;
export const profileScreen = () => import('./profileui.js');
/** The profile screen (welcome / create / edit) with Google sign-in that comes back to the Online tab. Resolves with the profile or null. */
export async function openProfileScreen(mode = 'auto', opts = {}) { await autoSync().catch(() => {}); const { openProfile } = await import('./profileui.js'); return openProfile({ mode, slotId: opts.slotId, asNew: opts.asNew, onSignIn: googleAllowed() ? async () => { const o = await import('./online.js'); await o.signInGoogle('online'); } : null }); }
/** Signed in with Google but this device has not loaded that account's profile yet (e.g. right after the redirect): do it now. */
let autoP = null;
export function autoSync() { if (!googleAllowed()) return Promise.resolve({ state: 'blocked' }); if (autoP) return autoP; autoP = (async () => { const u = await getUser().catch(() => null); if (!u || !u.id) return { state: 'guest' }; const cur = PROFILE.getProfile(); if (cur && cur.uid === u.id) return { state: 'synced' }; return syncOnSignIn(); })().finally(() => { setTimeout(() => { autoP = null; }, 3000); }); return autoP; }

// ---------- cloud hooks ----------
const status = new Set(); export const onSyncStatus = fn => { status.add(fn); return () => status.delete(fn); };
const emit = (w, d) => status.forEach(fn => { try { fn(w, d); } catch (e) { /* ignore */ } });
// v1.9.85: settings sync + safe merge (never lose progress) + offline queue. FP = what this device last synced; AT = when it first changed since.
const SETS = 'atq3.settings', FP = 'atq.cloud.fp', AT = 'atq.cloud.at', PEND = 'atq.cloud.pending';
const syncSets = () => { const s = rd(SETS); if (!s || typeof s !== 'object') return null; const o = Object.assign({}, s); delete o.qual; delete o.qualUser; delete o.btnLay; return o; };
const fp = () => [LSx.get(SAVE), LSx.get(SEL), LSx.get(BEST), JSON.stringify(syncSets())].join('|');
function touch() { if (fp() !== LSx.get(FP)) { if (!LSx.get(AT)) LSx.set(AT, String(Date.now())); return true; } return false; }
const synced = () => { LSx.set(FP, fp()); LSx.del(AT); LSx.del(PEND); LSx.del('atq.cloud.reset'); };
const localAt = () => +(LSx.get(AT) || 0);
const extraBag = () => ({ keemLook: rd('atq.mp.keemLook'), look: rd(LOOK), rewards: rd(REWARDS), dailies: rd(DAILIES), weekly: rd(WEEKLY), pass: rd(PASS_KEY), ach: rd(ACH), login: rd(LOGIN_KEY), town: { jobs: rd(JOBS), visited: rd(VISITED), safe: rd(SAFE), safehouse: rd(SH_KEY), farmChest: rd(FS_KEY), storyDone: rd(STORY_KEY) }, survCk: rd('atq3.survCk'), blocked: rd(BLOCK_KEY) });
const extraBagMeta = () => ({ spass: rd(SPASS_KEY) }); // AQG-META
const payload = () => ({ v: 1, save: rd(SAVE), sel: rd(SEL), survBest: +(LSx.get(BEST) || 0), stats: (rd(META) || {}).stats || {}, chars: exportRoster(), settings: syncSets(), ...extraBag(), ...extraBagMeta(), reset: LSx.get('atq.cloud.reset') === '1', at: localAt() || Date.now() });
function applyCloudData(d) { if (!d) return; if (d.spass && typeof d.spass === 'object') { const sm = mergeSP(rd(SPASS_KEY), d.spass); if (sm) wr(SPASS_KEY, sm); } /* AQG-META */ if (d.save && typeof d.save === 'object') { const j = JSON.stringify(d.save); LSx.set(SAVE, j); LSx.set(SAVE + '.bak', j); } if (d.settings && typeof d.settings === 'object') { const cur = rd(SETS) || {}; wr(SETS, Object.assign({}, cur, d.settings, { qual: cur.qual, qualUser: cur.qualUser, btnLay: cur.btnLay, hudv2: cur.hudv2, ctlRev: cur.ctlRev })); /* v1.9.106: classic layout is per-device; never let cloud turn hudv2 back on */ try { window.__atq && window.__atq.reloadSettings && window.__atq.reloadSettings(d.settings); } catch (e) { /* ignore */ } } if (d.sel) wr(SEL, d.sel); if (d.survBest) LSx.set(BEST, String(Math.max(+(LSx.get(BEST) || 0), d.survBest | 0))); if (d.chars) { try { importRoster(d.chars); } catch (e) { /* ignore */ } } if (d.keemLook) wr('atq.mp.keemLook', d.keemLook); if (d.look) wr(LOOK, d.look); if (d.rewards) wr(REWARDS, d.rewards); if (d.dailies) wr(DAILIES, d.dailies); if (d.weekly && typeof d.weekly === 'object') { const wm = mergeWeekly(rd(WEEKLY), d.weekly); if (wm) wr(WEEKLY, wm); } if (d.pass && typeof d.pass === 'object') { const pm = mergePass(rd(PASS_KEY), d.pass); if (pm) wr(PASS_KEY, pm); } if (d.ach && typeof d.ach === 'object') { const am = mergeAch(rd(ACH), d.ach); if (am) wr(ACH, am); try { import('../ui/achievements.js').then(m => m.renderAch()).catch(() => {}); } catch (e) { /* panel */ } } if (d.login && typeof d.login === 'object') { const lm = mergeLogin(rd(LOGIN_KEY), d.login); if (lm) wr(LOGIN_KEY, lm); } if (d.town && typeof d.town === 'object') { if (d.town.jobs) wr(JOBS, d.town.jobs); if (d.town.visited) wr(VISITED, d.town.visited); if (d.town.safe) wr(SAFE, d.town.safe); if (d.town.safehouse && typeof d.town.safehouse === 'object') { const sm = mergeSafehouse(rd(SH_KEY), d.town.safehouse); if (sm) { wr(SH_KEY, sm); if (sm.id) wr(SAFE, sm.id); } } if (d.town.farmChest && typeof d.town.farmChest === 'object') { const fm = mergeFarmStash(rd(FS_KEY), d.town.farmChest); if (fm) wr(FS_KEY, fm); } if (d.town.storyDone && typeof d.town.storyDone === 'object') { const sd = mergeDone(rd(STORY_KEY), d.town.storyDone); if (sd) wr(STORY_KEY, sd); } } if (d.survCk && typeof d.survCk === 'object' && (d.survCk.wave | 0) >= 1) { const cur = rd('atq3.survCk'); const cw = (cur && cur.wave) | 0; if ((d.survCk.wave | 0) >= cw) wr('atq3.survCk', d.survCk); } if (d.blocked && typeof d.blocked === 'object') { try { applyCloudBlocked(d.blocked); } catch (e) { /* blocked list */ } } try { window.__atq && window.__atq.reloadSave && window.__atq.reloadSave(); } catch (e) { /* ignore */ } }
const gAvatar = u => { const m = (u && u.user_metadata) || {}; const a = m.avatar_url || m.picture || ''; return /^https:\/\//.test(a) ? a : null; };
/** pull(user): the saved cloud profile for this Google account, or null when it has none yet. */
async function pull(user) {
  const c = await sb(); const { data, error } = await c.rpc('profile_load'); if (error) throw new Error(error.message);
  if (!data || !data.exists) { LSx.set(revKey(user.id), '0'); return null; }
  touch(); const cloudAt = Math.max(+(data.data && data.data.at) || 0, Date.parse(data.updated_at || 0) || 0);
  const local = payload();
  // A fresh install (or default save) must not count as a newer local change that rewinds the account.
  if (isThinSave(local.save)) local.at = 0;
  const use = mergePayload(local, Object.assign({}, data.data, { at: cloudAt }));
  applyCloudData(use); LSx.set(revKey(user.id), String(data.rev || 0));
  if (JSON.stringify(use.save) !== JSON.stringify(data.data && data.data.save)) { LSx.set(AT, String(Date.now())); setTimeout(() => { const q = P && P.getProfile(); q && q.uid && push(q).catch(() => {}); }, 3000); } else synced();
  emit('loaded', data);
  return { name: data.name || 'Survivor', uid: user.id, email: user.email || null, avatarUrl: data.avatar || gAvatar(user), look: data.look || null, sel: data.data.sel || null, stats: data.data.stats || {} };
}
let busy = false, again = false, pushT = 0;
/** push(profile): save this device's profile to the cloud (newest wins: if another device saved first, its copy is loaded instead). */
async function push(p) {
  if (!p || !p.uid) return; touch(); if (typeof navigator !== 'undefined' && navigator.onLine === false) { LSx.set(PEND, '1'); armRetry(); return; } const u = await getUser().catch(() => null); if (!u || u.id !== p.uid) return; if (busy) { again = true; return; } busy = true; emit('saving');
  try {
    const c = await sb(); const { data, error } = await c.rpc('profile_save', { p_name: p.name || 'Survivor', p_avatar: p.avatarUrl || null, p_look: p.look || null, p_data: payload(), p_rev: +(LSx.get(revKey(u.id)) || 0), p_force: false });
    if (error) throw new Error(error.message);
    if (data.conflict) { const cloudAt = Math.max(+(data.data && data.data.at) || 0, Date.parse(data.updated_at || 0) || 0); const m = mergePayload(payload(), Object.assign({}, data.data, { at: cloudAt })); applyCloudData(m); LSx.set(revKey(u.id), String(data.rev)); emit('conflict', data); again = true; }
    else { if (data.adjusted && data.data) applyCloudData(data.data); LSx.set(revKey(u.id), String(data.rev)); synced(); emit('saved', data); }
  } catch (e) { emit('error', e.message); if (/too fast/.test(e.message)) again = true; else { LSx.set(PEND, '1'); armRetry(); throw e; } }
  finally { busy = false; if (again) { again = false; clearTimeout(pushT); pushT = setTimeout(() => { const q = P && P.getProfile(); q && push(q).catch(() => {}); }, 2500); } }
}
/** After Google sign-in: load the saved profile ('loaded'), or tell the UI to create one ('new'). */
export async function syncOnSignIn() {
  const u = await getUser(); if (!u || !u.id) return { state: 'guest' }; const PR = await ready;
  const got = await PR.pullProfile(u);
  if (got) return { state: 'loaded', name: got.name };
  const cur = PR.getProfile(); const m = u.user_metadata || {};
  if (cur) { PR.saveProfile(Object.assign({}, cur, { uid: u.id, email: u.email || null, avatarUrl: cur.avatarUrl || gAvatar(u) })); return { state: 'uploaded', name: cur.name }; } // device profile becomes this account's profile
  return { state: 'new', suggest: String(m.full_name || m.name || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 16), uid: u.id, email: u.email || null, avatarUrl: gAvatar(u) };
}
/** Signing out: this device keeps the profile as a guest copy, but it stops syncing. */
export async function signedOut() { try { localStorage.removeItem('atq.profile.owner'); } catch (e) { /* ignore */ } const PR = await ready; const cur = PR.getProfile(); if (cur && cur.uid) PR.saveProfile(Object.assign({}, cur, { uid: null, email: null, avatarUrl: null }), { silent: true }); }
// push whenever the title screen comes back (after a run, the shop, the character screen) and something changed
export function watchTitle() {
  const t = document.getElementById('title'); if (!t || t.__pw) return; t.__pw = true; let last = null;
  new MutationObserver(async () => { if (t.classList.contains('hidden')) return; const s = fp() + (LSx.get(LOOK) || ''); if (last !== null && s !== last) { const PR = await ready; const p = PR.getProfile(); if (p && p.uid) push(p).catch(() => {}); } last = s; }).observe(t, { attributes: true, attributeFilter: ['class'] });
}

// v1.9.85 offline queue: a save made offline (or that failed) is retried when the network comes back, the app returns to the
// foreground, or every 60 s while something is pending. Guests (no uid) never sync.
let retryArmed = false;
function retryNow() { if (!LSx.get(PEND) && !touch()) return; if (typeof navigator !== 'undefined' && navigator.onLine === false) return; const q = P && P.getProfile(); if (q && q.uid) push(q).catch(() => {}); }
function armRetry() { if (retryArmed || typeof window === 'undefined') return; retryArmed = true; window.addEventListener('online', retryNow); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') retryNow(); }); setInterval(() => { if (LSx.get(PEND)) retryNow(); }, 60000); }
if (typeof window !== 'undefined') { armRetry(); if (LSx.get(PEND)) setTimeout(retryNow, 8000); }

// Debounced account sync after every story/town writeSave, and a flush for pause / checkpoint / leave.
let savePushT = 0;
function schedulePush(delay = 1500) {
  touch();
  const q = P && P.getProfile();
  if (!q || !q.uid) return;
  clearTimeout(savePushT);
  savePushT = setTimeout(() => { push(q).catch(() => {}); }, delay);
}
try { onSaveWritten(() => schedulePush(1500)); } catch (e) { /* ignore */ }
export function flushCloudSave() { const q = P && P.getProfile(); if (q && q.uid) { clearTimeout(savePushT); return push(q).catch(() => {}); } }
export const _cloudTest = { fp, touch, payload, applyCloudData, mergePayload, pending: () => !!LSx.get(PEND), isThinSave };
