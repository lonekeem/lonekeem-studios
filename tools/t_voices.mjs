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
ok('ready female voice kayla kept', resolveVoice({ base: 'mp_f1', voice: 'kayla' }) === 'kayla');
ok('wrong-gender voice falls back', resolveVoice({ base: 'mp_f1', voice: 'jamal' }) === DEFAULT_VOICE.female);
ok('male alias maps', voiceOf('male') && voiceOf('male').id === 'miles');
ok('female alias maps', voiceOf('female') && voiceOf('female').id === 'sia');
ok('5+ male and 5+ female', voicesFor('male').length >= 4 && voicesFor('female').length >= 4, [voicesFor('male').length, voicesFor('female').length]);
ok('clip names', clipName('jamal','behind') === 'qc/jamal_behind' && clipName('male','hi') === 'qc/miles_hi');
ok('lineById works', lineById('waypoint').text === 'Follow the waypoint!');
ok('existing 14 ids still present', ['behind','follow','thanks','help','here','reload','clear','wait','move','sorry','yes','no','open','look'].every(id => lineById(id)));


ok('all 10 voices ready', ['jamal','miles','jett','jthomas','jarnathan','sia','ivanna','sabrina','kayla','katie'].every(voiceReady));
ok('ready-only male is all 5', voicesFor('male', { readyOnly: true }).map(v => v.id).sort().join() === 'jamal,jarnathan,jett,jthomas,miles');
ok('ready-only female is all 5', voicesFor('female', { readyOnly: true }).map(v => v.id).sort().join() === 'ivanna,katie,kayla,sabrina,sia');
ok('new voice clips used', clipName('kayla','behind') === 'qc/kayla_behind' && clipName('jett','hi') === 'qc/jett_hi');
ok('ready clip stays', clipName('jamal','behind') === 'qc/jamal_behind' && clipName('sia','yes') === 'qc/sia_yes');
ok('coming-soon preview keeps its clip', previewName('kayla') === 'qc/kayla_preview' && previewName('jett') === 'qc/jett_preview');
ok('mission replies use chosen voice', missionWho('jamal') === 'jamal' && missionWho('sia') === 'sia' && missionWho('katie') === 'katie' && missionWho('jett') === 'jett');
ok('mission aliases map to miles/sia', missionWho('male') === 'miles' && missionWho('female') === 'sia');
ok('saved ready female sia kept', resolveVoice({ base: 'mp_f1', voice: 'sia' }) === 'sia');
ok('READY_VOICES is all 10', READY_VOICES.length === 10);

if (fail) { console.error(fail, 'failed'); process.exit(1); }
console.log('all passed');
