/* 排位精灵周榜：只接受服务器结算结果；同场同系仅计一次。 */
'use strict';
var fs = require('fs'), path = require('path'), A = require('./accounts'), FILE = path.join(A.DATA_DIR, 'rank-species-weeks.json');
var DAY = 86400000, OFFSET = 8 * 3600000;
function week(now) { var d = new Date(now + OFFSET), monday = Math.floor((now + OFFSET) / DAY) - (d.getUTCDay() + 6) % 7; return new Date(monday * DAY).toISOString().slice(0,10); }
function load() { try { var data = JSON.parse(fs.readFileSync(FILE,'utf8')); if (data && data.weeks) return data; } catch (e) {} return { weeks: {} }; }
function record(sess, now) {
  var E = require('./tx').engine(), S = sess && sess.S;
  if (!sess || sess.kind !== 'rank' || !sess.bid || !S || ['win','lose','draw'].indexOf(S.over) < 0 || !sess.ctx || sess.ctx.season !== E.RANK_SEASON.id) return false;
  var data = load(), key = week(now), w = data.weeks[key] || { games: 0, seen: {}, mons: {} };
  if (Object.keys(data.weeks).some(function(k){return data.weeks[k].seen[sess.bid];})) return false;
  var allowed = E.RANK_ROSTER.map(function (s) { return s.id; }), ids = (sess.statsTeam || S.sides[0].team.filter(function (m) { return !m.snowDummy; }).map(function (m) { return m.id; })).filter(function (id,i,a) { return allowed.indexOf(id) >= 0 && a.indexOf(id) === i; });
  if (!ids.length) return false;
  ids.forEach(function (id) { var row = w.mons[id] || { games: 0, wins: 0, losses: 0, draws: 0 }; row.games++; row[S.over === 'win' ? 'wins' : S.over === 'lose' ? 'losses' : 'draws']++; w.mons[id] = row; });
  w.seen[sess.bid] = true; w.games++; data.weeks[key] = w;
  var cutoff = week(now - 12 * 7 * DAY); Object.keys(data.weeks).forEach(function (k) { if (k < cutoff) delete data.weeks[k]; });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(data)); fs.renameSync(FILE + '.tmp', FILE); return true;
}
function board(now, previous) {
  var E = require('./tx').engine(), start = week(now - (previous ? 7 * DAY : 0)), end = new Date(Date.parse(start+'T00:00:00Z')+6*DAY).toISOString().slice(0,10), data = load(), w = data.weeks[start] || { games:0, mons:{} };
  var rows = E.RANK_ROSTER.map(function (s) { var r = w.mons[s.id] || { games:0,wins:0,losses:0,draws:0 }; return { sid:s.id,name:s.name,img:E.SPRITES[s.id],games:r.games,wins:r.wins,losses:r.losses,draws:r.draws,rate:r.games ? r.wins / r.games : null }; });
  rows.sort(function (a,b) { return (b.games>0)-(a.games>0) || (b.rate||0)-(a.rate||0) || b.games-a.games || a.sid.localeCompare(b.sid); });
  return { ok:true,season:E.RANK_SEASON.id,start:start,end:end,games:w.games,rows:rows,now:now };
}
A.use(function (req,res,url) { if (url !== '/api/rank-stats' || req.method !== 'GET') return false; if (!A.whoIs(req)) { A.reply(res,401,{error:'请先登录'}); return true; } var scope = new URL(req.url,'http://localhost').searchParams.get('week') || 'current'; if (['current','previous'].indexOf(scope)<0) A.reply(res,400,{error:'请选择本周或上周'}); else A.reply(res,200,board(Date.now(),scope==='previous')); return true; });
module.exports = { week:week,record:record,board:board };
