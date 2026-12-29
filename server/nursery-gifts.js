'use strict';

var crypto = require('crypto');
var A = require('./accounts');
var tx = require('./tx');
var E = tx.engine();
var CONTENT = require('../js/engine/content');
var ACCOUNT = /^[一-龥A-Za-z0-9_]{2,16}$/;
var ID = /^[a-f0-9]{32}$/;
var pending = new Set();

function no(err) { return { ok:false, err:err }; }
function saveOf(u) {
  try { return JSON.parse(u && u.save && u.save.data && u.save.data['hs-account-v1'] || 'null'); }
  catch (e) { return null; }
}
function display(a, u) { return String(a.name || u.name).slice(0, 20); }

// 扣除精元与写入发件箱一起保存。收件箱使用同一礼物 ID 去重，落盘后才清除待投递状态。
function deliver(name) {
  var sender = A.loadUser(name);
  var outbox = sender && sender.nurseryOutbox;
  if (!outbox) return pending.delete(name);
  var requests = Object.keys(outbox).filter(function (request) { return outbox[request].gift; });
  requests.forEach(function (request) {
    var row = outbox[request];
    var recipient = A.loadUser(row.to);
    if (!recipient) throw new Error('找不到精元礼物的收件账号');
    var inbox = recipient.nurseryInbox || (recipient.nurseryInbox = {});
    if (!inbox[row.gift.id]) {
      inbox[row.gift.id] = row.gift;
      A.saveUser(recipient);
    }
    delete row.gift;
  });
  if (requests.length) A.saveUser(sender);
  pending.delete(name);
}
function retry(name) {
  try { deliver(name); }
  catch (e) { console.error('精元礼物投递待重试', e.message); }
}

function send(u, a, args) {
  if (typeof args.id !== 'string' || !ID.test(args.id)) return no('赠送请求无效，请重新选择礼物。');
  if (typeof args.to !== 'string' || !ACCOUNT.test(args.to)) return no('请输入或选择有效的船员账号。');
  var k = args.k;
  if (!E.GROW.giftableEssence(k)) return no('这种精元无法赠送。');
  if (typeof args.note !== 'string' || args.note.length > E.NURSERY_GIFTS.LIMIT) return no('寄语最多写 ' + E.NURSERY_GIFTS.LIMIT + ' 个字符。');
  var note = CONTENT.playerChatEnabled ? args.note.trim() : '', error = CONTENT.error(note, '寄语');
  if (error) return no(error);
  var outbox = u.nurseryOutbox || (u.nurseryOutbox = {}), previous = outbox[args.id];
  var stock = {}, have = Number((a.items || {})[k]) || 0;
  if (previous) {
    if (previous.k !== k || previous.to.toLowerCase() !== args.to.toLowerCase()) return no('赠送请求已使用，请重新选择礼物。');
    stock[k] = have;
    return { ok:true, name:previous.name, stock:stock, unchanged:true };
  }
  if (have < 1) return no('你没有这份精元。');
  var other = A.loadUser(args.to), recipient = saveOf(other);
  if (!recipient || !recipient.introDone) return no('找不到已创建角色的船员，请核对账号。');
  if (other.name === u.name) return no('请选择另一位船员。');
  var gift = { id:crypto.randomBytes(16).toString('hex'), from:u.name, name:display(a, u), k:k, note:note, at:Date.now() };
  outbox[args.id] = { to:other.name, name:display(recipient, other), k:k, gift:gift };
  pending.add(u.name);
  // 交易处理在同一调用栈内保存账号。投递从磁盘重读已经提交的发件箱。
  setImmediate(function () { retry(u.name); });
  stock[k] = have - 1;
  return { ok:true, name:outbox[args.id].name, stock:stock };
}

function claim(u, a, ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > E.NURSERY_GIFTS.PAGE ||
      ids.some(function (id) { return typeof id !== 'string' || !ID.test(id); })) return no('请选择要收下的精元。');
  var inbox = u.nurseryInbox || {};
  var gifts = Array.from(new Set(ids)).map(function (id) { return inbox[id]; });
  if (gifts.some(function (g) { return !g; })) return no('找不到这份精元，请重新打开礼物面板。');
  var stock = {}, got = [];
  gifts.forEach(function (g) {
    if (stock[g.k] == null) stock[g.k] = Number((a.items || {})[g.k]) || 0;
    if (g.claimed) return;
    stock[g.k]++;
    inbox[g.id] = { k:g.k, claimed:true };
    got.push(g.id);
  });
  return { ok:true, stock:stock, got:got, unchanged:!got.length };
}

tx.hook('nurseryGift', function (u, args, acc) {
  if (!acc.introDone) return no('请先创建角色。');
  if (args.a === 'send') return send(u, acc, args);
  if (args.a === 'claim') return claim(u, acc, args.ids);
  return no('无效的精元赠送操作。');
});

A.use(function (req, res, url) {
  if (url !== '/api/nursery-gifts' || req.method !== 'GET') return false;
  var who = A.whoIs(req), u = who && A.loadUser(who.user);
  if (!u) { A.reply(res, 401, { error:'请登录账号后查看礼物。' }); return true; }
  if (!E) { A.reply(res, 503, { error:'暂时无法查看礼物，请稍后重试。' }); return true; }
  var gifts = Object.values(u.nurseryInbox || {}).filter(function (g) { return !g.claimed; });
  gifts.sort(function (a, b) { return a.at - b.at; });
  var page = gifts.slice(0, E.NURSERY_GIFTS.PAGE);
  if (!CONTENT.playerChatEnabled) page = page.map(function (gift) { return Object.assign({}, gift, { note:'' }); });
  A.reply(res, 200, { gifts:page, more:gifts.length > E.NURSERY_GIFTS.PAGE });
  return true;
});

if (E) {
  A.allUsers().forEach(function (u) {
    if (Object.values(u.nurseryOutbox || {}).some(function (entry) { return entry.gift; })) pending.add(u.name);
  });
  pending.forEach(retry);
  setInterval(function () { pending.forEach(retry); }, 15000).unref();
}
