'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-play-'));
process.env.DATA_DIR = dir;
const A = require('../server/accounts');
const E = require('../server/tx').engine();
require('../server/pve');
const W = require('../server/scene-visitors').create(E);
const create = require('../server/crew-play').create;
const key = 'hs-account-v1';

(async function () {
  let seed = 239;
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const crew = create(E, W, random);
  crew.start();
  assert.equal(A.allUsers().length, 100);
  assert(A.allUsers().every(u => u.managedCrew && u.save === null));
  await assert.rejects(A.crewRequest({ name:'ordinary', managedCrew:true }, 'GET', '/api/me'));
  const sailor = crew.agents.get('sailor-001');
  await crew.step(sailor);
  const first = A.loadUser(sailor.user);
  assert(first.save.rev >= 1);
  assert.deepEqual(JSON.parse(first.save.data[key]).mons, []);
  assert.match(W.position(sailor.user), /^earth:/);
  let acc;
  for (let i = 0; i < 220; i++) {
    await crew.step(sailor);
    acc = JSON.parse(A.loadUser(sailor.user).save.data[key]);
    if (acc.story.flora1?.done && acc.mons.length > 1) break;
  }
  assert(acc.introDone && acc.story.school.done && acc.story.river.done && acc.story.jiuquan.done && acc.story.board.done);
  assert(acc.story.flora1.done);
  assert(acc.items.cap1 < 10 || acc.mons.length > 1);
  assert(E.STY.STARTERS.includes(acc.starter));
  assert(acc.story.jiuquan.bt);
  assert(A.loadUser(sailor.user).save.rev > first.save.rev);
  const resumed = create(E, W, random);
  resumed.start();
  assert.equal(A.allUsers().length, 100);
  assert.deepEqual(JSON.parse(A.loadUser(sailor.user).save.data[key]), acc);
  console.log('PASS blank crew registration, gameplay and story battle settlement, saved profile and idempotent restart');
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => fs.rmSync(dir, { recursive:true, force:true }));
