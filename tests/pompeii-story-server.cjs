'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pompeii-story-'));process.env.DATA_DIR=dir;
const A=require('../server/accounts'),T=require('../server/tx'),E=T.engine();require('../server/social');require('../server/pve');const server=http.createServer((q,s)=>{if(!A.handle(q,s)){s.statusCode=404;s.end();}});
let token,base;
async function api(url,body,method){const r=await fetch(base+url,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,...await r.json()};}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 const now=Date.now(),a={v:1,name:'饮火城访客',created:now,introDone:true,next:1,mons:[],teams:[[]],active:0,story:{kb8:{done:true}},items:{c_rice:130},exp:0,energy:0};
 const leaf=E.ACC.newMon(a,'leaf',30,{now,rand:()=>.5}),ice=E.ACC.newMon(a,'cooper',30,{now,rand:()=>.5});a.teams[0].push(leaf.u);
 const tx=args=>api('/api/tx',{v:T.VERSION,op:'story',args}),read=()=>JSON.parse(A.loadUser('pompeiitest').save.data['hs-account-v1']);
 assert.equal((await tx({a:'done',site:'pp1'})).status,401);
 let r=await api('/api/register',{user:'pompeiitest',pass:'pompeii-story-test-password',data:{'hs-account-v1':JSON.stringify(a)}});assert(r.token);token=r.token;
 assert.equal((await tx({a:'checkType',site:'pp2',id:'cooling'})).status,400);
 assert((await tx({a:'done',site:'pp1'})).ok);
 assert.equal((await tx({a:'done',site:'pp2'})).status,400);
 assert.equal((await tx({a:'checkType',site:'pp2',id:'cooling'})).status,400);
 // Client may save reading position and team selection, but may not forge cleared checkpoints/payments.
 let me=await api('/api/me'),data=me.save.data,forged=JSON.parse(data['hs-account-v1']);
 forged.story.pp2={at:5,checked:{cooling:true},done:true};forged.story.pp3={at:26,paid:{turkeyRice:1},done:true};forged.items.c_rice=999;
 data['hs-account-v1']=JSON.stringify(forged);await api('/api/save',{data,rev:me.save.rev,claims:[]},'PUT');
 assert(!read().story.pp2.done);assert(!read().story.pp2.checked);assert(!read().story.pp3.paid);assert.equal(read().items.c_rice,130);
 me=await api('/api/me');data=me.save.data;const equipped=JSON.parse(data['hs-account-v1']);equipped.teams[0]=[ice.u];data['hs-account-v1']=JSON.stringify(equipped);
 assert.equal((await api('/api/save',{data,rev:me.save.rev,claims:[]},'PUT')).status,200);
 const before=read();r=await tx({a:'checkType',site:'pp2',id:'cooling'});assert(r.ok,JSON.stringify(r));
 const replay=JSON.parse(JSON.stringify(before));assert(E.TX.run(replay,'story',{a:'checkType',site:'pp2',id:'cooling'},{now:r.now,rand:E.TX.replay(r.rolls)}).ok);assert(replay.story.pp2.checked.cooling);
 assert((await tx({a:'done',site:'pp2'})).ok);
 assert.equal((await tx({a:'done',site:'pp3'})).status,400);
 const pair=await Promise.all([tx({a:'pay',site:'pp3',id:'turkeyRice'}),tx({a:'pay',site:'pp3',id:'turkeyRice'})]);assert(pair.every(r=>r.ok));assert.equal(read().items.c_rice,30);
 assert((await tx({a:'done',site:'pp3'})).ok);const earned=read().exp;assert((await tx({a:'done',site:'pp3'})).ok);assert.equal(read().exp,earned);assert(!read().chapters?.ch3);
 console.log('PASS authenticated Pompeii story unlock/check/pay, server-save forgery protection, replay, concurrent rice payment once and no repeated rewards');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{server.close();server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});});
