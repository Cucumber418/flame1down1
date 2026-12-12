'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-vocabulary-'));
process.env.DATA_DIR = dir;
const accounts = require('../server/accounts');
const { TX, VOCABULARY: V } = require('../server/tx').engine();
const server = http.createServer((req, res) => {
  if (!accounts.handle(req, res)) { res.statusCode = 404; res.end(); }
});

const recall = (id, grade = 'remembered') => ({ id, mode:'recall', grade });
const quiz = (id, choice = id, step) => ({ id, mode:'quiz', choice, step });
const newAccount = (name, boarded = true) => ({
  v:1, name, introDone:true, exp:200, expV:5, next:1, mons:[], teams:[[]], items:{},
  story:boarded ? { board:{ done:true } } : {}
});

function testReview() {
  const a = newAccount('review');
  const start = Date.UTC(2026, 11, 12);
  const day = 86400000;
  const run = (args, now = start) => TX.run(a, 'vocabulary', { ...args, step:args.step ?? V.answers(a, args.id) }, { now });
  assert.equal(V.words, 500);
  assert.equal(run(quiz(1)).ok, false);
  assert.equal(run(recall(1, 'forgot')).ok, true);
  assert.equal(V.progress(a, start).mastered, 0);
  assert.equal(run(quiz(1, 2)).correct, false);
  assert.equal(V.phase(a, 1, start), 'recall');
  run(recall(1, 'unsure'));
  assert.equal(run(quiz(1, 1, 0)).remaining, 2);
  assert.equal(run(quiz(1, 1, 0)).unchanged, true);
  assert.equal(run(quiz(1)).remaining, 1);
  assert.equal(V.progress(a, start).mastered, 0);
  assert.equal(run(quiz(1)).firstMastery, true);
  assert.equal(V.plan(a, 0, start).includes(1), false);
  assert.equal(V.plan(a, 0, start + day)[0], 1);
  assert.equal(run(quiz(1, 2), start + day - 1).unchanged, true);

  let due = start + day;
  for (const interval of [3, 7, 15, 30, 30]) {
    assert.equal(run(quiz(1), due).firstMastery, false);
    due += interval * day;
    assert.equal(a.vocabulary[1].due, due);
  }
  assert.equal(run(quiz(1, 2), due).correct, false);
  assert.equal(V.progress(a, due).mastered, 1);
  run(recall(1), due);
  assert.equal(run(quiz(1), due).remaining, 2);
  assert.equal(run(quiz(1), due).remaining, 1);
  assert.equal(run(quiz(1), due).firstMastery, false);
  assert.equal(a.vocabulary[1].due, due + day);

  for (let id = 2; id <= V.words; id++) {
    run(recall(id));
    const result = run(quiz(id));
    assert.equal(result.reward, id % 10 === 0 ? 10000 : 0);
    assert.equal(result.coins, id % 10 === 0 ? 10 : 0);
  }
  assert.equal(a.exp, 500200);
  assert.equal(a.items.vocabCoin, 500);
}

function testShuffle() {
  const now = Date.UTC(2026, 11, 12);
  const a = newAccount('shuffle');
  a.vocabulary = {
    201:{ stage:2, mastered:true, due:now - 1 },
    202:{ stage:2, mastered:true, due:now },
    203:{ stage:1 },
    204:{ stage:2, mastered:true, due:now + 1 }
  };
  const first = Array.from(V.plan(a, 3, now, () => 0));
  const second = Array.from(V.plan(a, 3, now, () => .99));
  assert.deepEqual(first.slice(0, 3), [202,201,203]);
  assert.deepEqual(second.slice(0, 3), [201,202,203]);
  assert.notDeepEqual(first.slice(3), second.slice(3));
  for (const group of [first,second]) {
    assert.equal(group.length, 10);
    assert.equal(new Set(group).size, 10);
    assert(group.every(id => id >= 201 && id <= 300 && id !== 204));
  }
  const run = args => TX.run(a, 'vocabulary', args, { now });
  const tag = (id, marked) => run({ id, mode:'mark', marked });
  assert(tag(204,true).ok);
  assert(tag(205,true).ok);
  assert.deepEqual(Array.from(V.marked(a,3)),[204,205]);
  assert.deepEqual(Array.from(V.plan(a,3,now,() => 0,true)),[205,204]);
  assert.equal(V.progress(a,now).unseen,496);
  assert.equal(run(quiz(205)).ok,false);
  assert.equal(run({...quiz(204,205),practice:true}).correct,false);
  assert.equal(a.vocabulary[204].due,now+1);
  assert(tag(205,false).ok);
  assert.equal(a.vocabulary[205],undefined);
}

function testOrigins() {
  const origins = vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../js/data/vocabulary-origins.js'), 'utf8') + '\nVOCABULARY_ORIGINS');
  assert.equal(origins.length, V.words);
  assert(origins.every(row => /[\u4e00-\u9fff]/.test(row[0]) &&
    (row.length === 1 || /^\d+$/.test(row[1]) && row[2].length)));
  assert.match(origins[0][0], /拉丁语.*accommodātus/);
}

(async () => {
  testReview();
  testShuffle();
  testOrigins();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function api(route, token, body, method = body ? 'POST' : 'GET') {
    const res = await fetch(base + route, {
      method,
      headers:{ 'Content-Type':'application/json', ...(token ? { Authorization:'Bearer ' + token } : {}) },
      body:body && JSON.stringify(body)
    });
    return { status:res.status, ...await res.json() };
  }
  async function register(a) {
    const res = await api('/api/register', null, {
      user:a.name, pass:'vocabulary-test-password', data:{ 'hs-account-v1':JSON.stringify(a) }
    });
    assert.equal(res.status, 200, res.error);
    return res.token;
  }
  const imported = newAccount('wordcadet');
  imported.vocabulary = { 1:{ stage:5, mastered:true } };
  imported.items.vocabCoin = 10;
  const token = await register(imported);
  const other = await register(newAccount('wordother', false));
  const tx = (args, auth = token) => api('/api/tx', auth, { op:'vocabulary', args });
  const read = () => JSON.parse(accounts.loadUser('wordcadet').save.data['hs-account-v1']);

  assert.equal(read().vocabulary, undefined);
  assert.equal(read().items.vocabCoin, undefined);
  assert.equal((await tx(recall(1), other)).status, 400);
  assert.equal((await tx(quiz(1))).status, 400);
  for (let id = 1; id <= 9; id++) {
    assert((await tx(recall(id))).ok);
    assert((await tx(quiz(id))).ok);
  }
  assert((await tx({ id:10, mode:'mark', marked:true })).ok);
  assert((await tx(recall(10))).ok);
  assert.equal(read().exp, 200);
  assert.equal(read().items.vocabCoin, undefined);
  const concurrent = await Promise.all([tx(quiz(10)), tx(quiz(10))]);
  assert(concurrent.every(r => r.ok));
  assert.deepEqual(concurrent.map(r => r.ext.vocabularyBefore.exp).sort((a,b) => a - b), [200,10200]);
  assert.deepEqual(concurrent.map(r => r.ext.vocabularyBefore.coins).sort((a,b) => a - b), [0,10]);
  assert.equal(read().exp, 10200);
  assert.equal(read().items.vocabCoin, 10);
  assert.equal(read().vocabulary[10].marked, true);
  const { save } = await api('/api/me', token);
  const saved = JSON.parse(save.data['hs-account-v1']);
  delete saved.vocabulary[10];
  saved.vocabulary[11] = { stage:2, mastered:true };
  saved.items.vocabCoin = 100;
  const tampered = await api('/api/save', token, { data:{ 'hs-account-v1':JSON.stringify(saved) }, rev:save.rev }, 'PUT');
  assert.equal(tampered.status, 200, tampered.error);
  assert.equal(read().vocabulary[11], undefined);
  assert.equal(read().items.vocabCoin, 10);
  assert.equal(V.progress(read(), Date.now()).mastered, 10);

  const readBatch = () => V.batchInfo(read());
  assert((await tx({ mode:'start', group:3 })).ok);
  const batch = readBatch();
  assert.equal(batch.done, 0);
  assert.equal(batch.base, 10);
  assert(batch.left.every(id => id > 200 && id <= 300));
  assert.equal((await tx(recall(150))).status, 400);
  assert((await tx({ ...quiz(150), practice:true })).ok);
  assert.equal(read().vocabulary[150], undefined);
  assert((await tx({ ...recall(batch.left[0], 'forgot'), batch:batch.base })).ok);
  const resumed = readBatch();
  assert.notEqual(resumed.left[0], batch.left[0]);
  assert((await tx({ mode:'start', group:5, next:true })).ok);
  assert.equal(JSON.stringify(readBatch()), JSON.stringify(resumed));
  assert.equal(read().vocabulary[batch.left[0]].needed, 3);
  let rounds = 0;
  while (readBatch().left.length) {
    assert(++rounds < 30);
    const current = readBatch(), id = current.left[0], prev = read();
    const args = V.phase(prev, id, Date.now()) === 'test' ? quiz(id,id,V.answers(prev,id)) : recall(id);
    const r = await tx({ ...args, batch:current.base });
    assert(r.ok, r.error);
    assert.equal(r.ext.vocabularyBefore.ratings.batch.queue[0], id);
    assert.equal(read().items.vocabCoin, readBatch().left.length ? 10 : 20);
  }
  assert.equal(read().exp, 20200);
  assert.equal(readBatch().done, 10);
  assert((await tx({ mode:'start', group:5 })).ok);
  assert.equal(readBatch().done, 10);
  assert((await tx({ mode:'start', group:5, next:true })).ok);
  assert.equal(readBatch().base, 20);
  assert(readBatch().left.every(id => id > 400));

  // 旧进度 9 / 10 从最后一个词继续，选区学完时用其他范围的新词补齐。
  const legacy = newAccount('legacy');
  legacy.vocabulary = {};
  for (let id = 1; id < 10; id++) legacy.vocabulary[id] = { stage:2, mastered:true };
  const now = Date.now(), env = { now, rand:() => 0 };
  assert(TX.run(legacy, 'vocabulary', { mode:'start', group:1 }, env).ok);
  const partial = V.batchInfo(legacy);
  assert.equal(partial.done, 9);
  assert.equal(partial.left.length, 1);
  const lastWord = partial.left[0];
  assert(TX.run(legacy, 'vocabulary', { ...recall(lastWord), batch:9 }, env).ok);
  assert.equal(TX.run(legacy, 'vocabulary', { ...quiz(lastWord), batch:9 }, env).reward, 10000);
  for (let id = 1; id <= 100; id++) legacy.vocabulary[id] = { stage:2, mastered:true };
  assert(TX.run(legacy, 'vocabulary', { mode:'start', group:1, next:true }, env).ok);
  assert(V.batchInfo(legacy).left.every(id => id > 100));
  console.log('PASS 500 word origins, persisted shuffled groups, review, bookmark practice, migration and exact group rewards');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  server.close(); server.closeAllConnections(); fs.rmSync(dir,{ recursive:true, force:true });
});
