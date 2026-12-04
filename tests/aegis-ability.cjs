'use strict';
const assert=require('node:assert/strict'),E=require('../server/tx').engine(),copy=x=>JSON.parse(JSON.stringify(x));
function battle(ids=['aegis','leaf'],foes=['leaf','aegis']){E.RNG=()=>.5;const S=E.newBattle(ids.map(id=>({id,lv:100,moves:['扔石块']})),foes.map(id=>({id,lv:100,moves:['扔石块']})));for(const sd of S.sides)for(const m of sd.team)m.hp=m.maxhp=10000;return S;}
const mon=(S,i=0)=>E.act(S,i),incoming=m=>E.statSheet(m,null).find(r=>r.k==='受到伤害').v;
assert.equal(E.SPMAP.aegis.ability.d,'登场首回合受到的伤害减免40%');
// Opening guard covers every hit, physical/special attacks, fixed/status damage and survives serialization.
for(const side of [0,1]){
 let S=battle(['aegis'],['aegis']);assert(E.aegisGuardActive(mon(S,side)));assert.equal(incoming(mon(S,side)),'×0.6');assert(E.abilityLive(mon(S,side),mon(S,1-side)).startsWith('生效中'));
 S=copy(S);const m=mon(S,side);for(let n=0;n<3;n++)assert.equal(E.applyDamage(S,[],side,100,1-side,{}),60);assert.equal(E.loseHp(S,[],side,100,'中毒造成伤害',true),60);assert.equal(E.loseHp(S,[],side,100,'主动消耗',true,{cost:true}),100);
 for(const name of ['扔石块','原力光线']){const raw=E.calcDamage(mon(S,1-side),m,E.M[name],true,false).dmg,hp=m.hp;E.useMove(S,[],1-side,E.M[name],-1);assert.equal(hp-m.hp,Math.floor(raw*.6));}
 const fixed=E.M['迷之微笑'];assert(E.fixedAmount(mon(S,1-side),m,fixed,true)>0);assert.equal(E.estAttack(mon(S,1-side),m,fixed),E.fixedAmount(mon(S,1-side),m,fixed,true)*.6*E.hitChance(mon(S,1-side),m,fixed));
 E.resolveTurn(S,[{kind:'pass'},{kind:'pass'}]);assert(!E.aegisGuardActive(m));assert.equal(incoming(m),'×1');assert(E.abilityLive(m,mon(S,1-side)).startsWith('已结束'));assert.equal(E.applyDamage(S,[],side,100,1-side,{}),100);
}
// All end-of-turn hits on both sides are reduced before the guard expires, without side-order bias.
let S=battle(['aegis'],['aegis']);for(const sd of S.sides){const m=sd.team[0];m.tm.tcloud=1;m.maxhp=1600;m.st['中毒']=1;}E.resolveTurn(S,[{kind:'pass'},{kind:'pass'}]);assert.equal(mon(S).hp,9880);assert.equal(mon(S,1).hp,9880);assert(!E.aegisGuardActive(mon(S)));assert(!E.aegisGuardActive(mon(S,1)));
// Voluntary entry protects the switch turn; returning after another recall grants a fresh first turn.
S=battle(['leaf','aegis'],['leaf']);const bench=S.sides[0].team[1];assert(!E.aegisGuardActive(bench));let raw=E.calcDamage(mon(S,1),bench,E.M['扔石块'],true,false).dmg;E.resolveTurn(S,[{kind:'switch',to:1},{kind:'move',i:0}]);assert.equal(10000-bench.hp,Math.floor(raw*.6));assert(!E.aegisGuardActive(bench));E.resolveTurn(S,[{kind:'switch',to:0},{kind:'pass'}]);const hp=bench.hp;E.resolveTurn(S,[{kind:'switch',to:1},{kind:'move',i:0}]);assert.equal(hp-bench.hp,Math.floor(raw*.6));
// Forced replacement happens after expiry, so its guard remains for the next playable turn.
S=battle(['leaf'],['leaf','aegis']);mon(S,1).hp=1;E.resolveTurn(S,[{kind:'move',i:0},{kind:'pass'}]);assert.equal(S.sides[1].active,1);assert(E.aegisGuardActive(mon(S,1)));raw=E.calcDamage(mon(S),mon(S,1),E.M['扔石块'],true,false).dmg;E.resolveTurn(S,[{kind:'move',i:0},{kind:'pass'}]);assert.equal(10000-mon(S,1).hp,Math.floor(raw*.6));assert(!E.aegisGuardActive(mon(S,1)));
// Damage reductions stack once; intentional HP costs bypass the passive.
S=battle();mon(S).tm.highland=5;assert.equal(E.applyDamage(S,[],0,100,1,{}),51);assert.equal(E.loseHp(S,[],0,100,'中毒',true),51);assert.equal(E.applyDamage(S,[],0,100,0,{cost:true}),100);
assert(E.aegisGuardActive(mon(E.newTraining({id:'aegis',moves:['扔石块']},100,100))));
console.log('PASS aegis first-entry 40% guard: both sides, multi-hit/physical/special/fixed/status damage, full round-end coverage, expiry/reentry/forced replacement, persistence, cost bypass, AI estimates and live stats');
