/* ==========================================================
 * 每日任务和世界任务（2026-10-25）：服务器和浏览器共用
 *
 * 每日任务的进度由服务器在结算对战、交易时加（server/pve.js 打完一场、grow.js 的茶室收回 / 大乱斗奖励），
 * 领奖走交易 daily；世界任务按服务器上的存档判断有没有完成，领奖走交易 quest。
 * 本地双击打开（没有服务器）时，同样的规则在本机跑。
 * ========================================================== */
var QST = (function () {
  'use strict';
  function no(err) { return { ok: false, err: err }; }
  function done(a, site) { return !!(a.story && a.story[site] && a.story[site].done); }
  function items(a) { if (!a.items || typeof a.items !== 'object') a.items = {}; return a.items; }
  function bossOpen(a, k, now) { return PVE.levelOpen(a, k, 0, now); }

  /* ---------- 每日任务：每天 0:00（北京时间）刷新，一共 7 个：3 个竞技对战任务，开放了精灵大乱斗的话大概率有 1 个大乱斗任务，其余从探索类里抽 ---------- */
  var DAILY_N = 7, DAILY_BRAWL = 0.7;
  var DAILY = {
    ar_play3: { t: '完成 3 场竞技对战（沙盒或平衡排位都算）', kind: 'arena', n: 3, arena: 1 },
    ar_rank2: { t: '完成 2 场平衡排位', kind: 'rankPlay', n: 2, arena: 1 },
    ar_win1: { t: '在平衡排位中获胜 1 场', kind: 'rankWin', n: 1, arena: 1 },
    ar_sand1: { t: '在沙盒模式完成 1 场对战', kind: 'sandbox', n: 1, arena: 1 },
    bw_1: { t: '完成 1 场精灵大乱斗', kind: 'brawl', n: 1, brawl: 1 },
    bw_win1: { t: '在精灵大乱斗中获胜 1 场', kind: 'brawlWin', n: 1, brawl: 1 },
    wd_win5: { t: '击败 5 只野生精灵', kind: 'wildWin', n: 5, need: function (a) { return done(a, 'flora1'); } },
    wd_catch1: { t: '捕捉 1 只野生精灵', kind: 'catch', n: 1, need: function (a) { return done(a, 'flora1'); } },
    bs_1: { t: '挑战 1 次BOSS（胜负都算）', kind: 'boss', n: 1, need: function (a, now) { return bossOpen(a, 'tiger', now) || bossOpen(a, 'barren', now); } },
    hm_1: { t: '从茶室收回 1 只展示满 1 小时的精灵', kind: 'home', n: 1, need: function (a) { return done(a, 'tea'); } },
    pve_2: { t: '完成 2 场剧情、野外或BOSS对战', kind: 'pve', n: 2 }
  };
  Object.keys(DAILY).forEach(function (k) { DAILY[k].rw = RW.DAILY[k]; });
  function seededRng(str) { var x = 7; for (var i = 0; i < str.length; i++) x = (x * 31 + str.charCodeAt(i)) % 2147483647; return function () { x = (x * 48271) % 2147483647; return x / 2147483647; }; }
  function pickN(list, n, rnd) { var a = list.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a.slice(0, n); }
  function dailyPick(a, k, keep, now) {
    var rnd = seededRng(k + a.name), ids = Object.keys(DAILY), pick = keep.slice();
    var add = function (list, n) { pickN(list.filter(function (id) { return pick.indexOf(id) < 0; }), n, rnd).forEach(function (id) { pick.push(id); }); };
    var ok = function (id) { return !DAILY[id].need || DAILY[id].need(a, now); };
    var ar = ids.filter(function (id) { return DAILY[id].arena; });
    var bw = done(a, 'brawl') ? ids.filter(function (id) { return DAILY[id].brawl; }) : [];
    var other = ids.filter(function (id) { return !DAILY[id].arena && !DAILY[id].brawl && ok(id); });
    var arN = pick.filter(function (id) { return DAILY[id] && DAILY[id].arena; }).length;
    add(ar, Math.max(0, 3 - arN));
    if (bw.length && !pick.some(function (id) { return DAILY[id] && DAILY[id].brawl; }) && rnd() < DAILY_BRAWL) add(bw, 1);
    add(other, DAILY_N - pick.length);
    add(ar, DAILY_N - pick.length);   // 探索类不够时，用剩下的竞技任务补
    add(bw, DAILY_N - pick.length);
    return pick.slice(0, DAILY_N);
  }
  // 今天的每日任务（没有就按日期和名字抽一套；旧版只有 5 个的，补到 7 个，进度保留）。返回 a.daily
  function daily(a, now) {
    var k = PVE.bjDay(now);
    if (!a.daily || a.daily.date !== k || !Array.isArray(a.daily.list)) a.daily = { date: k, list: dailyPick(a, k, [], now).map(function (id) { return { id: id, p: 0, c: 0, x2: 1, x10: 1 }; }) };
    if (a.daily.list.length < DAILY_N) {
      var have = a.daily.list.map(function (t) { return t.id; });
      dailyPick(a, k, have, now).filter(function (id) { return have.indexOf(id) < 0; }).slice(0, DAILY_N - have.length).forEach(function (id) { a.daily.list.push({ id: id, p: 0, c: 0, x2: 1 }); });
    }
    return a.daily;
  }
  // 加进度：返回这次刚完成的任务的名字
  function hit(a, kind, n, now) {
    if (typeof CHRISTMAS !== 'undefined') CHRISTMAS.hit(a, kind, n, now);
    var D = daily(a, now), out = [];
    D.list.forEach(function (t) { var d = DAILY[t.id]; if (d && d.kind === kind && t.p < d.n) { t.p = Math.min(d.n, t.p + (n || 1)); if (t.p >= d.n) out.push(d.t); } });
    return out;
  }
  // 单人对战打完（server/pve.js）：按模式加进度
  function pveHits(a, kind, rep, now) {
    var out = [], h = function (k, n) { out = out.concat(hit(a, k, n, now)); };
    rep = rep || {};
    if (kind === 'story') { if (rep.own) h('pve'); }
    else if (kind === 'wild') { if (rep.downs) h('wildWin', rep.downs); if (rep.caught) { h('catch'); pathHit(a, 'caught'); } h('pve'); }
    else if (kind === 'boss' || kind === 'weekly' || kind === 'ewk') { h('boss'); h('pve'); }
    else if (kind === 'cumber' || kind === 'chal' || kind === 'tower' || kind === 'mm') h('pve');
    else if (kind === 'rank') { if (!rep.quit && ['win', 'lose', 'draw'].indexOf(rep.res) >= 0) pathHit(a, 'ranked'); h('arena'); h('rankPlay'); if (rep.res === 'win') h('rankWin'); }
    else if (kind === 'sandbox') { h('arena'); h('sandbox'); }
    return out;
  }
  function dailyAllReady(a, now) {
    var D = daily(a, now), seen = {};
    return D.list.length > 0 && D.list.length <= DAILY_N && D.list.every(function (t) { if (!DAILY[t.id] || seen[t.id] || !(t.p >= DAILY[t.id].n)) return false; seen[t.id] = true; return true; });
  }
  TX.add('dailyAll', function (a, args, env) {
    var D = daily(a, env.now);
    if (D.allClaimed) return { ok:true, already:true, day:D.date };
    if (!dailyAllReady(a, env.now)) return no('先完成今天的全部每日任务');
    D.allClaimed = true;
    a.exp = (a.exp || 0) + RW.DAILY_ALL.exp;
    var I = items(a); I.g_core = (I.g_core || 0) + RW.DAILY_ALL.items.g_core;
    return { ok:true, day:D.date, exp:RW.DAILY_ALL.exp, core:RW.DAILY_ALL.items.g_core };
  });
  TX.add('daily', function (a, args, env) {
    var D = daily(a, env.now), i = args.i, t = typeof i === 'number' ? D.list[i] : null;
    if (!t || !DAILY[t.id]) return no('没有这个任务');
    if (t.c) return no('这个任务的奖励已经领过了');
    if (t.p < DAILY[t.id].n) return no('这个任务还没完成');
    var R = DAILY[t.id].rw; t.c = 1;
    a.exp = (a.exp || 0) + (R.exp || 0); a.energy = (a.energy || 0) + (R.energy || 0);
    return { ok: true, id: t.id, exp: R.exp || 0, energy: R.energy || 0 };
  });

  /* ---------- 世界任务 ---------- */
  var WQ = [
    { id: 'w_travel', steps: [{ k: 'story:travelcat', n: 1 }], after: 'flora2' },
    { id: 'w_yado', steps: [{ k: 'story:iceYado', n: 1 }], after: 'flora7' },
    { id: 'w_barren', steps: [{ k: 'story:barrenMys', n: 1 }], after: 'kb8' },
    { id: 'w_dex', steps: [{ k: 'story:dexApprentice', n: 1 }], after: 'academy' }
  ];
  function wq(id) { for (var i = 0; i < WQ.length; i++) if (WQ[i].id === id) return WQ[i]; return null; }
  function litCount(a) { var have = {}; (a.mons || []).forEach(function (m) { if (m && SPMAP[m.sid]) have[m.sid] = 1; }); return SP.concat(EXTRA_SP).filter(function (s) { return have[s.id]; }).length; }
  function qStat(a, k) {
    if (k === 'wins') return (a.stats && a.stats.wildWins) || 0;
    if (k === 'lit') return litCount(a);
    if (k.indexOf('story:') === 0) return done(a, k.slice(6)) ? 1 : 0;
    if (k.indexOf('own:') === 0) { var sid = k.slice(4); return (a.mons || []).filter(function (m) { return m && m.sid === sid; }).length; }
    return 0;
  }
  function qReady(a, id) { var W = wq(id); return !!W && (!W.after || done(a, W.after)) && W.steps.every(function (x) { return qStat(a, x.k) >= x.n; }); }
  TX.add('quest', function (a, args, env) {
    var id = String(args.id || ''), W = wq(id), R = RW.QUEST[id];
    if (!W || !R) return no('没有这个任务');
    if (a.quests && a.quests[id]) return no('这个任务的奖励已经领过了');
    if (!qReady(a, id)) return no('这个任务还没完成');
    if (!a.quests) a.quests = {};
    a.quests[id] = env.now;
    give(a, R);
    return { ok: true, id: id, rw: R };
  });

  function give(a, R) {
    a.exp = (a.exp || 0) + (R.exp || 0);
    a.energy = (a.energy || 0) + (R.energy || 0);
    var I = items(a);
    Object.keys(R.items || {}).forEach(function (k) { I[k] = (I[k] || 0) + R.items[k]; });
  }

  /* 挑战进度与子任务奖励一起记账。旧世界任务的领奖记录仍可抵扣已发奖励。 */
  function objective(id, label, metric, target, to, reward) {
    return { id: id, label: label, metric: metric, target: target, to: to, reward: reward };
  }
  function level(n, name, core, steps) {
    return { n: n, name: name, steps: steps, reward: { items: { g_core: core } } };
  }
  var PATH = [
    level(1, '登舰报到', 10, [
      objective('board', '完成主线「登上荆楚号」', 'story:board', 1, 'story:board', { energy: 500 }),
      objective('storage', '完成支线「物资仓储」', 'story:storage', 1, 'story:storage', { items: { cap1: 5 } }),
      objective('academy', '开启黄冈秘鉴', 'story:academy', 1, 'story:academy', { exp: 3000 }),
      objective('lv10', '任意一只精灵达到 LV10', 'level', 10, 'bag', { exp: 5000 }),
      objective('arrival', '完成主线「降临芙罗拉」', 'story:flora1', 1, 'story:flora1', { items: { cap1: 5 } }),
      objective('tea', '完成「陆羽茶室」，解锁基地', 'story:tea', 1, 'story:tea', { energy: 1500 }),
      objective('plant', '完成「伟大的种植园」，解锁种植', 'story:plant', 1, 'story:plant', { items: { s_herb: 4 } })
    ]),
    level(2, '初探芙罗拉', 15, [
      objective('w_first', '击败 1 只野生精灵', 'wins', 1, 'flora:grass', RW.QUEST.w_first),
      objective('capture', '捕捉野生精灵', 'capture', 1, 'flora:grass', { items: { cap1: 5 } }),
      objective('w_karo', '获得卡罗一系精灵', 'own:wind', 1, 'flora:grass', RW.QUEST.w_karo),
      objective('w_mush', '获得玛西一系精灵', 'own:mush', 1, 'flora:forest', RW.QUEST.w_mush),
      objective('w_hunt', '累计击败 3 只野生精灵', 'wins', 3, 'flora:grass', RW.QUEST.w_hunt)
    ]),
    level(3, '初次实战', 20, [
      objective('tiger', '击败简单难度的泰戈尔', 'boss:tiger:0', 1, 'boss:tiger:0', { exp: 8000 }),
      // 保留旧目标的领奖键，降低要求后无需重新完成或重复发奖。
      objective('fl2', '通过芙罗拉星挑战第 1 关', 'chal:fl1', 1, 'challenge:flora', { energy: 1500 }),
      objective('lv30', '任意一只精灵达到 LV25', 'level', 25, 'bag', { exp: 12000 }),
      objective('arena', '完成「孝感大厅」，解锁竞技对战', 'story:xiaogan', 1, 'story:xiaogan', { energy: 1500 })
    ]),
    level(4, '星海远征', 25, [
      objective('flora7', '完成第一章「芙罗拉星」', 'story:flora7', 1, 'story:flora7', { exp: 15000 }),
      objective('hidden', '完成支线「隐藏技能」', 'story:hiddenSk', 1, 'story:hiddenSk', { items: { earthShard: 200 } }),
      objective('barren', '击败简单难度的荒芜', 'boss:barren:0', 1, 'boss:barren:0', { energy: 2500 }),
      objective('tower', '通过先驱之塔第 10 层', 'tower', 10, 'tower', { exp: 20000 }),
      objective('kb8', '完成第二章「坎伯兰星」', 'story:kb8', 1, 'story:kb8', { exp: 20000 }),
      objective('rank', '完成 1 场平衡排位', 'rank', 1, 'rank', { items: { g_core: 3 } })
    ]),
    level(5, '深入星域', 30, [
      objective('lv60', '任意一只精灵达到 LV60', 'level', 60, 'bag', { exp: 30000 }),
      objective('fl5', '通过芙罗拉星挑战第 5 关', 'chal:fl5', 1, 'challenge:flora', { energy: 3000 }),
      objective('odo', '击败普通难度的奥多亚克', 'boss:odo:1', 1, 'boss:odo:1', { exp: 35000 }),
      objective('weekly', '通关任意一场日常挑战', 'weekly', 1, 'weekly', { items: { g_core: 5 } }),
      objective('pp3', '完成第三章 · 庞贝星', 'chapter:ch3', 1, 'chapter:ch3', { energy: 5000 })
    ])
  ];
  function pathRec(a) {
    if (!a.challengePath) a.challengePath = { steps: {}, gifts: {} };
    return a.challengePath;
  }
  function pathHit(a, kind) {
    var P = pathRec(a);
    P[kind] = 1;
  }
  function rankPlayed(data) {
    if (!data) return false;
    var r = PVE.readKey(data, 'hs-rank-v1');
    return !!(r && (r.w > 0 || r.l > 0)) || RANK_SEASON.badges(data).some(function (b) { return b.w > 0 || b.l > 0; });
  }
  function pathValue(a, S, data) {
    var P = a.challengePath || {}, k = S.metric.split(':'), mons = a.mons || [];
    if ((P.steps && P.steps[S.id]) || (RW.QUEST[S.id] && a.quests && a.quests[S.id])) return S.target;
    if (k[0] === 'level') return mons.reduce(function (max, m) { return Math.max(max, m && m.lv || 0); }, 0);
    if (k[0] === 'boss') return Number(PVE.bossWon(a, k[1], +k[2]));
    if (k[0] === 'chal') return PVE.chalStars(a, k[1]);
    if (k[0] === 'tower') return (a.tower && a.tower.best) || 0;
    if (k[0] === 'rank') return Number(!!P.ranked || rankPlayed(data));
    if (k[0] === 'capture') return Number(!!P.caught || ['wind', 'mush', 'kaleo'].some(function (sid) {
      return qStat(a, 'own:' + sid) > 0 || (a.quests && a.quests[{ wind: 'w_karo', mush: 'w_mush', kaleo: 'w_kaleo' }[sid]]);
    }));
    if (k[0] === 'weekly') return Number(Object.keys(a.bosses || {}).some(function (id) {
      return (/^ewk_/.test(id) || /:w[01]?$/.test(id)) && a.bosses[id] && a.bosses[id].wins > 0;
    }));
    return qStat(a, S.metric);
  }
  function pathState(a, data) {
    var open = true, P = a.challengePath || {};
    return PATH.map(function (L) {
      var steps = L.steps.map(function (S) {
        var chapterId = S.metric.indexOf('chapter:') === 0 && S.metric.slice(8);
        var C = chapterId && STY.CHAPTERS.find(function (ch) { return ch.id === chapterId; });
        var unavailable = !!(chapterId && (!C || C.wip));
        // 旧目标若已经发奖，保留记录。章节仍要按完结状态重新判定。
        var value = unavailable ? 0 : C ? Number(STY.chapterDone(a, C)) : Math.min(S.target, pathValue(a, S, data));
        return { spec: S, value: value, done: value >= S.target, unavailable: unavailable, paid: !!((P.steps && P.steps[S.id]) || (RW.QUEST[S.id] && a.quests && a.quests[S.id])) };
      });
      var n = steps.filter(function (S) { return S.done; }).length;
      var result = { level: L, open: open, steps: steps, n: n, done: n === steps.length, claimed: !!(P.gifts && P.gifts[L.n]) };
      open = result.claimed || (open && result.done);
      return result;
    });
  }
  function syncPath(a, data) {
    if (!a.introDone) return [];
    var out = [];
    pathState(a, data).forEach(function (L) {
      if (!L.open) return;
      L.steps.forEach(function (S) {
        if (!S.done || S.paid) return;
        var spec = S.spec;
        pathRec(a).steps[spec.id] = 1;
        give(a, spec.reward);
        out.push(spec.id);
      });
    });
    return out;
  }
  TX.add('pathSync', function () { return { ok: true }; });
  TX.add('pathClaim', function (a, args, env) {
    var L = pathState(a, env.data).find(function (S) { return S.level.n === args.n; });
    if (!L || !L.open || !L.done) return no('先完成这一阶段的所有挑战');
    if (L.claimed) return no('这份阶段大奖已经领过了');
    pathRec(a).gifts[L.level.n] = 1;
    give(a, L.level.reward);
    return { ok: true, rw: L.level.reward };
  });

  return { DAILY: DAILY, DAILY_N: DAILY_N, dailyAllReady: dailyAllReady, daily: daily, dailyPick: dailyPick, hit: hit, pveHits: pveHits, seededRng: seededRng, WQ: WQ, qStat: qStat, qReady: qReady, litCount: litCount, pathState: pathState, syncPath: syncPath, pathHit: pathHit };
})();
if (typeof module !== 'undefined') module.exports = QST;
