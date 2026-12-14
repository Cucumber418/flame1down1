/* ==========================================================
 * 剧情进度（2026-10-25）：服务器和浏览器共用
 *
 * 读剧情（对话、选项、读到第几句）还在浏览器里播，但「读完了」「拿到剧情里给的东西」「选初始精灵」都走交易 story：
 * 服务器按它的存档核对这段剧情开没开放（前一段读完没有、额外条件）、剧情对战打过没有，再记进度、发奖励和章节大奖。
 * a.story[段] 里只有 at（读到第几句）、ch（选了哪个选项）由浏览器记，其余由服务器改（server/claims.js）。
 * ========================================================== */
var STY = (function () {
  'use strict';
  var MIA_NEED = 10;   // 第十一段：本账号累计击败的瘴气污染精灵数
  function no(err) { return { ok: false, err: err }; }
  function done(a, site) { return !!(a.story && a.story[site] && a.story[site].done); }
  function items(a) { if (!a.items || typeof a.items !== 'object') a.items = {}; return a.items; }
  function prog(a, site) { if (!a.story || typeof a.story !== 'object') a.story = {}; if (!a.story[site] || typeof a.story[site] !== 'object') a.story[site] = { at: 0, done: false, ch: null }; return a.story[site]; }
  function give(a, R) {
    if (!R) return;
    a.exp = (a.exp || 0) + (R.exp || 0); a.energy = (a.energy || 0) + (R.energy || 0);
    var I = items(a); for (var k in R.items || {}) I[k] = (I[k] || 0) + R.items[k];
  }
  var STARTERS = ['leaf', 'squid', 'shroom'], START_LV = 5;
  function rivalOf(sid) {
    var t = SPMAP[sid].types[0];
    return STARTERS.filter(function (x) { return x !== sid && eff(SPMAP[x].types[0], t) > 1; })[0] || STARTERS.filter(function (x) { return x !== sid; })[0];
  }
  function rareList(a) { var R = []; for (var k in WILD_POOLS) WILD_POOLS[k].forEach(function (w) { if (w.rare && w.sid !== a.starter && R.indexOf(w.sid) < 0) R.push(w.sid); }); return R; }
  function species(a) { var o = {}; (a.mons || []).forEach(function (m) { if (m) o[m.sid] = 1; }); return Object.keys(o).length; }

  /* ---------- 每段剧情的开放条件（和 game.js 的 SITES 一致：after 是前一段，need 是额外条件） ---------- */
  var SITES = {
    helenaArrival: { after: 'jiuquan', need: function (a) { return PVE.helenaOpen(a); } },
    school: {}, river: { after: 'school' }, jiuquan: { after: 'river' }, board: { after: 'jiuquan' },
    academy: { after: 'board' }, dexApprentice: { after: 'academy', need: function (a) { return (a.quests && a.quests.w_dex) || QST.litCount(a) >= 3; } },
    flora1: { after: 'board' }, flora2: { after: 'flora1' },
    flora3: { after: 'flora2', need: function (a) { return ((a.story && a.story.flora2 && a.story.flora2.spare) || 0) >= PVE.SPARE_N; } },
    flora4: { after: 'flora3', need: function (a) { return done(a, 'travelcat'); } },
    flora5: { after: 'flora4' }, flora6: { after: 'flora5' },
    flora7: { after: 'flora6', need: function (a, env) { var t = env.fetch ? env.fetch('pwTotal') : null; if (!(t != null && t >= 500)) return false; if (a.story && a.story.flora7 && a.story.flora7.at > 0) return true; var me = env.fetch ? env.fetch('pwMe') : null; return Math.max(a.miaK | 0, me | 0) >= MIA_NEED; } },   // 全服瘴气驱逐战击破 500 只（服务器上的数）；2026-10-27 起本账号还要累计击败 10 只瘴气污染精灵（驱逐战里的个人贡献也算）
    mmTrial: { after: 'flora7' }, tea: { after: 'flora1' },
    mingming: { after: 'board', need: function (a) { return QST.litCount(a) >= 10; } },
    tiger: { after: 'board' }, tiger2: { after: 'tiger', need: function (a) { return PVE.bossWon(a, 'tiger', 0); } },
    fl_chal: { after: 'flora1' }, fl_chal2: { after: 'fl_chal', need: function (a) { return PVE.chalStars(a, 'fl1') > 0; } },
    medal: { after: 'mingming' }, rare: { after: 'flora1' },
    hiddenSk: { after: 'board', need: function (a) { return (a.mons || []).some(function (m) { return m && m.lv >= 40; }); } },
    rare_r: { after: 'rare', need: function (a) { var R = rareList(a); return (a.mons || []).some(function (m) { return m && R.indexOf(m.sid) >= 0; }); } },
    storage: { after: 'board' }, brawl: { after: 'xiaogan', need: function (a) { return (a.mons || []).length >= 3; } },
    draft: { after: 'xiaogan', need: function (a) { return species(a) >= 10; } },
    core: { after: 'board' }, spa: { after: 'flora1' }, plant: { after: 'flora1' }, travelcat: { after: 'flora2' }, xiaogan: { after: 'board' },
    kb1: { after: 'flora7' }, kb2: { after: 'kb1' }, kb3: { after: 'kb2' }, kb4: { after: 'kb3' }, kb5: { after: 'kb4' }, kb6: { after: 'kb5' },
    kb8: { after: 'kb7' },
    pp1: { after: 'kb8' }, pp2: { after: 'pp1' }, pp3: { after: 'pp2' }, pp4: { after: 'pp3', sequential: true },
    barrenMys: { after: 'kb8' },
    iceYado: { after: 'flora7' },   // 2026-11-01：世界任务「冰封深处的小精灵？」（读完第一章后开放）   // 2026-11-01：世界任务「荒芜的谜团？」   // 2026-11-01：第十九段 · 玫瑰之战（必须在码头击败玫瑰星云）
    kb7: { after: 'kb6', need: function (a) { return (a.kbwK | 0) >= PVE.KBW.need || !!(a.story && a.story.kb7 && a.story.kb7.at > 0); } }   // 坎伯兰星保卫战：本账号累计击破 5 只奥多亚克   // 2026-10-31：第二章 · 坎伯兰星
  };
  function unlocked(a, site, env) { var S = SITES[site]; return !!S && (!S.after || done(a, S.after)) && (!S.need || S.need(a, env)); }
  // 剧本里有剧情对战的段：读完之前要先打过（胜负都算，服务器打完时记 bt）
  var FIGHT_OF = {};
  if (typeof STORY_SCRIPT !== 'undefined') Object.keys(STORY_SCRIPT).forEach(function (site) { (STORY_SCRIPT[site] || []).forEach(function (st) { if (st && st.battle) (FIGHT_OF[site] || (FIGHT_OF[site] = [])).push(st.battle); }); });
  // 一定会打到的对战（不在选项分支、不看上一场胜负的）
  function mustFight(site, pr) { return (STORY_SCRIPT[site] || []).some(function (st) { return st && st.battle && !st.res && (!st.only || st.only === pr.ch); }); }
  // 剧本里要交东西的地方（pay：{ id, items }，例如第十四段交 10 份药草）：读完之前要先交过（服务器扣道具、记在 paid）
  var PAY_OF = {};
  if (typeof STORY_SCRIPT !== 'undefined') Object.keys(STORY_SCRIPT).forEach(function (site) { (STORY_SCRIPT[site] || []).forEach(function (st) { if (st && st.pay && st.pay.id) (PAY_OF[site] || (PAY_OF[site] = {}))[st.pay.id] = st.pay; }); });
  var CHECK_OF = {};
  if (typeof STORY_SCRIPT !== 'undefined') Object.keys(STORY_SCRIPT).forEach(function (site) { (STORY_SCRIPT[site] || []).forEach(function (st) { if (st && st.check && st.needAnyType) (CHECK_OF[site] || (CHECK_OF[site] = {}))[st.check] = st.needAnyType; }); });
  var SITE_OF = {}; Object.keys(FIGHT_OF).forEach(function (s) { FIGHT_OF[s].forEach(function (k) { if (!SITE_OF[k]) SITE_OF[k] = s; }); });
  function fightAdvances(F, result, quit) {
    if (result === 'void' || (F && F.mustWin && result !== 'win') || (F && F.noQuitAdvance && quit)) return false;
    return result === 'win' || result === 'lose' || result === 'draw';
  }
  function fightCleared(pr, key) { return fightAdvances(PVE.FIGHTS[key], pr && pr.fights && pr.fights[key], false); }

  var CHAPTERS = [
    { id: 'prologue', n: '序章', d: '从省实验中学出发，一路到登上荆楚号。', sites: ['school', 'river', 'jiuquan', 'board'], background: { id: 'gate', name: '振奋的每天' } },
    { id: 'ch1', n: '第一章 · 芙罗拉星', d: '降落芙罗拉星，追查瘴气和猎杀者的真相。', sites: ['flora1', 'flora2', 'flora3', 'flora4', 'flora5', 'flora6', 'flora7'], background: { id: 'fl_beech', name: '山毛榉的奇遇' } },
    { id: 'ch2', n: '第二章 · 坎伯兰星', d: '远航禁闭海洋。', sites: ['kb1', 'kb2', 'kb3', 'kb4', 'kb5', 'kb6', 'kb7', 'kb8'], background: { id: 'kb_isle', name: '冥川的扫荡' } },
    { id: 'ch3', n: '第三章 · 庞贝星', d: '熔山焚尽恶巢。追着辰爷进了饮火城，荆楚号的通讯忽然断了。', sites: ['pp1', 'pp2', 'pp3', 'pp4'], wip: true }
  ];
  var MAIN = CHAPTERS.reduce(function (ids, C) { return ids.concat(C.sites); }, []);
  function chapterDone(a, C) { return !C.wip && C.sites.every(function (id) { return done(a, id); }); }
  // 背景的拥有状态由通关进度决定，旧存档无需重复发奖。
  function chapterBackgrounds(a) {
    return CHAPTERS.filter(function (C) {
      return C.background && !C.wip && ((a.chapters && a.chapters[C.id]) || chapterDone(a, C));
    }).map(function (C) { return C.background; });
  }
  function chapterBackground(a) {
    var id = a.outfit && a.outfit.background;
    return id && chapterBackgrounds(a).some(function (b) { return b.id === id; }) ? id : '';
  }
  function chapterPay(a, now) {   // 读完一整章、还没领过章节大奖的：发
    var out = [];
    CHAPTERS.forEach(function (C) {
      if (a.chapters && a.chapters[C.id]) return;
      if (!chapterDone(a, C)) return;
      if (!a.chapters) a.chapters = {}; a.chapters[C.id] = now;
      give(a, RW.CHAPTER[C.id]); a.chapters[C.id + '_gr'] = now; out.push(C.id);   // 章节大奖里的圣杯（2026-11-01 起）记在 _gr
    });
    return out;
  }
  function grant(a, site) {   // 第一次读完的奖励（只发一次）
    var R = RW.STORY[site], pr = prog(a, site); if (!R || pr.rewarded) return null;
    give(a, R);
    if (R.title) { if (!Array.isArray(a.titles)) a.titles = []; if (a.titles.indexOf(R.title) < 0) a.titles.push(R.title); }
    pr.rewarded = true; pr.itemsGiven = true; pr.got = { exp: R.exp || 0, energy: R.energy || 0 };
    if (R.items && R.items.g_core) pr.core = 1;
    return R;
  }
  // 旧存档的补发（以前在浏览器里做）：主线奖励调整后的差额、物资仓储新增的道具、读完了却没发过的奖励、第八段拆分、章节大奖
  var OLD_MAIN = { school: { exp: 1000, energy: 500 }, river: { exp: 0, energy: 0 }, jiuquan: { exp: 0, energy: 0 }, board: { exp: 1000, energy: 300 } };
  function legacy(a, now) {
    var out = { exp: 0, energy: 0, items: {}, sites: [], chapters: [] };
    if (!a.split8) { a.split8 = 1; if (done(a, 'flora4')) ['flora5', 'flora6'].forEach(function (id) { var q = prog(a, id); if (!q.done) { q.done = true; q.rewarded = true; q.at = 0; } }); }
    ['school', 'river', 'jiuquan', 'board'].forEach(function (id) {
      var pr = a.story && a.story[id], R = RW.STORY[id]; if (!pr || !pr.done || !R || !pr.rewarded) return;
      var had = pr.got || OLD_MAIN[id];
      var de = Math.max(0, (R.exp || 0) - (had.exp || 0)), dn = Math.max(0, (R.energy || 0) - (had.energy || 0));
      if (!pr.got || de || dn) { a.exp = (a.exp || 0) + de; a.energy = (a.energy || 0) + dn; out.exp += de; out.energy += dn; pr.got = { exp: R.exp || 0, energy: R.energy || 0 }; }
    });
    if (done(a, 'jiuquan')) { var pj = prog(a, 'jiuquan'); if (!pj.gave) pj.gave = {}; if (!pj.gave.bribe) { pj.gave.bribe = 1; a.energy = (a.energy || 0) + 1000; out.energy += 1000; } }
    var ps = a.story && a.story.storage;
    if (ps && ps.rewarded && !ps.itemsGiven) { ps.itemsGiven = true; var it = RW.STORY.storage.items, I = items(a); for (var k in it) { I[k] = (I[k] || 0) + it[k]; out.items[k] = (out.items[k] || 0) + it[k]; } }
    Object.keys(SITES).forEach(function (id) { if (done(a, id) && RW.STORY[id] && !prog(a, id).rewarded) { var R = grant(a, id); if (R) { out.sites.push(id); out.exp += R.exp || 0; out.energy += R.energy || 0; for (var k2 in R.items || {}) out.items[k2] = (out.items[k2] || 0) + R.items[k2]; } } });
    // 2026-10-31：每段主线读完送 1 个圣晶石；之前读完的补发
    MAIN.forEach(function (id) { var q = a.story && a.story[id]; if (!q || !q.done || !q.rewarded || q.core) return; q.core = 1; var I2 = items(a); I2.g_core = (I2.g_core || 0) + 1; out.items.g_core = (out.items.g_core || 0) + 1; });
    // 2026-11-01：第一章大奖新加了 10 个圣晶石，之前已经领过第一章大奖的补发（记在 chapters.ch1g）
    if (a.chapters && a.chapters.ch1 && !a.chapters.ch1g) { a.chapters.ch1g = now; var I3 = items(a); I3.g_core = (I3.g_core || 0) + 10; out.items.g_core = (out.items.g_core || 0) + 10; }
    // 2026-11-01：每章通关送 1 个圣杯；之前就领过章节大奖的补发
    CHAPTERS.forEach(function (C) { if (a.chapters && a.chapters[C.id] && !a.chapters[C.id + '_gr']) { a.chapters[C.id + '_gr'] = now; var I4 = items(a); I4.grail = (I4.grail || 0) + 1; out.items.grail = (out.items.grail || 0) + 1; } });
    out.chapters = chapterPay(a, now);
    out.chapters.forEach(function (id) { var R = RW.CHAPTER[id]; out.exp += R.exp || 0; out.energy += R.energy || 0; Object.keys(R.items || {}).forEach(function (k) { out.items[k] = (out.items[k] || 0) + R.items[k]; }); });
    return out;
  }

  TX.add('story', function (a, args, env) {
    var site = String(args.site || '');
    if (args.a === 'done') {
      if (!SITES[site] || typeof STORY_SCRIPT === 'undefined' || !STORY_SCRIPT[site]) return no('没有这段剧情');
      var pr = prog(a, site);
      if (pr.done) return { ok: true, again: true };
      if (!unlocked(a, site, env)) return no('这段剧情还没有开放');
      if (SITES[site].sequential) {
        if (!FIGHT_OF[site].every(function (key) { return fightCleared(pr, key); })) return no('请先完成这段剧情里的对战');
      } else {
        if (FIGHT_OF[site] && !pr.bt && mustFight(site, pr)) return no('这段剧情里的对战还没有打');
        if (FIGHT_OF[site] && FIGHT_OF[site].some(function (k) { return PVE.FIGHTS[k] && PVE.FIGHTS[k].mustWin; }) && pr.bt !== 'win') return no('还没有打赢这段剧情里的对战');
      }
      if (site === 'school' && !a.starter) return no('还没有选初始精灵');
      if (PAY_OF[site] && Object.keys(PAY_OF[site]).some(function (id) { return !(pr.paid && pr.paid[id]); })) return no('这段剧情里要交的东西还没有交');
      if (CHECK_OF[site] && Object.keys(CHECK_OF[site]).some(function (id) { return !(pr.checked && pr.checked[id]); })) return no('还没有让水系或冰系精灵帮大家降温');
      pr.done = true; pr.at = 0;
      var R = grant(a, site), ch = chapterPay(a, env.now);
      return { ok: true, first: true, reward: R, chapters: ch };
    }
    if (args.a === 'checkType') {
      var check = String(args.id || ''), types = CHECK_OF[site] && CHECK_OF[site][check];
      if (!Array.isArray(types)) return no('没有这项剧情条件');
      if (!unlocked(a, site, env)) return no('这段剧情还没有开放');
      var pc = prog(a, site);
      if (pc.checked && pc.checked[check]) return { ok: true, again: true };
      var team = (a.teams[a.active | 0] || []).map(function (u) { return ACC.mon(a, u); }).filter(Boolean).slice(0, ACC.TEAM_SIZE);
      if (!team.some(function (m) { var s = SPMAP[m.sid]; return s && s.types.some(function (t) { return types.indexOf(t) >= 0; }); })) return no('请在当前出战背包里放入一只水系或冰系精灵');
      if (!pc.checked) pc.checked = {};
      pc.checked[check] = true;
      return { ok: true, checked: check };
    }
    if (args.a === 'give') {   // 剧本里写的 give（每个存档只给一次）
      var g = RW.SGIVE[site + ':' + String(args.id || '')];
      if (!g) return no('没有这份东西');
      if (!unlocked(a, site, env) && !done(a, site)) return no('这段剧情还没有开放');
      var p2 = prog(a, site); if (!p2.gave) p2.gave = {};
      if (p2.gave[g.id]) return { ok: true, again: true };
      p2.gave[g.id] = 1; give(a, g);
      if (g.mon) { var gm = ACC.giveMon(a, g.mon.sid, g.mon.lv, env); return { ok: true, g: g, u: gm.m.u, added: gm.added }; }   // 剧情里送精灵（世界任务「冰封深处的小精灵？」的亚哆）
      return { ok: true, g: g };
    }
    if (args.a === 'pay') {   // 剧本里写的 pay（每个存档只交一次）
      var P = PAY_OF[site] && PAY_OF[site][String(args.id || '')];
      if (!P) return no('不需要交这个');
      if (!unlocked(a, site, env) && !done(a, site)) return no('这段剧情还没有开放');
      var p3 = prog(a, site); if (!p3.paid) p3.paid = {};
      if (p3.paid[P.id]) return { ok: true, again: true };
      var I3 = items(a);
      for (var k3 in P.items) if ((I3[k3] || 0) < P.items[k3]) return no('数量不够');
      for (var k4 in P.items) I3[k4] -= P.items[k4];
      p3.paid[P.id] = 1;
      return { ok: true, paid: P.id };
    }
    if (args.a === 'gather') {   // 剧本里要交的东西要在野外采（pay.gather 写着在哪个区域；2026-10-31 第十六段的沙姜、小米辣）：每次 +1，采够就不能再采
      var k5 = String(args.k || ''), G = null;
      Object.keys(PAY_OF[site] || {}).forEach(function (id) { var P2 = PAY_OF[site][id]; if (P2.gather && P2.items[k5]) G = P2; });
      if (!G) return no('这里采不到这个');
      if (!unlocked(a, site, env) || done(a, site)) return no('现在不需要这个了');
      var p5 = prog(a, site); if (p5.paid && p5.paid[G.id]) return no('已经交过了');
      var I5 = items(a); if ((I5[k5] || 0) >= G.items[k5]) return no('已经够了');
      I5[k5] = (I5[k5] || 0) + 1;
      return { ok: true, k: k5, n: I5[k5], need: G.items[k5] };
    }
    if (args.a === 'pick') {   // 第一段里选初始精灵
      var sid = String(args.sid || '');
      if (STARTERS.indexOf(sid) < 0) return no('没有这只精灵');
      if (a.starter || (a.mons || []).length) return no('已经选过初始精灵了');
      if (!Array.isArray(a.mons)) a.mons = [];
      if (!(a.next >= 1)) a.next = 1;
      a.starter = sid; a.rival = rivalOf(sid);
      var m = ACC.newMon(a, sid, START_LV, env);
      if (!Array.isArray(a.teams)) a.teams = [[], []];
      a.teams[0] = [m.u]; a.active = 0;
      if (!a.items || typeof a.items !== 'object') a.items = {};
      a.items.cap1 = (a.items.cap1 || 0) + 10;   // 2026-10-27：新玩家自带 10 个普通精灵捕捉装置
      return { ok: true, u: m.u };
    }
    if (args.a === 'fix') return { ok: true, fix: legacy(a, env.now) };
    return no('不支持的操作');
  });

  return { PAY_OF: PAY_OF, SITES: SITES, done: done, unlocked: unlocked, FIGHT_OF: FIGHT_OF, SITE_OF: SITE_OF, CHAPTERS: CHAPTERS, fightAdvances: fightAdvances, fightCleared: fightCleared,
    chapterDone: chapterDone, chapterBackgrounds: chapterBackgrounds, chapterBackground: chapterBackground,
    STARTERS: STARTERS, START_LV: START_LV, rivalOf: rivalOf, grant: grant, chapterPay: chapterPay, legacy: legacy };
})();
if (typeof module !== 'undefined') module.exports = STY;
