'use strict';
const assert=require('node:assert/strict'),E=require('../server/tx').engine(),copy=x=>JSON.parse(JSON.stringify(x)),env={now:Date.parse('2026-12-05T00:00:00Z'),rand:()=>.5};
for(const [sid,item] of [['moon','moonStone'],['bone','boneDust']]){
 const a={v:1,next:1,mons:[],teams:[[]],active:0,items:{[item]:2000},story:{}},m=E.ACC.newMon(a,sid,70,env);
 assert.equal(E.GROW.capNext(m).k,'earthShard');
 const before=copy(a);assert(!E.TX.run(a,'lvcap',{u:m.u},env).ok);assert.deepEqual(copy(a),before);
 a.items.earthShard=1500;
 for(const lv of [75,80]){assert(E.TX.run(a,'lvcap',{u:m.u},env).ok);assert.equal(m.lvCap,lv);}
 assert.equal(a.items.earthShard,500);assert.equal(a.items[item],2000);
 const missingGrail=copy(a);assert(!E.TX.run(a,'lvcap',{u:m.u},env).ok);assert.deepEqual(copy(a),missingGrail);
 a.items.grail=1;assert(E.TX.run(a,'lvcap',{u:m.u},env).ok);assert.equal(m.lvCap,82);assert.equal(a.items.earthShard,0);assert.equal(a.items.grail,0);
 assert(E.TX.run(a,'mitem',{u:m.u,k:item,n:2},env).ok);assert.equal(m.hl.length,2);assert.equal(a.items[item],1800);
 a.items.earthShard=500;a.items.grail=1;assert(E.TX.run(a,'lvcap',{u:m.u},env).ok);assert.equal(m.lvCap,84);
 assert(!E.TX.run(a,'mitem',{u:m.u,k:'earthShard'},env).ok);
 assert(E.GROW.USE_ITEMS[item].sd.includes('等级上限突破使用地球元素'));
}
console.log('PASS Moon/Bone Earth-element caps at 75/80/82+, atomic shortage handling, grail requirements, preserved caps and original hidden-skill materials');
