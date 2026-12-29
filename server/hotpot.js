/* 香巴辣的共享桌。座位和烹饪时间由服务器记录，入席费用和奖励走存档交易。 */
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var A = require('./accounts');
var social = require('./social');
var T = require('./tx');
var H = require('../js/engine/hotpot');
var CONTENT = require('../js/engine/content');

var DIR = path.join(A.DATA_DIR, 'hotpot');
var INVITE_MS = 60000;
var rooms = new Map();
fs.mkdirSync(DIR, { recursive:true });
fs.readdirSync(DIR).filter(function (name) { return /^[0-9a-f]{24}\.json$/.test(name); }).forEach(function (name) {
  try {
    var room = JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8'));
    room.players.forEach(function (p) { if (p.drinkChosen == null) p.drinkChosen = !!p.drink; });
    if (room.id + '.json' === name) rooms.set(room.id, room);
  } catch (e) { console.error('火锅桌读取失败', name, e.message); }
});
function file(id) { return path.join(DIR, id + '.json'); }
function store(room) {
  var name = file(room.id);
  fs.writeFileSync(name + '.tmp', JSON.stringify(room));
  fs.renameSync(name + '.tmp', name);
  rooms.set(room.id, room);
}
function acc(u) {
  try { return JSON.parse(u && u.save && u.save.data['hs-account-v1'] || 'null'); } catch (e) { return null; }
}
function ticket(user) { var a = acc(A.loadUser(user)); return a && a.hotpotTicket; }
function alive(room) { return room.phase !== 'done' && room.phase !== 'cancelled'; }
function paidSeats(room) {
  var funded = Object.create(null);
  H.diners(room).forEach(function (p) {
    var t = ticket(p.user);
    if (p.sponsor) funded[p.user] = p.sponsor;
    if (!t || t.id !== room.id) return;
    if (t.cost > 0) funded[p.user] = p.user;
    (t.gifts || []).forEach(function (g) {
      var guest = room.players[g.seat];
      if (guest && !guest.left) funded[guest.user] = p.user;
    });
  });
  return funded;
}
function giftDue(room, user, a) {
  var p = H.member(room, user);
  return !!(p && p.sponsor && room.phase === 'done' && room.ended > ((a || {}).hotpotGiftSettledAt || 0));
}
function notify(room) {
  room.players.forEach(function (p) { social.toUser(p.user, { type:'hotpot-change', id:room.id }); });
}
function progress(room, now) {
  var r = JSON.parse(JSON.stringify(room));
  if (!H.advance(r, now)) return room;
  store(r); notify(r);
  if (r.phase === 'done') {
    var host = r.players.find(function (p) { return p.user === r.host; });
    require('./activity').notify([{ id:'hotpot:' + r.id, at:now, kind:'arcade', game:'hotpot',
      name:host && host.name || r.host, diners:H.diners(r).length, score:r.result.points }]);
  }
  return r;
}
function current(user, now) {
  var a = acc(A.loadUser(user)), t = a && a.hotpotTicket;
  var reserved = t && rooms.get(t.id);
  if (reserved && reserved.players.some(function (p) { return p.user === user; })) return progress(reserved, now);
  var found;
  for (var room of rooms.values()) {
    if (H.member(room, user) && (alive(room) || giftDue(room, user, a))) {
      var live = progress(room, now);
      if (alive(live) || giftDue(live, user, a)) { found = live; break; }
    }
  }
  return found || null;
}
function view(room, user, now) {
  var invitations = [];
  if (!room) rooms.forEach(function (r) {
    if (r.phase === 'lobby' && now < r.expires && r.invites.some(function (i) { return i.user === user && now < i.until; })) {
      invitations.push({ id:r.id, name:r.players.find(function (p) { return p.user === r.host; }).name });
    }
  });
  if (!room) return { ok:true, now:now, room:null, invitations:invitations };
  var out = Object.assign({}, room);
  delete out.commands;
  var funding = paidSeats(room), a = acc(A.loadUser(user)), t = a && a.hotpotTicket, E = T.engine();
  out.players = H.diners(room).map(function (p) {
    var profile = p.user === user ? a : acc(A.loadUser(p.user));
    var gender = profile ? (profile.gender === 'f' ? 'f' : 'm') : p.gender;
    return Object.assign({}, p, { gender:gender, outfit:E && profile ? E.WARDROBE.outfit(profile) : {},
      paid:!!funding[p.user], sponsor:funding[p.user] !== p.user ? funding[p.user] : undefined });
  });
  out.invites = room.invites.filter(function (i) { return now < i.until; }).map(function (i) { return i.user; });
  out.mine = !!(t && t.id === room.id) || giftDue(room, user, a);
  out.left = !H.member(room, user);
  if (!CONTENT.playerChatEnabled || out.left) delete out.chat;
  if (out.left) delete out.lastOrder;
  return { ok:true, now:now, room:out, invitations:invitations };
}
function playerName(u) { return String(acc(u).name || u.name).slice(0, 20); }
function clams(now) {
  var day = new Date(now + 28800000).toISOString().slice(0, 10);
  return crypto.createHash('sha256').update('hotpot-clams:' + day).digest()[0] < 128;
}
function chat(room, p, text, now) {
  if (!room.multiplayer || !alive(room)) return '同桌聊天只在联机用餐期间开放';
  if (p.eating) return '正在用餐，吃完后才能发送消息';
  text = typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';
  if (!text || text.length > 160) return '消息需要 1–160 个字符';
  var err = CONTENT.error(text, '聊天内容');
  if (err) return err;
  var history = room.chat || [];
  var latest = history.slice().reverse().find(function (m) { return m.user === p.user; });
  if (latest && now - latest.at < 1000) return '消息发得太快，请稍等一下';
  H.next(room);
  room.chat = history.slice(-59).concat([{ id:room.version, user:p.user, name:p.name, text:text, at:now }]);
}
function enter(u, a, now) {
  var active = current(u.name, now);
  if (active) return a.action === 'create' || a.action === 'accept' && active.id === a.id ?
    view(active, u.name, now) : { error:'你已经在另一桌，请先离开或结算' };
  var room;
  if (a.action === 'accept' || a.action === 'decline') {
    room = rooms.get(a.id);
    if (!room || room.phase !== 'lobby' || now >= room.expires ||
        !room.invites.some(function (i) { return i.user === u.name && now < i.until; })) return { error:'邀请已过期' };
    if (a.action === 'accept' && H.diners(room).length >= H.MAX_DINERS) return { error:'这桌已经坐满了' };
    room = JSON.parse(JSON.stringify(room));
    room.invites = room.invites.filter(function (i) { return i.user !== u.name; });
    if (a.action === 'accept') room.players.push({ user:u.name, name:playerName(u), gender:acc(u).gender === 'f' ? 'f' : 'm', drink:'', ice:false, drinkChosen:false });
    H.next(room); store(room); notify(room);
    return view(a.action === 'accept' ? room : null, u.name, now);
  }
  if (typeof a.multi !== 'boolean') return { error:'请选择单人或联机' };
  room = H.table(crypto.randomBytes(12).toString('hex'), u.name, playerName(u), a.multi, now, clams(now));
  room.players[0].gender = acc(u).gender === 'f' ? 'f' : 'm';
  store(room);
  return view(room, u.name, now);
}
function command(u, a, now) {
  if (['create','accept','decline'].indexOf(a.action) >= 0) return enter(u, a, now);
  var found = rooms.get(a.room);
  if (!found || !found.players.some(function (p) { return p.user === u.name; })) return { error:'找不到这桌火锅' };
  var room = progress(found, now);
  if (a.action === 'sync') { notify(room); return view(room, u.name, now); }
  var p = H.member(room, u.name);
  if (!p) return { error:'你已经离开了这桌' };
  if (typeof a.command !== 'string' || !/^[0-9a-z-]{8,48}$/.test(a.command)) return { error:'操作编号无效' };
  if ((room.commands || []).some(function (c) { return c[0] === u.name && c[1] === a.command; })) return view(room, u.name, now);
  room = JSON.parse(JSON.stringify(room));
  var err, invited;
  if (a.action === 'invite') {
    if (room.phase !== 'lobby' || !room.multiplayer || room.host !== u.name) return { error:'只有联机桌的房主能邀请' };
    if (H.diners(room).length >= H.MAX_DINERS) return { error:'这桌已经坐满了' };
    if (typeof a.user !== 'string' || a.user === u.name || !social.isOnline(a.user) || social.isBusy(a.user)) return { error:'对方当前不在线或正在对战' };
    var target = A.loadUser(a.user), targetAcc = acc(target);
    if (!targetAcc || !targetAcc.introDone || H.member(room, target.name) || current(target.name, now)) return { error:'对方目前无法加入火锅桌' };
    room.invites = room.invites.filter(function (i) { return now < i.until; });
    if (room.invites.some(function (i) { return i.user === target.name; })) return { error:'已经发过邀请，请等对方回应' };
    if (room.invites.length >= H.MAX_DINERS) return { error:'请等现有邀请得到回应' };
    room.invites.push({ user:target.name, until:now + INVITE_MS });
    invited = target.name;
    H.next(room);
  } else if (a.action === 'leave') {
    if (room.phase !== 'lobby') return { error:'已开席，可暂离后回来继续' };
    H.member(room, u.name).left = true;
    var list = H.diners(room);
    if (!list.length) H.cancel(room, now);
    else { if (room.host === u.name) room.host = list[0].user; H.next(room); }
  } else if (a.action === 'chat') {
    err = chat(room, p, a.text, now);
    if (err) return { error:err };
  } else {
    if (a.phase !== room.phase) return { error:'同桌已进入下一步，请看更新后的桌面' };
    var funded;
    err = H.action(room, u.name, a, now, function (user) {
      if (!funded) funded = paidSeats(room);
      return !!funded[user];
    });
    if (err) return { error:err };
    if (a.action === 'start') H.diners(room).forEach(function (d) {
      if (funded[d.user] !== d.user) d.sponsor = funded[d.user];
    });
  }
  room.commands = (room.commands || []).slice(-119).concat([[u.name, a.command]]);
  store(room); notify(room);
  if (invited) social.toUser(invited, { type:'hotpot-invite', id:room.id, name:playerName(u) });
  return view(room, u.name, now);
}
T.hook('hotpot', function (u, a) {
  var room = rooms.get(a.id);
  if (!room) return { err:'找不到这桌火锅' };
  room = progress(room, Date.now());
  var p = H.member(room, u.name);
  if ((a.a === 'pay' || a.a === 'treat') && room.phase === 'lobby' && p) {
    var guest = a.a === 'pay' ? p : room.multiplayer && typeof a.guest === 'string' && a.guest !== u.name && H.member(room, a.guest);
    if (!guest) return { err:'只能请已入席的同桌玩家' };
    var payer = paidSeats(room)[guest.user], cost = H.fee(guest);
    if (payer && a.a === 'treat' && payer !== u.name) return { err:'这位玩家已经付款' };
    if (payer) return { alreadyPaid:true, cost:cost };
    if (!guest.drinkChosen) return { err:a.a === 'treat' ? '对方还没有选好饮料' : '请选择饮料或勾选不喝饮料' };
    if (a.a === 'treat' && a.quote !== cost) return { err:'对方的饮料选项已变更，请确认费用后再请客' };
    return { cost:cost, seat:room.players.indexOf(guest) };
  }
  if (a.a === 'settle' && room.players.some(function (d) { return d.user === u.name; })) {
    var playerAcc = acc(u), t = playerAcc && playerAcc.hotpotTicket;
    var refundAll = room.phase === 'cancelled' || !p, refund = 0;
    if (t && t.id === room.id) {
      refund = refundAll ? t.cost : 0;
      (t.gifts || []).forEach(function (g) {
        var recipient = room.players[g.seat];
        if (refundAll || !recipient || recipient.sponsor !== u.name) refund += g.cost;
      });
    }
    if (refundAll) return { refund:refund };
    if (room.phase === 'done') {
      var result = room.result.players && room.result.players.find(function (d) { return d.user === u.name; });
      return { reward:room.result.reward, refund:refund, giftAt:giftDue(room, u.name, playerAcc) ? room.ended : undefined,
        score:result && (room.result.shared || !room.multiplayer ? room.result.points : result.points) };
    }
  }
  return { err:'这桌还不能进行这笔结算' };
});
function leaderboard(user, page) {
  var rows = [];
  A.allUsers().forEach(function (u) {
    var a = acc(u), rank = a && a.hotpotRank;
    if (a && a.introDone && rank && rank.best > 0) rows.push({
      user:u.name, name:String(a.name || u.name).slice(0, 20), best:rank.best, total:rank.total, rounds:rank.rounds
    });
  });
  rows.sort(function (a, b) { return b.best - a.best || b.total - a.total || a.user.localeCompare(b.user); });
  rows.forEach(function (r, i) { r.rank = i + 1; });
  var pages = Math.max(1, Math.ceil(rows.length / 10));
  page = Math.min(page, pages - 1);
  return { ok:true, page:page, pages:pages, rows:rows.slice(page * 10, (page + 1) * 10),
    me:rows.find(function (r) { return r.user === user; }) || null };
}
A.use(function (req, res, url) {
  if (url !== '/api/hotpot' && url !== '/api/hotpot/rank') return false;
  var who = A.whoIs(req), u = who && A.loadUser(who.user), player = acc(u);
  if (!player || !player.introDone) { A.reply(res, 401, { error:'请先登录并创建角色' }); return true; }
  if (url === '/api/hotpot/rank') {
    if (req.method !== 'GET') { A.reply(res, 405, { error:'不支持的操作' }); return true; }
    var page = Number(new URL(req.url, 'http://localhost').searchParams.get('page') || 0);
    if (!Number.isSafeInteger(page) || page < 0) { A.reply(res, 400, { error:'页码不正确' }); return true; }
    A.reply(res, 200, leaderboard(u.name, page)); return true;
  }
  if (req.method === 'GET') {
    var now = Date.now();
    A.reply(res, 200, view(current(u.name, now), u.name, now)); return true;
  }
  if (req.method !== 'POST') { A.reply(res, 405, { error:'不支持的操作' }); return true; }
  A.readBody(req, function (error, a) {
    if (error || !a || typeof a !== 'object' || typeof a.action !== 'string') return A.reply(res, 400, { error:'请求格式不对' });
    if (!CONTENT.playerChatEnabled && a.action === 'chat') return A.reply(res, 503, { error:'同桌聊天暂时关闭。' });
    var r = command(u, a, Date.now());
    A.reply(res, r.error ? 400 : 200, r);
  });
  return true;
});
setInterval(function () {
  var now = Date.now();
  rooms.forEach(function (entry) {
    try {
      var room = progress(entry, now);
      if (room.ended && now - room.ended > 86400000 && !room.players.some(function (p) {
        var a = acc(A.loadUser(p.user)), t = a && a.hotpotTicket;
        return t && t.id === room.id || giftDue(room, p.user, a);
      })) {
        fs.unlinkSync(file(room.id)); rooms.delete(room.id);
      }
    } catch (e) { console.error('火锅桌结算失败', e.message); }
  });
}, 5000).unref();
