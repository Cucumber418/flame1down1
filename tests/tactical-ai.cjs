'use strict';
const assert=require('node:assert/strict'),E=require('../server/tx').engine();
function setup(moves){const S=E.newBattle([{id:'glen',lv:100,moves}],[{id:'tiago',lv:100,moves:['至高之术','心眼刀','压制弧光','迅捷刺击']}]);S.pvp=true;S.ai={tactical:1,randomP:0,noise:0,switchP:0};E.RNG=()=>.5;return S;}
let S=setup(['扔石块']);assert.equal(E.aiChoose(S).i,0);let ev=E.resolveTurn(S,[{kind:'move',i:0},E.aiChoose(S)]);assert(ev.some(e=>e.t==='text'&&e.text.includes('将它化解了')));assert.equal(E.act(S,1).hp,E.act(S,1).maxhp);assert.equal(E.act(S,0).fx.banMv,'扔石块');assert.equal(E.act(S,1).moves[0].pp,E.act(S,1).moves[0].max);
S=setup(['高地之王']);assert.equal(E.aiChoose(S).i,1);ev=E.resolveTurn(S,[{kind:'move',i:0},E.aiChoose(S)]);assert(!E.act(S,0).tm.highland);assert.equal(E.act(S,1).fx.shield,250);
S=setup(['扔石块']);E.act(S,0).st['睡眠']=3;assert(![0,1].includes(E.aiChoose(S).i));E.act(S,0).st={};E.act(S,1).moves[0].pp=0;assert.notEqual(E.aiChoose(S).i,0);
S=setup(['扔石块']);E.act(S,1).fx.banMv='至高之术';E.act(S,1).tm.parryBan=1;assert.notEqual(E.aiChoose(S).i,0);
S=setup(['扔石块']);const before=JSON.stringify(S);E.aiChoose(S);assert.equal(JSON.stringify(S),before);assert.equal(E.rankAI(9,0).tactical,1);assert.equal(E.rankAI(0,0).tactical,0);
// Both sides infer counterplay from public move pools: bait a ready parry, finish when it is exhausted.
S=E.newBattle([{id:'leaf',moves:['猛冲击','强力吸取','木叶庇护','寄生之种']}],[{id:'tiago',moves:['至高之术','心眼刀','压制弧光','迅捷刺击']}]);S.pvp=true;S.ai={tactical:1,randomP:0,noise:0,switchP:0};E.act(S,1).hp=30;E.RNG=()=>.5;const view=Object.assign({},S,{sides:[S.sides[1],S.sides[0]]});let choice=E.aiChoose(view);assert.equal(E.M[E.act(S,0).moves[choice.i].n].cat,'变化');E.act(S,1).moves[0].pp=0;choice=E.aiChoose(view);assert.notEqual(E.M[E.act(S,0).moves[choice.i].n].cat,'变化');
console.log('PASS tactical AI: matching attack/timed-effect parries, real cancellation/PP refund/ban/shield, controlled foe, exhausted/blocked skills, read-only decisions and rank difficulty boundary');
