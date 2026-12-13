'use strict';

const assert = require('node:assert/strict');
const { ACC, PVE, SHIPGUESTS } = require('../server/tx').engine();
const hour = 3600000;
const epoch = Date.UTC(2026, 11, 13);
const stops = new Map();

for (let time = epoch; time < epoch + 10 * 24 * hour; time += 17 * 60000) {
  const visits = SHIPGUESTS.all(time).filter(v => v.key !== 'yn');
  assert.equal(visits.length, 8);
  assert.equal(new Set(visits.map(v => v.key)).size, visits.length);

  for (const visit of visits) {
    const { key, scene, start, end } = visit;
    assert(time >= start && time < end);
    assert([hour, 2 * hour, 3 * hour].includes(end - start));
    assert.deepEqual(SHIPGUESTS.visit(key, start), visit);
    assert.deepEqual(SHIPGUESTS.visit(key, end - 1), visit);
    assert.equal(SHIPGUESTS.visit(key, start - 1).end, start);
    const next = SHIPGUESTS.visit(key, end);
    assert.equal(next.start, end);
    assert.notEqual(next.scene, scene);
    if (!stops.has(key)) stops.set(key, new Map());
    stops.get(key).set(scene, start);
  }
}

for (const key of ['t', 'h', 'b']) {
  const room = 'room:' + key;
  const time = stops.get(key).get(room);
  const a = { name:'试验船员', next:1, mons:[], teams:[[]], active:0 };
  const mon = ACC.newMon(a, 'barlow', 50, { now:time, rand:()=>.4 });
  a.teams[0].push(mon.u);
  assert(!PVE.MODES.npc.start(a, { k:key }, { now:time }).err, room);
  const away = SHIPGUESTS.visit(key, time).end;
  assert(PVE.MODES.npc.start(a, { k:key }, { now:away }).err, room);
}
assert.equal(SHIPGUESTS.visit('missing', epoch), null);
assert.equal(SHIPGUESTS.visit('constructor', epoch), null);

const dinner = Date.UTC(2026, 11, 13, 12);
const midnight = dinner + 4 * hour;
assert.equal(SHIPGUESTS.visit('yn', dinner - 1), null);
assert.equal(SHIPGUESTS.visit('yn', dinner).scene, '潜江');
assert(SHIPGUESTS.all(midnight - 1).some(v => v.key === 'yn'));
assert.equal(SHIPGUESTS.visit('yn', midnight), null);
const meal = PVE.MODES.yiniao;
const a = { name:'测试', story:{ board:{ done:true } }, energy:900, next:1, mons:[], teams:[[]], active:0 };
assert(meal.start(a, {}, { now:dinner }).err);
a.teams[0].push(ACC.newMon(a, 'barlow', 50, { now:dinner, rand:()=>.4 }).u);
assert(meal.start(a, {}, { now:dinner - 1 }).err);
const first = meal.start(a, {}, { now:dinner });
assert.equal(first.a.length, 3);
assert.equal(first.opt.foe, '一鸟');
assert.equal(meal.end(a, first.ctx, { res:'lose', quit:true }).energy, undefined);
assert(!meal.start(a, {}, { now:dinner }).err);
assert.equal(meal.end(a, first.ctx, { res:'win' }, { now:midnight }).energy, 10000);
assert.equal(a.energy, 10900);
assert.equal(meal.end(a, first.ctx, { res:'win' }).energy, undefined);
assert.equal(a.energy, 10900);
assert(meal.start(a, {}, { now:dinner + hour }).err);
assert(!meal.start(a, {}, { now:dinner + 24 * hour }).err);
console.log('PASS rotating guests, nighttime canteen window, retries after loss, daily victory and single energy payout');
