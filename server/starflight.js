'use strict';

var A = require('./accounts');

function account(user) {
  try { return JSON.parse(user.save.data['hs-account-v1']); } catch (e) { return null; }
}
A.use(function (req, res, url) {
  if (url !== '/api/starflight/rank') return false;
  if (req.method !== 'GET') { A.reply(res, 405, { error:'不支持的操作' }); return true; }
  var who = A.whoIs(req);
  if (!who) { A.reply(res, 401, { error:'请登录后查看排行榜' }); return true; }
  var page = Number(new URL(req.url, 'http://localhost').searchParams.get('page') || 0);
  if (!Number.isSafeInteger(page) || page < 0) { A.reply(res, 400, { error:'页码不正确' }); return true; }
  var rows = [];
  A.allUsers().forEach(function (u) {
    var a = account(u), best = a && a.starflight && a.starflight.best;
    if (!best || !a.introDone || best.score <= 0) return;
    rows.push({ user:u.name, name:String(a.name || u.name).slice(0, 20), pilot:best.pilot, score:best.score, at:best.at });
  });
  rows.sort(function (a, b) { return b.score - a.score || a.at - b.at || a.user.localeCompare(b.user); });
  rows.forEach(function (r, i) { r.rank = i + 1; delete r.at; });
  var pages = Math.max(1, Math.ceil(rows.length / 10));
  page = Math.min(page, pages - 1);
  A.reply(res, 200, { ok:true, page:page, pages:pages, rows:rows.slice(page * 10, (page + 1) * 10),
    me:rows.find(function (r) { return r.user === who.user; }) || null });
  return true;
});
