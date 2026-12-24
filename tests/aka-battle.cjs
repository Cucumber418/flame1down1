'use strict';

const assert = require('node:assert/strict');
const E = require('../server/tx').engine();
const copy = value => JSON.parse(JSON.stringify(value));
const env = { now:Date.UTC(2026, 11, 23, 15, 59), rand:() => .5 };
const profile = E.ACC.newProfile('阿卡测试', 'f', env.now);
const claim = () => E.TX.run(profile, 'portCumberGift', {}, env);
const refit = (u, sid) => E.TX.run(profile, 'akaChamber', { a:'refit', u, sid }, env);
const baseMoves = ['撞击', '盾墙', '铁拳', '加速', '狂乱斩击', '慈悲气波'];
assert.deepEqual(copy(E.SPMAP.aka.moves), baseMoves);
assert.equal(claim().ok, false);
profile.introDone = true;
profile.story.board = { done:true };
const first = claim();
assert(first.ok);
assert.equal(profile.mons[0].lv, 10);
assert.equal(profile.akaReceived, 1);
assert.equal(profile.portCumberGift, true);
assert.equal(claim().ok, false);
const units = [first, E.ACC.giveMon(profile, 'aka', 8, env).m, E.ACC.giveMon(profile, 'aka', 12, env).m];
for (const [index, [sid, mat, first, last]] of [
  ['akaWood', 'floraJade', '102', '103'], ['akaWater', 'kbDrop', '104', '105'], ['akaFire', 'ppAsh', '106', '107']
].entries()) {
  const u = units[index].u, m = E.ACC.mon(profile, u), s = E.SPMAP[sid];
  assert.deepEqual(copy(s.moves.slice(0, 6)), baseMoves);
  assert.equal(s.moves.length, 11);
  assert.deepEqual(copy(s.evo.map(form => form.no)), [first, last]);
  assert.equal(E.ACC.stageOf(s, 49), 0);
  assert.equal(E.ACC.stageOf(s, 50), 1);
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
{
  const old = { mons:[{ sid:'akaWood', lv:65, exp:1234, fs:1, fu:[0, 1] }, { sid:'akaFire', lv:34 }],
    forms:{ akaWood:[1,1,1], akaWater:[0,1,0], akaFire:[1,1,0] }, seen:{ akaWood:2, akaFire:1 }, avatarF:{ sid:'akaWood', st:2, c:[.2,.3,.4] } };
  assert(E.ACC.migrateAkaForms(old));
  assert.deepEqual(copy(old.forms), { akaWood:[1,1], akaWater:[1,0], akaFire:[1,0] });
  assert.deepEqual(copy(old.seen), { akaWood:1, akaFire:0 });
  assert.deepEqual(old.avatarF, { sid:'akaWood', st:1, c:[.2,.3,.4] });
  assert.deepEqual(copy(old.mons[0]), { sid:'akaWood', lv:65, exp:1234, fs:0, fu:[0] });
  assert.equal(E.ACC.migrateAkaForms(old), false);
  assert.equal(E.ACC.form(old.mons[0]).name, '木阿卡');
  assert.equal(E.ACC.form(old.mons[1]).name, '火阿卡');
}
{
  const acct = E.ACC.newProfile('舰内遇敌测试', 'f', env.now);
  acct.introDone = true; acct.story.board = { done:true };
  assert.equal(E.PVE.shipAkaAt(acct, 'ship:鄂州', env.now), null);
  assert.equal(E.TX.run(acct, 'akaChamber', { a:'claim' }, env).ok, false);
  assert.equal(E.TX.run(acct, 'portCumberGift', {}, env).ok, true);
  const times = Array.from({ length:250 }, (_, i) => env.now + i * 300000);
  const route = E.SHIP_ROUTE.map(name => 'ship:' + name).concat('room:forge', 'room:nursery');
  for (const scene of route) {
    const levels = new Set(times.map(t => E.PVE.shipAkaAt(acct, scene, t)?.lv).filter(Boolean));
    assert(levels.size > 1 && [...levels].every(lv => lv >= 8 && lv <= 12), scene);
  }
  assert(times.every(t => E.PVE.shipAkaAt(acct, 'earth:rome_colosseum', t) == null));
  const keys = ['ship:鄂州','ship:黄冈'];
  const now = Array.from({ length:3000 }, (_, i) => env.now + i * 300000)
    .find(t => keys.every(k => E.PVE.shipAkaAt(acct, k, t)));
  assert(Number.isFinite(now));
  const spot = E.PVE.shipAkaAt(acct, keys[0], now);
  const args = { shipAka:keys[0], shipAkaTime:spot.time };
  assert(E.PVE.MODES.wild.start(acct, { ...args, shipAkaTime:spot.time - 1 }, { ...env, now }).err);
  const wild = E.PVE.MODES.wild.start(acct, args, { ...env, now });
  assert.equal(wild.a[0].id, 'aka');
  assert.equal(wild.a[0].lv, spot.lv);
  assert(!wild.S.wild.noCatch);
  assert(E.PVE.MODES.wild.start(acct, args, { ...env, now }).err);
  assert(E.PVE.shipAkaAt(acct, keys[1], now));
  const reward = E.PVE.MODES.wild.end(acct, wild.ctx, { res:'caught', seen:[true], downs:[] }, { ...env, now });
  const caught = E.ACC.mon(acct, reward.caught.u);
  assert.deepEqual([caught.sid,caught.lv], ['aka',spot.lv]);
}
{
  const acct = E.ACC.newProfile('港口切磋测试', 'm', env.now), route = E.PVE.MODES.portCumber;
  acct.introDone = true; acct.story.board = { done:true }; acct.akaReceived = 1;
  E.ACC.giveMon(acct, 'aka', 1, env);
  assert(route.start(acct, {}, env).err);
  assert.equal(E.TX.run(acct, 'portCumberIntro', {}, env).ok, false);
  assert.equal(E.TX.run(acct, 'portCumberGift', {}, env).ok, true);
  assert.deepEqual(copy(acct.mons.map(m => m.lv)), [1, 10]);
  assert(route.start(acct, {}, env).err);
  assert.equal(E.TX.run(acct, 'portCumberIntro', {}, env).ok, true);
  const battle = route.start(acct, {}, env);
  assert.equal(battle.opt.foe, 'Cumber');
  assert.equal(battle.a.length, 2);
  assert.deepEqual(copy(battle.a.map(m => m.id)), ['gorgon', 'siren']);
  assert.equal(route.end(acct, null, { res:'lose' }, env).exp, undefined);
  assert.equal(route.end(acct, null, { res:'win', quit:true }, env).exp, undefined);
  assert(!route.start(acct, {}, env).err);
  assert.equal(route.end(acct, null, { res:'win' }, env).exp, 30000);
  assert.equal(route.end(acct, null, { res:'win' }, env).exp, undefined);
  assert.equal(acct.exp, 30000);
  assert(route.start(acct, {}, env).err);
  const tomorrow = { ...env, now:env.now + 60000 };
  assert(!route.start(acct, {}, tomorrow).err);
  assert.equal(route.end(acct, null, { res:'win' }, tomorrow).exp, 30000);
  assert.equal(acct.exp, 60000);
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
