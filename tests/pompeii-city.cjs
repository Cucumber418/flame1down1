'use strict';
const assert = require('node:assert/strict');
const E = require('../server/tx').engine();
const now = Date.parse('2026-12-14T14:00:00Z');
const env = { now, rand: () => .5 };
E.RNG = env.rand;
const mode = E.PVE.MODES.story;
const [first, bombs, final] = Array.from(E.STY.FIGHT_OF.pp4);
const copy = value => JSON.parse(JSON.stringify(value));

function account(lv) {
  const a = { name: '饮火城访客', next: 1, mons: [], teams: [[], []], active: 0, story: {}, items: {}, exp: 0, energy: 0 };
  for (const [team, sid, level] of [[0, 'leaf', 10], [0, 'squid', lv], [1, 'inkarm', 100]]) {
    a.teams[team].push(E.ACC.newMon(a, sid, level, env).u);
  }
  return a;
}
const start = (a, key, args) => mode.start(a, { key, site: 'pp4', ...args }, env);
const settle = (a, fight, res, quit = false) => mode.end(a, fight.ctx, { res, quit, seen: [], downs: [] }, env);
const finish = a => E.TX.run(a, 'story', { a: 'done', site: 'pp4' }, env);
const state = f => Object.assign(E.newBattle(f.p, f.a), f.S);

for (const lv of [25, 75, 100]) {
  const a = account(lv);
  assert(start(a, first).err);
  a.story.pp3 = { done: true };
  const f = start(a, first);
  assert.equal(f.a.length, 1);
  assert.equal(f.a[0].lv, lv + 5);
  assert.equal(f.a[0].nick, '查士丁尼');
  assert.equal(f.a[0].img, E.SPRITES.fate);
  assert(f.S.coreRevive && f.S.coreFree);
}

for (const middle of ['win', 'lose', 'draw']) {
  const a = account(75);
  a.story.pp3 = { done: true };
  assert(start(a, bombs).err);
  assert(start(a, final).err);
  assert(!finish(a).ok);
  let s = start(a, first);
  settle(a, s, 'lose');
  assert(start(a, bombs).err);
  settle(a, s, 'win');
  assert.equal(a.story.pp4.at, E.STORY_SCRIPT.pp4.findIndex(step => step.battle === first) + 1);
  s = start(a, bombs);
  assert(s.S.ordered && !s.S.coreRevive);
  assert.deepEqual(Array.from(s.a, m => [m.id, m.lv]), [['fate', 80], ...Array.from({ length: 5 }, () => ['firemouse', 70])]);
  const B = state(s);
  B.sides[1].active = 1;
  for (const i of [2, 3]) B.sides[1].team[1].moves[i].pp = 0;
  const action = E.aiChoose(B);
  assert.equal(action.kind, 'move');
  assert(E.M[B.sides[1].team[1].moves[action.i].n].bomb);
  settle(a, s, 'lose', true);
  assert(start(a, final).err);
  settle(a, s, middle);
  assert.equal(a.story.pp4.fights[bombs], middle);
  assert(!finish(a).ok);
  s = start(a, final);
  assert.equal(s.p[0].id, 'inkarm');
  assert.equal(s.p[0].lv, 100);
  assert.equal(s.ctx.slots[0], null);
  assert(start(a, final, { allyOff: true }).p.every(m => m.id !== 'inkarm'));

  const last = state(s);
  last.sides[1].team[0].hp -= 30;
  last.sides[1].team[0].moves[0].pp--;
  last.sides[1].team[0].st['烧伤'] = 2;
  last.sides[1].team[1].hp = 0;
  last.sides[1].team[1].fainted = true;
  for (const m of last.sides[0].team) { m.hp = 0; m.fainted = true; }
  const enemy = copy(last.sides[1]);
  E.checkOver(last, []);
  assert(last.needCore && !last.over);
  E.coreRevive(last, [], true);
  assert(!last.needCore);
  assert(last.sides[0].team.every(m => m.hp === m.maxhp && !m.fainted));
  assert.deepEqual(copy(last.sides[1]), enemy);
  a.coreFree = E.PVE.dayStr(now);
  assert(!start(a, final).S.coreFree);
  assert(!start(a, first).S.coreFree);
  assert(mode.start(a, { key: final, site: 'pp4' }, { ...env, now: now + 2 * 3600e3 }).S.coreFree);

  settle(a, s, 'lose');
  assert(!finish(a).ok);
  settle(a, s, 'win');
  assert(finish(a).ok && a.story.pp4.done);
  assert(!a.chapters?.ch3);
  assert(!start(a, final).S.coreReplay);
  assert(finish(a).again);
}

console.log('PASS Pompeii sequence, active-team levels, bomb AI, all middle outcomes, optional ally, preserved enemy revival state and shared daily flag');
