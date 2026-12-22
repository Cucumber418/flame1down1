'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const engine = require('../server/tx').engine();

const script = path.join(__dirname, '../js/ui/battle-sound.js');
vm.runInContext(fs.readFileSync(script, 'utf8'), engine, { filename: script });
const sound = engine.HSBATTLE_SOUND;

function battle() {
  const state = engine.newBattle([{ id: 'glen', lv: 50, moves: ['扔石块'] }], [{ id: 'leaf', lv: 50, moves: ['飞叶刀'] }]);
  engine.act(state, 1).hp = engine.act(state, 1).maxhp = 5000;
  engine.RNG = () => .5;
  return state;
}

function use(state, name) {
  const events = [];
  engine.useMove(state, events, 0, engine.M[name], -1);
  return events;
}

const rocky = use(battle(), '投掷顽石');
assert.equal(sound.supports({ a: 'use', m: '投掷顽石' }), false);
const strikes = rocky.filter(event => event.t === 'hit' && event.amount > 0);
assert.equal(strikes.length, 3);
for (const event of strikes) {
  assert.equal(event.impact.move, '投掷顽石');
  assert.equal(event.impact.type, '地面');
  assert(sound.supports({ a: 'hit', m: event.impact.move, ty: event.impact.type, n: event.amount }));
}

const covered = battle();
engine.act(covered, 1).fx.shield = 9999;
const blocked = use(covered, '扔石块').find(event => event.t === 'hit');
assert.equal(blocked.amount, 0);
assert.equal(blocked.guarded, true);
assert(sound.supports({ a: 'guard', m: blocked.impact.move }));

assert(sound.supports({ a: 'use', m: '孤王之傲' }));
assert.equal(sound.supports({ a: 'use', m: '飞沙' }), false);
const landed = use(battle(), '飞沙').find(event => event.t === 'land');
assert.equal(landed.side, 1);
assert.equal(landed.move, '飞沙');
assert(sound.supports({ a: 'land', m: landed.move, ty: landed.type }));
const evaded = battle();
engine.act(evaded, 0).stages.acc = -6;
const miss = use(evaded, '飞沙');
assert(miss.some(event => event.t === 'miss'));
assert(!miss.some(event => event.t === 'land'));

const bombBattle = battle();
assert(!use(bombBattle, '爆燃炸弹').some(event => event.t === 'hit'));
assert.equal(sound.supports({ a: 'use', m: '爆燃炸弹' }), false);
bombBattle.turn++;
const explosion = [];
engine.bombTick(bombBattle, explosion);
assert(explosion.some(event => event.t === 'use' && event.bomb));
const afterBlast = explosion.find(event => event.t === 'hit' && event.impact && event.impact.bomb);
assert(afterBlast.amount > 0);
assert.equal(sound.supports({ a: 'hit', m: '爆燃炸弹', n: afterBlast.amount, bomb: true }), false);
assert(sound.supports({ a: 'bomb', m: '爆燃炸弹' }));

function plutoBattle(hp) {
  const state = engine.newBattle([{ id: 'pluto', lv: 60, moves: ['黑暗收割', '饮血刀光'] }], [{ id: 'leaf', lv: 60, moves: ['飞叶刀'] }]);
  engine.act(state, 1).hp = hp;
  return state;
}
const harvestState = plutoBattle(1);
const pluto = engine.act(harvestState, 0);
pluto.hp = 1;
const harvest = use(harvestState, '黑暗收割');
const fan = harvest.findIndex(event => event.t === 'hit' && event.impact?.move === '黑暗收割');
const cleave = harvest.findIndex(event => event.t === 'harvest');
const faint = harvest.findIndex(event => event.t === 'faint');
assert(fan >= 0 && fan < cleave && cleave < faint);
assert.equal(harvest[cleave].side, 1);
assert.equal(harvest[cleave].snap.sides[1].fainted, false);
assert.equal(harvest[faint].snap.sides[1].fainted, true);
assert.equal(pluto.hp, 1 + Math.floor(pluto.maxhp / 2));
assert.equal(engine.battleEventView(harvest[cleave], 1).t, 'harvest');

const survive = use(plutoBattle(5000), '黑暗收割');
assert(survive.some(event => event.t === 'hit' && event.impact?.move === '黑暗收割'));
assert(!survive.some(event => event.t === 'harvest'));
const drain = use(plutoBattle(1), '饮血刀光');
assert(drain.some(event => event.t === 'hit' && event.impact?.move === '饮血刀光'));
assert(drain.some(event => event.t === 'faint'));
assert(!drain.some(event => event.t === 'harvest'));

const multiBar = plutoBattle(1);
engine.act(multiBar, 1).boss = { bars: [1, 500], bar: 0 };
assert(!use(multiBar, '黑暗收割').some(event => event.t === 'harvest'));
assert.equal(engine.act(multiBar, 1).fainted, false);

console.log('PASS sound events for impacts and delayed bombs, and Pluto effects for hits, knockouts and boss phases');
