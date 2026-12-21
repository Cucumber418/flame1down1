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
  const journeyStart = Date.now();
  for (let i = 0; i < 420; i++) {
    await crew.step(sailor, journeyStart + i * 15_000);
    acc = JSON.parse(A.loadUser(sailor.user).save.data[key]);
    if (acc.story.flora4?.done && acc.mons.length > 1) break;
  }
  assert(acc.introDone && acc.story.school.done && acc.story.river.done && acc.story.jiuquan.done && acc.story.board.done);
  assert.equal(acc.story.flora2.spare, E.PVE.SPARE_N);
  assert(acc.story.flora3.done && acc.story.travelcat.done && acc.story.flora4.done);
  assert(acc.mons.some(m => m.sid !== acc.starter));
  assert.equal(new Set([...crew.agents.values()].map(a => a.style)).size, 5);
  const waterRoute = require('../server/crew-goals').newTarget(E, { ...acc, mons:acc.mons.filter(m => !E.SPMAP[m.sid].types.includes('水')) }, sailor, random, Date.now(), ['水']);
  assert(waterRoute && ['kb_surf', 'kb_sea', 'kb_deep'].includes(waterRoute.source.rid));
  assert(E.STY.STARTERS.includes(acc.starter));
  assert(acc.story.jiuquan.bt);
  assert(A.loadUser(sailor.user).save.rev > first.save.rev);
  const resumed = create(E, W, random);
  resumed.start();
  assert.equal(A.allUsers().length, 100);
  assert.deepEqual(JSON.parse(A.loadUser(sailor.user).save.data[key]), acc);

  let roll = .99;
  const curious = create(E, W, () => roll);
  const now = Date.now();
  function seedProfile(user) {
    const a = E.ACC.newProfile(user, 'f', now), u = A.loadUser(user);
    a.introDone = true;
    a.starter = 'leaf';
    for (const site of Object.keys(E.STY.SITES)) if (site !== 'helenaArrival') a.story[site] = { done:true, rewarded:true };
    for (const id of ['leaf', 'squid', 'gorgon', 'shroom', 'wind', 'mush', 'tagore', 'barlow', 'aegis']) {
      E.ACC.newMon(a, id, 100, { now, rand:() => .7 });
    }
    a.teams[0] = a.mons.slice(0, 5).map(mon => mon.u);
    a.card = { show:a.teams[0].slice(), motto:'晚上去海伦娜星。' };
    a.home = { mons:a.mons.slice(0, 3).map((mon, slot) => ({ u:mon.u, slot, t:now - 2 * 3600_000 })) };
    a.checkin = { days:[E.ACC.dayStr(now)] };
    u.save = { rev:1, savedAt:now, data:{ [key]:JSON.stringify(a) } };
    A.saveUser(u);
    return curious.agents.get(user);
  }
  function read(agent) { return JSON.parse(A.loadUser(agent.user).save.data[key]); }
  async function challenge(agent) {
    agent.challengeAt = 0;
    agent.lastLane = null;
    await curious.step(agent, now);
  }
  const explorer = seedProfile('sailor-002');
  curious.start(now);
  explorer.matchAt = explorer.earlyHunt = Infinity;
  const before = read(explorer);
  await curious.step(explorer, now);
  const firstRotation = read(explorer);
  assert.equal(firstRotation.card.show.length, 5);
  assert(firstRotation.card.show.some(u => !before.card.show.includes(u)));
  assert.deepEqual(firstRotation.teams, before.teams);
  explorer.cardAt = 0;
  await curious.step(explorer, now);
  const nextRotation = read(explorer);
  assert(nextRotation.card.show.some(u => !firstRotation.card.show.includes(u)));
  assert.deepEqual(nextRotation.card.helpers, firstRotation.card.helpers);
  assert.equal(nextRotation.card.motto, before.card.motto);

  roll = 0;
  await challenge(explorer);
  assert.equal(explorer.battle.S.sides[1].team[0].id, 'tagore');
  assert.match(explorer.label, /挑战泰戈尔/);
  for (let i = 0; i < 65 && explorer.battle; i++) await curious.step(explorer, now);
  assert(E.PVE.bossWon(read(explorer), 'tiger', 0));

  roll = .99;
  for (let i = 0; i < 14 && !explorer.battle; i++) await challenge(explorer);
  assert(E.CHRISTMAS.knightOpen(read(explorer)));
  assert.match(explorer.label, /讨伐鲁普雷希特骑士/);
  assert.equal(W.position(explorer.user), 'field:hl_wonderland:0');
  for (let i = 0; i < 65 && explorer.battle; i++) await curious.step(explorer, now);
  assert(E.HIGHLAND.ready(read(explorer)));
  for (let i = 0; i < 6 && !explorer.battle; i++) await challenge(explorer);
  assert.equal(explorer.battle.S.worldBoss.id, 'glen');
  assert.equal(W.position(explorer.user), 'field:hl_wonderland:1');

  const homeKeeper = resumed.agents.get('sailor-003');
  seedProfile(homeKeeper.user);
  homeKeeper.challengeAt = homeKeeper.matchAt = homeKeeper.earlyHunt = Infinity;
  const oldHome = read(homeKeeper).home.mons;
  for (let i = 0; i < 90; i++) {
    await resumed.step(homeKeeper, now + i * 15_000);
    if (read(homeKeeper).home.mons.some(m => !oldHome.some(prev => prev.u === m.u))) break;
  }
  const newHome = read(homeKeeper).home.mons;
  assert.equal(newHome.length, 3);
  assert(newHome.some(m => !oldHome.some(prev => prev.u === m.u)));
  assert(newHome.filter(m => oldHome.some(prev => prev.u === m.u && prev.slot === m.slot)).length >= 2);

  const snowPlayer = seedProfile('sailor-004'), snowProfile = read(snowPlayer);
  snowProfile.story.helenaArrival = { done:true };
  snowProfile.christmasStory = { cabinOpen:true, cabinIntro:true, shopOpen:true, shopIntro:true, wonderOpen:true, knightIntro:true };
  E.CHRISTMAS.knightState(snowProfile, () => .5).wins = 1;
  snowProfile.christmasStory.highland = {
    talks:Object.fromEntries(Array.from(E.HIGHLAND.FRIENDS, id => [id, true])), intro:true, total:5000, fateStory:now
  };
  const snowUser = A.loadUser(snowPlayer.user);
  snowUser.save.data[key] = JSON.stringify(snowProfile);
  A.saveUser(snowUser);
  snowPlayer.cardAt = snowPlayer.matchAt = snowPlayer.earlyHunt = Infinity;
  await challenge(snowPlayer);
  assert(snowPlayer.snow);
  for (let i = 0; i < 6 && snowPlayer.snow; i++) await curious.step(snowPlayer, now);
  assert.equal(snowPlayer.snow, false);
  assert.equal(E.HIGHLAND.read(read(snowPlayer)).snowRun.round, 3);
  assert.equal(read(snowPlayer).items.snowCrystal, 1);
  console.log('PASS crew registration, story progression, profile and base rotations, boss and Helena challenges, and idempotent restart');
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => fs.rmSync(dir, { recursive:true, force:true }));
