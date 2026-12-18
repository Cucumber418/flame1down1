'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

test('crew play both modes with players and with each other', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-competitive-'));
  process.env.DATA_DIR = root;
  const A = require('../server/accounts');
  const E = require('../server/tx').engine();
  const social = require('../server/social');
  const ladder = require('../server/ladder');
  const server = http.createServer((req, res) => { if (!A.handle(req, res)) { res.statusCode = 404; res.end(); } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const sockets = [], key = 'hs-account-v1';
  const now = Date.now();
  t.mock.timers.enable({ apis:['Date','setTimeout','setInterval'], now });
  t.after(() => {
    sockets.forEach(social.onClose);
    t.mock.timers.reset();
    server.close();
    server.closeAllConnections();
    fs.rmSync(root, { recursive:true, force:true });
  });

  function profile(name, n, level, brawl) {
    const acc = E.ACC.newProfile(name, 'f', now);
    acc.introDone = true;
    acc.starter = 'leaf';
    for (const id of ['school','river','jiuquan','board','xiaogan', ...(brawl ? ['brawl'] : [])]) acc.story[id] = { done:true, rewarded:true };
    const species = ['leaf','squid','kaleo','shroom','wind','mush','gorgon','barlow','inkarm'];
    const mons = species.slice(0, n).map(sid => E.ACC.newMon(acc, sid, level, { now, rand:() => .7 }));
    acc.teams[0] = mons.slice(0, 5).map(m => m.u);
    return acc;
  }
  function seedCrew(user, n, level, brawl) {
    const u = A.createCrewUser(user);
    u.save = { rev:1, savedAt:now, data:{ [key]:JSON.stringify(profile(user, n, level, brawl)) } };
    A.saveUser(u);
  }
  async function human(name) {
    const acc = profile(name, 9, 58, true);
    const resp = await fetch(base + '/api/register', {
      method:'POST', headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({ user:name, pass:'crew-competitive-local', data:{ [key]:JSON.stringify(acc) } })
    });
    const auth = await resp.json();
    assert(auth.token, auth.error);
    const events = [], ws = { readyState:1, send:msg => events.push(JSON.parse(msg)) };
    sockets.push(ws);
    social.onOpen(ws);
    social.onMessage(ws, { type:'auth', token:auth.token, pv:2 });
    return {
      ws, us:acc.teams[0].slice(0,3),
      send:msg => social.onMessage(ws, msg),
      last:(type, fn = () => true) => events.findLast(m => m.type === type && fn(m))
    };
  }
  async function until(check, seconds) {
    for (let i=0; i<seconds; i++) {
      const value = check();
      if (value) return value;
      t.mock.timers.tick(1000);
      await new Promise(setImmediate);
    }
    assert.fail('Condition did not become true in ' + seconds + ' simulated seconds');
  }

  seedCrew('sailor-001', 3, 45, true);
  seedCrew('sailor-002', 3, 45, true);
  seedCrew('sailor-003', 9, 60, false);
  seedCrew('sailor-004', 9, 30, false);
  seedCrew('sailor-005', 9, 30, false);
  const crew = social.startCrew();
  for (const agent of crew.agents.values()) {
    agent.next = now + 3600_000;
    agent.matchAt = now + 3600_000;
  }

  const player = await human('CrewTester');
  player.send({ type:'brawl-start', us:player.us });
  assert.equal(player.last('brawl-wait').n, 0);
  assert.equal(player.last('match'), undefined);
  const brawl = await until(() => player.last('match'), 15);
  assert(brawl.brawl && A.isCrewName(brawl.peer));
  player.send({ type:'mm', id:brawl.id, data:{ k:'act', a:{ kind:'move', i:0 } } });
  await until(() => player.last('mm', m => m.id === brawl.id && m.data.k === 'turn'), 6);
  player.send({ type:'mm', id:brawl.id, data:{ k:'quit' } });
  player.send({ type:'mm-over', id:brawl.id });

  player.send({ type:'ladder-start' });
  assert(player.last('ladder-queue').waiting);
  const first = await until(() => player.last('prep'), 15);
  assert.equal(first.kind, 'ladder');
  for (const phase of ['ct6','ctban','ctset']) {
    const input = await until(() => player.last('prep', m => m.id === first.id && m.phase === phase), 6);
    player.send({ type:'prep', id:input.id, phase, picks:input.allowed.slice(0,input.need[0]) });
  }
  const rated = await until(() => player.last('match', m => m.id === first.id), 6);
  assert(rated.ladder && A.isCrewName(rated.peer));
  player.send({ type:'mm', id:rated.id, data:{ k:'act', a:{ kind:'move', i:0 } } });
  await until(() => player.last('mm', m => m.id === rated.id && m.data.k === 'turn'), 6);
  player.send({ type:'mm', id:rated.id, data:{ k:'quit' } });
  assert.equal(player.last('ladder-result').losses, 1);
  player.send({ type:'mm-over', id:rated.id });

  const second = await human('CrewTesterTwo');
  player.send({ type:'brawl-start', us:player.us });
  second.send({ type:'brawl-start', us:second.us });
  const humanMatch = second.last('match');
  assert(humanMatch.brawl && humanMatch.peer === player.ws.user);
  second.send({ type:'mm', id:humanMatch.id, data:{ k:'quit' } });
  player.send({ type:'mm-over', id:humanMatch.id });
  social.onClose(sockets.pop());

  async function enterOnTheirOwn(a, b) {
    const two = [crew.agents.get(a), crew.agents.get(b)];
    for (const agent of two) {
      assert(!agent.inMatch);
      agent.matchAt = Date.now();
      await crew.step(agent, Date.now());
    }
    assert(two.every(agent => agent.inMatch));
    return two;
  }
  const brawlers = await enterOnTheirOwn('sailor-001', 'sailor-002');
  assert.equal(player.last('brawl-invite', m => A.isCrewName(m.from)).crew, true);
  const countBrawls = ({user}) => JSON.parse(A.loadUser(user).save.data[key]).stats?.brawls || 0;
  const before = brawlers.map(countBrawls);
  await until(() => brawlers.every(agent => !agent.inMatch), 300);
  assert.deepEqual(brawlers.map(countBrawls), before.map(n => n + 1));
  const ratedCrew = await enterOnTheirOwn('sailor-004', 'sailor-005');
  assert.equal(player.last('ladder-invite', m => m.crew).crew, true);
  await until(() => ratedCrew.every(agent => !agent.inMatch), 300);
  const results = ratedCrew.map(({user}) => ladder.view(user));
  assert(results.every(row => row.wins + row.losses + row.draws === 1));
  assert.equal(results[0].wins, results[1].losses);
  const scores = await A.crewRequest(A.loadUser('sailor-004'), 'GET', '/api/ladder');
  const hidden = await A.crewRequest(A.loadUser('sailor-004'), 'GET', '/api/ladder?hideCrew=1');
  assert(scores.data.top.some(entry => entry.crew));
  assert(hidden.data.top.every(entry => !entry.crew));
  assert.deepEqual(hidden.data.top, scores.data.top.filter(entry => !entry.crew));
});
