'use strict';
const assert=require('node:assert/strict'),E=require('../server/tx').engine();
const now=Date.parse('2026-11-22T05:00:00Z'),env={now,rand:()=>0},copy=x=>JSON.parse(JSON.stringify(x));
function account(open=true){const a={name:'圣诞旅人',next:1,exp:0,energy:0,mons:[],teams:[[]],active:0,items:{},story:{}};if(open)for(const k of ['school','river','jiuquan'])a.story[k]={done:true};return a;}
let a=account(false);for(const args of [{a:'visit'},{a:'claim',id:'hello'},{a:'all'},{a:'buy',id:'cap1',n:1}])assert.equal(E.TX.run(a,'christmas',args,env).ok,false);
a=account();const before=copy(a);E.CHRISTMAS.read(a,now);assert.deepEqual(a,before);
assert.equal(E.TX.run(a,'christmas',{a:'claim',id:'hello'},env).ok,false);
assert(E.TX.run(a,'signin',{},env).ok);assert.equal(E.CHRISTMAS.read(a,now).progress.signin,1);
assert(E.CHRISTMAS.sceneOpen(a,0));assert(!E.CHRISTMAS.sceneOpen(a,1));assert(!E.CHRISTMAS.sceneOpen(a,2));
assert(E.TX.run(a,'christmas',{a:'door'},env).needsBarlow);
const barlow=E.ACC.newMon(a,'barlow',5,env);assert(E.TX.run(a,'christmas',{a:'door'},env).needsBarlow); // warehouse is insufficient
assert.equal(E.TX.run(a,'christmas',{a:'shopHint'},env).ok,false);
a.teams[0]=[barlow.u];assert(E.TX.run(a,'christmas',{a:'door'},env).cabinOpen);assert.equal(a.mons.length,1);assert(E.CHRISTMAS.sceneOpen(a,1));assert(!E.CHRISTMAS.sceneOpen(a,2));
assert(E.TX.run(a,'christmas',{a:'cabinIntro'},env).ok);assert(E.TX.run(a,'christmas',{a:'visit'},env).ok);
E.QST.pveHits(a,'wild',{downs:1,res:'win'},now);
assert(E.TX.run(a,'christmas',{a:'claim',id:'hello'},env).ok);assert.equal(a.items.xmasBell,1);assert.equal(a.items.xmasCandy,8);
assert(E.TX.run(a,'christmas',{a:'claim',id:'hello'},env).already);assert.equal(a.items.xmasCandy,8);
assert.equal(E.TX.run(a,'christmas',{a:'all'},env).ok,false);
E.QST.pveHits(a,'wild',{downs:3,res:'win'},now);E.QST.pveHits(a,'wild',{downs:1,res:'win'},now);
assert(E.CHRISTMAS.TASKS.every(t=>(a.christmas.progress[t.id]||0)>=t.n));
assert(E.TX.run(a,'christmas',{a:'all'},env).ok);assert(E.TX.run(a,'christmas',{a:'all'},env).already);
for(const t of E.CHRISTMAS.TASKS)assert(E.TX.run(a,'christmas',{a:'claim',id:t.id},env).ok);
assert.equal(a.items.xmasBell,7);assert.equal(a.items.xmasCandy,70);assert.equal(a.items.g_core,2);
assert(E.TX.run(a,'christmas',{a:'shopHint'},env).ok);assert(E.CHRISTMAS.sceneOpen(a,2));assert.equal(E.TX.run(a,'christmas',{a:'buy',id:'cap1',n:1},env).ok,false);assert(E.TX.run(a,'christmas',{a:'shopIntro'},env).ok);
let r=E.TX.run(a,'christmas',{a:'buy',id:'cap1',n:4},env);assert(r.ok);assert.equal(a.items.cap1,4);assert.equal(a.items.xmasCandy,50);
r=E.TX.run(a,'christmas',{a:'buy',id:'formDev',n:1},env);assert(r.ok);assert.equal(a.items.formDev,1);assert.equal(a.items.xmasBell,1);
for(const n of [0,-1,1.5,'2',null,Infinity,1000]){const b=copy(a);assert.equal(E.TX.run(a,'christmas',{a:'buy',id:'formDev',n},env).ok,false);assert.deepEqual(copy(a),b);}
const b=copy(a);assert.equal(E.TX.run(a,'christmas',{a:'buy',id:'formDev',n:1},env).ok,false);assert.deepEqual(copy(a),b);
assert.equal(E.TX.run(a,'christmas',{a:'buy',id:'not-an-item',n:1},env).ok,false);
// Currencies persist across days, tasks and all-complete rewards reset at Beijing midnight.
const next=Date.parse('2026-11-22T16:00:00Z');assert.equal(E.CHRISTMAS.read(a,next).day,'2026-11-23');assert.equal(E.CHRISTMAS.read(a,next).all,false);assert.equal(a.items.xmasCandy,50);assert(E.CHRISTMAS.sceneOpen(a,1));assert(E.CHRISTMAS.sceneOpen(a,2));
assert.equal(E.TX.run(a,'christmas',{a:'all'},{...env,now:next}).ok,false);assert.equal(E.TX.run(a,'christmas',{a:'claim',id:'wild'},{...env,now:next}).ok,false);
// Claim reminders include task rewards and the unclaimed all-complete pack.
let badge=account();badge.christmasStory={cabinOpen:true,cabinIntro:true};
assert(!E.CHRISTMAS.claimable(badge,now));E.CHRISTMAS.hit(badge,'wildWin',1,now);assert(E.CHRISTMAS.claimable(badge,now));
assert(E.TX.run(badge,'christmas',{a:'claim',id:'hello'},env).ok);assert(!E.CHRISTMAS.claimable(badge,now));
for(const t of E.CHRISTMAS.TASKS){badge.christmas.progress[t.id]=t.n;badge.christmas.claimed[t.id]=true;}
assert(E.CHRISTMAS.claimable(badge,now));badge.christmas.all=true;assert(!E.CHRISTMAS.claimable(badge,now));assert(!E.CHRISTMAS.claimable(badge,next));
const locked=copy(badge);locked.items.xmasBell=2;assert(!E.TX.run(locked,'christmas',{a:'buy',id:'tree',n:1},env).ok);assert(!E.TX.run(locked,'christmas',{a:'giftBuy',id:'tree',n:1},env).ok);
const exchange=(acc,id,n)=>E.TX.run(acc,'christmas',{a:'buy',id,n},env);
assert(!exchange(locked,'bellCandy',1).ok);
const buyer=copy(a);buyer.items.xmasBell=3;buyer.items.xmasCandy=0;buyer.energy=17;
assert.equal(exchange(buyer,'bellCandy',3).count,60);
assert.equal(buyer.items.xmasBell,0);assert.equal(buyer.items.xmasCandy,60);
assert.equal(exchange(buyer,'candyEnergy',12).count,1200);
assert.equal(buyer.energy,1217);assert.equal(buyer.items.energy,undefined);assert.equal(buyer.items.xmasCandy,48);
const balances=copy(buyer);
assert(!exchange(buyer,'bellCandy',1).ok);assert(!exchange(buyer,'candyEnergy',49).ok);
assert(!exchange(buyer,'candyEnergy',1.5).ok);assert(!exchange(buyer,'candyEnergy',1000).ok);
assert.deepEqual(buyer,balances);

const materials = ['earthShard', 'floraJade', 'kbDrop', 'ppAsh', 'ltOrb', 'whFrost'];
for (const k of materials) {
 const before=buyer.items[k]||0;
 assert(!exchange(locked,k,1).ok);
 const order=exchange(buyer,k,5);
 assert.equal(order.count,5);
 assert.equal(order.coin,'xmasCandy');
 assert.equal(order.cost,5);
 assert.equal(buyer.items[k],before+5);
}
assert.equal(buyer.items.xmasCandy,18);
assert(!exchange(buyer,'earthShard',19).ok);
assert.equal(buyer.items.earthShard,5);

assert.equal(E.SUMMON.FRIEND_POOL.reduce((sum,p)=>sum+p.w,0),1000);
for (const [roll,qty] of [[.724999,0],[.725,50],[.774999,50],[.775,0]]) {
 const friend=account();
 friend.items.fPt=100;
 const result=E.TX.run(friend,'summon',{pool:'friend',n:1},{now,rand:()=>roll});
 assert(result.ok);
 assert.equal(friend.items.fPt,0);
 assert.equal(friend.items.earthShard||0,qty);
 assert.equal(result.list[0].items.earthShard||0,qty);
}
const free=account();
const ten=E.TX.run(free,'summon',{pool:'friend',n:10,free:true},{now,rand:()=>.75});
assert.equal(ten.list.length,10);
assert.equal(free.items.earthShard,500);
assert(!E.TX.run(free,'summon',{pool:'friend',n:10,free:true},env).ok);
assert.equal(free.items.earthShard,500);
console.log('PASS Christmas unlocks, candy materials, bulk exchanges, and both paid and free friendship summons');
