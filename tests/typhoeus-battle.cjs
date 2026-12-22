'use strict';

const assert = require('node:assert/strict');
const E = require('../server/tx').engine();

const moves = ['沌雾光影', '蔽空黑芒', '斩冥魔龙剑', '亘古镇压', '魔龙尽灭啸'];
const oldMoves = ['龙之逆鳞', '龙吟崩山震', '巨龙堕天啸', '亘古恒压', '巨龙湮灭破'];
assert.equal(E.SPMAP.dragon.base.spe, 85);
assert.deepEqual(Array.from(E.SPMAP.dragon.moves.concat(E.SPMAP.dragon.hidden).slice(-5)), moves);
assert.deepEqual(oldMoves.map(E.moveName), moves);
const saved = { u: 5, sid: 'dragon', lv: 60, moves: oldMoves.slice(1), hl: oldMoves.slice(-2) };
const playable = E.ACC.battleMon({}, saved);
assert.deepEqual(Array.from(playable.moves), moves.slice(1));
assert.deepEqual(Array.from(playable.hl), moves.slice(-2));
assert(E.ACC.avail('dragon', 60, saved.hl).includes('亘古镇压'));
assert.equal(E.PVP.spec(saved).moves[2], '亘古镇压');

function fight() {
  const dragon = { id: 'dragon', lv: 60, u: 9, moves };
  const leaf = { id: 'leaf', lv: 60, moves: ['飞叶刀', '光合作用'] };
  E.RNG = () => .5;
  return E.newBattle([dragon, leaf], [leaf, leaf]);
}
function cast(S, move, side = 0, roll = .5) {
  E.RNG = () => roll;
  const events = [];
  E.useMove(S, events, side, E.M[move], -1);
  return events;
}
function next(S) {
  E.endOfTurn(S, []);
  S.turn++;
}

{
  const S = fight(), dragon = E.act(S, 0), foe = E.act(S, 1);
  dragon.maxhp = 1000;
  dragon.hp = 599;
  foe.hp = 400;
  assert.equal(E.applyDamage(S, [], 0, 100, 1, {}), 81);
  dragon.hp = 600;
  assert.equal(E.applyDamage(S, [], 0, 100, 1, {}), 80);
  dragon.hp = 404;
  assert.equal(E.applyDamage(S, [], 0, 100, 1, {}), 100);
  dragon.hp = 1500;
  assert.equal(E.applyDamage(S, [], 0, 100, 1, {}), 0);
  assert.equal(E.applyDamage(S, [], 0, 100, null, {}), 100);
}

{
  const S = fight(), dragon = E.act(S, 0), foe = E.act(S, 1);
  assert.equal(E.M['沌雾光影'].pri, -1);
  cast(S, '沌雾光影');
  assert.equal(dragon.stages.spe, -1);
  foe.tm.green = 4;
  foe.st['烧伤'] = 3;
  foe.perm.stoneMark = true;
  foe.stages.spa = 2;
  foe.fx.cave = S.turn;
  cast(S, '沌雾光影');
  assert.equal(foe.tm.green, undefined);
  assert.equal(foe.fx.cave, undefined);
  assert.equal(foe.st['烧伤'], 3);
  assert.equal(foe.perm.stoneMark, true);
  assert.equal(foe.stages.spa, 2);
  assert.equal(foe.tm.typhonMist, 2);
  assert(cast(S, '飞叶刀', 1).some(event => event.t === 'hit'));
  next(S);
  assert(cast(S, '飞叶刀', 1).some(event => event.t === 'miss'));
  assert(cast(S, '饱和电浆炮', 1).some(event => event.t === 'hit'));
  foe.fx.sureHit = 1;
  assert(cast(S, '飞叶刀', 1).some(event => event.t === 'hit'));
  assert(cast(S, '飞叶刀', 1).some(event => event.t === 'miss'));
  next(S);
  assert(cast(S, '飞叶刀', 1).some(event => event.t === 'hit'));
  cast(S, '蔽空黑芒');
  assert.equal(dragon.stages.spa, 2);
  assert.equal(foe.stages.spe, -1);
}

{
  const S = fight(), dragon = E.act(S, 0), foe = E.act(S, 1);
  foe.hp = foe.maxhp = 3000;
  foe.stages.atk = 2;
  foe.stages.spe = -1;
  dragon.maxhp = 400;
  dragon.hp = 201;
  const hits = cast(S, '斩冥魔龙剑', 0, .399);
  assert(hits.some(event => event.impact?.move === '斩冥魔龙剑' && event.amount > 0));
  assert.equal(foe.stages.atk, 2);
  assert.equal(foe.stages.spe, -1);
  assert.equal(dragon.maxhp, 420);
  assert.equal(dragon.hp, 221);
  dragon.hp = 209;
  cast(S, '斩冥魔龙剑');
  assert.equal(dragon.maxhp, 420);
  assert.equal(dragon.hp, 259);
  dragon.hp = 210;
  cast(S, '斩冥魔龙剑');
  assert.equal(dragon.maxhp, 420);
  assert.equal(dragon.hp, 210);
  dragon.hp = dragon.maxhp;
  cast(S, '斩冥魔龙剑');
  assert.equal(dragon.maxhp, 440);
  assert.equal(dragon.hp, 440);
  dragon.stages.acc = -6;
  assert(cast(S, '斩冥魔龙剑', 0, .9).some(event => event.t === 'miss'));
  assert.equal(dragon.maxhp, 440);
  assert.equal(dragon.hp, 440);
}

{
  const S = fight(), dragon = E.act(S, 0), foe = E.act(S, 1);
  dragon.maxhp = 600;
  dragon.hp = 550;
  foe.hp = foe.maxhp = 1000;
  cast(S, '亘古镇压');
  assert.equal(foe.tm.typhonPress, 4);
  assert.equal(E.applyDamage(S, [], 0, 200, 1, {}), 200);
  assert.equal(dragon.hp, 350);
  assert.equal(E.applyDamage(S, [], 0, 201, 1, {}), 200);
  assert.equal(dragon.hp, 250);
  E.doSwitch(S, [], 0, 1, false);
  const ally = E.act(S, 0);
  ally.hp = ally.maxhp = 700;
  assert.equal(E.applyDamage(S, [], 0, 260, 1, {}), 200);
  assert.equal(ally.hp, 500);
  assert.equal(dragon.hp, 350);
  E.doSwitch(S, [], 1, 1, false);
  E.doSwitch(S, [], 1, 0, false);
  assert.equal(foe.tm.typhonPress, undefined);
  assert.equal(E.applyDamage(S, [], 0, 220, 1, {}), 220);
}

{
  const S = fight(), dragon = E.act(S, 0), foe = E.act(S, 1);
  S.turnActed[1] = true;
  foe.hp = foe.maxhp = 1000;
  cast(S, '亘古镇压');
  assert.equal(E.applyDamage(S, [], 0, 250, 1, {}), 250);
  for (let remaining = 4; remaining > 0; remaining--) {
    next(S);
    assert.equal(foe.tm.typhonPress, remaining);
    dragon.hp = dragon.maxhp = 700;
    foe.hp = 1000;
    assert.equal(E.applyDamage(S, [], 0, 250, 1, {}), 200);
  }
  next(S);
  assert.equal(foe.tm.typhonPress, undefined);
}

{
  const S = fight(), dragon = E.act(S, 0), foe = E.act(S, 1);
  foe.maxhp = 400;
  foe.hp = 100;
  assert.equal(E.movePower(dragon, foe, E.M['魔龙尽灭啸']), 90);
  foe.hp = 99;
  assert.equal(E.movePower(dragon, foe, E.M['魔龙尽灭啸']), 270);
  foe.hp = 1;
  cast(S, '斩冥魔龙剑');
  assert(dragon.hqGot.includes('魔龙尽灭啸'));
}

console.log('PASS Typhoeus moves, turn counters, guaranteed hits, health scaling, switching and save compatibility');
