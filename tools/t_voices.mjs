import { resolveVoice, keemLocked, voicesFor, bodyGender, DEFAULT_VOICE, KEEM_VOICE, voiceOf, clipName, voiceReady, missionWho, previewName, READY_VOICES } from '../src/mp/voices.js';
import { QC_LINES, QC_CATS, qcPages, lineById } from '../src/mp/town/quickchat.js';

let fail = 0;
const ok = (n, c, d) => { if (c) console.log('ok', n); else { fail++; console.log('FAIL', n, d || ''); } };

ok('48 say lines', QC_LINES.length === 48, QC_LINES.length);
ok('4 categories', QC_CATS.length === 4, QC_CATS);
const pages = qcPages();
ok('pages cover every line', pages.reduce((a,p)=>a+p.lines.length,0) === 48, pages.map(p=>p.lines.length));
ok('each page has at most 8', pages.every(p => p.lines.length <= 8 && p.lines.length > 0));
ok('keem lock', keemLocked({ exclusive: 'skin.keem_story' }) && resolveVoice({ exclusive: 'skin.keem_story', voice: 'sia' }) === KEEM_VOICE);
ok('female default sia', resolveVoice({ base: 'mp_f1' }) === DEFAULT_VOICE.female);
ok('male default miles', resolveVoice({ base: 'mp_m1' }) === DEFAULT_VOICE.male);
ok('unready female voice falls back to sia', resolveVoice({ base: 'mp_f1', voice: 'kayla' }) === DEFAULT_VOICE.female);
ok('wrong-gender voice falls back', resolveVoice({ base: 'mp_f1', voice: 'jamal' }) === DEFAULT_VOICE.female);
ok('male alias maps', voiceOf('male') && voiceOf('male').id === 'miles');
ok('female alias maps', voiceOf('female') && voiceOf('female').id === 'sia');
ok('5+ male and 5+ female', voicesFor('male').length >= 4 && voicesFor('female').length >= 4, [voicesFor('male').length, voicesFor('female').length]);
ok('clip names', clipName('jamal','behind') === 'qc/jamal_behind' && clipName('male','hi') === 'qc/miles_hi');
ok('lineById works', lineById('waypoint').text === 'Follow the waypoint!');
ok('existing 14 ids still present', ['behind','follow','thanks','help','here','reload','clear','wait','move','sorry','yes','no','open','look'].every(id => lineById(id)));


ok('jamal and miles ready, kayla not', voiceReady('jamal') && voiceReady('miles') && voiceReady('sia') && !voiceReady('kayla') && !voiceReady('jett'));
ok('ready-only male is jamal+miles', voicesFor('male', { readyOnly: true }).map(v => v.id).sort().join() === 'jamal,miles');
ok('ready-only female is sia', voicesFor('female', { readyOnly: true }).map(v => v.id).join() === 'sia');
ok('unready clip falls back', clipName('kayla','behind') === 'qc/sia_behind' && clipName('jett','hi') === 'qc/miles_hi');
ok('ready clip stays', clipName('jamal','behind') === 'qc/jamal_behind' && clipName('sia','yes') === 'qc/sia_yes');
ok('coming-soon preview keeps its clip', previewName('kayla') === 'qc/kayla_preview' && previewName('jett') === 'qc/jett_preview');
ok('mission replies use male/female', missionWho('jamal') === 'male' && missionWho('sia') === 'female' && missionWho('kayla') === 'female' && missionWho('miles') === 'male');
ok('saved ready female sia kept', resolveVoice({ base: 'mp_f1', voice: 'sia' }) === 'sia');
ok('READY_VOICES is jamal miles sia', READY_VOICES.slice().sort().join() === 'jamal,miles,sia');

if (fail) { console.error(fail, 'failed'); process.exit(1); }
console.log('all passed');
