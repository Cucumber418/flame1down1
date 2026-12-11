'use strict';

var fs = require('fs');
var path = require('path');
var A = require('./accounts');
var Tx = require('./tx');
var DIR = path.join(A.DATA_DIR, 'admin-outbox');
var ID = /^admin-[a-f0-9]{32}$/;
var ALIASES = {
  g_sand: '星砂', g_core: '圣晶石', grail: '圣杯', relPt: '放生点数', s2MonTicket: 'S2精灵兑换券',
  m_lcleaf: '叶子喵的叶片', snowCrystal: '雪晶石', highlandPt: '高地的认可', hotpotPound: '英镑', hotpotApproval: '香巴辣老板的认可',
  fertilizer: '肥料', m_psac: '蘑菇毒囊', m_hfhorn: '赫菲角片', m_sj: '沙姜', m_xml: '小米辣', m_horn: '奇声号角',
  m_mcry: '马亚尔晶体', m_cu: '马亚尔煤炭', m_fe: '马亚尔铁矿', insChip: '刻印激活晶片', fPt: '友情点', sumTok: '召唤代币',
  xmasBell: '圣诞铃铛', xmasCandy: '拐杖糖', c_exp: '经验原果', c_herb: '药草', c_rice: '米饭', c_flower: '活力花卉',
  c_bowl: '一碗饭', rename: '改名卡', mmTok: '明明代币', ctTicket: '神秘精灵兑换券', ctShare: 'S1争霸赛精灵分享券'
};
var CURRENCIES = { exp: ['经验背包', 60000000], energy: ['能量', 30000000], merit: ['功勋点', 2000000], tokens: ['竞技代币', 2000000], twTok: ['先驱代币', 2000000] };
var outbox;

function catalog() {
  var E = Tx.engine(), items = Object.assign({}, ALIASES), deco = {}, mons = {};
  [E.ITEMS, E.GROW.USE_ITEMS, E.GROW.SEEDS, E.SUMMON.INS].forEach(function (table) {
    Object.keys(table).forEach(function (k) { if (table[k].name) items[k] = table[k].name; });
  });
  Object.keys(E.GROW.HATCH).forEach(function (k) {
    var s = E.SPMAP[E.GROW.HATCH[k].sid]; items[k] = (s.evo[0] && s.evo[0].n || s.name) + '的精元';
  });
  Object.keys(E.TX.D.BASE_DECO).forEach(function (k) { var d = E.TX.D.BASE_DECO[k]; if (!d.retired) deco[k] = d.n; });
  E.SP.concat(E.EXTRA_SP).forEach(function (s) { if (!s.nodex) mons[s.id] = s.name; });
  var currencies = {};
  Object.keys(CURRENCIES).forEach(function (k) { currencies[k] = CURRENCIES[k][0]; });
  return { currencies: currencies, items: items, deco: deco, mons: mons };
}

function readOutbox() {
  if (outbox) return outbox;
  var files;
  try { files = fs.readdirSync(DIR); } catch (err) { if (err.code !== 'ENOENT') throw err; files = []; }
  var records = new Map();
  files.filter(function (f) { return f.endsWith('.json') && ID.test(f.slice(0, -5)); }).forEach(function (f) {
    var row = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    records.set(row.mail.id, row);
  });
  outbox = records;
  return outbox;
}

function byUser(id, user) {
  var row = ID.test(id) && readOutbox().get(id);
  return row && row.recipients.indexOf(user) >= 0 ? row.mail : null;
}

Tx.hook('adminMail', function (u, seen) {
  var mails = [];
  readOutbox().forEach(function (row) {
    if (!Object.prototype.hasOwnProperty.call(seen, row.mail.id) && row.recipients.indexOf(u.name) >= 0) mails.push(row.mail);
  });
  return mails.sort(function (a, b) { return a.at - b.at; });
});
Tx.hook('adminMailClaims', function (u, ids) {
  var out = {};
  ids.forEach(function (id) { var mail = byUser(id, u.name); if (mail) out[id] = mail.att; });
  return out;
});

function validate(input) {
  var C = catalog(), att = {};
  if (!Array.isArray(input) || input.length > 40) return null;
  function known(table, key) { return typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key); }
  for (var i = 0; i < input.length; i++) {
    var x = input[i];
    if (!x || !known(C, x.kind) || !known(C[x.kind], x.key) || !Number.isSafeInteger(x.count) || x.count < 1) return null;
    if (x.kind === 'currencies') {
      att[x.key] = (att[x.key] || 0) + x.count;
      if (att[x.key] > CURRENCIES[x.key][1]) return null;
    } else if (x.kind === 'mons') {
      if (x.count > 20 || !Number.isInteger(x.level) || x.level < 1 || x.level > Tx.engine().ACC.BASE_CAP) return null;
      if (!att.mons) att.mons = [];
      if (att.mons.length + x.count > 20) return null;
      for (var j = 0; j < x.count; j++) att.mons.push({ sid: x.key, lv: x.level });
    } else {
      if (!att[x.kind]) att[x.kind] = {};
      var bucket = att[x.kind];
      bucket[x.key] = (bucket[x.key] || 0) + x.count;
      if (bucket[x.key] > 200000) return null;
    }
  }
  return att;
}

function send(body) {
  var title = typeof body.title === 'string' ? body.title.trim() : '';
  var content = typeof body.body === 'string' ? body.body.trim() : '';
  if (!title || title.length > 100 || content.length > 2000 ||
      (body.scope !== 'all' && body.scope !== 'one') || typeof body.id !== 'string' || !ID.test('admin-' + body.id)) {
    return { error: '请检查收件范围、标题和正文。标题最多 100 字，正文最多 2,000 字。' };
  }
  var id = 'admin-' + body.id, att = validate(body.attachments), name = body.scope === 'one' && body.user;
  if (!att || (!content && !Object.keys(att).length)) return { error: '请填写正文或选择有效的附件' };
  var rows = readOutbox(), old = rows.get(id);
  if (old) {
    if (old.scope !== body.scope || old.name !== name || old.mail.title !== title || old.mail.body !== content ||
        JSON.stringify(old.mail.att) !== JSON.stringify(att)) return { error: '邮件提交内容已改变，请重新发起发送' };
    return { id: id, count: old.recipients.length, already: true };
  }
  var recipients = A.listUsers().map(function (u) { return u.name; }).filter(function (u) { return body.scope === 'all' || u === name; });
  if (!recipients.length) return { error: '没有匹配的收件人' };
  var row = { scope: body.scope, name: name, recipients: recipients, mail: { id: id, at: Date.now(), title: title, body: content, att: att } };
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  var file = path.join(DIR, id + '.json'), temp = file + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(row), { mode: 0o600 });
  fs.renameSync(temp, file);
  rows.set(id, row);
  return { id: id, count: recipients.length };
}

module.exports = { catalog: catalog, send: send };
