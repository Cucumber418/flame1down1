/*
 * 社交：玩家列表、好友、名片、在线状态、切磋邀请
 *
 * 名片里的信息（做题家名字、称号、展示精灵、个人宣言、段位）都从玩家的云存档里读出来，
 * 所以玩家在游戏里改了名片，存档同步到服务器后别人就能看到。
 *
 * HTTP 接口（需要登录）：
 *   GET  /api/activity           全服进度动态（只读，支持游标分页）
 *   GET  /api/players            所有玩家的简要信息 + 在线状态 + 是否好友
 *   GET  /api/card?user=账号名    某个玩家的完整名片
 *   POST /api/friends { user, on }   旧客户端兼容接口（全服船员互为好友）
 *   GET  /api/home?user=账号名    拜访某人的茶室：茶室名字、展示中的精灵（用于观看和挑战）；同时记进主人的茶室动态（见 homelog.js）
 *   GET  /api/helpers            好友名片里的助战精灵（星球挑战里可以借用）
 *
 * WebSocket 消息（在 server.js 的 /ws 上）：
 *   → { type:'auth', token }                     用登录凭证认证，之后才算「在线」
 *   ← { type:'presence', user, online, busy }    有人上线 / 下线 / 开始或结束对战
 *   → { type:'challenge', to, mode, rule, pick }  向某人发起切磋（mode = 1、3、5；rule = normal 常规 / balance 平衡；
 *                                                  pick = blind 普通盲选 / draft 竞技征召，竞技征召只有 5v5 平衡模式能选）
 *   ← { type:'challenged', id, from, fromName, mode, rule, pick }   有人向你宣战
 *   → { type:'ch-reply', id, ok, reason }        接受 / 拒绝
 *   → { type:'ch-cancel', id }                   发起方取消
 *   ← { type:'ch-end', id, reason }              邀请结束（拒绝、超时、取消、对方忙）
 *   ← { type:'match', id, side, mode, peer, peerName, teams, intro }   开打，side 0 是发起方
 *   → { type:'mm', id, data } / ← { type:'mm', data }            对战中双方互发的消息（服务器只转发）
 *   → { type:'mm-over', id }                     对战结束
 *   ← { type:'mm-end', reason }                  对方掉线或离开
 *
 * 平衡模式（接受后先进入选人阶段，服务器当裁判，双方看不到对方还没公开的选择）：
 *   ← { type:'prep', id, side, kind, mode, phase, left, allowed, need, done, pools, bans }   当前阶段的状态（每次有变化都会发）
 *   → { type:'prep', id, phase, picks:[种类], moves:{种类:[技能]} }   提交这个阶段的选择
 *   → { type:'prep-quit', id }                   退出（对方收到 mm-end）
 *   普通盲选：phase = pick，双方各从自己拥有的精灵种类里选 N 只并配技能。
 *   竞技征召：pool（各带 8~10 种）→ ban（各禁用对方 3 种）→ pick（从自己剩下的里选 5 只并配技能）。
 *   某个阶段超时，没交的一方由服务器代选。全部选完后照常发 match（带 bal:true），精灵统一 LV60、性格无修正、无学习力、无纹章。
 *
 * 精灵大乱斗：
 *   → { type:'brawl-start', us:[u,u,u] }         从出战配队里选 3 只开始匹配
 *   ← { type:'brawl-wait', id, n, seconds }      已向 n 位在线玩家发出邀请
 *   ← { type:'brawl-invite', id, from, fromName, seconds }   有人在匹配大乱斗（小弹窗）
 *   → { type:'brawl-accept', id, us:[u,u,u] }    接受，并选好自己的 3 只
 *   → { type:'brawl-cancel', id }                发起方取消匹配
 *   ← { type:'brawl-end', id, reason, msg }      匹配结束（超时、取消、被别人接走、出错）
 *   开打后和切磋一样走 match / mm 消息，match 里带 brawl:true，6 只精灵由服务器洗牌后每人分 3 只
 *
 * 观战（任何对战都能看：野外、剧情、BOSS、茶室、竞技对战、切磋、大乱斗）：
 *   正在对战的玩家把画面（战况快照 + 战斗记录 + 动画提示）不停地发给服务器，服务器转给观众。
 *   → { type:'cast', op:'start', head:{ label, foe, pvp } }   开始转播（对战一开始就发）
 *   → { type:'cast', op:'f', snap, log:[[文字, 样式]], fx:[...] }   画面更新（大约每 0.25 秒一次）
 *   → { type:'cast', op:'end', title, sub }                   对战结束
 *   ← { type:'cast-viewers', n, names }                       有几个人在看你
 *   ← { type:'cast-emote', user, e }                          观众发的表情（发给正在参战的玩家）
 *   → { type:'cast-invite' }                                  两名玩家对战时，任一方都可以向全服在线玩家发观战邀请
 *   ← { type:'watch-invite', user, name, peerName, label }    收到全服观战邀请
 *   → { type:'watch-start', user } / { type:'watch-stop' }    开始 / 停止观战。全服其他船员互为好友，可以观看正在转播的对战
 *   ← { type:'watch', op:'full' | 'f' | 'end', ... }          观战画面；op=err 表示看不了（msg 写原因）
 *   presence 和玩家列表里的 battle 是对战标签（例如「野外 · 雷暴陨石群」），watchOpen 表示发过全服邀请、谁都能看
 */
'use strict';

var crypto = require('crypto');
var A = require('./accounts');
var CONTENT = require('../js/engine/content');
var activity = require('./activity');
var activityPresence = require('./presence-activity');
var pvp = require('./pvp');   // 联网对战的服务器裁判（2026-10-24）
var ladder = require('./ladder');

var CH_SECONDS = 30;          // 宣战弹窗等待回应的时间
var BRAWL_SECONDS = 60;       // 大乱斗等待别人接受的时间
var CREW_FILL_DELAY = 8_000, CREW_FILL_RETRY = 4_000;
var BRAWL_LV = 60;
var MODES = [1, 3, 5];
var BAL_LV = 60;
var PREP_SEC = { pool: 90, ban: 60, pick: 150, ct6: 120, ctban: 60, ctset: 120 };   // ctset：争霸赛禁用之后，调整出战顺序和技能（2026-10-26）   // 平衡模式各选人阶段的时间
var DRAFT_MIN = 8, DRAFT_MAX = 10, DRAFT_BAN = 3;

/* ---------- 从存档里读出名片 ---------- */
function parseSave(u) {
  var d = (u && u.save && u.save.data) || {}, acc = null, rank = null;
  try { acc = JSON.parse(d['hs-account-v1'] || 'null'); } catch (e) {}
  try { rank = JSON.parse(d['hs-rank-v1'] || 'null'); } catch (e) {}
  if (!acc || typeof acc.name !== 'string' || !Array.isArray(acc.mons)) acc = null;
  return { acc: acc, rank: rank };
}
function int(v, lo, hi) { v = Math.round(+v || 0); return Math.max(lo, Math.min(hi, v)); }
function str(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
function monOut(m, acc) {
  var ev = {}, moveName = require('./tx').engine().moveName;
  if (m.ev && typeof m.ev === 'object') ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].forEach(function (k) { if (m.ev[k]) ev[k] = int(m.ev[k], 0, 300); });
  var iv = null;   // 天赋：六项 0~31，缺项就整套不发（对方按满天赋算）
  if (m.iv && typeof m.iv === 'object' && ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].every(function (k) { return typeof m.iv[k] === 'number' && isFinite(m.iv[k]); })) { iv = {}; ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].forEach(function (k) { iv[k] = int(m.iv[k], 0, 31); }); }
  return {
    sid: str(m.sid, 32), lv: int(m.lv, 1, 100), nat: str(m.nat, 8) || null, ev: ev, iv: iv,
    emblem: !!(acc && acc.emblems && acc.emblems[m.sid]),
    shiny: m.shiny === 2 ? 2 : !!m.shiny, fs: m.fs != null && m.fs >= 0 && m.fs <= 2 ? m.fs | 0 : undefined,   // fs：形态切换装置切换的外观；击败普通难度泰戈尔得到的纹章（按精灵种类）
    moves: Array.isArray(m.moves) ? m.moves.filter(function (x) { return typeof x === 'string'; }).slice(0, 4).map(function (x) { var name = moveName(x); return (typeof name === 'string' ? name : x).slice(0, 32); }) : []
  };
}
function monByU(acc, u) { for (var i = 0; i < acc.mons.length; i++) if (acc.mons[i] && acc.mons[i].u === u) return acc.mons[i]; return null; }
function profileMon(m, acc) {
  var out = monOut(m, acc), E = require('./tx').engine();
  out.life = E.LIFE.skills(m);
  out.evFree = int(m.evFree, 0, 750); out.lvCap = int(Math.max(m.lv, m.lvCap || 60), 1, 100);
  out.ins = [0, 1, 2].map(function (i) { var k = Array.isArray(m.ins) && m.ins[i]; return typeof k === 'string' && E.SUMMON.INS[k] ? k : null; });
  out.insX = !!m.insX; out.got = int(m.got, 0, 9e15);
  if (m.renameUnlocked && typeof m.nickname === 'string') { out.renameUnlocked = true; out.nickname = str(m.nickname, 20); }
  return out;
}
function activeTeam(acc) {
  var t = Array.isArray(acc.teams) ? acc.teams[acc.active | 0] : null;
  var list = (Array.isArray(t) ? t : []).map(function (u) { return monByU(acc, u); }).filter(Boolean);
  return list.length ? list : acc.mons.slice(0, 1);
}
// 拥有的精灵种类（平衡模式只看种类，不看等级）
function ownedSids(name) {
  var u = A.loadUser(name), acc = u && parseSave(u).acc, out = [];
  if (!acc) return out;
  acc.mons.forEach(function (m) { var s = m && str(m.sid, 32); if (s && out.indexOf(s) < 0) out.push(s); });
  return out;
}
// 头像：存档里 avatar 是一只精灵的编号；这只精灵不在了就没有头像（显示名字首字）
function avatarOf(acc) {
  var F = acc && acc.avatarF;   // 新头像：获得过的任意形态 { sid, st, shiny }
  if (F && F.sid === 'pluto' && acc.plutoFormsV !== 2) {
    var E = require('./tx').engine();
    if (E) E.ACC.migratePlutoForms(acc);
  }
  if (F && typeof F.sid === 'string' && /^[a-zA-Z0-9_]{1,32}$/.test(F.sid)) return { sid: F.sid, st: Math.max(0, Math.min(2, F.st | 0)), shiny: F.shiny === 2 ? 2 : !!F.shiny,
    c: Array.isArray(F.c) && F.c.length === 3 && F.c.every(function (x) { return typeof x === 'number' && isFinite(x) && x > -3 && x < 4; }) ? F.c.map(function (x) { return Math.round(x * 10000) / 10000; }) : undefined };   // c：玩家自己裁的框
  var m = acc && acc.avatar != null ? monByU(acc, acc.avatar) : null;
  return m ? { sid: str(m.sid, 32), lv: int(m.lv, 1, 100), shiny: m.shiny === 2 ? 2 : !!m.shiny, fs: m.fs != null && m.fs >= 0 && m.fs <= 2 ? m.fs | 0 : undefined } : null;
}
// 助战精灵：名片里设置的一只（acc.card.helper 是精灵编号），星球挑战里好友可以借用
function helperOf(acc) { var u = acc && acc.card && acc.card.helper; return u != null ? monByU(acc, u) : null; }
// 2026-10-20：名片最多放 3 只助战（acc.card.helpers）；老存档只有 acc.card.helper
function helpersOf(acc) { var c = acc && acc.card; if (!c) return []; var L = Array.isArray(c.helpers) ? c.helpers.slice(0, 3) : c.helper != null ? [c.helper] : []; return L.map(function (u) { return monByU(acc, u); }).filter(Boolean); }
function showMons(acc) {
  var c = acc.card && Array.isArray(acc.card.show) ? acc.card.show : [];
  return c.slice(0, 5).map(function (u) { return monByU(acc, u); }).filter(Boolean);
}
// 精灵大乱斗：读完孝感大厅的支线「精灵大乱斗」才开放
function brawlOk(acc) { return !!(acc && acc.story && acc.story.brawl && acc.story.brawl.done); }
// 茶室：读完「陆羽茶室」支线才开放，最多展示 3 只
function homeOf(acc) {
  var open = !!(acc.story && acc.story.tea && acc.story.tea.done), h = acc.home || {};
  var cap = 3 + Math.min(4, int(h.cap, 0, 4));   // 茶室商店扩容：最多 7 只
  var raw = (Array.isArray(h.mons) ? h.mons : []).slice(0, cap).map(function (x) { var o = x && typeof x === 'object' ? x : { u: x }; return { x: o, m: monByU(acc, o.u) }; }).filter(function (r) { return r.m; });
  var mons = raw.map(function (r) { return r.m; });
  // 茶室音乐：大厅（默认）/ 地球 / 芙罗拉星（主线第一章通关后才有）
  var flora = !!((acc.chapters && acc.chapters.ch1) || (acc.mailSeen && acc.mailSeen['barren-bgm']));   // 主线第一章通关（之前击败普通荒芜拿到的也保留）
  var cg = acc.chalGot || {}, cbgm = { floraGrass: 30, floraForest: 60, floraFallen: 90, kbSurface: 'kb:30', kbShallow: 'kb:60', kbDeep: 'kb:90' };   // 坎伯兰星的挑战路线也有（2026-11-01）   // 芙罗拉星挑战累计星数奖励的茶室音乐
  var bgm = h.bgm === 'earth' || (cbgm[h.bgm] && cg[cbgm[h.bgm]]) ? h.bgm : 'base';   // 2026-11-01：没选过的、选的是已移除的「大厅」，都用基地默认音乐 Base   // 「芙罗拉星」2026-10-17 移除
  var L = h.layout && typeof h.layout === 'object' ? h.layout : {}, rooms = (acc.baseInv && acc.baseInv.rooms) || {};   // 2026-10-31：基地的房型和摆件（拜访时显示）
  var base = require('./tx').engine().TX.D, roomDefs = base.BASE_ROOMS;
  var layout = { room: Object.prototype.hasOwnProperty.call(roomDefs, L.room) && (L.room === 'r1' || rooms[L.room]) ? L.room : 'r1',
    deco: (Array.isArray(L.deco) ? L.deco : []).filter(function (d) { return d && /^d\d+$/.test(d.k) && base.BASE_DECO[d.k] && !base.BASE_DECO[d.k].retired; })
      .slice(0, base.BASE_DECO_MAX).map(function (d) { return { k:d.k, x:+d.x || 50, y:+d.y || 80, f:d.f ? 1 : 0 }; }) };
  return { open: open, name: str(h.name, 10) || '我的基地', mons: open ? mons : [], raw: open ? raw : [], bgm: bgm, layout: layout };
}
var KING_R = 10;   // 王者（段位表见 js/engine/ranked.js 的 RANKS）
// 军衔：新存档（milV 3）直接读；还没上线换算的旧存档按 game.js 的 milMigrate 同样的规则算出新阶级
var MIL_COST_V1 = [20, 40, 60, 100, 150, 200, 300, 400, 500, 700, 900, 1200], MIL_V2_IDX = [0, 3, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34];
function milOf(acc) {
  if (acc.milV === 3) return int(acc.milRank, 0, 34);
  var old = acc.milRank | 0;
  if (acc.milV === 2) { var o2 = 0; MIL_V2_IDX.forEach(function (x, i) { if (x <= old) o2 = i; }); old = o2; }
  old = Math.max(0, Math.min(12, old));
  var pool = +acc.meritXp || 0; for (var i = 0; i < old; i++) pool += MIL_COST_V1[i];
  var r = 0; while (r < 34 && pool >= Math.round(80 * Math.pow(1.1, r))) { pool -= Math.round(80 * Math.pow(1.1, r)); r++; }
  return r;
}
function rankOut(r) {
  if (!r) return { r: 0, best: 0, w: 0, l: 0, stars: 0, kingBest: 0 };
  var cur = int(r.r, 0, 99), stars = int(r.stars, 0, 1e6), best = int(Math.max(r.best || 0, r.r || 0), 0, 99);
  var div = function (t, v) { return t >= 4 && t <= 9 ? (v >= 1 && v <= 5 ? int(v, 1, 5) : 1) : null; };   // 铂金到宗师的小段（V=5 … I=1），旧存档没有就按 I 段
  return { r: cur, dv: div(cur, r.dv), best: best, bestDv: div(best, best === cur && !(r.bestDv >= 1) ? r.dv : r.bestDv), w: int(r.w, 0, 1e7), l: int(r.l, 0, 1e7), stars: stars,
    kingBest: Math.max(int(r.kingBest, 0, 1e6), cur === KING_R ? stars : 0) };   // 王者达到过的最高星数
}

function lastOnlineAt(u, acc) {
  var day = acc && acc.checkin && acc.checkin.lastLogin;
  var legacyLogin = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + 'T23:59:59.999+08:00') : 0;
  // 旧版本已有精确在线记录，直接回溯；后台发奖或迁移的存档时间不重算离线天数。
  var active = +(acc && acc.lastActive) || 0;
  if (Number.isFinite(active) && active > 0 && (!legacyLogin || active > legacyLogin - 864e5)) legacyLogin = active;
  return Math.max(lastSeen[u.name] || 0, u.lastOnline || legacyLogin || (u.save && u.save.savedAt) || u.created || 0);
}
function summary(u, me) {
  var p = parseSave(u), acc = p.acc, on = isOnline(u.name);
  var cw = on && castOf(u.name);
  var o = { user: u.name, online: on, busy: on && isBusy(u.name), activity: on ? activityOf(u.name) : null, battle: on ? battleOf(u.name) : null, watchOpen: !!(cw && cw.cast.open), friend: A.areFriends(me, u),
    fan: false, me: !!(me && me.name === u.name), lastSeen: lastOnlineAt(u, acc) };
  if (!acc || !acc.introDone && !u.managedCrew) { o.noChar = true; return o; }
  o.name = str(acc.name, 20); o.title = str(acc.title, 20) || null; o.avatar = avatarOf(acc); o.gender = acc.gender === 'f' ? 'f' : 'm';   // 主角形象（名片上显示）
  o.monsN = acc.mons.length; o.teamN = activeTeam(acc).length;
  o.mil = milOf(acc);   // 军衔（名字和换算规则见 game.js 的 RANKS_MIL / milMigrate）
  o.show = showMons(acc).map(function (m) { return { sid: str(m.sid, 32), lv: int(m.lv, 1, 100) }; });
  var ro = rankOut(p.rank); o.rank = ro.best; o.rankDv = ro.bestDv; if (ro.best === KING_R) o.rankStars = ro.kingBest;
  var hm = homeOf(acc); o.homeOpen = hm.open; o.homeN = hm.mons.length;
  var E = require('./tx').engine(); o.farmOpen = !!(E && E.GROW && E.GROW.farmOpen(acc)); o.farmN = o.farmOpen ? E.GROW.farmN(acc) : 0;
  o.brawl = brawlOk(acc);
  return o;
}
function card(u, me) {
  var o = summary(u, me);
  delete o.lastSeen;
  if (o.noChar) return o;
  var acc = parseSave(u).acc, species = {};
  acc.mons.forEach(function (m) { if (m && m.sid) species[m.sid] = 1; });
  o.created = acc.created || u.created; o.speciesN = Object.keys(species).length;
  var E = require('./tx').engine();
  o.outfit = E ? E.WARDROBE.outfit(acc) : {};
  o.motto = acc.card ? str(acc.card.motto, 200) : '';
  o.show = showMons(acc).map(function (m) { return profileMon(m, acc); });
  o.badges = require('../js/data/rank-season').shownBadges(u.save.data, acc.card && acc.card.badges);
  o.helpers = helpersOf(acc).map(function (m) { return monOut(m, acc); }); o.helper = o.helpers[0] || null;
  o.rankInfo = rankOut(parseSave(u).rank);
  o.ladder = ladder.view(u.name);
  try { o.prog = require('./chalboard').progOf(acc); } catch (e) {}   // 挑战进度（名片里二级点开）
  o.titles = Array.isArray(acc.titles) ? acc.titles.filter(function (x) { return typeof x === 'string'; }).slice(0, 300) : [];
  return o;
}
function gameName(name) { var u = A.loadUser(name), acc = u && parseSave(u).acc; return acc ? str(acc.name, 20) : name; }
function teamSpec(name, n) { var u = A.loadUser(name), acc = u && parseSave(u).acc; return acc ? activeTeam(acc).slice(0, n).map(function (m) { return monOut(m, acc); }) : []; }

/* ---------- 在线状态 ---------- */
var online = {};      // 账号名 -> [ws, ...]
var lastSeen = {};
var allSockets = [], crewPeers = new Map();
function isOnline(name) { return !!(online[name] && online[name].length || crewPlay && visitors.card(name)?.managed); }
function isBusy(name) { return !!crewPeers.get(name)?.match || (online[name] || []).some(function (w) { return !!w.match || !!w.cast; }); }
function activityOf(name) {
  if (crewPlay) {
    var crewCard = visitors.card(name);
    if (crewCard?.managed) return crewCard.activity;
  }
  var list = (online[name] || []).filter(function (w) { return w.activity && Date.now()-w.activity.at < activityPresence.age; }).sort(function (a,b) { return (a.activity.label==='暂离')-(b.activity.label==='暂离') || b.activity.at-a.activity.at; });
  return list.length ? list[0].activity.label : null;
}
function castOf(name) { return (online[name] || []).filter(function (w) { return !!w.cast; })[0] || null; }
function battleOf(name) { var c = castOf(name); return c ? c.cast.head.label : isBusy(name) ? '切磋' : null; }
function out(ws, obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function toUser(name, obj) {
  if (['challenged','brawl-invite','ct-rematch-ask','watch-invite'].includes(obj.type) && A.isCrewName(obj.from || obj.user)) {
    obj = Object.assign({}, obj, { crew:true });
  }
  (online[name] || []).forEach(function (w) { out(w, obj); });
  if (obj.type === 'challenged' && crewPlay && visitors.card(name)?.managed) out(crewPeer(name), obj);
}
function presence(name) {
  var c = castOf(name), msg = { type: 'presence', user: name, online: isOnline(name), busy: isBusy(name), activity: activityOf(name), battle: battleOf(name), watchOpen: !!(c && c.cast.open) };
  allSockets.forEach(function (w) { if (w.user) out(w, msg); });
}

var SCENE_PORT = 'ship:鄂州', scenePlayers = new Map(), visitors, crewPlay;
function sceneVisitors() {
  if (!visitors) {
    visitors = require('./scene-visitors').create(require('./tx').engine());
    setInterval(function () {
      var now = Date.now(), updates = visitors.tick(now);
      if (crewPlay) {
        fillCompetitiveQueues(now);
        crewPlay.tick(now);
      }
      updates.changed.forEach(function (key) { broadcastScene(key); });
      updates.moves.forEach(function (move) {
        if (!updates.changed.has(move.scene)) sendScene(move.scene, move);
      });
    }, 1000).unref();
  }
  return visitors;
}
function startCrew() {
  var E = require('./tx').engine();
  if (!E || crewPlay) return crewPlay;
  crewPlay = require('./crew-play').create(E, sceneVisitors(), Math.random, crewCompetitive);
  crewPlay.start();
  return crewPlay;
}
function sceneKey(value, E) {
  if (!E || typeof value !== 'string' || value.length > 64) return null;
  var parts = value.split(':'), kind = parts[0], id = parts[1];
  if (parts.length === 2) {
    if (kind === 'tower' && /^[1-9]\d?$/.test(id) && +id <= E.PVE.TOWER.top) return value;
    if (kind === 'ship' && E.SHIP_ROUTE.indexOf(id) >= 0 ||
        kind === 'earth' && Object.hasOwn(E.BG, id) ||
        kind === 'room' && ['b','v','t','y','h','nursery','forge','spa'].indexOf(id) >= 0) return value;
    if (kind !== 'home' && kind !== 'farm') return null;
    if (!/^[\p{Script=Han}a-z0-9_]{2,16}$/iu.test(id) && !A.isCrewName(id)) return null;
    var u = A.loadUser(id), owner = u && parseSave(u).acc;
    if (owner && owner.introDone && (kind === 'farm' ? E.GROW.farmOpen(owner) : E.STY.done(owner, 'tea'))) return kind + ':' + u.name;
  }
  if (kind === 'field' && parts.length === 3 && /^\d{1,2}$/.test(parts[2])) {
    var R = E.PVE.regionById(id);
    if (R && +parts[2] <= E.PVE.sceneCount(R)) return 'field:' + R.id + ':' + Number(parts[2]);
  }
  return null;
}
function scenePacket(key) {
  return { type:'scene-crew', scene:key, players:Array.from(scenePlayers.values())
    .filter(function (p) { return p.key === key; }).map(function (p) { return p.profile; }).concat(sceneVisitors().scene(key)) };
}
function broadcastScene(key) {
  if (!key || !allSockets.some(function (ws) { return ws.user && ws.sceneKey === key; })) return;
  sendScene(key, scenePacket(key));
}
function sendScene(key, packet) {
  allSockets.forEach(function (ws) { if (ws.user && ws.sceneKey === key) out(ws, packet); });
}
function sceneStart(key) {
  var occupied = scenePacket(key).players.filter(function (p) { return p.pos; });
  var lanes = [.50, .30, .70, .13, .87], rows = [.80, .47, .17];
  for (var y of rows) for (var x of lanes) {
    if (!occupied.some(function (p) { return Math.abs(p.pos.x - x) < .12 && Math.abs(p.pos.y - y) < .25; })) return { x:x, y:y };
  }
  return { x:lanes[occupied.length % lanes.length], y:rows[Math.floor(occupied.length / lanes.length) % rows.length] };
}
function updateScene(ws, value, previous) {
  var now = Date.now(), old = scenePlayers.get(ws.user);
  if (value === ws.sceneRequest && now - (ws.sceneAt || 0) < 1500) return;
  var E = require('./tx').engine(), key = sceneKey(value, E);
  if (!key) return;
  if (ws.sceneKey !== key) ws.sceneEntered = now;
  else if (old && old.socket !== ws) {
    // 同一账号的后台标签页只接收所在场景，心跳不会抢回位置。
    ws.sceneRequest = value; ws.sceneAt = now; out(ws, scenePacket(key)); return;
  }
  ws.sceneKey = key; ws.sceneRequest = value; ws.sceneAt = now;
  var u = A.loadUser(ws.user), acc = u && parseSave(u).acc;
  if (!acc || !acc.introDone) return;
  var profile = { user:ws.user, name:str(acc.name, 20) || ws.user, gender:acc.gender === 'f' ? 'f' : 'm', outfit:E.WARDROBE.outfit(acc) };
  var last = old || previous;
  profile.pos = last && last.key === key && last.profile.pos || sceneStart(key);
  scenePlayers.set(ws.user, { socket:ws, key:key, profile:profile });
  if (!old || old.key !== key || JSON.stringify(old.profile) !== JSON.stringify(profile)) {
    if (old && old.key !== key) broadcastScene(old.key);
    broadcastScene(key);
  } else out(ws, scenePacket(key));
}
function moveScene(ws, message) {
  var player = scenePlayers.get(ws.user), now = Date.now(), x = message.x, y = message.y;
  if (!player || player.socket !== ws || player.key !== message.scene || now - (ws.sceneMoveAt || 0) < 80) return;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return;
  ws.sceneMoveAt = now;
  var pos = { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 };
  player.profile.pos = pos;
  sendScene(player.key, { type: 'scene-move', scene: player.key, user: ws.user, pos: pos });
}
function leaveScene(ws) {
  var current = scenePlayers.get(ws.user);
  if (!current || current.socket !== ws) return;
  scenePlayers.delete(ws.user);
  var next = (online[ws.user] || []).filter(function (w) { return w.sceneKey; })
    .sort(function (a, b) { return b.sceneEntered - a.sceneEntered; })[0];
  if (next) { next.sceneAt = 0; updateScene(next, next.sceneKey, current); }
  if (!next || next.sceneKey !== current.key) broadcastScene(current.key);
}

/* ---------- 服务器生成的全服小喇叭 ---------- */
var loginAnnounced = Object.create(null), LOGIN_ANNOUNCE_GAP = 60000;
function fromCrewEvent(event) { return A.isCrewName(event.user) || A.isCrewName(event.opponentUser); }
function announce(event) {
  if (fromCrewEvent(event)) event = Object.assign({}, event, { crew:true });
  allSockets.forEach(function (w) { if (w.user) out(w, { type:'global-announcement', event:event }); });
}
function announceOnline(name) {
  var u = A.loadUser(name), a = u && parseSave(u).acc, now = Date.now();
  if (!a || !a.introDone || loginAnnounced[name] && now - loginAnnounced[name] < LOGIN_ANNOUNCE_GAP) return;
  loginAnnounced[name] = now;
  announce({ id: newId(), at: now, kind: 'online', user: name, name: str(a.name, 20) || name });
}
activity.onPublish(function (events) {
  var E = require('./tx').engine();
  events.forEach(function (e) {
    if (e.kind === 'mon') { var rarity = activity.monClass(E, e.mon, e.gift); if (rarity) announce(Object.assign({}, e, { rarity: rarity })); }
    else if (e.kind === 'arcade' || e.kind === 'defeat' || e.kind === 'battle' && e.result === 'lose') announce(e);
    else if (e.kind === 'boss') { var info = activity.bossMeta(E, e.boss); if (info) announce(Object.assign({}, e, { bossInfo: info })); }
  });
});

/* ---------- 精灵大乱斗 ---------- */
var brawls = {};      // id -> { id, ws, user, sids, timer, invited: [账号名] }
// 检查选的 3 只都在这个人的出战配队里，返回它们的种类
function brawlPick(name, us) {
  var u = A.loadUser(name), acc = u && parseSave(u).acc;
  if (!acc) return { err: '还没有创建角色' };
  if (!brawlOk(acc)) return { err: '还没有开放精灵大乱斗' };
  var team = activeTeam(acc);
  if (team.length < 3) return { err: '出战配队里至少要有 3 只精灵' };
  if (!Array.isArray(us) || us.length !== 3) return { err: '要选 3 只精灵' };
  var picked = [];
  for (var i = 0; i < 3; i++) {
    var m = team.filter(function (x) { return x.u === us[i]; })[0];
    if (!m || picked.indexOf(m) >= 0) return { err: '选的精灵不在出战配队里' };
    picked.push(m);
  }
  return { sids: picked.map(function (m) { return str(m.sid, 32); }) };
}
function brawlWaiting(user) { return Object.values(brawls).find(function (entry) { return entry.user === user; }); }
function canEnterBrawl(ws) {
  return ws?.readyState === 1 && !isBusy(ws.user) && !ladderBusy(ws.user) && !require('./pve').playing(ws.user);
}
function brawlLineup(acc) {
  return acc && brawlOk(acc) ? activeTeam(acc).slice(0, 3).map(function (mon) { return mon.u; }) : [];
}
function endBrawl(b, reason, msg, skipUser) {
  if (!brawls[b.id]) return;
  delete brawls[b.id]; clearTimeout(b.timer);
  if (crewPeers.get(b.user) === b.ws) crewPlay.agents.get(b.user).inQueue = false;
  out(b.ws, { type: 'brawl-end', id: b.id, reason: reason, msg: msg || '', side: 'from' });
  b.invited.forEach(function (n) { if (n !== skipUser) toUser(n, { type: 'brawl-end', id: b.id, reason: reason, side: 'to' }); });
}
var NAT_LIST = ['孤独', '固执', '调皮', '勇敢', '大胆', '淘气', '无虑', '悠闲', '保守', '稳重', '马虎', '冷静', '沉着', '温顺', '慎重', '狂妄', '胆小', '急躁', '开朗', '天真', '害羞', '实干', '坦率', '浮躁', '认真'];
function dealBrawl(a, b) {
  var pool = a.map(function (sid) { return { sid: sid, owner: 0 }; }).concat(b.map(function (sid) { return { sid: sid, owner: 1 }; }));
  for (var i = pool.length - 1; i > 0; i--) { var j = crypto.randomInt(i + 1), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  pool.forEach(function (x) { x.lv = BRAWL_LV; x.nat = NAT_LIST[crypto.randomInt(NAT_LIST.length)]; });
  return [pool.slice(0, 3), pool.slice(3, 6)];
}
function pairBrawl(entry, peer, picked) {
  if (!brawls[entry.id] || Date.now() >= entry.until || !canEnterBrawl(entry.ws) || !canEnterBrawl(peer) || entry.user === peer.user) return false;
  var mode = pvp.mode({ socks:[entry.ws, peer] });
  if (!mode.srv && !mode.legacy) return false;
  endBrawl(entry, 'taken', '', peer.user);
  var users = [entry.user, peer.user], teams = dealBrawl(entry.sids, picked.sids);
  var match = matches[entry.id] = { id:entry.id, socks:[entry.ws, peer], users:users, names:users.map(gameName), srvOk:mode.srv };
  beginCompetitive(match, '正在参加精灵大乱斗');
  sendMatch(match, { mode:3, brawl:true }, teams);
  if (mode.srv) pvp.start(match, teams, 'brawlSpec', { mode:3, brawl:true });
  users.forEach(presence);
  return true;
}

/* ---------- 切磋邀请与对战 ---------- */
var challenges = {};  // id -> { id, from(ws), fromUser, to, mode, timer }
var matches = {};     // id -> { id, socks:[host, guest], users:[..] }
function newId() { return crypto.randomBytes(8).toString('hex'); }
var ladderQueue = new Map();
function ladderRoster(name) {
  var C = ctMons(name), E = require('./tx').engine(), seen = new Set();
  if (!C.acc?.introDone || !C.acc.story?.xiaogan?.done) return null;
  C.list = C.list.filter(function (m) {
    if (!E.SPMAP[m.sid] || !Number.isSafeInteger(m.u) || seen.has(m.u)) return false;
    seen.add(m.u); return true;
  });
  return C.list.length >= ladder.POOL ? C : null;
}
function ladderBusy(user) {
  return ladderQueue.has(user) || [crewPeers.get(user), ...(online[user] || [])].some(function (w) { return matches[w?.match]?.ladder; });
}
function cancelLadder(entry, reason) {
  if (!entry || ladderQueue.get(entry.ws.user) !== entry) return;
  ladderQueue.delete(entry.ws.user); clearTimeout(entry.timer);
  if (crewPeers.get(entry.ws.user) === entry.ws) crewPlay.agents.get(entry.ws.user).inQueue = false;
  if (reason) out(entry.ws, { type:'ladder-queue', waiting:false, reason:reason });
}
function canEnterLadder(ws) {
  return ws?.readyState === 1 && ws.pv >= pvp.PV && !isBusy(ws.user) && !require('./pve').playing(ws.user) &&
    !brawlWaiting(ws.user);
}
function pairLadder(entry, peer, rosters) {
  cancelLadder(entry);
  var mid = newId(), users = [entry.user, peer.user];
  var match = matches[mid] = { id:mid, socks:[entry.ws, peer], users:users, names:users.map(gameName), srvOk:true, ladder:true };
  beginCompetitive(match, '正在参加天梯赛');
  match.socks.forEach(function (w) { out(w, { type:'ladder-queue', waiting:false, matched:true }); });
  ctPrepStart(match, rosters);
  users.forEach(presence);
}
function queueLadder(ws) {
  if (!ws.user) return;
  var old = ladderQueue.get(ws.user);
  if (old) { out(ws, { type:'ladder-queue', waiting:true, until:old.until }); return; }
  if (!canEnterLadder(ws)) { out(ws, { type:'ladder-queue', waiting:false, reason:'请结束当前对战或匹配后再参加天梯赛。' }); return; }
  var R = ladderRoster(ws.user);
  if (!R) { out(ws, { type:'ladder-queue', waiting:false, reason:'请完成孝感大厅支线，并准备至少 ' + ladder.POOL + ' 只自己的精灵。' }); return; }
  var table = ladder.load(), mine = ladder.view(ws.user, table).score;
  var candidates = Array.from(ladderQueue.values()).filter(function (entry) {
    return Date.now() < entry.until && Math.abs(entry.score - mine) <= ladder.RANGE && canEnterLadder(entry.ws);
  }).sort(function (a,b) { return humanPriority(a,b) || Math.abs(a.score-mine)-Math.abs(b.score-mine) || a.until-b.until; });
  for (var candidate of candidates) {
    var other = ladderRoster(candidate.user);
    if (!other) { cancelLadder(candidate, '阵容已变化，请重新匹配。'); continue; }
    pairLadder(candidate, ws, [other, R]);
    return;
  }
  var now = Date.now(), entry = { ws:ws, user:ws.user, score:mine, until:now + ladder.QUEUE_MS, tryCrewAt:now + CREW_FILL_DELAY };
  entry.timer = setTimeout(function () { cancelLadder(entry, '暂时没有匹配到分数相近的玩家。'); }, ladder.QUEUE_MS);
  entry.timer.unref(); ladderQueue.set(ws.user, entry);
  if (crewPeers.get(ws.user) === ws) crewPlay.agents.get(ws.user).inQueue = true;
  out(ws, { type:'ladder-queue', waiting:true, until:entry.until });
  if (crewAgent(ws)) visitors.update(ws.user, { scene:'ship:孝感', label:'正在匹配天梯赛', until:entry.until });
  for (var user of Object.keys(online)) {
    if (user === ws.user || ladderQueue.has(user) || Math.abs(ladder.view(user, table).score - mine) > ladder.RANGE) continue;
    var peer = online[user].find(canEnterLadder);
    if (!peer || now - (peer.ladderNotice || 0) < 45_000 || !ladderRoster(user)) continue;
    peer.ladderNotice = now;
    out(peer, { type:'ladder-invite', name:R.acc.name, score:mine, until:entry.until, crew:!!crewAgent(ws) });
  }
}
function crewAgent(ws) {
  return crewPeers.get(ws.user) === ws ? crewPlay.agents.get(ws.user) : null;
}
function humanPriority(a, b) { return Number(!!crewAgent(a.ws)) - Number(!!crewAgent(b.ws)); }
function beginCompetitive(match, label) {
  match.socks.forEach(function (ws) {
    ws.match = match.id;
    var agent = crewAgent(ws);
    if (!agent) return;
    agent.inMatch = true;
    agent.lastCompetitiveAt = Date.now();
    visitors.update(ws.user, { scene:'ship:孝感', label:label, until:Infinity });
  });
}
function fillCompetitiveQueues(now) {
  var waiting = Array.from(ladderQueue.values()).concat(Object.values(brawls)).filter(function (entry) {
    return entry.ws.pv >= pvp.PV && entry.tryCrewAt <= now && now < entry.until;
  }).sort(humanPriority);
  if (!waiting.length) return;
  var crew = Array.from(crewPlay.agents.values()).filter(function (agent) {
    return !agent.inMatch && !agent.inQueue && !agent.battle && Number.isFinite(agent.next) && visitors.card(agent.user)?.managed && !require('./pve').playing(agent.user);
  }).sort(function (a,b) { return (a.lastCompetitiveAt || 0) - (b.lastCompetitiveAt || 0); });
  var table;
  for (var entry of waiting) {
    entry.tryCrewAt = now + CREW_FILL_RETRY;
    var isLadder = ladderQueue.get(entry.user) === entry;
    if (isLadder ? !canEnterLadder(entry.ws) : !canEnterBrawl(entry.ws)) continue;
    var roster = isLadder && ladderRoster(entry.user);
    if (isLadder && !roster) { cancelLadder(entry, '阵容已变化，请重新匹配。'); continue; }
    if (isLadder) table ||= ladder.load();
    for (var agent of crew) {
      if (agent.user === entry.user || agent.inMatch) continue;
      if (isLadder) {
        if (Math.abs(ladder.view(agent.user, table).score - entry.score) > ladder.RANGE) continue;
        var other = ladderRoster(agent.user);
        if (!other) continue;
        var ws = crewPeer(agent.user);
        if (!canEnterLadder(ws)) continue;
        pairLadder(entry, ws, [roster, other]);
      } else {
        var lineup = brawlLineup(parseSave(A.loadUser(agent.user)).acc);
        if (lineup.length !== 3) continue;
        var picked = brawlPick(agent.user, lineup);
        if (picked.err || !pairBrawl(entry, crewPeer(agent.user), picked)) continue;
      }
      break;
    }
  }
}
function crewCompetitive(user, mode) {
  if (!crewPlay?.agents.has(user) || !visitors.card(user)?.managed) return false;
  var ws = crewPeer(user);
  if (mode === 'ladder') queueLadder(ws);
  else {
    var us = brawlLineup(parseSave(A.loadUser(user)).acc);
    if (us.length === 3) onMessage(ws, { type:'brawl-start', us:us });
  }
  return !!(ws.match || crewPlay.agents.get(user).inQueue);
}
function crewPeer(user) {
  var ws = crewPeers.get(user);
  if (ws) return ws;
  var agent = crewPlay.agents.get(user);
  ws = { user:user, pv:pvp.PV, readyState:1, send:function (raw) {
    var msg = JSON.parse(raw);
    if (msg.type === 'ladder-result' && msg.tokens > 0) {
      A.crewRequest(A.loadUser(user), 'POST', '/api/tx', { op:'ladderTokens' }).catch(function (err) { console.error('领取船员天梯代币失败', err.message); });
      return;
    }
    if (msg.type === 'challenged') {
      setTimeout(function () {
        var pending = challenges[msg.id];
        if (!pending) return;
        var ready = !agent.battle && !ws.match && !agent.inQueue && agent.next !== Infinity && pending.rule !== 'contest';
        onMessage(ws, { type:'ch-reply', id:msg.id, ok:ready, reason:ready ? null : 'busy' });
        agent.inMatch = !!ws.match;
      }, 1800).unref();
      return;
    }
    if (msg.type === 'prep' && !msg.done[0]) {
      setTimeout(function () {
        if (matches[msg.id]?.prep?.phase !== msg.phase || ws.match !== msg.id) return;
        var E = require('./tx').engine(), acc = parseSave(A.loadUser(user)).acc;
        var picks = acc ? require('./crew-play').draftChoices(E, acc, msg) : msg.allowed.slice(0, msg.need[0]);
        onMessage(ws, { type:'prep', id:msg.id, phase:msg.phase, picks:picks });
      }, 1300).unref();
      return;
    }
    if (msg.type !== 'mm' || ['init', 'turn'].indexOf(msg.data.k) < 0) return;
    var state = msg.data.S, turnToken = ws.turnToken = Symbol();
    if (state.over) {
      if (state.pvp?.brawl) A.crewRequest(A.loadUser(user), 'POST', '/api/tx', { op:'brawlRw', args:{ id:msg.id } }).catch(function (err) { console.error('领取船员乱斗奖励失败', err.message); });
      var finished = matches[msg.id];
      if (finished && !finished.crewCleanup) {
        var delay = finished.socks.every(crewAgent) ? 500 : 45_000;
        finished.crewCleanup = setTimeout(function () { endMatch(msg.id, null, ''); }, delay);
        finished.crewCleanup.unref();
      }
      return;
    }
    setTimeout(function () {
      var m = matches[msg.id];
      if (!m || ws.match !== msg.id || ws.turnToken !== turnToken) return;
      var E = require('./tx').engine(), side = m.socks.indexOf(ws);
      if (m.phase === 'repl') {
        if (m.need[side]) pvp.onMsg(m, side, { k:'repl', i:require('./crew-play').chooseReplacement(E, state, side) });
      } else if (m.phase === 'act') {
        var a;
        try { a = require('./crew-play').chooseMove(E, state, side); }
        catch (err) { console.error('船员切磋选招失败', user, err.message); }
        pvp.onMsg(m, side, { k:'act', a:a });
      }
    }, 1600 + Math.random() * 1300).unref();
  } };
  crewPeers.set(user, ws);
  return ws;
}
function sendMatch(m, details, teams) {
  var E = require('./tx').engine();
  var intro = m.users.map(function (user, side) {
    var u = A.loadUser(user), p = u && parseSave(u), acc = p && p.acc;
    var name = m.names[side];
    if (!acc) return { name: name };
    var rank = rankOut(p.rank);
    return { name: name, gender: acc.gender === 'f' ? 'f' : 'm', outfit: E ? E.WARDROBE.outfit(acc) : {},
      title: Array.isArray(acc.titles) && acc.titles.indexOf(acc.title) >= 0 ? str(acc.title, 20) : null,
      rankInfo: { r: rank.r, dv: rank.dv, stars: rank.stars } };
  });
  m.socks.forEach(function (ws, side) {
    var msg = Object.assign({ type: 'match', id: m.id, names: m.names, srv: !!m.srvOk, intro: intro }, details, {
      side: side, peer: m.users[1 - side], peerName: m.names[1 - side]
    });
    if (side === 0 || details.brawl) msg.teams = teams; // 大乱斗双方都要播放六只精灵的分牌动画。
    out(ws, msg);
  });
}
function endChallenge(c, reason, skip) {
  if (!challenges[c.id]) return;
  delete challenges[c.id]; clearTimeout(c.timer);
  out(c.from, { type: 'ch-end', id: c.id, reason: reason, side: 'from' });
  (online[c.to] || []).forEach(function (w) { if (w !== skip) out(w, { type: 'ch-end', id: c.id, reason: reason, side: 'to' }); });
}
function endMatch(id, leaver, reason) {
  var m = matches[id]; if (!m) return;
  delete matches[id];
  clearTimeout(m.crewCleanup);
  if (m.prep) clearTimeout(m.prep.timer);
  if (leaver && m.ladder && m.prep) {
    var left = m.socks.indexOf(leaver);
    if (left >= 0) pvp.settleLadder(m, 1 - left, left, false);
  }
  if (leaver && m.srv) pvp.leave(m, leaver.user);   // 对战中途离开也记结果与播报；大乱斗未离开的一方可领奖励
  pvp.stop(m);
  if (m.ct) setTimeout(function () { ctAfter(m, leaver, reason); }, 0);
  m.socks.forEach(function (w) {
    if (w.match === id) w.match = null;
    var agent = crewAgent(w);
    if (agent) {
      agent.inMatch = false;
      if (m.ladder || m.S?.pvp?.brawl) visitors.update(w.user, { label:'在孝感大厅歇脚' });
    }
    if (w !== leaver && reason) out(w, { type: 'mm-end', id: id, reason: reason });
  });
  m.users.forEach(presence);
}

/* ---------- 平衡模式的选人阶段 ---------- */
function prepStart(m, c) {
  m.prep = { kind: c.pick, mode: c.mode, owned: [ownedSids(m.users[0]), ownedSids(m.users[1])], pools: null, bans: null, sub: [null, null] };
  prepPhase(m, c.pick === 'draft' ? 'pool' : 'pick');
}
function prepPhase(m, ph) {
  var P = m.prep; P.phase = ph; P.sub = [null, null]; clearTimeout(P.timer);
  P.deadline = Date.now() + PREP_SEC[ph] * 1000;
  P.timer = setTimeout(function () { prepAuto(m); }, PREP_SEC[ph] * 1000 + 3000);   // 多等 3 秒，给网络延迟留余地
  prepSend(m);
}
// 这个阶段 side 可以选的种类
function prepAllowed(P, side) {
  if (P.phase === 'ct6') return P.owned[side];
  if (P.phase === 'ctban') return P.pools[1 - side];
  if (P.phase === 'ctset') return ctLeft(P, side);
  if (P.phase === 'pool') return P.owned[side];
  if (P.phase === 'ban') return P.pools[1 - side];
  if (P.kind === 'draft') return P.pools[side].filter(function (s) { return P.bans[1 - side].indexOf(s) < 0; });
  return P.owned[side];
}
// 要选几只：[最少, 最多]
function prepNeed(P, side) {
  var n = prepAllowed(P, side).length;
  if (P.kind === 'ladder') return P.phase === 'ct6' ? [ladder.POOL, ladder.POOL] : P.phase === 'ctban' ? [ladder.BAN, ladder.BAN] : [5, 5];
  if (P.phase === 'ct6') return [Math.min(CT_PICK, n), Math.min(CT_PICK, n)];
  if (P.phase === 'ctban') return [Math.min(CT_BAN, Math.max(0, n - 1)), Math.min(CT_BAN, Math.max(0, n - 1))];
  if (P.phase === 'ctset') { var cl = Math.min(5, ctLeft(P, side).length); return [cl, cl]; }
  if (P.phase === 'pool') return [Math.min(DRAFT_MIN, n), Math.min(DRAFT_MAX, n)];
  if (P.phase === 'ban') return [Math.min(DRAFT_BAN, n), Math.min(DRAFT_BAN, n)];
  var k = Math.min(P.mode, n); return [k, k];
}
function ctPrepCards(P, side) {
  var list = P.cm[side].list;
  if (!P.pools) return list.map(ctCard);
  var cards = new Map(list.map(function (m) { return [String(m.u), m]; }));
  return P.pools[side].map(function (u) { return cards.get(u); }).filter(Boolean).map(ctCard);
}
function prepSend(m) {
  var P = m.prep;
  [0, 1].forEach(function (side) {
    var v = { type: 'prep', id: m.id, side: side, kind: P.kind, mode: P.mode, phase: P.phase, left: Math.max(0, Math.round((P.deadline - Date.now()) / 1000)),
      allowed: prepAllowed(P, side), need: prepNeed(P, side), done: [!!P.sub[side], !!P.sub[1 - side]], peerName: m.names[1 - side],
      mine: P.sub[side] ? P.sub[side].picks : null };
    if (P.pools) v.pools = [P.pools[side], P.pools[1 - side]];           // [我带的, 对方带的]
    if (P.bans) v.bans = [P.bans[side], P.bans[1 - side]];               // [我禁的（对方的）, 对方禁的（我的）]
    if (P.kind === 'ct' || P.kind === 'ladder') {
      v.ct = { label: P.kind === 'ladder' ? '天梯赛' : ctLabel(Object.assign({ game: 1 }, m.ct)), cards:ctPrepCards(P, side) };
      v.ct.poolSize = P.kind === 'ladder' ? ladder.POOL : CT_PICK;
      v.ct.banSize = P.kind === 'ladder' ? ladder.BAN : CT_BAN;
      if (P.pools) v.ct.foe = ctPrepCards(P, 1 - side);
      if (P.phase === 'ctset') {   // 调整阶段：自己剩下的每只能用哪些技能、现在带着哪些
        v.ct.avail = {}; v.ct.cur = {};
        ctLeft(P, side).forEach(function (u) { var x = P.cm[side].list.filter(function (y) { return String(y.u) === u; })[0]; if (!x) return; v.ct.avail[u] = ctAvail(x); v.ct.cur[u] = Array.isArray(x.moves) ? x.moves.slice(0, 4) : []; });
        if (P.sub[side]) v.ct.sent = P.sub[side].moves || {};
      }
    }
    out(m.socks[side], v);
  });
}
function cleanMoves(o, picks) {
  var r = {};
  if (o && typeof o === 'object') picks.forEach(function (sid) {
    var a = o[sid]; if (!Array.isArray(a)) return;
    r[sid] = a.filter(function (x) { return typeof x === 'string'; }).slice(0, 4).map(function (x) { return x.slice(0, 32); });
  });
  return r;
}
function prepSubmit(m, side, msg) {
  var P = m.prep;
  if (msg.phase !== P.phase || P.sub[side]) return;
  var ok = prepAllowed(P, side), need = prepNeed(P, side), picks = Array.isArray(msg.picks) ? msg.picks.map(function (x) { return String(x).slice(0, 32); }) : [];
  var bad = picks.some(function (x, i) { return ok.indexOf(x) < 0 || picks.indexOf(x) !== i; });
  if (bad || picks.length < need[0] || picks.length > need[1]) { out(m.socks[side], { type: 'prep-err', id: m.id, msg: '选择不符合要求，请重新选' }); prepSend(m); return; }
  P.sub[side] = { picks: picks, moves: P.phase === 'pick' ? cleanMoves(msg.moves, picks) : P.phase === 'ctset' ? ctCleanMoves(P, side, msg.moves, picks) : {} };
  if (P.sub[0] && P.sub[1]) prepNext(m); else prepSend(m);
}
// 超时：没交的一方由服务器代选（带前几种、随机禁用、选前几只并用默认技能）
function prepAuto(m) {
  var P = m.prep; if (!P || !matches[m.id]) return;
  [0, 1].forEach(function (side) {
    if (P.sub[side]) return;
    var ok = prepAllowed(P, side).slice(), need = prepNeed(P, side);
    if (P.phase === 'ban') for (var i = ok.length - 1; i > 0; i--) { var j = crypto.randomInt(i + 1), t = ok[i]; ok[i] = ok[j]; ok[j] = t; }
    P.sub[side] = { picks: ok.slice(0, need[1]), moves: {}, auto: true };
  });
  prepNext(m);
}
function prepNext(m) {
  var P = m.prep;
  if (P.phase === 'ct6') { P.pools = [P.sub[0].picks, P.sub[1].picks]; prepPhase(m, 'ctban'); return; }
  if (P.phase === 'ctban') { P.bans = [P.sub[0].picks, P.sub[1].picks]; prepPhase(m, 'ctset'); return; }   // 2026-10-26：禁用之后各自调整出战顺序、换技能
  if (P.phase === 'ctset') {
    clearTimeout(P.timer);
    P.order = [P.sub[0].picks, P.sub[1].picks]; P.ctMoves = [P.sub[0].moves || {}, P.sub[1].moves || {}];
    if (m.ladder) {
      var lineup = ctTeams(m);
      delete m.prep;
      sendMatch(m, { mode:5, rule:'ladder', ladder:true }, lineup);
      pvp.start(m, lineup, 'spec', { mode:5 });
      return;
    }
    var nameOf = function (side, u) { var x = P.cm[side].list.filter(function (y) { return String(y.u) === u; })[0]; return x ? str(x.sid, 32) : ''; };
    m.ct.teams = ctTeams(m);
    m.ct.banInfo = [P.bans[0].map(function (u) { return nameOf(1, u); }), P.bans[1].map(function (u) { return nameOf(0, u); })];   // [发起方禁掉的（应战方的）种类, 应战方禁掉的（发起方的）种类]
    m.ct.auto = [!!P.sub[0].auto, !!P.sub[1].auto];
    delete m.prep;
    ctSendMatch(m);
    return;
  }
  if (P.phase === 'pool') { P.pools = [P.sub[0].picks, P.sub[1].picks]; prepPhase(m, 'ban'); return; }
  if (P.phase === 'ban') { P.bans = [P.sub[0].picks, P.sub[1].picks]; prepPhase(m, 'pick'); return; }
  clearTimeout(P.timer);
  var teams = [0, 1].map(function (side) { var S = P.sub[side]; return S.picks.map(function (sid) { return { sid: sid, lv: BAL_LV, moves: S.moves[sid] || [] }; }); });
  var auto = [!!P.sub[0].auto, !!P.sub[1].auto], kind = P.kind, mode = P.mode, reveal = { pools: P.pools, bans: P.bans };
  delete m.prep;
  sendMatch(m, { mode: mode, bal: true, rule: 'balance', pick: kind, auto: auto, draft: kind === 'draft' ? reveal : null }, teams);
  if (m.srvOk) pvp.start(m, teams, 'balSpec', { mode: mode, bal: true, pick: kind });
}

/* ---------- 做题大王争霸赛（rule = 'contest'，见 contest.js） ----------
 * 选人：各从自己的精灵里带 6 只（ct6）→ 各禁对方 1 只（ctban）→ 剩下的按带的顺序取前 5 只，按背包里的练度打 5v5。每局都重新选（2026-10-25）。
 * 一个系列 bo3：每局打完双方各报一次结果（ct-res），先赢 2 局的胜；中途有人离开或在选人时退出，对方直接赢下整个系列。
 * 每局都向全服开放观战（决赛还会给全服在线玩家发观战邀请），发起方的转播画面会存成回放。 */
var CT_PICK = 6, CT_BAN = 1, CT_GAP = 6000, rematches = {};
function contest() { return require('./contest'); }
function ctMons(name) {
  var u = A.loadUser(name), acc = u && parseSave(u).acc;
  if (!acc) return { acc: null, list: [] };
  return { acc: acc, list: acc.mons.filter(function (m) { return m && m.u != null && m.sid; }) };
}
function ctCard(m) { return { u: String(m.u), sid: str(m.sid, 32), lv: int(m.lv, 1, 100), shiny: m.shiny === 2 ? 2 : !!m.shiny, fs: m.fs != null && m.fs >= 0 && m.fs <= 2 ? m.fs | 0 : undefined, nick: str(m.nick, 20) || undefined }; }
function ctLabel(ct) { return contest().NAME + ' · ' + (ct.final ? '决赛' : '第 ' + ct.round + ' 轮') + ' · 第 ' + ct.game + ' 局（bo3）'; }
function ctPrepStart(m, rosters) {
  var copies = rosters || m.users.map(ctMons);
  m.prep = { kind: m.ladder ? 'ladder' : 'ct', mode: 5, cm: copies, owned: copies.map(function (c) { return c.list.map(function (x) { return String(x.u); }); }), pools: null, bans: null, sub: [null, null] };
  prepPhase(m, 'ct6');
}
// 禁用之后剩下的（按带的顺序）
function ctLeft(P, side) { var ban = (P.bans && P.bans[1 - side]) || []; return (P.pools[side] || []).filter(function (u) { return ban.indexOf(u) < 0; }); }
// 这只精灵现在能用的技能（按等级和已解锁的隐藏技能，规则在 js/engine/acc.js）
function ctAvail(mm) {
  try { var E = require('./tx').engine(); if (E && E.ACC) return E.ACC.avail(mm.sid, mm.lv, Array.isArray(mm.hl) ? mm.hl : []); } catch (e) {}
  return Array.isArray(mm.moves) ? mm.moves.slice() : [];
}
function ctCleanMoves(P, side, o, picks) {
  var r = {};
  if (o && typeof o === 'object') picks.forEach(function (u) {
    var a = o[u], mm = P.cm[side].list.filter(function (x) { return String(x.u) === u; })[0]; if (!Array.isArray(a) || !mm) return;
    var ok = ctAvail(mm), got = a.filter(function (x, i) { return typeof x === 'string' && ok.indexOf(x) >= 0 && a.indexOf(x) === i; }).slice(0, 4);
    if (got.length) r[u] = got;
  });
  return r;
}
function ctTeams(m) {
  var P = m.prep;
  return [0, 1].map(function (side) {
    var C0 = P.cm[side], list = P.order && P.order[side] && P.order[side].length ? P.order[side] : ctLeft(P, side).slice(0, 5), mv = (P.ctMoves && P.ctMoves[side]) || {};
    return list.map(function (u) {
      var mm = C0.list.filter(function (x) { return String(x.u) === u; })[0]; if (!mm) return null;
      var o = m.ladder ? profileMon(mm, C0.acc) : monOut(mm, C0.acc); if (mv[u] && mv[u].length) o.moves = mv[u].slice(); return o;
    }).filter(Boolean);
  });
}
function ctSendMatch(m) {
  var ct = m.ct, names = m.names;
  sendMatch(m, { mode: 5, rule: 'contest', ct: { round: ct.round, final: ct.final, game: ct.game,
    wins: ct.wins.slice(), label: ctLabel(ct), bans: ct.banInfo } }, ct.teams);
  if (m.srvOk) pvp.start(m, ct.teams, 'spec', { mode: 5 });
  m.open = true;
  m.users.forEach(presence);
  if (ct.final) setTimeout(function () {   // 决赛：给全服在线玩家发观战邀请
    if (!matches[m.id]) return;
    Object.keys(online).forEach(function (u) { if (m.users.indexOf(u) < 0) toUser(u, { type: 'watch-invite', user: m.users[0], name: names[0], peer: m.users[1], peerName: names[1], label: ctLabel(ct) }); });
  }, 5000);
}
function ctAfter(m, leaver, reason) {
  var ct = m.ct, C = contest();
  if (ct.done) return;
  var started = ct.game > 1 || ct.wins[0] || ct.wins[1];
  if (m.prep && !started) { m.socks.forEach(function (w) { if (w !== leaver) out(w, { type: 'ct-series', cancel: true }); }); return; }   // 第 1 局还在选人就退出 / 掉线：这次不算，之后可以再约
  // 2026-10-26：系列打到一半中断——不再直接判整个系列负。两局之间（选人时）退出：比分照旧；对战中离开：这一局算离开的一方输。
  // 没决出胜负就记下进度（contest.savePart），下次再约接着打
  if (reason === 'left' || reason === 'quit') {
    var ls0 = leaver === m.socks[0] ? 0 : leaver === m.socks[1] ? 1 : -1;
    if (!m.prep && ls0 >= 0) { ct.wins[1 - ls0]++; ct.game++; }
    if (ct.wins[0] >= 2 || ct.wins[1] >= 2) {
      ct.done = true; var sc0 = {}; sc0[m.users[0]] = ct.wins[0]; sc0[m.users[1]] = ct.wins[1];
      C.report(ct.key, m.users[ct.wins[0] >= 2 ? 0 : 1], sc0, 'play');
      m.socks.forEach(function (w) { out(w, { type: 'ct-series', done: true, win: m.users[ct.wins[0] >= 2 ? 0 : 1], wins: ct.wins, how: 'play' }); });
      return;
    }
    var pw = {}; pw[m.users[0]] = ct.wins[0]; pw[m.users[1]] = ct.wins[1];
    C.savePart(ct.key, pw, ct.game);
    m.socks.forEach(function (w) { if (w !== leaver) out(w, { type: 'ct-series', paused: true, wins: ct.wins, next: ct.game }); });
    return;
  }
  var finish = function (wSide, how) {
    ct.done = true;
    var sc = {}; sc[m.users[0]] = ct.wins[0]; sc[m.users[1]] = ct.wins[1];
    if (how === 'forfeit') { sc[m.users[wSide]] = 2; }
    C.report(ct.key, m.users[wSide], sc, how);
    m.socks.forEach(function (w) { out(w, { type: 'ct-series', done: true, win: m.users[wSide], wins: ct.wins, how: how }); });
  };
  if (reason === 'left' || reason === 'quit') {   // 有人中途离开 / 选人时退出：对方赢下整个系列
    var ls = leaver === m.socks[0] ? 0 : leaver === m.socks[1] ? 1 : -1;
    if (ls >= 0) finish(1 - ls, 'forfeit');
    return;
  }
  if (reason !== 'over') return;
  if (ct.res != null) ct.wins[ct.res]++;
  ct.res = null;
  if (ct.wins[0] >= 2 || ct.wins[1] >= 2) { finish(ct.wins[0] >= 2 ? 0 : 1, 'play'); return; }
  m.socks.forEach(function (w) { out(w, { type: 'ct-series', done: false, wins: ct.wins, next: ct.game + 1, seconds: CT_GAP / 1000 }); });
  setTimeout(function () {
    var ok = m.socks.every(function (w) { return w.readyState === 1 && !w.match; });
    if (!ok) {   // 下一局开始时有一方不在了
      var pw2 = {}; pw2[m.users[0]] = ct.wins[0]; pw2[m.users[1]] = ct.wins[1];
      C.savePart(ct.key, pw2, ct.game + 1);   // 2026-10-26：记下进度，下次再约接着打
      m.socks.forEach(function (w) { if (w.readyState === 1) out(w, { type: 'ct-series', paused: true, wins: ct.wins, next: ct.game + 1 }); });
      return;
    }
    var nid = newId();
    ct.game++;
    var nm2 = { id: nid, socks: m.socks, users: m.users, names: m.names, ct: ct, open: true, srvOk: m.srvOk };
    matches[nid] = nm2; m.socks.forEach(function (w) { w.match = nid; });
    ct.teams = null; ct.banInfo = null; ctPrepStart(nm2);   // 2026-10-25：每局都重新选出战精灵（带 6 只、禁 1 只）和出战顺序
  }, CT_GAP);
}

/* ---------- 观战 ---------- */
var CAST_LOG = 80, INVITE_GAP = 60 * 1000;
function viewerNames(C) { return C.viewers.map(function (v) { return gameName(v.user); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 50); }
// 观众有变化：告诉对战的人，也告诉每个观众（大家都能看到谁在看）
function castViewers(w) {
  var C = w.cast; if (!C) return;
  var names = viewerNames(C), n = names.length;
  out(w, { type: 'cast-viewers', n: n, names: names });
  C.viewers.forEach(function (v) { out(v, { type: 'watch', op: 'viewers', user: w.user, n: n, names: names }); });
}
function unwatch(v) {
  var w = v.watching; v.watching = null;
  if (!w || !w.cast) return;
  var n = w.cast.viewers.length;
  w.cast.viewers = w.cast.viewers.filter(function (x) { return x !== v; });
  if (w.cast.viewers.length !== n) castViewers(w);
}
function castEnd(w, title, sub) {
  var C = w.cast; if (!C) return;
  w.cast = null;
  if (w.rec) {   // 争霸赛：存回放
    var R0 = w.rec; w.rec = null;
    if (R0.frames.length) { R0.end = { title: str(title, 40), sub: str(sub, 200) }; delete R0.last; try { contest().saveReplay(R0.key, R0.game, R0); } catch (e) {} }
  }
  C.viewers.forEach(function (v) { if (v.watching === w) v.watching = null; out(v, { type: 'watch', op: 'end', user: w.user, title: str(title, 40), sub: str(sub, 200) }); });
  if (w.user) presence(w.user);
}
function cleanLog(a) { return (Array.isArray(a) ? a : []).slice(0, 60).map(function (x) { return Array.isArray(x) ? [str(x[0], 300), str(x[1], 12)] : null; }).filter(Boolean); }
function onCast(ws, msg) {
  if (!ws.user) return;
  if (msg.op === 'start') {
    var old = ws.cast, h = msg.head || {};
    var bg = str(h.bg, 160);
    if (!/^images\/backgrounds\/[\w.-]+\.(?:webp|png|jpe?g)(?:\?v=\d+)?$/i.test(bg)) bg = '';
    ws.cast = { head: { label: str(h.label, 40) || '对战', foe: str(h.foe, 30), pvp: !!ws.match, name: gameName(ws.user),
      bg: bg, corrupt: !!h.corrupt, turnLimit: Number.isInteger(h.turnLimit) && h.turnLimit >= 0 && h.turnLimit <= 999 ? h.turnLimit : null },
      snap: null, log: [], viewers: old ? old.viewers : [], open: !!(old && old.open && ws.match), t: Date.now() };
    if (ws.match && matches[ws.match]) ws.cast.open = ws.cast.open || !!matches[ws.match].open;
    if (h.resume && Array.isArray(msg.log)) ws.cast.log = cleanLog(msg.log).slice(-CAST_LOG);
    if (msg.snap && typeof msg.snap === 'object') ws.cast.snap = msg.snap;
    var cm = ws.match && matches[ws.match];
    if (cm && cm.ct && cm.socks[0] === ws && !h.resume) { ws.rec = { key: cm.ct.key, game: cm.ct.game, head: ws.cast.head, names: cm.names, label: ctLabel(cm.ct), t0: Date.now(), frames: [], last: '' }; if (ws.cast.snap) { ws.rec.frames.push([0, ws.cast.snap, null, null]); ws.rec.last = JSON.stringify(ws.cast.snap); } }
    ws.cast.viewers.forEach(function (v) { sendFull(v, ws); });
    presence(ws.user);
    return;
  }
  var C = ws.cast; if (!C) return;
  if (msg.op === 'f') {
    var lg = cleanLog(msg.log), fx = Array.isArray(msg.fx) ? msg.fx.slice(0, 40) : [];
    if (msg.snap && typeof msg.snap === 'object') C.snap = msg.snap;
    if (lg.length) { C.log = C.log.concat(lg); if (C.log.length > CAST_LOG) C.log = C.log.slice(-CAST_LOG); }
    if (C.viewers.length) { var f = { type: 'watch', op: 'f', user: ws.user, snap: msg.snap || null, log: lg, fx: fx }; C.viewers.forEach(function (v) { out(v, f); }); }
    if (ws.rec && ws.rec.frames.length < 20000) {   // 争霸赛回放：画面没变化又没有记录、动画的帧不存
      var sj = msg.snap ? JSON.stringify(msg.snap) : '';
      var snapChanged = sj && sj !== ws.rec.last;
      if (snapChanged || lg.length || fx.length) { ws.rec.frames.push([Date.now() - ws.rec.t0, snapChanged ? msg.snap : null, lg.length ? lg : null, fx.length ? fx : null]); if (snapChanged) ws.rec.last = sj; }
    }
    return;
  }
  if (msg.op === 'end') castEnd(ws, msg.title, msg.sub);
}
function sendFull(v, w) {
  var C = w.cast;
  var names = viewerNames(C);
  out(v, { type: 'watch', op: 'full', user: w.user, head: C.head, snap: C.snap, log: C.log, n: names.length, names: names });
}
function canWatch(ws, name) {
  var me = A.loadUser(ws.user), w = castOf(name);
  if (!w) return { err: '对方现在没有在对战' };
  if (!(w.cast.open || A.areFriends(me, name))) return { err: '只能观战自己的好友（或者发出了全服观战邀请的对战）' };
  return { w: w };
}

function onMessage(ws, msg) {
  switch (msg.type) {
    case 'ladder-start': queueLadder(ws); return true;
    case 'ladder-cancel':
      if (ws.user) cancelLadder(ladderQueue.get(ws.user), '已取消匹配。');
      return true;
    case 'map-scene':
      if (ws.user) updateScene(ws, msg.scene);
      return true;
    case 'map-move':
      if (ws.user) moveScene(ws, msg);
      return true;
    case 'activity': {
      if (!ws.user) return true;
      var label = activityPresence.label(msg.activity), now = Date.now(), old = ws.activity;
      if (old && now-old.at < 500) return true;
      ws.activity = label ? { label:label,at:now } : null;
      if ((old && old.label || null) !== label) presence(ws.user);
      return true;
    }
    case 'auth': {
      var who = A.whoToken(msg.token);
      if (!who) { out(ws, { type: 'auth-fail' }); return true; }
      if (ws.user === who.user) return true;
      ws.user = who.user; ws.pv = msg.pv | 0;   // pv ≥ 2：支持服务器裁判
      var first = !isOnline(who.user);
      (online[who.user] = online[who.user] || []).push(ws); A.touchOnline(who.user, true);
      out(ws, { type: 'authed', user: who.user });
      var existing = scenePlayers.get(ws.user);
      if (existing) { ws.sceneKey = existing.key; ws.sceneEntered = Date.now(); out(ws, scenePacket(ws.sceneKey)); }
      else updateScene(ws, SCENE_PORT);
      if (first) { presence(who.user); announceOnline(who.user); }
      return true;
    }
    case 'challenge': {
      if (!ws.user) return true;
      var to = String(msg.to || ''), mode = MODES.indexOf(+msg.mode) >= 0 ? +msg.mode : 1;
      if (ladderQueue.has(ws.user) || ladderQueue.has(to)) { out(ws, { type:'ch-end', id:null, reason:'error', msg:'有一方正在匹配天梯赛。', side:'from' }); return true; }
      if (msg.rule === 'contest') {
        var cp = contest().pairOf(ws.user, String(msg.to || ''));
        var cto = String(msg.to || ''), cerr = !cp ? '你们不是这一轮还没打完的对手' : !isOnline(cto) ? '对方不在线' : ws.match ? '你正在对战中' : isBusy(cto) ? '对方正在对战中' : '';
        Object.keys(challenges).forEach(function (k) { if (challenges[k].from === ws) cerr = cerr || '你已经在等待另一个人回应了'; });
        if (cerr) { out(ws, { type: 'ch-end', id: null, reason: 'error', msg: cerr, side: 'from' }); return true; }
        var cc = { id: newId(), from: ws, fromUser: ws.user, to: cto, mode: 5, rule: 'contest', pick: null, ct: cp };
        challenges[cc.id] = cc;
        cc.timer = setTimeout(function () { endChallenge(cc, 'timeout'); }, CH_SECONDS * 1000);
        var clab = contest().NAME + ' · ' + (cp.final ? '决赛' : '第 ' + cp.round + ' 轮') + '（bo3）';
        out(ws, { type: 'ch-sent', id: cc.id, to: cto, toName: gameName(cto), mode: 5, rule: 'contest', label: clab, seconds: CH_SECONDS });
        toUser(cto, { type: 'challenged', id: cc.id, from: ws.user, fromName: gameName(ws.user), mode: 5, rule: 'contest', label: clab, final: cp.final, seconds: CH_SECONDS });
        return true;
      }
      var rule = msg.rule === 'balance' ? 'balance' : 'normal', pick = rule === 'balance' && mode === 5 && msg.pick === 'draft' ? 'draft' : rule === 'balance' ? 'blind' : null;
      var err = to === ws.user ? '不能向自己宣战' : !A.loadUser(to) ? '没有这个玩家' : !isOnline(to) ? '对方不在线' :
        ws.match ? '你正在对战中' : isBusy(to) ? '对方正在对战中' : !teamSpec(ws.user, 1).length ? '你还没有精灵' : !teamSpec(to, 1).length ? '对方还没有精灵' : '';
      if (!err && pick === 'draft') err = ownedSids(ws.user).length < DRAFT_MIN ? '竞技征召要求至少拥有 ' + DRAFT_MIN + ' 种精灵' : ownedSids(to).length < DRAFT_MIN ? '对方的精灵不到 ' + DRAFT_MIN + ' 种，不能进行竞技征召' : '';
      Object.keys(challenges).forEach(function (k) { if (challenges[k].from === ws) err = err || '你已经在等待另一个人回应了'; });
      if (err) { out(ws, { type: 'ch-end', id: null, reason: 'error', msg: err, side: 'from' }); return true; }
      var c = { id: newId(), from: ws, fromUser: ws.user, to: to, mode: mode, rule: rule, pick: pick };
      challenges[c.id] = c;
      c.timer = setTimeout(function () { endChallenge(c, 'timeout'); }, CH_SECONDS * 1000);
      out(ws, { type: 'ch-sent', id: c.id, to: to, toName: gameName(to), mode: mode, rule: rule, pick: pick, seconds: CH_SECONDS });
      toUser(to, { type: 'challenged', id: c.id, from: ws.user, fromName: gameName(ws.user), mode: mode, rule: rule, pick: pick, seconds: CH_SECONDS });
      return true;
    }
    case 'ch-cancel': {
      var c1 = challenges[msg.id];
      if (c1 && c1.from === ws) endChallenge(c1, 'cancel');
      return true;
    }
    case 'ch-reply': {
      var c2 = challenges[msg.id];
      if (!c2 || ws.user !== c2.to) return true;
      if (!msg.ok) { endChallenge(c2, msg.reason === 'busy' ? 'busy' : 'declined'); return true; }
      if (c2.from.readyState !== 1 || isBusy(c2.fromUser) || isBusy(ws.user) || ladderBusy(c2.fromUser) || ladderBusy(ws.user)) { endChallenge(c2, 'gone'); return true; }
      delete challenges[c2.id]; clearTimeout(c2.timer);
      (online[c2.to] || []).forEach(function (w) { if (w !== ws) out(w, { type: 'ch-end', id: c2.id, reason: 'taken', side: 'to' }); });
      var id = c2.id, host = c2.from, md0 = pvp.mode({ socks: [host, ws] });
      if (!md0.srv && !md0.legacy) { var oldMsg = '有一方的游戏版本太旧，请刷新页面后再来'; out(host, { type: 'ch-end', id: id, reason: 'error', msg: oldMsg, side: 'from' }); out(ws, { type: 'ch-end', id: id, reason: 'error', msg: oldMsg, side: 'to' }); return true; }
      if (c2.rule === 'contest') {
        var cp2 = contest().pairOf(c2.fromUser, c2.to);
        if (!cp2) { out(host, { type: 'ch-end', id: id, reason: 'error', msg: '这场对局已经结束了', side: 'from' }); out(ws, { type: 'ch-end', id: id, reason: 'error', msg: '这场对局已经结束了', side: 'to' }); return true; }
        matches[id] = { id: id, socks: [host, ws], users: [c2.fromUser, c2.to], names: [gameName(c2.fromUser), gameName(c2.to)], open: true,
          ct: { key: cp2.key, round: cp2.round, final: cp2.final, game: cp2.part ? cp2.part.game || 1 : 1, wins: cp2.part ? [cp2.part.wins[c2.fromUser] | 0, cp2.part.wins[c2.to] | 0] : [0, 0], res: null }, srvOk: md0.srv };   // part：上次打到一半的进度，接着打
        host.match = id; ws.match = id;
        ctPrepStart(matches[id]);
        presence(c2.fromUser); presence(c2.to);
        return true;
      }
      if (c2.rule === 'balance') {   // 平衡模式：先进入选人阶段
        if (c2.pick === 'draft' && (ownedSids(c2.fromUser).length < DRAFT_MIN || ownedSids(c2.to).length < DRAFT_MIN)) { out(host, { type: 'ch-end', id: id, reason: 'error', msg: '有一方的精灵不到 ' + DRAFT_MIN + ' 种', side: 'from' }); out(ws, { type: 'ch-end', id: id, reason: 'error', msg: '有一方的精灵不到 ' + DRAFT_MIN + ' 种', side: 'to' }); return true; }
        matches[id] = { id: id, socks: [host, ws], users: [c2.fromUser, c2.to], names: [gameName(c2.fromUser), gameName(c2.to)], srvOk: md0.srv };
        host.match = id; ws.match = id;
        prepStart(matches[id], c2);
        presence(c2.fromUser); presence(c2.to);
        return true;
      }
      var teams = [teamSpec(c2.fromUser, c2.mode), teamSpec(c2.to, c2.mode)];
      if (!teams[0].length || !teams[1].length) { out(host, { type: 'ch-end', id: id, reason: 'error', msg: '有一方没有精灵', side: 'from' }); out(ws, { type: 'ch-end', id: id, reason: 'error', msg: '有一方没有精灵', side: 'to' }); return true; }
      var names = [gameName(c2.fromUser), gameName(c2.to)];
      matches[id] = { id: id, socks: [host, ws], users: [c2.fromUser, c2.to], names: names, srvOk: md0.srv };
      host.match = id; ws.match = id;
      sendMatch(matches[id], { mode: c2.mode }, teams);
      if (md0.srv) pvp.start(matches[id], teams, 'spec', { mode: c2.mode });
      presence(c2.fromUser); presence(c2.to);
      return true;
    }
    case 'brawl-start': {
      if (!ws.user) return true;
      if (!canEnterBrawl(ws)) { out(ws, { type: 'brawl-end', reason: 'error', msg: '请结束当前对战或匹配后再参加大乱斗。', side: 'from' }); return true; }
      var existing = brawlWaiting(ws.user);
      if (existing) { out(ws, { type:'brawl-wait', id:existing.id, n:existing.invited.length, seconds:Math.ceil((existing.until - Date.now()) / 1000) }); return true; }
      var pk = brawlPick(ws.user, msg.us);
      if (pk.err) { out(ws, { type: 'brawl-end', reason: 'error', msg: pk.err, side: 'from' }); return true; }
      var waiting = Object.values(brawls).sort(function (a,b) { return humanPriority(a,b) || a.until-b.until; });
      for (var entry of waiting) {
        if (pairBrawl(entry, ws, pk)) return true;
      }
      var who2 = Object.keys(online).filter(function (n) {
        return n !== ws.user && online[n].some(canEnterBrawl) && brawlLineup(parseSave(A.loadUser(n)).acc).length === 3;
      });
      var now = Date.now(), bw = { id:newId(), ws:ws, user:ws.user, sids:pk.sids, invited:who2, tryCrewAt:now + CREW_FILL_DELAY, until:now + BRAWL_SECONDS * 1000 };
      brawls[bw.id] = bw;
      if (crewAgent(ws)) {
        crewAgent(ws).inQueue = true;
        visitors.update(ws.user, { scene:'ship:孝感', label:'正在匹配精灵大乱斗', until:bw.until });
      }
      bw.timer = setTimeout(function () { endBrawl(bw, 'timeout'); }, BRAWL_SECONDS * 1000);
      bw.timer.unref();
      out(ws, { type: 'brawl-wait', id: bw.id, n: who2.length, seconds: BRAWL_SECONDS });
      var fromName = gameName(ws.user);
      who2.forEach(function (n) { toUser(n, { type: 'brawl-invite', id: bw.id, from: ws.user, fromName: fromName, seconds: BRAWL_SECONDS }); });
      return true;
    }
    case 'brawl-cancel': {
      var bc = brawls[msg.id];
      if (bc && bc.ws === ws) endBrawl(bc, 'cancel');
      return true;
    }
    case 'brawl-accept': {
      var ba = brawls[msg.id];
      if (!ba || !ws.user || ba.invited.indexOf(ws.user) < 0) { out(ws, { type: 'brawl-end', id: msg.id, reason: 'gone', side: 'to' }); return true; }
      if (!canEnterBrawl(ws) || !canEnterBrawl(ba.ws) || brawlWaiting(ws.user)) { out(ws, { type: 'brawl-end', id: msg.id, reason: 'gone', side: 'to' }); return true; }
      var pk2 = brawlPick(ws.user, msg.us);
      if (pk2.err) { out(ws, { type: 'brawl-end', id: msg.id, reason: 'error', msg: pk2.err, side: 'to' }); return true; }
      if (!pairBrawl(ba, ws, pk2)) out(ws, { type:'brawl-end', id:msg.id, reason:'error', msg:'有一方的游戏版本太旧，请刷新页面后再来', side:'to' });
      return true;
    }
    case 'prep': {
      var mp = matches[msg.id];
      if (!mp || !mp.prep || ws.match !== msg.id) return true;
      prepSubmit(mp, mp.socks[0] === ws ? 0 : 1, msg);
      return true;
    }
    case 'prep-quit': {
      var mq = matches[msg.id];
      if (mq && mq.prep && ws.match === msg.id) endMatch(msg.id, ws, 'quit');
      return true;
    }
    case 'mm': {
      var m = matches[msg.id];
      if (!m || ws.match !== msg.id) return true;
      if (!CONTENT.playerChatEnabled && msg.data?.k === 'emote') return true;
      if (m.srv) { pvp.onMsg(m, m.socks[0] === ws ? 0 : 1, msg.data); return true; }   // 服务器裁判：交给 pvp.js 结算
      out(m.socks[m.socks[0] === ws ? 1 : 0], { type: 'mm', id: msg.id, data: msg.data });
      return true;
    }
    case 'cast': onCast(ws, msg); return true;
    case 'ct-rematch': {   // 争霸赛重赛：向对手申请（双方都在线、还在期限内）
      var rto = String(msg.to || ''), rmx = contest().rematchable(ws.user);
      if (!rmx || rmx.opp !== rto) { out(ws, { type: 'ct-rematch-res', ok: false, msg: '现在不能重赛（已经过了期限，或者下一轮已经开打）' }); return true; }
      if (!isOnline(rto)) { out(ws, { type: 'ct-rematch-res', ok: false, msg: '对手不在线' }); return true; }
      var rid = newId(); rematches[rid] = { from: ws.user, to: rto, t: Date.now() };
      setTimeout(function () { if (rematches[rid]) { delete rematches[rid]; toUser(ws.user, { type: 'ct-rematch-res', ok: false, msg: gameName(rto) + ' 没有回应' }); } }, 30000);
      toUser(rto, { type: 'ct-rematch-ask', id: rid, from: ws.user, fromName: gameName(ws.user), round: rmx.round, final: rmx.final });
      out(ws, { type: 'ct-rematch-res', ok: true, sent: true, msg: '已经向 ' + gameName(rto) + ' 申请重赛，等待对方同意……' });
      return true;
    }
    case 'ct-rematch-reply': {
      var rq = rematches[msg.id]; if (!rq || rq.to !== ws.user) return true;
      delete rematches[msg.id];
      if (!msg.ok) { toUser(rq.from, { type: 'ct-rematch-res', ok: false, msg: gameName(rq.to) + ' 不同意重赛' }); return true; }
      var vr = contest().voidPair(rq.from, rq.to);
      [rq.from, rq.to].forEach(function (u) { toUser(u, { type: 'ct-rematch-res', ok: !!vr.ok, done: !!vr.ok, msg: vr.ok ? '双方同意重赛，上一场的结果已经作废，可以重新对战了' : vr.err }); });
      return true;
    }
    case 'ct-res': {   // 争霸赛：一局打完，双方各报一次结果（以先收到的为准）
      var mr = matches[msg.id];
      if (!mr || !mr.ct || ws.match !== msg.id || mr.ct.res != null || mr.srv) return true;   // 服务器裁判的对局：结果由服务器记，不听浏览器报的
      var sd = mr.socks[0] === ws ? 0 : 1, r = msg.r;
      if (r === 'win') mr.ct.res = sd; else if (r === 'lose') mr.ct.res = 1 - sd;   // 平局不计，重打这一局
      return true;
    }
    case 'danmaku': {
      if (!CONTENT.playerChatEnabled) return true;
      var dw = castOf(String(msg.user || ''));
      if (!dw || ws.watching !== dw || !ws.user) return true;
      var contentErr = CONTENT.error(msg.text, '弹幕') || CONTENT.error(msg.e, '弹幕');
      if (contentErr) { out(ws, { type: 'content-error', msg: contentErr }); return true; }
      if (ws.dmAt && Date.now() - ws.dmAt < 1500) return true;
      ws.dmAt = Date.now();
      var dtx = str(msg.text, 30).replace(/[\u0000-\u001f]/g, '').trim(), de = str(msg.e, 32);
      var E = de && require('./tx').engine();
      if (de && (!E || !E.emoteOf(de))) de = '';
      if (!dtx && !de) return true;
      var dmo = { type: 'watch', op: 'dm', user: dw.user, name: gameName(ws.user), text: dtx, e: de || undefined };
      dw.cast.viewers.forEach(function (v) { out(v, dmo); });
      if (de) {
        var battle = dw.match && matches[dw.match], bubble = { type: 'cast-emote', user: ws.user, e: de };
        if (battle && !battle.prep && battle.socks.indexOf(dw) >= 0) {
          battle.socks.forEach(function (w) { out(w, bubble); });
        } else out(dw, bubble);
      }
      if (dw.rec) dw.rec.frames.push([Date.now() - dw.rec.t0, null, null, null, [dmo.name, dtx, de || '']]);
      return true;
    }
    case 'cast-invite': {
      var mi = ws.match && matches[ws.match];
      if (!ws.cast || !mi || mi.prep) { out(ws, { type: 'cast-invited', ok: false, msg: '只有和其他玩家对战时才能邀请全服观战' }); return true; }
      if (mi.invitedAt && Date.now() - mi.invitedAt < INVITE_GAP) { out(ws, { type: 'cast-invited', ok: false, msg: '刚刚已经邀请过了，过一会儿再试' }); return true; }
      mi.invitedAt = Date.now(); mi.open = true;
      mi.socks.forEach(function (w) { if (w.cast) w.cast.open = true; });
      var side = mi.socks[0] === ws ? 0 : 1, peerName = gameName(mi.users[1 - side]), myName = gameName(ws.user), n = 0;
      Object.keys(online).forEach(function (u) {
        if (mi.users.indexOf(u) >= 0) return;
        n++; toUser(u, { type: 'watch-invite', user: ws.user, name: myName, peer: mi.users[1 - side], peerName: peerName, label: ws.cast.head.label });
      });
      out(ws, { type: 'cast-invited', ok: true, n: n });
      out(mi.socks[1 - side], { type: 'cast-note', msg: myName + ' 向全服发出了观战邀请' });
      mi.users.forEach(presence);
      return true;
    }
    case 'watch-start': {
      if (!ws.user) return true;
      var wn = String(msg.user || '');
      if (wn === ws.user) { out(ws, { type: 'watch', op: 'err', msg: '不能观战自己' }); return true; }
      var cw = canWatch(ws, wn);
      if (cw.err) { out(ws, { type: 'watch', op: 'err', user: wn, msg: cw.err }); return true; }
      if (ws.watching !== cw.w) { unwatch(ws); ws.watching = cw.w; cw.w.cast.viewers.push(ws); castViewers(cw.w); }
      sendFull(ws, cw.w);
      return true;
    }
    case 'watch-stop': unwatch(ws); return true;
    case 'mm-over': {
      var m2 = matches[msg.id];
      if (m2 && m2.srv && !pvp.over(m2)) return true;   // 服务器裁判的对局还没打完：不能靠这条消息提前结束（要认输就发 quit）
      if (m2 && ws.match === msg.id) endMatch(msg.id, ws, 'over');
      return true;
    }
  }
  return false;
}

function onOpen(ws) { allSockets.push(ws); }
function onClose(ws) {
  allSockets = allSockets.filter(function (w) { return w !== ws; });
  var rating = ladderQueue.get(ws.user);
  if (rating?.ws === ws) cancelLadder(rating);
  Object.keys(brawls).forEach(function (k) { if (brawls[k].ws === ws) endBrawl(brawls[k], 'cancel'); });
  Object.keys(challenges).forEach(function (k) {
    var c = challenges[k];
    if (c.from === ws) endChallenge(c, 'cancel');
    else if (c.to === ws.user && (online[ws.user] || []).length <= 1) endChallenge(c, 'gone');
  });
  if (ws.match) endMatch(ws.match, ws, 'left');
  unwatch(ws);
  if (ws.cast) castEnd(ws, '转播中断', '对方离开了游戏');
  if (ws.user && online[ws.user]) {
    online[ws.user] = online[ws.user].filter(function (w) { return w !== ws; });
    if (!online[ws.user].length) { delete online[ws.user]; lastSeen[ws.user] = Date.now(); A.touchOnline(ws.user, true); }
    leaveScene(ws);
    presence(ws.user);
  }
}

/* ---------- HTTP 接口 ---------- */
A.use(function (req, res, url) {
  if (url !== '/api/activity' && url !== '/api/players' && url !== '/api/card' && url !== '/api/friends' && url !== '/api/home' && url !== '/api/helpers') return false;
  var who = A.whoIs(req), me = who && A.loadUser(who.user);
  if (!me) { A.reply(res, 401, { error: '登录已失效，请重新登录' }); return true; }

  if (url === '/api/activity' && req.method === 'GET') {
    var query = new URL(req.url, 'http://localhost').searchParams, limit = int(query.get('limit') || 30, 1, 50);
    var hideCrew = query.get('hideCrew') === '1', E = require('./tx').engine();
    var result = activity.page(A.DATA_DIR, query.get('before') || '', limit, function (e) {
      if (hideCrew && fromCrewEvent(e)) return false;
      if (e.kind === 'battle') return ['lose','draw'].includes(e.result) && typeof e.opponent === 'string' && typeof e.opponentUser === 'string' && typeof e.mode === 'string';
      if (!E) return false;
      if (e.kind === 'boss') return !!activity.bossMeta(E, e.boss);
      if (e.kind === 'rank') return Number.isInteger(e.rank) && e.rank > 0 && e.rank < E.RANKS.length && /^S[1-9]\d*$/.test(e.season);
      if (e.mon) return !!E.SPMAP[e.mon.sid];
      if (e.kind === 'story') return !!E.STY.SITES[e.task];
      return e.kind === 'quest' && E.QST.WQ.some(function (q) { return q.id === e.task; });
    });
    result.items = result.items.map(function (e) { if (e.kind === 'mon') return Object.assign({}, e, { rarity: activity.monClass(E, e.mon, e.gift) }); if (e.kind === 'boss') return Object.assign({}, e, { bossInfo: activity.bossMeta(E, e.boss) }); return e; });
    A.reply(res, 200, result); return true;
  }
  if (url === '/api/players' && req.method === 'GET') {
    var now = Date.now(), inactiveLimit = 14 * 864e5;
    var registered = A.allUsers(), managed = new Map(registered.filter(function (u) { return u.managedCrew; }).map(function (u) { return [u.name, u]; }));
    var list = registered.filter(function (u) { return !u.managedCrew; }).map(function (u) { return summary(u, me); }).filter(function (p) { return p.me || !p.noChar && (p.online || now - p.lastSeen < inactiveLimit); });   // 2026-10-27：还没创建角色的不进玩家列表
    list.sort(function (a, b) { return (b.me - a.me) || (b.online - a.online) || (b.friend - a.friend) || ((b.lastSeen || 0) - (a.lastSeen || 0)); });
    list.forEach(function (p) { delete p.lastSeen; });   // 2026-10-26：不再对外显示上次在线时间（只用来排序）
    var roster = sceneVisitors().roster().map(function (p) {
      var u = managed.get(p.user);
      if (!u?.save) return p;
      var profile = Object.assign(summary(u, me), p);
      delete profile.lastSeen;
      return profile;
    });
    A.reply(res, 200, { me: me.name, players: list, visitors: roster });
    return true;
  }
  // 星球挑战：全服其他船员名片上设置的助战精灵
  if (url === '/api/helpers' && req.method === 'GET') {
    var hl = [];
    A.allUsers().filter(function (u) { return A.areFriends(me, u); }).forEach(function (fu) {
      var fa = parseSave(fu).acc;
      if (fa && fa.introDone) helpersOf(fa).forEach(function (hm) { hl.push({ user: fu.name, name: str(fa.name, 20), u: hm.u, mon: monOut(hm, fa) }); });
    });
    A.reply(res, 200, { helpers: hl });
    return true;
  }
  if (url === '/api/card' && req.method === 'GET') {
    var q = /[?&]user=([^&]*)/.exec(req.url), name = q ? decodeURIComponent(q[1]) : '', u = name && A.loadUser(name);
    var profile = u && (!u.managedCrew || u.save) ? card(u, me) : sceneVisitors().card(name);
    if (u?.managedCrew && profile) Object.assign(profile, { visitor:true, managed:true });
    if (profile) A.reply(res, 200, profile);
    else A.reply(res, 404, { error: '没有这个玩家' });
    return true;
  }
  if (url === '/api/home' && req.method === 'GET') {
    var qh = /[?&]user=([^&]*)/.exec(req.url), hn = qh ? decodeURIComponent(qh[1]) : '', hu = hn && A.loadUser(hn);
    if (!hu) { A.reply(res, 404, { error: '没有这个玩家' }); return true; }
    var ha = parseSave(hu).acc;
    if (!ha || !ha.introDone) { A.reply(res, 200, { user: hu.name, noChar: true }); return true; }
    var hm = homeOf(ha);
    if (hm.open && hu.name !== me.name) require('./homelog').visit(hu.name, me.name);   // 记进主人的茶室动态
    // 2026-11-03：好友来访时，每只精灵现在能偷多少经验（规则在 js/engine/grow.js，偷走由交易 homeSteal 结算）
    var steal = null, stealLeft = 0, isFriend = A.areFriends(me, hu), E = require('./tx').engine();
    if (isFriend && E && E.GROW) {
      var ma = parseSave(me).acc, now = Date.now(); stealLeft = E.GROW.stealLeft(ma, now);
      var watch = E.GROW.homeWatch(ha);
      steal = hm.raw.map(function (r) { var v = E.GROW.stealView(r.x, r.m, me.name, stealLeft, now, watch); return { u: r.m.u, n: v.n, why: v.why || null }; });
    }
    A.reply(res, 200, { user: hu.name, name: str(ha.name, 20), me: hu.name === me.name, open: hm.open, homeName: hm.name, bgm: hm.bgm, layout: hm.layout, mons: hm.mons.map(function (m, i) { var out = monOut(m, ha), slots = E && E.GROW ? E.GROW.homeSlots(ha) : []; out.homeSlot = slots.length ? slots.findIndex(function (x) { return x && x.u === m.u; }) : i; return out; }), online: isOnline(hu.name), friend: isFriend, farmOpen: !!(E && E.GROW && E.GROW.farmOpen(ha)), steal: steal, stealLeft: stealLeft, stealDay: E && E.GROW ? E.GROW.STEAL_DAY : 0 });
    return true;
  }
  if (url === '/api/friends' && req.method === 'POST') {
    A.readBody(req, function (err, body) {
      if (err) return A.reply(res, 400, { error: '请求格式不对' });
      me = A.loadUser(who.user);   // 重新读一次，避免覆盖刚刚同步上来的存档
      var t = A.loadUser(String(body.user || ''));
      if (!t) return A.reply(res, 404, { error: '没有这个玩家' });
      if (t.name === me.name) return A.reply(res, 400, { error: '不能加自己为好友' });
      A.reply(res, 200, { friends: A.allUsers().filter(function (u) { return A.areFriends(me, u); }).map(function (u) { return u.name; }) });
    });
    return true;
  }
  A.reply(res, 405, { error: '不支持' });
  return true;
});

// 星球挑战借好友的助战精灵（server/pve.js 用）：owner 名片上放了编号 unit 的精灵时，返回 { owner, mon }
function friendHelper(me, owner, unit) {
  if (!A.areFriends(me, owner)) return null;
  var fu = A.loadUser(owner), fa = fu && parseSave(fu).acc; if (!fa || !fa.introDone) return null;
  var hm = helpersOf(fa).filter(function (m) { return m.u === unit; })[0];
  return hm ? { owner: str(fa.name, 20) || fu.name, mon: monOut(hm, fa) } : null;
}
// 拜访别人的茶室时的对手（server/pve.js 用）：主人茶室里展示的精灵
function homeFoes(owner, me) {
  var hu = A.loadUser(owner), ha = hu && parseSave(hu).acc; if (!ha || !ha.introDone || hu.name === me) return null;
  var hm = homeOf(ha); if (!hm.open) return null;
  return { owner: str(ha.name, 20) || hu.name, mons: hm.mons.map(function (m) { return monOut(m, ha); }) };
}
function disconnectUser(name, rollback) {
  (online[name] || []).slice().forEach(function (ws) {
    if (rollback && ws.match) endMatch(ws.match, null, 'rollback');
    ws.terminate();
  });
}
module.exports = { startCrew: startCrew, crewActivity: activityOf, friendHelper: friendHelper, homeFoes: homeFoes, disconnectUser: disconnectUser, toAll: function (obj) { allSockets.forEach(function (w) { if (w.user) out(w, obj); }); }, castLabel: function (name) { var c = castOf(name); return c ? c.cast.head.label : null; }, isBusy: isBusy, ladderBusy:ladderBusy, toUser: toUser, gameName: gameName, isOnline: isOnline, avatarOf: function (name) { var u = A.loadUser(name), acc = u && parseSave(u).acc; return acc ? avatarOf(acc) : null; }, onMessage: onMessage, onOpen: onOpen, onClose: onClose, onlineCount: function () { return Object.keys(online).length; } };
