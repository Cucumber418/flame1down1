'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../server/tx').engine();
const env = { now: Date.now(), rand: () => .5 };
const copy = a => JSON.parse(JSON.stringify(a));
function account(sid = 'leaf') {
  const a = { v: 1, name: '熔岩旅人', introDone: true, next: 1, mons: [], teams: [[]], active: 0, story: {}, items: { c_rice: 120 }, exp: 0, energy: 0 };
  const m = E.ACC.newMon(a, sid, 30, env); a.teams[0].push(m.u); return a;
}
const tx = (a, args) => E.TX.run(a, 'story', args, env);
const done = (a, site) => tx(a, { a: 'done', site });
let a = account();
assert(!E.STY.unlocked(a, 'pp1', env)); assert(!done(a, 'pp1').ok);
a.story.kb8 = { done: true };
assert(E.STY.unlocked(a, 'pp1', env));
assert(!done(a, 'pp2').ok); assert(!tx(a, { a: 'checkType', site: 'pp2', id: 'cooling' }).ok);
assert(!tx(a, { a: 'pay', site: 'pp3', id: 'turkeyRice' }).ok);
assert(done(a, 'pp1').ok);
assert(!done(a, 'pp2').ok);
// Owning a water creature in the warehouse does not satisfy the equipped-team gate.
const water = E.ACC.newMon(a, 'squid', 30, env);
assert(!tx(a, { a: 'checkType', site: 'pp2', id: 'cooling' }).ok);
a.teams[1] = [water.u];
assert(!tx(a, { a: 'checkType', site: 'pp2', id: 'cooling' }).ok);
for (const sid of ['squid', 'cooper', 'inkarm']) {
  const b = account(sid); b.story.pp1 = { done: true };
  assert(tx(b, { a: 'checkType', site: 'pp2', id: 'cooling' }).ok, sid);
  assert(b.story.pp2.checked.cooling); assert(done(b, 'pp2').ok);
}
a.active = 1;
assert(!tx(a, { a: 'checkType', site: 'pp2', id: '__proto__' }).ok);
assert(!tx(a, { a: 'checkType', site: 'pp3', id: 'cooling' }).ok);
assert(tx(a, { a: 'checkType', site: 'pp2', id: 'cooling' }).ok);
let before = copy(a); assert(tx(a, { a: 'checkType', site: 'pp2', id: 'cooling' }).again); assert.deepEqual(copy(a), before);
assert(done(a, 'pp2').ok); assert(!done(a, 'pp3').ok);
a.items.c_rice = 99; before = copy(a);
assert(!tx(a, { a: 'pay', site: 'pp3', id: 'turkeyRice' }).ok); assert.equal(a.items.c_rice, 99); assert(!a.story.pp3.paid.turkeyRice);
a.items.c_rice = 120;
assert(tx(a, { a: 'pay', site: 'pp3', id: 'turkeyRice', n: 0 }).ok); assert.equal(a.items.c_rice, 20);
before = copy(a); assert(tx(a, { a: 'pay', site: 'pp3', id: 'turkeyRice' }).again); assert.deepEqual(copy(a), before);
assert(done(a, 'pp3').ok); before = copy(a); assert(done(a, 'pp3').again); assert.deepEqual(copy(a), before);
assert.equal(a.exp, 9000); assert.equal(a.energy, 3600); assert.equal(a.items.g_core, 3);
assert(!a.chapters || !a.chapters.ch3, 'unfinished upper half must not grant a full chapter reward');
const script = E.STORY_SCRIPT;
// Keep saved reading positions and mandatory gates stable while adding optional dialogue branches.
for (const [site, length, choiceAt, responseAt] of [['pp1',31,7,8],['pp2',30,25,26],['pp3',37,21,22]]) {
  const rows=script[site];assert.equal(rows.length,length);assert.deepEqual(Array.from(rows[choiceAt].choice,c=>c.k),['a','b']);
  assert.equal(rows[responseAt].only,'b');
  for(const branch of ['a','b']){
    const path=rows.filter(st=>!st.only||st.only===branch);
    assert.equal(path.includes(rows[responseAt]),branch==='b');
    if(site==='pp1'){assert(path.some(st=>st.tableau==='tracker'));assert(path.some(st=>st.card==='pompeii'));}
    if(site==='pp2')assert(path.some(st=>st.check==='cooling'));
    if(site==='pp3'){assert(path.some(st=>st.pay&&st.pay.id==='turkeyRice'));assert(path.some(st=>st.tableau==='turkeyRush'));}
  }
}
assert.equal(script.pp2[5].check,'cooling');assert.equal(script.pp3[25].pay.id,'turkeyRice');
assert(script.pp1.some(st => st.card === 'pompeii' && st.bgm === 'warriorsCity'));
assert(script.pp1.some(st => st.tableau === 'tracker'));
assert(script.pp3.some(st => st.tableau === 'turkeyRush'));
for (const id of ['pp1', 'pp2', 'pp3']) for (const st of script[id]) if (st.bg) assert(fs.existsSync(path.join(__dirname, '..', E.BG[st.bg].split('?')[0])), st.bg);
assert(fs.existsSync(path.join(__dirname, '../images/cg/pp_title.webp')));
console.log('PASS Pompeii prerequisite chain, server water/ice OR gate on active team, paid rice checkpoint/idempotency/rewards, unfinished chapter and story assets');
