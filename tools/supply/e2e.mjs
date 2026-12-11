// AQG-115 supply drop proof: two private clients (BroadcastChannel relayed in-process, Supabase blocked, never the real lobby).
// usage: node tools/supply/e2e.mjs 852x393 [port]
import { mkClients, boot, enter } from './lib.mjs';
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = +(process.argv[3] || 4827);
const OUT = (process.env.OUT || '/workspace/atq-supplydrop-proof/') + VP + '-'; const log = (...a) => console.log('[' + VP + ']', ...a);
const { pages: [A, B], close } = await mkClients(2, W, H);
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' || /supply|pvp/i.test(m.text())) errs.push(n + ' c: ' + m.text().slice(0, 200)); }); }
await Promise.all([boot(A, PORT), boot(B, PORT)]);
const room = 'test-sd-' + Date.now().toString(36);
await enter(A, room, 'QA Red', { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }); await A.waitForFunction(() => window.__mpTown && window.__mpTown.SD, null, { timeout: 240000 });
await enter(B, room, 'QA Blue', null); await B.waitForFunction(() => window.__mpTown && window.__mpTown.SD, null, { timeout: 240000 });
for (let i = 0; i < 60; i++) { const ok = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.peers() >= 1))); if (ok.every(Boolean)) break; if (i === 59) { log('peers never met', errs); await close(); process.exit(1); } await A.waitForTimeout(1000); }
log('both in room', room);
const setup = ([x, z]) => { const t = window.__mpTown; t.setDay && t.setDay(.5); for (const q of t.Z.zombies) { q.hp = 0; q.dead = true; q.root.visible = false; } window.__MP_DTCAP = .5; t.setPos(x, z); t.me.hp = 100; return true; };
const unhide = p => p.evaluate(() => { document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); });
const hostOf = async () => { const ids = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.net.id))); return String(ids[0]) < String(ids[1]) ? 'A' : 'B'; };
const P = { A, B }; const host = await hostOf(); const guest = host === 'A' ? 'B' : 'A'; log('host', host);
const H_ = P[host], G_ = P[guest];
await H_.evaluate(setup, [-37, 45]); await G_.evaluate(setup, [-43, 45]);
for (const q of [A, B]) await q.evaluate(() => { const t = window.__mpTown; t.me.ry = 0; t.setCam && t.setCam(0, .05, 10); });
await A.waitForTimeout(2500);
const toastOf = p => p.evaluate(() => document.getElementById('toast')?.textContent || '');
const feedOf = p => p.evaluate(() => [...document.querySelectorAll('#pvpFeed .pf')].map(d => d.textContent));
const sent0 = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.net.stats.sent)));
// 1) host drops a crate: both clients get the announcement
const id = await H_.evaluate(() => window.__mpTown.SD.spawn(1)); log('spawned', id);
await A.waitForTimeout(1200);
const R = { toastHost: await toastOf(H_), toastGuest: await toastOf(G_), feedGuest: await feedOf(G_) }; log('announce', JSON.stringify(R));
await unhide(G_); await G_.screenshot({ path: OUT + '1-announce-guest.png' });
// 2) falling
await A.waitForTimeout(4000); await unhide(G_); await G_.screenshot({ path: OUT + '2-falling-guest.png' });
const live = p => p.evaluate(() => [...window.__mpTown.SD.live.values()].map(c => ({ id: c.id, x: c.x, z: c.z, landed: window.__mpTown.SD.debug.landed(c), claimed: c.claimed })));
R.liveA = await live(A); R.liveB = await live(B); log('live', JSON.stringify(R.liveA), JSON.stringify(R.liveB));
// 3) landing + flare
await G_.waitForFunction(() => [...window.__mpTown.SD.live.values()].some(c => window.__mpTown.SD.debug.landed(c)), null, { timeout: 60000 });
await A.waitForTimeout(2500); await unhide(G_); await G_.screenshot({ path: OUT + '3-landing-guest.png' });
await A.waitForTimeout(7000); await unhide(G_); await G_.screenshot({ path: OUT + '4-flare-guest.png' });
if (!process.env.LIGHT) {
// 4) far view of the flare + minimap + world map (guest stands at Cedar Plaza, ~70 m away)
await G_.evaluate(setup, [-84, 2]); await G_.evaluate(() => { const t = window.__mpTown; const dx = -40 - t.me.x, dz = 55 - t.me.z; t.me.ry = Math.atan2(dx, dz); t.setCam && t.setCam(Math.atan2(dx, dz), .22); });
await A.waitForTimeout(4000); await unhide(G_); await G_.screenshot({ path: OUT + '5-flare-from-afar.png' });
const mini = await G_.$('#mini'); if (mini) await mini.screenshot({ path: OUT + '6-minimap.png' });
await G_.evaluate(() => window.__mpTown.openMap()); await G_.waitForTimeout(2500); await G_.screenshot({ path: OUT + '7-worldmap.png' });
R.places = await G_.evaluate(() => window.__mpTown.places().filter(p => p.supply).map(p => p.name)); log('map places', JSON.stringify(R.places));
await G_.evaluate(() => window.__mpTown.closeMap());
}
// 5) both race to the crate and hold E; only one may win
await H_.evaluate(setup, [-40, 53.4]); await G_.evaluate(setup, [-40, 56.6]);
for (const q of [A, B]) await q.evaluate(() => { const t = window.__mpTown; t.bag.items.cash = 0; for (const k of ['sniper', 'saw', 'auto12', 'handcannon', 'lever', 'launcher', 'crossbow', 'rifle']) delete t.bag.items[k]; });
await A.waitForTimeout(800);
R.actsA = await A.evaluate(() => window.__mpTown.acts()); R.actsB = await B.evaluate(() => window.__mpTown.acts()); log('acts', JSON.stringify(R.actsA), JSON.stringify(R.actsB));
await unhide(H_); await H_.screenshot({ path: OUT + '8-at-crate-prompt.png' });
await Promise.all([A.keyboard.press('KeyE'), B.keyboard.press('KeyE')]);
await A.waitForTimeout(600); await unhide(H_); await H_.screenshot({ path: OUT + '9-holding.png' });
await A.waitForTimeout(5000);
const snap = p => p.evaluate(() => { const t = window.__mpTown; return { cash: t.bag.count('cash'), items: Object.fromEntries(Object.entries(t.bag.items).filter(([k, v]) => v > 0 && k !== 'cash')), toast: document.getElementById('toast')?.textContent, feed: [...document.querySelectorAll('#pvpFeed .pf')].map(d => d.textContent), live: window.__mpTown.SD.live.size, stats: window.__mpTown.SD.stats }; });
R.afterA = await snap(A); R.afterB = await snap(B); log('A', JSON.stringify(R.afterA)); log('B', JSON.stringify(R.afterB));
const winners = [R.afterA, R.afterB].filter(s => s.cash >= 300).length; R.winners = winners; log('winners (must be 1):', winners);
const winP = R.afterA.cash >= 300 ? A : B, loseP = winP === A ? B : A; await unhide(winP); await winP.screenshot({ path: OUT + '10-winner-loot.png' }); await unhide(loseP); await loseP.screenshot({ path: OUT + '11-loser-feed.png' });
R.sent = await Promise.all([A, B].map(p => p.evaluate(() => ({ sent: window.__mpTown.net.stats.sent, rate: window.__mpTown.net.rate() })))); R.sent0 = sent0; log('traffic', JSON.stringify(R.sent), 'before', JSON.stringify(sent0));
R.nextIn = await H_.evaluate(() => window.__mpTown.SD.nextIn()); log('next auto drop in (s)', R.nextIn);
// 6) late-join sync message adds a crate mid-fall / landed
if (!process.env.LIGHT) await G_.evaluate(() => { const S = window.__mpTown.SD; S.onEvt({ t: 'sdsync', list: [{ id: 'late1', zi: 3, fall: 18, ttl: 240, el: 30 }] }, 'x'); return [...S.live.keys()]; }).then(v => { R.late = v; log('late-join sync ->', JSON.stringify(v)); });
log('errors', JSON.stringify(errs.slice(0, 10)));
import('fs').then(fs => fs.writeFileSync(OUT + 'result.json', JSON.stringify(R, null, 1)));
await close();
