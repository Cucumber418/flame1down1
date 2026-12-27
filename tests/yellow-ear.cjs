'use strict';

const assert = require('node:assert/strict');
const E = require('../server/tx').engine();
const species = E.SPMAP.yellowear;
const env = { now: Date.parse('2026-12-27T12:00:00+08:00'), rand: () => .5 };

assert.deepEqual({ ...species.base }, { hp:90, atk:90, def:90, spa:90, spd:90, spe:80 });
assert.deepEqual(Array.from(species.types), ['普通']);
assert.equal(species.evo.length, 1);
assert.equal(E.ACC.form({ sid:'yellowear', lv:100 }).no, '049');
assert.equal(E.MON_SOURCES.category('yellowear'), 'rare');

for (const region of E.WILD_REGIONS) {
  if (region.record) continue;
  region.bgs.forEach((bg, scene) => {
    if (!E.PVE.sceneWild(region, scene, bg)) return;
    const entries = [...E.WILD_POOLS[region.pool], ...(E.WILD_SCENE[bg] || [])];
    const index = entries.findIndex(entry => entry.sid === 'yellowear');
    assert(index >= 0, bg);
    const preceding = entries.slice(0, index).reduce((sum, entry) => sum + entry.w, 0);
    const total = entries.reduce((sum, entry) => sum + entry.w, 0);
    const roll = (preceding + entries[index].w / 2) / total;
    const wild = E.PVE.wildRoll({ story:{} }, region, scene, bg, '', () => roll);
    assert.equal(wild.sid, 'yellowear', bg);
    assert.equal(wild.lv, 5);
    assert.equal(wild.rate, .45);
  });
}
assert.equal(E.PVE.rareFleeTurn('yellowear', () => 0), 5);
assert.equal(E.PVE.rareFleeTurn('yellowear', () => .99), 7);

const profile = E.ACC.newProfile('测试船员', 'f', env.now);
profile.items.earthShard = 700;
const owned = E.ACC.newMon(profile, 'yellowear', 70, env);
assert(!E.ACC.avail(owned.sid, 70, []).includes('黄耳之疗'));
assert(E.TX.run(profile, 'mitem', { u:owned.u, k:'earthShard', n:2 }, env).ok);
assert.deepEqual(Array.from(owned.hl).sort(), ['黄耳之力', '黄耳之疗']);
assert(E.TX.run(profile, 'lvcap', { u:owned.u }, env).ok);
assert.equal(owned.lvCap, 75);
assert.equal(profile.items.earthShard, 0);

function battle() {
  E.RNG = () => .5;
  const state = E.newBattle([{ id:'yellowear', lv:70, moves:['黄耳之击', '黄耳之波', '黄耳之力', '黄耳之疗'] }], [{ id:'shroom', lv:70, moves:['淬命之焰'] }]);
  for (const side of state.sides) for (const m of side.team) m.hp = m.maxhp = 2000;
  return state;
}
function use(state, name, side = 0) { E.useMove(state, [], side, E.M[name], -1); }

for (const [move, stat] of [['黄耳之击', 'def'], ['黄耳之波', 'spd']]) {
  const state = battle();
  const foe = E.act(state, 1);
  assert.equal(E.M[move].power, 100);
  E.RNG = () => .29;
  use(state, move);
  assert.equal(foe.stages[stat], -1);
  E.RNG = () => .31;
  use(state, move);
  assert.equal(foe.stages[stat], -1);
}

let S = battle(), m = E.act(S, 0), foe = E.act(S, 1);
S.turn = 1;
E.addStatus(S, [], 0, '睡眠', 2, 1);
use(S, '淬命之焰', 1);
assert(!m.st['睡眠']);
assert(!E.healBlocked(m));
E.changeStages(S, [], 0, { def: -1 }, 1);
assert.equal(m.stages.def, -1);
S.turn = 2;
use(S, '淬命之焰', 1);
assert.equal(m.st['禁疗'], 3);
assert.equal(E.heal(S, [], 0, 200), 0);
assert.equal(E.clearTurnEffects(S, [], 0), 0);
assert(E.snap(S).sides[0].chips.some(c => c.k === 'st' && c.d.startsWith('【异常状态】') && c.h.startsWith('禁疗')));
E.changeStages(S, [], 0, { def: 2, spd: -1 }, 1);
assert.equal(m.stages.def, 1);
assert.equal(m.stages.spd, 0);
assert.equal(E.clearUps(S, [], 0), 0);
assert.equal(m.stages.def, 1);

use(S, '净化之焰');
assert(!m.st['禁疗']);
m.tm.reflect = 1;
use(S, '光之杖', 1);
assert(!m.st['禁疗']);
assert.equal(foe.st['禁疗'], 2);
m.tm.reflect = 0;

for (const turn of [3, 4]) {
  S = battle(); m = E.act(S, 0);
  m.hp = 100;
  S.turn = turn;
  use(S, '黄耳之疗');
  assert.equal(m.hp, m.maxhp);
  assert.equal(m.st['禁疗'], turn === 3 ? undefined : 3);
  for (let round = turn; round < turn + 3; round++) { S.turn = round; E.endOfTurn(S, []); }
  assert(!E.healBlocked(m));
}

S = battle(); m = E.act(S, 0);
E.RNG = () => .99;
const power = { kind:'move', i:2 }, pass = { kind:'pass' };
for (const [turn, action, level] of [[1, power, 2], [2, power, 4], [3, pass, 2], [4, pass, 2], [5, pass, 2]]) {
  assert.equal(S.turn, turn);
  E.resolveTurn(S, [action, pass]);
  assert.equal(m.stages.atk, level, 'physical attack after turn ' + turn);
  assert.equal(m.stages.spa, level, 'special attack after turn ' + turn);
  if (turn === 1) assert.deepEqual(Array.from(m.fx.earPower), [3]);
  if (turn === 2) assert.deepEqual(Array.from(m.fx.earPower), [3, 4]);
  if (turn === 3) assert.deepEqual(Array.from(m.fx.earPower), [4]);
}
assert(!m.tm.earPower);
console.log('PASS Yellow Ear, Earth-element training, rare encounters, fixed second-turn expiry and both Steady parities');
