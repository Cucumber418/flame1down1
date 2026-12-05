'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),E=require('../server/tx').engine(),copy=x=>JSON.parse(JSON.stringify(x));
const cutoff=Date.parse('2026-12-05T16:00:00Z'),env=now=>({now,rand:()=>.5});
function account(){return {v:1,name:'触手测试',introDone:true,next:1,mons:[],teams:[[]],active:0,items:{g_core:100,sumTok:10000},story:{}};}
assert.equal(E.SPMAP.inkarm.base.spe,99);assert.equal(E.SPMAP.inkarm.evo.length,2);assert.deepEqual(Array.from(E.SPMAP.inkarm.evo,e=>e.no),['088','089']);
for(const[lv,n]of[[1,'邪恶水臂'],[29,'邪恶水臂'],[30,'幽冥水臂'],[100,'幽冥水臂']]){const f=E.ACC.form({sid:'inkarm',lv});assert.equal(f.name,n);assert(fs.existsSync(path.join(__dirname,'..',f.img)));}
assert(E.RANK_ROSTER.some(s=>s.id==='inkarm'));assert.equal(E.STRENGTH.inkarm,E.RANK_BALANCE.strength.inkarm);assert(E.allTeams().some(t=>t.ids.includes('inkarm')));assert(E.smartLoadout('inkarm',12).every(n=>E.SPMAP.inkarm.moves.concat(E.SPMAP.inkarm.hidden).includes(n)));
for(const now of [cutoff-1,cutoff,cutoff+86400000]){const a=account(),future=now>=cutoff,B=E.SUMMON.banner(now);assert.equal(B.up,future?'inkarm':'phantom');a.sum={pity:49,n:9,free:2,buy:{}};let r=E.TX.run(a,'summon',{pool:'saint',n:1},env(now));assert(r.ok);assert.equal(a.items[future?'e_inkarm':'e_phantom'],1);assert(!a.items[future?'e_phantom':'e_inkarm']);assert.equal(a.sum.n,10);assert.equal(a.sum.free,3);assert.equal(a.sum.pity,0);assert.equal(a.items.g_core,97);
 r=E.TX.run(a,'sumShop',{k:'leaf',n:2},env(now));assert(r.ok);assert.equal(a.items[B.leaf],200);let before=copy(a);r=E.TX.run(a,'sumShop',{k:'phLeaf',n:3},env(now));assert.equal(r.ok,future);if(future){assert.equal(a.items.phLeaf,300);assert.equal(a.items.evilTouch,200);}else assert.deepEqual(copy(a),before);assert.equal(E.SUMMON.shop(now).length,future?4:3);}
assert(!E.SUMMON.rareSids().includes('phantom'));assert(!E.SUMMON.rareSids().includes('inkarm'));
let a=account(),m=E.ACC.newMon(a,'inkarm',70,env(cutoff)),other=E.ACC.newMon(a,'phantom',70,env(cutoff));a.items.evilTouch=1700;a.items.phLeaf=1200;
assert.equal(E.GROW.capNext(m).k,'earthShard');for(const n of E.SPMAP.inkarm.hidden)assert(!E.ACC.avail('inkarm',100,[]).includes(n));let r=E.TX.run(a,'mitem',{u:m.u,k:'evilTouch',n:2},env(cutoff));assert(r.ok);assert.equal(r.cost,200);assert.equal(m.hl.length,2);assert.equal(a.items.evilTouch,1500);assert(!E.TX.run(a,'mitem',{u:other.u,k:'evilTouch'},env(cutoff)).ok);assert(!E.TX.run(a,'mitem',{u:m.u,k:'phLeaf'},env(cutoff)).ok);// Both summon families spend Earth elements on caps while exclusive items remain hidden-skill-only.
for(const target of [m,other]){
 assert.equal(E.GROW.capNext(target).k,'earthShard');
 const before=copy(a);assert(!E.TX.run(a,'lvcap',{u:target.u},env(cutoff)).ok);assert.deepEqual(copy(a),before);
 assert(!E.TX.run(a,'mitem',{u:target.u,k:'earthShard'},env(cutoff)).ok);
 a.items.earthShard=1500;
 for(const lv of [75,80]){assert(E.TX.run(a,'lvcap',{u:target.u},env(cutoff)).ok);assert.equal(target.lvCap,lv);}
 assert.equal(a.items.earthShard,500);assert(!E.TX.run(a,'lvcap',{u:target.u},env(cutoff)).ok);
 a.items.grail=1;assert(E.TX.run(a,'lvcap',{u:target.u},env(cutoff)).ok);assert.equal(target.lvCap,82);assert.equal(a.items.earthShard,0);assert.equal(a.items.grail,0);
 assert.equal(a.items.evilTouch,1500);assert.equal(a.items.phLeaf,1200);
}
r=E.TX.run(a,'mitem',{u:other.u,k:'phLeaf',n:2},env(cutoff));assert(r.ok);assert.equal(r.cost,200);assert.equal(other.hl.length,2);assert.equal(a.items.phLeaf,1000);
for(const k of ['e_inkarm','e_phantom']){a=account();a.items[k]=1;assert(E.TX.run(a,'hatch',{a:'put',i:0,k},env(cutoff)).ok);assert(!E.TX.run(a,'hatch',{a:'hatch',i:0},env(cutoff+480*60000-1)).ok);assert(E.TX.run(a,'hatch',{a:'hatch',i:0},env(cutoff+480*60000)).ok);assert.equal(a.mons[0].sid,k.slice(2));assert.equal(a.mons[0].lv,1);}
const mon=(S,i=0)=>E.act(S,i);
function battle(){const S=E.newBattle([{id:'inkarm',lv:100,moves:['混沌水域','恶魔触手','静谧水域','黑雾潮汐']},{id:'leaf',lv:100,moves:['撞击']}],[{id:'gorgon',lv:100,moves:['撞击']},{id:'leaf',lv:100,moves:['撞击']}]);for(const sd of S.sides)for(const m of sd.team)m.hp=m.maxhp=1200;E.RNG=()=>.5;return S;}
let S=battle();mon(S).hp=400;E.useMove(S,[],0,E.M['混沌水域'],-1);assert.equal(mon(S).stages.spa,2);assert.equal(mon(S,1).hp,1000);assert.equal(mon(S).hp,600);
S=battle();mon(S).hp=400;mon(S,1).boss={noPercent:1};E.useMove(S,[],0,E.M['混沌水域'],-1);assert.equal(mon(S).stages.spa,2);assert.equal(mon(S,1).hp,1200);assert.equal(mon(S).hp,400);
for(const hp of [1200,600,1]){const results=[];for(const name of ['绿色幻境','静谧水域']){S=battle();mon(S).hp=hp;E.useMove(S,[],0,E.M[name],-1);E.endOfTurn(S,[]);results.push(mon(S).hp);}assert.equal(results[0],results[1]);assert.equal(results[1],hp+Math.floor((1200-hp)/5));}
S=battle();E.useMove(S,[],0,E.M['恶魔触手'],-1);assert.equal(mon(S,1).fx.devilTouch,true);assert(!mon(S,1).tm.vuln);const before=copy(S);delete mon(before,1).fx.devilTouch;const boosted=mon(S,1).hp;E.useMove(S,[],0,E.M['水枪'],-1);const dmg=boosted-mon(S,1).hp,plain=mon(before,1).hp;E.useMove(before,[],0,E.M['水枪'],-1);assert(Math.abs(dmg/(plain-mon(before,1).hp)-1.2)<.03);
E.useMove(S,[],0,E.M['恶魔触手'],-1);assert.equal(mon(S,1).fx.devilTouch,true);let chip=E.snap(S).sides[1].chips.filter(c=>c.h.startsWith('恶魔触手'));assert.equal(chip.length,1);assert(chip[0].k.includes('mark'));assert(chip[0].d.startsWith('【印记】'));assert(chip[0].d.includes('20%'));assert(!E.hasStatus(mon(S,1)));
for(let t=0;t<12;t++)E.endOfTurn(S,[]);assert.equal(mon(S,1).fx.devilTouch,true);E.doSwitch(S,[],1,1,false);for(let t=0;t<5;t++)E.endOfTurn(S,[]);E.doSwitch(S,[],1,0,false);assert.equal(mon(S,1).fx.devilTouch,true);chip=E.snap(S).sides[1].chips.find(c=>c.h==='恶魔触手');assert(chip);assert(!/回合|剩/.test(chip.h+chip.t+chip.d));
S=battle();mon(S,1).fx.devilTouch={turns:1};for(let t=0;t<5;t++)E.endOfTurn(S,[]);assert(mon(S,1).fx.devilTouch); // Old saved marks become permanent too.
S=battle();E.useMove(S,[],0,E.M['恶魔触手'],-1);assert.equal(E.clearNegativeMarks(mon(S,1),true),1);assert(!mon(S,1).fx.devilTouch);assert.equal(E.M['黑雾潮汐'].power,60);
S=battle();E.useMove(S,[],0,E.M['恶魔触手'],-1);E.doStatus(S,[],1,E.M['以毒攻毒']);assert(!mon(S,1).fx.devilTouch);
S=battle();E.useMove(S,[],0,E.M['恶魔触手'],-1);assert.deepEqual(copy(E.snap(S)),copy(E.snap(copy(S))));
console.log('PASS Inkarm two-form art/numbers/S2, Beijing rollover/current-only UP/preserved pity/free draws, dual shop materials, exclusive learning/caps/old eggs, 1/6 drain and percent immunity, missing-HP healing, permanent nonstacking 20% mark/switch/legacy/cleanse/snapshots');
