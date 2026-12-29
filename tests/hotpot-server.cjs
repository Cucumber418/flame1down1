'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-hotpot-'));
process.env.DATA_DIR = dir;

const A = require('../server/accounts');
const content = require('../js/engine/content');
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
    const account = { v:1, name:user, gender:user === 'diner' ? 'f' : 'm', created:now, introDone:true, next:1, mons:[], teams:[[]], active:0, energy:1600, items:{} };
    if (user === 'diner') { account.wardrobeFound = { montShirt:true }; account.outfit = { top:'montShirt', head:null }; }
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
  assert((await a.tx({a:'exchange',n:75})).ok);
  assert.equal(read('host').energy,100);
  assert.equal(read('host').items.hotpotPound,75);
  let r = (await a.cmd({action:'create',multi:true})).room;
  const id = r.id;
  assert.equal((await command(a,r,'start')).status,400);
  assert((await command(a,r,'invite',{user:b.user})).ok);
  assert(b.messages.some(m => m.type === 'hotpot-invite' && m.id === id));
  assert.equal((await c.cmd({action:'accept',id})).status,400);
  assert((await b.cmd({action:'accept',id})).ok);
  assert.equal((await command(a,r,'chat',{text:'我们等清汤开了再下菜。'})).status,503);
  content.playerChatEnabled = true;
  assert((await command(a,r,'chat',{text:'我们等清汤开了再下菜。'})).ok);
  assert.equal((await b.get()).room.chat[0].text,'我们等清汤开了再下菜。');
  content.playerChatEnabled = false;
  assert.equal((await b.get()).room.chat,undefined);
  content.playerChatEnabled = true;
  assert(b.messages.some(m => m.type === 'hotpot-change' && m.id === id));
  assert.equal((await c.get()).room,null);
  assert.equal((await command(c,r,'chat',{text:'看看聊天'})).status,400);
  assert.equal((await command(a,r,'chat',{text:'太快了'})).status,400);
  assert.equal((await command(b,r,'chat',{text:'   '})).status,400);
  assert.equal((await a.tx({a:'pay',id})).status,400);
  assert.equal((await a.tx({a:'treat',id,guest:b.user,quote:24})).status,400);
  assert((await command(a,r,'drink',{ drink:'', ice:false })).ok);
  assert((await command(b,r,'drink',{ drink:'scottish',ice:true })).ok);
  const seats = (await a.get()).room.players;
  assert.deepEqual(seats.map(p => [p.user,p.gender,p.drinkChosen]),[['host','m',true],['diner','f',true]]);
  assert.deepEqual(seats[1].outfit,{head:null,top:'montShirt'});
  assert.equal(seats[1].ice,true);
  assert.equal((await c.tx({a:'pay',id})).status,400);
  assert.equal((await c.tx({a:'settle',id})).status,400);
  const charges = await Promise.all([a.tx({a:'pay',id}),a.tx({a:'pay',id})]);
  assert(charges.every(x => x.ok));
  assert(charges.every(x => x.ext.hotpot.cost === 24));
  assert.equal(read('host').items.hotpotPound,51);
  assert.equal((await command(a,r,'start')).status,400);
  assert.equal((await b.tx({a:'pay',id})).status,400);
  assert.equal((await a.tx({a:'treat',id,guest:b.user,quote:24})).status,400);
  const treat = {a:'treat', id, guest:b.user, quote:27};
  assert((await Promise.all([a.tx(treat),a.tx(treat)])).every(x=>x.ok));
  assert.equal(read('host').items.hotpotPound,24);
  assert.equal(read('diner').items.hotpotPound || 0,0);
  assert.equal((await b.get()).room.players[1].sponsor,a.user);
  r = (await command(a,r,'start')).room;
  assert.equal(r.phase,'type');
  assert.equal((await command(a,r,'type',{pot:'triple'})).status,400);
  r = (await command(b,r,'type',{pot:'double'})).room;
  assert.equal((await a.get()).room.pot,'double');
  await command(a,r,'broth',{broth:'mala'});
  assert.equal((await command(a,r,'brothDone')).status,400);
  await command(b,r,'broth',{broth:'clear'});
  r = (await command(a,r,'brothDone')).room;
  assert.equal(r.orderDeadline,now + 20000);
  assert.equal((await b.get()).room.orderDeadline,r.orderDeadline);
  for (let i = 0; i < 3; i++) assert((await command(a,r,'portion',{food:'prawn',delta:1})).ok);
  assert.equal((await command(b,r,'portion',{food:'prawn',delta:1})).status,400);
  for (let i = 0; i < 3; i++) assert((await command(b,r,'portion',{food:'teaEgg',delta:1})).ok);
  if (r.noClams) assert.equal((await command(a,r,'portion',{food:'clam',delta:1})).status,400);
  r = (await command(b,r,'serveOrder')).room;
  assert.deepEqual((await a.get()).room.lastOrder,{at:now,name:'diner',dishes:{prawn:3,teaEgg:3}});
  assert.equal(r.deadline - now,180000);
  assert.equal(r.ready[0] - now,10000);
  assert.equal(r.ready[1] - now,5000);
  assert.equal((await command(b,r,'drop',{food:'prawn',zone:0})).status,400);
  const egg = (await command(a,r,'cold',{food:'teaEgg'})).room.served[0];
  assert.equal(egg.eatenAt,undefined);
  assert.equal(H.onPlate((await b.get()).room,b.user)[0].id,egg.id);
  const eating = (await command(b,r,'eat',{id:egg.id})).room.players[1].eating;
  assert.equal((await command(a,r,'eat',{id:egg.id})).status,400);
  assert.equal(eating.until - now,H.eatTime('teaEgg'));
  assert.equal((await command(b,r,'waiter')).status,400);
  assert.equal((await command(b,r,'cold',{food:'teaEgg'})).status,400);
  assert.equal((await command(b,r,'chat',{text:'等我吃完'})).status,400);
  assert((await command(a,r,'waiter')).ok);
  assert.equal((await command(b,r,'portion',{food:'beef',delta:1})).status,400);
  now += 5000;
  const afterEgg = (await b.get()).room;
  assert.equal(afterEgg.served[0].eatenAt,eating.until);
  assert.equal(afterEgg.served[0].eatenBy,b.user);
  assert.equal(H.score(afterEgg).points,100);
  const drop = { food:'prawn', zone:1, command:'deduplication-1' };
  const duplicate = await Promise.all([command(a,r,'drop',drop),command(a,r,'drop',drop)]);
  assert(duplicate.every(x => x.ok));
  const boiling = (await b.get()).room.boiling;
  assert.equal(boiling.length,1);
  assert.equal((await b.get()).room.stock.prawn,2);
  now += 5000;
  assert((await command(b,r,'portion',{food:'beef',delta:1})).ok);
  assert((await command(b,r,'addOrder')).ok);
  assert.deepEqual((await a.get()).room.lastOrder,{at:now,name:'diner',dishes:{beef:1}});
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
  assert((await command(shrimp.user === a.user ? b : a,r,'eat',{id:shrimp.id})).ok);
  assert.equal((await command(b,r,'sip')).status,400);
  assert.equal((await a.get()).room.stock.beef,undefined);
  now += 11000;
  const delivered = (await b.get()).room;
  assert.equal(delivered.stock.beef,1);
  assert.equal(delivered.waiterAgain,now + 20000);
  assert.equal(delivered.lastDelivery,now);
  assert((await command(a,r,'drop',{food:'prawn',zone:1})).ok);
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
  assert.deepEqual(total,{points:195,count:2,drinks:1,brothBonus:0,mean:100,golden:2,wasted:5,penalty:25,reward:1,shared:true});
  const announced = c.messages.filter(m => m.type === 'global-announcement' && m.event.game === 'hotpot' && m.event.id === 'hotpot:' + id);
  assert.equal(announced.length, 1);
  assert.equal(announced[0].event.diners, 2);
  assert.equal(announced[0].event.score, total.points);
  assert.equal(players[0].points + players[1].points,220);
  assert.equal((await command(a,r,'drop',{food:'prawn',zone:1})).status,400);
  await Promise.all([a.tx({a:'settle',id}),a.tx({a:'settle',id})]);
  assert.equal((await b.get()).room.mine,true);
  await Promise.all([b.tx({a:'settle',id}),b.tx({a:'settle',id})]);
  assert.equal((await b.get()).room,null);
  assert.equal(read('host').items.hotpotApproval,1);
  assert.equal(read('diner').items.hotpotApproval,1);
  assert.deepEqual(read('host').hotpotRank,{best:195,total:195,rounds:1});
  assert.deepEqual(read('diner').hotpotRank,{best:195,total:195,rounds:1});
  const rank = await a.rank();
  assert.equal(rank.rows.length,2);
  assert(rank.rows[0].best >= rank.rows[1].best);
  assert.equal(rank.me.best,195);
  assert.equal(read('host').hotpotTicket,undefined);

  r = (await a.cmd({action:'create',multi:false})).room;
  assert.equal((await command(a,r,'chat',{text:'单人桌'})).status,400);
  assert((await command(a,r,'drink',{drink:'',ice:false})).ok);
  assert((await a.tx({a:'pay',id:r.id})).ok);
  assert.equal(read('host').items.hotpotPound,0);
  assert((await command(a,r,'leave')).room.left);
  await Promise.all([a.tx({a:'settle',id:r.id}),a.tx({a:'settle',id:r.id})]);
  assert.equal(read('host').items.hotpotPound,24);

  r = (await a.cmd({action:'create',multi:true})).room;
  assert((await command(a,r,'invite',{user:b.user})).ok);
  assert((await b.cmd({action:'accept',id:r.id})).ok);
  assert((await command(b,r,'drink',{drink:'',ice:false})).ok);
  assert((await command(a,r,'chat',{text:'请你吃这顿'})).ok);
  assert((await a.tx({a:'treat',id:r.id,guest:b.user,quote:24})).ok);
  assert.equal(read('host').items.hotpotPound,0);
  assert((await command(b,r,'leave')).room.left);
  assert.equal((await command(b,r,'sync')).room.chat,undefined);
  assert((await command(a,r,'cancel')).ok);
  await Promise.all([a.tx({a:'settle',id:r.id}),a.tx({a:'settle',id:r.id})]);
  assert.equal(read('host').items.hotpotPound,24);
  assert.equal(read('diner').items.hotpotPound || 0,0);
  const {save} = await a.save();
  const tampered = read('host');
  tampered.hotpotTicket = { id:r.id, cost:9999 };
  tampered.hotpotRank = { best:9999, total:9999, rounds:1 };
  tampered.items.hotpotPound = 9999;
  tampered.items.hotpotApproval = 9999;
  save.data['hs-account-v1'] = JSON.stringify(tampered);
  await a.put({data:save.data,rev:save.rev,claims:[]});
  assert.equal(read('host').hotpotTicket,undefined);
  assert.equal(read('host').items.hotpotPound,24);
  assert.equal(read('host').items.hotpotApproval,1);
  assert.equal((await a.rank()).me.best,195);
  assert.equal((await a.tx({a:'redeem',k:'d17',n:1})).status,400);
  const fundedHost = A.loadUser(a.user), fundedSave = read(a.user);
  fundedSave.items.hotpotApproval = 220;
  fundedHost.save.data['hs-account-v1'] = JSON.stringify(fundedSave);
  A.saveUser(fundedHost);
  assert.equal((await a.tx({a:'redeem',k:'d16',n:1})).status,400);
  assert.equal((await a.tx({a:'redeem',k:'d17',n:21})).status,400);
  assert.equal((await a.tx({a:'redeem',k:'d18',n:1.5})).status,400);
  assert.deepEqual(Object.values(H.SHOP),[30,40,50,100]);
  for (const [k,price] of Object.entries(H.SHOP)) {
    const balance = read(a.user).items.hotpotApproval;
    assert((await a.tx({a:'redeem',k,n:1})).ok);
    assert.equal(read(a.user).baseInv.deco[k],1);
    assert.equal(read(a.user).items.hotpotApproval,balance-price);
  }
  assert.equal(read(a.user).items.hotpotApproval,0);
  assert.equal((await a.tx({a:'redeem',k:'d17',n:1})).status,400);

  const five = H.table('five','a','a',true,now,true);
  for (const user of ['b','c','d','e']) five.players.push({user,name:user,drink:''});
  assert.equal(H.action(five,'a',{action:'start'},now,()=>true),undefined);
  assert.equal(H.action(five,'a',{action:'type',pot:'triple'},now,()=>true),undefined);
  for (const broth of ['mala','tomyum','clear']) assert.equal(H.action(five,'a',{action:'broth',broth},now,()=>true),undefined);
  assert.equal(H.action(five,'a',{action:'broth',broth:'curry'},now,()=>true),'锅底已经选满');
  assert.equal(H.action(five,'a',{action:'brothDone'},now,()=>true),undefined);
  const orderStart = now;
  assert.equal(H.FOOD.squid[1],'乌贼');
  assert.equal(H.action(five,'a',{action:'portion',food:'swissRoll',delta:1},orderStart+19998),undefined);
  assert.equal(H.action(five,'a',{action:'portion',food:'dumpling',delta:1},orderStart+19998),undefined);
  assert.equal(H.action(five,'a',{action:'portion',food:'duckBlood',delta:1},orderStart+19998),undefined);
  assert.equal(H.action(five,'b',{action:'portion',food:'squid',delta:1},orderStart+19999),undefined);
  assert.equal(H.advance(five,orderStart+19999),false);
  assert.equal(H.advance(five,orderStart+22000),true);
  assert.equal(five.phase,'cooking');
  assert.equal(five.stock.squid,1);
  assert.equal(five.lastOrder.at,orderStart+20000);
  assert.equal(five.deadline,orderStart+20000+180000);
  assert.equal(H.action(five,'a',{action:'serveOrder'},orderStart+22000),'当前无法进行这一步');
  const firstBite = orderStart+22000;
  assert.equal(H.action(five,'a',{action:'drop',food:'dumpling',zone:0},firstBite),'冷菜可以直接夹到盘里');
  assert.equal(H.action(five,'a',{action:'cold',food:'duckBlood'},firstBite),'这道菜要先放入锅里');
  assert.equal(H.action(five,'a',{action:'cold',food:'dumpling'},firstBite),undefined);
  assert.equal(H.action(five,'b',{action:'cold',food:'swissRoll'},firstBite),undefined);
  assert.equal(H.action(five,'a',{action:'eat',id:five.served[0].id},firstBite),undefined);
  assert.equal(H.action(five,'b',{action:'eat',id:five.served[1].id},firstBite),undefined);
  assert.equal(H.score(five).points,0);
  H.advance(five,firstBite+H.eatTime('dumpling'));
  assert.equal(H.score(five).points,200);
  assert.equal(H.action(five,'c',{action:'drop',food:'duckBlood',zone:2},orderStart+25000),undefined);
  assert(H.outcome(H.FOOD.crab,1000).points < H.outcome(H.FOOD.crab,18000).points);
  assert(H.outcome(H.FOOD.crab,60000).points < H.outcome(H.FOOD.crab,18000).points);

  five.stock.beef = 3;
  const dropAt = orderStart + 30000;
  for (const [user, zone] of [['a', 2], ['b', 0], ['a', 0]]) {
    assert.equal(H.action(five,user,{action:'drop',food:'beef',zone},dropAt),undefined);
  }
  const dropped = five.boiling.slice(-3);
  assert.deepEqual(dropped.map(f=>f.brothBonus),[0,H.BROTH_SWITCH_POINTS,0]);
  const scoreBeforeBonus = H.score(five).points;
  const dishId = dropped[1].id;
  assert.equal(H.action(five,'a',{action:'scoop',id:dishId},dropAt+5000),undefined);
  assert.equal(H.action(five,'b',{action:'eat',id:dishId},dropAt+5000),undefined);
  assert.equal(H.score(five).points,scoreBeforeBonus);
  H.advance(five,dropAt+5000+H.eatTime('beef'));
  assert.equal(H.score(five).points,scoreBeforeBonus+100+H.BROTH_SWITCH_POINTS);
  assert.equal(H.score(five,H.member(five,'b')).brothBonus,H.BROTH_SWITCH_POINTS);
  H.advance(five,five.deadline);
  assert.equal(five.result.brothBonus,H.BROTH_SWITCH_POINTS);
  assert.equal(five.result.mean,100);

  console.log('PASS 首单限时、同桌点菜通知、饮料确认、共享盘与总分、并发防重、私密聊天、浪费扣分、加菜送达、零余额宾客、请客退款、排行榜和存档保护');
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => {
  clients.forEach(social.onClose);
  Date.now = realNow;
  server.close();
  server.closeAllConnections();
  fs.rmSync(dir, { recursive:true, force:true });
});
