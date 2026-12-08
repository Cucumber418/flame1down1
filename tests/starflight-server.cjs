'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-starflight-'));
process.env.DATA_DIR = dir;
const A = require('../server/accounts');
const T = require('../server/tx');
const G = require('../js/engine/starflight');
require('../server/starflight');
const announced = [];
require('../server/activity').onPublish(events => announced.push(...events.filter(e => e.kind === 'arcade')));

const server = http.createServer((req, res) => {
  if (!A.handle(req, res)) { res.statusCode = 404; res.end(); }
});
const realNow = Date.now;
let now = realNow();
Date.now = () => now;

function saved(user) {
  return JSON.parse(A.loadUser(user).save.data['hs-account-v1']);
}
function fly(ticket, steer) {
  const s = G.create(ticket.pilot, ticket.seed);
  const y = G.HEIGHT - 49;
  const inputs = [];
  while (s.status === 'flying') {
    let x = G.WIDTH / 2;
    if (steer) {
      const boss = s.enemies.find(e => e.boss);
      const closest = s.enemies.filter(e => e.y > 12).sort((a, b) => Math.abs(a.x - s.ship.x) - Math.abs(b.x - s.ship.x))[0];
      const aim = boss ? boss.x + (boss.x > x ? 5 : -5) : closest ? closest.x : x;
      const shipX = Math.round(s.ship.x);
      const choices = [Math.round(aim), shipX, shipX - 25, shipX + 25];
      x = choices.find(candidate => s.bullets.every(b =>
        Math.abs(b.y - y) > 36 || Math.abs(b.x + b.dx * 5 - candidate) > 20)) ?? shipX;
      x = Math.max(0, Math.min(G.WIDTH, x));
    }
    if (!inputs.length || inputs.at(-1)[1] !== x) inputs.push([s.tick, x, y, 0]);
    G.step(s, x, y, 0);
  }
  return { state:s, args:{ a:'finish', id:ticket.id, frames:s.tick, inputs } };
}

(async () => {
  assert.deepEqual(Object.values(G.PILOTS).map(p => p.hp), [3, 4, 3]);
  const laser = G.create('bttp', 1), regular = G.create('vanber', 1), spread = G.create('threego', 1972);
  for (let i = 0; i < 5; i++) [laser, regular, spread].forEach(s => G.step(s, 210, 490, 0));
  assert(laser.shots.every(s => s.damage > regular.shots[0].damage));
  assert(laser.shots[0].dx > 0 && laser.shots[1].dx < 0);
  assert(regular.shots.every(s => !s.dx));
  assert(spread.shots.some(s => s.dx < 0) && spread.shots.some(s => s.dx > 0));
  const explosives = G.create('threego', 1);
  let firedBomb = false;
  for (let i = 0; i < 150; i++) {
    G.step(explosives, 210, 490, 0);
    firedBomb ||= explosives.shots.some(s => s.bomb);
  }
  assert(firedBomb);
  const clear = fly({ pilot:'threego', seed:21559 }, true);
  assert.equal(clear.state.status, 'clear');
  assert.equal(clear.state.bosses, 3);
  assert(clear.state.kills > 20 && clear.state.grazes > 0);
  assert.equal(G.replay('threego', 21559, clear.args.frames, clear.args.inputs).score, clear.state.score);

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function request(route, token, body, method) {
    const res = await fetch(base + route, {
      method:method || (body ? 'POST' : 'GET'),
      headers:{ 'Content-Type':'application/json', ...(token ? { Authorization:'Bearer ' + token } : {}) },
      body:body ? JSON.stringify(body) : undefined
    });
    return { code:res.status, ...await res.json() };
  }
  async function register(user, board) {
    const a = { v:1, name:user, created:now, introDone:true, next:1, mons:[], teams:[[]], active:0,
      energy:100, exp:200, story:board ? { board:{ done:true } } : {}, starflight:{ best:{ score:9999999, pilot:'threego', at:now } } };
    const auth = await request('/api/register', null, { user, pass:'flight-test-password', data:{ 'hs-account-v1':JSON.stringify(a) } });
    assert(auth.token);
    return { token:auth.token, rank:() => request('/api/starflight/rank', auth.token),
      tx:args => request('/api/tx', auth.token, { op:'starflight', args, rules:T.RULES_VERSION }) };
  }
  assert.equal((await request('/api/starflight/rank')).code, 401);
  const a = await register('captain', true), b = await register('visitor', false), c = await register('pilot', true);
  assert.equal(saved('captain').starflight, undefined);
  assert.equal((await a.rank()).rows.length, 0);
  assert.equal((await b.tx({ a:'start', pilot:'vanber' })).code, 400);
  assert.equal((await a.tx({ a:'start', pilot:'constructor' })).code, 400);

  assert((await a.tx({ a:'start', pilot:'bttp' })).ok);
  const ticket = saved('captain').starflight.ticket;
  const run = fly(ticket, true);
  assert(run.state.score > 0);
  assert.equal((await a.tx(run.args)).code, 400);
  now += run.args.frames * 1000 / G.FPS + 1000;
  assert.equal((await c.tx(run.args)).code, 400);
  assert.equal((await a.tx({ ...run.args, frames:run.args.frames - 1 })).code, 400);
  assert.equal((await a.tx({ ...run.args, inputs:[[0, -1, 300, 0]] })).code, 400);
  const result = G.replay('bttp', ticket.seed, run.args.frames, run.args.inputs);
  assert((await a.tx({ ...run.args, score:1000000 })).ok);
  assert.equal(saved('captain').energy, 100 + result.energy);
  assert.equal(saved('captain').exp, 200 + result.exp);
  assert.equal(saved('captain').starflight.best.score, result.score);
  assert((await a.tx(run.args)).ok);
  assert.equal(saved('captain').exp, 200 + result.exp);
  assert.equal(announced.length, 1);
  assert.equal(announced[0].game, 'starflight');
  assert.equal(announced[0].score, result.score);
  const board = await a.rank();
  assert.equal(board.me.rank, 1);
  assert.equal(board.rows[0].score, result.score);
  assert.equal(board.rows[0].pilot, 'bttp');

  const me = await request('/api/me', a.token);
  const forged = saved('captain');
  forged.starflight.best.score *= 20;
  const uploaded = await request('/api/save', a.token, { rev:me.save.rev, claims:[], data:{
    ...me.save.data, 'hs-account-v1':JSON.stringify(forged)
  } }, 'PUT');
  assert.equal(uploaded.code, 200);
  assert.equal((await a.rank()).me.score, result.score);
  console.log('PASS starflight controls, three-sector clear, validated and idempotent rewards, and protected leaderboards');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
}).finally(() => {
  Date.now = realNow;
  server.close(() => fs.rmSync(dir, { recursive:true, force:true }));
});
