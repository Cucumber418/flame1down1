'use strict';
const assert = require('node:assert/strict'), E = require('../server/tx').engine(), P = E.PVE;
const effect = k => E.BOSS_FX.find(f => f.k === k), name = (k, boss, id) => E.bossFxName(effect(k), { boss, id });
for (const B of Object.values(P.BOSSES)) B.lv.forEach((L, i) => {
  const expected = [.05, .1, .15][i]; assert.equal(L.boss.dr, expected);
  for (const fx of [L.boss, ...(L.team || []).map(t => t.boss)]) {
    assert.equal(fx.dr, expected); assert.equal(name('dr', fx), '星球聚能' + ['I', 'II', 'III'][i]);
    assert(effect('dr').d({ boss: fx }).includes(Math.round(expected * 100) + '%'));
  }
});
for (const [rate, tier] of [[.05, 'I'], [.1, 'II'], [.15, 'III'], [.2, 'IV'], [.25, 'V']]) {
  for (const id of ['clementi', 'odo', 'rosette', 'leaf']) assert.equal(name('dr', { dr: rate }, id), '星球聚能' + tier);
}
assert.equal(name('dr', { dr: .123 }), '星球聚能（12.3%）');
for (const [k, values] of Object.entries(E.BOSS_FX_TIERS)) {
  const names = new Set();
  for (const value of values) {
    const boss = { [k]: value };
    if (k === 'puppet') { boss.puppet = 1; boss.puppetLv = value; }
    names.add(name(k, boss));
  }
  assert.equal(names.size, values.length, k);
}
assert.equal(name('regen', { regen: true }), name('regen', { regen: .06 }));
assert.notEqual(name('regen', { regen: .05 }), name('regen', { regen: .06 }));
assert.notEqual(name('immortal', { immortal: 1, ppLim: 1 }), name('immortal', { immortal: 1 }));
assert.notEqual(name('stRes', { stRes: .2 }), name('eSt', { eSt: .5 }));
for (const k of ['eAtk', 'eDr', 'regen', 'eSt']) {
  const value = E.BOSS_FX_TIERS[k][0], boss = { [k]: value };
  assert(E.ENDLESS.buffText(boss)[0].startsWith(name(k, boss)), k);
}
assert.equal(name('humus', { humus: 1, humusN: 2 }), '腐殖乐园');
assert.equal(name('weed', { weed: 1, weedDmg: 45, weedFrozen: 1 }), '抹除装置');
assert(effect('weed').d({ boss: { weedDmg: 45, weedFrozen: 1 } }).includes('不再增长'));

const towerAccount = { tower: { f: 60, cp: 51 }, teams: [[1]], active: 0, mons: [{ u: 1, sid: 'leaf', lv: 80 }] };
const tower = P.MODES.tower.start(towerAccount, {}, { now: Date.UTC(2026, 11, 21), rand: () => .5 });
assert(!tower.err);
assert.deepEqual({ ...tower.a[0].boss }, { stRes: .6, reaper: 1, solemn: 1 });
const battle = E.newBattle(tower.p, tower.a);
const pluto = E.act(battle, 1);
assert.equal(pluto.id, 'pluto');
assert.equal(pluto.maxhp, 10000);
assert.equal(name('stRes', pluto.boss, pluto.id), '异常抗性III');
E.changeStages(battle, [], 1, { def: -1 }, 0);
assert.equal(pluto.stages.def, -1);
const pp = pluto.moves[0].pp;
assert.equal(E.spendPP(battle, [], 1, 0, 1), 1);
assert.equal(pluto.moves[0].pp, pp - 1);
E.addStatus(battle, [], 1, '流血', 4, 0);
assert.equal(pluto.st['流血'], 4);
E.endOfTurn(battle, []);
assert.equal(pluto.hp, 10000 - 16);
assert.equal(pluto.st['流血'], 3);
assert.equal(pluto.boss.seen.stRes, 1);

console.log('PASS canonical BOSS grades, multi-form/weekly shared data, cross-scene same-value names, all numeric variants, legacy-value fallback, regeneration booleans, distinct resistance semantics, finite/infinite PP and upgraded forms');
