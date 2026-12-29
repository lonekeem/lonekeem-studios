// Player voice catalog for multiplayer Say lines and mission replies.
// Library voices (ElevenLabs). Play as Keem is always locked to Young Jamal.
// Male/female remain default aliases (miles / sia) so older clients still work.

export const KEEM_VOICE = 'jamal';
export const KEEM_VOICE_ID = '6OzrBCQf8cjERkYgzSg8';

export const VOICES = [
  { id: 'jamal', name: 'Jamal', gender: 'male', age: 'young',
    voiceId: '6OzrBCQf8cjERkYgzSg8', elName: 'Young Jamal',
    blurb: 'Young, casual, and lively.' },
  { id: 'miles', name: 'Miles', gender: 'male', age: 'young',
    voiceId: 'vSjOBQp24DUB2COr2xI9', elName: 'Miles',
    blurb: 'Confident, upbeat, and clear.' },
  { id: 'jett', name: 'Jett', gender: 'male', age: 'young',
    voiceId: '6IwYbsNENZgAB1dtBZDp', elName: 'Jett - Gritty, Spunky Young Hero',
    blurb: 'Young hero with a little edge.' },
  { id: 'jthomas', name: 'J. Thomas', gender: 'male', age: 'adult',
    voiceId: 'f5gk6ENs9vgDBvfkTj7e', elName: 'J Thomas - Warm, Raspy & Real',
    blurb: 'Warm, raspy, and real.' },
  { id: 'jarnathan', name: 'Jarnathan', gender: 'male', age: 'adult',
    voiceId: 'c6SfcYrb2t09NHXiT80T', elName: 'Jarnathan - warm, confident, versatile',
    blurb: 'Warm, confident, and expressive.' },
  { id: 'sia', name: 'Sia', gender: 'female', age: 'young',
    voiceId: 'CUvmi6RSy4BQr6vnMyEw', elName: 'Sia - Counselor & Friend',
    blurb: 'Warm, gentle, and natural.' },
  { id: 'ivanna', name: 'Ivanna', gender: 'female', age: 'young',
    voiceId: '4NejU5DwQjevnR6mh3mb', elName: 'Ivanna - Girl Next Door',
    blurb: 'Youthful girl-next-door.' },
  { id: 'sabrina', name: 'Sabrina', gender: 'female', age: 'young',
    voiceId: 'mHPpgPSVrgsh61IlrDeD', elName: 'Sabrina - Authentic Chill Female',
    blurb: 'Chill, slightly raspy, real.' },
  { id: 'kayla', name: 'Kayla', gender: 'female', age: 'young',
    voiceId: 'aTxZrSrp47xsP6Ot4Kgd', elName: 'Kayla - Black Voice - Urban and Casual',
    blurb: 'Urban, casual, and warm.' },
  { id: 'katie', name: 'Katie', gender: 'female', age: 'adult',
    voiceId: 'YyRJWuwyhKdMZRRnm464', elName: 'Katie - E-Learning & Podcast Host',
    blurb: 'Friendly, clear, and grown.' },
];

export const DEFAULT_VOICE = { male: 'miles', female: 'sia' };
const ALIAS = { male: 'miles', female: 'sia', m: 'miles', f: 'sia' };

// Voices with a complete 48-line Say clip set in this build.
// Others stay in the catalog as Coming soon until ElevenLabs credits refill.
// Resume: /workspace/atq-sayvoices-audio/PROGRESS.txt and docs/SAY_VOICES_RESUME.md
export const READY_VOICES = ['jamal', 'miles', 'jett', 'jthomas', 'jarnathan', 'sia', 'ivanna', 'sabrina', 'kayla', 'katie'];

const byId = Object.fromEntries(VOICES.map(v => [v.id, v]));

export function voiceOf(id) {
  const k = ALIAS[id] || id;
  return byId[k] || null;
}

export function bodyGender(look) {
  const b = (look && look.base) || '';
  return /_f\d*$/.test(String(b || '')) ? 'female' : 'male';
}

export function keemLocked(look, flags) {
  if (flags && (flags.playAsKeem || flags.isKeem || flags.editingKeem)) return true;
  if (!look) {
    try {
      const t = typeof window !== 'undefined' && window.__mpTown;
      if (t && t.me) {
        look = t.me.look || (t.me.av && t.me.look);
        if (t.me.av && t.me.av.isKeem) return true;
        if (t.me.playAsKeem) return true;
      }
    } catch (e) { /* ignore */ }
  }
  if (!look) return false;
  if (look.exclusive === 'skin.keem_story') return true;
  if (look.playAsKeem) return true;
  return false;
}

export function voiceReady(id) {
  const v = voiceOf(id);
  return !!(v && READY_VOICES.includes(v.id));
}

export function voicesFor(gender, opts) {
  const g = gender === 'female' ? 'female' : 'male';
  let list = VOICES.filter(v => v.gender === g);
  if (opts && opts.locked) return list.filter(v => v.id === KEEM_VOICE);
  if (opts && opts.readyOnly) list = list.filter(v => READY_VOICES.includes(v.id));
  return list;
}

/** Old generic male/female hashed clips for mission player replies (fallback if a per-voice clip is missing). */
export function missionFallbackWho(voice) {
  const v = voiceOf(voice);
  return (v && v.gender === 'female') ? 'female' : 'male';
}

/** Per-voice mission player replies: the chosen Say voice slug (Play as Keem resolves to Jamal upstream). */
export function missionWho(voice) {
  const v = voiceOf(voice);
  if (v && voiceReady(v.id)) return v.id;
  return missionFallbackWho(voice);
}

function settingsVoice() {
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
    return s.qcVoice || '';
  } catch (e) { return ''; }
}

export function currentLook() {
  try {
    const t = typeof window !== 'undefined' && window.__mpTown;
    if (t && t.me && t.me.look) return t.me.look;
  } catch (e) { /* ignore */ }
  try {
    return JSON.parse(localStorage.getItem('atq.mp.look.v1') || 'null');
  } catch (e) { return null; }
}

/** Resolve the voice slug this player (or a given look) should speak with. */
export function resolveVoice(look, flags) {
  if (keemLocked(look, flags)) return KEEM_VOICE;
  const L = look || currentLook();
  const g = bodyGender(L);
  const raw = (L && L.voice) || (flags && flags.voice) || settingsVoice() || '';
  const v = voiceOf(raw);
  if (v && v.gender === g && voiceReady(v.id)) return v.id;
  return DEFAULT_VOICE[g];
}

export function setPlayerVoice(id, look) {
  const L = look || currentLook() || {};
  if (keemLocked(L, look && look.__flags)) {
    id = KEEM_VOICE;
  } else {
    const g = bodyGender(L);
    const v = voiceOf(id);
    id = (v && v.gender === g && voiceReady(v.id)) ? v.id : DEFAULT_VOICE[g];
  }
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
    s.qcVoice = id;
    localStorage.setItem('atq3.settings', JSON.stringify(s));
  } catch (e) { /* ignore */ }
  try {
    if (look) look.voice = id;
    const raw = JSON.parse(localStorage.getItem('atq.mp.look.v1') || 'null') || look || {};
    raw.voice = id;
    localStorage.setItem('atq.mp.look.v1', JSON.stringify(raw));
  } catch (e) { /* ignore */ }
  try {
    const { getProfile, saveProfile } = require ? null : {};
  } catch (e) { /* ignore */ }
  try {
    const api = typeof window !== 'undefined' && window.__atqProfile;
    if (api && api.getProfile && api.saveProfile) {
      const p = api.getProfile();
      if (p) api.saveProfile({ sel: Object.assign({}, p.sel || {}, { voice: id }), look: Object.assign({}, p.look || {}, { voice: id }) }, { silent: false });
    }
  } catch (e) { /* ignore */ }
  return id;
}

export function clipName(voice, lineId) {
  const v = voiceOf(voice);
  const id = (v && voiceReady(v.id)) ? v.id : (v ? DEFAULT_VOICE[v.gender] : (ALIAS[voice] || 'miles'));
  return 'qc/' + id + '_' + lineId;
}

export function previewName(voice) {
  // Previews exist for every catalog voice, including Coming soon ones.
  const v = voiceOf(voice);
  return 'qc/' + (v ? v.id : (ALIAS[voice] || 'miles')) + '_preview';
}

let previewSrc = null;
export function playPreview(aud, voice) {
  const name = previewName(voice);
  try { if (previewSrc && previewSrc.stop) previewSrc.stop(); } catch (e) { /* ignore */ }
  previewSrc = null;
  if (!aud) {
    try { aud = window.__atq && window.__atq.audio; } catch (e) { /* ignore */ }
  }
  const play = (a) => {
    if (!a) return;
    try {
      if (a.load) a.load(name);
      const s = a.play && a.play(name, { bus: a.voiceBus || undefined, jit: 0, flat: true, vol: 1 });
      if (s && !s.dummy) previewSrc = s;
    } catch (e) { /* missing clip is fine */ }
  };
  if (aud && aud.play) play(aud);
  else {
    try {
      const el = new Audio('./sfx/' + name + '.mp3');
      el.play().catch(() => {});
      previewSrc = { stop() { try { el.pause(); el.currentTime = 0; } catch (e) { /* ignore */ } } };
    } catch (e) { /* ignore */ }
  }
}

/** Compact gender-filtered picker used by Create character and Change look. */
export function voicePickerEl(el, look, { locked, onChange } = {}) {
  const g = bodyGender(look);
  const lock = !!locked || keemLocked(look, { editingKeem: locked });
  const list = voicesFor(g, { locked: lock && true });
  const cur = lock ? KEEM_VOICE : resolveVoice(look);
  const wrap = el('div', { cls: 'vlist' });
  if (lock) wrap.append(el('div', { cls: 'note', style: 'font-size:12px;color:#f0c070;margin:0 0 8px' }, 'Play as Keem always uses the Jamal voice.'));
  else wrap.append(el('div', { cls: 'cnt', style: 'margin:0 0 8px;opacity:.8;font-size:12px' }, g === 'female' ? 'Female voices. Preview one, then tap to pick it.' : 'Male voices. Preview one, then tap to pick it.'));
  list.forEach(v => {
    const ready = lock ? (v.id === KEEM_VOICE) : voiceReady(v.id);
    const on = ready && v.id === cur;
    const row = el('div', { cls: 'vrow' + (on ? ' on' : '') + (ready ? '' : ' soon') });
    const blurb = ready ? (v.blurb + (on ? ' · Selected' : '')) : (v.blurb + ' · Coming soon');
    const pickProps = { cls: 'vpick' + (on ? ' on' : ''), type: 'button', on: { click: () => {
      if (lock || !ready) return;
      look.voice = v.id;
      setPlayerVoice(v.id, look);
      wrap.querySelectorAll('.vrow').forEach(n => n.classList.remove('on'));
      wrap.querySelectorAll('.vpick').forEach(n => n.classList.remove('on'));
      row.classList.add('on'); pick.classList.add('on');
      if (onChange) onChange(v.id);
    } } };
    if (!ready) pickProps.disabled = true;
    const pick = el('button', pickProps, el('b', {}, v.name), el('span', { cls: 'vblurb' }, blurb));
    const prev = el('button', { cls: 'vprev', type: 'button', on: { click: ev => { ev.preventDefault(); ev.stopPropagation(); playPreview(null, v.id); } } }, 'Preview');
    row.append(pick, prev);
    wrap.append(row);
  });
  return wrap;
}

export const VOICE_PICKER_CSS = `
.vlist{display:flex;flex-direction:column;gap:6px}
.vrow{display:flex;align-items:stretch;gap:6px}
.vrow .vpick{flex:1;min-height:44px;text-align:left;padding:7px 10px;border-radius:10px;border:1px solid #2a3e32;background:#14201a;color:#e8f0ea}
.vrow.on .vpick,.vrow .vpick.on{border-color:#5fc086;background:#1a3a28}
.vrow .vpick b{display:block;font:700 13px system-ui}
.vrow .vblurb{display:block;font:600 11px/1.25 system-ui;opacity:.75;margin-top:2px}
.vrow .vprev{flex:none;min-width:64px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid #ffd34a66;background:#1c2029ee;color:#ffe9a8;font:700 11px system-ui}
.vrow .vprev:active{background:#ffd34a33}
.vrow.soon{opacity:.58}
.vrow.soon .vpick{border-color:#24332b;background:#101610;color:#9aa89e;cursor:default}
.vrow.soon .vblurb{color:#f0c070;opacity:.95}
`;
