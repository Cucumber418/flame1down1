'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-forge-'));
process.env.DATA_DIR = dir;
const A = require('../server/accounts'), T = require('../server/tx');
const { ACC, GROW, LIFE, TX } = T.engine();
const server = http.createServer((q, s) => { if (!A.handle(q, s)) { s.statusCode = 404; s.end(); } });
const now = Date.now(), rand = () => 0.1;
const fresh = () => ({ v:1, name:'smelter', introDone:true, next:1, mons:[], teams:[[]], active:0,
  story:{ tea:{ done:true }, plant:{ done:true } }, items:{ c_herb:25, c_flower:15 }, energy:3000, exp:0 });
const run = (a, args, at = now, roll = rand) => TX.run(a, 'forge', args, { now:at, rand:roll });

async function test() {
  const a = fresh();
  const worker = ACC.newMon(a, 'firemouse', 30, { now, rand });
  const speed = LIFE.level(worker, 'smelt'), luck = LIFE.level(worker, 'luck');
  assert(speed && luck);
  assert(run(a, { a:'staff', u:worker.u, from:null }).ok);
  const first = run(a, { a:'queue', id:'pot100', n:2, after:0 }).job;
  const second = run(a, { a:'queue', id:'pp10', n:2, after:1 }).job;
  const third = run(a, { a:'queue', id:'pot200', n:3, after:2 }).job;
  assert.equal(first.until, now + GROW.forgeDuration(30000, speed));
  assert.equal(second.from, first.until);
  assert.equal(third.from, second.until);
  assert.equal(a.items.c_herb, 17);
  assert.equal(a.items.pot100, undefined);
  assert.equal(run(a, { a:'collect', through:3 }, first.until - 1).ok, false);
  assert.equal(run(a, { a:'cancel', seq:1 }).ok, false);
  assert.equal(run(a, { a:'staff', u:null, from:worker.u }, now + 5000).ok, false);
  assert.equal(TX.run(a, 'home', { a:'in', u:worker.u }, { now, rand }).ok, false);
  assert.equal(run(a, { a:'cancel', seq:2 }, now + 5000).ok, true);
  assert.equal(a.items.c_flower, 15);
  assert.equal(third.from, first.until);
  assert.equal(run(a, { a:'staff', u:null, from:worker.u }, first.until).ok, false);
  assert.equal(run(a, { a:'staff', u:null, from:worker.u }, third.until).ok, true);
  assert.equal(first.luck, luck);
  assert.equal(third.luck, luck);
  assert.equal(third.until, first.until + GROW.forgeDuration(75000, speed));
  const saved = JSON.parse(JSON.stringify(a)), gain = run(saved, { a:'collect', through:3 }, third.until, () => luck / 10 - 0.001);
  assert.equal(gain.bonus, 2);
  assert.equal(saved.items.pot100, 4);
  assert.equal(saved.items.pot200, 6);
  assert.equal(run(saved, { a:'collect', through:3 }, third.until).ok, false);
  assert.equal(run(a, { a:'collect', through:1 }, third.until, () => luck / 10).bonus, 0);
  assert.equal(a.items.pot100, 2);
  assert.equal(a.items.pot200, undefined);

  const batch = fresh();
  for (let i = 1; i <= GROW.FORGE_QUEUE_MAX; i++) assert(run(batch, { a:'queue', id:'pot100', n:1, after:i - 1 }).ok);
  assert(!run(batch, { a:'queue', id:'pot100', n:1, after:GROW.FORGE_QUEUE_MAX }).ok);
  assert.equal(batch.items.c_herb, 25 - GROW.FORGE_QUEUE_MAX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  let token;
  async function request(url, body, method = 'POST') {
    const res = await fetch(base + url, { method, headers:{ 'Content-Type':'application/json', ...(token ? { Authorization:'Bearer ' + token } : {}) },
      ...(body ? { body:JSON.stringify(body) } : {}) });
    return { status:res.status, ...await res.json() };
  }
  const register = fresh();
  const fake = JSON.parse(JSON.stringify(batch.forge));
  register.forge = fake;
  const reg = await request('/api/register', { user:'smelter', pass:'forge-test-password', data:{ 'hs-account-v1':JSON.stringify(register) } });
  assert.equal(reg.status, 200);
  token = reg.token;
  const read = () => JSON.parse(A.loadUser('smelter').save.data['hs-account-v1']);
  const tx = args => request('/api/tx', { v:T.VERSION, op:'forge', args });
  assert.equal(read().forge, undefined);
  const start = { a:'queue', id:'pot100', n:2, after:0 };
  const pair = await Promise.all([tx(start), tx(start)]);
  assert.deepEqual(pair.map(r => r.status).sort(), [200, 400]);
  assert.equal(read().items.c_herb, 23);
  assert.equal((await tx({ a:'collect', through:1 })).status, 400);
  const owner = A.loadUser('smelter'), edited = read();
  edited.forge.jobs[0].until = Date.now() - 1;
  edited.forge.jobs[0].n = 120;
  const uploaded = await request('/api/save', { rev:owner.save.rev,
    data:{ ...owner.save.data, 'hs-account-v1':JSON.stringify(edited) }, claims:[] }, 'PUT');
  assert.equal(uploaded.status, 200);
  assert.equal(read().forge.jobs[0].n, 2);
  assert.equal((await tx({ a:'collect', through:1 })).status, 400);
  const moved = A.loadUser('smelter'), ready = read();
  ready.forge.jobs[0].from -= 31000;
  ready.forge.jobs[0].until -= 31000;
  moved.save.data['hs-account-v1'] = JSON.stringify(ready);
  A.saveUser(moved);
  const collected = await Promise.all([tx({ a:'collect', through:1 }), tx({ a:'collect', through:1 })]);
  assert.deepEqual(collected.map(r => r.status).sort(), [200, 400]);
  assert.equal(read().items.pot100, 2);
  assert.equal(read().forge.jobs.length, 0);
  console.log('PASS timed forge: serial offline orders, staffing/rescheduling, lucky batches, cancellation, protected saves and concurrent collection');
}

test().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => {
  server.close(); server.closeAllConnections(); fs.rmSync(dir, { recursive:true, force:true });
});
