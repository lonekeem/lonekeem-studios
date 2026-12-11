// AQG-126 Auto-Mod chat filter. Mirrors atq_mp.chat_severity on the server (keep the two word lists in sync).
// Whole-word matching only (plus a few common endings), so normal words like "class", "assassin",
// "Scunthorpe", "cocktail", "Dickens", "analysis" or "Niger" are never flagged.
// Returns null (clean), 'warn' (profanity / insults: strike) or 'severe' (slurs, hate, threats, explicit abuse: instant kick).

export const SEVERE = [
  'nigger', 'nigga', 'niggah', 'nigguh', 'niga', 'faggot', 'fagot', 'fag', 'kike', 'chink', 'spic', 'wetback', 'tranny',
  'gook', 'raghead', 'towelhead', 'beaner', 'coon', 'darkie',
  'rape', 'raped', 'rapes', 'raping', 'rapist', 'pedo', 'pedophile', 'paedo', 'paedophile', 'molest', 'molester',
  'blowjob', 'porn', 'porno', 'cum', 'jizz', 'nazi', 'hitler', 'kkk', 'swastika', 'heil',
  'kys', 'killyourself', 'killurself', 'kysnow',
];
export const SEVERE_PHRASES = [
  'kill yourself', 'kill urself', 'kill ur self', 'kill your self', 'kill yourselves', 'hang yourself', 'hang urself',
  'neck yourself', 'neck urself', 'hope you die', 'hope u die', 'slit your wrists', 'slit ur wrists', 'unalive yourself',
  'go die in a hole', 'heil hitler', 'white power',
];
export const WARN = [
  'fuck', 'fck', 'fuk', 'fuq', 'fucker', 'fucking', 'fuckin', 'motherfucker', 'mofo', 'stfu', 'gtfo',
  'shit', 'sht', 'shitty', 'bullshit', 'horseshit', 'shithead', 'bitch', 'btch', 'biatch', 'asshole', 'ass', 'dumbass', 'jackass', 'arse',
  'cunt', 'dick', 'dickhead', 'cock', 'cocksucker', 'pussy', 'whore', 'slut', 'bastard', 'twat', 'wank', 'wanker', 'prick',
  'douche', 'douchebag', 'retard', 'retarded', 'tard', 'dildo', 'tits', 'titties', 'boobs', 'penis', 'vagina', 'horny', 'nsfw', 'onlyfans',
];
const SUFFIX = ['', 's', 'es', 'z', 'er', 'ers', 'ed', 'ing', 'in', 'head', 'heads', 'face'];
const LEET = { 0: 'o', 1: 'i', '!': 'i', '|': 'i', 3: 'e', 4: 'a', '@': 'a', 5: 's', $: 's', 7: 't', '+': 't', 8: 'b', 9: 'g' };

const sevSet = new Set(SEVERE), warnSet = new Set(WARN);
function hit(set, tok) {
  for (const sf of SUFFIX) {
    if (sf && !tok.endsWith(sf)) continue;
    const stem = sf ? tok.slice(0, -sf.length) : tok;
    if (stem.length >= 2 && set.has(stem)) return true;
  }
  return false;
}

export function tokens(text) {
  let s = String(text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/[0-9!|@$+]/g, c => LEET[c] || c);
  // join letters split with symbols (f*ck, f.u.c.k, s-h-i-t)
  s = s.replace(/([a-z])[*._\-'`~^]+(?=[a-z])/g, '$1');
  const raw = s.split(/[^a-z]+/).filter(Boolean);
  // join runs of single letters ("f u c k") into one word
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i].length === 1) {
      let j = i, w = '';
      while (j < raw.length && raw[j].length === 1) w += raw[j++];
      if (w.length >= 3) { out.push(w); i = j - 1; continue; }
    }
    out.push(raw[i]);
  }
  return out;
}

export function chatSeverity(text) {
  const toks = tokens(text);
  if (!toks.length) return null;
  let sev = null;
  for (const t of toks) {
    const vars = [t, t.replace(/(.)\1{2,}/g, '$1$1'), t.replace(/(.)\1{2,}/g, '$1')];
    for (const v of vars) {
      if (hit(sevSet, v)) return 'severe';
      if (!sev && hit(warnSet, v)) sev = 'warn';
    }
  }
  const joined = ' ' + toks.join(' ') + ' ';
  for (const p of SEVERE_PHRASES) if (joined.includes(' ' + p + ' ')) return 'severe';
  return sev;
}

export const AUTOKICK_NOTICE = 'Removed for inappropriate chat';
