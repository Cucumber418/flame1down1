'use strict';
const assert = require('node:assert/strict'), E = require('../server/tx').engine();
function battle(name) {
  const S = E.newBattle([{ id: 'moon', lv: 100, moves: [name] }], [{ id: 'leaf', lv: 100, moves: ['凝神'] }]);
  for (const sd of S.sides) for (const m of sd.team) { m.hp = m.maxhp = 5000; m.abil = { n: '无', d: '' }; }
  return S;
}
function cast(S, name, roll) { E.RNG = () => roll; E.useMove(S, [], 0, E.M[name], 0); }
const damage = E.calcDamage;
try {
  // Control the incoming damage calculation to exercise the exact real-hit threshold.
  for (const n of [1, 119, 120, 121, 179, 180]) {
    E.calcDamage = () => ({ dmg: n, eff: 1, crit: false });
    const S = battle('月银之刃'); cast(S, '月银之刃', .5);
    assert.equal(5000 - E.act(S, 1).hp, n);
    assert.equal(E.act(S, 0).stages.atk, n < 120 ? 1 : 0, String(n));
  }
} finally { E.calcDamage = damage; }
let S = battle('月神降临'); cast(S, '月神降临', .5);
for (const k of ['atk', 'def', 'spd']) assert.equal(E.act(S, 0).stages[k], 1, k);
const controls = { 凝视: ['石化', 2, 3], 颤栗: ['害怕', 2, 3], 魔眼: ['睡眠', 2, 3], 电磁波: ['麻痹', 2, 3], 霜冻结界: ['冰冻', 1, 3], 催眠孢子: ['睡眠', 1, 3], 麻醉孢子: ['麻痹', 1, 3] };
for (const [name, [state, min, max]] of Object.entries(controls)) {
  const mv = E.M[name]; assert.equal(mv.status.chance, .4); assert.equal(mv.status.min, min); assert.equal(mv.status.max, max);
  for (const roll of [.399999, .4, .499999, .5]) {
    S = battle(name); cast(S, name, roll);
    assert.equal(!!E.act(S, 1).st[state], roll < .4, name + ':' + roll);
  }
  // Existing swamp bonus remains a multiplier of the new base chance.
  for (const roll of [.599999, .600001]) {
    S = battle(name); E.act(S, 0).tm.swamp = 3; cast(S, name, roll);
    assert.equal(!!E.act(S, 1).st[state], roll < .4 * 1.5, 'swamp ' + name + ':' + roll);
  }
}
for (const roll of [.499999, .5, .999999]) {
  S = battle('刺目'); cast(S, '刺目', roll);
  assert.equal(!!E.act(S, 1).st['失明'], roll < .5);
}
for (const [name, chance] of Object.entries({ 龙吟崩山震: .3, 冰冻打击: .25, 急冻打击: .3, 电磁脉冲: .2, 雷击: .9 })) assert.equal(E.M[name].status.chance, chance);
assert.equal(E.M['自爆'].custom, 'selfDestruct'); assert.equal(E.M['寒流'].custom, 'coldMark');
const debuffs = { 枯萎之壤: { atk: -1, spa: -1, spe: -1 }, 逆流: { spe: -2 }, 混沌海流: { spe: -1, def: -1, eva: -1 } };
for (const [name, expected] of Object.entries(debuffs)) {
  S = battle(name); E.act(S, 1).stages.acc = 2; cast(S, name, .5);
  for (const [key, value] of Object.entries(expected)) assert.equal(E.act(S, 1).stages[key], value, name + ':' + key);
  assert.equal(E.act(S, 1).stages.acc, 2, name + ' preserves accuracy');
  S = battle(name); E.act(S, 1).tm.highland = 3; cast(S, name, .5);
  for (const key of Object.keys(expected)) assert.equal(E.act(S, 1).stages[key], 0, name + ' honors Highland protection');
}
S = battle('逆流'); E.act(S, 0).moves[0].pp = 10;
for (let n = 0; n < 4; n++) cast(S, '逆流', .5);
assert.equal(E.act(S, 1).stages.spe, -6); assert.equal(E.act(S, 1).stages.acc, 0);
console.log('PASS Moon Blade 119/120 boundary, Moon Advent, seven direct-control boundaries/durations/swamp bonus, Dazzle 50%, secondary-control unchanged, three real debuffs preserve accuracy/stage cap/Highland protection');
