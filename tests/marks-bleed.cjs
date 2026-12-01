'use strict';
const assert=require('node:assert/strict'),E=require('../server/tx').engine(),copy=x=>JSON.parse(JSON.stringify(x));
const mon=(S,i=0)=>E.act(S,i);
function battle(id='leaf',foe='gorgon') { const S=E.newBattle([{id,lv:100,moves:['撞击']},{id:'leaf',lv:100,moves:['撞击']}],[{id:foe,lv:100,moves:['撞击']},{id:'leaf',lv:100,moves:['撞击']}]);for(const sd of S.sides)for(const m of sd.team)m.hp=m.maxhp=10000;E.RNG=()=>.5;return S; }
let S=battle();for(const turns of[2,4,3])E.addStatus(S,[],1,'流血',turns,0);assert.equal(mon(S,1).fx.bleed,3);assert.equal(mon(S,1).st['流血'],4);
let before=mon(S,1).hp;E.endOfTurn(S,[]);assert.equal(before-mon(S,1).hp,120);assert.equal(mon(S,1).st['流血'],3);
const bleed=E.snap(S).sides[1].chips.find(c=>c.t.startsWith('流血'));assert(bleed.t.includes('×3'));assert(bleed.d.includes('120'));assert(!bleed.k.includes('mark'));assert(bleed.d.startsWith('【异常状态】'));
E.doSwitch(S,[],1,1,false);E.doSwitch(S,[],1,0,false);assert(!mon(S,1).st['流血']);assert(!mon(S,1).fx.bleed);
S=battle();E.addStatus(S,[],1,'流血',1,0);E.endOfTurn(S,[]);assert(!mon(S,1).st['流血']);assert(!mon(S,1).fx.bleed);E.addStatus(S,[],1,'流血',2,0);assert.equal(mon(S,1).fx.bleed,1);
for(const boss of[{noStatus:1},{immortal:1}]){S=battle();mon(S,1).boss=boss;E.addStatus(S,[],1,'流血',3,0);assert(!mon(S,1).st['流血']);assert(!mon(S,1).fx.bleed);}
S=battle('leaf','aegis');E.addStatus(S,[],1,'流血',3,0);assert(!mon(S,1).st['流血']);
S=battle();mon(S,1).tm.reflect=2;E.addStatus(S,[],1,'流血',3,0);assert.equal(mon(S).fx.bleed,1);assert(!mon(S,1).st['流血']);
for(const [r,damage,tier]of[[.2,96,'I'],[.4,72,'II'],[.6,48,'III']]){S=battle();mon(S,1).boss={stRes:r};for(let i=0;i<3;i++)E.addStatus(S,[],1,'流血',4,0);before=mon(S,1).hp;E.endOfTurn(S,[]);assert.equal(before-mon(S,1).hp,damage);assert.equal(E.bossFxName(E.BOSS_FX.find(f=>f.k==='stRes'),mon(S,1)),'异常抗性'+tier);assert.equal(E.loseHp(S,[],1,100,'凋零之蚀'),100);assert.equal(E.loseHp(S,[],1,100,'固定伤害'),100);}
S=battle();mon(S,1).boss={eSt:.5};E.addStatus(S,[],1,'流血',4,0);E.addStatus(S,[],1,'流血',4,0);assert.equal(mon(S,1).st['流血'],2);
// Every registered mark survives its owner's replacement and is classified separately.
for(const def of E.BATTLE_MARKS){S=battle();const m=mon(S);if(def.bag)m[def.bag]=m[def.bag]||{};const bag=def.bag?m[def.bag]:m;bag[def.key]=def.key==='fracture'?{total:61,elapsed:1}:def.key==='odoForm'?'atk':1;const value=copy(bag[def.key]);E.doSwitch(S,[],0,1,false);assert.deepEqual(copy(bag[def.key]),value,def.key);E.doSwitch(S,[],0,0,false);const chip=E.snap(S).sides[0].chips.find(c=>c.k.includes('mark')&&c.d.startsWith('【印记】')&&(c.h.includes(def.n)||(def.labels||[]).some(n=>c.h.includes(n))));assert(chip,def.key);assert(!/换下场|战斗结束|命运标记|正面印记|负面印记/.test(chip.d),chip.d);assert(!E.hasStatus(m),def.key);}
S=battle('glen');E.useMove(S,[],0,E.M['破石之蹄'],-1);assert(mon(S,1).perm.stoneMark);E.doSwitch(S,[],1,1,false);E.doSwitch(S,[],1,0,false);assert.equal(E.movePower(mon(S),mon(S,1),E.M['破石之蹄']),120);
S=battle();mon(S).fx.stoneMark=true;E.doSwitch(S,[],0,1,false);E.doSwitch(S,[],0,0,false);assert(mon(S).perm.stoneMark);assert(!mon(S).fx.stoneMark);
S=battle();mon(S).fx.fracture={total:61,elapsed:1};before=mon(S).hp;E.doSwitch(S,[],0,1,false);for(let i=0;i<3;i++)E.endOfTurn(S,[]);assert.equal(S.sides[0].team[0].hp,before);assert.deepEqual(copy(S.sides[0].team[0].fx.fracture),{total:61,elapsed:1});E.doSwitch(S,[],0,0,false);before=mon(S).hp;E.endOfTurn(S,[]);assert.equal(before-mon(S).hp,20);assert.equal(mon(S).fx.fracture.elapsed,2);
// Purity removes one of every negative mark from living bench allies only.
S=battle();S.sides[0].team[1].id='barlow';const outgoing=mon(S);for(const def of E.BATTLE_MARKS){if(def.bag)outgoing[def.bag]=outgoing[def.bag]||{};const bag=def.bag?outgoing[def.bag]:outgoing;bag[def.key]=def.key==='fracture'?{total:61,elapsed:0}:def.key==='odoForm'?'atk':def.stack===false?true:2;}E.doSwitch(S,[],0,1,false);
for(const def of E.BATTLE_MARKS)assert.equal(E.markCount(outgoing,def),def.negative?(def.stack===false?0:1):(def.stack===false?1:2),def.key);
assert(!outgoing.fx.fracture);assert(!outgoing.perm.stoneMark);
// Bone's passive has a strict 50% roll, 2–4 turns, ignores automatic followups.
assert.equal(E.SPMAP.bone.ability.n,'利骨');
for(const [roll,duration,turns]of[[0,0,2],[.4999,.999,4],[.5,0,0],[.999,0,0]]){S=battle('bone');let n=0;E.RNG=()=>n++===0?roll:duration;E.boneBleed(S,[],0,false);assert.equal(mon(S,1).st['流血']||0,turns);}
S=battle('bone');let rolls=0;E.RNG=()=>{rolls++;return 0;};E.boneBleed(S,[],0,true);assert.equal(rolls,0);assert(!mon(S,1).st['流血']);
S=battle('bone');E.RNG=()=>.1;E.useMove(S,[],0,{...E.M['撞击'],hits:[3,3]},-1);assert.equal(mon(S,1).fx.bleed,3);
S=battle('bone');E.RNG=()=>.99;E.useMove(S,[],0,{...E.M['撞击'],acc:1},-1);assert(!mon(S,1).st['流血']);
for(const name of['怒海疾刺','狂涛疾刃'])for(const first of[true,false]){S=battle('pede');S.turnActed[1]=!first;E.RNG=()=>.99;E.useMove(S,[],0,E.M[name],-1);assert.equal(mon(S,1).st['流血']||0,first?4:0,name);}
S=battle();mon(S,1).fx.fracture={total:61,elapsed:1};E.addStatus(S,[],1,'流血',4,0);const resumed=JSON.parse(E.battleJSON(S,S));for(let i=0;i<2;i++){E.RNG=()=>.5;const a=copy(E.resolveTurn(S,[{kind:'pass'},{kind:'pass'}]));E.RNG=()=>.5;const b=copy(E.resolveTurn(resumed,[{kind:'pass'},{kind:'pass'}]));assert.deepEqual(a,b);assert.deepEqual(JSON.parse(E.battleJSON(S,S)),JSON.parse(E.battleJSON(resumed,resumed)));}
for(const d of Object.values(E.ST_DESC))assert(d.startsWith('【异常状态】'));
console.log('PASS bleed40/stacks/expiry/reflection/immunity, resistance20/40/60, mark taxonomy and own switching, stone legacy migration, paused fracture pool, registry-driven purity, Bone50% active hits, Canctos first-only bleeding, deterministic serialization/replay');
