'use strict';
const assert = require('node:assert/strict'), E = require('../server/tx').engine(), copy = x => JSON.parse(JSON.stringify(x));
function battle() {
  const S = E.newBattle([{ id: 'leaf', lv: 100, moves: ['撞击'] }], [{ id: 'clementi', lv: 70, moves: ['撞击'], boss: { scorchSound: 1, sure: 1 } }]);
  for (const sd of S.sides) for (const m of sd.team) m.hp = m.maxhp = 50000;
  return S;
}
const mon = (S, i = 0) => E.act(S, i);
for (const [cat, key, other] of [['物攻', 'def', 'spd'], ['特攻', 'spd', 'def']]) {
  for (let boost = -6; boost <= 6; boost++) {
    const S = battle(); mon(S).stages[key] = boost; mon(S).stages[other] = 5; E.RNG = () => .75;
    assert.equal(E.scorchSound(S, [], 1, { cat }), 1);
    assert.equal(mon(S).stages[key], boost > 0 ? Math.floor(boost / 2) : boost);
    assert.equal(mon(S).stages[other], 5);
  }
}
for (const roll of [0, .499999, .5, .999999]) {
  const S = battle(); mon(S).stages.def = 5; E.RNG = () => roll;
  assert.equal(E.scorchSound(S, [], 1, E.M['撞击']), roll < .5 ? 2 : 1);
  assert.equal(mon(S).stages.def, roll < .5 ? 5 : 2);
}
for (const protect of ['highland', 'mist', 'pureField', 'immortal']) {
  const S = battle(); mon(S).stages.def = 5;
  if (protect === 'immortal') mon(S).boss = { immortal: 1 }; else mon(S).tm[protect] = 3;
  E.RNG = () => .75; E.scorchSound(S, [], 1, E.M['撞击']); assert.equal(mon(S).stages.def, 5);
}
for (const name of ['撞击', '火球', '盛宴']) {
  const S = battle(), plain = copy(S); delete mon(plain, 1).boss.scorchSound;
  let i = 0; E.RNG = () => [.9, .5][i++ % 2]; E.useMove(plain, [], 1, E.M[name], -1);
  i = 0; E.RNG = () => [0, .9, .5][i++ % 3]; E.useMove(S, [], 1, E.M[name], -1);
  assert.equal(50000 - mon(S).hp, 2 * (50000 - mon(plain).hp), name);
}
let S = battle(); mon(S).stages.def = 5; mon(S).stages.spd = 5; E.RNG = () => .75;
const evs = []; E.useMove(S, evs, 1, { ...E.M['撞击'], hits: [3, 3] }, -1);
assert.equal(mon(S).stages.def, 0); assert.equal(mon(S).stages.spd, 5);
assert.equal(evs.filter(e => e.t === 'text' && e.text.includes('灼穿之音')).length, 3);
for (const blocked of ['status', 'miss', 'type', 'parry']) {
  S = battle(); mon(S).stages.def = 5; delete mon(S, 1).boss.sure; let move = E.M['撞击'];
  if (blocked === 'status') move = E.M['调和'];
  if (blocked === 'miss') move = { ...move, acc: 1 };
  if (blocked === 'type') mon(S).onlyHit = ['水'];
  if (blocked === 'parry') S.parry = [{ k: 'parryAtk', ok: 0 }, null];
  E.RNG = () => .99;
  if (blocked === 'status') { let n = 0; E.RNG = () => { n++; return .75; }; E.scorchSound(S, [], 1, { cat: '变化' }); assert.equal(n, 0); }
  else E.useMove(S, [], 1, move, -1);
  assert.equal(mon(S).stages.def, 5); assert(!mon(S, 1).boss.seen?.scorchSound);
}
S = battle(); mon(S).stages.def = 5; const resumed = copy(S);
function run(T) { let n = 0; E.RNG = () => [.8, .9, .5, .2, .9][n++ % 5]; return copy(E.resolveTurn(T, [{ kind: 'pass' }, { kind: 'move', i: 0 }])); }
assert.deepEqual(run(S), run(resumed)); assert.deepEqual(copy(S), copy(resumed));
assert(!E.PVE.BOSSES.clementi.lv[0].boss.scorchSound);assert(!E.PVE.BOSSES.clementi.lv[1].boss.scorchSound);
const L = E.PVE.BOSSES.clementi.lv[2]; assert.equal(L.boss.scorchSound, 1);
S = E.newBattle([{ id: 'leaf', lv: 100, moves: ['撞击'] }], [{ id: 'clementi', lv: 70, maxhp: L.hp, moves: ['撞击'], boss: copy(L.boss) }]);
mon(S, 1).boss.broken = 1; mon(S, 1).hp = 0; E.RNG = () => .75; E.clementiPhase(S, []);
assert.equal(mon(S, 1).boss.scorchSound, 1);
assert(!E.BOSS_FX.find(f => f.k === 'scorchSound').d(mon(S, 1)).includes('取整'));
console.log('PASS scorch sound: exact 50% boundary, both attack types, positive stages floor-halved, negative/other stages retained, protection, doubled regular/fixed damage, per-hit rolls, non-attacks/misses/blocks, both bars and serialized replay');
