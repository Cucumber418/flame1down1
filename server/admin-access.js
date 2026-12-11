'use strict';

var crypto = require('crypto');
var fs = require('fs');
var path = require('path');
var A = require('./accounts');
var mail = require('./admin-mail');
var rollbacks = require('./admin-rollbacks');

var ACCOUNT = path.join(A.DATA_DIR, 'admin-account.json');
var TTL = 30 * 60e3;
var COOKIE = 'hs_admin_session';
var sessions = new Map();
var failures = { until: 0, count: 0 };

function loopback(req) { return /^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || ''); }

function allowed(req) {
  return loopback(req) && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host || '') &&
    !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-proto'];
}

function cookie(res, value, age) {
  res.setHeader('Set-Cookie', COOKIE + '=' + value + '; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=' + age);
}

function sessionKey(req) {
  var match = /(?:^|;\s*)hs_admin_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
  return match && crypto.createHash('sha256').update(match[1]).digest('hex');
}

function clean(now) { sessions.forEach(function (value, key) { if (value.expires <= now) sessions.delete(key); }); }

function login(req, res, body) {
  var now = Date.now(), user = body && body.user, pass = body && body.pass;
  if (failures.until <= now) failures = { until: now + 15 * 60e3, count: 0 };
  if (failures.count >= 10) return A.reply(res, 429, { error: '尝试次数太多，请 15 分钟后再试' });
  // 在计算哈希前计数，避免同时提交绕过限制。
  var bucket = failures; bucket.count++;
  function bad() { return A.reply(res, 401, { error: '管理员账号或密码不对' }); }
  if (typeof user !== 'string' || user.toLowerCase() !== 'admin' || typeof pass !== 'string' || pass.length < 6 || pass.length > 64) return bad();
  var record;
  try { record = JSON.parse(fs.readFileSync(ACCOUNT, 'utf8')); }
  catch (err) { return A.reply(res, 503, { error: '管理员账号暂不可用' }); }
  A.checkPass(record, pass, function (ok) {
    if (!ok) return bad();
    bucket.count = Math.max(0, bucket.count - 1);
    clean(Date.now());
    sessions.delete(sessionKey(req));
    var token = crypto.randomBytes(32).toString('hex');
    var key = crypto.createHash('sha256').update(token).digest('hex');
    sessions.set(key, { expires: Date.now() + TTL });
    cookie(res, token, TTL / 1000);
    A.reply(res, 200, { ok: true });
  });
}

function audit(name) {
  try { fs.appendFileSync(path.join(A.DATA_DIR, 'admin-resets.log'), JSON.stringify({ at: new Date().toISOString(), admin: 'Admin', user: name }) + '\n', { mode: 0o600 }); }
  catch (err) { console.error('管理员密码重置记录写入失败', err.code); }
}

module.exports = function adminRoutes(disconnect) {
  return function (req, res, url) {
    if (url.indexOf('/api/admin/') !== 0) return false;
    function reply(code, result) { A.reply(res, code, result); return true; }
    if (!allowed(req)) return reply(403, { error: '请通过 SSH 转发打开本机的管理员入口' });
    var key = sessionKey(req), now = Date.now();
    clean(now);
    var signedIn = sessions.has(key);
    if (req.method === 'GET') {
      if (!signedIn) return reply(401, { error: '请先登录管理员账号' });
      try {
        if (url === '/api/admin/players') {
          var players = A.listUsers().map(function (u) { return u.name; }).sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
          return reply(200, { players: players });
        }
        if (url === '/api/admin/mail/catalog') return reply(200, mail.catalog());
        if (url === '/api/admin/rollback/sources') {
          var query = new URL(req.url, 'http://localhost').searchParams;
          return reply(200, { sources: rollbacks.sources(query.get('scope'), query.get('user')) });
        }
      } catch (err) {
        console.error('管理列表读取失败', err.code || err.message);
        return reply(500, { error: '暂时无法读取列表' });
      }
      return reply(404, { error: '没有这个接口' });
    }
    if (req.method !== 'POST') return reply(405, { error: '不支持该请求方式' });
    var origin = 'http://' + req.headers.host;
    if ((req.headers.origin && req.headers.origin !== origin) || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      return reply(403, { error: '请求来源无效' });
    }
    if (url !== '/api/admin/login' && !signedIn) return reply(401, { error: '请先登录管理员账号' });
    if (url === '/api/admin/logout') {
      sessions.delete(key);
      cookie(res, '', 0);
      return reply(200, { ok: true });
    }
    if (['/api/admin/login', '/api/admin/reset', '/api/admin/mail/send', '/api/admin/rollback/preview', '/api/admin/rollback/apply'].indexOf(url) < 0) {
      return reply(404, { error: '没有这个接口' });
    }
    A.readBody(req, function (err, body) {
      if (err || !body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { error: '请求格式不对' });
      if (url === '/api/admin/login') return login(req, res, body);
      if (!sessions.has(key) || sessions.get(key).expires <= Date.now()) return reply(401, { error: '请重新登录管理员账号' });
      function result(r) { return reply(r.error ? 400 : 200, r.error ? r : Object.assign({ ok: true }, r)); }
      function failed(error) {
        console.error('管理操作失败', url, error.code || error.message);
        return reply(500, { error: '未能完成本次操作。请核对备份或刷新后再试。' });
      }
      if (url === '/api/admin/rollback/preview') {
        return rollbacks.preview(key, body).then(function (r) {
          if (!sessions.has(key) || sessions.get(key).expires <= Date.now()) return reply(401, { error: '请重新登录管理员账号' });
          result(r);
        }).catch(failed);
      }
      try {
        if (url === '/api/admin/mail/send') return result(mail.send(body));
        if (url === '/api/admin/rollback/apply') return result(rollbacks.commit(key, body.token, disconnect));
      } catch (error) { return failed(error); }
      if (typeof body.user !== 'string' || !/^[一-龥A-Za-z0-9_]{2,16}$/.test(body.user) ||
          typeof body.pass !== 'string' || body.pass.length < 6 || body.pass.length > 64) {
        return reply(400, { error: '请选择有效的玩家账号，新密码须为 6–64 位' });
      }
      A.resetPassword(body.user, body.pass, function (error, name) {
        if (error) return reply(500, { error: '重置失败，请重试' });
        if (!name) return reply(404, { error: '没有这个玩家账号' });
        disconnect(name);
        audit(name);
        reply(200, { ok: true, user: name });
      });
    });
    return true;
  };
};
