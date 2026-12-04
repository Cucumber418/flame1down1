'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),cp=require('child_process'),assert=require('node:assert/strict');
if(process.env.SWITCH_TEST_WORKER){
 const A=require('../server/accounts');require('../server/pve');const server=http.createServer((q,r)=>{if(!A.handle(q,r)){r.statusCode=404;r.end();}});server.listen(0,'127.0.0.1',()=>process.send({port:server.address().port}));
}else{(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flame-switch-server-'));process.env.DATA_DIR=dir;const E=require('../server/tx').engine();let worker,base,token;
 async function boot(){worker=cp.fork(__filename,[],{env:{...process.env,SWITCH_TEST_WORKER:'1'},stdio:['ignore','pipe','pipe','ipc']});base=await new Promise((ok,no)=>{worker.once('message',m=>ok('http://127.0.0.1:'+m.port));worker.once('error',no);worker.once('exit',c=>{if(c)no(new Error('worker exit '+c));});});}
 async function stop(){if(worker&&!worker.killed){const w=worker;worker=null;await new Promise(r=>{w.once('exit',r);w.kill('SIGTERM');});}}
 async function api(route,body){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});const data=await r.json();assert(r.ok,JSON.stringify(data));return data;}
 try{
 const S=E.newBattle([{id:'leaf',lv:100,moves:['光合作用']}],[{id:'inkarm',lv:100,moves:['静谧水域']},{id:'bali',lv:100,moves:['原力光线']}]);for(const sd of S.sides)for(const m of sd.team)m.hp=m.maxhp=5000;E.act(S,1).hp=0;E.act(S,1).fainted=true;E.doSwitch(S,[],1,1,false,true);S.turn=2;S.noLimit=true;
 fs.writeFileSync(path.join(dir,'pve-sessions.json'),JSON.stringify({switchuser:{kind:'sandbox',S:JSON.parse(E.battleJSON(S,S)),ctx:{},items0:{},used:{},t:Date.now(),seq:0,last:null,opt:{foe:'换场对手'},ui:{back:'返回'},bid:'concealed-session'}}));
 await boot();const account={v:1,name:'隐藏换场测试',introDone:true,next:1,mons:[],teams:[[]],active:0,story:{},items:{}};let r=await api('/api/register',{user:'switchuser',pass:'switch-test-password',data:{'hs-account-v1':JSON.stringify(account)}});token=r.token;assert(token);
 r=await api('/api/pve',{op:'resume'});assert(r.resume);assert(r.S.sides[1].team.every(m=>m.id==='dummy'));assert(!JSON.stringify(r).includes('bali'));assert.equal(r.S.sides[0].team[0].id,'leaf');const masked=JSON.stringify(r.S);
 await stop();let saved=JSON.parse(fs.readFileSync(path.join(dir,'pve-sessions.json'))).switchuser.S;assert.equal(saved.sides[1].active,1);assert.equal(saved.sides[1].team[1].id,'bali');
 await boot();r=await api('/api/pve',{op:'resume'});assert.equal(JSON.stringify(r.S),masked);r=await api('/api/pve',{op:'act',bid:'concealed-session',seq:1,a:{kind:'move',i:0}});assert(r.ok);assert.equal(r.S.sides[1].team[1].id,'bali');assert(r.evs.find(e=>e.t==='reveal'));assert(!r.S.hiddenEntry[1]);
 const retry=await api('/api/pve',{op:'act',bid:'concealed-session',seq:1,a:{kind:'move',i:0}});assert.deepEqual(retry,r);
 console.log('PASS authenticated PVE resume masks replacement details, server restart preserves true slot/species, reveal after locked action and exact idempotent retry');
 }finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});}
