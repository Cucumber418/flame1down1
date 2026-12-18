'use strict';
const assert = require('node:assert/strict');
const E = require('../server/tx').engine();
const { ACC, GROW, LIFE, TX } = E;
const start = Date.UTC(2026, 11, 8);
const hour = 3600000;
const tick = (offset = 0) => ({ now:start + offset, rand:()=>0.5 });
const tx = (a, op, args, offset) => TX.run(a, op, args, tick(offset));
function account(...species) {
  const a = { story:{ plant:{ done:true }, tea:{ done:true } }, items:{}, energy:1500,
    next:1, mons:[], teams:[[]], active:0 };
  species.forEach(sid => ACC.newMon(a, sid, 50, tick()));
  return a;
}

let varied = false;
for (const s of E.SP.concat(E.EXTRA_SP)) {
  const variations = new Set();
  for (const e of s.evo) {
    for (let u = 1; u <= 50; u++) {
      const L = LIFE.skills({ sid:s.id, lv:e.lv, u });
      assert(Object.keys(L).length >= 1 && Object.keys(L).length <= 3, s.id);
      assert((L.watch || 0) + (L.nurse || 0) <= 5, s.id);
      if (s.types.includes('草')) assert(L.sow, s.id);
      if (s.types.includes('水')) assert(L.water, s.id);
      if (s.types.includes('火')) assert(L.smelt, s.id);
      assert((L.smelt || 0) <= 5 && (L.luck || 0) <= 3, s.id);
      if (e === s.evo.at(-1)) variations.add(JSON.stringify(L));
    }
  }
  varied ||= variations.size > 1;
}
assert(varied);
assert(LIFE.skills({ sid:'glen', lv:50 }).sow);
assert(LIFE.skills({ sid:'cooper', lv:50 }).water);
assert(!LIFE.skills({ sid:'cooper', lv:1 }).water);
assert.equal(LIFE.level({ sid:'hephaestus', lv:50 }, 'smelt'), 5);
assert.equal(LIFE.level({ sid:'fate', lv:50 }, 'luck'), 3);
assert.deepEqual([1, 25, 50].map(lv => GROW.staffEnergyMax({ sid:'squid', lv })), [40, 70, 100]);
assert.deepEqual([1, 50].map(lv => GROW.staffEnergyMax({ sid:'glen', lv })), [40, 100]);
assert.equal(GROW.staffEnergyMax({ sid:'tagore', lv:50 }), 100);
assert.equal(GROW.staffEnergyMax({ sid:'squid', lv:50, fs:0 }), 40);

const a = account('leaf', 'tagore', 'faraday', 'siren');
assert(tx(a, 'home', { a:'in', u:1 }).ok);
assert(tx(a, 'home', { a:'in', u:2 }, hour).ok);
const watch = LIFE.level(a.mons[1], 'watch');
assert.equal(GROW.homeWatch(a), watch);
assert(tx(a, 'home', { a:'out', u:2 }, 2 * hour).ok);
assert.equal(GROW.homeWatch(a), 0);
const gain = tx(a, 'home', { a:'reapAll' }, 3 * hour);
assert.equal(gain.list[0].g.amt, Math.floor((30 + 50 * 6) * (3 + watch / 10)));

a.items.e_glen = 2;
assert(!tx(a, 'hatch', { a:'put', i:0, k:'e_glen' }).ok);
assert(tx(a, 'hatch', { a:'keeper', from:null, u:4 }).ok);
assert(tx(a, 'hatch', { a:'put', i:0, k:'e_glen' }).ok);
assert(tx(a, 'hatch', { a:'put', i:1, k:'e_glen' }, hour).ok);
const rank = LIFE.level(a.mons[3], 'nurse');
assert(rank);
assert.equal(GROW.staffEnergy(a, 4, start + 3 * hour), 60);
assert.equal(GROW.hatchWork(a, a.nursery.slots[0], start + 3 * hour), 3 * hour * (10 + rank) / 10);
assert(!tx(a, 'home', { a:'in', u:4 }, 3 * hour).ok);
assert(!tx(a, 'farm', { a:'helper', job:'water', u:4, from:null }, 3 * hour).ok);
assert(!tx(a, 'hatch', { a:'keeper', from:4, u:null }, 3 * hour).ok);
const firstDone = GROW.hatchLeft(a, a.nursery.slots[0], start);
assert(!tx(a, 'hatch', { a:'hatch', i:0 }, firstDone - 1).ok);
assert(tx(a, 'hatch', { a:'hatch', i:0 }, firstDone).ok);
const lastDone = firstDone + hour;
assert(!tx(a, 'hatch', { a:'keeper', from:4, u:null }, lastDone - 1).ok);
assert(tx(a, 'hatch', { a:'keeper', from:4, u:null }, lastDone).ok);
assert.equal(GROW.staffEnergy(a, 4, start + lastDone + hour), 70);

const garden = account('leaf','squid','glen','cooper');
garden.items.s_herb = 2;
const hire = (job, u, from, extra, offset) => tx(garden, 'farm', { a:'helper', job, u, from, ...extra }, offset);
assert(hire('sow', 1, null, { seed:'s_herb' }).ok);
assert.equal(garden.farm.plots.filter(Boolean).length, 2);
assert.equal(garden.items.s_herb, 0);
assert.equal(GROW.farmEnergy(garden.farm, garden.mons[0], start), 98);
assert(hire('sow', 1, 1, { seed:'s_herb', buy:true }).ok);
assert.equal(garden.energy, 1500);
assert.equal(garden.farm.plots.filter(Boolean).length, 2);
assert(tx(garden, 'seedShop', { k:'s_herb', n:2 }).ok);
assert.equal(garden.energy, 1300);
assert.equal(garden.farm.plots.filter(Boolean).length, 4);
assert(hire('fertilize', 3, null).ok);
assert(!hire('sow', 3, 1, { seed:'s_herb' }).ok);
assert(tx(garden, 'seedShop', { k:'fertilizer' }).ok);
assert.equal(garden.items.fertilizer, 6);
assert(garden.farm.plots.every(p => p.fertilized));
assert.equal(GROW.farmEnergy(garden.farm, garden.mons[2], start), 96);
assert(hire('water', 4, null).ok);
const view = GROW.farmView(garden, start + 30 * 60000);
assert(view.plots.every(p => p.waters === 1));
assert.equal(GROW.farmEnergy(view, garden.mons[3], start + hour / 2), 96);
assert(hire('sow', 1, 1, { seed:'s_rice', buy:true }, hour).ok);
assert.equal(garden.farm.assist.sow.buy, undefined);
assert(hire('water', null, 4, {}, hour).ok);
assert.equal(GROW.farmEnergy(garden.farm, garden.mons[3], start + 2 * hour), 100);
// A fire/nursery/garden worker carries the same energy between assignments.
const worker = account('turkey');
const turkey = worker.mons[0];
worker.items.e_glen = 3;
worker.items.c_herb = 3;
const recovery = hour / 10;
worker.farm = { plots:[], assist:{ garden:true, u:null, at:start, charge:{ [turkey.u]:{ ms:40 * recovery, restAt:start } } } };
assert(tx(worker, 'hatch', { a:'keeper', u:turkey.u, from:null }).ok);
for (let i = 0; i < 2; i++) assert(tx(worker, 'hatch', { a:'put', i, k:'e_glen' }).ok);
assert(!tx(worker, 'hatch', { a:'put', i:2, k:'e_glen' }).ok);
assert.equal(worker.items.e_glen, 1);
assert.equal(GROW.staffEnergy(worker, turkey.u, start + 2 * hour), 0);
assert(!tx(worker, 'hatch', { a:'keeper', u:null, from:turkey.u }, hour).ok);
const completed = GROW.hatchLeft(worker, worker.nursery.slots[0], start);
assert(tx(worker, 'hatch', { a:'keeper', u:null, from:turkey.u }, completed).ok);
const freshAt = completed + recovery;
assert(!tx(worker, 'forge', { a:'staff', u:turkey.u, from:null }, freshAt - 1).ok);
assert(tx(worker, 'forge', { a:'staff', u:turkey.u, from:null }, freshAt).ok);
assert(tx(worker, 'forge', { a:'queue', id:'pot100', n:1, after:0 }, freshAt).ok);
assert(tx(worker, 'forge', { a:'queue', id:'pot100', n:1, after:1 }, freshAt).ok);
assert.deepEqual(Array.from(worker.forge.jobs, x => x.speed), [LIFE.level(turkey, 'smelt'), 0]);
assert(!tx(worker, 'forge', { a:'staff', u:null, from:turkey.u }, freshAt + 1).ok);
const allDone = worker.forge.jobs.at(-1).until - start;
assert(tx(worker, 'forge', { a:'staff', u:null, from:turkey.u }, allDone).ok);
assert.equal(GROW.staffEnergy(worker, turkey.u, start + allDone + hour), 10);
assert(tx(worker, 'farm', { a:'helper', job:'fertilize', u:turkey.u, from:null }, allDone + hour).ok);
console.log('PASS life skills, individual ranks, timed supervision, incubation, garden jobs, and shared worker energy');
