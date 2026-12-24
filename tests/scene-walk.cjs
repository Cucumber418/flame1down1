'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-walk-'));
process.env.DATA_DIR = dir;
const A = require('../server/accounts');
const E = require('../server/tx').engine();
const S = require('../server/social');
const server = http.createServer((req, res) => {
  if (!A.handle(req, res)) { res.statusCode = 404; res.end(); }
});
const sockets = new Set();
const start = 'ship:鄂州', other = 'ship:武汉';

function socket(token) {
  const events = [], ws = { readyState: 1, send: value => events.push(JSON.parse(value)) };
  sockets.add(ws); S.onOpen(ws);
  if (token) S.onMessage(ws, { type: 'auth', token, pv: 2 });
  return { events, ws };
}
function disconnect(client) { sockets.delete(client.ws); S.onClose(client.ws); }
function move(client, scene, x, y) { S.onMessage(client.ws, { type: 'map-move', scene, x, y }); }
function enter(client, scene) { S.onMessage(client.ws, { type: 'map-scene', scene }); }
function roster(client, scene) { return client.events.filter(e => e.type === 'scene-crew' && e.scene === scene).at(-1).players; }
function moves(client) { return client.events.filter(e => e.type === 'scene-move'); }

function checkVisitors() {
  let roll = .6;
  const visitors = require('../server/scene-visitors').create(E, 0, () => roll);
  const initial = visitors.roster();
  assert.equal(initial.length, 100);
  assert.equal(new Set(initial.map(p => p.user)).size, 100);
  assert.equal(new Set(initial.map(p => p.name)).size, 100);
  assert.equal(visitors.scene('ship:鄂州').length, 5);
  assert.deepEqual(visitors.scene('home:alicetrail'), []);
  const walker = visitors.scene(start)[0], from = walker.pos;
  const first = visitors.tick(30_000);
  assert(first.moves.some(m => m.user === walker.user && m.scene === start));
  assert.notDeepEqual(walker.pos, from);
  assert(first.moves.every(({pos}) => pos.x >= 0 && pos.x <= 1 && pos.y >= 0 && pos.y <= 1));
  roll = .1;
  assert.equal(visitors.tick(60_000).moves.length, 0);
  assert(visitors.card(walker.user).activity.endsWith('歇脚'));
  assert(visitors.tick(240_000).changed.has(start));
  for (let time = 360_000; time <= 900_000; time += 120_000) {
    assert(visitors.tick(time).changed.size > 0);
    const count = visitors.scene(start).length;
    assert(count >= 2 && count <= 5);
  }
  assert.deepEqual(visitors.roster().map(p => p.user), initial.map(p => p.user));
  assert(visitors.roster().some((p, i) => p.activity !== initial[i].activity));
}

(async function () {
  checkVisitors();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function register(user) {
    const acc = { v: 1, name: user, introDone: true, next: 1, mons: [], teams: [[]], active: 0, items: {} };
    E.ACC.newMon(acc, 'leaf', 10, { now: Date.now(), rand: () => .5 });
    const res = await fetch(base + '/api/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user, pass: 'scene-walk-test-password', data: { 'hs-account-v1': JSON.stringify(acc) } })
    });
    const data = await res.json();
    assert(data.token);
    return data.token;
  }
  const aliceToken = await register('alicetrail');
  const alice = socket(aliceToken), bob = socket(await register('bobtrail'));
  const third = socket(await register('thirdtrail')), anonymous = socket();
  enter(third, other);
  const visiting = roster(bob, start).filter(p => p.visitor);
  assert(visiting.length >= 2);
  assert.deepEqual(roster(alice, start).filter(p => p.visitor), visiting);
  assert(!roster(third, other).some(p => visiting.some(v => p.user === v.user)));
  const headers = { Authorization:'Bearer ' + aliceToken };
  const people = await (await fetch(base + '/api/players', { headers })).json();
  assert.equal(people.visitors.length, 100);
  assert.equal(people.players.length, 3);
  const profile = await (await fetch(base + '/api/card?user=' + visiting[0].user, { headers })).json();
  assert.equal(profile.name, visiting[0].name);
  assert.deepEqual(profile.outfit, visiting[0].outfit);
  assert.notDeepEqual(roster(bob, start)[0].pos, roster(bob, start)[1].pos);
  move(anonymous, start, .2, .3);
  move(alice, other, .2, .3);
  move(alice, start, NaN, .3);
  move(alice, start, .2, 1.1);
  assert.equal(moves(bob).length, 0);

  move(alice, start, .25, .63);
  assert.deepEqual(moves(bob).at(-1), { type: 'scene-move', scene: start, user: 'alicetrail', pos: { x: .25, y: .63 } });
  assert.equal(moves(third).length, 0);
  alice.ws.sceneMoveAt = Date.now();
  move(alice, start, .5, .5);
  assert.equal(moves(bob).length, 1);
  alice.ws.sceneAt = 0;
  enter(alice, start);
  assert.deepEqual(roster(alice, start).find(p => p.user === 'alicetrail').pos, { x: .25, y: .63 });

  const secondTab = socket(aliceToken);
  move(secondTab, start, .5, .5);
  assert.equal(moves(bob).length, 1);
  disconnect(alice);
  assert.deepEqual(roster(secondTab, start).find(p => p.user === 'alicetrail').pos, { x: .25, y: .63 });
  move(secondTab, start, .4, .7);
  assert.equal(moves(bob).length, 2);
  enter(secondTab, other);
  assert(!roster(bob, start).some(p => p.user === 'alicetrail'));
  secondTab.ws.sceneMoveAt = 0;
  move(secondTab, start, .1, .2);
  assert.equal(moves(bob).length, 2);
  move(secondTab, other, .5, .2);
  assert.deepEqual(moves(third).at(-1).pos, { x: .5, y: .2 });

  enter(secondTab, 'tower:12');
  enter(bob, 'tower:12');
  enter(third, 'tower:13');
  assert(roster(secondTab, 'tower:12').some(p => p.user === 'bobtrail'));
  assert(!roster(third, 'tower:13').some(p => p.user === 'bobtrail'));
  enter(third, 'tower:61');
  assert.equal(third.ws.sceneKey, 'tower:13');
  console.log('PASS scene-only movement, position retention, account socket ownership, visitor walking, travel, tower floor rosters and cards');
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => {
  sockets.forEach(ws => S.onClose(ws));
  server.close(); server.closeAllConnections();
  fs.rmSync(dir, { recursive: true, force: true });
});
