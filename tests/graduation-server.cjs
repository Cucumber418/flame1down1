'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-graduation-'));
process.env.DATA_DIR = dir;

const A = require('../server/accounts');
const E = require('../server/tx').engine();
const social = require('../server/social');
require('../server/graduation');

const server = http.createServer((req, res) => {
  if (!A.handle(req, res)) { res.statusCode = 404; res.end(); }
});
const sockets = [];
const read = user => JSON.parse(A.loadUser(user).save.data['hs-account-v1']);

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function api(route, token, body) {
    const res = await fetch(base + route, {
      method:body ? 'POST' : 'GET',
      headers:{ 'Content-Type':'application/json', ...(token ? { Authorization:'Bearer ' + token } : {}) },
      body:body && JSON.stringify(body)
    });
    return { status:res.status, ...await res.json() };
  }
  async function register(user) {
    const a = { v:1, name:user, introDone:true, created:Date.now(), next:1, mons:[], teams:[[]], active:0, items:{}, energy:5300,
      wardrobeFound:{ graduationCap:true, miepuHair:true } };
    const m = E.ACC.newMon(a,'leaf',12,{ now:Date.now(), rand:() => .5 });
    const res = await api('/api/register',null,{ user, pass:'graduation-test-password', data:{ 'hs-account-v1':JSON.stringify(a) } });
    assert(res.token);
    const messages = [], ws = { readyState:1, send(data) { messages.push(JSON.parse(data)); } };
    social.onOpen(ws); social.onMessage(ws,{ type:'auth', token:res.token }); sockets.push(ws);
    return {
      user, mon:m.u, messages,
      photo:body => api('/api/graduation',res.token,body),
      wardrobe:args => api('/api/tx',res.token,{ op:'wardrobe', args })
    };
  }
  const host = await register('gradhost'), guest = await register('gradguest'), stranger = await register('gradother');
  const backdrop = 'graduation_entry', camera = { x:50, y:50, zoom:1 };
  assert.equal((await api('/api/graduation')).status,401);
  assert.deepEqual(read(host.user).wardrobeFound,{});
  assert.equal((await host.photo({ action:'open', backdrop, camera, mons:[host.mon] })).status,400);
  assert.equal((await host.wardrobe({ a:'graduate', backdrop, mons:[host.mon,host.mon] })).status,400);
  assert.equal((await host.wardrobe({ a:'graduate', backdrop, mons:[999999] })).status,400);
  const finish = { a:'graduate', backdrop, mons:[] };
  assert((await Promise.all([host.wardrobe(finish),host.wardrobe(finish)])).every(r => r.ok));
  assert.deepEqual(read(host.user).wardrobeFound,{ graduationCap:true, graduationGown:true });
  assert.equal(read(host.user).outfit,undefined);
  assert((await host.wardrobe({ a:'buy', k:'miepuHair', n:1 })).ok);
  assert.equal(read(host.user).energy,300);

  const initialPose = { x:34, y:87, zoom:.9, facing:'left' };
  const open = await host.photo({ action:'open', backdrop, camera, mons:[host.mon], outfit:{ hair:'miepuHair', face:'dogeGlasses' },
    layout:[{}, { u:host.mon, pose:initialPose }] });
  assert(open.ok);
  const id = open.room.id;
  const doIn = (actor, action, rest={}) => actor.photo({ id, action, ...rest });
  assert.deepEqual(open.room.players[0].outfit,{ hair:'miepuHair' });
  assert.deepEqual(open.room.players[0].mons[0].pose,initialPose);
  assert.equal((await doIn(stranger,'accept',{ mons:[] })).status,400);
  assert((await doIn(host,'invite',{ user:guest.user })).ok);
  assert(guest.messages.some(m => m.type === 'graduation-invite' && m.id === id));
  const takeSeat = await doIn(guest,'accept',{ mons:[], outfit:{ hair:'miepuHair' } });
  assert.deepEqual(takeSeat.room.players[1].outfit,JSON.parse(JSON.stringify(E.WARDROBE.PHOTO_UNIFORM)));
  assert((await doIn(host,'cast',{ mons:[] })).ok);
  const empty = (await doIn(host,'snap')).room.photo;
  assert(empty.players.every(p => p.mons.length === 0));
  assert((await guest.wardrobe({ a:'graduate', backdrop, mons:[] })).ok);
  assert((await doIn(guest,'cast',{ mons:[guest.mon] })).ok);
  const moved = { x:72, y:86, zoom:1.25, facing:'left' };
  assert.equal((await doIn(guest,'move',{ user:host.user, pose:moved })).status,400);
  assert.equal((await doIn(guest,'move',{ user:guest.user, mon:guest.mon, pose:{ ...moved, facing:'up' } })).status,400);
  assert((await doIn(guest,'move',{ user:guest.user, mon:guest.mon, pose:{ ...moved, facing:'right' } })).ok);
  assert((await doIn(guest,'move',{ user:guest.user, mon:guest.mon, pose:moved })).ok);
  assert((await doIn(guest,'move',{ user:guest.user, mon:guest.mon, pose:{ x:71, y:86, zoom:1.25 } })).ok);
  assert.equal((await doIn(guest,'snap')).status,400);
  const snap = (await doIn(host,'snap')).room.photo;
  assert.deepEqual(snap.players[1].mons[0].pose,{ ...moved, x:71 });
  assert((await doIn(guest,'move',{ user:guest.user, mon:guest.mon, pose:{ ...moved, x:66 } })).ok);
  assert.deepEqual((await guest.photo()).room.photo,snap);
  assert.equal((await stranger.photo()).room,null);
  assert((await doIn(host,'close')).ok);
  assert.equal((await guest.photo()).room,null);
  console.log('PASS protected graduation set, empty solo and group photos, shared facing, and frozen captures');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  sockets.forEach(ws => social.onClose(ws));
  server.close(); server.closeAllConnections(); fs.rmSync(dir,{ recursive:true, force:true });
});
