'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const E = require('../server/tx').engine();
const source = fs.readFileSync(require('node:path').join(__dirname, '../js/ui/game.js'), 'utf8');
// Run the browser's real cache/spawn functions against the shared story and world rules.
function fn(name) {
  const start = source.indexOf('  function ' + name + '('); assert(start >= 0, name);
  const lineEnd = source.indexOf('\n', start);
  return source.slice(start, source.slice(start, lineEnd).endsWith('}') ? lineEnd : source.indexOf('\n  }', start) + 4);
}
function setup(remote = false) {
  const pending = [], a = { story: { flora1: {done:true}, flora5: {done:true}, flora6: {bt:true} }, items:{}, exp:0, energy:0 };
  const c = { acc:a, fields:{}, WSQ:{}, WSQB:{}, PVE:E.PVE, BG:E.BG, SPMAP:E.SPMAP, SPRITES:E.SPRITES, SHINY_SPRITES:E.SHINY_SPRITES, FORM_FX_SPRITES:E.FORM_FX_SPRITES,
    FIELD_SLOTS:[{hx:40,hy:60,r:5}], FIELD_LIFE:[14000,32000], Date, Math,
    prog:id => a.story[id] || (a.story[id]={}), regionById:E.PVE.regionById, srvMode:()=>remote,
    form:m => ({name:E.SPMAP[m.sid].name,img:E.SPRITES[m.sid],stage:0}), stepFieldMon:()=>{}, riceSpawn:()=>null,
    rollWild:pool => E.PVE.rollWild(pool,null,()=>.5), rollShiny:()=>false,
    CLOUD:{api:(method,url,body) => new Promise(resolve => pending.push({body,resolve}))} };
  vm.createContext(c);
  for(const name of ['floraFallen','regionFallen','floraBg','fieldBgs','sceneCount','spawnFieldMon','clearWildQueue','wqFill','wqTake','between','fillSlot','fieldState']) vm.runInContext(fn(name),c);
  return {c,a,pending};
}
const finish = (a,site) => {const r=E.TX.run(a,'story',{a:'done',site},{now:Date.now(),rand:()=>.5,fetch:k=>k==='pwTotal'?500:10});assert(r.ok,r.err);};
function monsters(F) {return F.scenes.flatMap(sc=>sc.slots.map(sl=>sl.mon).filter(Boolean));}
function phase(F,fallen) {
  assert.equal(F.fallen,fallen);assert(monsters(F).length);
  for(const m of monsters(F)){assert.equal(m.corrupt,fallen);if(fallen){assert(m.lv>=40&&m.lv<=50);assert(m.name.startsWith('瘴气'));}}
}
(async()=>{
 const {c,a}=setup();
 const forest=c.fieldState('forest'),grass=c.fieldState('grass'),salt=c.fieldState('salt');forest.scene=2;
 phase(forest,false);phase(grass,false);assert.equal(c.fieldState('forest'),forest,'unchanged regions retain their population');
 c.WSQ['forest:0']=[{corrupt:false}];
 finish(a,'flora6');
 const corrupt=c.fieldState('forest');assert.notEqual(corrupt,forest);assert.equal(corrupt.scene,2);phase(corrupt,true);phase(c.fieldState('grass'),true);
 assert(corrupt.scenes.every(sc=>/_mia$|_corrupt$/.test(sc.bgKey)));assert(!c.WSQ['forest:0']);assert.equal(c.fieldState('forest'),corrupt);
 a.story.flora7={bt:true};finish(a,'flora7');
 const normal=c.fieldState('forest');phase(normal,false);assert.equal(normal.scene,2);assert(normal.scenes.every(sc=>!/_mia$|_corrupt$/.test(sc.bgKey)));
 phase(c.fieldState('grass'),false);assert.notEqual(c.fieldState('salt'),salt);assert(c.fieldState('salt').scenes.some(sc=>sc.bgKey==='fl_lab'));
 phase(c.fieldState('fl_record'),true);assert(c.fieldState('fl_record').scenes.every(sc=>/_mia$/.test(sc.bgKey)));
 // Both cached batches and responses that arrive after the story transition must be discarded.
 const t=setup(true),r=t.c,R=E.PVE.regionById('forest');r.fieldState('forest');const old=t.pending.find(p=>p.body.si===0);
 finish(t.a,'flora6');r.fieldState('forest');const fresh=t.pending.filter(p=>p.body.si===0)[1],request=r.WSQB['forest:0'];assert(fresh);
 old.resolve({ok:true,list:[{id:1,sid:'shroom',lv:10,corrupt:false}]});await Promise.resolve();
 assert.equal(r.WSQB['forest:0'],request,'stale response cannot clear the new pending request');assert(!r.WSQ['forest:0']);
 fresh.resolve({ok:true,list:[{id:2,sid:'shroom',lv:45,corrupt:true},{id:3,sid:'shroom',lv:10,corrupt:false}]});await Promise.resolve();
 const m=r.spawnFieldMon(R,{si:0,bgKey:'fl_path_mia',hx:40,hy:60,r:5});assert.equal(m.srvId,2);assert(m.corrupt);assert.equal(r.WSQ['forest:0'].length,0);
 // Defend against a mismatched batch even if it was cached before validation ran.
 r.WSQ['forest:0']=[{id:4,corrupt:false},{id:5,corrupt:true}];assert.equal(r.wqTake(R,{si:0,bgKey:'fl_path_mia'}).id,5);
 console.log('PASS Flora same-session corruption/restoration, map and spawn refresh, scene preservation, laboratory/miasma record, stale queued spawns and delayed network responses');
})().catch(e=>{console.error(e);process.exitCode=1;});
