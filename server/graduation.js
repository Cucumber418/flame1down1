/* Shared photo sets contain poses and outfit choices. The actual photos stay on each device. */
'use strict';
const crypto = require('crypto');
const A = require('./accounts');
const social = require('./social');
const T = require('./tx');

const rooms = new Map();
const members = new Map();
const ROOM_TTL = 20 * 60000;
const INVITE_TTL = 60000;
const MAX_PLAYERS = 4;
const MAX_PENDING = 3;

function account(user) {
  const record = A.loadUser(user);
  try { return JSON.parse(record && record.save && record.save.data && record.save.data['hs-account-v1'] || 'null'); }
  catch (err) { return null; }
}
function pose(value, camera, mon) {
  if (!value || ![value.x, value.y, value.zoom].every(Number.isFinite)) return null;
  const min = camera ? 15 : 2, max = 100 - min;
  if (value.x < min || value.x > max || value.y < min || value.y > max ||
      value.zoom < (camera ? 1 : .45) || value.zoom > (camera ? 2.4 : 2.2)) return null;
  const next = { x:value.x, y:value.y, zoom:value.zoom };
  if (mon && value.facing !== undefined) {
    if (value.facing !== 'left' && value.facing !== 'right') return null;
    next.facing = value.facing;
  }
  return next;
}
function cast(E, player, data, old) {
  const mons = E.WARDROBE.photoMons(player, data.mons);
  if (!mons) return null;
  const graduating = !E.WARDROBE.graduated(player);
  return {
    name:String(player.name || '').slice(0, 24), gender:player.gender === 'f' ? 'f' : 'm',
    graduating:graduating, outfit:graduating ? E.WARDROBE.PHOTO_UNIFORM : E.WARDROBE.photoOutfit(player, data.outfit || E.WARDROBE.outfit(player)),
    pose:old ? old.pose : { x:50, y:76, zoom:1 },
    mons:mons.map((m, i) => {
      const prior = old && old.mons.find(p => p.u === m.u);
      return { ...m, pose:prior ? prior.pose : { x:Math.max(2, Math.min(98, [-11, 11, -21][i] + (old ? old.pose.x : 50))),
        y:83 + (i % 2) * 3, zoom:1 } };
    })
  };
}
function notify(room) {
  for (const p of room.players) social.toUser(p.user, { type:'graduation-change', id:room.id });
}
function removeRoom(room) {
  rooms.delete(room.id);
  for (const p of room.players) members.delete(p.user);
  notify(room);
}
function prune(now) {
  for (const room of rooms.values()) {
    if (room.expires <= now) removeRoom(room);
    else for (const [user, until] of room.invites) if (until <= now) room.invites.delete(user);
  }
}
function view(room, user) {
  if (!room) return { ok:true, room:null };
  const { id, host, backdrop, camera, players, version, photo } = room;
  return { ok:true, room:{ id, host, backdrop, camera, players, version, photo,
    invites:user === host ? Array.from(room.invites.keys()) : [] } };
}
function command(E, user, player, p, now) {
  const current = rooms.get(members.get(user));
  if (p.action === 'close') {
    if (!current || current.id !== p.id) return view(current, user);
    if (current.host === user) removeRoom(current);
    else {
      current.players = current.players.filter(member => member.user !== user);
      members.delete(user);
      current.version++;
      notify(current);
    }
    return view(null, user);
  }
  if (p.action === 'decline') {
    const offered = rooms.get(p.id);
    if (offered && offered.invites.delete(user)) { offered.version++; notify(offered); }
    return view(current, user);
  }
  if (p.action === 'open' || p.action === 'accept') {
    if (current) return p.action === 'open' || current.id === p.id ? view(current, user) : { error:'请先离开当前的合照。' };
    const picked = cast(E, player, p);
    if (!picked) return { error:'请选择最多 3 只自己拥有的精灵。' };
    if (p.action === 'open') {
      if (picked.graduating) return { error:'拍完毕业照后就可以邀请好友。' };
      if (!Object.prototype.hasOwnProperty.call(E.WARDROBE.PHOTO_BACKDROPS, p.backdrop)) return { error:'请先选择拍照位置。' };
      const camera = pose(p.camera, true);
      if (!camera) return { error:'取景位置无效。' };
      if (Array.isArray(p.layout)) {
        picked.pose = pose(p.layout[0] && p.layout[0].pose, false) || picked.pose;
        for (const mon of picked.mons) {
          const start = p.layout.slice(1, 4).find(m => m && m.u === mon.u);
          if (start) mon.pose = pose(start.pose, false, true) || mon.pose;
        }
      }
      const id = crypto.randomBytes(12).toString('hex');
      const room = { id, host:user, backdrop:p.backdrop, camera, players:[{ user, ...picked }], invites:new Map(), version:1, photo:null, expires:now+ROOM_TTL };
      rooms.set(id, room);
      members.set(user, id);
      return view(room, user);
    }
    const room = rooms.get(p.id);
    if (!room || !room.invites.has(user) || !social.isOnline(room.host)) return { error:'合照邀请已失效。' };
    if (room.players.length >= MAX_PLAYERS) return { error:'合照位置已经满了。' };
    picked.pose.x = [50, 64, 33, 76][room.players.length];
    picked.mons.forEach((mon, i) => { mon.pose.x = Math.max(2, Math.min(98, picked.pose.x + [-10, 9, -16][i])); });
    room.players.push({ user, ...picked });
    room.invites.delete(user);
    members.set(user, room.id);
    room.version++;
    room.expires = now + ROOM_TTL;
    notify(room);
    return view(room, user);
  }
  if (!current || current.id !== p.id) return { error:'这场合照已经结束。' };
  const host = current.host === user;
  const me = current.players.find(member => member.user === user);
  if (p.action === 'invite') {
    if (!host || typeof p.user !== 'string' || !social.isOnline(p.user) || social.isBusy(p.user) || p.user === user ||
        members.has(p.user) || !A.loadUser(p.user)) return { error:'该玩家现在无法参加合照。' };
    if (current.players.length >= MAX_PLAYERS || current.invites.size >= MAX_PENDING || current.invites.has(p.user)) return { error:'合照已满，或正在等待邀请回应。' };
    current.invites.set(p.user, now + INVITE_TTL);
    social.toUser(p.user, { type:'graduation-invite', id:current.id, name:me.name });
  } else if (p.action === 'cast') {
    const picked = cast(E, player, p, me);
    if (!picked) return { error:'请选择最多 3 只自己拥有的精灵。' };
    Object.assign(me, picked);
  } else if (p.action === 'backdrop') {
    if (!host || !Object.prototype.hasOwnProperty.call(E.WARDROBE.PHOTO_BACKDROPS, p.backdrop)) return { error:'请由拍照者切换背景。' };
    current.backdrop = p.backdrop;
  } else if (p.action === 'move') {
    const moved = pose(p.pose, p.camera === true, p.mon != null && !p.camera);
    if (!moved) return { error:'取景位置无效。' };
    if (p.camera === true && host) current.camera = moved;
    else if (!p.camera && (host || p.user === user)) {
      const owner = current.players.find(member => member.user === p.user);
      const subject = p.mon == null ? owner : owner && owner.mons.find(m => m.u === p.mon);
      if (!subject) return { error:'这个拍照对象已离开。' };
      subject.pose = Object.assign({}, subject.pose, moved);
    } else return { error:'请由拍照者调整该对象。' };
  } else if (p.action === 'snap') {
    if (!host) return { error:'请由拍照者按下快门。' };
    current.photo = {
      seq:current.version + 1, backdrop:current.backdrop, camera:current.camera,
      players:JSON.parse(JSON.stringify(current.players))
    };
  } else return { error:'未知的拍照操作。' };
  current.version++;
  current.expires = now + ROOM_TTL;
  notify(current);
  return view(current, user);
}

A.use((req, res, url) => {
  if (url !== '/api/graduation') return false;
  const who = A.whoIs(req);
  const E = T.engine();
  if (!who) { A.reply(res, 401, { error:'请先登录。' }); return true; }
  if (!E) { A.reply(res, 503, { error:'拍照服务暂不可用。' }); return true; }
  if (req.method === 'GET') {
    prune(Date.now());
    A.reply(res, 200, view(rooms.get(members.get(who.user)), who.user));
  } else if (req.method === 'POST') {
    A.readBody(req, (error, params) => {
      if (error || !params || typeof params.action !== 'string') return A.reply(res, 400, { error:'请求格式不对。' });
      const player = account(who.user), now = Date.now();
      if (!player || !player.introDone || !Array.isArray(player.mons)) return A.reply(res, 409, { error:'角色存档还没同步。' });
      prune(now);
      const result = command(E, who.user, player, params, now);
      A.reply(res, result.error ? 400 : 200, result);
    });
  } else A.reply(res, 405, { error:'不支持的操作。' });
  return true;
});
setInterval(() => prune(Date.now()), 30000).unref();
