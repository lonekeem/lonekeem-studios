// Pure state-machine walk of every island mission branch (no browser).
// Mirrors coop.js hostTick completion + applyChoice + enter.
import { STORY_MISSIONS } from '../src/mp/coop/storyMissions.js';
import { choiceOf } from '../src/mp/coop/dialogue.js';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LINES = JSON.parse(readFileSync(join(ROOT, 'tools/voice_lines_146.json'), 'utf8'));

function vhash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const ISLAND_IDS = ['salt', 'tide', 'beacon', 'furnace'];

function walk(M, pickId) {
  const talk = M.stages.find(s => s.kind === 'talk');
  const ch = choiceOf(talk, pickId);
  if (!ch) throw new Error('no choice ' + pickId);
  let stId = M.stages[0].id;
  const path = [stId];
  const log = [];
  let guard = 0;
  let ph = 'go';
  let outcome = '', bonusPay = 0, payOverride = null, why = '';
  while (ph === 'go' && guard++ < 30) {
    const st = M.stages.find(s => s.id === stId);
    if (!st) throw new Error('missing stage ' + stId);
    log.push({ id: st.id, kind: st.kind });
    let next = st.next;
    if (st.kind === 'talk') {
      outcome = ch.outcome || outcome;
      if (ch.pay) bonusPay += ch.pay;
      next = ch.next;
    } else if (st.kind === 'end') {
      if (st.pay != null) payOverride = st.pay;
      if (st.why) why = st.why;
      ph = st.win === false ? 'lost' : 'won';
      break;
    }
    if (next) {
      stId = next;
      path.push(stId);
      continue;
    }
    if (st.end) { ph = 'won'; break; }
    const i = M.stages.findIndex(s => s.id === st.id);
    if (i + 1 >= M.stages.length) { ph = 'won'; break; }
    stId = M.stages[i + 1].id;
    path.push(stId);
  }
  if (ph !== 'won') throw new Error('did not win ' + M.id + ' ' + pickId + ' ' + ph + ' ' + path.join('>'));
  return { pick: pickId, path, log, outcome, bonusPay, payOverride, why, ph };
}

const fails = [];
const results = [];
for (const M of STORY_MISSIONS.filter(m => ISLAND_IDS.includes(m.id))) {
  const talk = M.stages.find(s => s.kind === 'talk');
  if (!M.npc || !M.npc.fight) fails.push(M.id + ' npc.fight missing');
  if (!talk || !talk.who) fails.push(M.id + ' talk.who missing');
  // voice files
  const needed = [{ who: talk.who, text: talk.line }];
  for (const c of talk.choices) {
    needed.push({ who: talk.who, text: c.reply });
    needed.push({ who: 'female', text: c.say });
    needed.push({ who: 'male', text: c.say });
  }
  for (const n of needed) {
    const h = vhash(n.who + '|' + n.text);
    const listed = (LINES.byWho[n.who] || []).some(x => x.hash === h && x.text === n.text);
    const file = existsSync(join(ROOT, 'public/sfx/v', h + '.mp3'));
    if (!listed || !file) fails.push(`${M.id} missing voice ${n.who} ${h} listed=${listed} file=${file} ${n.text.slice(0, 40)}`);
  }
  for (const c of talk.choices) {
    try {
      const r = walk(M, c.id);
      results.push({ mission: M.id, ...r });
      console.log('OK', M.id, c.id, r.path.join(' > '), 'outcome=' + r.outcome, 'payOverride=' + r.payOverride, 'bonus=' + r.bonusPay);
    } catch (e) {
      fails.push(String(e));
      console.log('FAIL', M.id, c.id, e.message);
    }
  }
}
console.log('branches', results.length, 'fails', fails.length);
if (fails.length) {
  for (const f of fails) console.log('  ', f);
  process.exit(1);
}
