'use strict';

const assert = require('node:assert/strict');
const { ACC, PVE, SHIPGUESTS } = require('../server/tx').engine();
const hour = 3600000;
const epoch = Date.UTC(2026, 11, 13);
const stops = new Map();

for (let time = epoch; time < epoch + 10 * 24 * hour; time += 17 * 60000) {
  const visits = SHIPGUESTS.all(time);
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
console.log('PASS ship guests occupy one scene at a time for 1–3 hours, including server-side room challenges');
