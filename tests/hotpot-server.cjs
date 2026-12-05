'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-hotpot-'));
process.env.DATA_DIR = dir;

const A = require('../server/accounts');
const T = require('../server/tx');
const social = require('../server/social');
const H = require('../js/engine/hotpot');
require('../server/hotpot');

const server = http.createServer((req, res) => {
  if (!A.handle(req, res)) { res.statusCode = 404; res.end(); }
});
const realNow = Date.now;
let now = realNow();
Date.now = () => now;
const clients = [];
const read = user => JSON.parse(A.loadUser(user).save.data['hs-account-v1']);

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function api(token, url, body, method) {
    const r = await fetch(base + url, {
      method:method || (body ? 'POST' : 'GET'),
      headers:{ 'Content-Type':'application/json', ...(token ? { Authorization:'Bearer ' + token } : {}) },
      body:body ? JSON.stringify(body) : undefined
    });
    return { status:r.status, ...await r.json() };
  }
  async function register(user) {
    const account = { v:1, name:user, created:now, introDone:true, next:1, mons:[], teams:[[]], active:0, energy:1000, items:{} };
    const r = await api(null,'/api/register',{ user, pass:'hotpot-server-test-password', data:{ 'hs-account-v1':JSON.stringify(account) } });
    assert(r.token);
    const messages = [], ws = { readyState:1, send(data) { messages.push(JSON.parse(data)); } };
    social.onOpen(ws);
    social.onMessage(ws, { type:'auth', token:r.token });
    clients.push(ws);
    return { user, messages, get:() => api(r.token,'/api/hotpot'), rank:() => api(r.token,'/api/hotpot/rank'), cmd:body => api(r.token,'/api/hotpot',body),
      save:() => api(r.token,'/api/me'), put:body => api(r.token,'/api/save',body,'PUT'),
      tx:args => api(r.token,'/api/tx',{ op:'hotpot', args, rules:T.RULES_VERSION }) };
  }
  let n = 0;
  async function command(user, room, action, args = {}) {
    return user.cmd({ room:room.id, phase:room.phase, command:'command-' + (++n), action, ...args });
  }

  assert.equal((await api(null,'/api/hotpot')).status,401);
  const a = await register('host'), b = await register('diner'), c = await register('outsider');
  assert.equal((await a.tx({a:'exchange',n:1.2})).status,400);
  assert((await a.tx({a:'exchange',n:50})).ok);
  assert((await b.tx({a:'exchange',n:50})).ok);
  assert.equal(read('host').energy,0);
  assert.equal(read('host').items.hotpotPound,50);
  let r = (await a.cmd({action:'create',multi:true})).room;
  const id = r.id;
  assert.equal((await command(a,r,'start')).status,400);
  assert((await command(a,r,'invite',{user:b.user})).ok);
  assert(b.messages.some(m => m.type === 'hotpot-invite' && m.id === id));
  assert.equal((await c.cmd({action:'accept',id})).status,400);
  assert((await b.cmd({action:'accept',id})).ok);
  assert((await command(b,r,'drink',{ drink:'scottish',ice:true })).ok);
  assert.equal((await a.get()).room.players[1].ice,true);
  assert.equal((await c.tx({a:'pay',id})).status,400);
  assert.equal((await c.tx({a:'settle',id})).status,400);
  const charges = await Promise.all([a.tx({a:'pay',id}),a.tx({a:'pay',id})]);
  assert(charges.every(x => x.ok));
  assert(charges.every(x => x.ext.hotpot.cost === 24));
  assert.equal(read('host').items.hotpotPound,26);
  assert.equal((await command(a,r,'start')).status,400);
  assert((await b.tx({a:'pay',id})).ok);
  assert.equal(read('diner').items.hotpotPound,23);
  r = (await command(a,r,'start')).room;
  assert.equal(r.phase,'type');
  assert.equal((await command(a,r,'type',{pot:'triple'})).status,400);
  r = (await command(b,r,'type',{pot:'double'})).room;
  assert.equal((await a.get()).room.pot,'double');
  await command(a,r,'broth',{broth:'mala'});
  assert.equal((await command(a,r,'brothDone')).status,400);
  await command(b,r,'broth',{broth:'clear'});
  r = (await command(a,r,'brothDone')).room;
  for (let i = 0; i < 3; i++) assert((await command(a,r,'portion',{food:'prawn',delta:1})).ok);
  assert.equal((await command(b,r,'portion',{food:'prawn',delta:1})).status,400);
  for (let i = 0; i < 3; i++) assert((await command(b,r,'portion',{food:'teaEgg',delta:1})).ok);
  if (r.noClams) assert.equal((await command(a,r,'portion',{food:'clam',delta:1})).status,400);
  r = (await command(b,r,'serveOrder')).room;
  assert.equal(r.deadline - now,180000);
  assert.equal(r.ready[0] - now,10000);
  assert.equal(r.ready[1] - now,5000);
  assert.equal((await command(b,r,'drop',{food:'prawn',zone:0})).status,400);
  const egg = (await command(a,r,'cold',{food:'teaEgg'})).room.served[0];
  assert.equal(egg.eatenAt,undefined);
  assert.equal((await command(b,r,'eat',{id:egg.id})).status,400);
  const eating = (await command(a,r,'eat',{id:egg.id})).room.players[0].eating;
  assert.equal(eating.until - now,H.eatTime('teaEgg'));
  assert.equal((await command(a,r,'waiter')).status,400);
  assert.equal((await command(a,r,'cold',{food:'teaEgg'})).status,400);
  assert((await command(b,r,'waiter')).ok);
  assert.equal((await command(b,r,'portion',{food:'beef',delta:1})).status,400);
  now += 5000;
  assert.equal((await b.get()).room.served[0].eatenAt,eating.until);
  const drop = { food:'prawn', zone:1, command:'deduplication-1' };
  const duplicate = await Promise.all([command(a,r,'drop',drop),command(a,r,'drop',drop)]);
  assert(duplicate.every(x => x.ok));
  const boiling = (await b.get()).room.boiling;
  assert.equal(boiling.length,1);
  assert.equal((await b.get()).room.stock.prawn,2);
  now += 5000;
  assert((await command(b,r,'portion',{food:'beef',delta:1})).ok);
  assert((await command(b,r,'addOrder')).ok);
  const sipping = (await command(b,r,'sip')).room.players[1].eating;
  assert.equal(sipping.until - now,H.drinkTime({drink:'scottish',ice:true}));
  assert.notEqual(sipping.until - now,H.eatTime('teaEgg'));
  assert.equal((await command(b,r,'sip')).status,400);
  now += 4000; // the prawn in the clear broth has cooked for nine seconds
  const scoops = await Promise.all([command(a,r,'scoop',{id:boiling[0].id}),command(b,r,'scoop',{id:boiling[0].id})]);
  assert.deepEqual(scoops.map(x => x.status).sort(),[200,400]);
  const shrimp = (await a.get()).room.served[1];
  assert.equal(shrimp.points,100);
  assert.equal(shrimp.eatenAt,undefined);
  assert((await command(shrimp.user === a.user ? a : b,r,'eat',{id:shrimp.id})).ok);
  assert.equal((await command(b,r,'sip')).status,400);
  assert.equal((await a.get()).room.stock.beef,undefined);
  now += 11000;
  const delivered = (await b.get()).room;
  assert.equal(delivered.stock.beef,1);
  assert.equal(delivered.waiterAgain,now + 20000);
  assert.equal((await command(a,r,'waiter')).status,400);
  now += 19999;
  assert.equal((await command(a,r,'waiter')).status,400);
  now += 1;
  assert((await command(a,r,'waiter')).ok);
  assert.equal((await a.tx({a:'settle',id})).status,400);
  now = r.deadline - 1000;
  const last = (await command(b,r,'cold',{food:'teaEgg'})).room.served[2];
  assert((await command(b,r,'cold',{food:'teaEgg'})).ok);
  assert((await command(b,r,'eat',{id:last.id})).ok);
  now = r.deadline;
  const result = (await b.get()).room.result;
  const {players, ...total} = result;
  assert.deepEqual(total,{points:220,count:2,drinks:1,mean:100,golden:2,reward:2});
  assert.equal(players[0].points + players[1].points,220);
  assert.equal((await command(a,r,'drop',{food:'prawn',zone:1})).status,400);
  await Promise.all([a.tx({a:'settle',id}),a.tx({a:'settle',id}),b.tx({a:'settle',id})]);
  assert.equal(read('host').items.hotpotApproval,2);
  assert.equal(read('diner').items.hotpotApproval,2);
  assert.deepEqual(read('host').hotpotRank,{best:players[0].points,total:players[0].points,rounds:1});
  assert.deepEqual(read('diner').hotpotRank,{best:players[1].points,total:players[1].points,rounds:1});
  const rank = await a.rank();
  assert.equal(rank.rows.length,2);
  assert(rank.rows[0].best >= rank.rows[1].best);
  assert.equal(rank.me.best,players[0].points);
  assert.equal(read('host').hotpotTicket,undefined);

  r = (await a.cmd({action:'create',multi:false})).room;
  assert((await a.tx({a:'pay',id:r.id})).ok);
  assert.equal(read('host').items.hotpotPound,2);
  assert((await command(a,r,'leave')).room.left);
  await Promise.all([a.tx({a:'settle',id:r.id}),a.tx({a:'settle',id:r.id})]);
  assert.equal(read('host').items.hotpotPound,26);
  const {save} = await a.save();
  const tampered = read('host');
  tampered.hotpotTicket = { id:r.id, cost:9999 };
  tampered.hotpotRank = { best:9999, total:9999, rounds:1 };
  tampered.items.hotpotPound = 9999;
  tampered.items.hotpotApproval = 9999;
  save.data['hs-account-v1'] = JSON.stringify(tampered);
  await a.put({data:save.data,rev:save.rev,claims:[]});
  assert.equal(read('host').hotpotTicket,undefined);
  assert.equal(read('host').items.hotpotPound,26);
  assert.equal(read('host').items.hotpotApproval,2);
  assert.equal((await a.rank()).me.best,players[0].points);

  const five = H.table('five','a','a',true,now,true,false);
  for (const user of ['b','c','d','e']) five.players.push({user,name:user,drink:''});
  assert.equal(H.action(five,'a',{action:'start'},now,()=>true),undefined);
  assert.equal(H.action(five,'a',{action:'type',pot:'triple'},now,()=>true),undefined);
  for (const broth of ['mala','tomyum','clear']) assert.equal(H.action(five,'a',{action:'broth',broth},now,()=>true),undefined);
  assert.equal(H.action(five,'a',{action:'broth',broth:'curry'},now,()=>true),'锅底已经选满');
  assert.equal(H.action(five,'a',{action:'brothDone'},now,()=>true),undefined);
  assert(H.outcome(H.FOOD.crab,1000).points < H.outcome(H.FOOD.crab,18000).points);
  assert(H.outcome(H.FOOD.crab,60000).points < H.outcome(H.FOOD.crab,18000).points);

  console.log('PASS 火锅联机、奔驰锅、并发捞菜、进食锁定与完成计分、三分钟结算、加菜冷却、排行榜、重复退款/领奖和存档保护');
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => {
  clients.forEach(social.onClose);
  Date.now = realNow;
  server.close();
  server.closeAllConnections();
  fs.rmSync(dir, { recursive:true, force:true });
});
