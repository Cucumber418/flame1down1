/*
 * 单人对战（打电脑）由服务器结算（2026-10-24 起）。先驱之塔（kind = 'tower'）是第一个；其他模式的规则写在 js/engine/pve.js 的 MODES 里
 *
 * POST /api/pve（需要登录）
 *   { op: 'start', kind: 'tower', pick }   开一场：服务器从存档里取出战配队，按规则生成对手。返回 { S }（对战状态）
 *   { op: 'start', kind, args }            其他模式（boss、weekly、ewk……）；开打前改了存档时，返回里还有 acc（整份存档）和 rev
 *   { op: 'act', a }                       出招：a = { kind: 'move', i } / { kind: 'switch', to } / { kind: 'item', key }
 *   { op: 'repl', k }                      我方精灵倒下后选下一只
 *   { op: 'quit' }                         认输
 *   出招后返回 { evs, S }（这一回合发生的事和新的对战状态）；打完时还带 end：{ ...结算结果, rev }，
 *   act / repl / quit 都带 seq（这场对战里的第几次请求）：网络断了重发同一个 seq，服务器直接回上次的结果，不会多打一回合。
 *   服务器已经把奖励和塔的进度写进存档（rev 是存档的新版本号），浏览器照 end 更新本机存档（js/engine/pve.js 的 towerApply）。
 *
 * 所有 PVE 对战逐步持久化到 DATA_DIR/pve-sessions.json，刷新或服务器重启后可继续或放弃，每个账号同时一场。
 * 战斗里用掉的道具：打完时存档里的数量不会超过「开打时的数量 − 用掉的」（浏览器自己也会扣，这样不会扣两次）。
 */
'use strict';

var A = require('./accounts');
var rankStats = require('./rank-stats');
function X() { return require('./tx').engine(); }

var sessions = {};
/* 野外刷出来的精灵（2026-10-25）：账号名 -> { seq, list: { 编号: { rid, si, sid, lv, rate, shiny, corrupt, bait, horn, t } } }
 * 浏览器进入场景时来要一批（op: 'wild'），开战时按编号取走（取走就没了）。只放内存，30 分钟没打就作废 */
var wildSp = {}, WILD_AGE = 30 * 60e3, WILD_MAX = 80;   // 账号名 -> { kind, S, team, f, F, items0, used, t, seq, last, done }
var MAX_AGE = 3 * 3600e3;
/* 所有PVE逐回合保存；兼容读取旧版的剧情战斗文件 */
var fs = require('fs'), path = require('path');
var PVE_FILE = path.join(A.DATA_DIR, 'pve-sessions.json'), DONE_AGE = 24 * 3600e3;
var CREW_PVE = path.join(A.DATA_DIR, 'crew-pve');
var crewBattle = A.isCrewName;
function pveLive(s) { return s && !s.done && !(s.S && s.S.over); }
function packedPve(s) {
  return { kind:s.kind, S:JSON.parse(X().battleJSON(s.S, s.S)), ctx:s.ctx, items0:s.items0, used:s.used, t:s.t, seq:s.seq,
    last:s.last, opt:s.opt || null, ui:s.ui || null, bid:s.bid, statsTeam:s.statsTeam, done:s.done, legacy:s.legacy, team:s.team, f:s.f, F:s.F };
}
function writePve(file, out) { fs.writeFileSync(file + '.tmp', JSON.stringify(out)); fs.renameSync(file + '.tmp', file); }
function persistPve(name) {
  try {
    if (crewBattle(name)) {
      var file = path.join(CREW_PVE, name + '.json'), game = sessions[name];
      if (pveLive(game)) { fs.mkdirSync(CREW_PVE, { recursive:true }); writePve(file, packedPve(game)); }
      else fs.rmSync(file, { force:true });
      return;
    }
    var out = {};
    Object.keys(sessions).forEach(function (k) {
      var s = sessions[k]; if (crewBattle(k) || !s || s.done && Date.now() - s.t > DONE_AGE) return;
      out[k] = packedPve(s);
    });
    writePve(PVE_FILE, out);
  }
  catch (e) { console.error('保存PVE战斗失败', e.message); }
}
['SIGTERM', 'SIGINT'].forEach(function (sg) { process.once(sg, function () { persistPve(); process.exit(0); }); });
(function loadPve() {
  try {
    var L = JSON.parse(fs.readFileSync(fs.existsSync(PVE_FILE) ? PVE_FILE : path.join(A.DATA_DIR, 'pve-story.json'), 'utf8')), now = Date.now();
    Object.keys(L).forEach(function (k) { var s = L[k]; if (!s || !s.S || (s.done && now - s.t > DONE_AGE)) return; s.bid = s.bid || require('crypto').randomBytes(12).toString('hex'); s.last = s.last || null; s.used = s.used || {}; sessions[k] = s; });
  } catch (e) {}
  if (fs.existsSync(CREW_PVE)) fs.readdirSync(CREW_PVE).forEach(function (file) {
    var name = path.basename(file, '.json');
    if (!file.endsWith('.json') || !crewBattle(name)) return;
    try {
      var s = JSON.parse(fs.readFileSync(path.join(CREW_PVE, file), 'utf8'));
      if (pveLive(s)) sessions[name] = s;
    } catch (e) { console.error('读取船员对战失败', name, e.message); }
  });
})();
setInterval(function () {
  var now = Date.now(); Object.keys(sessions).forEach(function (k) { if (!pveLive(sessions[k]) && now - sessions[k].t > MAX_AGE) delete sessions[k]; });
  Object.keys(wildSp).forEach(function (k) { var L = wildSp[k].list; Object.keys(L).forEach(function (id) { if (now - L[id].t > WILD_AGE) delete L[id]; }); if (!Object.keys(L).length) delete wildSp[k]; });
}, 5 * 60e3).unref();
// 刷一批野生精灵：{ rid, si, bg, n, kind }
function wildBatch(E, name, acc, body) {
  if (body.kind === 'mystery') {   // 神秘精灵：切换场景时来掷一次（每 10 秒最多一次）
    var Wm = wildSp[name] || (wildSp[name] = { seq: 0, list: {} }), t0 = Date.now();
    if (!E.PVE.mysteryTime(t0) || (Wm.myAt && t0 - Wm.myAt < 10e3)) return { ok: true, list: [] };
    Wm.myAt = t0; if (Math.random() >= E.PVE.MYSTERY.chance) return { ok: true, list: [] };
    var mm = E.PVE.wildRoll(acc, null, 0, '', 'mystery', Math.random); mm.id = ++Wm.seq; mm.t = t0; Wm.list[mm.id] = mm;
    return { ok: true, list: [{ id: mm.id, sid: mm.sid, lv: mm.lv, shiny: mm.shiny, mystery: true }] };
  }
  var R = E.PVE.regionById(String(body.rid || '')), si = body.si | 0, n = Math.max(1, Math.min(12, body.n | 0)), kind = body.kind === 'horn' ? 'horn' : '';
  if (!R || !E.PVE.regionOpen(acc, R)) return { error: '这个区域还没有开放' };
  if (kind === 'horn') { if (String(body.bg || '') !== E.PVE.HORN.bg || !(acc.items && acc.items.m_horn > 0)) return { error: '这里吹不响号角' }; n = 1; }
  var W = wildSp[name] || (wildSp[name] = { seq: 0, list: {} }), now = Date.now(), out = [];
  var ids = Object.keys(W.list); if (ids.length + n > WILD_MAX) ids.sort(function (x, y) { return W.list[x].t - W.list[y].t; }).slice(0, ids.length + n - WILD_MAX).forEach(function (id) { delete W.list[id]; });
  for (var i = 0; i < n; i++) {
    var m = E.PVE.wildRoll(acc, R, si, String(body.bg || ''), kind, Math.random); if (!m) break;
    m.id = ++W.seq; m.rid = R.id; m.si = si; m.t = now; W.list[m.id] = m;
    out.push({ id: m.id, sid: m.sid, lv: m.lv, rate: m.rate, shiny: m.shiny, corrupt: m.corrupt, bait: m.bait, horn: m.horn });
  }
  return { ok: true, list: out };
}

function accOf(u) { try { var a = JSON.parse(((u.save || {}).data || {})['hs-account-v1'] || 'null'); return a && Array.isArray(a.mons) ? a : null; } catch (e) { return null; } }
function refreshCoreOffer(E, S, a) {
  if (a && S.needCore && !S.coreReplay) S.coreFree = a.coreFree !== E.PVE.dayStr(Date.now()) ? 1 : 0;
}

// 检查玩家这一回合的操作（不合法的当作第一个能用的技能）
function checkAct(E, S, sess, a) {
  var me = E.act(S, 0), usable = me.moves.map(function (x, k) { return x.pp > 0 && !E.moveBlocked(me, x) ? k : -1; }).filter(function (k) { return k >= 0; });
  if (a && a.kind === 'move') {
    if (a.i === -1 && !usable.length) return { kind: 'move', i: -1 };
    if (usable.indexOf(a.i) >= 0) return { kind: 'move', i: a.i };
  }
  if (a && a.kind === 'switch') {
    var k = a.to | 0, t = S.sides[0].team[k];
    if (t && !t.fainted && k !== S.sides[0].active && !(me.tm.noSwitch > 0)) return { kind: 'switch', to: k };
  }
  if (a && a.kind === 'item' && typeof a.key === 'string' && S.items && S.items[a.key] > 0 && E.ITEMS[a.key]) {
    S.items[a.key]--; sess.used[a.key] = (sess.used[a.key] || 0) + 1;
    return { kind: 'item', key: a.key };
  }
  return { kind: 'move', i: usable.length ? usable[0] : -1 };
}

// 打完：在服务器的存档上结算，返回 end（并写进存档）
function finish(name, sess) {
  var E = X(), S = sess.S, u = A.loadUser(name), acc = u && accOf(u);
  sess.done = true;   // 留着这场对战一会儿：浏览器没收到结果、重发同一个请求时还能回给它
  if (!acc) return { res: S.over, err: '存档不见了' };
  var now = Date.now(), items0 = Object.assign({}, acc.items || {});
  var reward0 = { energy: acc.energy, tokens: acc.tokens, exp: acc.exp, merit: acc.merit, twTok: acc.tower && acc.tower.tok };
  var seen = S.sides[0].team.map(function (x) { return !!x.seen; });
  var downs = S.sides[1].team.filter(function (x) { return x.fainted; }).map(function (x) { return { id: x.id, lv: x.lv }; });
  var end;
  if (sess.legacy) end = E.PVE.towerEnd(acc, sess.f, sess.F, S.over, !!S.quit, sess.team, seen, downs, now);
  else {   // 其他模式：规则在 js/engine/pve.js 的 MODES；结算完把整份存档发回去，浏览器直接换上
    var env = { now: now, rand: Math.random, data: u.save.data, pw: function () { return require('./purgewar').hit(name); }, kbw: function () { return require('./kbwar').hit(name); } };
    var rep = E.PVE.MODES[sess.kind].end(acc, sess.ctx, { res: S.over, quit: !!S.quit, seen: seen, downs: downs, S: S }, env);
    if (u.managedCrew && sess.kind === 'story' && E.STY.fightAdvances(E.PVE.FIGHTS[sess.ctx.key], S.over, S.quit)) {
      var pr = acc.story && acc.story[sess.ctx.site], script = E.STORY_SCRIPT[sess.ctx.site];
      if (pr && script && script[pr.at]?.battle === sess.ctx.key) pr.at++;
    }
    end = { kind: sess.kind, res: S.over, quit: !!S.quit, rep: rep };
    if (E.QST) { var rr = {}; for (var kk in rep || {}) rr[kk] = rep[kk]; if (rr.res == null) rr.res = S.over; rr.quit = !!S.quit; var dh = E.QST.pveHits(acc, sess.kind, rr, now); if (rep && dh.length) rep.daily = dh; }   // 每日任务的进度（js/engine/quest.js）
  }
  // 战斗中领悟的隐藏技能：记到这只精灵身上（以前由浏览器记）
  S.sides[0].team.forEach(function (t) {
    if (t.u == null || !Array.isArray(t.hqGot) || !t.hqGot.length) return;
    var m = E.ACC.mon(acc, t.u); if (!m) return;
    if (!Array.isArray(m.hl)) m.hl = [];
    t.hqGot.forEach(function (n) { if (typeof n === 'string' && m.hl.indexOf(n) < 0) m.hl.push(n); });
  });
  if (!S.quit && S.over !== 'flee' && sess.kind !== 'sandbox' && !S.training && (!S.worldBoss || end.rep && end.rep.counted)) {
    var fortune = E.ACC.akaFortune(acc, S.sides[0].akaFortune, now, Math.random);
    if (fortune && end.rep) end.rep.akaFortune = fortune;
  }
  // 战斗里用掉的道具：存档里的数量不超过「开打时 − 用掉的」
  if (!acc.items) acc.items = {};
  Object.keys(sess.used).forEach(function (k) { var cap = Math.max(0, (sess.items0[k] || 0) - sess.used[k]); if ((acc.items[k] || 0) > cap) acc.items[k] = cap; });
  if (!sess.legacy && E.QST) E.QST.syncPath(acc, u.save.data);
  u.save.data['hs-account-v1'] = JSON.stringify(acc);
  u.save.rev = (u.save.rev || 0) + 1; u.save.savedAt = now;
  A.saveUser(u);
  try { rankStats.record(sess, now); } catch (err) { console.error('排位周榜写入失败',err.message); }
  require('./battle-announcements').pve(u, sess, now);
  end.rev = u.save.rev; end.seen = seen; end.downs = downs;
  end.rewards = { items: {} };
  Object.keys(reward0).forEach(function (k) {
    var balance = k === 'twTok' ? acc.tower && acc.tower.tok : acc[k];
    end.rewards[k] = Math.max(0, (balance || 0) - (reward0[k] || 0));
  });
  Object.keys(acc.items || {}).forEach(function (k) { var n = acc.items[k] - (items0[k] || 0); if (n > 0) end.rewards.items[k] = n; });
  if (!sess.legacy) end.acc = u.save.data['hs-account-v1'];
  if (end.rep && end.rep.keys) { end.keys = {}; end.rep.keys.forEach(function (k) { end.keys[k] = u.save.data[k]; }); }
  return end;
}
// 开打前存档有改动（比如记挑战次数、图鉴）：先写进去
function saveAcc(u, acc) {
  u.save.data['hs-account-v1'] = JSON.stringify(acc);
  u.save.rev = (u.save.rev || 0) + 1; u.save.savedAt = Date.now();
  A.saveUser(u);
  return u.save.rev;
}

// 开一场其他模式的对战
function startMode(E, res, name, kind, u, acc, args, ui) {
  delete args._helper; delete args._foes; delete args._owner; delete args._sp;
  if (kind === 'wild' && args.shipAka == null && args.rareCelebration == null && args.travel == null && args.odo == null && !args.ice) {
    var W = wildSp[name], sp = W && W.list[args.id | 0];
    if (!sp) return A.reply(res, 400, { error: '它已经离开了。' });
    delete W.list[args.id | 0]; args._sp = sp;
  }
  if (kind === 'tea') {   // 对手按主人茶室里展示的精灵，服务器自己查
    var H = require('./social').homeFoes(String(args.owner || ''), name);
    if (!H || !H.mons.length) return A.reply(res, 400, { error: '这个茶室现在没法挑战' });
    args._foes = H.mons; args._owner = H.owner;
  }
  if ((kind === 'chal' || kind === 'weekly' || kind === 'ewk' || kind === 'mm') && args.helper) {   // 助战：明明教官的（只有挑战关卡），或好友名片上的（服务器自己查，不信浏览器给的资料）
    if (args.helper === 'mm') { if (kind === 'chal' && E.ACC.done(acc, 'fl_chal2')) args._helper = E.PVE.MM_HELPER; }
    else if (typeof args.helper === 'object') args._helper = require('./social').friendHelper(u, String(args.helper.user || ''), args.helper.u | 0);
    if (!args._helper) return A.reply(res, 400, { error: '借不到这只助战精灵（可能已经不是好友，或对方换了助战）' });
  }
  var now = Date.now(), st = E.PVE.MODES[kind].start(acc, args, { now: now, rand: Math.random, data: u.save.data });
  if (!st || st.err) return A.reply(res, 400, { error: (st && st.err) || '开不了这场对战', draft: st && st.draft });
  var S = E.newBattle(st.p, st.a), o = st.opt || {};
  S.story = { foe: o.foe, back: o.back || null, diff: o.diff || null }; S.noLimit = true; S.remote = true;
  if (st.noStory) delete S.story;   // 竞技对战：不是剧情类对战
  if (st.S) Object.keys(st.S).forEach(function (k) { if (st.S[k] != null) S[k] = st.S[k]; });   // env、wild、ai、ordered 等
  if (S.mode === 'rank') S.rankRoster = E.battleTeamRoster(S, 1);
  var seenFx = acc.seenFx || {};   // 2026-11-01：这个账号触发过的BOSS特效，对战里一开始就直接显示（不再是「？？？」）
  S.sides[1].team.forEach(function (m) { if (!m.boss) return; m.boss.seen = m.boss.seen || {}; Object.keys(seenFx).forEach(function (k) { if (m.boss[k]) m.boss.seen[k] = 1; }); });
  if (E.PVE.MODES[kind].post) E.PVE.MODES[kind].post(S, st.ctx || {}, acc);   // 2026-11-02：模式自己的开场处理（无尽作战：刻印、装备、剩余体力）
  if (kind !== 'rank' && kind !== 'sandbox' && kind !== 'endless' && E.SUMMON) S.sides[0].team.forEach(function (bm) { var m0 = bm.u != null && !bm.helper && E.ACC.mon(acc, bm.u); if (m0 && m0.sid === bm.id && m0.lv === bm.lv) E.SUMMON.insApply(bm, m0); });   // 借来的助战精灵不算   // 2026-11-01：刻印只在 PVE 生效
  var items0 = {}; E.ITEM_ORDER.forEach(function (k) { items0[k] = (acc.items && acc.items[k]) || 0; });
  if (!st.noItems) S.items = JSON.parse(JSON.stringify(items0));
  var out = { ok: true, S: S, opt: o };
  if (st.preStrike) out.pre = E.resolveTurn(S, [{ kind: 'pass' }, E.aiChoose(S)]);   // 剧情：对方偷袭，开场先出一招
  if (st.dirty || st.keys) { out.rev = saveAcc(u, acc); out.acc = u.save.data['hs-account-v1']; }
  if (st.keys) { out.keys = {}; st.keys.forEach(function (k) { out.keys[k] = u.save.data[k]; }); }   // 服务器改过的其他存档项（段位、本局阵容）
  sessions[name] = { kind: kind, statsTeam: st.p.map(function (m) { return m.id; }), S: S, ctx: st.ctx || {}, items0: items0, used: {}, t: now, seq: 0, last: null, done: false, opt: o, ui: ui || null, bid: require('crypto').randomBytes(12).toString('hex') };
  out.bid = sessions[name].bid; persistPve(name);
  return A.reply(res, 200, E.battlePublic(S, out, 0));
}

A.use(function (req, res, url) {
  if (url !== '/api/pve' || req.method !== 'POST') return false;
  A.readBody(req, function (err, body) {
    if (err || !body || typeof body !== 'object') return A.reply(res, 400, { error: '请求格式不对' });
    var who = A.whoIs(req); if (!who) return A.reply(res, 401, { error: '登录已失效，请重新登录' });
    var E = X(); if (!E || !E.PVE) return A.reply(res, 503, { error: '服务器暂时不能开对战，请联系管理员' });
    var name = who.user, op = String(body.op || '');
    if (op === 'draft') {   // 平衡排位：本局的两套阵容由服务器抽（还没用掉就沿用）
      var ud = A.loadUser(name); if (!ud || !ud.save) return A.reply(res, 409, { error: '存档还没同步到服务器' });
      var dd = E.PVE.readKey(ud.save.data, 'hs-draft-v1'), outD = { ok: true };
      if (!dd || dd.season !== E.RANK_SEASON.id || !dd.opts || dd.used) { dd = E.PVE.newDraft(); ud.save.data['hs-draft-v1'] = JSON.stringify(dd); outD.rev = saveAcc(ud, accOf(ud) || JSON.parse(ud.save.data['hs-account-v1'] || '{}')); }
      outD.keys = { 'hs-draft-v1': ud.save.data['hs-draft-v1'], 'hs-rank-v1': ud.save.data['hs-rank-v1'] };
      return A.reply(res, 200, outD);
    }
    if (op === 'wild') { var uw = A.loadUser(name), aw = uw && accOf(uw); if (!aw) return A.reply(res, 409, { error: '存档还没同步到服务器' }); var rw = wildBatch(E, name, aw, body); return A.reply(res, rw.error ? 400 : 200, rw); }
    var V = require('./tx').VERSION;
    if (op === 'start' && (body.rules ? body.rules !== require('./tx').RULES_VERSION : body.v && body.v !== V)) return A.reply(res, 409, { error: '游戏已经更新了，请刷新页面后再挑战。', update: true, v: V });
    try {
      if (op === 'status' || op === 'resume') {
        var pending = sessions[name];
        if (!pveLive(pending)) return A.reply(res, 200, { ok: true, pending: false });
        if (op === 'status') return A.reply(res, 200, { ok: true, pending: true, kind: pending.kind, turn: pending.S.turn, opt: pending.opt || {}, bid: pending.bid });
        pending.t = Date.now(); if (pending.S.needCore) refreshCoreOffer(E, pending.S, accOf(A.loadUser(name) || {})); persistPve(name);
        return A.reply(res, 200, E.battlePublic(pending.S, { ok: true, pending: true, resume: true, S: pending.S, seq: pending.seq, bid: pending.bid, kind: pending.kind, ui: pending.ui, opt: pending.opt || {} }, 0));
      }
      if (op === 'start') {
        if (require('./social').ladderBusy(name)) return A.reply(res, 409, { error: '请先结束天梯赛匹配或对局。' });
        var kind = String(body.kind || '');
        if (!E.PVE.MODES[kind]) return A.reply(res, 400, { error: '不支持的对战' });
        var u = A.loadUser(name), acc = u && accOf(u);
        if (!acc) return A.reply(res, 409, { error: '存档还没同步到服务器，请稍后再试' });
        var old = sessions[name], sk = body.args && typeof body.args === 'object' ? String(body.args.key || '') : '';
        if (kind === 'story' && pveLive(old) && old.ctx && String(old.ctx.key) === sk && sk) {   // 剧情对战断点续打
          old.t = Date.now(); refreshCoreOffer(E, old.S, acc);
          return A.reply(res, 200, E.battlePublic(old.S, { ok: true, S: old.S, opt: old.opt || {}, resume: true, seq: old.seq, bid: old.bid }, 0));
        }
        if (pveLive(old)) return A.reply(res, 409, { error: '还有一场未结束的对战，请先选择继续或放弃', pending: true });
        if (kind !== 'tower' || body.args) return startMode(E, res, name, kind, u, acc, body.args && typeof body.args === 'object' ? body.args : {}, body.ui && typeof body.ui === 'object' ? body.ui : null);   // 新页面的先驱之塔带 args，走通用框架
        var st = E.PVE.towerStart(acc, body.pick, Date.now(), Math.random);
        if (st.err) return A.reply(res, 400, { error: st.err });
        var S = E.newBattle(st.p, st.a);
        S.story = { foe: st.opt.foe, back: st.opt.back, diff: st.opt.diff }; S.noLimit = true; S.remote = true;
        var items0 = {}; E.ITEM_ORDER.forEach(function (k) { items0[k] = (acc.items && acc.items[k]) || 0; });
        S.items = JSON.parse(JSON.stringify(items0));
        sessions[name] = { kind: 'tower', legacy: true, S: S, team: st.team, f: st.f, F: st.F, items0: items0, used: {}, t: Date.now(), seq: 0, last: null, done: false, opt: st.opt, ui: body.ui || null, bid: require('crypto').randomBytes(12).toString('hex') };
        persistPve(name);
        return A.reply(res, 200, E.battlePublic(S, { ok: true, S: S, opt: st.opt, bid: sessions[name].bid }, 0));
      }
      var sess = sessions[name];
      if (!sess) return A.reply(res, 410, { error: '这场对战已经失效了（服务器可能刚更新过）' });
      if (body.bid && body.bid !== sess.bid) return A.reply(res, 409, { error: '当前战斗已改变，请刷新后继续保存的战斗' });
      var S2 = sess.S, evs, seq = body.seq | 0;
      if (seq && seq === sess.seq && sess.last) return A.reply(res, 200, sess.last);   // 重发的请求：回上次的结果
      if (sess.done || S2.over) return A.reply(res, 409, { error: '这场对战已经结束了' });
      if (seq && seq !== sess.seq + 1) return A.reply(res, 409, { error: '对战进度不同步，请刷新后继续战斗', retryResume: true });
      sess.t = Date.now();
      if (op === 'act') {
        if (S2.needSwitch) return A.reply(res, 409, { error: '要先选下一只出战的精灵' });
        if (S2.needCore) return A.reply(res, 409, { error: '要先决定是否用圣晶石复活' });
        evs = E.resolveTurn(S2, [checkAct(E, S2, sess, body.a), E.aiChoose(S2)]);
      } else if (op === 'repl') {
        if (!S2.needSwitch) return A.reply(res, 409, { error: '现在不用换精灵' });
        var k = body.k | 0, t = S2.sides[0].team[k];
        if (!t || t.fainted || k === S2.sides[0].active) k = E.aliveIdx(S2, 0).filter(function (x) { return x !== S2.sides[0].active; })[0];
        evs = E.playerReplace(S2, k);
      } else if (op === 'core') {   // 2026-11-01：全员倒下时花 1 个圣晶石全员复活（第十九段的玫瑰星云）
        if (!S2.needCore) return A.reply(res, 409, { error: '现在不需要复活' });
        var uc = A.loadUser(name), ac = uc && accOf(uc);
        if (!ac) return A.reply(res, 400, { error: '存档还没同步到服务器' });
        var today = E.PVE.dayStr(Date.now());
        var freeC = 0;
        if (S2.coreReplay) freeC = 1;   // 剧情回顾：免费、不限次
        else if (ac.coreFree !== today) { ac.coreFree = today; S2.coreFree = 0; freeC = 1; }   // 每天一次免费复活
        else { if (!ac.items || !(ac.items.g_core > 0)) return A.reply(res, 400, { error: '圣晶石不够了' }); ac.items.g_core--; S2.coreFree = 0; }
        evs = E.coreRevive(S2, [], freeC);
        var outC = { ok: true, evs: evs, S: S2, rev: saveAcc(uc, ac), acc: uc.save.data['hs-account-v1'] };
        outC.bid = sess.bid; outC = E.battlePublic(S2, outC, 0); sess.seq = seq || sess.seq + 1; sess.last = outC;
        persistPve(name);
        return A.reply(res, 200, outC);
      } else if (op === 'quit') {
        if (S2.wild) { S2.over = 'flee'; evs = []; }   // 野外：逃跑
        else { S2.over = 'lose'; S2.quit = true; evs = []; }
      } else return A.reply(res, 400, { error: '不支持的操作' });
      if (S2.needCore && !S2.over) refreshCoreOffer(E, S2, accOf(A.loadUser(name) || {}));
      var out = { ok: true, evs: evs, S: S2, bid: sess.bid };
      if (S2.over) out.end = finish(name, sess);
      out = E.battlePublic(S2, out, 0);
      sess.seq = seq || sess.seq + 1; sess.last = out;
      persistPve(name);
      return A.reply(res, 200, out);
    } catch (e) {
      console.error('单人对战出错', op, e && e.stack);
      delete sessions[name];
      if (crewBattle(name)) persistPve(name);
      return A.reply(res, 500, { error: '服务器结算出错了，这场对战作废（不扣层数）' });
    }
  });
  return true;
});

function clearUsers(names) {
  names.forEach(function (name) { delete sessions[name]; delete wildSp[name]; if (crewBattle(name)) persistPve(name); });
  persistPve();
}
module.exports = { clearUsers: clearUsers, playing:function (user) { return !!pveLive(sessions[user]); }, active: function () { return Object.keys(sessions).filter(function (k) { return !sessions[k].done; }).length; } };
