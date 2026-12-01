'use strict';
const assert=require('node:assert/strict'),E=require('../server/tx').engine(),copy=x=>JSON.parse(JSON.stringify(x));
const env={now:Date.parse('2026-12-01T08:00:00Z'),rand:()=>.4};
function fixture(){const a={mons:[],next:1,items:{},teams:[[]],active:0};E.ACC.newMon(a,'glen',60,env);a.mons[0].ev={hp:100,atk:200};a.mons[0].evFree=450;return a;}
function run(a,values,u=1){return E.TX.run(a,'evBatch',{u,values},env);}
function reject(values){const a=fixture(),before=copy(a);assert.equal(run(a,values).ok,false,JSON.stringify(values));assert.deepEqual(copy(a),before);}
for(const v of[null,[],0,{}, {atk:-1},{hp:201},{atk:101},{spe:1.2},{spe:'10'},{spe:NaN},{spe:Infinity},{spe:true},{unknown:10},{spe:300,def:151}])reject(v);
let a=fixture();const before=copy(a);assert(!run(a,{hp:1},999).ok);assert.deepEqual(copy(a),before);
a=fixture();const replay=copy(a),values={hp:200,atk:100,def:100,spa:10,spd:20,spe:20};const r=run(a,values);assert(r.ok);assert.equal(r.d,450);assert.equal(a.mons[0].evFree,0);assert.equal(E.ACC.evSum(a.mons[0]),750);assert.equal(a.mons[0].ev.hp,300);assert(run(replay,values).ok);assert.deepEqual(copy(a),copy(replay));const committed=copy(a);assert(!run(a,{spe:1}).ok);assert.deepEqual(copy(a),committed);
a=fixture();a.mons[0].evFree=9;assert(!run(a,{def:10}).ok);assert.equal(a.mons[0].evFree,9);assert.equal(a.mons[0].ev.def,undefined);assert(run(a,{def:9}).ok);assert.equal(a.mons[0].ev.def,9);
a=fixture();delete a.mons[0].ev;assert(run(a,{spe:10}).ok);assert.equal(a.mons[0].ev.spe,10);assert.equal(a.mons[0].evFree,440);
a=fixture();assert(E.TX.run(a,'ev',{u:1,k:'spe',d:10},env).ok);assert.equal(a.mons[0].ev.spe,10);
console.log('PASS atomic six-stat learning-point allocation: validation without mutation, individual/total/free caps, missing EV storage, legacy single-stat allocation and replay');
