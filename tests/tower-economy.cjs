'use strict';

const assert = require('node:assert/strict');
const E = require('../server/tx').engine();
const { PVE, ACC, TX, GROW } = E;
const env = { now: Date.parse('2026-12-27T14:00:00+08:00'), rand: () => .5 };
const copy = value => JSON.parse(JSON.stringify(value));
const account = () => ACC.newProfile('塔层测试', 'f', env.now);
const settle = (a, t = env, res = 'win') => {
  const { f } = TX.twRec(a, t.now);
  return PVE.MODES.tower.end(a, { f, F:PVE.twFloor(f), team:[] }, { res, seen:{}, downs:[] }, t);
};

const tower = account();
assert.equal(PVE.TOWER.dayExp, 3_000_000);
for (let f = 1; f <= 60; f++) assert(PVE.twExp(f) > (f === 60 ? 160_000 : 4000 + 200 * f));
for (const expected of [1_000_000, 1_000_000, 1_000_000, 0]) {
  let exp = 0;
  for (let floor = 1; floor <= 60; floor++) {
    assert.equal(TX.twRec(tower, env.now).f, floor);
    exp += settle(tower).ge;
  }
  assert.equal(exp, expected);
  assert.equal(tower.items.deathTok, tower.tower.clears);
}
assert.equal(tower.tower.day.exp, 3_000_000);
assert.equal(tower.tower.day.tok, PVE.TOWER.dayTok);
tower.tower.f = 60;
assert.equal(settle(tower, env, 'lose').death, false);
assert.equal(tower.items.deathTok, 4);
assert.equal(tower.tower.f, tower.tower.cp);
const tomorrow = { ...env, now: env.now + 86_400_000 };
assert.equal(settle(tower, tomorrow).ge, PVE.twExp(1));

const oldEntry = account();
Object.assign(TX.twRec(oldEntry, env.now), { f:60, cp:51, death:3, clears:3 });
oldEntry.tower.day.exp = PVE.TOWER.dayExp - 75;
const browser = copy(oldEntry);
const legacy = PVE.towerEnd(oldEntry, 60, PVE.twFloor(60), 'win', false, [], {}, [], env.now);
assert.equal(legacy.ge, 75);
assert.equal(legacy.death, true);
PVE.towerApply(browser, legacy);
assert.equal(browser.exp, oldEntry.exp);
assert.equal(browser.items.deathTok, 1);

const shop = account();
const index = key => TX.D.TW_SHOP.findIndex(product => product.k === key);
TX.twRec(shop, env.now).tok = 1000;
shop.items.deathTok = 2;
assert(TX.run(shop, 'tower', { i:index('natAny') }, env).ok);
assert.equal(shop.tower.tok, 0);
assert.equal(shop.items.natAny, 1);
const before = copy(shop);
assert(!TX.run(shop, 'tower', { i:index('deathEssence'), n:3 }, env).ok);
assert.deepEqual(copy(shop), before);
assert.equal(TX.run(shop, 'tower', { i:index('deathEssence'), n:2 }, env).count, 1000);
assert.equal(shop.items.deathTok, 0);
assert.equal(shop.items.deathEssence, 1000);

const mon = ACC.newMon(shop, 'pluto', 70, env);
const oldNature = mon.nat;
const options = Array.from(ACC.NAT_KEYS).filter(n => n !== oldNature);
assert(TX.run(shop, 'mitem', { u:mon.u, k:'natAny', nat:options[1] }, { ...env, rand: () => 0 }).ok);
assert.equal(mon.nat, options[0]);
assert.equal(shop.items.natAny, 0);
assert(!GROW.USE_ITEMS.deathTok);
assert.equal(GROW.USE_ITEMS.deathEssence.cost, 200);
assert.equal(GROW.capNext(mon).k, 'deathEssence');
assert(TX.run(shop, 'mitem', { u:mon.u, k:'deathEssence', n:2 }, env).ok);
assert.deepEqual(new Set(mon.hl), new Set(E.SPMAP.pluto.hidden));
assert.equal(shop.items.deathEssence, 600);
assert(TX.run(shop, 'lvcap', { u:mon.u }, env).ok);
assert.equal(mon.lvCap, 75);
assert.equal(shop.items.deathEssence, 100);
assert(!TX.run(shop, 'lvcap', { u:mon.u }, env).ok);
assert.equal(shop.items.deathEssence, 100);
mon.lvCap = 80;
shop.items.deathEssence = 500;
assert(!TX.run(shop, 'lvcap', { u:mon.u }, env).ok);
shop.items.grail = 1;
assert(TX.run(shop, 'lvcap', { u:mon.u }, env).ok);
assert.equal(mon.lvCap, 82);
assert.equal(shop.items.grail, 0);
assert.equal(shop.items.deathEssence, 0);
console.log('PASS tower: 1 million per 60 floors, 3 million daily, midnight reset, repeatable boss tokens, bulk essence exchange and Pluto training');
