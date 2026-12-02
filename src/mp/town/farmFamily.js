// AQG-98: Keem's family on the farm — Dad (Marcus), Mom (Dana) and Nia (+ Biscuit the bunny).
// Same story models and looks as the chapters (CAST.marcus / CAST.dana / CAST.nia). They walk patrol routes inside the
// fence, stop and turn to talk, shoot zombies that come onto or near the property (story-mission NPC fight style),
// greet you, warn you at night and on horde nights, patch you up, and answer typed chat with a speech bubble.
// NPC state is client-local; only the lobby host (or solo) applies their zombie damage so hits are never doubled.
import * as THREE from 'three';
import { Char, weaponMesh, makeRabbit } from '../../game/chars.js';
import { CAST } from '../../game/looks.js';
import { loadMoreRigs } from '../../game/avatar.js';
import { mountHeld } from '../../game/hands.js';
import { applyHeadLook } from '../../game/headLook.js';
import { loadZombieModels } from './zombies.js';
import { BASE } from './kit.js';

// lines that already have a recorded voice in public/sfx/v (same voice actors as the story); everything else is text only
export const VOICED = new Set([
  'marcus|Stay close. I\'ll take the ones that get near you.', 'marcus|Then nobody gets past us.', 'marcus|Nobody touches my kids. Nobody.', 'marcus|Lights are on. Now they can\'t sneak up on us.', 'marcus|That\'s for my family.', 'marcus|Right behind you, son.', 'marcus|Feels like the Fourth of July.', 'marcus|Easy. I\'ll carry the cooler.', 'marcus|Let your old man have one nice night, son.', 'marcus|Then let\'s go fix some steps.', 'marcus|Flashlight on, Keem.',
  'dana|There you are.', 'dana|I\'ve got you, baby. Both of you.', 'dana|It\'s quiet, baby. The good kind.', 'dana|Then we all go. Together. Like always.', 'dana|Stay together. Nia, hold my hand.', 'dana|Behind the fences! Keem, the yards!', 'dana|Keem carries the cooler.', 'dana|Nobody said soup.',
  'nia|His name is Biscuit.', 'nia|He\'s a very good bunny.', 'nia|Biscuit says you\'re welcome.', 'nia|Biscuit says be careful. And come back.', 'nia|Hit that one! HIT HIM! Yesss, ten points!', 'nia|There\'s so many!', 'nia|Biscuit wants a turn.', 'nia|Biscuit gets the lettuce. That\'s the rule.', 'nia|Biscuit says shh. He is very good at shh.', 'nia|Biscuit, we\'re okay. We\'re okay.', 'nia|Group hug. Biscuit too. He\'s scared, he won\'t say it.',
]);

const DEF = [
  { id: 'dad', who: 'marcus', name: 'Dad', look: 'marcus', scale: .98, wep: 'lever', rate: .9, dmg: 45, range: 34, walk: 1.25 },
  { id: 'mom', who: 'dana', name: 'Mom', look: 'dana', scale: .98, wep: 'shotgun', rate: 1.15, dmg: 70, range: 20, walk: 1.15 },
  { id: 'nia', who: 'nia', name: 'Nia', look: 'nia', scale: .62, wep: 'pistol', rate: 1.0, dmg: 24, range: 24, walk: 1.35 },
];
const GREET = { dad: ['Welcome to the farm. Nothing gets past this fence.', 'Stay close. I\'ll take the ones that get near you.', 'Good to see you. Fence is holding.'], mom: ['There you are.', 'Hi, sweetheart. Hungry? Come talk to me.', 'Welcome home. Wipe your boots!'], nia: ['Hi! Did you meet Biscuit? He\'s very brave.', 'Biscuit gets the lettuce. That\'s the rule.', 'Hiii! Wanna pet the baby goats?'] };
const KILL = { dad: ['Nobody touches my kids. Nobody.', 'That\'s for my family.', 'Got him.', 'Not on my farm.'], mom: ['Stay back from the fence!', 'Got one!', 'Not today.'], nia: ['Hit that one! HIT HIM! Yesss, ten points!', 'Got him! Biscuit, did you see?', 'Ten points!'] };
const SPOT = { dad: ['Biter at the fence!', 'I see him. Stay back.'], mom: ['Zombie by the fence!', 'Kids, inside the fence!'], nia: ['Zombie! Dad! DAD!', 'Biscuit, cover your eyes!'] };
const BYE = { dad: ['Come back any time.', 'Drive safe out there.'], mom: ['Then we all go. Together. Like always.', 'Come back for supper!'], nia: ['Biscuit says be careful. And come back.', 'Byeee! Come back soon!'] };

const esc = (s) => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `#farmDlg{position:absolute;left:50%;top:max(52px,calc(env(safe-area-inset-top) + 48px));transform:translateX(-50%);pointer-events:auto;z-index:41;width:min(500px,calc(100% - 24px));max-height:calc(100% - 96px);display:none;flex-direction:column;gap:6px;background:linear-gradient(#2b2219f4,#1a140ef4);border:1px solid #f0c27a99;border-radius:16px;padding:10px 12px 12px;box-shadow:0 8px 28px #000a;color:#fff;font-family:system-ui,sans-serif;box-sizing:border-box;overflow:auto}
#farmDlg.on{display:flex}#farmDlg .who{font:800 12px system-ui;letter-spacing:.16em;color:#ffcf7a;text-transform:uppercase}
#farmDlg .line{font:600 15px/1.35 system-ui;margin:0}#farmDlg .choices{display:flex;flex-direction:column;gap:6px;margin-top:4px}
#farmDlg .choices button{text-align:left;font:650 13.5px/1.3 system-ui;color:#fff;background:#ffffff14;border:1px solid #ffffff33;border-radius:12px;min-height:42px;padding:8px 12px}
#farmDlg .choices button:active{border-color:#ffcf7a;background:#ffcf7a28}
@media (max-height:420px){#farmDlg{top:max(44px,calc(env(safe-area-inset-top) + 40px));max-height:calc(100% - 70px);padding:8px 10px 10px;gap:4px}#farmDlg .line{font:600 14px/1.3 system-ui}#farmDlg .choices{display:grid;grid-template-columns:1fr 1fr;gap:5px}#farmDlg .choices button{min-height:36px;padding:6px 9px;font:650 12px/1.2 system-ui}}
body.farmdlg #mini,body.farmdlg #hudr2,body.farmdlg #tJump,body.farmdlg #tRoll,body.farmdlg #tReload,body.farmdlg #tAtk,body.farmdlg #tUse,body.farmdlg #tAim,body.farmdlg #wbar,body.farmdlg #mpt .chatui,body.farmdlg #prompt,body.farmdlg #wp,body.farmdlg #obj{visibility:hidden!important;pointer-events:none!important}`;

function bubbleTex(text, who) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const g = cv.getContext('2d');
  g.font = '600 30px system-ui,sans-serif'; const words = String(text).split(' '); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > 452 && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); const L = lines.slice(0, 3);
  const h = 30 + L.length * 36; const y0 = 160 - h - 18; g.fillStyle = 'rgba(255,252,244,.96)'; g.strokeStyle = '#3a2a1a'; g.lineWidth = 4; const r = 22;
  g.beginPath(); g.moveTo(14 + r, y0); g.arcTo(498, y0, 498, y0 + h, r); g.arcTo(498, y0 + h, 14, y0 + h, r); g.lineTo(270, y0 + h); g.lineTo(256, 156); g.lineTo(242, y0 + h); g.arcTo(14, y0 + h, 14, y0, r); g.arcTo(14, y0, 498, y0, r); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#2a1c10'; g.textAlign = 'center'; g.textBaseline = 'top'; g.font = '800 22px system-ui'; g.fillStyle = '#b5532a'; g.fillText(who, 256, y0 + 6); g.font = '600 30px system-ui'; g.fillStyle = '#2a1c10'; L.forEach((l, i) => g.fillText(l, 256, y0 + 30 + i * 36));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createFamily(ctx) {
  const { scene, W, Z, aud, heightAt, getMe, toast, pushChat, isAuthority, DN, HD, farm, animals } = ctx;
  const members = DEF.map(d => Object.assign({}, d, { c: null, x: 0, z: 0, ry: 0, wp: 0, st: 'patrol', t: 0, anim: '', tgt: null, scanT: 0, cd: 1, barkT: 0, greetAt: -1e9, talkT: 0, bubble: null, bubbleT: 0, lookY: 0, vis: true, spotT: 0 }));
  const root = new THREE.Group(); root.name = 'farm-family'; scene.add(root);
  let ready = false, biscuit = null, bis = { x: 0, z: 0, ry: 0, hop: 0, t: 0 }, time = 0, lastNight = null, lastHorde = false, wasIn = null, frame = 0, chatCd = 0;
  const say = (m, text, opts = {}) => {
    if (!m || !text) return; m.lastSay = text; m.barkT = opts.cd != null ? opts.cd : 5; showBubble(m, text);
    const me = getMe(); const d = me ? Math.hypot(me.x - m.x, me.z - m.z) : 99;
    if (opts.chat || d < 22) try { pushChat(m.name, text, false, { farm: true }); } catch (e) { /* chat */ }
    if (d < 20 && VOICED.has(m.who + '|' + text)) try { aud && aud.voice && aud.voice(m.who, text); } catch (e) { /* voice */ }
  };
  function showBubble(m, text) {
    if (m.bubble) { root.remove(m.bubble); m.bubble.material.map.dispose(); m.bubble.material.dispose(); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(text, m.name), transparent: true, depthWrite: false, depthTest: false })); sp.renderOrder = 30; sp.scale.set(2.9, .9, 1); root.add(sp); m.bubble = sp; m.bubbleT = Math.min(6, 2.2 + text.length * .055);
  }
  // ---------- load the story models ----------
  (async () => {
    try {
      const { lib } = await loadZombieModels(); await loadMoreRigs(lib.rigs, BASE, ['dad', 'nia']);
      for (const m of members) {
        const c = new Char(lib, CAST[m.look], m.scale); m.c = c; root.add(c.root); const r = farm.routes[m.id]; m.x = r[0][0]; m.z = r[0][1]; m.wp = 1; c.root.position.set(m.x, heightAt(W, m.x, m.z), m.z);
        try { const hand = new THREE.Group(); const w = weaponMesh(m.wep); if (w) { hand.add(w); mountHeld(c, hand, m.wep); m.gun = hand; } } catch (e) { /* weapon */ }
        c.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = true; } }); c.play('Idle_Loop', { fade: 0 });
      }
      try { biscuit = makeRabbit(); biscuit.scale.setScalar(2.3); root.add(biscuit); const n = members[2]; bis.x = n.x + .8; bis.z = n.z; } catch (e) { /* bunny */ }
      ready = true;
    } catch (e) { console.warn('[farm family]', e); }
  })();

  // ---------- dialogue ----------
  if (!document.getElementById('farmDlg-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'farmDlg-css', textContent: CSS }));
  const box = document.createElement('div'); box.id = 'farmDlg'; box.setAttribute('role', 'dialog'); (document.getElementById('stage') || document.getElementById('mpt') || document.body).append(box);
  box.addEventListener('pointerdown', e => e.stopPropagation()); box.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  let dlg = null; // { m, node }
  function closeDlg() { box.classList.remove('on'); box.innerHTML = ''; document.body.classList.remove('farmdlg'); if (dlg && dlg.m) dlg.m.talkT = 1.2; dlg = null; }
  function openDlg(m, line, choices) {
    dlg = { m, choices }; m.talkT = 999;
    box.innerHTML = `<div class="who">${esc(m.name === 'Dad' ? 'Dad · Marcus' : m.name === 'Mom' ? 'Mom · Dana' : 'Nia (and Biscuit)')}</div><p class="line">${esc(line)}</p><div class="choices">${choices.map((c, i) => `<button data-i="${i}">${esc(c.say)}</button>`).join('')}</div>`;
    box.classList.add('on'); document.body.classList.add('farmdlg');
    if (VOICED.has(m.who + '|' + line)) try { aud.voice(m.who, line); } catch (e) { /* voice */ }
  }
  box.addEventListener('click', ev => { const b = ev.target.closest('button[data-i]'); if (!b || !dlg) return; ev.preventDefault(); ev.stopPropagation(); const c = dlg.choices[+b.getAttribute('data-i')]; if (!c) return; const m = dlg.m; const r = c.run ? c.run() : null; if (c.end) { closeDlg(); if (r || c.reply) say(m, r || c.reply, { cd: 3 }); return; } const next = c.next ? c.next() : null; if (next) openDlg(m, next.line, next.choices); else { closeDlg(); if (r || c.reply) say(m, r || c.reply, { cd: 3 }); } });

  const nightNow = () => { try { const p = DN.phase(); return p > .72 || p < .23; } catch (e) { return false; } };
  const hordeNow = () => { try { return !!(HD && HD.active && HD.active()); } catch (e) { return false; } };
  const bye = (m) => ({ say: 'Bye!', end: true, reply: BYE[m.id][Math.random() * BYE[m.id].length | 0] });
  const menu = (m) => {
    const me = getMe(); const hurt = me && me.hp < 80; const night = nightNow(), horde = hordeNow(); const C = [];
    if (m.id === 'dad') {
      const line = horde ? 'Horde night. Stay inside the fence and let me work.' : night ? 'Lights are on. Now they can\'t sneak up on us.' : 'Welcome to the farm. Nothing gets past this fence.';
      C.push({ say: 'What is this place?', reply: 'Keem\'s family farm. Our safe haven. No biters inside, ever. My fence, my rules.' });
      C.push({ say: 'Where can I rest?', run: () => { farm.routeTo('guest'); return 'You can rest in the guest house. Beds are free, fire\'s out front. I marked it on your map.'; } });
      C.push({ say: 'Any zombies around?', reply: horde ? 'A whole horde. Then nobody gets past us.' : 'A few test the fence every night. I\'ve got them. You just enjoy the farm.' });
      { const D = farm.delivery, st = D && D.status && D.status();
        if (st && st.mine) C.push({ say: `How's the run? (${st.dest})`, reply: st.ph === 'load' ? `You've loaded ${st.ld} of 6. Load the rest by the barn, then go.` : `Cargo ${st.cg}%, truck ${st.th}%. Keep it moving.` }), C.push({ say: 'Abandon the delivery', run: () => { D.abandon(); return 'Alright. Nobody blames you. Come back when you\'re ready.'; }, end: true });
        else if (st) C.push({ say: 'Need any help?', reply: 'The pickup\'s already out on a delivery. Look for the invite and ride along!' });
        else C.push({ say: 'Need any help? (farm delivery)', next: () => deliveryMenu(m) }); }
      C.push(bye(m)); return { line, choices: C };
    }
    if (m.id === 'mom') {
      const line = hurt ? 'Oh, look at you. Come here, let me patch you up.' : horde ? 'Stay together. Nia, hold my hand.' : 'There you are.';
      if (hurt) C.push({ say: 'Can you patch me up?', run: () => { farm.heal(); return 'I\'ve got you, baby. Both of you.'; } });
      C.push({ say: 'I\'m hungry.', run: () => farm.food() });
      C.push({ say: 'Where can I rest?', run: () => { farm.routeTo('guest'); return 'You can rest in the guest house, sweetheart. I put fresh sheets on. It\'s on your map.'; } });
      C.push({ say: 'Tell me about the farm.', reply: 'Apples, corn, hay and maple syrup. Nia named every animal. Don\'t ask about the goats.' });
      C.push(bye(m)); return { line, choices: C };
    }
    const line = horde ? 'Biscuit, we\'re okay. We\'re okay.' : 'Hi! Did you meet Biscuit? He\'s very brave.';
    C.push({ say: 'Who\'s Biscuit?', next: () => ({ line: 'His name is Biscuit.', choices: [{ say: 'Can I pet him?', run: () => { petBiscuit(); return 'He\'s a very good bunny.'; } }, { say: 'He\'s cute!', reply: 'Biscuit says you\'re welcome.' }] }) });
    C.push({ say: 'Favorite animal?', reply: 'The baby goats! And Daisy the cow. And the ducklings. All of them!' });
    C.push({ say: 'Can I pet the animals?', reply: 'Yes! Be gentle. The lambs and piglets love it.' });
    C.push(bye(m)); return { line, choices: C };
  };
  function deliveryMenu(m) {
    const D = farm.delivery; if (!D) return { line: 'Not today.', choices: [bye(m)] };
    if (hordeNow()) return { line: 'Not tonight. It\'s a horde night. Nobody leaves the fence.', choices: [{ say: 'Okay, Dad.', end: true, reply: 'Good. Stay close.' }] };
    const L = D.dests(); const C = L.map(d => ({ say: `${d.name} · ${d.len >= 1000 ? (d.len / 1000).toFixed(1) + ' km' : d.len + ' m'} · $${d.pay}`, run: () => D.offer(d.id), end: true }));
    C.push({ say: 'Not right now.', end: true, reply: 'No rush. The crates will keep.' });
    return { line: 'I\'ve got six crates of apples, corn, pumpkins and syrup that need to get to town. Bandits are working the roads and the dead are out. You in?', choices: C };
  }
  function talk(m) { const mm = menu(m); openDlg(m, mm.line, mm.choices); }
  function petBiscuit() { try { animals && animals.heart(bis.x, heightAt(W, bis.x, bis.z) + .7, bis.z); animals && animals.heart(bis.x + .2, heightAt(W, bis.x, bis.z) + 1.0, bis.z); } catch (e) { /* heart */ } bis.hop = 1; }

  // ---------- chat replies ----------
  const RULES = [
    [/\b(hi|hello|hey|sup|yo|howdy|hiya)\b/i, { dad: 'Hey there. Welcome to the farm.', mom: 'Hi, sweetheart!', nia: 'Hiii! Biscuit says hi too!' }],
    [/\b(help|hurt|heal|medic|dying|health)\b/i, { dad: 'Get inside the fence. Mom will patch you up.', mom: 'Come see me, I\'ll patch you up.', nia: 'MOM! Somebody needs help!' }],
    [/\b(food|hungry|eat|snack|water|thirsty|pie)\b/i, { dad: 'Mom made apple pie. Go talk to her.', mom: 'Kitchen\'s open. Come talk to me for a snack.', nia: 'Biscuit gets the lettuce. That\'s the rule.' }],
    [/\b(zombies?|zeds?|biters?|horde|walkers?|undead)\b/i, { dad: 'They can\'t get through our fence. I\'m watching.', mom: 'Stay inside the fence and you\'re safe.', nia: 'Dad shoots them. Ten points each!' }],
    [/\b(thanks|thank you|thx|ty)\b/i, { dad: 'Anytime.', mom: 'You\'re welcome, sweetheart.', nia: 'Biscuit says you\'re welcome.' }],
    [/\b(bye|later|goodbye|cya|see ya|gtg)\b/i, { dad: 'Come back any time.', mom: 'Come back for supper!', nia: 'Biscuit says be careful. And come back.' }],
    [/\b(animals?|cows?|pigs?|goats?|sheep|lambs?|horses?|chickens?|ducks?|dog|cat|bunny|biscuit|pet)\b/i, { dad: 'Go say hi to the animals. They\'re friendly.', mom: 'Be gentle with the babies.', nia: 'You can pet them! Be gentle. Biscuit wants a turn.' }],
    [/\b(sleep|rest|bed|guest|tired|night)\b/i, { dad: 'You can rest in the guest house.', mom: 'You can rest in the guest house. Fresh sheets!', nia: 'The guest house has bunk beds!' }],
  ];
  const FALLBACK = { dad: ['Make yourself at home.', 'Happy to have you here.'], mom: ['Make yourself at home, sweetheart.', 'Holler if you need anything.'], nia: ['Biscuit says hi!', 'Did you see the ducklings?'] };
  function onChat(line, fromX, fromZ) {
    if (!ready || chatCd > 0) return false; const text = String(line.text || ''); if (!text || /^[/!]/.test(text)) return false;
    let best = null, bd = 26; for (const m of members) { if (!m.c) continue; const d = Math.hypot(m.x - fromX, m.z - fromZ); if (d < bd) { bd = d; best = m; } } if (!best) return false;
    let reply = null; for (const [re, R] of RULES) if (re.test(text)) { reply = R[best.id]; if (/rest|guest|sleep|bed/i.test(text) && best.id !== 'nia') try { if (line.self) farm.routeTo('guest'); } catch (e) { /* gps */ } break; }
    if (!reply) reply = FALLBACK[best.id][Math.random() * 2 | 0];
    chatCd = 3; best.talkT = Math.max(best.talkT, 3); best.faceX = fromX; best.faceZ = fromZ; setTimeout(() => say(best, reply, { chat: true, cd: 3 }), 700); return true;
  }

  // ---------- per frame ----------
  const tmpV = new THREE.Vector3();
  const tracers = [];
  function tracer(ax, ay, az, bx, by, bz) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)]); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: .95 })); root.add(l);
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ffd070', transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending })); f.position.set(ax, ay, az); f.scale.setScalar(.45); root.add(f); tracers.push({ l, f, t: .09 });
  }
  function shoot(m, zed) {
    const zp = zed.root.position; const dx = zp.x - m.x, dz = zp.z - m.z, d = Math.hypot(dx, dz) || 1; const fx = Math.sin(m.ry), fz = Math.cos(m.ry);
    const my = heightAt(W, m.x, m.z) + 1.32 * m.scale; const ax = m.x + fx * .55 * m.scale, az = m.z + fz * .55 * m.scale; tracer(ax, my, az, zp.x, zp.y + 1.1, zp.z);
    try { aud.at && aud.at({ x: m.x, y: my, z: m.z }); aud.shot && aud.shot(m.wep === 'lever' ? 'rifle' : m.wep); } catch (e) { /* audio */ }
    try { m.c.play('Pistol_Shoot', { once: true, force: true, speed: 1.4, fade: .05, cb: () => { m.c.curName = ''; m.anim = ''; } }); m.anim = 'Pistol_Shoot'; } catch (e) { /* clip */ }
    m.shots = (m.shots || 0) + 1; farm.stats.shots++;
    if (isAuthority()) { const killed = Z.hurt ? Z.hurt(zed, m.dmg * (d < 10 ? 1.2 : 1), { x: dx / d, z: dz / d }, { npc: true }) : false; if (killed || zed.dead) { farm.stats.kills++; if (m.barkT <= 0) say(m, KILL[m.id][Math.random() * KILL[m.id].length | 0], { cd: 7 }); const n = members[2]; if (m.id !== 'nia' && n.c && n.barkT <= 0 && Math.random() < .35) setTimeout(() => say(n, 'Hit that one! HIT HIM! Yesss, ten points!', { cd: 9 }), 900); } }
  }
  function play(m, name) { if (m.anim === name || m.anim === 'Pistol_Shoot') return; m.anim = name; try { m.c.play(name, { fade: .2 }); } catch (e) { /* clip */ } }
  function turnTo(m, x, z, dt, rate = 6) { const tgt = Math.atan2(x - m.x, z - m.z); let dr = tgt - m.ry; while (dr > Math.PI) dr -= 6.2832; while (dr < -Math.PI) dr += 6.2832; m.ry += Math.max(-dt * rate, Math.min(dt * rate, dr)); return Math.abs(dr); }
  function findTarget(m) {
    let best = null, bd = m.range; const R = farm.rect, P = 16;
    for (const z of (Z && Z.zombies) || []) { if (z.dead) continue; const p = z.root.position; if (p.x < R.x0 - P || p.x > R.x1 + P || p.z < R.z0 - P || p.z > R.z1 + P) continue; const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < bd) { bd = d; best = z; } }
    return best;
  }
  function update(dt, active) {
    time += dt; frame++; chatCd = Math.max(0, chatCd - dt);
    for (let i = tracers.length - 1; i >= 0; i--) { const q = tracers[i]; q.t -= dt; if (q.t <= 0) { root.remove(q.l); root.remove(q.f); q.l.geometry.dispose(); q.l.material.dispose(); q.f.material.dispose(); tracers.splice(i, 1); } }
    if (!ready) return; root.visible = !!active; if (!active) { if (dlg) closeDlg(); return; }
    const me = getMe(); const px = me ? me.x : 0, pz = me ? me.z : 0; const night = nightNow(), horde = hordeNow(); const inFarm = farm.safeAt(px, pz);
    // farm-wide reactions
    if (lastNight !== null && night && !lastNight) { const m = nearestM(px, pz, 120); if (m && !inFarm) say(m, 'It\'s getting dark. Get inside the fence!', { chat: true }); else if (m) say(m, m.id === 'dad' ? 'Lights are on. Now they can\'t sneak up on us.' : 'Night\'s here. Stay inside the fence, okay?'); }
    lastNight = night;
    if (horde && !lastHorde) { const d = members[0], n = members[2]; if (Math.hypot(d.x - px, d.z - pz) < 150) { say(d, 'Then nobody gets past us.', { chat: true }); setTimeout(() => say(n, 'There\'s so many!'), 2600); } }
    lastHorde = horde;
    if (wasIn !== null && wasIn && !inFarm) { const m = nearestM(px, pz, 45); if (m && m.barkT <= 0) say(m, BYE[m.id][Math.random() * BYE[m.id].length | 0]); }
    wasIn = inFarm;
    if (dlg && me && Math.hypot(dlg.m.x - px, dlg.m.z - pz) > 5.5) closeDlg();
    for (const m of members) {
      if (!m.c) continue; m.barkT -= dt; m.talkT -= dt; m.bubbleT -= dt; m.spotT -= dt;
      const dMe = Math.hypot(m.x - px, m.z - pz); const lod = dMe > 85; if (lod && (frame + members.indexOf(m)) % 3) { continue; } const ddt = lod ? dt * 3 : dt;
      // target scan
      if ((m.scanT -= ddt) <= 0) { m.scanT = .25; const t = findTarget(m); if (t && !m.tgt && m.spotT <= 0 && m.barkT <= 0) { say(m, SPOT[m.id][Math.random() * SPOT[m.id].length | 0], { cd: 4 }); m.spotT = 20; } m.tgt = t; }
      if (m.tgt && m.tgt.dead) m.tgt = null;
      let moving = false;
      if (m.tgt) { // fight: stop, face, aim, shoot
        const p = m.tgt.root.position; const err = turnTo(m, p.x, p.z, ddt, 7); m.cd -= ddt; play(m, 'Pistol_Aim_Neutral');
        if (err < .3 && m.cd <= 0) { m.cd = m.rate * (.85 + Math.random() * .3); shoot(m, m.tgt); }
        const dd = Math.hypot(p.x - m.x, p.z - m.z); if (dd > m.range * .8 && farm.inside(m.x + Math.sin(m.ry) * 2, m.z + Math.cos(m.ry) * 2, 3)) { m.x += Math.sin(m.ry) * ddt * 2.2; m.z += Math.cos(m.ry) * ddt * 2.2; }
      } else if (m.aid && time < m.aid.until && m.id === 'mom' && !(dlg && dlg.m === m)) { // run to the hurt player (or the nearest spot inside the fence)
        let gx = px, gz = pz; if (!inFarm) { gx = Math.max(farm.rect.x0 + 3, Math.min(farm.rect.x1 - 3, px)); gz = Math.max(farm.rect.z0 + 3, Math.min(farm.rect.z1 - 3, pz)); }
        const dd = Math.hypot(gx - m.x, gz - m.z); if (dd > 1.8) { turnTo(m, gx, gz, ddt, 6); const st = Math.min(dd, 3.6 * ddt); m.x += Math.sin(m.ry) * st; m.z += Math.cos(m.ry) * st; moving = true; play(m, 'Jog_Fwd_Loop'); }
        else { turnTo(m, px, pz, ddt, 6); play(m, 'Idle_Talking_Loop'); if (inFarm && !m.aid.done && me && me.hp < 100) { m.aid.done = true; farm.heal(); say(m, 'I\'ve got you, baby. Both of you.', { cd: 6 }); m.aid = null; } else if (!inFarm && m.barkT <= 0) say(m, 'Come inside the fence, sweetheart!', { cd: 9 }); }
      } else if (dlg && dlg.m === m || m.talkT > 0) { const fx = dlg && dlg.m === m ? px : (m.faceX != null ? m.faceX : px), fz = dlg && dlg.m === m ? pz : (m.faceZ != null ? m.faceZ : pz); turnTo(m, fx, fz, ddt, 5); play(m, 'Idle_Talking_Loop'); }
      else if (dMe < 3.2 && me && !me.drv) { turnTo(m, px, pz, ddt, 4); play(m, 'Idle_Loop'); if (time - m.greetAt > 90 && m.barkT <= 0) { m.greetAt = time; say(m, GREET[m.id][Math.random() * GREET[m.id].length | 0]); } if (me.hp < 50 && m.id === 'mom' && m.barkT <= 0) say(m, 'You\'re hurt! Talk to me, I\'ll patch you up.', { cd: 20 }); }
      else { // patrol
        const R = farm.routes[m.id]; const w = R[m.wp % R.length]; const dx = w[0] - m.x, dz = w[1] - m.z, d = Math.hypot(dx, dz);
        if (m.t > 0) { m.t -= ddt; play(m, 'Idle_Loop'); if (w[3] != null) turnTo(m, m.x + Math.sin(w[3]), m.z + Math.cos(w[3]), ddt, 2); }
        else if (d < .3) { m.wp = (m.wp + 1) % R.length; m.t = w[2] != null ? w[2] : 1.5 + Math.random() * 3; }
        else { turnTo(m, w[0], w[1], ddt, 4); const st = Math.min(d, m.walk * (horde ? 1.6 : 1) * ddt); m.x += Math.sin(m.ry) * st; m.z += Math.cos(m.ry) * st; moving = true; play(m, horde ? 'Jog_Fwd_Loop' : 'Walk_Loop'); }
      }
      const gy = heightAt(W, m.x, m.z); m.c.root.position.set(m.x, gy, m.z); m.c.root.rotation.y = m.ry;
      try { m.c.mixer.update(ddt); } catch (e) { /* mixer */ }
      if (dMe < 9 && !m.tgt) { const yaw = Math.atan2(px - m.x, pz - m.z) - m.ry; try { applyHeadLook(m.c, Math.atan2(Math.sin(yaw), Math.cos(yaw)), 0, ddt); } catch (e) { /* look */ } }
      if (m.bubble) { if (m.bubbleT <= 0) { root.remove(m.bubble); m.bubble.material.map.dispose(); m.bubble.material.dispose(); m.bubble = null; } else m.bubble.position.set(m.x, gy + 1.85 * m.scale + (m.id === 'nia' ? .75 : .55), m.z); }
      m.moving = moving;
    }
    // Biscuit hops after Nia
    if (biscuit) { const n = members[2]; const tx = n.x + Math.sin(n.ry + 2.3) * .9, tz = n.z + Math.cos(n.ry + 2.3) * .9; const dx = tx - bis.x, dz = tz - bis.z, d = Math.hypot(dx, dz); bis.t += dt;
      if (d > .25) { bis.ry = Math.atan2(dx, dz); const st = Math.min(d, (d > 3 ? 2.6 : 1.3) * dt); bis.x += dx / d * st; bis.z += dz / d * st; }
      const hopY = d > .25 ? Math.abs(Math.sin(bis.t * 9)) * .16 : 0; if (bis.hop > 0) bis.hop = Math.max(0, bis.hop - dt * 2); const ph = bis.hop > 0 ? Math.sin((1 - bis.hop) * Math.PI) * .35 : 0;
      biscuit.position.set(bis.x, heightAt(W, bis.x, bis.z) + .2 + hopY + ph, bis.z); biscuit.rotation.y = bis.ry; try { if (biscuit.head) biscuit.head.rotation.y = Math.sin(bis.t * .7) * .5; } catch (e) { /* head */ } }
  }
  function nearestM(x, z, r = 99) { let best = null, bd = r; for (const m of members) { if (!m.c) continue; const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = m; } } return best; }
  function acts(px, pz) {
    const L = []; if (!ready) return L;
    for (const m of members) { if (!m.c) continue; const d = Math.hypot(m.x - px, m.z - pz); if (d < 2.8) L.push({ label: 'Talk to ' + (m.id === 'nia' ? 'Nia' : m.name === 'Dad' ? 'Dad (Marcus)' : 'Mom (Dana)'), d: d - .6, run: () => talk(m) }); }
    if (biscuit && Math.hypot(bis.x - px, bis.z - pz) < 2.0) L.push({ label: 'Pet Biscuit (Nia\'s bunny)', d: Math.hypot(bis.x - px, bis.z - pz) - .5, run: () => { petBiscuit(); try { animals.sound('chick'); } catch (e) { /* s */ } const n = members[2]; if (n.c) say(n, Math.random() < .5 ? 'Biscuit wants a turn.' : 'He\'s a very good bunny.', { cd: 6 }); ctx.petAnim && ctx.petAnim(true); } });
    return L;
  }
  // the player took damage (outside the fence): Mom reacts. Near the farm she runs to the fence to patch you up; far away she calls on the radio.
  let hurtAt = -99, radioAt = -99;
  function onHurt(dmg) {
    const me = getMe(); const mom = members[1]; if (!me || !ready || !mom.c) return; const hp = me.hp; if (hp > 60 && dmg < 14) return;
    const dm = Math.hypot(mom.x - me.x, mom.z - me.z); hurtAt = time;
    if (dm < 75) { mom.aid = { until: time + 22, done: false }; if (mom.barkT <= 0) say(mom, hp < 35 ? 'Keem! Get to the fence, baby!' : 'Are you hurt? Come to the gate, sweetheart!', { cd: 8, chat: true }); }
    else if (hp < 45 && time - radioAt > 45) { radioAt = time; try { toast('Mom (radio): Are you hurt, baby? Come home. I\'ll patch you up.', 3.4); pushChat('Mom', 'Are you hurt, baby? Come home. I\'ll patch you up.', false, { farm: true }); } catch (e) { /* radio */ } }
  }
  function onPet(kind) { const n = members[2]; if (n.c && n.barkT <= 0 && Math.random() < .4) { const me = getMe(); if (me && Math.hypot(n.x - me.x, n.z - me.z) < 18) say(n, kind === 'baby' ? 'Awww! The babies are my favorite!' : 'They like you!', { cd: 12 }); } }
  function dispose() { closeDlg(); try { box.remove(); } catch (e) { /* dom */ } scene.remove(root); for (const m of members) if (m.bubble) { m.bubble.material.map.dispose(); m.bubble.material.dispose(); } }
  return { members, update, acts, talk, onChat, say, dispose, ready: () => ready, dlgOpen: () => !!dlg, closeDlg, onHurt, biscuit: () => bis, root };
}
