'use strict';
const assert = require('node:assert/strict');
const { engine } = require('../server/tx');
const E = engine();
const P = E.PVE;
const hour = 3600000;
const noon = Date.parse('2026-12-20T12:00:00+08:00');
const close = Date.parse('2027-01-16T00:00:00+08:00');
const rand = () => 0.5;

assert.equal(P.rareCelebrationAt(noon - 1), null);
assert.equal(P.rareCelebrationAt(noon - 24 * hour), null);
const first = P.rareCelebrationAt(noon);
assert.deepEqual(P.rareCelebrationAt(noon + hour - 1), first);
assert.equal(P.rareCelebrationAt(noon + 12 * hour), null);
assert(P.rareCelebrationAt(close - 1));
assert.equal(P.rareCelebrationAt(close), null);
assert.equal(P.rareCelebrationAt(close + 12 * hour), null);
const expected = Object.keys(E.SPMAP).filter(sid => sid === 'fata' || E.MON_SOURCES.category(sid) === 'rare').sort();
assert.deepEqual(Array.from(P.rareCelebrationPool()), expected);
const seen = new Set();
let landSlot, waterSlot;
for (let t = noon; t < close; t += hour) {
  const slot = P.rareCelebrationAt(t);
  if (!slot) continue;
  assert.equal(slot.end, t + hour);
  const region = P.regionById(slot.rid);
  assert(!region.record && P.sceneWild(region, slot.si));
  seen.add(slot.sid);
  if (slot.sid === 'fata' && !['kb_sea', 'kb_deep'].includes(slot.rid)) landSlot = slot;
  if (['kb_sea', 'kb_deep'].includes(slot.rid)) waterSlot = slot;
}
assert.deepEqual(Array.from(seen).sort(), expected);
assert(landSlot && waterSlot);

const a = { story: {}, items: {}, mons: [], teams: [[]], active: 0, next: 1 };
const env = { now: landSlot.end - hour, rand };
const args = { rareCelebration: landSlot.h, rid: landSlot.rid, si: landSlot.si, sid: 'leaf', lv: 100 };
assert(P.MODES.wild.start(a, args, env).err, 'locked destination');
for (const key of ['school', 'river', 'jiuquan', 'board', 'flora1']) a.story[key] = { done: true };
const m = E.ACC.newMon(a, 'barlow', 100, env);
a.teams[0].push(m.u);
assert(P.rareCelebrationFoe(a, waterSlot).err.includes('潜水头盔'));
assert(P.MODES.wild.start(a, { ...args, si: args.si + 1 }, env).err);
assert(P.MODES.wild.start(a, args, { ...env, now: landSlot.end }).err);
const start = P.MODES.wild.start(a, args, env);
assert.equal(start.a[0].id, 'fata');
assert.equal(start.a[0].lv, 10);
assert.equal(start.S.wild.escapeTurn, 6);
assert(!start.S.wild.noCatch);
assert.equal(P.rareFleeTurn('fata', () => 0), 5);
assert.equal(P.rareFleeTurn('bali', () => 0.99), 7);
assert.equal(P.rareFleeTurn('barlow', () => { throw Error('ordinary wild consumed a rare roll'); }), 0);

const pass = { kind: 'pass' };
const battle = () => {
  const S = E.newBattle(start.p, start.a);
  S.wild = { ...start.S.wild };
  return S;
};
for (const round of [5, 6, 7]) {
  const S = battle();
  S.wild.escapeTurn = round;
  assert.equal(E.battlePublic(S, { S }, 0).S.wild.escapeTurn, undefined);
  assert.equal(S.wild.escapeTurn, round);
  while (S.turn < round) {
    E.resolveTurn(S, [pass, pass]);
    assert(!S.over);
  }
  const events = E.resolveTurn(S, [pass, pass]);
  assert.equal(S.over, 'wild-fled');
  assert.equal(S.turn, round + 1);
  assert(events.some(e => e.t === 'over' && e.result === 'wild-fled'));
  assert(!E.act(S, 1).fainted);
}
let S = battle();
S.turn = 6;
S.wild.noCatch = false;
E.RNG = () => 0;
E.resolveTurn(S, [{ kind: 'item', key: 'cap3' }, pass]);
assert.equal(S.over, 'caught', 'capture on the last turn takes precedence');
P.rareCelebrationResolve(a, start.ctx.o, 'flee');
assert(!P.rareCelebrationDone(a, landSlot.h));
P.rareCelebrationResolve(a, start.ctx.o, 'wild-fled');
assert(P.rareCelebrationDone(a, landSlot.h));
assert(P.MODES.wild.start(a, args, env).err);
console.log('PASS event roster, Beijing hours, encounter validation, rare escape turns and capture precedence');
