'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quest-path-'));
process.env.DATA_DIR = dir;
const A = require('../server/accounts');
const T = require('../server/tx');
const { QST, TX, ACC, STY } = T.engine();
const env = { now: Date.UTC(2026, 11, 7), rand: () => .5 };
const server = http.createServer((req, res) => {
  if (!A.handle(req, res)) { res.statusCode = 404; res.end(); }
});
function account() {
  const a = { v: 1, name: '航行测试', created: env.now, introDone: true, next: 1, story: {}, items: {}, quests: {}, mons: [], teams: [[]], active: 0 };
  a.teams[0] = [ACC.newMon(a, 'leaf', 10, env).u];
  return a;
}
function finishStories(a, ids) {
  for (const id of ids) a.story[id] = { done: true };
}
const plain = value => JSON.parse(JSON.stringify(value));

(async () => {
  const a = account();
  assert.equal(QST.pathState(a)[1].open, false);
  assert.equal(TX.run(a, 'pathClaim', { n: 1 }, env).ok, false);
  const first = TX.run(a, 'pathSync', {}, env);
  assert.deepEqual(plain(first.challengeTasks), ['lv10']);
  const exp = a.exp;
  assert.equal(TX.run(a, 'pathSync', {}, env).challengeTasks, undefined);
  assert.equal(a.exp, exp);
  finishStories(a, ['board', 'storage', 'academy', 'flora1']);
  assert.equal(QST.pathState(a)[0].done, false);
  assert.equal(QST.pathState(a)[1].open, false);
  finishStories(a, ['tea', 'plant']);
  a.quests.w_karo = 1;
  a.stats = { wildWins: 3 };
  const stages = QST.pathState(a);
  assert(stages[0].steps.some(s => s.spec.id === 'tea'));
  assert(stages[0].steps.some(s => s.spec.id === 'plant'));
  assert(stages.every(stage => stage.steps.every(s => s.spec.id !== 'w_kaleo')));
  assert(stages[1].open);
  assert(stages[2].steps.some(s => s.spec.metric === 'chal:fl1'));
  assert(stages[2].steps.some(s => s.spec.metric === 'level' && s.spec.target === 25));
  const moved = TX.run(a, 'pathSync', {}, env);
  assert(!moved.challengeTasks.includes('w_karo'));
  assert(moved.challengeTasks.includes('w_hunt'));
  assert.equal(QST.pathState(a)[1].steps.find(s => s.spec.id === 'w_karo').paid, true);
  assert.equal(TX.run(a, 'quest', { id: 'w_hunt' }, env).ok, false);
  assert.equal(TX.run(a, 'quest', { id: 'w_dex' }, env).ok, false);
  ACC.newMon(a, 'wind', 2, env); ACC.newMon(a, 'mush', 2, env);
  assert.equal(TX.run(a, 'story', { a: 'done', site: 'dexApprentice' }, env).ok, true);
  assert.equal(TX.run(a, 'quest', { id: 'w_dex' }, env).ok, true);
  assert.equal(TX.run(a, 'quest', { id: 'w_dex' }, env).ok, false);

  const b = account();
  QST.pveHits(b, 'rank', { res: 'lose', quit: true }, env.now);
  assert(!b.challengePath?.ranked);
  QST.pveHits(b, 'rank', { res: 'draw', quit: false }, env.now);
  assert.equal(b.challengePath.ranked, 1);
  // A previously collected stage prize keeps the following stage open.
  b.challengePath.gifts['1'] = 1;
  b.challengePath.steps.fl2 = 1;
  b.challengePath.steps.lv30 = 1;
  const legacy = QST.pathState(b);
  assert.equal(legacy[0].done, false);
  assert.equal(legacy[1].open, true);
  assert(legacy[2].steps.filter(s => ['fl2', 'lv30'].includes(s.spec.id)).every(s => s.done && s.paid));

  const veteran = account();
  const pompeii = STY.CHAPTERS.find(C => C.id === 'ch3');
  finishStories(veteran, pompeii.sites);
  veteran.challengePath = { steps: {}, gifts: { 4: 1 } };
  TX.run(veteran, 'pathSync', {}, env);
  const lastStage = () => QST.pathState(veteran)[4];
  const chapterTask = () => lastStage().steps.find(s => s.spec.metric === 'chapter:ch3');
  lastStage().steps.filter(s => s.spec.id !== 'pp3').forEach(s => { veteran.challengePath.steps[s.spec.id] = 1; });
  assert(lastStage().open);
  assert(!lastStage().done);
  assert(chapterTask().unavailable);
  assert.equal(TX.run(veteran, 'pathSync', {}, env).challengeTasks, undefined);
  assert.equal(TX.run(veteran, 'pathClaim', { n: 5 }, env).ok, false);
  veteran.challengePath.steps.pp3 = 1;
  assert(chapterTask().paid);
  assert(!chapterTask().done);
  pompeii.wip = false;
  pompeii.sites.push('ppFinale');
  try {
    assert(!chapterTask().done);
    finishStories(veteran, ['ppFinale']);
    assert(chapterTask().done);
    assert.equal(TX.run(veteran, 'pathSync', {}, env).challengeTasks, undefined);
  } finally {
    pompeii.sites.pop();
    pompeii.wip = true;
  }

  const profile = account();
  finishStories(profile, ['board', 'storage', 'academy', 'flora1', 'tea', 'plant']);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  let token;
  async function api(url, body, method) {
    const r = await fetch(base + url, { method: method || (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, ...await r.json() };
  }
  const login = await api('/api/register', { user: 'questpath', pass: 'quest-path-test-password', data: { 'hs-account-v1': JSON.stringify(profile) } });
  token = login.token;
  assert(token);
  const tx = (op, args) => api('/api/tx', { rules: T.RULES_VERSION, op, args });
  assert.equal((await tx('pathSync')).ok, true);
  const race = await Promise.all([tx('pathClaim', { n: 1 }), tx('pathClaim', { n: 1 })]);
  assert.deepEqual(race.map(r => r.status).sort(), [200, 400]);
  const current = await api('/api/me');
  const stored = JSON.parse(current.save.data['hs-account-v1']);
  assert.equal(stored.items.g_core, 10);
  assert.equal(stored.challengePath.gifts['1'], 1);
  assert.equal((await tx('pathClaim', { n: 2 })).status, 400);
  console.log('PASS growth task eligibility, one-time rewards, old quest credit, side story, completed ranking and concurrent prize claims');
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => {
  server.close();
  server.closeAllConnections();
  fs.rmSync(dir, { recursive: true, force: true });
});
