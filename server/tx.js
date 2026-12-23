/*
 * 交易结算（2026-10-24）：商城、各种代币商店、温泉、茶室扩容、矿石换能量、明明代币抽奖
 *
 * 规则和价格不写在这里，写在 js/engine/tx.js（浏览器也加载同一份）。服务器启动时把游戏的数据和引擎脚本
 * （index.html 里列出的 js/data/*、js/engine/*）加载进一个独立的运行环境，用里面的 TX.run 在服务器保存的存档上结算。
 *
 * 接口（需要登录）：
 *   POST /api/tx { op, args, v }   结算一笔交易。op 见 js/engine/tx.js 的 OPS；v 是浏览器加载的游戏版本
 *     成功 → { ok, rev, now, rolls }   rev 是存档新版本号；now、rolls 是结算用到的时间和随机数，浏览器用它们重算一遍
 *     失败 → 400 { error }（余额不足等）/ 409 { error, update: true }（游戏已更新，要刷新页面）
 *   GET  /api/version            → { v }   当前游戏版本（网页和脚本内容的指纹），浏览器发现变了就提示刷新
 *
 * 每笔交易记在 DATA_DIR/ledger.log（一行一笔：时间、账号、操作、余额变化），方便以后查账。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var crypto = require('crypto');
var A = require('./accounts');
var summonHistory = require('./summon-history');

var ROOT = path.resolve(__dirname, '..');
var LEDGER = path.join(A.DATA_DIR, 'ledger.log');

/* ---------- 游戏版本：网页、样式、脚本内容的指纹（部署后内容变了，指纹就变） ---------- */
function walk(dir, out) {
  fs.readdirSync(dir).sort().forEach(function (f) {
    var p = path.join(dir, f), s = fs.statSync(p);
    if (s.isDirectory()) walk(p, out); else if (/\.(js|css|html)$/.test(f)) out.push(p);
  });
  return out;
}
function computeVersion(rulesOnly) {
  var h = crypto.createHash('sha1');
  (rulesOnly ? walk(path.join(ROOT, 'js/data'), []).filter(function (f) { return ['assets.js','changelog.js','monchanges.js','chatter.js','avfocus.js','ship-map.js'].indexOf(path.basename(f)) < 0; }).concat(walk(path.join(ROOT, 'js/engine'), [])) : [path.join(ROOT, 'index.html')].concat(walk(path.join(ROOT, 'css'), []), walk(path.join(ROOT, 'js'), []))).forEach(function (f) {
    h.update(path.relative(ROOT, f)); h.update(fs.readFileSync(f));
  });
  return h.digest('hex').slice(0, 12);
}
var VERSION = computeVersion(), RULES_VERSION = computeVersion(true);

/* ---------- 加载游戏规则 ---------- */
// 加载失败（比如服务器上的 Node.js 太老、不认识某种新写法）时不让整个服务器挂掉：只是暂时不能兑换，原因记在 LOAD_ERR 里（/status 能看到）
var TX = null, LOAD_ERR = null, ENGINE = null;   // ENGINE：加载了游戏数据和对战引擎的运行环境（联网对战的服务器裁判也用它，见 pvp.js）
try {
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var files = [];
  html.replace(/'(js\/(?:data|engine)\/[^']+\.js)'/g, function (m, f) { files.push(f); return m; });
  var ctx = vm.createContext({ console: console, window: {}, atob: function (b) { return Buffer.from(String(b), 'base64').toString('binary'); }, TextDecoder: typeof TextDecoder !== 'undefined' ? TextDecoder : require('util').TextDecoder });   // atob、TextDecoder：钻头考核的题库要解码（world.js）
  files.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); });
  TX = vm.runInContext('TX', ctx);
  if (!TX || typeof TX.run !== 'function') throw new Error('js/engine/tx.js 里没有 TX');
  ENGINE = ctx;
} catch (e) { TX = null; LOAD_ERR = String(e && e.stack || e).split('\n').slice(0, 3).join(' | '); console.error('交易规则加载失败：', LOAD_ERR); }

/* ---------- 记账 ---------- */
function wallet(acc) {
  return { exp: acc.exp || 0, energy: acc.energy || 0, tokens: acc.tokens || 0, twTok: (acc.tower && acc.tower.tok) || 0, items: Object.assign({}, acc.items || {}) };
}
function diff(a, b) {
  var o = {};
  ['exp', 'energy', 'tokens', 'twTok'].forEach(function (k) { if (b[k] !== a[k]) o[k] = b[k] - a[k]; });
  var it = {}, keys = Object.keys(a.items).concat(Object.keys(b.items));
  keys.forEach(function (k) { var d = (b.items[k] || 0) - (a.items[k] || 0); if (d) it[k] = d; });
  if (Object.keys(it).length) o.items = it;
  return o;
}
function ledger(name, op, args, change) {
  var entry = { t: new Date().toISOString(), u: name, op: op, args: args, d: change };
  if (op === 'summon') entry.summonRecorded = true;
  try { fs.appendFileSync(LEDGER, JSON.stringify(entry) + '\n'); } catch (e) {}
}

/* ---------- 接口 ---------- */
A.use(function (req, res, url) {
  if (url === '/api/version' && req.method === 'GET') { A.reply(res, 200, { v: VERSION, rules: RULES_VERSION }); return true; }
  if (url === '/api/ship-guests' && req.method === 'GET') {
    var now = Date.now();
    if (!ENGINE) { A.reply(res, 503, { error: '舰内轮换暂不可用' }); return true; }
    A.reply(res, 200, { now: now, visits: ENGINE.SHIPGUESTS.all(now) });
    return true;
  }
  if (url === '/api/summon-history' && req.method === 'GET') {
    var session = A.whoIs(req), account = session && A.loadUser(session.user);
    if (!account) { A.reply(res, 401, { error: '请登录账号后查看。' }); return true; }
    var query = new URL(req.url, 'http://localhost').searchParams;
    summonHistory.page(LEDGER, account, query.get('pool'), query.get('cursor')).then(function (p) {
      if (!p) A.reply(res, 400, { error: '抽卡记录查询条件有误。' });
      else A.reply(res, 200, p);
    }).catch(function (err) {
      console.error('抽卡记录读取失败', err.message);
      A.reply(res, 503, { error: '抽卡记录暂时无法读取，请稍后重试。' });
    });
    return true;
  }
  if (url !== '/api/tx' || req.method !== 'POST') return false;
  A.readBody(req, function (err, body) {
    if (err || !body || typeof body !== 'object') return A.reply(res, 400, { error: '请求格式不对' });
    var who = A.whoIs(req), u = who && A.loadUser(who.user);
    if (!u) return A.reply(res, 401, { error: '登录已失效，请重新登录' });
    if (!TX) return A.reply(res, 503, { error: '服务器暂时不能处理兑换，请联系管理员。' });
    if (body.rules ? body.rules !== RULES_VERSION : body.v && body.v !== VERSION) return A.reply(res, 409, { error: '游戏已经更新了，请刷新页面后再操作。', update: true, v: VERSION });
    var raw = u.save && u.save.data && u.save.data['hs-account-v1'];
    var acc = null; try { acc = JSON.parse(raw || 'null'); } catch (e) {}
    if (!acc || typeof acc !== 'object') return A.reply(res, 409, { error: '存档还没同步到服务器，请稍后再试。' });
    var op = String(body.op || ''), args = body.args && typeof body.args === 'object' && !Array.isArray(body.args) ? body.args : {};
    if (op === 'nurseryGift' && body.rev !== u.save.rev) {
      return A.reply(res, 409, { error:'精元库存需要同步，请刷新后重试。', save:{ data:u.save.data, rev:u.save.rev, savedAt:u.save.savedAt } });
    }
    var before = wallet(acc), now = Date.now(), rand = TX.recorder(), r, ext = {};
    var flightBefore = acc.starflight && acc.starflight.last && acc.starflight.last.id;
    // fetch：交易要用的、只有服务器知道的资料（比如助战被借用了几次、大乱斗的结果）；结果一起发给浏览器重放用
    var fetch = function (k, arg) { var v = HOOKS[k] ? HOOKS[k](u, arg, acc) : null; ext[k] = v === undefined ? null : v; return ext[k]; };
    if (['farm', 'home', 'release', 'seedShop', 'forge', 'hatch'].indexOf(op) >= 0) {
      ext.farmBefore = acc.farm ? JSON.parse(JSON.stringify(acc.farm)) : null;
      if (acc.home && Array.isArray(acc.home.mons)) ext.homeMonsBefore = JSON.parse(JSON.stringify(acc.home.mons));
    }
    if (op === 'forge' || op === 'release') ext.forgeBefore = acc.forge ? JSON.parse(JSON.stringify(acc.forge)) : null;
    if (op === 'vocabulary') ext.vocabularyBefore = {
      ratings:acc.vocabulary ? Object.assign({}, acc.vocabulary) : null,
      exp:Number(acc.exp) || 0, coins:Number((acc.items || {}).vocabCoin) || 0
    };
    try { r = TX.run(acc, op, args, { now: now, rand: rand, data: u.save.data, user: u.name, fetch: fetch }); } catch (e) { console.error('交易出错', op, e); return A.reply(res, 500, { error: '服务器出错了，这次没有扣费。' }); }
    if (!r || !r.ok) return A.reply(res, 400, { error: (r && r.err) || '没能完成' });
    if ((op === 'nurseryGift' || op === 'akaFortuneCollect') && r.unchanged) return A.reply(res, 200, { ok:true, rev:u.save.rev, now:now, rolls:[], ext:ext });
    u.save.data['hs-account-v1'] = JSON.stringify(acc);
    u.save.rev = (u.save.rev || 0) + 1; u.save.savedAt = now;
    var change = diff(before, wallet(acc));
    if (op === 'summon') summonHistory.record(u, now, args, r, change);
    A.saveUser(u);
    if (op === 'starflight' && args.a === 'finish' && args.id !== flightBefore) {
      require('./activity').notify([{ id:'starflight:' + u.name + ':' + args.id, at:now, kind:'arcade', game:'starflight',
        name:String(acc.name || u.name).slice(0, 20), score:r.result.score }]);
    }
    if (op === 'farm') {
      try {
        var activity = require('./farm').activity;
        if (['plant', 'harvest', 'plantAll', 'harvestAll'].indexOf(args.a) >= 0) {
          var kind = args.a.replace(/All$/, '');
          (r.list || [r]).forEach(function (row) { activity(u.name, u.name, kind, row); });
        }
        (r.harvested || []).forEach(function (row) { activity(u.name, u.name, 'harvest', Object.assign({ auto:true }, row)); });
      } catch (e) { console.error('种植园动态保存失败', e.message); }
    }
    var audit = op === 'starflight' && args.a === 'finish' ? { a:args.a, id:args.id, frames:args.frames, score:r.result.score } : args;
    if (op === 'nurseryGift' && args.a === 'send') audit = { a:args.a, id:args.id, to:args.to, k:args.k };
    ledger(u.name, op, audit, change);
    A.reply(res, 200, { ok: true, rev: u.save.rev, now: now, rolls: rand.rolls.slice(), ext: ext });
  });
  return true;
});

var HOOKS = {};
module.exports = { hook: function (k, fn) { HOOKS[k] = fn; }, VERSION: VERSION, RULES_VERSION: RULES_VERSION, TX: TX, engine: function () { return ENGINE; }, status: function () { return { v: VERSION, ok: !!TX, err: LOAD_ERR || undefined }; } };
