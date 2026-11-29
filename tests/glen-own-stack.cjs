'use strict';
const assert=require('node:assert/strict'),E=require('../server/tx').engine(),copy=x=>JSON.parse(JSON.stringify(x));
function setup(){const S=E.newBattle([{id:'glen',lv:100,moves:['孤王之傲','投掷顽石','高地之王','碎震裂踢']}],[{id:'leaf',lv:100,moves:['扔石块','原力光线']}]);for(const sd of S.sides)for(const m of sd.team)m.hp=m.maxhp=20000;E.RNG=()=>.5;return S;}
const mon=(S,i=0)=>E.act(S,i),use=(S,n,i=0)=>E.useMove(S,[],i,E.M[n],-1);
for(const roll of [.1,.9]){const S=setup();E.RNG=()=>roll;use(S,'高地之王');assert.deepEqual(copy(mon(S).fx.glenHits),{phys:0,spec:0,self:1});use(S,'高地之王');use(S,'高地之王');assert(!mon(S).fx.glenHits);assert.equal(mon(S).stages.def,roll<.5?1:0);assert.equal(mon(S).stages.spd,roll<.5?0:1);}
let S=setup();use(S,'扔石块',1);use(S,'高地之王');use(S,'高地之王');assert.equal(mon(S).stages.def,1);assert.equal(mon(S).stages.spd,0);assert(!mon(S).fx.glenHits);
S=setup();use(S,'原力光线',1);use(S,'高地之王');use(S,'高地之王');assert.equal(mon(S).stages.spd,1);assert.equal(mon(S).stages.def,0);
S=setup();use(S,'投掷顽石');assert.equal(mon(S).fx.glenHits.self,1);assert.equal(mon(S).moves[1].pp,mon(S).moves[1].max); // -1 means an isolated test action, not spending a configured slot.
S=setup();mon(S).st['睡眠']=3;use(S,'高地之王');assert(!mon(S).fx.glenHits);delete mon(S).st['睡眠'];mon(S).moves[0].pp=0;E.useMove(S,[],0,E.M['孤王之傲'],0);assert(!mon(S).fx.glenHits);
S=setup();mon(S,1).stages.eva=6;mon(S).stages.acc=-6;E.RNG=()=>.99;use(S,'投掷顽石');assert.equal(mon(S).fx.glenHits.self,1); // A real skill use counts even when the attack misses.
S=setup();use(S,'高地之王');use(S,'高地之王');const replay=copy(S);E.RNG=()=>.2;use(S,'高地之王');E.RNG=()=>.2;use(replay,'高地之王');assert.deepEqual(copy(S),copy(replay));const chip=E.snap(replay).sides[0].chips.find(c=>c.h&&c.h.includes('孤傲'));assert(chip.d.includes('未受击则随机'));
console.log('PASS glen own stacks: all actual skill uses count once, incoming type remains adaptive, no-hit random branches, multi-hit once, misses versus no PP/control, and deterministic replay');
