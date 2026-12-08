'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), ctx = vm.createContext({console, window:{}, atob:b=>Buffer.from(b,'base64').toString('binary'), TextDecoder});
fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/'(js\/(?:data|engine)\/[^']+\.js)'/g, (_,f)=>{vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});return _;});
const {GROW:G,TX:T}=ctx, now=Date.UTC(2026,10,15,15,59,59), copy=x=>JSON.parse(JSON.stringify(x));
function owner(seed='s_herb'){return {introDone:true,story:{plant:{done:true}},items:{},farm:{plots:[{seed,t:now-G.SEEDS[seed].min*60000}],extra:0}};}
const env={now,rand:()=>0};
let a=owner(), p=a.farm.plots[0];
assert.equal(G.farmStealView(p,'alice',3000,now-1).why,'young');
assert.equal(G.farmStealFrom(a,-1,'alice',3000,now).err,'没有这块田');
assert.equal(G.farmStealFrom(a,0.5,'alice',3000,now).err,'没有这块田');
assert.equal(G.farmStealFrom(a,0,'alice',0,now).err.includes('上限'),true);
let first=G.farmStealFrom(a,0,'alice',3000,now);assert.equal(first.n,5);
assert.equal(G.farmStealView(p,'alice',3000,now).why,'done');
let total=first.n;for(let i=0;i<30;i++){const r=G.farmStealFrom(a,0,'visitor'+i,3000,now);if(!r.err)total+=r.n;}
assert.equal(total,25);assert.equal(G.farmNet(p),25);assert.equal(G.farmStealView(p,'last',3000,now).why,'half');
let before=copy(a.farm), harvest=T.run(a,'farm',{a:'harvest',i:0},env);
assert.equal(harvest.n,25);assert.equal(harvest.back,1);assert.equal(a.items.c_herb+total,50);assert.equal(a.farm.plots[0],null);
let replay={items:{},farm:before};assert.equal(T.run(replay,'farm',{a:'harvest',i:0},env).n,25);
assert.equal(T.run(a,'farm',{a:'harvest',i:0},env).ok,false);
assert.equal(T.run(a,'farm',{a:'plant',i:0,seed:'s_herb'},env).ok,true);assert.equal(a.farm.plots[0].st,undefined);assert.equal(a.farm.plots[0].sb,undefined);
assert.equal(G.farmStealView(a.farm.plots[0],'alice',3000,now+480*60000).n,4);
a=owner('s_rice');let rice=G.farmStealFrom(a,0,'alice',3,now);assert.equal(rice.n,3);harvest=T.run(a,'farm',{a:'harvest',i:0},env);assert.equal(harvest.n,247);assert.equal(harvest.back,1);
let thief={items:{},farmStealD:{d:T.bjDay(now),n:2998}}, source=owner();
let result=T.run(thief,'farmSteal',{owner:'owner',i:0},{...env,fetch:(k,args)=>G.farmStealFrom(source,args.i,'alice',args.cap,now)});
assert.equal(result.n,2);assert.equal(result.left,0);assert.equal(thief.items.c_herb,2);assert.equal(source.farm.plots[0].st,2);
assert.equal(T.run(thief,'farmSteal',{owner:'owner',i:0},env).ok,false);
assert.equal(G.farmStealLeft(thief,now+1000),3000); // 北京时间零点
let local={items:{}};assert.equal(T.run(local,'farmSteal',{owner:'owner',i:0},env).ok,false);assert.equal(local.farmStealD,undefined);
for(const i of[null,'0',NaN,-1,0.5]){const r=T.run({items:{}},'farmSteal',{owner:'owner',i},{...env,fetch:()=>null});assert.equal(r.ok,false);}
assert.equal(G.farmOpen({farm:{plots:[{seed:'s_rice',t:1}]}}),true); // 老存档
const minute = 60000, hour = 60 * minute;
function careAccount() {
  const acc = { story:{ plant:{ done:true }, tea:{ done:true } }, energy:1000, items:{ s_herb:6 }, next:1,
    mons:[], teams:[[]], active:0, home:{ mons:[] } };
  ['squid', 'odo', 'leaf'].forEach(sid => ctx.ACC.newMon(acc, sid, 5, env));
  return acc;
}
const action = (acc, op, args, at) => T.run(acc, op, args, { ...env, rand:()=>.5, now:now + at });
const crop = (acc, a, at, i=0) => action(acc, 'farm', { a, i, seed:'s_herb', t:now }, at);
let care = careAccount();
assert(crop(care, 'plant', 0).ok);
assert(!crop(care, 'water', 30 * minute - 1).ok);
assert(crop(care, 'water', 30 * minute).ok);
assert(!crop(care, 'water', 59 * minute).ok);
assert(crop(care, 'water', hour).ok);
assert(!crop(care, 'fertilize', hour).ok);
assert(action(care, 'seedShop', { k:'fertilizer' }, hour).ok);
assert.equal(care.energy, 0);
assert.equal(care.items.fertilizer, 10);
assert.equal(G.farmMatures(care.farm.plots[0]), now + 460 * minute);
assert(!crop(care, 'harvest', 460 * minute - 1).ok);
assert(!crop(care, 'water', 460 * minute).ok);
assert.equal(crop(care, 'fertilize', 460 * minute).n, 75);
assert(!crop(care, 'fertilize', 460 * minute).ok);
assert.equal(care.items.fertilizer, 9);
assert.equal(G.farmStealFrom(care, 0, 'visitor', 20, now + 460 * minute).n, 7);
assert.equal(crop(care, 'harvest', 460 * minute).n, 68);
assert(crop(care, 'plant', 500 * minute).ok);
assert(!crop(care, 'fertilize', 500 * minute).ok); // Waiting request for a previous crop.

care = careAccount();
assert(crop(care, 'plant', 0).ok);
assert(action(care, 'home', { a:'in', u:1 }, 0).ok);
const assign = (acc, u, from, at) => action(acc, 'farm', { a:'helper', u, from }, at);
assert.equal(G.farmView(care, now + hour).plots[0].waters, undefined);
assert(!assign(care, 1, null, 0).ok); // Still at the base.
assert(!assign(care, 3, null, 0).ok); // Not a Water creature.
assert(action(care, 'home', { a:'out', u:1 }, 0).ok);
assert(assign(care, 1, null, 0).ok);
assert(G.inFarm(care, 1));
assert(!action(care, 'home', { a:'in', u:1 }, 0).ok);
assert(!assign(care, 2, null, 0).ok); // Occupied since the picker was opened.
const view = G.farmView(care, now + 7 * hour);
assert.equal(view.plots[0].waters, 12);
assert.equal(view.plots[0].waterAt, now + 360 * minute);
assert.equal(G.farmEnergy(view, care.mons[0], now + 7 * hour), 28);
assert.equal(G.farmEnergy(view, care.mons[1], now + 7 * hour), 40);
assert.equal(care.farm.plots[0].waters, undefined);
assert(assign(care, 2, 1, 7 * hour).ok);
assert.equal(G.farmEnergy(care.farm, care.mons[0], now + 8 * hour - 1), 37);
assert(assign(care, 1, 2, 8 * hour).ok);
assert.equal(G.farmEnergy(care.farm, care.mons[0], now + 20 * hour), 38);
assert(assign(care, null, 1, 20 * hour).ok);
assert.equal(care.farm.assist.u, null);
assert.equal(G.farmEnergy(care.farm, care.mons[0], now + 21 * hour), 40);
assert.equal(G.farmEnergy(care.farm, care.mons[1], now + 50 * hour), 40);

const legacy = careAccount();
assert(crop(legacy, 'plant', 0).ok);
assert(crop(legacy, 'water', 30 * minute).ok);
legacy.home.mons.push({ u:1, t:now, slot:0 });
legacy.farm.assist = { u:1, at:now, charge:{ 1:{ ms:hour, restAt:null } } };
const updated = G.farmView(legacy, now + 2 * hour);
assert.equal(updated.assist.u, null);
assert.equal(updated.plots[0].waters, 1);
assert.equal(G.farmEnergy(updated, legacy.mons[0], now + 2 * hour), 10);
assert.equal(legacy.farm.assist.u, 1);
assert(action(legacy, 'farm', { a:'care' }, 2 * hour).ok);
assert.equal(G.farmEnergy(legacy.farm, legacy.mons[0], now + 3 * hour), 20);
assert.equal(legacy.home.mons[0].u, 1);
console.log('PASS garden care: price, fertilizer use at maturity, shared watering cooldown, offline projection, stamina and resting');

const bulk = careAccount();
bulk.items = { s_herb:4, s_flower:4 };
assert(crop(bulk, 'plant', 0).ok);
assert(action(bulk, 'farm', { a:'helper', job:'sow', u:3, from:null, seed:'s_flower' }, 0).ok);
// The bulk harvest empties every mature plot before the delegate replants.
const picked = T.run(bulk, 'farm', { a:'harvestAll' }, { ...env, now:now + 20 * hour, rand:()=>.99 });
assert.equal(picked.list.length, 4);
assert.equal(picked.list[0].seed, 's_herb');
assert.equal(bulk.farm.plots.filter(Boolean).length, 1);
const planted = action(bulk, 'farm', { a:'plantAll', seed:'s_herb' }, 20 * hour);
assert.equal(planted.list.length, 3);
assert(planted.list.every(p => p.seed === 's_herb'));
assert.equal(bulk.items.s_herb, 0);
assert(!action(bulk, 'farm', { a:'harvestAll' }, 20 * hour).ok);

const collector = careAccount();
collector.farm = { plots:[{ seed:'s_herb', t:now - 8 * hour }, { seed:'s_herb', t:now - 9 * hour, fertilized:true, st:5 }],
  assist:{ garden:true, charge:{ 3:{ ms:6 * minute, restAt:null } } } };
assert.equal(G.farmHelperBlock(collector, collector.mons[2], 'harvest'), '');
assert(action(collector, 'farm', { a:'helper', job:'harvest', u:3, from:null }, 0).ok);
assert(G.inFarm(collector, 3));
assert.equal(collector.items.c_herb, 70);
assert.equal(collector.farm.plots[1], null);
assert(collector.farm.plots[0]);
assert.equal(G.farmEnergy(collector.farm, collector.mons[2], now), 0);
assert.equal(action(collector, 'farm', { a:'care' }, hour).harvested.length, 0);
assert(action(collector, 'farm', { a:'helper', job:'harvest', u:null, from:3 }, hour).ok);
assert(!G.inFarm(collector, 3));
assert.equal(G.farmEnergy(collector.farm, collector.mons[2], now + 2 * hour), 10);

const expansion = owner();
expansion.energy = 200000;
expansion.items.g_core = 50;
const oldCrop = copy(expansion.farm.plots[0]);
const expand = (n, from) => T.run(expansion, 'seedShop', { k:'plot', n, from }, env);
assert.equal(G.FARM_MAX, 20);
assert.equal(expand(4, 4).n, 8);
assert.equal(expansion.energy, 170000);
assert.equal(expansion.items.g_core, 50);
assert.equal(expand(1, 7).ok, false);
expansion.items.g_core = 4;
assert.equal(expand(1, 8).ok, false);
assert.equal(expansion.energy, 170000);
expansion.items.g_core = 50;
assert.equal(expand(4, 8).n, 12);
assert.equal(expansion.energy, 24000);
assert.equal(expansion.items.g_core, 0);
assert.deepEqual(copy(expansion.farm.plots[0]), oldCrop);
assert.equal(expand(1, 12).ok, false);
assert.equal(T.run(expansion, 'farm', { a:'plant', i:12, seed:'s_herb' }, env).ok, false);
assert.equal(G.farmView(expansion, now).plots.length, 12);
console.log('PASS 20-plot layout, expansion to 12, unlock prices and crystal gate, and original plots');

for (const seed of G.SEED_SHOP) {
  const field = careAccount();
  field.items[seed] = 4;
  const rolls = [.99999,0,.2];
  assert(T.run(field,'farm',{a:'plantAll',seed},{...env,rand:()=>rolls.shift() ?? .5}).ok);
  assert.deepEqual(Array.from(field.farm.plots,p=>p.baseYield),[60,40,44,50]);
  assert.equal(G.farmStealFrom(field,0,'visitor',20,now+8*hour).n,6);
  assert.equal(action(field,'farm',{a:'harvest',i:0},8*hour).n,54);
}
const buyingDisabled = careAccount();
buyingDisabled.items = {};
buyingDisabled.farm = {plots:[],assist:{garden:true,sow:{u:3,seed:'s_herb',buy:true},charge:{}}};
action(buyingDisabled,'farm',{a:'care'},0);
assert.equal(buyingDisabled.energy,1000);
assert(!buyingDisabled.farm.plots.some(Boolean));
assert(action(buyingDisabled,'farm',{a:'helper',job:'sow',from:3,u:3,seed:'s_herb',buy:true},0).ok);
assert(!('buy' in buyingDisabled.farm.assist.sow));
assert(action(buyingDisabled,'seedShop',{k:'s_herb',n:1},0).ok);
assert.equal(buyingDisabled.farm.plots[0].baseYield,50);
assert.equal(buyingDisabled.energy,900);

const lucky = careAccount();
const fire = ctx.ACC.newMon(lucky,'firemouse',5,env);
const fate = ctx.ACC.newMon(lucky,'fate',5,env);
lucky.farm = {plots:[{seed:'s_rice',t:now-13*hour},{seed:'s_herb',t:now-9*hour,baseYield:60,fertilized:true,st:5}],
  assist:{garden:true,fertilize:{u:fire.u},harvest:{u:fate.u},charge:{[fate.u]:{ms:0,restAt:null}}}};
const highest = Math.max(ctx.LIFE.level(fire,'luck'),ctx.LIFE.level(fate,'luck'))/10;
const withLuck = T.run(lucky,'farm',{a:'harvest',i:0},{...env,rand:()=>highest-.001});
assert.equal(withLuck.n,500); assert.equal(withLuck.doubled,true);
const aboveLuck = T.run(lucky,'farm',{a:'harvest',i:1},{...env,rand:()=>highest+.001});
assert.equal(aboveLuck.n,85); assert.equal(aboveLuck.doubled,false);
const buyback = careAccount();
buyback.items = { c_herb:3,c_exp:2,c_flower:7,c_rice:4 };
for (const k of G.FARM_BUYBACK) {
  assert.equal(action(buyback,'seedShop',{a:'sell',k,n:2},0).energy,10);
  assert(!action(buyback,'seedShop',{a:'sell',k,n:10},0).ok);
  assert(!action(buyback,'seedShop',{a:'sell',k,n:0.5},0).ok);
}
assert(!action(buyback,'seedShop',{a:'sell',k:'c_rice',n:1},0).ok);
assert.equal(buyback.energy,1030);
assert.deepEqual(buyback.items,{c_herb:1,c_exp:0,c_flower:5,c_rice:4});
console.log('PASS variable yield, passive garden luck, retired auto-purchases and crop buyback');
console.log('PASS farm rules: maturity, once per round, half retained, conservation, seeds, quota, Beijing midnight, replay, invalid input');
