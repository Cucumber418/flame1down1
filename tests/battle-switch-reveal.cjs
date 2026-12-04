'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flame-switch-'));process.env.DATA_DIR=dir;
const E=require('../server/tx').engine(),P=require('../server/pvp'),copy=x=>JSON.parse(JSON.stringify(x));
function battle(){const S=E.newBattle([{id:'leaf',lv:100,moves:['飞叶刀','光合作用']},{id:'glen',lv:100,moves:['扔石块']}],[{id:'inkarm',lv:100,moves:['幽冥息','黑雾潮汐']},{id:'bali',lv:100,moves:['原力光线']}]);for(const sd of S.sides)for(const m of sd.team)m.hp=m.maxhp=5000;E.RNG=()=>.5;return S;}
const mon=(S,i=0)=>E.act(S,i),hasUse=(evs,i)=>evs.some(e=>e.t==='use'&&e.side===i),unchanged=(S,f)=>{const before=E.battleJSON(S,S);f();assert.equal(E.battleJSON(S,S),before);};
// A voluntary switch visibly enters before the locked attack, without a hidden phase or next-turn reveal.
let S=battle(),evs=E.resolveTurn(S,[{kind:'move',i:0},{kind:'switch',to:1}]);assert.equal(S.sides[1].active,1);assert(!S.hiddenEntry[1]);assert(hasUse(evs,0));const withdrawal=evs.find(e=>e.t==='withdraw');assert(withdrawal);assert(!withdrawal.snap.sides[1].fainted);assert.equal(withdrawal.snap.sides[1].id,'inkarm');assert(!withdrawal.snap.sides[1].concealed);const entry=evs.find(e=>e.t==='switch');assert.equal(entry.snap.sides[1].id,'bali');assert(!entry.snap.sides[1].concealed);assert(evs.indexOf(withdrawal)<evs.indexOf(entry));assert(evs.indexOf(entry)<evs.findIndex(e=>e.t==='use'));assert.equal(evs.find(e=>e.t==='use').snap.sides[1].id,'bali');
let mine,owner;unchanged(S,()=>{mine=E.battlePublic(S,{S,evs},0);owner=E.battlePublic(S,{S,evs},1);});
for(const v of [mine,owner]){assert.equal(v.S.sides[1].active,1);assert.equal(v.S.sides[1].team[1].id,'bali');assert(v.evs.every(e=>!e.snap.sides[1].concealed));assert(v.evs.some(e=>e.t==='text'&&e.text.includes('派出了【巴利海雅】')));}
assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].name,'巴利海雅');assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].previous,null);
S=copy(S);evs=E.resolveTurn(S,[{kind:'move',i:0},{kind:'move',i:0}]);assert(!evs.some(e=>e.t==='reveal'));
// Ranked rosters expose species/art/types only and remain available while the active replacement is masked.
S=battle();S.mode='rank';S.rankRoster=E.battleTeamRoster(S,1);const rankedRoster=copy(S.rankRoster);mon(S,1).hp=0;mon(S,1).fainted=true;evs=[];E.doSwitch(S,evs,1,1,false,true);let rankedView;unchanged(S,()=>{rankedView=E.battlePublic(S,{S,evs},0);});assert.deepEqual(copy(rankedView.S.rankRoster),rankedRoster);assert(rankedView.S.sides[1].team.every(m=>m.id==='dummy'));assert.deepEqual(Object.keys(rankedView.S.rankRoster[0]).sort(),['id','img','name','types']);rankedView.S.rankRoster[0].name='changed';assert.deepEqual(copy(S.rankRoster),rankedRoster);
evs=E.resolveTurn(S,[{kind:'move',i:0},{kind:'move',i:0}]);assert(evs.some(e=>e.t==='reveal'));assert(!JSON.stringify(E.battlePublic(S,{S,evs},0)).includes('揭晓'));assert(evs.some(e=>e.t==='text'&&/派出了/.test(e.text)));
// Old in-progress ranked sessions also get the complete roster on resume without changing authoritative state.
S=battle();S.mode='rank';mon(S,1).hp=0;mon(S,1).fainted=true;E.doSwitch(S,[],1,1,false,true);unchanged(S,()=>{rankedView=E.battlePublic(S,{S},0);});assert.deepEqual(copy(rankedView.S.rankRoster.map(m=>m.id)),['inkarm','bali']);
// Ordinary move clicks with no switch cannot hide or withdraw a living target.
S=battle();for(let t=0;t<4;t++){evs=E.resolveTurn(S,[{kind:'move',i:1},{kind:'move',i:0}]);assert(!evs.some(e=>e.t==='withdraw'||e.t==='switch'));assert(!S.hiddenEntry[1]);assert(evs.every(e=>!e.snap.sides[1].concealed));}
// AI can voluntarily recall a threatened but living monster. This must be an explicit animation event.
S=E.newBattle([{id:'leaf',lv:100,maxhp:5000,moves:['飞叶刀']}],[{id:'gorgon',lv:100,maxhp:5000,moves:['水枪']},{id:'firemouse',lv:100,maxhp:5000,moves:['火焰车']}]);mon(S,1).hp=10;S.ai={randomP:0,noise:0,switchP:1,tactical:true};E.RNG=()=>.5;
const choice=E.aiChoose(S);assert.equal(choice.kind,'switch');evs=E.resolveTurn(S,[{kind:'move',i:0},choice]);assert.equal(evs.find(e=>e.t==='withdraw').snap.sides[1].hp,10);assert(evs.find(e=>e.t==='withdraw').snap.sides[1].id==='gorgon');
// Voluntary recalls redirect the locked attack to the replacement, for either side; healing still works.
for(const switching of [0,1])for(const selected of [0,1]){
 S=battle();const side=1-switching,m=mon(S,side);m.moves=[{n:'扔石块',pp:7,max:10},{n:'光合作用',pp:7,max:10}];m.hp=3000;const old=mon(S,switching),oldHp=old.hp,incoming=S.sides[switching].team[1],hp=incoming.hp;
 const acts=[null,null];acts[switching]={kind:'switch',to:1};acts[side]={kind:'move',i:selected};evs=E.resolveTurn(S,acts);
 assert(evs.some(e=>e.t==='withdraw'&&e.side===switching));assert(hasUse(evs,side));assert.equal(m.moves[selected].pp,6);assert.equal(old.hp,oldHp);assert(evs.findIndex(e=>e.t==='switch')<evs.findIndex(e=>e.t==='use'));
 if(selected===0){assert(incoming.hp<hp);assert(evs.some(e=>e.t==='hit'&&e.side===switching&&e.amount>0));}else{assert(m.hp>3000);assert.equal(incoming.hp,hp);}
 assert(!S.hiddenEntry[switching]);assert.equal(E.battleSnapshotView(E.snap(S),side).sides[switching].id,incoming.id);assert(!E.battleSnapshotView(E.snap(S),side).sides[switching].concealed);
}
// Recalls precede even round-start coda and high-priority skills; all later effects hit the substitute.
for(const switching of [0,1]){
 S=battle();const side=1-switching,m=mon(S,side),old=mon(S,switching),incoming=S.sides[switching].team[1];m.id='clementi';m.abil={n:'终律',d:''};m.tm.rhythmLight=3;m.tm.rhythmBurn=3;m.moves=[{n:'极速射线',pp:7,max:10}];m.stats.spe=10000;m.tm.prio=5;old.hp=20;old.stats.spe=1;E.RNG=()=>.1;
 const acts=[null,null];acts[switching]={kind:'switch',to:1};acts[side]={kind:'move',i:0};evs=E.resolveTurn(S,acts);
 assert.equal(old.hp,20);assert(!old.fainted);assert.equal(S.sides[switching].active,1);assert(incoming.hp<5000);assert(incoming.st['失明']>0);assert.equal(old.st['失明'],undefined);assert.equal(m.moves[0].pp,6);assert(hasUse(evs,side));assert(evs.findIndex(e=>e.t==='switch')<evs.findIndex(e=>e.t==='text'&&/响起了/.test(e.text)));assert(evs.findIndex(e=>e.t==='switch')<evs.findIndex(e=>e.t==='use'));
}
// Start-of-turn coda KOs cancel both selected moves, without PP/animations/passive consumption.
for(const fallen of [0,1])for(const selected of [0,1]){
 S=battle();S.pvp={mode:2};const side=1-fallen,m=mon(S,side),victim=mon(S,fallen),incoming=S.sides[fallen].team[1];m.id='clementi';m.abil={n:'终律',d:''};m.tm.rhythmLight=3;m.tm.rhythmBurn=3;m.moves=[{n:'扔石块',pp:7,max:10},{n:'光合作用',pp:7,max:10}];m.fx.prismAttacks=3;victim.hp=20;victim.boss={ambush:100,neb:1};E.RNG=()=>.1;
 const acts=[null,null];acts[side]={kind:'move',i:selected};acts[fallen]={kind:'move',i:0};evs=E.resolveTurn(S,acts);
 assert(victim.fainted);assert.equal(S.sides[fallen].active,0);assert(S.need[fallen]);assert(!hasUse(evs,0)&&!hasUse(evs,1));assert(!evs.some(e=>e.t==='switch'||e.t==='withdraw'));assert.equal(m.moves[selected].pp,7);assert.equal(m.fx.prismAttacks,3);assert.equal(incoming.hp,5000);assert.equal(S.turn,2);
 const picks=[null,null];picks[fallen]=1;E.pvpReplace(S,picks);assert.equal(S.sides[fallen].active,1);assert(S.hiddenEntry[fallen]);assert.equal(E.battleSnapshotView(E.snap(S),side).sides[fallen].previous.hp,0);
 E.RNG=()=>.9;evs=E.resolveTurn(S,[{kind:'move',i:0},{kind:'move',i:0}]);assert(hasUse(evs,side));assert.equal(m.moves[0].pp,6);
}
// Opening ambush KOs follow the same cancellation rule, even when the victim selected a switch.
for(const kind of ['move','switch']){
 S=battle();S.pvp={mode:2};const index=kind==='switch'?1:0;S.sides[0].team[index].hp=1;mon(S,1).boss={ambush:100};const pp=S.sides[0].team[index].moves[0].pp,foePP=mon(S,1).moves[0].pp;
 evs=E.resolveTurn(S,[kind==='move'?{kind:'move',i:0}:{kind:'switch',to:1},{kind:'move',i:0}]);assert(mon(S).fainted);assert.equal(S.sides[0].active,index);assert(S.need[0]);assert.equal(mon(S).moves[0].pp,pp);assert.equal(mon(S,1).moves[0].pp,foePP);if(kind==='switch')assert(evs.findIndex(e=>e.t==='switch')<evs.findIndex(e=>e.t==='use'));assert(evs.filter(e=>e.t==='use').every(e=>e.move==='突然袭击'));
}
// Invalid/current/fainted replacement choices do not cancel the opponent's selected move.
for(const to of [0,-1,99,1]){
 S=battle();if(to===1)S.sides[1].team[1].fainted=true;evs=E.resolveTurn(S,[{kind:'move',i:0},{kind:'switch',to}]);assert(hasUse(evs,0));assert(!evs.some(e=>e.t==='withdraw'));
}
// Both replacement directions and simultaneous replacements keep each owner informed.
S=battle();for(const i of [0,1]){mon(S,i).hp=0;mon(S,i).fainted=true;}S.pvp={mode:2};S.need=[true,true];evs=E.pvpReplace(S,[1,1]);assert(S.hiddenEntry.every(Boolean));assert(!evs.some(e=>e.t==='withdraw'));
for(const viewer of [0,1]){const v=E.battlePublic(S,{S,evs},viewer);assert.equal(v.S.sides[viewer].team[1].id,viewer?'bali':'glen');assert(v.S.sides[1-viewer].team.every(m=>m.id==='dummy'));assert(!E.battleSnapshotView(E.snap(S),viewer).sides[viewer].concealed);}
// The defeated creature's known card remains at zero HP until the replacement is revealed.
for(const viewer of [0,1]){
 const sd=E.battleSnapshotView(E.snap(S),viewer).sides[1-viewer];
 assert(sd.concealed);assert.equal(sd.id,'dummy');assert.equal(sd.previous.id,viewer?'leaf':'inkarm');assert.equal(sd.previous.hp,0);assert.equal(sd.previous.maxhp,5000);assert(sd.previous.fainted);assert.equal(sd.previous.team,undefined);assert.equal(sd.previous.previous,undefined);assert.equal(sd.team.filter(t=>t.fainted).length,1);
}
S=copy(S);evs=E.resolveTurn(S,[{kind:'move',i:0},{kind:'move',i:0}]);assert(S.hiddenPrevious.every(x=>x===null));assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].previous,null);assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].id,'bali');
// A second concealed replacement cannot expose an opponent that was never revealed.
S=battle();S.sides[1].team.push(E.mkFrom({id:'firemouse',lv:100,moves:['火焰车']}));mon(S,1).hp=0;mon(S,1).fainted=true;E.doSwitch(S,[],1,1,true,true);mon(S,1).hp=0;mon(S,1).fainted=true;E.doSwitch(S,[],1,2,true,true);
assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].previous.id,'inkarm');assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].team.filter(t=>t.fainted).length,2);
// Before actions are locked, AI cannot inspect which reserve the player is about to send in.
{const pending=battle(),other=copy(pending);other.sides[0].team[1]=E.mkFrom({id:'clementi',lv:100,moves:['耀目之曲','灼灼之音']});for(const tactical of [false,true]){pending.ai=other.ai={tactical,randomP:0,noise:0,switchP:1};E.RNG=()=>.5;const pick=copy(E.aiChoose(pending));E.RNG=()=>.5;assert.deepEqual(copy(E.aiChoose(other)),pick);}}
// AI does not choose based on a concealed replacement's type, moves, ability or speed.
S=battle();mon(S).hp=0;mon(S).fainted=true;E.playerReplace(S,1);assert(S.hiddenEntry[0]);const a=copy(S),b=copy(S);b.sides[0].team[1]=E.mkFrom({id:'clementi',lv:100,moves:['耀目之曲','灼灼之音']});
let n=0;E.RNG=()=>[.2,.6,.8,.4][n++%4];const actA=copy(E.aiChoose(a));n=0;E.RNG=()=>[.2,.6,.8,.4][n++%4];assert.deepEqual(copy(E.aiChoose(b)),actA);
// Both ordinary and tactical AI, including replacement selection, cannot distinguish hidden species.
for(const tactical of [false,true])for(const seed of [1,17,2026]){
 a.ai=b.ai={tactical,randomP:.12,noise:.3,switchP:1};
 function pick(state,fn){let r=seed;E.RNG=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296;};return copy(fn(state));}
 assert.deepEqual(pick(a,E.aiChoose),pick(b,E.aiChoose));assert.equal(pick(a,E.aiPickReplacement),pick(b,E.aiPickReplacement));
}
// Faster opponents can die to recoil/reflection/self-sacrifice. The unused action has no side effects.
for(const side of [0,1])for(const selected of [0,1])for(const attack of ['自爆','汹涌雪流','扔石块']){
 S=battle();const fast=mon(S,1-side),slow=mon(S,side);fast.moves=[{n:attack,pp:5,max:5}];if(attack!=='自爆')fast.hp=1;if(attack==='扔石块')slow.tm.counter=5;fast.stats.spe=1000;slow.stats.spe=1;slow.hp=slow.maxhp=100000;slow.id='glen';slow.fx.prismAttacks=3;slow.fx.charge=2;slow.perm.moonFull=true;slow.moves[selected].pp=7;slow.moves[selected].max=10;
 const before=copy(slow),acts=[{kind:'move',i:0},{kind:'move',i:0}];acts[side].i=selected;evs=E.resolveTurn(S,acts);
 assert(fast.fainted);assert(!hasUse(evs,side));assert.equal(slow.moves[selected].pp,before.moves[selected].pp);assert.equal(slow.fx.prismAttacks,3);assert(!(slow.fx.glenHits&&slow.fx.glenHits.self));assert(!slow.fx.atkT);const lost=evs.filter(e=>e.t==='hit'&&e.side===side).reduce((n,e)=>n+(e.amount||0),0);assert.equal(slow.hp,before.hp-lost); // No chosen healing or Moon recovery.
}
// Direct callers also cannot spend PP, run status effects or emit use against a corpse.
S=battle();mon(S,1).fainted=true;mon(S,1).hp=0;let pp=mon(S).moves[1].pp;evs=[];E.useMove(S,evs,0,E.M['光合作用'],1);assert.equal(mon(S).moves[1].pp,pp);assert(!hasUse(evs,0));
// Defeating the final opponent still reveals the final result normally.
S=battle();S.hiddenEntry=[false,true];S.over='win';assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].id,'inkarm');assert.equal(E.battlePublic(S,{S},0).S.sides[1].team[1].id,'bali');
// Boss form cycling and scripted summons remain visible while alive.
S=E.newBattle([{id:'leaf',lv:100,moves:['凝神']}],[{id:'odo',lv:100,moves:['祈雨'],odoForm:'atk',boss:{odoSwap:1}},{id:'odo',lv:100,moves:['祈雨'],odoForm:'def',boss:{odoSwap:1}}]);S.turn=2;E.RNG=()=>.5;
for(let turn=2;turn<=4;turn++){evs=E.resolveTurn(S,[{kind:'pass'},{kind:'pass'}]);assert(!mon(S,1).fainted);assert(!S.hiddenEntry[1]);assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].id,'odo');assert.equal(E.battlePublic(S,{S,evs},0).S.sides[1].team[S.sides[1].active].id,'odo');}
S=E.newBattle([{id:'leaf',lv:100,moves:['凝神']}],[{id:'barren',lv:100,moves:['凝神'],boss:{puppet:1}}]);S.hiddenEntry=[false,true];evs=[];E.summonPuppet(S,evs);assert(mon(S,1).puppet);assert(!S.hiddenEntry[1]);assert.equal(E.battleSnapshotView(E.snap(S),0).sides[1].id,mon(S,1).id);
// Selecting the current slot, a missing slot or a fainted slot never withdraws a living monster.
for(const target of [0,-1,99,1]){S=battle();if(target===1)S.sides[1].team[1].fainted=true;const before=E.battleJSON(S,S);evs=[];E.doSwitch(S,evs,1,target,true,true);assert.equal(E.battleJSON(S,S),before);assert.equal(evs.length,0);}
// Official PvP shows voluntary replacements to both peers before the selected attack.
let packets=[[],[]],m={id:'visibility',names:['甲','乙'],socks:packets.map(p=>({readyState:1,pv:2,send:x=>p.push(JSON.parse(x))})),users:['a','b']};
try{assert(P.start(m,[[{sid:'leaf',lv:100,moves:['光合作用']},{sid:'glen',lv:100,moves:['扔石块']}],[{sid:'inkarm',lv:100,moves:['静谧水域']},{sid:'bali',lv:100,moves:['原力光线']}]],'spec',{mode:2}));
 P.onMsg(m,0,{k:'act',a:{kind:'move',i:0}});P.onMsg(m,1,{k:'act',a:{kind:'switch',to:1}});
 assert.equal(packets[0].at(-1).data.S.sides[1].team[1].id,'bali');assert(!packets[0].at(-1).data.S.hiddenEntry[1]);assert(packets[0].at(-1).data.evs.filter(e=>e.t==='switch'||e.t==='use').every(e=>e.snap.sides[1].id==='bali'&&!e.snap.sides[1].concealed));assert.equal(packets[1].at(-1).data.S.sides[1].team[1].id,'bali');
 const count=packets[0].length;P.onMsg(m,0,{k:'act',a:{kind:'move',i:0}});assert.equal(packets[0].length,count);P.onMsg(m,1,{k:'act',a:{kind:'move',i:0}});assert.equal(packets[0].at(-1).data.S.sides[1].team[1].id,'bali');
}finally{P.stop(m);fs.rmSync(dir,{recursive:true,force:true});}
console.log('PASS immediate visible voluntary entries before attacks, concealed forced/double replacements, per-view snapshots/logs/payloads, next-commit forced reveal, unbiased AI, no corpse action or PP/passive consumption, final results and official PvP peer-specific messages');
