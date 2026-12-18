'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jingchu-ladder-'));
process.env.DATA_DIR = dir;
const A = require('../server/accounts');
const T = require('../server/tx');
const E = T.engine();
const social = require('../server/social');
const ladder = require('../server/ladder');
const server = http.createServer((req, res) => { if (!A.handle(req, res)) { res.statusCode = 404; res.end(); } });
const clients = [];
const key = 'hs-account-v1';

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function api(route, token, body) {
    const res = await fetch(base + route, { method:body ? 'POST' : 'GET', headers:{
      'Content-Type':'application/json', ...(token && { Authorization:'Bearer ' + token })
    }, ...(body && { body:JSON.stringify(body) }) });
    return { code:res.status, ...await res.json() };
  }
  async function register(name, size) {
    const acc = E.ACC.newProfile(name, 'f', Date.now()); acc.introDone = true; acc.story.xiaogan = { done:true };
    const ids = ['leaf','squid','shroom','wind','mush','kaleo','gorgon','barlow','inkarm','frost'];
    const mons = ids.slice(0, size).map((sid,i) => E.ACC.newMon(acc,sid,30+i,{now:Date.now(),rand:()=>.5}));
    acc.teams[0] = mons.slice(0,5).map(m => m.u);
    const auth = await api('/api/register', null, { user:name, pass:'ladder-local-test', data:{ [key]:JSON.stringify(acc) } });
    assert(auth.token);
    const messages = [], ws = { readyState:1, send:raw => messages.push(JSON.parse(raw)) };
    clients.push(ws); social.onOpen(ws); social.onMessage(ws,{type:'auth',token:auth.token,pv:2});
    return { ws, auth, send:m => social.onMessage(ws,m), event:(type, pick = () => true) => messages.filter(m => m.type === type && pick(m)).at(-1) };
  }
  const alice = await register('ladderAlice',10), bob = await register('ladderBob',10), rookie = await register('ladderRookie',8);
  assert.equal((await api('/api/ladder',alice.auth.token)).score,1000);
  rookie.send({type:'ladder-start'}); assert.match(rookie.event('ladder-queue').reason,/9 只/);
  alice.send({type:'ladder-start'});
  assert(alice.event('ladder-queue').waiting);
  assert.equal(bob.event('ladder-invite').score,1000);
  assert.equal(rookie.event('ladder-invite'),undefined);
  bob.send({type:'ladder-start'});
  let p = alice.event('prep');
  assert.equal(p.kind,'ladder');
  assert.deepEqual(p.need,[9,9]);
  assert.equal(p.ct.cards.length,10);
  assert.equal(p.ct.foe,undefined);
  assert.equal(p.ct.backpack,undefined);
  const id = p.id;
  alice.send({type:'prep',id,phase:'ct6',picks:Array(9).fill('1')});
  assert(alice.event('prep-err'));
  alice.send({type:'prep',id,phase:'ct6',picks:p.allowed.slice(0,9)});
  assert.deepEqual(alice.event('prep').done,[true,false]);
  assert.equal(bob.event('prep').phase,'ct6');
  assert.equal(bob.event('prep').ct.foe,undefined);
  bob.send({type:'prep',id,phase:'ct6',picks:bob.event('prep').allowed.slice(0,9)});
  assert.equal(alice.event('prep').phase,'ctban');
  assert.equal(alice.event('prep').ct.cards.length,9);
  assert.equal(alice.event('prep').ct.foe.length,9);
  assert.deepEqual(alice.event('prep').need,[2,2]);
  for (const c of [alice,bob]) {
    p = c.event('prep'); c.send({type:'prep',id,phase:p.phase,picks:['1','2']});
  }
  assert.equal(alice.event('prep').allowed.length,7);
  assert.deepEqual(alice.event('prep').need,[5,5]);
  for (const c of [alice,bob]) {
    p = c.event('prep'); c.send({type:'prep',id,phase:p.phase,picks:p.allowed.slice(-5).reverse()});
  }
  const S = alice.event('mm', m => m.data.k === 'init').data.S;
  assert(S.pvp.ladder);
  assert.deepEqual(S.sides[0].team.map(m => m.lv),[38,37,36,35,34]);
  bob.send({type:'mm',id,data:{k:'quit'}});
  assert.equal(alice.event('ladder-result').score,1016);
  assert.equal(bob.event('ladder-result').score,984);
  const again = ladder.settle(id,[alice.auth.user,bob.auth.user],0,1);
  assert.equal(again[0].wins,1);
  assert.equal((await api('/api/ladder',alice.auth.token)).pending,20);
  assert.equal((await api('/api/tx',alice.auth.token,{op:'ladderTokens'})).code,200);
  assert.equal((await api('/api/tx',alice.auth.token,{op:'ladderTokens'})).code,400);
  const saved = await api('/api/me',alice.auth.token);
  assert.equal(JSON.parse(saved.save.data[key]).tokens,20);
  const card = await api('/api/card?user='+alice.auth.user,bob.auth.token);
  assert.equal(card.ladder.score,1016); assert.equal(card.ladder.tier,'青铜');
  alice.send({type:'mm-over',id});
  console.log('PASS score-near invites, private carrying before 9/2/5 BP, real levels, Elo and one-time common token reward');
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => {
  clients.forEach(ws => social.onClose(ws)); server.close(); server.closeAllConnections();
  fs.rmSync(dir,{recursive:true,force:true});
});
