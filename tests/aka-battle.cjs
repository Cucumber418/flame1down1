'use strict';

const assert = require('node:assert/strict');
const E = require('../server/tx').engine();
const copy = value => JSON.parse(JSON.stringify(value));
const env = { now:Date.UTC(2026, 11, 23, 15, 59), rand:() => .5 };
const profile = E.ACC.newProfile('阿卡测试', 'f', env.now);
const claim = () => E.TX.run(profile, 'akaChamber', { a:'claim' }, env);
const refit = (u, sid) => E.TX.run(profile, 'akaChamber', { a:'refit', u, sid }, env);
const baseMoves = ['撞击', '盾墙', '铁拳', '加速', '狂乱斩击', '慈悲气波'];
assert.deepEqual(copy(E.SPMAP.aka.moves), baseMoves);
assert.equal(claim().ok, false);
profile.introDone = true;
profile.story.board = { done:true };
const units = [claim(), claim(), claim()];
assert(units.every(x => x.ok));
assert.equal(claim().ok, false);
for (const [index, [sid, mat, first, last]] of [
  ['akaWood', 'floraJade', '102', '104'], ['akaWater', 'kbDrop', '105', '107'], ['akaFire', 'ppAsh', '108', '110']
].entries()) {
  const u = units[index].u, m = E.ACC.mon(profile, u), s = E.SPMAP[sid];
  assert.deepEqual(copy(s.moves.slice(0, 6)), baseMoves);
  assert.equal(s.moves.length, 11);
  assert.deepEqual([s.evo[0].no, s.evo[2].no], [first, last]);
  assert(s.moves.every(move => E.M[move]));
  assert.equal(refit(u, sid).ok, false);
  const iv = copy(m.iv), nat = m.nat;
  E.ACC.gainExp(profile, m, E.ACC.expAt(30), false);
  profile.items[mat] = 499;
  assert.equal(refit(u, sid).ok, false);
  assert.equal(profile.items[mat], 499);
  profile.items[mat] = 500;
  profile.nursery = { keeper:u, slots:[] };
  assert.equal(refit(u, sid).ok, false);
  delete profile.nursery;
  assert.equal(refit(u, sid).ok, true);
  assert.equal(refit(u, sid).ok, false);
  assert.deepEqual([m.sid, m.lv, m.exp, m.nat, profile.items[mat]], [sid, 1, E.ACC.expAt(1), nat, 0]);
  assert.deepEqual(copy(m.iv), iv);
  assert.deepEqual(copy(m.moves), ['撞击']);
  assert(profile.teams[0].includes(u));
}

const fighter = (id, moves = [], extra = {}) => ({ id, lv:60, moves, ...extra });
const active = (S, i = 0) => E.act(S, i);
function battle(own, foes) {
  E.RNG = () => .5;
  const S = E.newBattle(own, foes);
  S.sides.forEach(side => side.team.forEach(m => { m.hp = m.maxhp = 1000; }));
  return S;
}
function cast(S, move, i = 0, rng = .5) {
  E.RNG = () => rng;
  const events = [];
  E.useMove(S, events, i, E.M[move], -1);
  return events;
}
function next(S) { E.endOfTurn(S, []); S.turn++; }
const chips = (S, i = 0) => E.snap(S).sides[i].chips;
const amount = (events, move) => events.find(e => e.t === 'hit' && e.impact?.move === move).amount;

{
  const S = battle([fighter('aka')], [fighter('tagore'), fighter('tagore')]);
  const hit = () => amount(cast(S, '铁拳'), '铁拳');
  const original = hit();
  cast(S, '加速', 1);
  assert(chips(S).some(c => c.t === '探索 0/3'));
  cast(S, '铁拳', 1); cast(S, '飞沙', 1);
  assert(chips(S).some(c => c.t === '探索 2/3'));
  assert.equal(hit(), original);
  cast(S, '铁拳', 1);
  assert(chips(S).some(c => c.t === '探索 3/3'));
  assert(hit() > original * 1.22);
  S.sides[1].active = 1;
  assert.equal(hit(), original);
  S.sides[1].active = 0;
  assert(hit() > original * 1.22);
}
{
  const S = battle(['aka', 'akaWood', 'akaWater', 'akaFire'].map(id => fighter(id)), [fighter('tagore')]);
  const wood = S.sides[0].team[1], foe = active(S, 1);
  wood.hp -= 50;
  for (const trait of ['木棉', '水涌', '火灼']) assert.equal(chips(S).filter(x => x.t === trait).length, 1);
  E.addStatus(S, [], 1, '寄生', 3, 0);
  assert.deepEqual([foe.st['寄生'], foe.hp, wood.hp], [4, 980, 970]);
  E.addStatus(S, [], 1, '溺水', 2, 0);
  assert.equal(foe.st['溺水'], 3);
  assert.equal(Object.values(foe.stages).filter(v => v === -1).length, 1);
  E.addStatus(S, [], 1, '烧伤', 2, 0);
  assert.deepEqual([foe.st['烧伤'], foe.hp], [3, 930]);
  S.sides[0].team[3].hp = 0;
  assert(!chips(S).some(c => c.t === '火灼'));
  E.addStatus(S, [], 1, '烧伤', 4, 0);
  assert.deepEqual([foe.st['烧伤'], foe.hp], [4, 930]);
}
{
  const S = battle([fighter('akaFire', [], { helper:true })], [fighter('tagore')]);
  E.addStatus(S, [], 1, '烧伤', 2, 0);
  assert.deepEqual([active(S,1).st['烧伤'], active(S,1).hp], [2, 1000]);
  assert(!chips(S).some(c => c.t === '火灼'));
}
{
  const S = battle([fighter('akaWood')], [fighter('tagore')]), me = active(S), foe = active(S, 1);
  me.hp = 600; foe.st['寄生'] = 3;
  const damage = amount(cast(S, '重吸收'), '重吸收');
  assert.deepEqual([foe.hp, me.hp, foe.st['寄生']], [1000 - damage - 100, 700, 3]);
  next(S);
  assert.deepEqual([foe.hp, me.hp, foe.st['寄生']], [1000 - damage - 200, 800, 2]);
}
{
  const S = battle([fighter('akaWater')], [fighter('tagore')]), foe = active(S, 1);
  foe.tm.green = 3; foe.perm.stoneMark = true;
  cast(S, '液冷喷淋');
  assert.equal(foe.tm.green, 3);
  foe.st['溺水'] = 2;
  cast(S, '液冷喷淋');
  assert.deepEqual([foe.tm.green, foe.st['溺水'], foe.perm.stoneMark], [undefined, 2, true]);
}
{
  const S = battle([fighter('akaFire')], [fighter('tagore')]), foe = active(S, 1);
  foe.st['烧伤'] = 5;
  const crit = () => cast(S, '升温灼烧').find(e => e.impact?.move === '升温灼烧').crit;
  assert.equal(crit(), false);
  next(S);
  assert.equal(crit(), true);
  assert.equal(cast(S, '铁拳').find(e => e.impact?.move === '铁拳').crit, true);
  next(S); next(S);
  assert.equal(foe.tm.akaOverheat, undefined);
}
{
  const S = battle([fighter('akaWood')], [fighter('tagore')]);
  cast(S, '钢铁之轮');
  for (let n = 1; n <= 4; n++) {
    next(S);
    assert.deepEqual([active(S).fx.shield, active(S, 1).hp], [40 * Math.min(n, 3), 1000 - 50 * Math.min(n, 3)]);
  }
}
{
  const S = battle([fighter('akaWood', [], { u:1 })], [fighter('tagore')]);
  for (let i = 0; i < 6; i++) cast(S, '大吉大利');
  assert.equal(S.sides[0].akaFortune, 5);
  const a = {};
  assert.deepEqual(copy(E.ACC.akaFortune(a, 3, env.now, () => .1)), { energy:2664, exp:0, n:3 });
  assert.deepEqual(copy(E.ACC.akaFortune(a, 4, env.now, () => .9, true)), { energy:0, exp:17776, n:2 });
  assert.equal(E.ACC.akaFortune(a, 1, env.now, () => .1), null);
  const paid = E.TX.run(a, 'akaFortuneCollect', {}, { ...env, fetch:() => ({ ...a.akaFortunePending, day:a.akaFortuneDay }) });
  assert.deepEqual([a.exp, a.energy, a.akaFortunePending, paid.exp], [17776, 2664, undefined, 17776]);
  assert.equal(E.ACC.akaFortune(a, 1, env.now + 60000, () => .1).n, 1);
}
console.log('PASS Aka refits, battle-team passives, skill timers and shared Beijing-day payout limit');
