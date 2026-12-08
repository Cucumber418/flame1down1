'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
// Exercise the actual browser storage policy without exposing account tokens through the public API.
const source=fs.readFileSync(require('path').join(__dirname,'../js/net/cloud.js'),'utf8'),values=new Map(),sessions=new Map(),revoked=[],controls={};
const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
const session={getItem:k=>sessions.has(k)?sessions.get(k):null,setItem:(k,v)=>sessions.set(k,String(v)),removeItem:k=>sessions.delete(k)};
function load(){const ctx={window:{localStorage:storage},sessionStorage:session,document:{getElementById:id=>controls[id]},fetch:(url,opt)=>{revoked.push({url,token:opt.headers.Authorization});return Promise.resolve({});}};vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,'window.accountTest = { get:acctsGet, put:acctPut, patch:acctPatch, remove:acctDel, login:saveLogin, clear:clearToken, options:loginOptionsHTML, wire:wireLoginOptions, state:st };\n})();'),ctx);return ctx.window.accountTest;}
let A=load();const token=i=>i.toString(16).padStart(64,'0'),users=()=>Array.from(A.get(),x=>x.user);
for(let i=1;i<=10;i++)A.put('user'+i,{tok:token(i),name:'船员'+i});
assert.equal(A.get().length,10);assert.equal(revoked.length,0);assert.deepEqual(users(),[10,9,8,7,6,5,4,3,2,1].map(i=>'user'+i));
A.put('user5',{name:'新名字'});assert.equal(A.get().length,10);assert.equal(A.get()[0].user,'user5');assert.equal(A.get()[0].tok,token(5));assert.equal(revoked.length,0);
A.put('user11',{tok:token(11)});assert.equal(A.get().length,10);assert(!users().includes('user1'));assert.equal(revoked.length,1);assert.equal(revoked[0].token,'Bearer '+token(1));assert.equal(revoked[0].url,'/api/logout');
A=load();assert.equal(A.get().length,10);assert.equal(A.get()[0].user,'user11');
A.patch('user5',{tok:null});assert.equal(A.get().find(x=>x.user==='user5').tok,undefined);assert.equal(A.get().length,10);A.remove('user5');assert.equal(A.get().length,9);assert(!users().includes('user5'));
// A small legacy list is retained exactly; the new cap does not evict any of the old three accounts.
values.set('hs-cloud-accts',JSON.stringify([1,2,3].map(i=>({user:'legacy'+i,tok:token(i)}))));A=load();assert.deepEqual(users(),['legacy1','legacy2','legacy3']);A.put('newAccount',{tok:token(12)});assert.equal(A.get().length,4);assert(users().includes('legacy3'));assert.equal(revoked.length,1);
// Remembering a password and entering automatically are distinct opt-ins.
A.login('modeUser',token(21),true,false);
assert.equal(values.has('hs-cloud-token'),false);assert.equal(sessions.get('hs-cloud-token'),token(21));assert.equal(A.get().find(x=>x.user==='modeUser').tok,token(21));
A.login('modeUser',token(21),true,true);
assert.equal(values.get('hs-cloud-token'),token(21));assert.equal(sessions.get('hs-cloud-token'),token(21));
A.login('modeUser',token(21),false,true); // also covers unchecking remember before a saved-token login
assert.equal(values.has('hs-cloud-token'),false);assert.equal(sessions.get('hs-cloud-token'),token(21));assert(!A.get().find(x=>x.user==='modeUser').tok);assert.equal(values.has('hs-cloud-lastuser'),false);
A.clear();assert.equal(values.has('hs-cloud-token'),false);assert.equal(sessions.has('hs-cloud-token'),false);
assert(!JSON.stringify([...values]).includes('password'));
// Initial login and expired-session login share the same direct auto-login controls.
for(const prefix of ['cl','rl']){
  const opts={remember:false,auto:false};
  for(const suffix of ['rem','auto','remember-note'])controls[prefix+'-'+suffix]={checked:false,hidden:true,events:{},addEventListener(k,fn){this.events[k]=fn;}};
  A.wire(prefix,opts);const rem=controls[prefix+'-rem'],auto=controls[prefix+'-auto'],note=controls[prefix+'-remember-note'];
  assert(!auto.disabled);auto.checked=true;auto.events.change();assert(rem.checked);assert(opts.auto&&opts.remember);assert(!note.hidden);
  rem.checked=false;rem.events.change();assert(!auto.checked);assert(!opts.auto&&!opts.remember);assert(note.hidden);assert(!auto.disabled);
  assert(A.options(prefix,opts).includes('小朋友，请不要在陌生或公用的电脑上勾选此项哦～'));
}
console.log('PASS remembered-account cap10, existing-account promotion, metadata/token retention, 11th-only LRU eviction and token revocation, reload persistence, explicit removal and old three-account preservation; remember-only/session-only/automatic credential storage and forgetting saved login; direct auto-login controls in initial and expired-session forms');
