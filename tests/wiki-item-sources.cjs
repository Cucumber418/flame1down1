'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),E=require('../server/tx').engine(),source=fs.readFileSync(require('node:path').join(__dirname,'../js/ui/game.js'),'utf8');
const data=source.slice(source.indexOf('  var ITEM_INFO = '),source.indexOf('  Object.keys(SPEC_OF).forEach'));
const ctx={BOSSES:E.PVE.BOSSES,capGem:E.GROW.capGem,USE_ITEMS:E.GROW.USE_ITEMS,itemName:k=>E.GROW.USE_ITEMS[k]?E.GROW.USE_ITEMS[k].name:k,SPEC_EWK:{},WILD_REGIONS:[],SITES:{},NAME_MAX:20,PVE:E.PVE};
// Load the real item descriptions so changes in punctuation or wording reproduce the UI path.
vm.createContext(ctx);vm.runInContext(data,ctx);ctx.itemInfo=k=>ctx.ITEM_INFO[k]?{get:ctx.ITEM_INFO[k][2]}:null;
vm.runInContext(source.slice(source.indexOf('  function wikiItemGet(k) {'),source.indexOf('  function wikiItem(k, tail)')),ctx);
const read=k=>JSON.parse(JSON.stringify(ctx.wikiItemGet(k)));
for(const [k,boss]of[['fireNote','clementi'],['brTwig','barren'],['odoFin','odo']]){
 const rows=read(k);for(const d of[1,2]){const row=rows.find(r=>r.go==='boss|'+boss+'|'+d),reward=E.PVE.BOSSES[boss].lv[d].reward.items[k];assert(row,k+': '+d);assert(row.text.includes(String(reward)));assert(row.text.includes(E.PVE.BOSSES[boss].name));assert(row.text.includes(d===1?'普通':'困难'));assert(!row.text.includes('undefined'));}assert(rows.some(r=>r.go==='weekly|'+boss));
}
assert(read('fireNote')[0].text.includes('40'));assert(read('fireNote')[1].text.includes('80'));assert.equal(read('fireNote').length,3);
// Reward changes stay synchronized, and unknown text remains readable even without reward metadata.
const original=ctx.BOSSES.clementi.lv[1].reward.items.fireNote;ctx.BOSSES.clementi.lv[1].reward.items.fireNote=47;assert(read('fireNote')[0].text.endsWith('×47'));ctx.BOSSES.clementi.lv[1].reward.items.fireNote=original;
ctx.ITEM_INFO.test=['','','普通 / 困难首次击败克莱门蒂获得素材'];const rows=read('test');assert.deepEqual(rows.map(r=>r.go),['boss|clementi|1','boss|clementi|2']);assert(rows.every(r=>r.text&&!r.text.includes('undefined')));
console.log('PASS Wiki real slash/comma difficulty descriptions, authoritative boss reward amounts/routes, weekly sources and safe metadata fallback');
