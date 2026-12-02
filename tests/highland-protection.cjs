'use strict';
const assert=require('node:assert/strict'),E=require('../server/tx').engine(),copy=x=>JSON.parse(JSON.stringify(x));
function battle(){const S=E.newBattle([{id:'barlow',lv:100,moves:['纯化','净化之焰','海啸','火灵炸弹']}],[{id:'glen',lv:100,moves:['高地之王']},{id:'leaf',lv:100,moves:['撞击']}]);for(const sd of S.sides)for(const m of sd.team){m.maxhp=10000;m.hp=5000;}E.RNG=()=>.5;return S;}
const mon=(S,i=1)=>E.act(S,i),high=S=>E.doStatus(S,[],1,E.M['高地之王']);
for(const side of[0,1]){const S=battle(),m=mon(S,side);m.tm.highland=5;E.STG.forEach((k,i)=>m.stages[k]=i%2?-2:3);const before=copy(m.stages),ev=[];assert.equal(E.clearUps(S,ev,side),0);assert.deepEqual(copy(m.stages),before);assert(ev.some(e=>e.text&&e.text.includes('高地之王'))||JSON.stringify(ev).includes('高地之王'));delete m.tm.highland;assert.equal(E.clearUps(S,[],side),12);E.STG.forEach((k,i)=>assert.equal(m.stages[k],i%2?-2:0));}
for(const name of['净化之焰','海啸','巨龙之吼','火鸡冲锋','纯化']){const S=battle();high(S);mon(S).stages.atk=2;mon(S).stages.spe=3;mon(S,0).st['烧伤']=2;E.RNG=()=>.1;const ev=[];if(name==='净化之焰')E.doStatus(S,ev,0,E.M[name]);else E.useMove(S,ev,0,E.M[name],-1);assert.equal(mon(S).stages.atk,2,name);assert.equal(mon(S).stages.spe,3,name);assert.equal(mon(S,0).hp,5000,name+' must not heal without dispelling');if(name==='净化之焰')assert(!mon(S,0).st['烧伤']);}
{ const S=battle();high(S);mon(S).stages.def=3;const ev=[];E.useMove(S,ev,0,E.M['迅捷刺击'],-1);assert.equal(mon(S).stages.def,3);assert(!JSON.stringify(ev).includes('迅捷刺击清空了')); }
// The delayed bomb adds fixed damage only for stages actually removed.
for(const protection of['highland','pureField',null]){const S=battle();mon(S).stages.atk=2;if(protection)mon(S).tm[protection]=5;E.useMove(S,[],0,E.M['火灵炸弹'],-1);S.turn=2;const hp=mon(S).hp,ev=[];E.bombTick(S,ev);assert(mon(S).hp<hp);assert.equal(mon(S).stages.atk,protection?2:0);assert.equal(JSON.stringify(ev).includes('火灵炸弹清除了'),!protection);}
// Critical hits keep their bonus damage, but cannot lower protected defenses.
for(const target of[0,1])for(const cat of['物攻','特攻'])for(const hits of[1,3])for(const protected_ of[false,true]){
  const S=battle(),t=mon(S,target),from=1-target,key=cat==='物攻'?'def':'spd';t.abil={n:'无',d:''};t.stages.def=t.stages.spd=3;if(protected_)t.tm.highland=5;
  const before=t.hp,ev=[],mv={...E.M['撞击'],cat,alwaysCrit:true,...(hits===3?{hits:[3,3]}:{})};E.useMove(S,ev,from,mv,-1);
  assert(t.hp<before);assert.equal(ev.filter(e=>e.t==='hit'&&e.side===target&&e.crit).length,hits);assert.equal(t.stages[key],protected_?3:3-hits);assert.equal(t.stages[key==='def'?'spd':'def'],3);
}
for(const target of[0,1])for(const cat of['物攻','特攻'])for(const protected_ of[false,true]){
  const S=battle(),t=mon(S,target),from=1-target,key=cat==='物攻'?'def':'spd';t.abil={n:'无',d:''};t.stages.def=t.stages.spd=3;if(protected_)t.tm.highland=5;
  E.useMove(S,[],from,{...E.M['爆燃炸弹'],cat,alwaysCrit:true},-1);S.turn=2;const ev=[],hp=t.hp;E.bombTick(S,ev);
  assert(t.hp<hp);assert(ev.some(e=>e.t==='hit'&&e.side===target&&e.crit));assert.equal(t.stages[key],protected_?3:2);assert.equal(t.stages[key==='def'?'spd':'def'],3);
}
for(const cat of['物攻','特攻']){
  const S=battle();high(S);mon(S).abil={n:'无',d:''};mon(S).stages.def=mon(S).stages.spd=3;const R=JSON.parse(E.battleJSON(S,S)),before=mon(S).hp;
  E.RNG=()=>.5;E.useMove(S,[],0,{...E.M['撞击'],cat},-1);E.RNG=()=>.5;E.useMove(R,[],0,{...E.M['撞击'],cat,alwaysCrit:true},-1);
  assert(before-mon(R).hp>before-mon(S).hp);assert.equal(mon(R).stages.def,3);assert.equal(mon(R).stages.spd,3);
}
// Protection lasts through its final active turn, then dispelling works again.
let S=battle();high(S);mon(S).stages.atk=2;mon(S).tm.highland=1;assert.equal(E.clearUps(S,[],1),0);E.endOfTurn(S,[]);assert.equal(E.clearUps(S,[],1),2);
S=battle();high(S);mon(S).stages.atk=2;E.doSwitch(S,[],1,1,false);E.doSwitch(S,[],1,0,false);assert(!mon(S).tm.highland);mon(S).stages.atk=2;assert.equal(E.clearUps(S,[],1),2);
S=battle();high(S);mon(S).stages.atk=2;mon(S).stages.spa=-2;E.changeStages(S,[],1,{atk:-1,spa:1},0);assert.equal(mon(S).stages.atk,2);assert.equal(mon(S).stages.spa,-1);
// AI sees no dispel value in protected boosts, but still values normal damage.
S=battle();high(S);const noBoost=E.scoreMove(S,mon(S,0),mon(S),E.M['净化之焰']);mon(S).stages.atk=6;assert.equal(E.scoreMove(S,mon(S,0),mon(S),E.M['净化之焰']),noBoost);delete mon(S).tm.highland;assert(E.scoreMove(S,mon(S,0),mon(S),E.M['净化之焰'])>noBoost);
// Protection and its zero-removal result survive serialized replay.
S=battle();high(S);mon(S).stages.atk=3;const R=JSON.parse(E.battleJSON(S,S));assert.equal(E.clearUps(R,[],1),0);assert.equal(mon(R).stages.atk,3);
console.log('PASS Highland protects all boosted stages from direct/status/attack dispels, no unearned Purify healing or bomb damage, physical/special critical single/multi-hit/bomb protection on both sides, critical bonus damage, duration/switch expiry, AI and serialized replay');
