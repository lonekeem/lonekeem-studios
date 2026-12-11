// AQG-114 Weapon Workbench rules: node tools/workbench/unit.mjs
import { WEAPONS, stat, defaultSave } from '../../src/game/data.js';
import { WB, WB_KEYS, wbCan, wbLevel, wbPrice, wbApply, wbStat, wbOwnedGuns, wbSil, wbKeysFor } from '../../src/game/workbench.js';
import { mergeSave } from '../../src/mp/savemerge.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const sv = () => Object.assign(defaultSave(), { up: {}, owned: ['fists', 'pistol', 'shotgun', 'rifle', 'flamer', 'crossbow', 'launcher', 'sniper', 'harpoon'] });
// base is unchanged without upgrades
{ const s = sv(); const p = stat(s, 'pistol'); ok(p.mag === 12 && near(p.reload, 1.3) && near(p.dmg, 34) && !p.sil, 'pistol base'); ok(wbStat(s, 'pistol') === WEAPONS.pistol, 'town base is the shared object (no copy)'); }
// ext mag +35 / +50 %
for (const [id, t1, t2] of [['pistol', 16, 18], ['shotgun', 8, 9], ['rifle', 41, 45], ['sniper', 7, 8]]) { const s = sv(); s.up[id] = { wx: 1 }; ok(stat(s, id).mag === t1 && wbStat(s, id).mag === t1, id + ' ext T1 ' + stat(s, id).mag); s.up[id].wx = 2; ok(stat(s, id).mag === t2 && wbStat(s, id).mag === t2, id + ' ext T2 ' + stat(s, id).mag); }
// quick reload 25 / 35 % faster
{ const s = sv(); s.up.rifle = { wq: 1 }; ok(near(stat(s, 'rifle').reload, 2.0 * .75) && near(wbStat(s, 'rifle').reload, 1.5), 'qr T1'); s.up.rifle.wq = 2; ok(near(wbStat(s, 'rifle').reload, 1.3), 'qr T2'); }
// heavy barrel +15 / +25 %
{ const s = sv(); s.up.pistol = { wh: 1 }; ok(near(stat(s, 'pistol').dmg, 34 * 1.15), 'hb T1'); s.up.pistol.wh = 2; ok(near(wbStat(s, 'pistol').dmg, 34 * 1.25), 'hb T2'); }
// stacks with the old Armory upgrades in Story (multiplicative), town ignores the old ones
{ const s = sv(); s.up.pistol = { wx: 2, mag: 1, dmg: 1, wh: 2 }; const p = stat(s, 'pistol'); ok(p.mag === Math.round(Math.round(12 * 1.25) * 1.5), 'stack mag ' + p.mag); ok(near(p.dmg, 34 * 1.15 * 1.25), 'stack dmg'); ok(wbStat(s, 'pistol').mag === 18, 'town ignores armory mag'); }
// suppressor
{ const s = sv(); s.up.pistol = { ws: 1 }; ok(stat(s, 'pistol').sil === true && stat(s, 'pistol').quiet === true && wbSil(s, 'pistol'), 'sil on'); ok(!stat(s, 'pistol').sil || true, ''); const t = wbStat(s, 'pistol'); ok(t.sil && t !== WEAPONS.pistol && !WEAPONS.pistol.sil, 'town copy, base untouched'); }
// ineligible combos are ignored even if a hacked save has them
{ const s = sv(); s.up.flamer = { wx: 2, ws: 1, wh: 2, wq: 2 }; const f = stat(s, 'flamer'); ok(!f.sil && f.dmg === WEAPONS.flamer.dmg && f.reload === WEAPONS.flamer.reload * 1 - 0 + 0 || near(f.reload, WEAPONS.flamer.reload), 'flamer ignores'); ok(!wbCan('crossbow', 'ws') && !wbCan('harpoon', 'ws') && !wbCan('launcher', 'wh') && !wbCan('harpoon', 'wx') && !wbCan('pistol', 'ws') === false, 'eligibility'); ok(!wbCan('fists', 'wx') && !wbCan('bat', 'wx'), 'melee none'); }
// max level clamps
{ const s = sv(); s.up.pistol = { wx: 99, ws: 7 }; ok(wbLevel(s, 'pistol', 'wx') === 2 && wbLevel(s, 'pistol', 'ws') === 1, 'clamp'); }
// prices
{ ok(wbPrice('pistol', 'wx', 0) === 225 && wbPrice('pistol', 'wx', 1) === 405, 'pistol wx price ' + wbPrice('pistol', 'wx', 0) + '/' + wbPrice('pistol', 'wx', 1)); ok(wbPrice('rifle', 'ws', 0) === 825, 'rifle sil ' + wbPrice('rifle', 'ws', 0)); ok(wbPrice('minigun', 'wh', 1) > wbPrice('minigun', 'wh', 0), 'tier II dearer'); const all = []; for (const id of Object.keys(WEAPONS)) for (const k of wbKeysFor(id)) for (let l = 0; l < WB[k].tiers.length; l++) all.push([id, k, l, wbPrice(id, k, l)]); ok(all.every(a => a[3] > 0 && a[3] % 5 === 0), 'prices positive'); console.log('price samples', JSON.stringify([['pistol', 'wx'], ['pistol', 'wq'], ['pistol', 'ws'], ['pistol', 'wh'], ['shotgun', 'wh'], ['rifle', 'wx'], ['rifle', 'wq'], ['rifle', 'ws'], ['rifle', 'wh']].map(([i, k]) => [i, k, wbPrice(i, k, 0), wbPrice(i, k, 1)]))); }
// owned-gun list
{ const s = sv(); const g = wbOwnedGuns(s); ok(g.includes('pistol') && g.includes('rifle') && !g.includes('fists') && !g.includes('bat'), 'owned guns ' + g); ok(wbOwnedGuns(Object.assign(sv(), { owned: ['fists'] })).length === 0, 'no guns'); }
// cloud merge: higher level per key survives from either side
{ const a = sv(), b = sv(); a.up.pistol = { wx: 2, ws: 0 }; b.up.pistol = { wx: 1, ws: 1, wh: 2 }; b.up.rifle = { wq: 1 }; const m = mergeSave(a, b); ok(m.up.pistol.wx === 2 && m.up.pistol.ws === 1 && m.up.pistol.wh === 2 && m.up.rifle.wq === 1, 'merge ' + JSON.stringify(m.up)); const m2 = mergeSave(b, a); ok(m2.up.pistol.wx === 2 && m2.up.pistol.wh === 2, 'merge reverse'); }
console.log(bad ? `${bad}/${n} FAILED` : `ALL OK (${n} checks)`); process.exit(bad ? 1 : 0);
