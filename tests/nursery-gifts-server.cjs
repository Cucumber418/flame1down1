'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-nursery-gifts-'));
process.env.DATA_DIR = dir;
const A = require('../server/accounts');
const content = require('../js/engine/content');
const { engine, RULES_VERSION } = require('../server/tx');
require('../server/nursery-gifts');
const server = http.createServer((req, res) => A.handle(req, res));
const saveKey = 'hs-account-v1';
const password = 'nursery-local-password';
const tokenId = () => crypto.randomBytes(16).toString('hex');

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function request(url, token, body, method = body ? 'POST' : 'GET') {
    const response = await fetch(base + url, {
      method,
      headers: { 'Content-Type':'application/json', ...(token ? { Authorization:'Bearer ' + token } : {}) },
      body: body && JSON.stringify(body)
    });
    return { code:response.status, ...await response.json() };
  }
  async function register(user, name, introDone = true) {
    const acc = { v:1, name, introDone, mons:[], teams:[[]], items:{ e_cooper:100 } };
    const response = await request('/api/register', null, { user, pass:password, data:{ [saveKey]:JSON.stringify(acc) } });
    assert.equal(response.code, 200, response.error);
    assert.equal(JSON.parse(response.save.data[saveKey]).items.e_cooper, undefined);
    return response.token;
  }
  function seed(name, items) {
    const u = A.loadUser(name), acc = JSON.parse(u.save.data[saveKey]);
    acc.items = items;
    u.save.data[saveKey] = JSON.stringify(acc);
    u.save.rev++;
    A.saveUser(u);
  }
  const me = token => request('/api/me', token);
  const items = async token => JSON.parse((await me(token)).save.data[saveKey]).items;
  const inbox = token => request('/api/nursery-gifts', token);
  const tx = async (token, args, rev) => request('/api/tx', token, {
    rules:RULES_VERSION, op:'nurseryGift', args, rev:rev ?? (await me(token)).save.rev
  });

  const sender = await register('Sender', '送礼船员');
  const receiver = await register('Receiver', '收礼船员');
  const other = await register('Observer', '其他船员');
  await register('NewPlayer', '未登舰船员', false);
  seed('Sender', { e_cooper:2, e_odo:1, xmasCandy:3 });
  assert.equal((await inbox(null)).code, 401);
  await request('/api/logout', receiver, {});

  const gift = { a:'send', k:'e_cooper', id:tokenId(), to:'receiver', note:'  好久不见！\n祝孵化顺利。  ' };
  for (const changes of [{ k:'e_odo' }, { k:'xmasCandy' }, { k:'constructor' }, { to:'Sender' }, { to:'NewPlayer' }, { note:'字'.repeat(121) }]) {
    assert.equal((await tx(sender, { ...gift, ...changes })).code, 400);
  }
  assert.equal((await items(sender)).e_cooper, 2);
  content.playerChatEnabled = true;
  const rev = (await me(sender)).save.rev;
  const attempts = await Promise.all([tx(sender, gift, rev), tx(sender, gift, rev)]);
  assert.deepEqual(attempts.map(r => r.code).sort(), [200,409]);
  assert.equal((await tx(sender, gift)).ext.nurseryGift.unchanged, true);
  assert.equal((await items(sender)).e_cooper, 1);
  const next = { ...gift, id:tokenId() };
  content.playerChatEnabled = false;
  assert.equal((await tx(sender, next)).code, 200);
  assert.equal((await tx(sender, { ...gift, id:tokenId() })).code, 400);
  const exact = await request('/api/login', null, { user:'Receiver', pass:password });
  assert.equal(exact.code, 200);
  assert.deepEqual((await inbox(exact.token)).gifts.map(row => row.note), ['', '']);
  content.playerChatEnabled = true;
  const received = await inbox(exact.token);
  assert.equal(received.gifts.length, 2);
  assert.equal(received.gifts[0].note, '好久不见！\n祝孵化顺利。');
  assert.equal(received.gifts[0].name, '送礼船员');
  assert.equal(received.gifts[0].from, 'Sender');
  assert.equal(received.gifts[1].note, '');
  const ids = received.gifts.map(row => row.id);
  assert.deepEqual((await inbox(other)).gifts, []);
  assert.equal((await tx(other, { a:'claim', ids })).code, 400);
  assert.equal((await tx(exact.token, { a:'claim', ids:[ids[0], tokenId()] })).code, 400);
  assert.equal((await items(exact.token)).e_cooper, undefined);
  assert.equal((await tx(exact.token, { a:'claim', ids:[...ids, ids[0]] })).ext.nurseryGift.got.length, 2);
  assert.equal((await tx(exact.token, { a:'claim', ids })).ext.nurseryGift.unchanged, true);
  assert.deepEqual((await inbox(exact.token)).gifts, []);
  assert.equal((await items(exact.token)).e_cooper, 2);

  // 精元可以正常孵化，自报进账不能增加可赠送精元。
  const snapshot = (await me(exact.token)).save;
  const inflated = JSON.parse(snapshot.data[saveKey]);
  inflated.items.e_cooper = 7;
  const update = await request('/api/save', exact.token, {
    owner:'Receiver', rev:snapshot.rev, data:{ ...snapshot.data, [saveKey]:JSON.stringify(inflated) },
    claims:[{ c:tokenId(), s:'misc', i:'drop', d:{ items:{ e_cooper:5 } } }]
  }, 'PUT');
  assert.equal(update.code, 200);
  assert.equal((await items(exact.token)).e_cooper, 2);
  const receiverRecord = A.loadUser('Receiver'), profile = JSON.parse(receiverRecord.save.data[saveKey]);
  profile.next = 1;
  const keeper = engine().ACC.newMon(profile, 'siren', 50, { now:Date.now(), rand:()=>.5 });
  receiverRecord.save.data[saveKey] = JSON.stringify(profile); receiverRecord.save.rev++; A.saveUser(receiverRecord);
  const assigned = await request('/api/tx', exact.token, { op:'hatch', args:{ a:'keeper', from:null, u:keeper.u } });
  assert.equal(assigned.code, 200, assigned.error);
  const hatched = await request('/api/tx', exact.token, { op:'hatch', args:{ a:'put', i:0, k:'e_cooper' } });
  assert.equal(hatched.code, 200, hatched.error);
  assert.equal((await items(exact.token)).e_cooper, 1);
  assert.equal(engine().GROW.giftableEssence('e_glen'), true);
  assert.equal(engine().GROW.giftableEssence('e_inkarm'), true);

  // 模拟发件箱落盘后重启，以及收件人已收下但发送方尚未写入投递结果。
  const u = A.loadUser('Sender'), v = A.loadUser('Observer');
  const interrupted = { id:tokenId(), from:u.name, name:'送礼船员', k:'e_cooper', note:'重启后仍能收到', at:Date.now() };
  const previouslyClaimed = { ...interrupted, id:tokenId() };
  u.nurseryOutbox[tokenId()] = { to:v.name, k:interrupted.k, gift:interrupted };
  u.nurseryOutbox[tokenId()] = { to:v.name, k:previouslyClaimed.k, gift:previouslyClaimed };
  v.nurseryInbox = { [previouslyClaimed.id]:{ k:previouslyClaimed.k, claimed:true } };
  A.saveUser(v);
  A.saveUser(u);
  execFileSync(process.execPath, ['-e', 'require("./server/nursery-gifts")'], { cwd:path.resolve(__dirname, '..') });
  assert.deepEqual((await inbox(other)).gifts, [interrupted]);
  assert.equal(Object.values(A.loadUser(u.name).nurseryOutbox).some(row => row.gift), false);
  console.log('PASS nursery gifting, offline delivery, exclusion, replay, restart recovery, claim and hatch');
}

run().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => {
  server.close();
  server.closeAllConnections();
  fs.rmSync(dir, { recursive:true, force:true });
});
